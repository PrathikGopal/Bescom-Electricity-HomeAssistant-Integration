import {
  BescomAccountEntry,
  getAccountEntitySlug,
} from './bescomBill';

export interface GeneratedFile {
  path: string;
  label: string;
  language: 'python' | 'json' | 'yaml' | 'markdown';
  description: string;
  content: string;
}

export function generateIntegrationFiles(): GeneratedFile[] {
  const manifestJson = JSON.stringify(
    {
      domain: 'bescom_bill',
      name: 'BESCOM Monthly Electricity Bill',
      codeowners: ['@PrathikGopal'],
      config_flow: true,
      documentation:
        'https://github.com/PrathikGopal/Bescom-Electricity-HomeAssistant-Integration',
      integration_type: 'service',
      iot_class: 'cloud_polling',
      issue_tracker:
        'https://github.com/PrathikGopal/Bescom-Electricity-HomeAssistant-Integration/issues',
      requirements: ['beautifulsoup4>=4.12.0', 'cryptography>=41.0.0'],
      version: '2026.12.1',
    },
    null,
    2
  );

  const constPy = `"""Constants for the BESCOM Monthly Electricity Bill integration."""

from __future__ import annotations

DOMAIN = "bescom_bill"
PLATFORMS = ["sensor", "binary_sensor"]

CONF_ACCOUNT_ID = "account_id"
CONF_ACCOUNT_LABEL = "account_label"
CONF_RR_NUMBER = "rr_number"
CONF_MR_CODE = "mr_code"
CONF_TARIFF = "tariff"
CONF_SANCTIONED_LOAD_KW = "sanctioned_load_kw"
CONF_GRUHA_JYOTHI_AVG = "gruha_jyothi_average"
CONF_BILLING_CYCLE_DAY = "billing_cycle_day"
CONF_POLL_INTERVAL_HOURS = "poll_interval_hours"
CONF_POLLING_SOURCE = "polling_source"
CONF_BRIDGE_URL = "bridge_url"
CONF_PORTAL_USERNAME = "portal_username"
CONF_PORTAL_PASSWORD = "portal_password"
CONF_IMAP_HOST = "imap_host"
CONF_IMAP_USERNAME = "imap_username"
CONF_IMAP_PASSWORD = "imap_password"

DEFAULT_TARIFF = "LT1"
DEFAULT_SANCTIONED_LOAD_KW = 5.0
DEFAULT_GRUHA_JYOTHI_AVG = 0.0
DEFAULT_BILLING_CYCLE_DAY = 5
DEFAULT_POLL_INTERVAL_HOURS = 6
DEFAULT_POLLING_SOURCE = "portal_and_imap"
DEFAULT_IMAP_HOST = "imap.gmail.com"

STORAGE_KEY = f"{DOMAIN}_bills"
STORAGE_VERSION = 1

SERVICE_PUSH_BILL = "push_bill"
SERVICE_MARK_PAID = "mark_paid"
SERVICE_REFRESH_BILL = "refresh_bill"
`;

  const initPy = `"""The BESCOM Monthly Electricity Bill integration (multi-account)."""

from __future__ import annotations

import logging
import voluptuous as vol

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers import config_validation as cv

from .const import (
    DOMAIN,
    PLATFORMS,
    SERVICE_MARK_PAID,
    SERVICE_PUSH_BILL,
    SERVICE_REFRESH_BILL,
)
from .coordinator import BescomDataUpdateCoordinator

_LOGGER = logging.getLogger(__name__)

PUSH_BILL_SCHEMA = vol.Schema(
    {
        vol.Required("account_id"): cv.string,
        vol.Required("bill_no"): cv.string,
        vol.Required("net_payable"): vol.Coerce(float),
        vol.Optional("consumption_units"): vol.Coerce(int),
        vol.Optional("prev_reading"): vol.Coerce(int),
        vol.Optional("pres_reading"): vol.Coerce(int),
        vol.Optional("reading_date"): cv.string,
        vol.Optional("due_date"): cv.string,
        vol.Optional("bill_period"): cv.string,
        vol.Optional("fixed_charges"): vol.Coerce(float),
        vol.Optional("energy_charges"): vol.Coerce(float),
        vol.Optional("fppca_charges"): vol.Coerce(float),
        vol.Optional("pg_surcharge"): vol.Coerce(float),
        vol.Optional("tax_amount"): vol.Coerce(float),
        vol.Optional("recorded_md_kw"): vol.Coerce(float),
        vol.Optional("power_factor"): vol.Coerce(float),
        vol.Optional("status", default="unpaid"): cv.string,
    }
)

ACCOUNT_FILTER_SCHEMA = vol.Schema(
    {
        vol.Optional("account_id"): cv.string,
    }
)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up a single BESCOM Account ID config entry."""
    coordinator = BescomDataUpdateCoordinator(hass, entry)
    await coordinator.async_initialize()
    await coordinator.async_config_entry_first_refresh()

    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    async def handle_push_bill(call: ServiceCall) -> None:
        account_id = str(call.data["account_id"]).strip()
        for coord in hass.data.get(DOMAIN, {}).values():
            if coord.account_id == account_id:
                await coord.async_ingest_bill(dict(call.data), source="service")
                return
        _LOGGER.warning("No configured BESCOM entry matches account_id %s", account_id)

    async def handle_mark_paid(call: ServiceCall) -> None:
        account_id = call.data.get("account_id")
        for coord in hass.data.get(DOMAIN, {}).values():
            if not account_id or coord.account_id == str(account_id).strip():
                await coord.async_mark_paid()

    async def handle_refresh_bill(call: ServiceCall) -> None:
        account_id = call.data.get("account_id")
        for coord in hass.data.get(DOMAIN, {}).values():
            if not account_id or coord.account_id == str(account_id).strip():
                await coord.async_request_refresh()

    if not hass.services.has_service(DOMAIN, SERVICE_PUSH_BILL):
        hass.services.async_register(
            DOMAIN, SERVICE_PUSH_BILL, handle_push_bill, schema=PUSH_BILL_SCHEMA
        )
        hass.services.async_register(
            DOMAIN, SERVICE_MARK_PAID, handle_mark_paid, schema=ACCOUNT_FILTER_SCHEMA
        )
        hass.services.async_register(
            DOMAIN, SERVICE_REFRESH_BILL, handle_refresh_bill, schema=ACCOUNT_FILTER_SCHEMA
        )

    entry.async_on_unload(entry.add_update_listener(_async_update_listener))
    return True


async def _async_update_listener(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Reload config entry when user updates options."""
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a BESCOM Account ID config entry."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        hass.data[DOMAIN].pop(entry.entry_id, None)
        if not hass.data[DOMAIN]:
            hass.services.async_remove(DOMAIN, SERVICE_PUSH_BILL)
            hass.services.async_remove(DOMAIN, SERVICE_MARK_PAID)
            hass.services.async_remove(DOMAIN, SERVICE_REFRESH_BILL)
    return unload_ok
`;

  const configFlowPy = `"""Config flow for BESCOM Monthly Electricity Bill (supports multiple accounts)."""

from __future__ import annotations

from typing import Any
import voluptuous as vol

from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.data_entry_flow import FlowResult

from .const import (
    CONF_ACCOUNT_ID,
    CONF_ACCOUNT_LABEL,
    CONF_BILLING_CYCLE_DAY,
    CONF_BRIDGE_URL,
    CONF_GRUHA_JYOTHI_AVG,
    CONF_IMAP_HOST,
    CONF_IMAP_PASSWORD,
    CONF_IMAP_USERNAME,
    CONF_MR_CODE,
    CONF_POLL_INTERVAL_HOURS,
    CONF_POLLING_SOURCE,
    CONF_PORTAL_PASSWORD,
    CONF_PORTAL_USERNAME,
    CONF_RR_NUMBER,
    CONF_SANCTIONED_LOAD_KW,
    CONF_TARIFF,
    DEFAULT_BILLING_CYCLE_DAY,
    DEFAULT_GRUHA_JYOTHI_AVG,
    DEFAULT_IMAP_HOST,
    DEFAULT_POLL_INTERVAL_HOURS,
    DEFAULT_POLLING_SOURCE,
    DEFAULT_SANCTIONED_LOAD_KW,
    DEFAULT_TARIFF,
    DOMAIN,
)

POLLING_SOURCES = {
    "portal_and_imap": "BESCOM Portal Direct API + IMAP E-Bill Alert",
    "portal_playwright": "BESCOM Portal Direct API / Sidecar Bridge",
    "imap_only": "IMAP E-Bill Email Alerts Only",
    "webhook_push": "Webhook / Service Push Only",
}


class BescomBillConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Handle post-install Add Integration flow for each BESCOM Account ID."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        errors: dict[str, str] = {}

        if user_input is not None:
            account_id = user_input[CONF_ACCOUNT_ID].strip()
            if not account_id.isdigit() or len(account_id) != 10:
                errors[CONF_ACCOUNT_ID] = "invalid_account_id"
            else:
                await self.async_set_unique_id(f"bescom_{account_id}")
                self._abort_if_unique_id_configured()

                label = user_input.get(CONF_ACCOUNT_LABEL, "").strip()
                entry_title = (
                    f"BESCOM {label} ({account_id})" if label else f"BESCOM {account_id}"
                )
                return self.async_create_entry(title=entry_title, data=user_input)

        schema = vol.Schema(
            {
                vol.Required(CONF_ACCOUNT_ID): str,
                vol.Optional(CONF_ACCOUNT_LABEL, default=""): str,
                vol.Optional(CONF_RR_NUMBER, default=""): str,
                vol.Optional(CONF_MR_CODE, default=""): str,
                vol.Optional(CONF_TARIFF, default=DEFAULT_TARIFF): str,
                vol.Optional(
                    CONF_SANCTIONED_LOAD_KW, default=DEFAULT_SANCTIONED_LOAD_KW
                ): vol.Coerce(float),
                vol.Optional(
                    CONF_GRUHA_JYOTHI_AVG, default=DEFAULT_GRUHA_JYOTHI_AVG
                ): vol.Coerce(float),
                vol.Required(
                    CONF_BILLING_CYCLE_DAY, default=DEFAULT_BILLING_CYCLE_DAY
                ): vol.All(vol.Coerce(int), vol.Range(min=1, max=28)),
                vol.Required(
                    CONF_POLL_INTERVAL_HOURS, default=DEFAULT_POLL_INTERVAL_HOURS
                ): vol.All(vol.Coerce(int), vol.Range(min=1, max=24)),
                vol.Required(
                    CONF_POLLING_SOURCE, default=DEFAULT_POLLING_SOURCE
                ): vol.In(POLLING_SOURCES),
                vol.Optional(CONF_BRIDGE_URL, default=""): str,
                vol.Optional(CONF_PORTAL_USERNAME, default=""): str,
                vol.Optional(CONF_PORTAL_PASSWORD, default=""): str,
                vol.Optional(CONF_IMAP_HOST, default=DEFAULT_IMAP_HOST): str,
                vol.Optional(CONF_IMAP_USERNAME, default=""): str,
                vol.Optional(CONF_IMAP_PASSWORD, default=""): str,
            }
        )

        return self.async_show_form(step_id="user", data_schema=schema, errors=errors)

    @staticmethod
    @callback
    def async_get_options_flow(
        config_entry: config_entries.ConfigEntry,
    ) -> BescomOptionsFlow:
        return BescomOptionsFlow(config_entry)


class BescomOptionsFlow(config_entries.OptionsFlow):
    """Per-account options flow for updating polling and credentials."""

    def __init__(self, config_entry: config_entries.ConfigEntry) -> None:
        self._config_entry = config_entry

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        if user_input is not None:
            return self.async_create_entry(title="", data=user_input)

        current = {**self._config_entry.data, **self._config_entry.options}
        schema = vol.Schema(
            {
                vol.Required(
                    CONF_POLL_INTERVAL_HOURS,
                    default=current.get(CONF_POLL_INTERVAL_HOURS, DEFAULT_POLL_INTERVAL_HOURS),
                ): vol.All(vol.Coerce(int), vol.Range(min=1, max=24)),
                vol.Required(
                    CONF_BILLING_CYCLE_DAY,
                    default=current.get(CONF_BILLING_CYCLE_DAY, DEFAULT_BILLING_CYCLE_DAY),
                ): vol.All(vol.Coerce(int), vol.Range(min=1, max=28)),
                vol.Required(
                    CONF_POLLING_SOURCE,
                    default=current.get(CONF_POLLING_SOURCE, DEFAULT_POLLING_SOURCE),
                ): vol.In(POLLING_SOURCES),
                vol.Optional(
                    CONF_BRIDGE_URL,
                    default=current.get(CONF_BRIDGE_URL, ""),
                ): str,
                vol.Optional(
                    CONF_IMAP_HOST,
                    default=current.get(CONF_IMAP_HOST, DEFAULT_IMAP_HOST),
                ): str,
                vol.Optional(
                    CONF_IMAP_USERNAME,
                    default=current.get(CONF_IMAP_USERNAME, ""),
                ): str,
                vol.Optional(
                    CONF_IMAP_PASSWORD,
                    default=current.get(CONF_IMAP_PASSWORD, ""),
                ): str,
            }
        )
        return self.async_show_form(step_id="init", data_schema=schema)
`;

  const coordinatorPy = `"""DataUpdateCoordinator for BESCOM Monthly Electricity Bill."""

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
    if re.match(r"^\\d{4}-\\d{2}-\\d{2}", text):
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
    if re.match(r"^\\d{4}-\\d{2}-\\d{2}", text):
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

    bill_no_match = re.search(r"Bill\\s*No\\s*[:#-]?\\s*([A-Z0-9]{10,20})", text, re.I)
    payable_match = re.search(
        r"(?:Net\\s*Payable|Bill\\s*Amount)\\s*[:Rs.\\s₹]*([0-9,]+(?:\\.[0-9]{1,2})?)",
        text,
        re.I,
    )
    due_match = re.search(
        r"Due\\s*Date\\s*[:#-]?\\s*(\\d{2}[/-]\\d{2}[/-]\\d{4})", text, re.I
    )
    units_match = re.search(
        r"Consumption\\s*(?:\\(Units\\))?\\s*[:#-]?\\s*(\\d+)", text, re.I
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
`;

  const sensorPy = `"""Sensor platform for BESCOM Monthly Electricity Bill."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Any, Callable

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import UnitOfElectricPotential, UnitOfEnergy, UnitOfPower
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import CONF_RR_NUMBER, CONF_TARIFF, DOMAIN
from .coordinator import BescomDataUpdateCoordinator


@dataclass(frozen=True, kw_only=True)
class BescomSensorDescription(SensorEntityDescription):
    """Describes a BESCOM bill sensor."""

    value_fn: Callable[[dict[str, Any]], Any]
    attr_fn: Callable[[dict[str, Any]], dict[str, Any]] | None = None


def _parse_iso_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        return None


def _days_until_due(bill: dict[str, Any]) -> int | None:
    if bill.get("status") == "paid":
        return 0
    due = _parse_iso_date(bill.get("due_date"))
    if not due:
        return None
    return (due - date.today()).days


SENSORS: tuple[BescomSensorDescription, ...] = (
    BescomSensorDescription(
        key="net_payable",
        name="Net Payable",
        icon="mdi:currency-inr",
        device_class=SensorDeviceClass.MONETARY,
        state_class=SensorStateClass.TOTAL,
        native_unit_of_measurement="INR",
        value_fn=lambda bill: float(bill["net_payable"]) if "net_payable" in bill else None,
        attr_fn=lambda bill: {
            "bill_no": bill.get("bill_no"),
            "bill_date": bill.get("bill_date"),
            "bill_period": bill.get("bill_period"),
            "due_date": bill.get("due_date"),
            "due_balance": bill.get("due_balance"),
            "current_demand": bill.get("current_demand"),
            "arrears": bill.get("arrears"),
            "payment_status": bill.get("status"),
            "consumer_name": bill.get("consumer_name"),
            "subdivision": bill.get("subdivision"),
            "division": bill.get("division"),
            "section": bill.get("section"),
            "tariff": bill.get("tariff"),
            "sanctioned_load_kw": bill.get("sanctioned_load_kw"),
            "supply_voltage": bill.get("supply_voltage"),
            "meter_type": bill.get("meter_type"),
            "bill_cycle": bill.get("bill_cycle"),
            "premise_id": bill.get("premise_id"),
            "recent_bills": bill.get("recent_bills"),
            "recent_payments": bill.get("recent_payments"),
            "fixed_charges": bill.get("fixed_charges"),
            "energy_charges": bill.get("energy_charges"),
            "fppca_charges": bill.get("fppca_charges"),
            "pg_surcharge": bill.get("pg_surcharge"),
            "tax_amount": bill.get("tax_amount"),
        },
    ),
    BescomSensorDescription(
        key="due_balance",
        name="Due Balance",
        icon="mdi:cash-clock",
        device_class=SensorDeviceClass.MONETARY,
        state_class=SensorStateClass.TOTAL,
        native_unit_of_measurement="INR",
        value_fn=lambda bill: float(bill["due_balance"]) if "due_balance" in bill else None,
    ),
    BescomSensorDescription(
        key="current_demand",
        name="Current Demand",
        icon="mdi:receipt-text-outline",
        device_class=SensorDeviceClass.MONETARY,
        native_unit_of_measurement="INR",
        value_fn=lambda bill: (
            float(bill["current_demand"]) if "current_demand" in bill else None
        ),
    ),
    BescomSensorDescription(
        key="arrears",
        name="Arrears",
        icon="mdi:history",
        device_class=SensorDeviceClass.MONETARY,
        native_unit_of_measurement="INR",
        value_fn=lambda bill: float(bill["arrears"]) if "arrears" in bill else None,
    ),
    BescomSensorDescription(
        key="consumption",
        name="Consumption",
        icon="mdi:flash",
        device_class=SensorDeviceClass.ENERGY,
        state_class=SensorStateClass.TOTAL,
        native_unit_of_measurement=UnitOfEnergy.KILO_WATT_HOUR,
        value_fn=lambda bill: (
            int(bill["consumption_units"]) if "consumption_units" in bill else None
        ),
        attr_fn=lambda bill: {
            "previous_reading": bill.get("prev_reading"),
            "present_reading": bill.get("pres_reading"),
            "constant": bill.get("constant"),
        },
    ),
    BescomSensorDescription(
        key="meter_reading",
        name="Meter Reading",
        icon="mdi:counter",
        device_class=SensorDeviceClass.ENERGY,
        state_class=SensorStateClass.TOTAL_INCREASING,
        native_unit_of_measurement=UnitOfEnergy.KILO_WATT_HOUR,
        value_fn=lambda bill: int(bill["pres_reading"]) if "pres_reading" in bill else None,
        attr_fn=lambda bill: {"reading_date": bill.get("reading_date")},
    ),
    BescomSensorDescription(
        key="previous_meter_reading",
        name="Previous Meter Reading",
        icon="mdi:counter",
        device_class=SensorDeviceClass.ENERGY,
        native_unit_of_measurement=UnitOfEnergy.KILO_WATT_HOUR,
        value_fn=lambda bill: int(bill["prev_reading"]) if "prev_reading" in bill else None,
    ),
    BescomSensorDescription(
        key="prev_month_consumption",
        name="Previous Month Consumption",
        icon="mdi:flash-outline",
        device_class=SensorDeviceClass.ENERGY,
        native_unit_of_measurement=UnitOfEnergy.KILO_WATT_HOUR,
        value_fn=lambda bill: (
            int(bill["prev_month_consumption"])
            if "prev_month_consumption" in bill
            else None
        ),
    ),
    BescomSensorDescription(
        key="avg_monthly_consumption",
        name="Average Monthly Consumption",
        icon="mdi:chart-line",
        device_class=SensorDeviceClass.ENERGY,
        native_unit_of_measurement=UnitOfEnergy.KILO_WATT_HOUR,
        value_fn=lambda bill: (
            float(bill["avg_monthly_consumption"])
            if "avg_monthly_consumption" in bill
            else None
        ),
    ),
    BescomSensorDescription(
        key="due_date",
        name="Due Date",
        icon="mdi:calendar-clock",
        device_class=SensorDeviceClass.DATE,
        value_fn=lambda bill: _parse_iso_date(bill.get("due_date")),
    ),
    BescomSensorDescription(
        key="bill_date",
        name="Bill Date",
        icon="mdi:calendar-check",
        device_class=SensorDeviceClass.DATE,
        value_fn=lambda bill: _parse_iso_date(bill.get("bill_date")),
    ),
    BescomSensorDescription(
        key="days_until_due",
        name="Days Until Due",
        icon="mdi:timer-sand",
        native_unit_of_measurement="days",
        value_fn=_days_until_due,
    ),
    BescomSensorDescription(
        key="bill_period",
        name="Bill Period",
        icon="mdi:calendar-range",
        value_fn=lambda bill: bill.get("bill_period"),
    ),
    BescomSensorDescription(
        key="bill_number",
        name="Bill Number",
        icon="mdi:identifier",
        value_fn=lambda bill: bill.get("bill_no"),
    ),
    BescomSensorDescription(
        key="payment_status",
        name="Payment Status",
        icon="mdi:check-decagram",
        value_fn=lambda bill: (
            str(bill["status"]).capitalize() if bill.get("status") else None
        ),
    ),
    BescomSensorDescription(
        key="last_payment_amount",
        name="Last Payment Amount",
        icon="mdi:credit-card-check-outline",
        device_class=SensorDeviceClass.MONETARY,
        native_unit_of_measurement="INR",
        value_fn=lambda bill: (
            float(bill["last_payment_amount"])
            if "last_payment_amount" in bill
            else None
        ),
        attr_fn=lambda bill: {"payment_id": bill.get("last_payment_id")},
    ),
    BescomSensorDescription(
        key="last_payment_date",
        name="Last Payment Date",
        icon="mdi:calendar-check-outline",
        device_class=SensorDeviceClass.DATE,
        value_fn=lambda bill: _parse_iso_date(bill.get("last_payment_date")),
    ),
    BescomSensorDescription(
        key="sanctioned_load",
        name="Sanctioned Load",
        icon="mdi:transmission-tower",
        device_class=SensorDeviceClass.POWER,
        native_unit_of_measurement=UnitOfPower.KILO_WATT,
        value_fn=lambda bill: (
            float(bill["sanctioned_load_kw"]) if "sanctioned_load_kw" in bill else None
        ),
    ),
    BescomSensorDescription(
        key="supply_voltage",
        name="Supply Voltage",
        icon="mdi:sine-wave",
        device_class=SensorDeviceClass.VOLTAGE,
        native_unit_of_measurement=UnitOfElectricPotential.VOLT,
        value_fn=lambda bill: (
            float(bill["supply_voltage"]) if "supply_voltage" in bill else None
        ),
    ),
    BescomSensorDescription(
        key="tariff",
        name="Tariff",
        icon="mdi:tag-outline",
        value_fn=lambda bill: bill.get("tariff"),
    ),
    BescomSensorDescription(
        key="rr_number",
        name="RR Number",
        icon="mdi:card-account-details-outline",
        value_fn=lambda bill: bill.get("rr_number"),
    ),
    BescomSensorDescription(
        key="meter_type",
        name="Meter Type",
        icon="mdi:meter-electric-outline",
        value_fn=lambda bill: bill.get("meter_type"),
    ),
    BescomSensorDescription(
        key="subdivision",
        name="Subdivision",
        icon="mdi:office-building-marker-outline",
        value_fn=lambda bill: bill.get("subdivision"),
    ),
    BescomSensorDescription(
        key="consumer_name",
        name="Consumer Name",
        icon="mdi:account-outline",
        value_fn=lambda bill: bill.get("consumer_name"),
    ),
    BescomSensorDescription(
        key="fixed_charges",
        name="Fixed Charges",
        icon="mdi:transmission-tower",
        device_class=SensorDeviceClass.MONETARY,
        native_unit_of_measurement="INR",
        value_fn=lambda bill: (
            float(bill["fixed_charges"]) if "fixed_charges" in bill else None
        ),
    ),
    BescomSensorDescription(
        key="energy_charges",
        name="Energy Charges",
        icon="mdi:lightning-bolt-outline",
        device_class=SensorDeviceClass.MONETARY,
        native_unit_of_measurement="INR",
        value_fn=lambda bill: (
            float(bill["energy_charges"]) if "energy_charges" in bill else None
        ),
    ),
    BescomSensorDescription(
        key="recorded_md",
        name="Recorded MD",
        icon="mdi:gauge",
        device_class=SensorDeviceClass.POWER,
        native_unit_of_measurement=UnitOfPower.KILO_WATT,
        value_fn=lambda bill: (
            float(bill["recorded_md_kw"]) if "recorded_md_kw" in bill else None
        ),
    ),
    BescomSensorDescription(
        key="power_factor",
        name="Power Factor",
        icon="mdi:sine-wave",
        device_class=SensorDeviceClass.POWER_FACTOR,
        value_fn=lambda bill: (
            float(bill["power_factor"]) if "power_factor" in bill else None
        ),
    ),
)


def build_device_info(
    coordinator: BescomDataUpdateCoordinator, entry: ConfigEntry
) -> DeviceInfo:
    """Build per-account Home Assistant device metadata."""
    device_name = (
        f"BESCOM {coordinator.account_label}"
        if coordinator.account_label
        else f"BESCOM {coordinator.account_id}"
    )
    bill = coordinator.data.get("latest_bill") if coordinator.data else None
    rr = (bill or {}).get("rr_number") or entry.data.get(CONF_RR_NUMBER, "")
    tariff = (bill or {}).get("tariff") or entry.data.get(CONF_TARIFF, "LT1")
    model = f"Tariff {tariff} · RR {rr}" if rr else f"Tariff {tariff}"
    return DeviceInfo(
        identifiers={(DOMAIN, coordinator.account_id)},
        name=device_name,
        manufacturer="BESCOM Bengaluru",
        model=model,
        entry_type=DeviceEntryType.SERVICE,
    )


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up BESCOM sensors for a configured Account ID, omitting Unknown fields."""
    coordinator: BescomDataUpdateCoordinator = hass.data[DOMAIN][entry.entry_id]
    bill = coordinator.data.get("latest_bill") if coordinator.data else None

    if bill:
        descriptions = [
            description
            for description in SENSORS
            if description.value_fn(bill) is not None
        ]
    else:
        core_keys = {"net_payable", "consumption", "meter_reading", "due_date"}
        descriptions = [
            description for description in SENSORS if description.key in core_keys
        ]

    ent_reg = er.async_get(hass)
    active_unique_ids = {
        f"bescom_{coordinator.account_id}_{description.key}"
        for description in descriptions
    }
    for entity_entry in er.async_entries_for_config_entry(ent_reg, entry.entry_id):
        if (
            entity_entry.domain == "sensor"
            and entity_entry.unique_id not in active_unique_ids
        ):
            ent_reg.async_remove(entity_entry.entity_id)

    async_add_entities(
        BescomBillSensor(coordinator, entry, description)
        for description in descriptions
    )


class BescomBillSensor(CoordinatorEntity[BescomDataUpdateCoordinator], SensorEntity):
    """Represents a BESCOM electricity bill metric for one Account ID."""

    entity_description: BescomSensorDescription
    _attr_has_entity_name = True

    def __init__(
        self,
        coordinator: BescomDataUpdateCoordinator,
        entry: ConfigEntry,
        description: BescomSensorDescription,
    ) -> None:
        super().__init__(coordinator)
        self.entity_description = description
        self._attr_unique_id = f"bescom_{coordinator.account_id}_{description.key}"
        self._attr_device_info = build_device_info(coordinator, entry)

    @property
    def native_value(self) -> Any:
        bill = self.coordinator.data.get("latest_bill")
        if not bill:
            return None
        return self.entity_description.value_fn(bill)

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        attrs: dict[str, Any] = {
            "account_id": self.coordinator.account_id,
            "rr_number": self.coordinator.rr_number or None,
            "last_checked": self.coordinator.data.get("last_checked"),
        }
        bill = self.coordinator.data.get("latest_bill")
        if bill and self.entity_description.attr_fn:
            attrs.update(self.entity_description.attr_fn(bill))
        return attrs
`;

  const binarySensorPy = `"""Binary sensor platform for BESCOM Monthly Electricity Bill."""

from __future__ import annotations

from datetime import date
from typing import Any

from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass,
    BinarySensorEntity,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import BescomDataUpdateCoordinator
from .sensor import build_device_info


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up BESCOM binary sensors for a configured Account ID."""
    coordinator: BescomDataUpdateCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        [
            BescomNewBillAvailableBinarySensor(coordinator, entry),
            BescomBillOverdueBinarySensor(coordinator, entry),
        ]
    )


class BescomNewBillAvailableBinarySensor(
    CoordinatorEntity[BescomDataUpdateCoordinator], BinarySensorEntity
):
    """Indicates when a new monthly BESCOM bill is available and unpaid."""

    _attr_has_entity_name = True
    _attr_name = "New Bill Available"
    _attr_device_class = BinarySensorDeviceClass.UPDATE
    _attr_icon = "mdi:file-document-alert-outline"

    def __init__(self, coordinator: BescomDataUpdateCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"bescom_{coordinator.account_id}_new_bill_available"
        self._attr_device_info = build_device_info(coordinator, entry)

    @property
    def is_on(self) -> bool:
        return bool(self.coordinator.data.get("new_bill_available", False))

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        bill = self.coordinator.data.get("latest_bill") or {}
        return {
            "account_id": self.coordinator.account_id,
            "bill_no": bill.get("bill_no"),
            "bill_period": bill.get("bill_period"),
            "net_payable": bill.get("net_payable"),
            "due_date": bill.get("due_date"),
        }


class BescomBillOverdueBinarySensor(
    CoordinatorEntity[BescomDataUpdateCoordinator], BinarySensorEntity
):
    """Indicates when the latest unpaid BESCOM bill is past its due date."""

    _attr_has_entity_name = True
    _attr_name = "Bill Overdue"
    _attr_device_class = BinarySensorDeviceClass.PROBLEM
    _attr_icon = "mdi:alert-circle-outline"

    def __init__(self, coordinator: BescomDataUpdateCoordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"bescom_{coordinator.account_id}_bill_overdue"
        self._attr_device_info = build_device_info(coordinator, entry)

    @property
    def is_on(self) -> bool:
        bill = self.coordinator.data.get("latest_bill")
        if not bill or bill.get("status") == "paid":
            return False
        due_str = bill.get("due_date")
        if not due_str:
            return False
        try:
            return date.today() > date.fromisoformat(due_str)
        except ValueError:
            return False
`;

  const servicesYaml = `push_bill:
  name: Push BESCOM Bill
  description: Push a newly issued BESCOM monthly bill into Home Assistant for a specific Account ID.
  fields:
    account_id:
      name: 10-Digit Account ID
      required: true
      example: "1234567890"
      selector:
        text:
    bill_no:
      name: Bill Number
      required: true
      example: "43340726C050061"
      selector:
        text:
    net_payable:
      name: Net Payable (INR)
      required: true
      example: 2332.00
      selector:
        number:
          min: 0
          max: 100000
          step: 0.01
    consumption_units:
      name: Consumption (kWh)
      example: 207
      selector:
        number:
          min: 0
          max: 10000
    due_date:
      name: Due Date (YYYY-MM-DD)
      example: "2026-12-19"
      selector:
        text:

mark_paid:
  name: Mark Current Bill Paid
  description: Clears the New Bill Available flag for the specified Account ID (or all accounts if omitted).
  fields:
    account_id:
      name: 10-Digit Account ID (Optional)
      selector:
        text:

refresh_bill:
  name: Refresh BESCOM Bill
  description: Trigger an immediate poll for one Account ID or all configured BESCOM accounts.
  fields:
    account_id:
      name: 10-Digit Account ID (Optional)
      selector:
        text:
`;

  const translationsJson = JSON.stringify(
    {
      config: {
        step: {
          user: {
            title: 'Add BESCOM Account',
            description:
              'Enter a 10-digit BESCOM Account ID to track monthly bills. Repeat Add Integration to configure additional meters or properties.',
            data: {
              account_id: '10-Digit BESCOM Account ID',
              account_label: 'Account Nickname (e.g. Home, Office)',
              rr_number: 'RR Number (Optional)',
              mr_code: 'M.R Code (Optional)',
              tariff: 'Tariff Category',
              sanctioned_load_kw: 'Sanctioned Load (kW)',
              gruha_jyothi_average: 'Gruha Jyothi FY22-23 Average (kWh)',
              billing_cycle_day: 'Monthly Reading Day (1-28)',
              poll_interval_hours: 'Poll Interval (Hours)',
              polling_source: 'Bill Retrieval Method',
              bridge_url: 'Optional Sidecar Bridge URL',
              portal_username: 'BESCOM Portal Username (Optional)',
              portal_password: 'BESCOM Portal Password (Optional)',
              imap_host: 'IMAP Host (for E-Bill Emails)',
              imap_username: 'IMAP Email (Optional)',
              imap_password: 'IMAP App Password (Optional)',
            },
          },
        },
        error: {
          invalid_account_id: 'Account ID must be a 10-digit BESCOM number.',
        },
        abort: {
          already_configured: 'This BESCOM Account ID is already configured.',
        },
      },
      options: {
        step: {
          init: {
            title: 'BESCOM Account Options',
            data: {
              poll_interval_hours: 'Poll Interval (Hours)',
              billing_cycle_day: 'Monthly Reading Day (1-28)',
              polling_source: 'Bill Retrieval Method',
              bridge_url: 'Sidecar Bridge URL',
              imap_host: 'IMAP Host',
              imap_username: 'IMAP Email',
              imap_password: 'IMAP App Password',
            },
          },
        },
      },
    },
    null,
    2
  );

  const hacsJson = JSON.stringify(
    {
      name: 'BESCOM Monthly Electricity Bill',
      render_readme: true,
      homeassistant: '2024.12.0',
    },
    null,
    2
  );

  const readmeMd = `<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="custom_components/bescom_bill/brand/dark_logo.png">
    <source media="(prefers-color-scheme: light)" srcset="custom_components/bescom_bill/brand/logo.png">
    <img alt="BESCOM Monthly Electricity Bill" src="custom_components/bescom_bill/brand/logo.png" width="360">
  </picture>
</p>

# BESCOM Monthly Electricity Bill — Home Assistant Integration

A multi-account Home Assistant custom integration for **BESCOM** (Bangalore Electricity Supply Company Limited). Install once and add one or more 10-digit BESCOM Account IDs directly from Home Assistant's **Add Integration** UI to track monthly bills, payment status, meter readings, and due dates—complete with local BESCOM brand icons and logos.

## Installation

### Option 1: Via HACS (Custom Repository / Add from Link)

1. Open **HACS** in Home Assistant.
2. In **HACS 2.x** (Marketplace UI), open **Browse** -> **Add from link** (top-right). *(In older HACS 1.x, open **Integrations** -> **⋮** -> **Custom repositories**.)*
3. Paste your GitHub repository URL, set **Type / Category** to **Integration**, and click **Add**.
4. Search for **BESCOM Monthly Electricity Bill** in HACS and click **Download**.
5. **Restart Home Assistant** (\`Settings -> System -> Restart\`).

### Option 2: Manual Installation

1. Unzip and copy \`custom_components/bescom_bill/\` (including the \`brand/\` icon/logo assets) into your Home Assistant \`/config/custom_components/\` folder.
2. **Restart Home Assistant** so the integration and local BESCOM brand assets are discovered.

## Post-Install Setup (Single or Multiple Account IDs)

1. Go to **Settings -> Devices & Services -> + Add Integration**.
2. Search for **BESCOM Monthly Electricity Bill**.
3. Enter your **10-digit BESCOM Account ID**, an optional **Account Nickname** (e.g. \`Home\`, \`Office\`), and your preferred retrieval method (\`BESCOM Portal Direct API + IMAP E-Bill Alert\` is recommended and polls BESCOM automatically using only your Account ID).
4. Click **Add Integration** again to add additional BESCOM Account IDs. Each account creates its own Home Assistant device and namespaced entities (e.g. \`sensor.bescom_home_net_payable\`, \`sensor.bescom_office_net_payable\`).

## Energy Dashboard Setup

Add each account's \`sensor.bescom_<nickname>_meter_reading\` entity under **Settings -> Dashboards -> Energy -> Electricity grid -> Grid consumption**.

## Lovelace UI Example

\`\`\`yaml
type: vertical-stack
cards:
  - type: conditional
    conditions:
      - condition: state
        entity: binary_sensor.bescom_home_new_bill_available
        state: "on"
    card:
      type: markdown
      title: New BESCOM Monthly Bill Available
      content: >-
        **Account ID:** {{ state_attr('sensor.bescom_home_net_payable', 'account_id') }}
        **Bill Period:** {{ states('sensor.bescom_home_bill_period') }}
        **Due Balance:** ₹{{ states('sensor.bescom_home_due_balance') }}
        **Due Date:** {{ states('sensor.bescom_home_due_date') }}

  - type: grid
    columns: 2
    square: false
    cards:
      - type: tile
        entity: sensor.bescom_home_net_payable
        name: Net Payable
        icon: mdi:currency-inr
        color: blue
      - type: tile
        entity: sensor.bescom_home_consumption
        name: Monthly Units
        icon: mdi:flash
        color: amber
      - type: tile
        entity: sensor.bescom_home_due_date
        name: Payment Due Date
        icon: mdi:calendar-clock
      - type: tile
        entity: binary_sensor.bescom_home_bill_overdue
        name: Overdue Status
        icon: mdi:alert-circle-outline

  - type: entities
    title: BESCOM Bill Breakdown
    show_header_toggle: false
    entities:
      - entity: sensor.bescom_home_payment_status
        name: Payment Status
      - entity: sensor.bescom_home_due_balance
        name: Due Balance
      - entity: sensor.bescom_home_current_demand
        name: Current Demand
      - entity: sensor.bescom_home_bill_period
        name: Bill Period
      - entity: sensor.bescom_home_meter_reading
        name: Present Meter Reading
      - entity: sensor.bescom_home_previous_meter_reading
        name: Previous Meter Reading
      - entity: sensor.bescom_home_days_until_due
        name: Days Until Due
      - entity: sensor.bescom_home_last_payment_amount
        name: Last Payment Amount
      - entity: sensor.bescom_home_last_payment_date
        name: Last Payment Date
      - entity: sensor.bescom_home_sanctioned_load
        name: Sanctioned Load
      - type: button
        name: Mark Current Bill as Paid
        action_name: Mark Paid
        tap_action:
          action: call-service
          service: bescom_bill.mark_paid
          data:
            account_id: "1234567890"
\`\`\`

## Automation Examples

\`\`\`yaml
- id: bescom_new_monthly_bill_alert
  alias: "BESCOM (Home): Notify when new monthly bill is available"
  trigger:
    - platform: state
      entity_id: binary_sensor.bescom_home_new_bill_available
      from: "off"
      to: "on"
  action:
    - service: notify.mobile_app_phone
      data:
        title: "New BESCOM Bill · Home"
        message: >-
          Bill {{ states('sensor.bescom_home_bill_number') }} ({{ states('sensor.bescom_home_bill_period') }})
          for {{ states('sensor.bescom_home_consumption') }} kWh is ₹{{ states('sensor.bescom_home_due_balance') }}.
          Due on {{ states('sensor.bescom_home_due_date') }}.

- id: bescom_bill_due_reminder
  alias: "BESCOM (Home): Payment reminder 3 days before due date"
  trigger:
    - platform: time
      at: "09:30:00"
  condition:
    - condition: state
      entity_id: binary_sensor.bescom_home_new_bill_available
      state: "on"
    - condition: numeric_state
      entity_id: sensor.bescom_home_days_until_due
      below: 4
      above: 0
  action:
    - service: notify.mobile_app_phone
      data:
        title: "BESCOM Bill Due in {{ states('sensor.bescom_home_days_until_due') }} Days"
        message: >-
          ₹{{ states('sensor.bescom_home_due_balance') }} is due on
          {{ states('sensor.bescom_home_due_date') }}.

- id: bescom_bill_paid_confirmation
  alias: "BESCOM (Home): Notify when bill payment is recorded"
  trigger:
    - platform: state
      entity_id: sensor.bescom_home_payment_status
      from: "Unpaid"
      to: "Paid"
  action:
    - service: notify.mobile_app_phone
      data:
        title: "BESCOM Payment Confirmed · Home"
        message: >-
          Payment of ₹{{ states('sensor.bescom_home_last_payment_amount') }}
          recorded on {{ states('sensor.bescom_home_last_payment_date') }}.
\`\`\`

## License

Licensed under the **MIT License** — see \`LICENSE\` for details.
`;

  return [
    {
      path: 'custom_components/bescom_bill/__init__.py',
      label: '__init__.py',
      language: 'python',
      description: 'Multi-entry integration setup, per-account coordinator routing, and HA services',
      content: initPy,
    },
    {
      path: 'custom_components/bescom_bill/manifest.json',
      label: 'manifest.json',
      language: 'json',
      description: 'Home Assistant integration metadata and Python dependencies',
      content: manifestJson,
    },
    {
      path: 'custom_components/bescom_bill/const.py',
      label: 'const.py',
      language: 'python',
      description: 'Generic integration constants and config keys (no hardcoded Account IDs)',
      content: constPy,
    },
    {
      path: 'custom_components/bescom_bill/config_flow.py',
      label: 'config_flow.py',
      language: 'python',
      description: 'Post-install Add Integration UI flow supporting multiple BESCOM Account IDs',
      content: configFlowPy,
    },
    {
      path: 'custom_components/bescom_bill/coordinator.py',
      label: 'coordinator.py',
      language: 'python',
      description: 'Per-account DataUpdateCoordinator with isolated Store persistence, IMAP parser, and bridge polling',
      content: coordinatorPy,
    },
    {
      path: 'custom_components/bescom_bill/sensor.py',
      label: 'sensor.py',
      language: 'python',
      description: 'Per-account DeviceInfo and monetary, energy, demand, power factor, and due date sensors',
      content: sensorPy,
    },
    {
      path: 'custom_components/bescom_bill/binary_sensor.py',
      label: 'binary_sensor.py',
      language: 'python',
      description: 'Per-account New Bill Available and Bill Overdue binary sensors',
      content: binarySensorPy,
    },
    {
      path: 'custom_components/bescom_bill/services.yaml',
      label: 'services.yaml',
      language: 'yaml',
      description: 'Account-aware service schemas for push_bill, mark_paid, and refresh_bill',
      content: servicesYaml,
    },
    {
      path: 'custom_components/bescom_bill/strings.json',
      label: 'strings.json',
      language: 'json',
      description: 'Post-install multi-account config flow labels and validation errors',
      content: translationsJson,
    },
    {
      path: 'custom_components/bescom_bill/translations/en.json',
      label: 'translations/en.json',
      language: 'json',
      description: 'English translation bundle for Home Assistant UI',
      content: translationsJson,
    },
    {
      path: 'hacs.json',
      label: 'hacs.json',
      language: 'json',
      description: 'HACS custom repository manifest',
      content: hacsJson,
    },
    {
      path: 'README.md',
      label: 'README.md',
      language: 'markdown',
      description: 'Post-install multi-account setup and Energy Dashboard guide',
      content: readmeMd,
    },
  ];
}

export function generateLovelaceYaml(accounts: BescomAccountEntry[]): string {
  const accountSections = accounts
    .map(({ config }) => {
      const slug = getAccountEntitySlug(config);
      const label = config.accountLabel.trim() || config.accountId;
      return `          - type: conditional
            conditions:
              - condition: state
                entity: binary_sensor.${slug}_new_bill_available
                state: "on"
            card:
              type: markdown
              title: "New BESCOM Bill: ${label}"
              content: >-
                **Account ID:** ${config.accountId}${config.rrNumber ? ` (${config.rrNumber})` : ''}
                **Bill Period:** {{ state_attr('sensor.${slug}_net_payable', 'bill_period') }}
                **Amount Due:** ₹{{ states('sensor.${slug}_net_payable') }}
                **Due Date:** {{ states('sensor.${slug}_due_date') }}

          - type: grid
            columns: 2
            square: false
            cards:
              - type: tile
                entity: sensor.${slug}_net_payable
                name: "${label} · Net Payable"
                icon: mdi:currency-inr
                color: blue
              - type: tile
                entity: sensor.${slug}_consumption
                name: "${label} · Units"
                icon: mdi:flash
                color: amber
              - type: tile
                entity: sensor.${slug}_due_date
                name: "${label} · Due Date"
                icon: mdi:calendar-clock
              - type: tile
                entity: binary_sensor.${slug}_bill_overdue
                name: "${label} · Overdue"
                icon: mdi:alert-circle-outline

          - type: entities
            title: "${label} (${config.accountId}) Breakdown"
            show_header_toggle: false
            entities:
              - entity: sensor.${slug}_payment_status
                name: Payment Status
              - entity: sensor.${slug}_due_balance
                name: Due Balance
              - entity: sensor.${slug}_current_demand
                name: Current Demand
              - entity: sensor.${slug}_bill_period
                name: Bill Period
              - entity: sensor.${slug}_meter_reading
                name: Present Meter Reading
              - entity: sensor.${slug}_previous_meter_reading
                name: Previous Meter Reading
              - entity: sensor.${slug}_days_until_due
                name: Days Until Due
              - entity: sensor.${slug}_last_payment_amount
                name: Last Payment Amount
              - entity: sensor.${slug}_last_payment_date
                name: Last Payment Date
              - entity: sensor.${slug}_sanctioned_load
                name: Sanctioned Load (${config.sanctionedLoadKw.toFixed(1)} kW)
              - type: button
                name: Mark ${label} Bill Paid
                action_name: Mark Paid
                tap_action:
                  action: call-service
                  service: bescom_bill.mark_paid
                  data:
                    account_id: "${config.accountId}"`;
    })
    .join('\n\n');

  return `title: BESCOM Electricity
views:
  - title: Monthly Bills
    path: bescom-bills
    icon: mdi:flash
    cards:
      - type: vertical-stack
        cards:
${accountSections}
`;
}

export function generateAutomationsYaml(accounts: BescomAccountEntry[]): string {
  return accounts
    .map(({ config }) => {
      const slug = getAccountEntitySlug(config);
      const label = config.accountLabel.trim() || config.accountId;

      return `- id: bescom_new_bill_${slug}
  alias: "BESCOM (${label}): Notify when new monthly bill is available"
  description: Sends a mobile notification whenever BESCOM issues a new monthly bill for ${config.accountId}.
  trigger:
    - platform: state
      entity_id: binary_sensor.${slug}_new_bill_available
      from: "off"
      to: "on"
  action:
    - service: notify.mobile_app_phone
      data:
        title: "New BESCOM Bill · ${label}"
        message: >-
          Bill {{ state_attr('sensor.${slug}_net_payable', 'bill_no') }} for
          {{ states('sensor.${slug}_consumption') }} kWh is ₹{{ states('sensor.${slug}_net_payable') }}.
          Due on {{ states('sensor.${slug}_due_date') }}.
        data:
          tag: bescom-bill-${config.accountId}
          url: /lovelace/bescom-bills

- id: bescom_due_reminder_${slug}
  alias: "BESCOM (${label}): Reminder ${config.dueReminderDays} days before due date"
  trigger:
    - platform: time
      at: "09:30:00"
  condition:
    - condition: state
      entity_id: binary_sensor.${slug}_new_bill_available
      state: "on"
    - condition: numeric_state
      entity_id: sensor.${slug}_days_until_due
      below: ${config.dueReminderDays + 1}
      above: 0
  action:
    - service: notify.mobile_app_phone
      data:
        title: "BESCOM ${label} Due in {{ states('sensor.${slug}_days_until_due') }} Days"
        message: >-
          ₹{{ states('sensor.${slug}_due_balance') }} is due on {{ states('sensor.${slug}_due_date') }}
          for Account ${config.accountId}.

- id: bescom_paid_confirmation_${slug}
  alias: "BESCOM (${label}): Notify when payment is recorded"
  trigger:
    - platform: state
      entity_id: sensor.${slug}_payment_status
      from: "Unpaid"
      to: "Paid"
  action:
    - service: notify.mobile_app_phone
      data:
        title: "BESCOM Payment Confirmed · ${label}"
        message: >-
          Payment of ₹{{ states('sensor.${slug}_last_payment_amount') }}
          recorded on {{ states('sensor.${slug}_last_payment_date') }} for Account ${config.accountId}.`;
    })
    .join('\n\n');
}
