"""Sensor platform for BESCOM Monthly Electricity Bill."""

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
