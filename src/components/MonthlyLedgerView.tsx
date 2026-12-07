import { useState } from 'react';
import { Plus, Search } from 'lucide-react';
import {
  BescomAccountConfig,
  BescomBillRecord,
  formatInr,
  formatIsoToDdMmYyyy,
} from '../utils/bescomBill';

interface MonthlyLedgerViewProps {
  config: BescomAccountConfig;
  bills: BescomBillRecord[];
  onTogglePaid: (billId: string) => void;
  onOpenSimulateModal: () => void;
}

export function MonthlyLedgerView({
  config,
  bills,
  onTogglePaid,
  onOpenSimulateModal,
}: MonthlyLedgerViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'paid'>('all');

  const filteredBills = bills.filter((bill) => {
    if (statusFilter !== 'all' && bill.status !== statusFilter) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      bill.billNo.toLowerCase().includes(q) ||
      bill.billPeriodLabel.toLowerCase().includes(q) ||
      String(bill.netPayable).includes(q) ||
      String(bill.consumptionUnits).includes(q)
    );
  });

  const maxUnits = Math.max(
    config.gruhaJyothiAverage,
    ...bills.map((b) => b.consumptionUnits),
    250
  );

  const totalUnits = bills.reduce((sum, b) => sum + b.consumptionUnits, 0);
  const totalAmount = bills.reduce((sum, b) => sum + b.netPayable, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Monthly Bill Ledger · {config.accountLabel || config.accountId}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span className="font-mono">Acc {config.accountId}</span>
            <span aria-hidden="true">·</span>
            <span>{bills.length} billing cycles</span>
            <span aria-hidden="true">·</span>
            <span>Total {totalUnits.toLocaleString('en-IN')} kWh</span>
            <span aria-hidden="true">·</span>
            <span>Total {formatInr(totalAmount)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSimulateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-700"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add Monthly Bill</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="ledger-search" className="sr-only">
            Search bills by bill number, period, or units
          </label>
          <input
            id="ledger-search"
            type="search"
            placeholder="Search bill no, period, or kWh..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-700 focus:outline-none"
          />
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto">
          {([
            { id: 'all', label: 'All' },
            { id: 'unpaid', label: 'Unpaid' },
            { id: 'paid', label: 'Paid' },
          ] as const).map((status) => (
            <button
              key={status.id}
              type="button"
              onClick={() => setStatusFilter(status.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === status.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ledger Data Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {bills.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              No monthly bills logged yet for {config.accountId}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Bills will populate automatically after polling or webhook push, or you can simulate the first bill below.
            </p>
            <button
              type="button"
              onClick={onOpenSimulateModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log First Monthly Bill</span>
            </button>
          </div>
        ) : filteredBills.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">No matching BESCOM bills</p>
            <p className="mt-1 text-xs text-slate-500">
              Clear your search filter or log a new monthly meter reading.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Bill Period
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Bill No
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">
                    Meter Rdg
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    {config.gruhaJyothiAverage > 0
                      ? `Consumption vs. ${config.gruhaJyothiAverage.toFixed(0)} kWh Avg`
                      : 'Consumption'}
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">
                    Due Date
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">
                    Net Payable
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {filteredBills.map((bill) => {
                  const pct = Math.min(100, Math.round((bill.consumptionUnits / maxUnits) * 100));
                  const gjsPct = Math.min(
                    100,
                    Math.round((config.gruhaJyothiAverage / maxUnits) * 100)
                  );
                  const overBaseline =
                    config.gruhaJyothiAverage > 0 &&
                    bill.consumptionUnits > config.gruhaJyothiAverage;

                  return (
                    <tr key={bill.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-medium text-slate-900">
                          {bill.billPeriodLabel}
                        </span>
                        {bill.isLatestAttachment && (
                          <span className="block text-[11px] text-sky-700">
                            Attached receipt
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600 whitespace-nowrap">
                        {bill.billNo}
                      </td>
                      <td className="px-4 py-3 font-mono text-right text-slate-600 whitespace-nowrap">
                        {bill.prevReading} → {bill.presReading}
                      </td>
                      <td className="px-4 py-3 min-w-[200px]">
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-semibold text-slate-900 w-16 shrink-0">
                            {bill.consumptionUnits} kWh
                          </span>
                          <div className="relative h-2 flex-1 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                overBaseline ? 'bg-amber-500' : 'bg-sky-600'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                            {config.gruhaJyothiAverage > 0 && (
                              <div
                                aria-hidden="true"
                                title={`Gruha Jyothi FY22-23 Avg: ${config.gruhaJyothiAverage} kWh`}
                                className="absolute inset-y-0 w-0.5 bg-slate-900/70"
                                style={{ left: `${gjsPct}%` }}
                              />
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-right text-slate-600 whitespace-nowrap">
                        {formatIsoToDdMmYyyy(bill.dueDate)}
                      </td>
                      <td className="px-4 py-3 font-mono text-right font-semibold text-slate-900 whitespace-nowrap">
                        {formatInr(bill.netPayable)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onTogglePaid(bill.id)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            bill.status === 'paid'
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                          }`}
                        >
                          {bill.status === 'paid' ? 'Paid' : 'Unpaid'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
