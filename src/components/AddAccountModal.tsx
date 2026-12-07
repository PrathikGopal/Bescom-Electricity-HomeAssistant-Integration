import { useState } from 'react';
import { X } from 'lucide-react';
import {
  BescomAccountConfig,
  PollingSource,
} from '../utils/bescomBill';

interface AddAccountModalProps {
  existingAccountIds: string[];
  onClose: () => void;
  onAddAccount: (config: BescomAccountConfig) => void;
}

export function AddAccountModal({
  existingAccountIds,
  onClose,
  onAddAccount,
}: AddAccountModalProps) {
  const [accountId, setAccountId] = useState('');
  const [accountLabel, setAccountLabel] = useState('');
  const [rrNumber, setRrNumber] = useState('');
  const [tariff, setTariff] = useState('LT1');
  const [sanctionedLoadKw, setSanctionedLoadKw] = useState('5.0');
  const [pollingSource, setPollingSource] = useState<PollingSource>('portal_and_imap');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedId = accountId.trim();
    if (!/^\d{10}$/.test(cleanedId)) {
      setErrorMsg('Account ID must be a 10-digit BESCOM number.');
      return;
    }
    if (existingAccountIds.includes(cleanedId)) {
      setErrorMsg('This BESCOM Account ID is already configured.');
      return;
    }

    const newConfig: BescomAccountConfig = {
      id: `acc-${cleanedId}`,
      accountLabel: accountLabel.trim() || cleanedId,
      accountId: cleanedId,
      rrNumber: rrNumber.trim().toUpperCase(),
      mrCode: '',
      subdivision: 'BESCOM Bengaluru',
      consumerName: accountLabel.trim() ? `${accountLabel.trim()} Account` : `Account ${cleanedId}`,
      address: '',
      tariff: tariff.trim() || 'LT1',
      sanctionedLoadKw: Math.max(1, Number(sanctionedLoadKw) || 5.0),
      sanctionedLoadHp: 0,
      gjsRegDate: 'N/A',
      gruhaJyothiAverage: 0,
      billingCycleDay: 5,
      pollIntervalHours: 6,
      pollingSource,
      dueReminderDays: 3,
      playwrightBridgeUrl: 'http://homeassistant.local:8931/bescom/fetch',
    };

    onAddAccount(newConfig);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-account-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="add-account-title" className="text-base font-semibold text-slate-900">
              Add BESCOM Account
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Simulates Home Assistant&apos;s post-install Add Integration config flow.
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
                htmlFor="add-account-id"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                10-Digit BESCOM Account ID
              </label>
              <input
                id="add-account-id"
                type="text"
                inputMode="numeric"
                maxLength={10}
                placeholder="e.g. 9988776655"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value.replace(/\D/g, '').slice(0, 10))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-700 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="add-account-label"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Account Nickname
              </label>
              <input
                id="add-account-label"
                type="text"
                placeholder="e.g. Office, Parents Home"
                value={accountLabel}
                onChange={(e) => setAccountLabel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-sky-700 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="add-rr-number"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                RR Number (Optional)
              </label>
              <input
                id="add-rr-number"
                type="text"
                placeholder="e.g. C8EH99887"
                value={rrNumber}
                onChange={(e) => setRrNumber(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-700 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="add-tariff"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Tariff
                </label>
                <input
                  id="add-tariff"
                  type="text"
                  value={tariff}
                  onChange={(e) => setTariff(e.target.value.toUpperCase())}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-700 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="add-load-kw"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Load (kW)
                </label>
                <input
                  id="add-load-kw"
                  type="number"
                  step="0.5"
                  min="1"
                  value={sanctionedLoadKw}
                  onChange={(e) => setSanctionedLoadKw(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-700 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="add-polling-source"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Bill Retrieval Method
            </label>
            <select
              id="add-polling-source"
              value={pollingSource}
              onChange={(e) => setPollingSource(e.target.value as PollingSource)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-sky-700 focus:outline-none"
            >
              <option value="portal_and_imap">BESCOM Portal + IMAP E-Bill Alert</option>
              <option value="portal_playwright">BESCOM Portal via Sidecar Bridge</option>
              <option value="imap_only">IMAP E-Bill Email Alerts Only</option>
              <option value="webhook_push">Webhook / Service Push Only</option>
            </select>
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {errorMsg}
            </p>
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
              Add Integration Entry
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
