import { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Plus, ReceiptText } from 'lucide-react';
import {
  BescomAccountConfig,
  BescomBillRecord,
  HaEntityPreview,
  formatInr,
  formatIsoToDdMmYyyy,
  getDaysBetween,
} from '../utils/bescomBill';

interface OverviewViewProps {
  config: BescomAccountConfig;
  latestBill: BescomBillRecord | null;
  entities: HaEntityPreview[];
  onTogglePaid: (billId: string) => void;
  onOpenSimulateModal: () => void;
}

export function OverviewView({
  config,
  latestBill,
  entities,
  onTogglePaid,
  onOpenSimulateModal,
}: OverviewViewProps) {
  const [expandedEntityId, setExpandedEntityId] = useState<string | null>(
    entities[0]?.entityId ?? null
  );

  const label = config.accountLabel || config.accountId;
  const daysToDue = latestBill ? getDaysBetween('2026-12-07', latestBill.dueDate) : 0;
  const periodDays = latestBill
    ? Math.max(1, getDaysBetween(latestBill.periodStart, latestBill.periodEnd))
    : 30;
  const dailyAvg = latestBill ? (latestBill.consumptionUnits / periodDays).toFixed(2) : '0.00';
  const deltaFromGjs = latestBill ? latestBill.consumptionUnits - config.gruhaJyothiAverage : 0;
  const isPaid = latestBill?.status === 'paid';

  return (
    <div className="space-y-6">
      {/* Page Title & Toolbar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            BESCOM · {label}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono tabular-nums">Acc {config.accountId}</span>
            {config.rrNumber && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{config.rrNumber}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {latestBill ? `Period ${latestBill.billPeriodLabel}` : 'Awaiting first monthly poll'}
            </span>
            {latestBill && (
              <>
                <span aria-hidden="true">·</span>
                <span>Bill No {latestBill.billNo}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {latestBill && (
            <button
              type="button"
              onClick={() => onTogglePaid(latestBill.id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-700 ${
                isPaid
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isPaid ? 'Marked Paid' : 'Mark Bill Paid'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSimulateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-700"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{latestBill ? 'Simulate New Bill' : 'Log First Bill'}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4 divide-slate-200 rounded-xl border border-slate-200 bg-white">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Net Payable</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {latestBill ? formatInr(latestBill.netPayable) : '—'}
          </p>
          <p
            className={`mt-1.5 text-xs font-medium ${
              !latestBill
                ? 'text-slate-500'
                : isPaid
                ? 'text-emerald-700'
                : daysToDue < 0
                ? 'text-red-700'
                : 'text-amber-700'
            }`}
          >
            {!latestBill
              ? 'No bill fetched yet'
              : isPaid
              ? `Settled · Due was ${formatIsoToDdMmYyyy(latestBill.dueDate)}`
              : daysToDue >= 0
              ? `Unpaid · Due ${formatIsoToDdMmYyyy(latestBill.dueDate)} (${daysToDue}d left)`
              : `Overdue by ${Math.abs(daysToDue)} days`}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Monthly Consumption</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {latestBill ? `${latestBill.consumptionUnits} kWh` : '—'}
          </p>
          <p className="mt-1.5 font-mono text-xs tabular-nums text-slate-500">
            {latestBill
              ? `${latestBill.prevReading} → ${latestBill.presReading} · ${dailyAvg} kWh/day`
              : 'Meter reading pending'}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Gruha Jyothi Benchmark</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {config.gruhaJyothiAverage > 0 ? `${config.gruhaJyothiAverage.toFixed(2)} kWh` : 'Not set'}
          </p>
          <p
            className={`mt-1.5 text-xs font-medium tabular-nums ${
              !latestBill || config.gruhaJyothiAverage <= 0
                ? 'text-slate-500'
                : deltaFromGjs <= 0
                ? 'text-emerald-700'
                : 'text-amber-700'
            }`}
          >
            {!latestBill || config.gruhaJyothiAverage <= 0
              ? 'Optional FY22-23 baseline'
              : deltaFromGjs <= 0
              ? `${Math.abs(deltaFromGjs).toFixed(2)} kWh under FY22-23 avg`
              : `${deltaFromGjs.toFixed(2)} kWh above FY22-23 avg`}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Recorded Demand &amp; PF</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {latestBill ? `${latestBill.recordedMdKw.toFixed(1)} kW` : '—'}
          </p>
          <p className="mt-1.5 font-mono text-xs tabular-nums text-slate-500">
            {latestBill
              ? `Sanctioned ${config.sanctionedLoadKw.toFixed(1)} kW · PF ${latestBill.powerFactor.toFixed(2)}`
              : `Sanctioned ${config.sanctionedLoadKw.toFixed(1)} kW`}
          </p>
        </div>
      </div>

      {/* Main Split: Home Assistant Entities + Physical Receipt Breakdown */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <section className="xl:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Home Assistant Entity States
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Created automatically for <span className="font-mono">{config.accountId}</span> · Click a row to inspect attributes
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {entities.length} entities
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {entities.map((entity) => {
              const isExpanded = expandedEntityId === entity.entityId;
              const isBinaryOn = entity.domain === 'binary_sensor' && entity.state === 'on';
              const isBinaryOff = entity.domain === 'binary_sensor' && entity.state === 'off';

              return (
                <div key={entity.entityId}>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedEntityId(isExpanded ? null : entity.entityId)
                    }
                    className="flex w-full items-center justify-between gap-4 px-5 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-sky-700"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {entity.friendlyName}
                        </p>
                        <p className="font-mono text-xs text-slate-500 truncate">
                          {entity.entityId}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          isBinaryOn
                            ? entity.entityId.includes('overdue')
                              ? 'text-red-700'
                              : 'text-sky-700'
                            : isBinaryOff || entity.state === 'unknown'
                            ? 'text-slate-500'
                            : 'text-slate-900'
                        }`}
                      >
                        {entity.state}
                        {entity.unitOfMeasurement && entity.state !== 'unknown'
                          ? ` ${entity.unitOfMeasurement}`
                          : ''}
                      </span>
                      {(entity.deviceClass || entity.stateClass) && (
                        <p className="font-mono text-[11px] text-slate-400">
                          {[entity.deviceClass, entity.stateClass].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 pl-12">
                      <p className="text-[11px] font-medium text-slate-500 mb-1.5">
                        State Attributes
                      </p>
                      <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-slate-700">
                        {JSON.stringify(entity.attributes, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="xl:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <ReceiptText className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">
                BESCOM Bill Statement
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {latestBill ? formatIsoToDdMmYyyy(latestBill.readingDate) : 'Pending'}
            </span>
          </div>

          {!latestBill ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-900">
                Awaiting First Monthly Bill for {config.accountId}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Once configured in Home Assistant via Add Integration, sensors remain{' '}
                <span className="font-mono">unknown</span> until the first bill arrives via{' '}
                <span className="font-mono">{config.pollingSource}</span> or{' '}
                <span className="font-mono">bescom_bill.push_bill</span>.
              </p>
              <button
                type="button"
                onClick={onOpenSimulateModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Simulate First Bill</span>
              </button>
            </div>
          ) : (
            <div className="p-5 font-mono text-xs text-slate-800 space-y-4">
              <div className="border-b border-dashed border-slate-300 pb-3 space-y-1">
                <p className="font-semibold text-slate-900">BESCOM · ELECTRICITY BILL</p>
                <p className="text-slate-500">GSTN No: 29AACCB1412G1Z5</p>
                <p className="text-slate-600">{config.subdivision}</p>
              </div>

              <div className="border-b border-dashed border-slate-300 pb-3 space-y-1.5 tabular-nums">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">RR No / Acc Id</span>
                  <span className="font-medium text-slate-900">
                    {config.rrNumber || '—'} / {config.accountId}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Name</span>
                  <span className="text-right text-slate-900">{config.consumerName}</span>
                </div>
                {config.address && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Address</span>
                    <span className="text-right text-slate-700 max-w-[240px]">
                      {config.address}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Tariff / Sanc Load</span>
                  <span>
                    {config.tariff} · {config.sanctionedLoadKw.toFixed(0)}KW+{config.sanctionedLoadHp}HP
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Bill Period</span>
                  <span>{latestBill.billPeriodLabel}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Bill No</span>
                  <span>{latestBill.billNo}</span>
                </div>
              </div>

              <div className="border-b border-dashed border-slate-300 pb-3 space-y-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-500">Pres. Rdg. / Prev. Rdg.</span>
                  <span>
                    {latestBill.presReading} / {latestBill.prevReading}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Consumption (Units)</span>
                  <span className="font-semibold text-slate-900">
                    {latestBill.consumptionUnits} kWh
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Recorded MD / PF</span>
                  <span>
                    {latestBill.recordedMdKw.toFixed(1)} KW · {latestBill.powerFactor.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="border-b border-dashed border-slate-300 pb-3 space-y-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    Fixed ({latestBill.fixedLoadKw.toFixed(1)} KW @ {latestBill.fixedRate.toFixed(1)})
                  </span>
                  <span>{latestBill.fixedCharges.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    Energy ({latestBill.consumptionUnits}.0 @ {latestBill.energyRate.toFixed(1)})
                  </span>
                  <span>{latestBill.energyCharges.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    FPPCA ({latestBill.consumptionUnits}.0 @ {latestBill.fppcaRate.toFixed(2)})
                  </span>
                  <span>{latestBill.fppcaCharges.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    P &amp; G Surcharge (@ {latestBill.pgSurchargeRate.toFixed(2)})
                  </span>
                  <span>{latestBill.pgSurchargeCharges.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    Tax @ {latestBill.taxRatePercent.toFixed(1)}%
                  </span>
                  <span>{latestBill.taxAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">PF / Ex.Load Penalty</span>
                  <span>
                    {(latestBill.pfPenalty + latestBill.exLoadPenalty).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Interest</span>
                  <span>{latestBill.interest.toFixed(2)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200 font-semibold text-slate-900">
                  <span>Cur. Demand Payable</span>
                  <span>{formatInr(latestBill.currentDemandPayable)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">FY25 True Up Charges (EC)</span>
                  <span>{latestBill.trueUpEc.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">FY25 True Up Charges (TAX)</span>
                  <span>{latestBill.trueUpTax.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Arrears</span>
                  <span>{latestBill.arrears.toFixed(2)}</span>
                </div>
              </div>

              <div className="space-y-1.5 tabular-nums">
                <div className="flex justify-between text-sm font-bold text-slate-900">
                  <span>Net Payable</span>
                  <span>{formatInr(latestBill.netPayable)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Due Date</span>
                  <span>{formatIsoToDdMmYyyy(latestBill.dueDate)}</span>
                </div>
                <p className="pt-2 text-[11px] text-slate-400 text-center">
                  {latestBill.receiptStamp}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
