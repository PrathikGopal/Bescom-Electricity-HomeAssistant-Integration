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
from homeassistant.const import UnitOfEnergy, UnitOfPower
from homeassistant.core import HomeAssistant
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
            "bill_period": bill.get("bill_period"),
            "due_date": bill.get("due_date"),
            "due_balance": bill.get("due_balance"),
            "current_demand": bill.get("current_demand"),
            "fixed_charges": bill.get("fixed_charges"),
            "energy_charges": bill.get("energy_charges"),
            "fppca_charges": bill.get("fppca_charges"),
            "pg_surcharge": bill.get("pg_surcharge"),
            "tax_amount": bill.get("tax_amount"),
            "interest": bill.get("interest"),
            "true_up_ec": bill.get("true_up_ec"),
            "true_up_tax": bill.get("true_up_tax"),
            "arrears": bill.get("arrears"),
            "payment_status": bill.get("status"),
            "consumer_name": bill.get("consumer_name"),
            "subdivision": bill.get("subdivision"),
            "tariff": bill.get("tariff"),
            "sanctioned_load_kw": bill.get("sanctioned_load_kw"),
            "meter_id": bill.get("meter_id"),
            "recent_bills": bill.get("recent_bills"),
        },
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
        key="due_date",
        name="Due Date",
        icon="mdi:calendar-clock",
        device_class=SensorDeviceClass.DATE,
        value_fn=lambda bill: _parse_iso_date(bill.get("due_date")),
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
    rr = entry.data.get(CONF_RR_NUMBER, "")
    tariff = entry.data.get(CONF_TARIFF, "LT1")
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
    """Set up BESCOM sensors for a configured Account ID."""
    coordinator: BescomDataUpdateCoordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        BescomBillSensor(coordinator, entry, description) for description in SENSORS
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
