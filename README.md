<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="custom_components/bescom_bill/brand/dark_logo.png">
    <source media="(prefers-color-scheme: light)" srcset="custom_components/bescom_bill/brand/logo.png">
    <img alt="BESCOM Monthly Electricity Bill" src="custom_components/bescom_bill/brand/logo.png" width="360">
  </picture>
</p>

# BESCOM Monthly Electricity Bill — Home Assistant Integration

A multi-account Home Assistant custom integration for **BESCOM** (Bangalore Electricity Supply Company Limited). Install once and add one or more 10-digit BESCOM Account IDs directly from Home Assistant's **Add Integration** UI to track monthly bills, itemized tariff charges, meter readings, and payment due dates.

## Features

- **Multi-Account Support**: Add multiple 10-digit BESCOM Account IDs (e.g., `Home`, `Office`, `Rental`) via **Settings → Devices & Services → Add Integration**. Each account gets its own Home Assistant device, storage file, and namespaced entities.
- **Direct BESCOM Portal Polling**: Automatically fetches your latest bill amount, unpaid balance, due date, consumption (kWh), previous/present meter readings, and 12-month history directly from BESCOM using just your 10-digit Account ID—no login, captcha, or extra bridge required. Optional IMAP e-bill parsing, sidecar bridge, and `bescom_bill.push_bill` service pushes are also supported for itemized charge breakdowns.
- **New Bill & Overdue Binary Sensors**: Automatically flips `binary_sensor.bescom_<account>_new_bill_available` to `on` when a new `bill_no` is detected, and monitors `due_date` for overdue alerts.
- **Energy Dashboard Compatible**: Exposes `sensor.bescom_<account>_meter_reading` with `device_class: energy` and `state_class: total_increasing`.
- **Consumer, Billing & Payment History**: Exposes Due Balance, Current Demand, Arrears, Days Until Due, Payment Status, Last Payment Amount/Date, Sanctioned Load, Tariff, RR Number, Meter Type, and Subdivision—plus 6-month bill & payment history in attributes. Optional itemized tariff sensors (`fixed_charges`, `energy_charges`, `recorded_md`, `power_factor`) appear automatically when provided via IMAP or `bescom_bill.push_bill`.

---

## Installation

### Option 1: Via HACS (Custom Repository / Add from Link)

1. Open **HACS** in Home Assistant.
2. In **HACS 2.x** (Marketplace UI), open **Browse** → **Add from link** (top-right). *(In older HACS 1.x, open **Integrations** → **⋮** → **Custom repositories**.)*
3. Paste `https://github.com/PrathikGopal/Bescom-Electricity-HomeAssistant-Integration`, set **Type / Category** to **Integration**, and click **Add**.
4. Search for **BESCOM Monthly Electricity Bill** in HACS and click **Download**.
5. **Restart Home Assistant** (`Settings → System → Restart`).

### Option 2: Manual Installation

1. Download the latest integration archive (or clone this repository).
2. Copy the `custom_components/bescom_bill/` directory into your Home Assistant `/config/custom_components/` folder:
   ```text
   /config/
   └── custom_components/
       └── bescom_bill/
           ├── __init__.py
           ├── binary_sensor.py
           ├── brand/
           │   ├── dark_icon.png
           │   ├── dark_icon@2x.png
           │   ├── dark_logo.png
           │   ├── dark_logo@2x.png
           │   ├── icon.png
           │   ├── icon@2x.png
           │   ├── logo.png
           │   └── logo@2x.png
           ├── config_flow.py
           ├── const.py
           ├── coordinator.py
           ├── manifest.json
           ├── sensor.py
           ├── services.yaml
           ├── strings.json
           └── translations/
               └── en.json
   ```
3. **Restart Home Assistant** so the new integration and local BESCOM brand icons/logos are discovered.

---

## Adding BESCOM Accounts (Post-Install Setup)

After restarting Home Assistant, configure your Account ID(s) through the UI:

1. Go to **Settings → Devices & Services**.
2. Click **+ Add Integration** (bottom-right).
3. Search for **BESCOM Monthly Electricity Bill**.
4. Enter your account details:
   - **10-Digit BESCOM Account ID** *(required)*: Your 10-digit Account ID printed on your BESCOM bill.
   - **Account Nickname** *(recommended)*: Friendly label such as `Home` or `Office`. This namespaces your entities (e.g., `sensor.bescom_home_net_payable`). If left blank, the Account ID is used.
   - **RR Number / M.R Code / Tariff / Sanctioned Load**: Optional metadata from your bill.
   - **Bill Retrieval Method**:
     - `BESCOM Portal Direct API + IMAP E-Bill Alert` *(recommended)*: Polls BESCOM's official portal APIs directly using your 10-digit Account ID and optionally merges itemized details from IMAP e-bill emails.
     - `BESCOM Portal Direct API / Sidecar Bridge`: Polls BESCOM directly (or queries an optional local Playwright/BBPS HTTP endpoint if configured).
     - `IMAP E-Bill Email Alerts Only`: Polls your IMAP inbox only.
     - `Webhook / Service Push Only`: Waits for external pushes via `bescom_bill.push_bill`.
5. Click **Submit**.
6. **To add more BESCOM Account IDs**, repeat steps 2–5 for each additional meter or property. You can adjust polling intervals or credentials anytime by clicking **Configure** on any entry.

---

## Entities & Services

For an account nicknamed `Home` (slug `bescom_home`), the integration creates:

| Entity ID | Type | Description |
| --- | --- | --- |
| `sensor.bescom_home_net_payable` | `monetary` (INR) | Total Net Payable; includes 6-month history & metadata in attributes |
| `sensor.bescom_home_due_balance` | `monetary` (INR) | Current unpaid amount due (`₹0` once paid) |
| `sensor.bescom_home_current_demand` | `monetary` (INR) | Current cycle demand charges |
| `sensor.bescom_home_arrears` | `monetary` (INR) | Carry-forward arrears |
| `sensor.bescom_home_consumption` | `energy` (kWh) | Monthly billed consumption units |
| `sensor.bescom_home_meter_reading` | `energy` (kWh) | Present cumulative meter reading (`total_increasing` for Energy Dashboard) |
| `sensor.bescom_home_previous_meter_reading` | `energy` (kWh) | Previous billing cycle meter reading |
| `sensor.bescom_home_previous_month_consumption` | `energy` (kWh) | Prior month consumption units |
| `sensor.bescom_home_average_monthly_consumption` | `energy` (kWh) | 6-month average monthly consumption |
| `sensor.bescom_home_due_date` | `date` | Payment due date (`YYYY-MM-DD`) |
| `sensor.bescom_home_bill_date` | `date` | Bill issue date (`YYYY-MM-DD`) |
| `sensor.bescom_home_days_until_due` | `days` | Days remaining until due date (`0` when paid) |
| `sensor.bescom_home_bill_period` | `string` | Billing reading period (`YYYY-MM-DD to YYYY-MM-DD`) |
| `sensor.bescom_home_bill_number` | `string` | Latest BESCOM Bill ID / Number |
| `sensor.bescom_home_payment_status` | `string` | `Unpaid` or `Paid` |
| `sensor.bescom_home_last_payment_amount` | `monetary` (INR) | Most recent payment recorded on BESCOM |
| `sensor.bescom_home_last_payment_date` | `date` | Date of most recent recorded payment |
| `sensor.bescom_home_sanctioned_load` | `power` (kW) | Sanctioned load (`kW`) |
| `sensor.bescom_home_supply_voltage` | `voltage` (V) | Supply voltage (`230 V` / `440 V`) |
| `sensor.bescom_home_tariff` | `string` | Applicable BESCOM tariff code (e.g. `1LT2A1-N`) |
| `sensor.bescom_home_rr_number` | `string` | BESCOM RR Number |
| `sensor.bescom_home_meter_type` | `string` | Meter model/type (e.g. `EDL-LTP1`) |
| `sensor.bescom_home_subdivision` | `string` | BESCOM subdivision name |
| `sensor.bescom_home_consumer_name` | `string` | Registered consumer name |
| `binary_sensor.bescom_home_new_bill_available` | `update` | `on` when an unpaid monthly bill is available |
| `binary_sensor.bescom_home_bill_overdue` | `problem` | `on` if current date is past `due_date` while unpaid |

*(Any field not yet populated by BESCOM for the current cycle—including optional itemized tariff sensors `sensor.bescom_home_fixed_charges`, `sensor.bescom_home_energy_charges`, `sensor.bescom_home_recorded_md`, and `sensor.bescom_home_power_factor`—is automatically omitted to avoid `Unknown` entities, and newly populated entities appear automatically as soon as BESCOM publishes them.)*

### Services

- **`bescom_bill.push_bill`**: Push a parsed bill payload for a specific `account_id` (useful for webhook scripts, n8n, or manual entry).
- **`bescom_bill.mark_paid`**: Marks the current bill as paid and clears `binary_sensor.bescom_<account>_new_bill_available`. Pass `account_id` to target one account, or omit to mark all.
- **`bescom_bill.refresh_bill`**: Triggers an immediate poll for one `account_id` or all configured accounts.

---

## Energy Dashboard Setup

1. Open **Settings → Dashboards → Energy**.
2. Under **Electricity grid → Grid consumption**, click **Add consumption**.
3. Select `sensor.bescom_home_meter_reading` (and repeat for any additional BESCOM accounts).

---

## Lovelace UI Examples

### Example 1: Single-Account Monthly Bill Card

Add a **Manual** card (or paste into your dashboard YAML) replacing `bescom_home` and `1234567890` with your account nickname and 10-digit Account ID:

```yaml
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
```

### Example 2: Multi-Account Overview View (`Home` + `Office`)

```yaml
title: BESCOM Electricity
views:
  - title: Monthly Bills
    path: bescom-bills
    icon: mdi:flash
    cards:
      - type: entities
        title: All BESCOM Accounts
        show_header_toggle: false
        entities:
          - entity: sensor.bescom_home_due_balance
            name: Home · Due Balance
          - entity: sensor.bescom_home_payment_status
            name: Home · Payment Status
          - entity: sensor.bescom_home_consumption
            name: Home · Monthly Units
          - entity: sensor.bescom_home_due_date
            name: Home · Due Date
          - type: divider
          - entity: sensor.bescom_office_due_balance
            name: Office · Due Balance
          - entity: sensor.bescom_office_payment_status
            name: Office · Payment Status
          - entity: sensor.bescom_office_consumption
            name: Office · Monthly Units
          - entity: sensor.bescom_office_due_date
            name: Office · Due Date
```

---

## Automation Examples

Add these to your `automations.yaml` (or via **Settings → Automations & Scenes → + Create Automation → Edit in YAML**):

### 1. Mobile Push Notification When a New Monthly Bill Arrives

```yaml
- id: bescom_new_monthly_bill_alert
  alias: "BESCOM (Home): Notify when new monthly bill is available"
  description: Sends a mobile push alert whenever BESCOM issues a new monthly bill.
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
        data:
          tag: bescom-bill-home
          url: /lovelace/bescom-bills
```

### 2. Payment Reminder 3 Days Before Due Date

```yaml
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
```

### 3. Payment Confirmation Alert When BESCOM Records Payment

```yaml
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
```

### 4. Overdue Bill Alert

```yaml
- id: bescom_bill_overdue_alert
  alias: "BESCOM (Home): Alert if bill becomes overdue"
  trigger:
    - platform: state
      entity_id: binary_sensor.bescom_home_bill_overdue
      from: "off"
      to: "on"
  action:
    - service: notify.mobile_app_phone
      data:
        title: "BESCOM Bill Overdue"
        message: >-
          Your BESCOM Home balance of ₹{{ states('sensor.bescom_home_due_balance') }}
          was due on {{ states('sensor.bescom_home_due_date') }}.
```

### 5. Push Bill via REST API (Webhook / Companion Script Example)

```bash
curl -X POST "http://homeassistant.local:8123/api/services/bescom_bill/push_bill" \
  -H "Authorization: Bearer YOUR_LONG_LIVED_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "account_id": "1234567890",
    "bill_no": "43340727C051234",
    "net_payable": 2410.00,
    "consumption_units": 219,
    "due_date": "2027-01-19"
  }'
```

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

