"""Binary sensor platform for BESCOM Monthly Electricity Bill."""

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
