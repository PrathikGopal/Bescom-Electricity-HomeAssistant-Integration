import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_BILLS,
  DEFAULT_ACCOUNT_CONFIG,
  calculateBescomBillFromReading,
  deriveHaEntities,
  getAccountEntitySlug,
} from './bescomBill';

test('December 2026 bill matches physical BESCOM receipt math exactly', () => {
  const calculated = calculateBescomBillFromReading({
    readingDate: '2026-12-05',
    prevPeriodEnd: '2026-11-05',
    prevReading: 17142,
    presReading: 17349,
    sanctionedLoadKw: 6.0,
    recordedMdKw: 2.0,
    powerFactor: 0.94,
    fixedRate: 150.0,
    energyRate: 5.8,
    fppcaRate: -0.35,
    pgSurchargeRate: 0.35,
    taxRatePercent: 9.0,
    interest: 1.69,
    trueUpEc: 112.0,
    trueUpTax: 10.08,
    arrears: 0.0,
    accountId: '2243135158',
  });

  assert.equal(calculated.consumptionUnits, 207);
  assert.equal(calculated.fixedCharges, 900.0);
  assert.equal(calculated.energyCharges, 1200.6);
  assert.equal(calculated.fppcaCharges, -72.45);
  assert.equal(calculated.pgSurchargeCharges, 72.45);
  assert.equal(calculated.taxAmount, 108.05);
  assert.equal(calculated.currentDemandPayable, 2210.34);
  assert.equal(calculated.netPayable, 2332);
});

test('deriveHaEntities namespaces entities per account label and handles empty bill state', () => {
  const entities = deriveHaEntities(INITIAL_BILLS[0], DEFAULT_ACCOUNT_CONFIG, '2026-12-07');
  const payable = entities.find((e) => e.entityId === 'sensor.bescom_home_net_payable');
  const available = entities.find((e) => e.entityId === 'binary_sensor.bescom_home_new_bill_available');
  const meter = entities.find((e) => e.entityId === 'sensor.bescom_home_meter_reading');

  assert.ok(payable);
  assert.equal(payable.state, '2332.00');
  assert.equal(payable.attributes.account_id, '2243135158');

  assert.ok(available);
  assert.equal(available.state, 'on');

  assert.ok(meter);
  assert.equal(meter.stateClass, 'total_increasing');
  assert.equal(meter.state, '17349');

  const officeConfig = {
    ...DEFAULT_ACCOUNT_CONFIG,
    id: 'acc-9988776655',
    accountLabel: 'Office Meter',
    accountId: '9988776655',
    rrNumber: 'C8EH99887',
  };
  assert.equal(getAccountEntitySlug(officeConfig), 'bescom_office_meter');
  const emptyEntities = deriveHaEntities(null, officeConfig);
  const emptyPayable = emptyEntities.find((e) => e.entityId === 'sensor.bescom_office_meter_net_payable');
  assert.ok(emptyPayable);
  assert.equal(emptyPayable.state, 'unknown');
});
