"""Constants for the BESCOM Monthly Electricity Bill integration."""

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
