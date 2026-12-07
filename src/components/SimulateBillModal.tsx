import { useState } from 'react';
import { X } from 'lucide-react';
import {
  BescomAccountConfig,
  BescomBillRecord,
  calculateBescomBillFromReading,
  formatInr,
} from '../utils/bescomBill';

interface SimulateBillModalProps {
  config: BescomAccountConfig;
  latestBill: BescomBillRecord | null;
  onClose: () => void;
  onAddBill: (bill: BescomBillRecord) => void;
}

function nextMonthIso(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return '2027-01-05';
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

export function SimulateBillModal({
  config,
  latestBill,
  onClose,
  onAddBill,
}: SimulateBillModalProps) {
  const basePrevReading = latestBill?.presReading ?? 1000;
  const [readingDate, setReadingDate] = useState(() =>
    latestBill ? nextMonthIso(latestBill.readingDate) : '2026-12-05'
  );
  const [prevReading, setPrevReading] = useState(() => String(basePrevReading));
  const [presReading, setPresReading] = useState(() => String(basePrevReading + 215));
  const [recordedMdKw, setRecordedMdKw] = useState(() =>
    String(latestBill?.recordedMdKw ?? 2.0)
  );
  const [powerFactor, setPowerFactor] = useState(() =>
    String(latestBill?.powerFactor ?? 0.94)
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const numericPrev = Number(prevReading);
  const numericPres = Number(presReading);
  const isValidReading =
    Number.isFinite(numericPrev) &&
    Number.isFinite(numericPres) &&
    numericPrev >= 0 &&
    numericPres >= numericPrev;

  const previewBill = isValidReading
    ? calculateBescomBillFromReading({
        readingDate: readingDate || '2026-12-05',
        prevPeriodEnd: latestBill?.periodEnd,
        prevReading: Math.round(numericPrev),
        presReading: Math.round(numericPres),
        sanctionedLoadKw: config.sanctionedLoadKw,
        recordedMdKw: Number(recordedMdKw) || 2.0,
        powerFactor: Number(powerFactor) || 0.94,
        accountId: config.accountId,
      })
    : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!readingDate.trim()) {
      setErrorMsg('Please select a billing reading date.');
      return;
    }
    if (!isValidReading || !previewBill) {
      setErrorMsg(
        `Present reading must be at least ${numericPrev} kWh (previous reading).`
      );
      return;
    }
    setErrorMsg(null);
    onAddBill(previewBill);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="simulate-bill-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2
              id="simulate-bill-title"
              className="text-base font-semibold text-slate-900"
            >
              Simulate Monthly Bill · {config.accountLabel || config.accountId}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Account {config.accountId} — tests how Home Assistant entities react when a bill arrives.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="sim-reading-date"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Reading Date
              </label>
              <input
                id="sim-reading-date"
                type="date"
                value={readingDate}
                onChange={(e) => setReadingDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-700 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="sim-prev-reading"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Previous Reading (kWh)
              </label>
              <input
                id="sim-prev-reading"
                type="number"
                value={prevReading}
                disabled={Boolean(latestBill)}
                onChange={(e) => setPrevReading(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums text-slate-900 disabled:bg-slate-100 focus:border-sky-700 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="sim-pres-reading"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Present Reading (kWh)
              </label>
              <input
                id="sim-pres-reading"
                type="number"
                value={presReading}
                onChange={(e) => setPresReading(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-700 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="sim-recorded-md"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Max MD (kW)
                </label>
                <input
                  id="sim-recorded-md"
                  type="number"
                  step="0.1"
                  min="0"
                  value={recordedMdKw}
                  onChange={(e) => setRecordedMdKw(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-700 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="sim-pf"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Power Factor
                </label>
                <input
                  id="sim-pf"
                  type="number"
                  step="0.01"
                  min="0.5"
                  max="1.0"
                  value={powerFactor}
                  onChange={(e) => setPowerFactor(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-700 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {errorMsg}
            </p>
          )}

          {previewBill && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs tabular-nums space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600">Calculated Consumption</span>
                <span className="font-mono font-semibold text-slate-900">
                  {previewBill.consumptionUnits} kWh
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Fixed + Energy + FPPCA + Tax</span>
                <span className="font-mono text-slate-700">
                  {formatInr(previewBill.currentDemandPayable)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold text-slate-900">
                <span>Estimated Net Payable</span>
                <span className="font-mono">{formatInr(previewBill.netPayable)}</span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
            >
              Publish Monthly Bill
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
