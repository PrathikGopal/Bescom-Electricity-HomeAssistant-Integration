import { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  BescomAccountConfig,
  BescomAccountEntry,
  PollingSource,
  getAccountEntitySlug,
} from '../utils/bescomBill';

interface SidebarConfigProps {
  accounts: BescomAccountEntry[];
  activeAccountId: string;
  config: BescomAccountConfig;
  onSelectAccount: (accountId: string) => void;
  onOpenAddAccount: () => void;
  onRemoveAccount: (accountId: string) => void;
  onChange: (next: BescomAccountConfig) => void;
  onReset: () => void;
}

const POLLING_SOURCE_OPTIONS: { value: PollingSource; label: string }[] = [
  { value: 'portal_and_imap', label: 'BESCOM Portal + IMAP E-Bill' },
  { value: 'portal_playwright', label: 'BESCOM Portal + Sidecar Bridge' },
  { value: 'imap_only', label: 'IMAP E-Bill Alerts Only' },
  { value: 'webhook_push', label: 'Webhook / Service Push Only' },
];

export function SidebarConfig({
  accounts,
  activeAccountId,
  config,
  onSelectAccount,
  onOpenAddAccount,
  onRemoveAccount,
  onChange,
  onReset,
}: SidebarConfigProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const update = <K extends keyof BescomAccountConfig>(
    key: K,
    value: BescomAccountConfig[K]
  ) => {
    onChange({ ...config, [key]: value });
  };

  const entitySlug = getAccountEntitySlug(config);

  return (
    <aside className="w-full lg:w-[292px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white px-4 py-3 lg:p-5">
      <div className="flex items-center justify-between lg:pb-4 lg:border-b lg:border-slate-200">
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          className="flex lg:hidden items-center gap-2 text-left min-w-0"
        >
          {mobileOpen ? (
            <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <span className="text-sm font-semibold text-slate-900">
              {config.accountLabel || config.accountId}
            </span>
            <span className="ml-2 font-mono text-xs text-slate-500 tabular-nums">
              {accounts.length} {accounts.length === 1 ? 'account' : 'accounts'}
            </span>
          </div>
        </button>

        <div className="hidden lg:block">
          <h2 className="text-sm font-semibold text-slate-900">Configured Accounts</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {accounts.length} {accounts.length === 1 ? 'entry' : 'entries'} via Add Integration
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddAccount}
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-sky-700 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Add Account</span>
        </button>
      </div>

      <div className={`${mobileOpen ? 'block' : 'hidden'} lg:block`}>
        {/* Multi-account switcher list */}
        <ul aria-label="BESCOM account entries" className="mt-3 space-y-1.5 border-b border-slate-200 pb-4">
          {accounts.map((entry) => {
            const isSelected = entry.config.accountId === activeAccountId;
            return (
              <li key={entry.config.accountId} className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectAccount(entry.config.accountId)}
                  aria-current={isSelected ? 'true' : undefined}
                  className={`flex-1 rounded-lg px-3 py-2 text-left transition-colors min-w-0 ${
                    isSelected
                      ? 'bg-sky-50 text-sky-900 border border-sky-200'
                      : 'text-slate-700 hover:bg-slate-50 border border-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">
                      {entry.config.accountLabel || entry.config.accountId}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500 shrink-0">
                      {entry.bills.length} {entry.bills.length === 1 ? 'bill' : 'bills'}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-slate-500 tabular-nums truncate mt-0.5">
                    {entry.config.accountId}
                    {entry.config.rrNumber ? ` · ${entry.config.rrNumber}` : ''}
                  </p>
                </button>

                {accounts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemoveAccount(entry.config.accountId)}
                    aria-label={`Remove account ${entry.config.accountLabel || entry.config.accountId}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        <div className="mt-4 flex items-center justify-between">
          <div>
            <h3 className="text-xs font-semibold text-slate-900">Entry Config Flow</h3>
            <p className="font-mono text-[11px] text-slate-500 mt-0.5 truncate">
              {entitySlug}_*
            </p>
          </div>
          <button
            type="button"
            onClick={onReset}
            title="Reset entry settings"
            aria-label="Reset account configuration to bill defaults"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-sky-700"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <form
          className="mt-3 space-y-3.5"
          onSubmit={(e) => {
            e.preventDefault();
          }}
        >
          <div>
            <label
              htmlFor="cfg-account-label"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Account Nickname
            </label>
            <input
              id="cfg-account-label"
              type="text"
              value={config.accountLabel}
              onChange={(e) => update('accountLabel', e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="cfg-account-id"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              BESCOM Account ID (10 digits)
            </label>
            <input
              id="cfg-account-id"
              type="text"
              inputMode="numeric"
              maxLength={10}
              value={config.accountId}
              onChange={(e) => update('accountId', e.target.value.replace(/\D/g, '').slice(0, 10))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="cfg-rr-number"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              RR Number
            </label>
            <input
              id="cfg-rr-number"
              type="text"
              value={config.rrNumber}
              onChange={(e) => update('rrNumber', e.target.value.toUpperCase())}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="cfg-polling-source"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Monthly Retrieval Method
            </label>
            <select
              id="cfg-polling-source"
              value={config.pollingSource}
              onChange={(e) => update('pollingSource', e.target.value as PollingSource)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-sky-700 focus:outline-none"
            >
              {POLLING_SOURCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="cfg-cycle-day"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Billing Day
              </label>
              <input
                id="cfg-cycle-day"
                type="number"
                min={1}
                max={28}
                value={config.billingCycleDay}
                onChange={(e) =>
                  update('billingCycleDay', Math.min(28, Math.max(1, Number(e.target.value) || 5)))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-700 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-poll-hours"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Poll (Hours)
              </label>
              <input
                id="cfg-poll-hours"
                type="number"
                min={1}
                max={24}
                value={config.pollIntervalHours}
                onChange={(e) =>
                  update('pollIntervalHours', Math.min(24, Math.max(1, Number(e.target.value) || 6)))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="cfg-reminder-days"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Remind (Days)
              </label>
              <input
                id="cfg-reminder-days"
                type="number"
                min={1}
                max={14}
                value={config.dueReminderDays}
                onChange={(e) =>
                  update('dueReminderDays', Math.min(14, Math.max(1, Number(e.target.value) || 3)))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-700 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-gjs-avg"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                GJS Avg (kWh)
              </label>
              <input
                id="cfg-gjs-avg"
                type="number"
                step="0.01"
                min={0}
                value={config.gruhaJyothiAverage}
                onChange={(e) => update('gruhaJyothiAverage', Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-700 focus:outline-none"
              />
            </div>
          </div>
        </form>
      </div>
    </aside>
  );
}
