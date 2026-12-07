"""Config flow for BESCOM Monthly Electricity Bill (supports multiple accounts)."""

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
