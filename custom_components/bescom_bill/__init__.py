"""The BESCOM Monthly Electricity Bill integration (multi-account)."""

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
