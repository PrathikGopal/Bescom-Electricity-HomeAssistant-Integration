"""DataUpdateCoordinator for BESCOM Monthly Electricity Bill."""

from __future__ import annotations

import base64
from datetime import datetime, timedelta
import email
import hashlib
import imaplib
import json
import logging
import os
import re
from typing import Any

import aiohttp
from bs4 import BeautifulSoup
from cryptography.hazmat.primitives import padding as sym_padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.storage import Store
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator

from .const import (
    CONF_ACCOUNT_ID,
    CONF_ACCOUNT_LABEL,
    CONF_BILLING_CYCLE_DAY,
    CONF_BRIDGE_URL,
    CONF_IMAP_HOST,
    CONF_IMAP_PASSWORD,
    CONF_IMAP_USERNAME,
    CONF_POLL_INTERVAL_HOURS,
    CONF_POLLING_SOURCE,
    CONF_RR_NUMBER,
    DEFAULT_BILLING_CYCLE_DAY,
    DEFAULT_IMAP_HOST,
    DEFAULT_POLL_INTERVAL_HOURS,
    DEFAULT_POLLING_SOURCE,
    DOMAIN,
    STORAGE_KEY,
    STORAGE_VERSION,
)

_LOGGER = logging.getLogger(__name__)

BESCOM_WSS_BASE = "https://bescom.co.in:8081/bescom"
BESCOM_CCB_BASE = "https://bescom.co.in:8081/ccb-escom"
BESCOM_CRYPTO_KEY = "b57ea4714sd2d6ahi7896e8"
BESCOM_APP_SERVICE_KEY = "$3z$23$JBC7QqHzHEzJ/TzoS5qH4.Morw8ublIgfA.0byOEKrvnMyOr1K8Aj"
BESCOM_HEADERS = {
    "Content-Type": "application/json",
    "appServiceKey": BESCOM_APP_SERVICE_KEY,
    "Origin": "https://www.bescom.co.in",
    "Referer": "https://www.bescom.co.in/",
    "User-Agent": "Mozilla/5.0 (compatible; HomeAssistant-BESCOM/2026.12.1)",
}


def _encrypt_bescom_cdata(payload: dict[str, Any]) -> str:
    """Encrypt request payload using BESCOM WSS AES-256-CBC + PBKDF2-SHA1."""
    salt = os.urandom(32)
    iv = os.urandom(16)
    key = hashlib.pbkdf2_hmac(
        "sha1", BESCOM_CRYPTO_KEY.encode("utf-8"), salt, 1989, dklen=32
    )
    padder = sym_padding.PKCS7(128).padder()
    raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    padded = padder.update(raw) + padder.finalize()
    cipher = Cipher(algorithms.AES(key), modes.CBC(iv))
    encryptor = cipher.encryptor()
    ciphertext = encryptor.update(padded) + encryptor.finalize()
    return salt.hex() + iv.hex() + base64.b64encode(ciphertext).decode("ascii")


def _decrypt_bescom_cdata(cdata: str) -> dict[str, Any]:
    """Decrypt _cdata response payload returned by BESCOM WSS endpoints."""
    salt = bytes.fromhex(cdata[:64])
    iv = bytes.fromhex(cdata[64:96])
    ciphertext = base64.b64decode(cdata[96:])
    key = hashlib.pbkdf2_hmac(
        "sha1", BESCOM_CRYPTO_KEY.encode("utf-8"), salt, 1989, dklen=32
    )
    cipher = Cipher(algorithms.AES(key), modes.CBC(iv))
    decryptor = cipher.decryptor()
    padded = decryptor.update(ciphertext) + decryptor.finalize()
    unpadder = sym_padding.PKCS7(128).unpadder()
    plaintext = (unpadder.update(padded) + unpadder.finalize()).decode("utf-8")
    return json.loads(plaintext)


def _parse_bescom_date(raw: Any) -> str | None:
    """Normalize BESCOM MM-DD-YYYY or ISO timestamps into YYYY-MM-DD."""
    if not raw:
        return None
    text = str(raw).strip()
    if not text:
        return None
    if re.match(r"^\d{4}-\d{2}-\d{2}", text):
        return text[:10]
    cleaned = text.replace("/", "-")
    for fmt in ("%m-%d-%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(cleaned, fmt).date().isoformat()
        except ValueError:
            continue
    return None


def _parse_bescom_dmy_date(raw: Any) -> str | None:
    """Normalize BESCOM DD-MM-YYYY payment dates into YYYY-MM-DD."""
    if not raw:
        return None
    text = str(raw).strip()
    if not text:
        return None
    if re.match(r"^\d{4}-\d{2}-\d{2}", text):
        return text[:10]
    cleaned = text.replace("/", "-")
    for fmt in ("%d-%m-%Y", "%m-%d-%Y"):
        try:
            return datetime.strptime(cleaned, fmt).date().isoformat()
        except ValueError:
            continue
    return None


def _safe_float(val: Any) -> float | None:
    if val is None or val == "":
        return None
    try:
        return float(str(val).replace(",", "").strip())
    except (ValueError, TypeError):
        return None


def _safe_int(val: Any) -> int | None:
    if val is None or val == "":
        return None
    try:
        return int(float(str(val).replace(",", "").strip()))
    except (ValueError, TypeError):
        return None


class BescomDataUpdateCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    """Per-account coordinator polling BESCOM portal API, IMAP alerts, or service pushes."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.entry = entry
        cfg = {**entry.data, **entry.options}
        self.account_id: str = str(cfg[CONF_ACCOUNT_ID]).strip()
        self.account_label: str = str(cfg.get(CONF_ACCOUNT_LABEL, "")).strip()
        self.rr_number: str = str(cfg.get(CONF_RR_NUMBER, "")).strip()
        self.billing_cycle_day: int = int(
            cfg.get(CONF_BILLING_CYCLE_DAY, DEFAULT_BILLING_CYCLE_DAY)
        )
        self.polling_source: str = str(
            cfg.get(CONF_POLLING_SOURCE, DEFAULT_POLLING_SOURCE)
        )
        self.bridge_url: str = str(cfg.get(CONF_BRIDGE_URL, "")).strip()
        self.imap_host: str = str(cfg.get(CONF_IMAP_HOST, DEFAULT_IMAP_HOST)).strip()
        self.imap_username: str = str(cfg.get(CONF_IMAP_USERNAME, "")).strip()
        self.imap_password: str = str(cfg.get(CONF_IMAP_PASSWORD, ""))

        interval_hours = int(
            cfg.get(CONF_POLL_INTERVAL_HOURS, DEFAULT_POLL_INTERVAL_HOURS)
        )
        self._store = Store(hass, STORAGE_VERSION, f"{STORAGE_KEY}_{self.account_id}")
        self._state: dict[str, Any] = {
            "latest_bill": None,
            "known_bill_nos": [],
            "new_bill_available": False,
            "last_checked": None,
            "last_source": None,
        }

        super().__init__(
            hass,
            _LOGGER,
            name=f"{DOMAIN}_{self.account_id}",
            update_interval=timedelta(hours=interval_hours),
        )

    async def async_initialize(self) -> None:
        """Load persisted bill state for this specific Account ID."""
        stored = await self._store.async_load()
        if stored and isinstance(stored, dict) and "known_bill_nos" in stored:
            self._state = stored

    async def _async_save(self) -> None:
        await self._store.async_save(self._state)

    async def async_ingest_bill(
        self, bill_payload: dict[str, Any], source: str = "service"
    ) -> None:
        """Store a newly fetched or pushed BESCOM bill for this Account ID."""
        prev = self._state.get("latest_bill") or {}
        incoming_bill_no = str(bill_payload.get("bill_no", "")).strip()
        prev_bill_no = str(prev.get("bill_no", "")).strip()

        if incoming_bill_no and prev_bill_no and incoming_bill_no != prev_bill_no:
            merged = dict(bill_payload)
        else:
            merged = {**prev, **bill_payload}

        bill_no = str(merged.get("bill_no", "")).strip()
        if bill_no and bill_no not in self._state["known_bill_nos"]:
            self._state["known_bill_nos"].append(bill_no)
            self._state["new_bill_available"] = merged.get("status", "unpaid") != "paid"
        elif merged.get("status") == "paid":
            self._state["new_bill_available"] = False
        elif merged.get("status") == "unpaid" and bill_no:
            self._state["new_bill_available"] = True

        if merged.get("rr_number") and not self.rr_number:
            self.rr_number = str(merged["rr_number"]).strip()

        self._state["latest_bill"] = merged
        self._state["last_checked"] = datetime.now().isoformat(timespec="seconds")
        self._state["last_source"] = source
        await self._async_save()
        self.async_set_updated_data(dict(self._state))

        prev_keys = {k for k, v in prev.items() if v is not None}
        merged_keys = {k for k, v in merged.items() if v is not None}
        if (
            not prev or bool(merged_keys - prev_keys)
        ) and self.entry.entry_id in self.hass.data.get(DOMAIN, {}):
            self.hass.async_create_task(
                self.hass.config_entries.async_reload(self.entry.entry_id)
            )

    async def async_mark_paid(self) -> None:
        """Mark the latest bill for this Account ID as paid."""
        if self._state.get("latest_bill"):
            self._state["latest_bill"]["status"] = "paid"
        self._state["new_bill_available"] = False
        await self._async_save()
        self.async_set_updated_data(dict(self._state))

    async def _async_update_data(self) -> dict[str, Any]:
        """Poll BESCOM bill availability for this Account ID."""
        self._state["last_checked"] = datetime.now().isoformat(timespec="seconds")

        if self.polling_source == "webhook_push":
            await self._async_save()
            return dict(self._state)

        fetched: dict[str, Any] | None = None
        used_source = self.polling_source

        if self.polling_source in ("portal_playwright", "portal_and_imap") and self.bridge_url:
            fetched = await self._fetch_from_bridge()
            if fetched:
                used_source = "bridge"

        if fetched is None and self.polling_source in ("portal_playwright", "portal_and_imap"):
            fetched = await self._fetch_from_bescom_portal()
            if fetched:
                used_source = "bescom_portal_api"

        if (
            self.polling_source in ("imap_only", "portal_and_imap")
            and self.imap_username
            and self.imap_password
        ):
            imap_bill = await self.hass.async_add_executor_job(self._fetch_from_imap_sync)
            if imap_bill:
                if fetched is None:
                    fetched = imap_bill
                    used_source = "imap"
                elif str(imap_bill.get("bill_no", "")).strip() == str(
                    fetched.get("bill_no", "")
                ).strip():
                    fetched = {**fetched, **imap_bill}

        if fetched:
            await self.async_ingest_bill(fetched, source=used_source)
        else:
            await self._async_save()

        return dict(self._state)

    async def _post_bescom_api(
        self, session: aiohttp.ClientSession, path: str, payload: dict[str, Any]
    ) -> dict[str, Any] | None:
        """Call an encrypted BESCOM WSS POST endpoint and decrypt its response."""
        url = f"{BESCOM_WSS_BASE}{path}"
        body = {"_cdata": _encrypt_bescom_cdata(payload)}
        try:
            async with session.post(
                url,
                json=body,
                headers=BESCOM_HEADERS,
                timeout=aiohttp.ClientTimeout(total=25),
            ) as resp:
                if resp.status != 200:
                    _LOGGER.debug("BESCOM API %s returned HTTP %s", path, resp.status)
                    return None
                data = await resp.json(content_type=None)
                if isinstance(data, dict) and "_cdata" in data:
                    return _decrypt_bescom_cdata(data["_cdata"])
                return data if isinstance(data, dict) else None
        except (aiohttp.ClientError, TimeoutError, ValueError) as err:
            _LOGGER.debug("BESCOM API %s failed for %s: %s", path, self.account_id, err)
            return None

    async def _fetch_from_bescom_portal(self) -> dict[str, Any] | None:
        """Fetch live consumer, billing history, and meter details from BESCOM portal APIs."""
        session = async_get_clientsession(self.hass)
        consumer_entity: dict[str, Any] = {}

        try:
            async with session.get(
                f"{BESCOM_CCB_BASE}/api/getCustomerEntity",
                params={"ConsumerAccountId": self.account_id},
                headers={"appServiceKey": BESCOM_APP_SERVICE_KEY},
                timeout=aiohttp.ClientTimeout(total=25),
            ) as resp:
                if resp.status == 200:
                    raw_entity = await resp.json(content_type=None)
                    if isinstance(raw_entity, dict):
                        consumer_entity = raw_entity.get("consumerEntity") or {}
        except (aiohttp.ClientError, TimeoutError, ValueError) as err:
            _LOGGER.debug("BESCOM getCustomerEntity failed for %s: %s", self.account_id, err)

        if not consumer_entity:
            enc_resp = await self._post_bescom_api(
                session,
                "/api/v1/getCustomerEntityFromCcbEncrypted",
                {"accountId": self.account_id},
            )
            if enc_resp:
                consumer_entity = enc_resp.get("consumerEntity") or {}

        history_resp = await self._post_bescom_api(
            session,
            "/api/getBillingHistory",
            {"accountId": self.account_id, "numOfMonths": 12},
        )
        bill_details_resp = await self._post_bescom_api(
            session,
            "/api/billdetails",
            {
                "accountNumber": self.account_id,
                "billCondition": None,
                "billDate": None,
                "billId": None,
                "cisDivision": 0,
                "selectedBillDate": None,
            },
        )
        ccc_resp = await self._post_bescom_api(
            session,
            "/api/v1/ccc/getAccountDetails",
            {"accountId": self.account_id},
        )
        payments_resp = await self._post_bescom_api(
            session,
            "/api/v1/paymentsHistoryDetails",
            {"AccountID": self.account_id},
        )

        bill_info = (bill_details_resp or {}).get("CustomerAccountBillInfo") or {}
        history_list = (history_resp or {}).get("billConsumptionDetails") or []
        latest_hist = history_list[0] if history_list else {}
        prev_hist = history_list[1] if len(history_list) > 1 else {}
        ccc_data = (ccc_resp or {}).get("data") or {}
        payments_list = (payments_resp or {}).get("data") or []
        latest_payment = payments_list[0] if payments_list else {}

        bill_id = (
            bill_info.get("billId")
            or (history_resp or {}).get("lastBillID")
            or latest_hist.get("billID")
        )
        if not bill_id:
            _LOGGER.warning(
                "No bill records returned by BESCOM portal for Account ID %s",
                self.account_id,
            )
            return None

        meter_resp = await self._post_bescom_api(
            session, "/api/getMeterDetails", {"billId": str(bill_id)}
        )
        meter = (
            meter_resp
            if isinstance(meter_resp, dict)
            and (
                meter_resp.get("status") == "SUCCESS"
                or meter_resp.get("statusMsg") == "SUCCESS"
                or "CurrentReading" in meter_resp
            )
            else {}
        )

        # Parse "total;arrears;current_demand" from billing history when available
        hist_parts = str(latest_hist.get("currentAmount", "")).split(";")
        hist_total = _safe_float(hist_parts[0]) if len(hist_parts) >= 1 else None
        hist_arrears = _safe_float(hist_parts[1]) if len(hist_parts) >= 2 else None
        hist_demand = _safe_float(hist_parts[2]) if len(hist_parts) >= 3 else None

        net_payable = _safe_float(bill_info.get("currentAmount"))
        if net_payable is None:
            net_payable = hist_total

        if net_payable is None:
            return None

        due_balance = _safe_float(consumer_entity.get("dueAmount"))
        if due_balance is None:
            due_balance = _safe_float(bill_info.get("dueAmount"))
        if due_balance is None:
            due_balance = net_payable
        status = "paid" if due_balance <= 0 else "unpaid"

        current_demand = hist_demand
        if current_demand is None:
            current_demand = _safe_float(bill_info.get("dueAmount"))
        if current_demand is None:
            current_demand = net_payable

        arrears = hist_arrears if hist_arrears is not None else _safe_float(bill_info.get("previousAmount"))
        if arrears is None:
            arrears = 0.0

        due_date = _parse_bescom_date(
            bill_info.get("dueDate") or consumer_entity.get("billDueDate")
        )
        bill_date = _parse_bescom_date(
            bill_info.get("billDate") or latest_hist.get("billDate")
        )
        start_date = _parse_bescom_date(meter.get("StartReadDateTime"))
        end_date = _parse_bescom_date(meter.get("EndReadDateTime"))
        reading_date = end_date or bill_date
        bill_period = (
            f"{start_date} to {end_date}"
            if start_date and end_date
            else (bill_date or None)
        )

        consumption = _safe_int(meter.get("Usage"))
        if consumption is None:
            consumption = _safe_int(latest_hist.get("sQAmount1"))

        prev_reading = _safe_int(meter.get("PreviousReading"))
        pres_reading = _safe_int(meter.get("CurrentReading"))
        prev_month_units = _safe_int(prev_hist.get("sQAmount1"))

        unit_samples = [
            u for u in (_safe_int(item.get("sQAmount1")) for item in history_list[:6]) if u is not None
        ]
        avg_monthly_units = (
            round(sum(unit_samples) / len(unit_samples), 1) if unit_samples else None
        )

        recent_bills = [
            {
                "bill_no": str(item.get("billID", "")),
                "bill_date": _parse_bescom_date(item.get("billDate")),
                "consumption_units": _safe_int(item.get("sQAmount1")),
                "net_payable": _safe_float(
                    str(item.get("currentAmount", "")).split(";")[0]
                ),
            }
            for item in history_list[:6]
        ]
        recent_payments = [
            {
                "payment_id": str(item.get("PaymentID", "")),
                "payment_date": _parse_bescom_dmy_date(item.get("PaymentDate")),
                "amount": _safe_float(item.get("PaymentAmount")),
            }
            for item in payments_list[:6]
        ]

        result: dict[str, Any] = {
            "bill_no": str(bill_id).strip(),
            "net_payable": net_payable,
            "due_balance": due_balance,
            "current_demand": current_demand,
            "arrears": arrears,
            "status": status,
            "constant": 1,
            "recent_bills": recent_bills,
            "recent_payments": recent_payments,
        }
        if consumption is not None:
            result["consumption_units"] = consumption
        if prev_month_units is not None:
            result["prev_month_consumption"] = prev_month_units
        if avg_monthly_units is not None:
            result["avg_monthly_consumption"] = avg_monthly_units
        if prev_reading is not None:
            result["prev_reading"] = prev_reading
        if pres_reading is not None:
            result["pres_reading"] = pres_reading
        if reading_date:
            result["reading_date"] = reading_date
        if bill_date:
            result["bill_date"] = bill_date
        if due_date:
            result["due_date"] = due_date
        if bill_period:
            result["bill_period"] = bill_period
        if meter.get("MeterID"):
            result["meter_id"] = str(meter["MeterID"])

        last_pay_amt = _safe_float(latest_payment.get("PaymentAmount"))
        last_pay_date = _parse_bescom_dmy_date(latest_payment.get("PaymentDate"))
        if last_pay_amt is not None:
            result["last_payment_amount"] = last_pay_amt
        if last_pay_date:
            result["last_payment_date"] = last_pay_date
        if latest_payment.get("PaymentID"):
            result["last_payment_id"] = str(latest_payment["PaymentID"])

        if ccc_data.get("RRNo"):
            result["rr_number"] = str(ccc_data["RRNo"]).strip()
        if ccc_data.get("ConsumerName") or consumer_entity.get("accountName"):
            result["consumer_name"] = str(
                ccc_data.get("ConsumerName") or consumer_entity.get("accountName")
            ).strip()
        if ccc_data.get("SubDivisionName") or consumer_entity.get("subdivisionName"):
            result["subdivision"] = str(
                ccc_data.get("SubDivisionName") or consumer_entity.get("subdivisionName")
            ).strip()
        if ccc_data.get("DivisionName"):
            result["division"] = str(ccc_data["DivisionName"]).strip()
        if ccc_data.get("SectionName"):
            result["section"] = str(ccc_data["SectionName"]).strip()
        if ccc_data.get("ApplicableTariff") or consumer_entity.get("tariff"):
            result["tariff"] = str(
                ccc_data.get("ApplicableTariff") or consumer_entity.get("tariff")
            ).strip()
        sanctioned_kw = _safe_float(
            ccc_data.get("SanctionLoadKW") or consumer_entity.get("loadKw")
        )
        if sanctioned_kw is not None:
            result["sanctioned_load_kw"] = sanctioned_kw
        supply_voltage = _safe_float(ccc_data.get("DrawelVoltageClass"))
        if supply_voltage is not None:
            result["supply_voltage"] = supply_voltage
        if consumer_entity.get("meterType"):
            result["meter_type"] = str(consumer_entity["meterType"]).strip()
        if consumer_entity.get("billCycCd"):
            result["bill_cycle"] = str(consumer_entity["billCycCd"]).strip()
        if consumer_entity.get("premId"):
            result["premise_id"] = str(consumer_entity["premId"]).strip()

        return result

    async def _fetch_from_bridge(self) -> dict[str, Any] | None:
        """Query optional local BESCOM portal Playwright/BBPS bridge."""
        session = async_get_clientsession(self.hass)
        try:
            async with session.post(
                self.bridge_url,
                json={"account_id": self.account_id, "rr_number": self.rr_number},
                timeout=aiohttp.ClientTimeout(total=30),
            ) as resp:
                if resp.status == 200:
                    payload = await resp.json()
                    if payload and payload.get("bill_no"):
                        return payload
        except (aiohttp.ClientError, TimeoutError) as err:
            _LOGGER.debug("BESCOM bridge unreachable (%s): %s", self.bridge_url, err)
        return None

    def _fetch_from_imap_sync(self) -> dict[str, Any] | None:
        """Scan IMAP inbox for BESCOM e-bill emails referencing this account_id."""
        mail: imaplib.IMAP4_SSL | None = None
        try:
            mail = imaplib.IMAP4_SSL(self.imap_host)
            mail.login(self.imap_username, self.imap_password)
            mail.select("INBOX")
            status, messages = mail.search(None, f'(BODY "{self.account_id}")')
            if status != "OK" or not messages or not messages[0]:
                return None

            latest_msg_id = messages[0].split()[-1]
            _, msg_data = mail.fetch(latest_msg_id, "(RFC822)")
            raw_bytes = msg_data[0][1]
            if not isinstance(raw_bytes, (bytes, bytearray)):
                return None

            msg = email.message_from_bytes(raw_bytes)
            body_text = ""
            if msg.is_multipart():
                for part in msg.walk():
                    ctype = part.get_content_type()
                    if ctype in ("text/plain", "text/html"):
                        payload = part.get_payload(decode=True)
                        if payload:
                            text = payload.decode("utf-8", errors="ignore")
                            if ctype == "text/html":
                                text = BeautifulSoup(text, "html.parser").get_text(" ")
                            body_text += " " + text
            else:
                payload = msg.get_payload(decode=True)
                if payload:
                    body_text = payload.decode("utf-8", errors="ignore")

            return parse_bescom_ebill_text(body_text, self.account_id)
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("IMAP BESCOM e-bill scan failed for %s: %s", self.account_id, err)
            return None
        finally:
            if mail is not None:
                try:
                    mail.logout()
                except Exception:  # noqa: BLE001
                    pass


def parse_bescom_ebill_text(text: str, account_id: str) -> dict[str, Any] | None:
    """Extract BESCOM bill fields from e-bill email text for a specific Account ID."""
    if account_id not in text:
        return None

    bill_no_match = re.search(r"Bill\s*No\s*[:#-]?\s*([A-Z0-9]{10,20})", text, re.I)
    payable_match = re.search(
        r"(?:Net\s*Payable|Bill\s*Amount)\s*[:Rs.\s₹]*([0-9,]+(?:\.[0-9]{1,2})?)",
        text,
        re.I,
    )
    due_match = re.search(
        r"Due\s*Date\s*[:#-]?\s*(\d{2}[/-]\d{2}[/-]\d{4})", text, re.I
    )
    units_match = re.search(
        r"Consumption\s*(?:\(Units\))?\s*[:#-]?\s*(\d+)", text, re.I
    )

    if not bill_no_match or not payable_match:
        return None

    net_payable = float(payable_match.group(1).replace(",", ""))
    result: dict[str, Any] = {
        "bill_no": bill_no_match.group(1).strip(),
        "net_payable": net_payable,
        "status": "unpaid",
    }
    if due_match:
        raw_due = due_match.group(1).replace("-", "/")
        day, month, year = raw_due.split("/")
        result["due_date"] = f"{year}-{month}-{day}"
    if units_match:
        result["consumption_units"] = int(units_match.group(1))
    return result
