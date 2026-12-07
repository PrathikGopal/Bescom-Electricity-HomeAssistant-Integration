export type PollingSource = 'portal_and_imap' | 'portal_playwright' | 'imap_only' | 'webhook_push';

export type BillStatus = 'unpaid' | 'paid' | 'overdue';

export interface BescomAccountConfig {
  id: string;
  accountLabel: string;
  accountId: string;
  rrNumber: string;
  mrCode: string;
  subdivision: string;
  consumerName: string;
  address: string;
  tariff: string;
  sanctionedLoadKw: number;
  sanctionedLoadHp: number;
  gjsRegDate: string;
  gruhaJyothiAverage: number;
  billingCycleDay: number;
  pollIntervalHours: number;
  pollingSource: PollingSource;
  dueReminderDays: number;
  playwrightBridgeUrl: string;
}

export interface BescomBillRecord {
  id: string;
  billNo: string;
  billPeriodLabel: string;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string;   // YYYY-MM-DD
  readingDate: string; // YYYY-MM-DD
  dueDate: string;     // YYYY-MM-DD
  prevReading: number;
  presReading: number;
  constant: number;
  consumptionUnits: number;
  recordedMdKw: number;
  powerFactor: number;
  fixedLoadKw: number;
  fixedRate: number;
  fixedCharges: number;
  energyRate: number;
  energyCharges: number;
  fppcaRate: number;
  fppcaCharges: number;
  pgSurchargeRate: number;
  pgSurchargeCharges: number;
  taxRatePercent: number;
  taxAmount: number;
  pfPenalty: number;
  exLoadPenalty: number;
  interest: number;
  currentDemandPayable: number;
  trueUpEc: number;
  trueUpTax: number;
  arrears: number;
  netPayable: number;
  status: BillStatus;
  receiptStamp: string;
  isLatestAttachment?: boolean;
  isSimulated?: boolean;
}

export interface BescomAccountEntry {
  config: BescomAccountConfig;
  bills: BescomBillRecord[];
}

export interface HaEntityPreview {
  entityId: string;
  friendlyName: string;
  domain: 'sensor' | 'binary_sensor';
  state: string;
  unitOfMeasurement?: string;
  deviceClass?: string;
  stateClass?: string;
  icon: string;
  attributes: Record<string, string | number | boolean | null>;
}

export function getAccountEntitySlug(config: BescomAccountConfig): string {
  const raw = (config.accountLabel || config.accountId || 'account').trim().toLowerCase();
  const slug = raw.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return `bescom_${slug || 'account'}`;
}

export const DEFAULT_ACCOUNT_CONFIG: BescomAccountConfig = {
  id: 'acc-2243135158',
  accountLabel: 'Home',
  accountId: '2243135158',
  rrNumber: 'C8EH31333',
  mrCode: '14010814',
  subdivision: 'O/o.AEE(Ele.) C8-SAHAKARANAGARA',
  consumerName: 'ADITYA VARDARAJAN',
  address: '#164 PENN FIELD GARDENS, SRIRAMPURA VILLAGE, YALAHANKA',
  tariff: 'LT1',
  sanctionedLoadKw: 6.0,
  sanctionedLoadHp: 0,
  gjsRegDate: '18/06/2023',
  gruhaJyothiAverage: 233.83,
  billingCycleDay: 5,
  pollIntervalHours: 6,
  pollingSource: 'portal_and_imap',
  dueReminderDays: 3,
  playwrightBridgeUrl: 'http://homeassistant.local:8931/bescom/fetch',
};

export interface SimulateBillInput {
  readingDate: string; // YYYY-MM-DD
  presReading: number;
  prevReading: number;
  sanctionedLoadKw: number;
  recordedMdKw: number;
  powerFactor: number;
  fixedRate?: number;
  energyRate?: number;
  fppcaRate?: number;
  pgSurchargeRate?: number;
  taxRatePercent?: number;
  interest?: number;
  trueUpEc?: number;
  trueUpTax?: number;
  arrears?: number;
  accountId: string;
  prevPeriodEnd?: string;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatIsoToDdMmYyyy(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function calculateBescomBillFromReading(input: SimulateBillInput): BescomBillRecord {
  const constant = 1;
  const consumptionUnits = Math.max(0, Math.round((input.presReading - input.prevReading) * constant));
  const fixedRate = input.fixedRate ?? 150.0;
  const energyRate = input.energyRate ?? 5.8;
  const fppcaRate = input.fppcaRate ?? -0.35;
  const pgSurchargeRate = input.pgSurchargeRate ?? 0.35;
  const taxRatePercent = input.taxRatePercent ?? 9.0;

  const fixedCharges = roundCurrency(input.sanctionedLoadKw * fixedRate);
  const energyCharges = roundCurrency(consumptionUnits * energyRate);
  const fppcaCharges = roundCurrency(consumptionUnits * fppcaRate);
  const pgSurchargeCharges = roundCurrency(consumptionUnits * pgSurchargeRate);
  const taxAmount = roundCurrency(energyCharges * (taxRatePercent / 100));

  const pfPenalty = input.powerFactor < 0.85 ? roundCurrency((0.85 - input.powerFactor) * energyCharges * 0.5) : 0;
  const exLoadPenalty = input.recordedMdKw > input.sanctionedLoadKw ? roundCurrency((input.recordedMdKw - input.sanctionedLoadKw) * 300) : 0;
  const interest = roundCurrency(input.interest ?? 0);

  const currentDemandPayable = roundCurrency(
    fixedCharges +
      energyCharges +
      fppcaCharges +
      pgSurchargeCharges +
      taxAmount +
      pfPenalty +
      exLoadPenalty +
      interest
  );

  const trueUpEc = roundCurrency(input.trueUpEc ?? 0);
  const trueUpTax = roundCurrency(input.trueUpTax ?? 0);
  const arrears = roundCurrency(input.arrears ?? 0);

  const netPayable = Math.round(currentDemandPayable + trueUpEc + trueUpTax + arrears);

  const periodStart = input.prevPeriodEnd ?? addDaysIso(input.readingDate, -30);
  const periodEnd = input.readingDate;
  const dueDate = addDaysIso(input.readingDate, 14);
  const monthToken = input.readingDate.slice(2, 4) + input.readingDate.slice(5, 7);
  const billNo = `433407${monthToken}C${String(input.presReading).slice(-5)}`;

  return {
    id: `bill-${input.accountId}-${input.readingDate}-${input.presReading}`,
    billNo,
    billPeriodLabel: `${formatIsoToDdMmYyyy(periodStart)} - ${formatIsoToDdMmYyyy(periodEnd)}`,
    periodStart,
    periodEnd,
    readingDate: input.readingDate,
    dueDate,
    prevReading: input.prevReading,
    presReading: input.presReading,
    constant,
    consumptionUnits,
    recordedMdKw: input.recordedMdKw,
    powerFactor: input.powerFactor,
    fixedLoadKw: input.sanctionedLoadKw,
    fixedRate,
    fixedCharges,
    energyRate,
    energyCharges,
    fppcaRate,
    fppcaCharges,
    pgSurchargeRate,
    pgSurchargeCharges,
    taxRatePercent,
    taxAmount,
    pfPenalty,
    exLoadPenalty,
    interest,
    currentDemandPayable,
    trueUpEc,
    trueUpTax,
    arrears,
    netPayable,
    status: 'unpaid',
    receiptStamp: `${input.accountId}#${netPayable} ${formatIsoToDdMmYyyy(input.readingDate)} 12:01 V18.7`,
    isSimulated: true,
  };
}

export const INITIAL_BILLS: BescomBillRecord[] = [
  {
    id: 'bill-2026-12-05',
    billNo: '43340726C050061',
    billPeriodLabel: '05/11/2026 - 05/12/2026',
    periodStart: '2026-11-05',
    periodEnd: '2026-12-05',
    readingDate: '2026-12-05',
    dueDate: '2026-12-19',
    prevReading: 17142,
    presReading: 17349,
    constant: 1,
    consumptionUnits: 207,
    recordedMdKw: 2.0,
    powerFactor: 0.94,
    fixedLoadKw: 6.0,
    fixedRate: 150.0,
    fixedCharges: 900.0,
    energyRate: 5.8,
    energyCharges: 1200.6,
    fppcaRate: -0.35,
    fppcaCharges: -72.45,
    pgSurchargeRate: 0.35,
    pgSurchargeCharges: 72.45,
    taxRatePercent: 9.0,
    taxAmount: 108.05,
    pfPenalty: 0.0,
    exLoadPenalty: 0.0,
    interest: 1.69,
    currentDemandPayable: 2210.34,
    trueUpEc: 112.0,
    trueUpTax: 10.08,
    arrears: 0.0,
    netPayable: 2332.0,
    status: 'unpaid',
    receiptStamp: '2243135158#2332 05/12/2026 12:01 V18.7',
    isLatestAttachment: true,
  },
  {
    id: 'bill-2026-11-05',
    billNo: '43340726C049412',
    billPeriodLabel: '05/10/2026 - 05/11/2026',
    periodStart: '2026-10-05',
    periodEnd: '2026-11-05',
    readingDate: '2026-11-05',
    dueDate: '2026-11-19',
    prevReading: 16924,
    presReading: 17142,
    constant: 1,
    consumptionUnits: 218,
    recordedMdKw: 2.2,
    powerFactor: 0.95,
    fixedLoadKw: 6.0,
    fixedRate: 150.0,
    fixedCharges: 900.0,
    energyRate: 5.8,
    energyCharges: 1264.4,
    fppcaRate: -0.35,
    fppcaCharges: -76.3,
    pgSurchargeRate: 0.35,
    pgSurchargeCharges: 76.3,
    taxRatePercent: 9.0,
    taxAmount: 113.8,
    pfPenalty: 0.0,
    exLoadPenalty: 0.0,
    interest: 0.0,
    currentDemandPayable: 2278.2,
    trueUpEc: 0.0,
    trueUpTax: 0.0,
    arrears: 0.0,
    netPayable: 2278.0,
    status: 'paid',
    receiptStamp: '2243135158#2278 05/11/2026 11:44 V18.7',
  },
  {
    id: 'bill-2026-10-05',
    billNo: '43340726C048790',
    billPeriodLabel: '05/09/2026 - 05/10/2026',
    periodStart: '2026-09-05',
    periodEnd: '2026-10-05',
    readingDate: '2026-10-05',
    dueDate: '2026-10-19',
    prevReading: 16682,
    presReading: 16924,
    constant: 1,
    consumptionUnits: 242,
    recordedMdKw: 2.4,
    powerFactor: 0.93,
    fixedLoadKw: 6.0,
    fixedRate: 150.0,
    fixedCharges: 900.0,
    energyRate: 5.8,
    energyCharges: 1403.6,
    fppcaRate: -0.25,
    fppcaCharges: -60.5,
    pgSurchargeRate: 0.35,
    pgSurchargeCharges: 84.7,
    taxRatePercent: 9.0,
    taxAmount: 126.32,
    pfPenalty: 0.0,
    exLoadPenalty: 0.0,
    interest: 0.0,
    currentDemandPayable: 2454.12,
    trueUpEc: 0.0,
    trueUpTax: 0.0,
    arrears: 0.0,
    netPayable: 2454.0,
    status: 'paid',
    receiptStamp: '2243135158#2454 05/10/2026 10:52 V18.6',
  },
  {
    id: 'bill-2026-09-05',
    billNo: '43340726C048105',
    billPeriodLabel: '05/08/2026 - 05/09/2026',
    periodStart: '2026-08-05',
    periodEnd: '2026-09-05',
    readingDate: '2026-09-05',
    dueDate: '2026-09-19',
    prevReading: 16456,
    presReading: 16682,
    constant: 1,
    consumptionUnits: 226,
    recordedMdKw: 2.1,
    powerFactor: 0.96,
    fixedLoadKw: 6.0,
    fixedRate: 150.0,
    fixedCharges: 900.0,
    energyRate: 5.8,
    energyCharges: 1310.8,
    fppcaRate: -0.25,
    fppcaCharges: -56.5,
    pgSurchargeRate: 0.35,
    pgSurchargeCharges: 79.1,
    taxRatePercent: 9.0,
    taxAmount: 117.97,
    pfPenalty: 0.0,
    exLoadPenalty: 0.0,
    interest: 0.0,
    currentDemandPayable: 2351.37,
    trueUpEc: 0.0,
    trueUpTax: 0.0,
    arrears: 0.0,
    netPayable: 2351.0,
    status: 'paid',
    receiptStamp: '2243135158#2351 05/09/2026 11:18 V18.6',
  },
  {
    id: 'bill-2026-08-05',
    billNo: '43340726C047441',
    billPeriodLabel: '05/07/2026 - 05/08/2026',
    periodStart: '2026-07-05',
    periodEnd: '2026-08-05',
    readingDate: '2026-08-05',
    dueDate: '2026-08-19',
    prevReading: 16211,
    presReading: 16456,
    constant: 1,
    consumptionUnits: 245,
    recordedMdKw: 2.5,
    powerFactor: 0.92,
    fixedLoadKw: 6.0,
    fixedRate: 150.0,
    fixedCharges: 900.0,
    energyRate: 5.8,
    energyCharges: 1421.0,
    fppcaRate: 0.15,
    fppcaCharges: 36.75,
    pgSurchargeRate: 0.35,
    pgSurchargeCharges: 85.75,
    taxRatePercent: 9.0,
    taxAmount: 127.89,
    pfPenalty: 0.0,
    exLoadPenalty: 0.0,
    interest: 0.0,
    currentDemandPayable: 2571.39,
    trueUpEc: 0.0,
    trueUpTax: 0.0,
    arrears: 0.0,
    netPayable: 2571.0,
    status: 'paid',
    receiptStamp: '2243135158#2571 05/08/2026 12:09 V18.5',
  },
  {
    id: 'bill-2026-07-05',
    billNo: '43340726C046818',
    billPeriodLabel: '05/06/2026 - 05/07/2026',
    periodStart: '2026-06-05',
    periodEnd: '2026-07-05',
    readingDate: '2026-07-05',
    dueDate: '2026-07-19',
    prevReading: 15972,
    presReading: 16211,
    constant: 1,
    consumptionUnits: 239,
    recordedMdKw: 2.3,
    powerFactor: 0.94,
    fixedLoadKw: 6.0,
    fixedRate: 150.0,
    fixedCharges: 900.0,
    energyRate: 5.8,
    energyCharges: 1386.2,
    fppcaRate: 0.15,
    fppcaCharges: 35.85,
    pgSurchargeRate: 0.35,
    pgSurchargeCharges: 83.65,
    taxRatePercent: 9.0,
    taxAmount: 124.76,
    pfPenalty: 0.0,
    exLoadPenalty: 0.0,
    interest: 0.0,
    currentDemandPayable: 2530.46,
    trueUpEc: 0.0,
    trueUpTax: 0.0,
    arrears: 0.0,
    netPayable: 2530.0,
    status: 'paid',
    receiptStamp: '2243135158#2530 05/07/2026 11:30 V18.5',
  },
];

export const INITIAL_ACCOUNTS: BescomAccountEntry[] = [
  {
    config: DEFAULT_ACCOUNT_CONFIG,
    bills: INITIAL_BILLS,
  },
  {
    config: {
      id: 'acc-1328950130',
      accountLabel: 'Meter 2',
      accountId: '1328950130',
      rrNumber: 'C8EH31334',
      mrCode: '14010814',
      subdivision: 'C8 SAHAKARANAGARA',
      consumerName: 'ADITYA VARADARAJAN',
      address: '#164 PENN FIELD GARDENS, SRIRAMPURA VILLAGE, YALAHANKA',
      tariff: '1LT2A1-N',
      sanctionedLoadKw: 4.0,
      sanctionedLoadHp: 0,
      gjsRegDate: '18/06/2023',
      gruhaJyothiAverage: 0,
      billingCycleDay: 5,
      pollIntervalHours: 6,
      pollingSource: 'portal_and_imap',
      dueReminderDays: 3,
      playwrightBridgeUrl: '',
    },
    bills: [
      {
        id: 'bill-1328950130-2026-12-05',
        billNo: '132693863273',
        billPeriodLabel: '05/11/2026 - 05/12/2026',
        periodStart: '2026-11-05',
        periodEnd: '2026-12-05',
        readingDate: '2026-12-05',
        dueDate: '2026-12-19',
        prevReading: 1180,
        presReading: 1185,
        constant: 1,
        consumptionUnits: 5,
        recordedMdKw: 1.0,
        powerFactor: 0.96,
        fixedLoadKw: 4.0,
        fixedRate: 150.0,
        fixedCharges: 600.0,
        energyRate: 5.8,
        energyCharges: 29.0,
        fppcaRate: -0.35,
        fppcaCharges: -1.75,
        pgSurchargeRate: 0.35,
        pgSurchargeCharges: 1.75,
        taxRatePercent: 9.0,
        taxAmount: 2.61,
        pfPenalty: 0.0,
        exLoadPenalty: 0.0,
        interest: 0.0,
        currentDemandPayable: 627.25,
        trueUpEc: 8.75,
        trueUpTax: 0.0,
        arrears: 0.0,
        netPayable: 636.0,
        status: 'unpaid',
        receiptStamp: '1328950130#636 05/12/2026 BESCOM-WSS',
        isLatestAttachment: true,
      },
    ],
  },
];

export function getDaysBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T00:00:00Z`).getTime();
  const b = new Date(`${toIso}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function deriveHaEntities(
  latestBill: BescomBillRecord | null,
  config: BescomAccountConfig,
  referenceTodayIso = '2026-12-07'
): HaEntityPreview[] {
  const prefix = getAccountEntitySlug(config);
  const label = config.accountLabel.trim() || config.accountId;

  if (!latestBill) {
    return [
      {
        entityId: `sensor.${prefix}_net_payable`,
        friendlyName: `BESCOM ${label} Net Payable`,
        domain: 'sensor',
        state: 'unknown',
        unitOfMeasurement: 'INR',
        deviceClass: 'monetary',
        stateClass: 'total',
        icon: 'mdi:currency-inr',
        attributes: {
          account_id: config.accountId,
          rr_number: config.rrNumber,
          polling_source: config.pollingSource,
          status: 'awaiting_first_bill',
        },
      },
      {
        entityId: `sensor.${prefix}_consumption`,
        friendlyName: `BESCOM ${label} Monthly Consumption`,
        domain: 'sensor',
        state: 'unknown',
        unitOfMeasurement: 'kWh',
        deviceClass: 'energy',
        stateClass: 'total',
        icon: 'mdi:flash',
        attributes: {
          account_id: config.accountId,
          tariff: config.tariff,
        },
      },
      {
        entityId: `sensor.${prefix}_meter_reading`,
        friendlyName: `BESCOM ${label} Meter Reading`,
        domain: 'sensor',
        state: 'unknown',
        unitOfMeasurement: 'kWh',
        deviceClass: 'energy',
        stateClass: 'total_increasing',
        icon: 'mdi:counter',
        attributes: {
          account_id: config.accountId,
        },
      },
      {
        entityId: `binary_sensor.${prefix}_new_bill_available`,
        friendlyName: `BESCOM ${label} New Bill Available`,
        domain: 'binary_sensor',
        state: 'off',
        deviceClass: 'update',
        icon: 'mdi:file-document-alert-outline',
        attributes: {
          account_id: config.accountId,
          polling_source: config.pollingSource,
        },
      },
      {
        entityId: `binary_sensor.${prefix}_bill_overdue`,
        friendlyName: `BESCOM ${label} Bill Overdue`,
        domain: 'binary_sensor',
        state: 'off',
        deviceClass: 'problem',
        icon: 'mdi:alert-circle-outline',
        attributes: {
          account_id: config.accountId,
        },
      },
    ];
  }

  const daysToDue = getDaysBetween(referenceTodayIso, latestBill.dueDate);
  const isUnpaid = latestBill.status !== 'paid';
  const isOverdue = isUnpaid && daysToDue < 0;
  const newBillAvailable = latestBill.status === 'unpaid';

  const periodDays = Math.max(1, getDaysBetween(latestBill.periodStart, latestBill.periodEnd));
  const dailyAvgKwh = roundCurrency(latestBill.consumptionUnits / periodDays);

  return [
    {
      entityId: `sensor.${prefix}_net_payable`,
      friendlyName: `BESCOM ${label} Net Payable`,
      domain: 'sensor',
      state: latestBill.netPayable.toFixed(2),
      unitOfMeasurement: 'INR',
      deviceClass: 'monetary',
      stateClass: 'total',
      icon: 'mdi:currency-inr',
      attributes: {
        account_id: config.accountId,
        rr_number: config.rrNumber,
        bill_no: latestBill.billNo,
        bill_period: latestBill.billPeriodLabel,
        due_date: latestBill.dueDate,
        fixed_charges: latestBill.fixedCharges,
        energy_charges: latestBill.energyCharges,
        fppca_charges: latestBill.fppcaCharges,
        pg_surcharge: latestBill.pgSurchargeCharges,
        tax_amount: latestBill.taxAmount,
        true_up_charges: roundCurrency(latestBill.trueUpEc + latestBill.trueUpTax),
        interest: latestBill.interest,
        payment_status: latestBill.status,
      },
    },
    {
      entityId: `sensor.${prefix}_consumption`,
      friendlyName: `BESCOM ${label} Monthly Consumption`,
      domain: 'sensor',
      state: String(latestBill.consumptionUnits),
      unitOfMeasurement: 'kWh',
      deviceClass: 'energy',
      stateClass: 'total',
      icon: 'mdi:flash',
      attributes: {
        previous_reading: latestBill.prevReading,
        present_reading: latestBill.presReading,
        daily_average_kwh: dailyAvgKwh,
        gruha_jyothi_fy22_23_avg: config.gruhaJyothiAverage,
        tariff: config.tariff,
      },
    },
    {
      entityId: `sensor.${prefix}_meter_reading`,
      friendlyName: `BESCOM ${label} Meter Reading`,
      domain: 'sensor',
      state: String(latestBill.presReading),
      unitOfMeasurement: 'kWh',
      deviceClass: 'energy',
      stateClass: 'total_increasing',
      icon: 'mdi:counter',
      attributes: {
        reading_date: latestBill.readingDate,
        mr_code: config.mrCode || null,
        constant: latestBill.constant,
      },
    },
    {
      entityId: `sensor.${prefix}_due_date`,
      friendlyName: `BESCOM ${label} Bill Due Date`,
      domain: 'sensor',
      state: latestBill.dueDate,
      deviceClass: 'date',
      icon: 'mdi:calendar-clock',
      attributes: {
        days_remaining: daysToDue,
        bill_no: latestBill.billNo,
      },
    },
    {
      entityId: `sensor.${prefix}_fixed_charges`,
      friendlyName: `BESCOM ${label} Fixed Charges`,
      domain: 'sensor',
      state: latestBill.fixedCharges.toFixed(2),
      unitOfMeasurement: 'INR',
      deviceClass: 'monetary',
      icon: 'mdi:transmission-tower',
      attributes: {
        sanctioned_load_kw: latestBill.fixedLoadKw,
        rate_per_kw: latestBill.fixedRate,
      },
    },
    {
      entityId: `sensor.${prefix}_energy_charges`,
      friendlyName: `BESCOM ${label} Energy Charges`,
      domain: 'sensor',
      state: latestBill.energyCharges.toFixed(2),
      unitOfMeasurement: 'INR',
      deviceClass: 'monetary',
      icon: 'mdi:lightning-bolt-outline',
      attributes: {
        rate_per_unit: latestBill.energyRate,
        fppca_rate: latestBill.fppcaRate,
        pg_surcharge_rate: latestBill.pgSurchargeRate,
        tax_percent: latestBill.taxRatePercent,
      },
    },
    {
      entityId: `sensor.${prefix}_recorded_md`,
      friendlyName: `BESCOM ${label} Recorded Max Demand`,
      domain: 'sensor',
      state: latestBill.recordedMdKw.toFixed(1),
      unitOfMeasurement: 'kW',
      deviceClass: 'power',
      icon: 'mdi:gauge',
      attributes: {
        sanctioned_load_kw: config.sanctionedLoadKw,
        utilization_percent: roundCurrency((latestBill.recordedMdKw / Math.max(0.1, config.sanctionedLoadKw)) * 100),
      },
    },
    {
      entityId: `sensor.${prefix}_power_factor`,
      friendlyName: `BESCOM ${label} Power Factor`,
      domain: 'sensor',
      state: latestBill.powerFactor.toFixed(2),
      deviceClass: 'power_factor',
      icon: 'mdi:sine-wave',
      attributes: {
        pf_penalty: latestBill.pfPenalty,
      },
    },
    {
      entityId: `binary_sensor.${prefix}_new_bill_available`,
      friendlyName: `BESCOM ${label} New Bill Available`,
      domain: 'binary_sensor',
      state: newBillAvailable ? 'on' : 'off',
      deviceClass: 'update',
      icon: 'mdi:file-document-alert-outline',
      attributes: {
        bill_no: latestBill.billNo,
        bill_period: latestBill.billPeriodLabel,
        net_payable: latestBill.netPayable,
        polling_source: config.pollingSource,
      },
    },
    {
      entityId: `binary_sensor.${prefix}_bill_overdue`,
      friendlyName: `BESCOM ${label} Bill Overdue`,
      domain: 'binary_sensor',
      state: isOverdue ? 'on' : 'off',
      deviceClass: 'problem',
      icon: 'mdi:alert-circle-outline',
      attributes: {
        due_date: latestBill.dueDate,
        days_remaining: daysToDue,
      },
    },
  ];
}
