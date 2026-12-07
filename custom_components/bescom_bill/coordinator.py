"""DataUpdateCoordinator for BESCOM Monthly Electricity Bill."""

from __future__ import annotations

from datetime import datetime, timedelta
import email
import imaplib
import logging
import re
from typing import Any

import aiohttp
from bs4 import BeautifulSoup

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.storage import Store
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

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

BESCOM_PORTAL_URL = "https://www.bescom.co.in/bescom/main/online-services"


class BescomDataUpdateCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    """Per-account coordinator polling BESCOM portal, IMAP alerts, or service pushes."""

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
        merged = {**prev, **bill_payload}
        bill_no = str(merged.get("bill_no", "")).strip()

        if bill_no and bill_no not in self._state["known_bill_nos"]:
            self._state["known_bill_nos"].append(bill_no)
            self._state["new_bill_available"] = merged.get("status", "unpaid") != "paid"
        elif merged.get("status") == "paid":
            self._state["new_bill_available"] = False

        self._state["latest_bill"] = merged
        self._state["last_checked"] = datetime.now().isoformat(timespec="seconds")
        self._state["last_source"] = source
        await self._async_save()
        self.async_set_updated_data(dict(self._state))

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

        if self.polling_source in ("portal_playwright", "portal_and_imap") and self.bridge_url:
            fetched = await self._fetch_from_bridge()

        if (
            fetched is None
            and self.polling_source in ("imap_only", "portal_and_imap")
            and self.imap_username
            and self.imap_password
        ):
            fetched = await self.hass.async_add_executor_job(self._fetch_from_imap_sync)

        if fetched is None and self.polling_source in ("portal_playwright", "portal_and_imap"):
            await self._probe_bescom_portal()

        if fetched:
            await self.async_ingest_bill(fetched, source=self.polling_source)

        await self._async_save()
        return dict(self._state)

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

    async def _probe_bescom_portal(self) -> None:
        """Verify BESCOM online services portal reachability."""
        session = async_get_clientsession(self.hass)
        try:
            async with session.get(
                BESCOM_PORTAL_URL, timeout=aiohttp.ClientTimeout(total=15)
            ) as resp:
                if resp.status >= 500:
                    raise UpdateFailed(f"BESCOM portal returned HTTP {resp.status}")
        except (aiohttp.ClientError, TimeoutError) as err:
            _LOGGER.debug("BESCOM portal probe skipped: %s", err)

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
