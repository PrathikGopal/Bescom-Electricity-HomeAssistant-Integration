import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  BescomAccountConfig,
  BescomAccountEntry,
  getAccountEntitySlug,
} from '../utils/bescomBill';

interface LovelaceYamlViewProps {
  accounts: BescomAccountEntry[];
  activeConfig: BescomAccountConfig;
  lovelaceYaml: string;
  automationsYaml: string;
}

export function LovelaceYamlView({
  accounts,
  activeConfig,
  lovelaceYaml,
  automationsYaml,
}: LovelaceYamlViewProps) {
  const [subTab, setSubTab] = useState<'lovelace' | 'automations'>('lovelace');
  const [copied, setCopied] = useState(false);

  const activeYaml = subTab === 'lovelace' ? lovelaceYaml : automationsYaml;
  const activeSlug = getAccountEntitySlug(activeConfig);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeYaml);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure cleanly
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Lovelace Dashboard &amp; Bill Notifications
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Multi-account Home Assistant YAML covering all {accounts.length} configured BESCOM{' '}
            {accounts.length === 1 ? 'account' : 'accounts'}.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('lovelace')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'lovelace'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Dashboard YAML
          </button>
          <button
            type="button"
            onClick={() => setSubTab('automations')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'automations'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Alert Automations
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <div className="xl:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
            <span className="font-mono text-xs font-semibold text-slate-900">
              {subTab === 'lovelace' ? 'lovelace_dashboard.yaml' : 'automations.yaml'}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-700"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Copied YAML</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy YAML</span>
                </>
              )}
            </button>
          </div>

          <div className="overflow-auto bg-slate-950 p-5 max-h-[540px]">
            <pre className="font-mono text-xs leading-relaxed text-slate-100">
              <code>{activeYaml}</code>
            </pre>
          </div>
        </div>

        <aside className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">
            How Multi-Account Alerts Work
          </h2>
          <ol className="space-y-3 text-xs text-slate-600 leading-relaxed list-decimal pl-4">
            <li>
              Each Account ID added via <span className="font-medium text-slate-900">Add Integration</span> runs its own isolated <span className="font-mono">DataUpdateCoordinator</span>.
            </li>
            <li>
              When a new <span className="font-mono">bill_no</span> arrives for an account, its <span className="font-mono text-slate-900">binary_sensor.{activeSlug}_new_bill_available</span> turns <span className="font-mono font-semibold text-sky-700">on</span>.
            </li>
            <li>
              Tapping <span className="font-medium text-slate-900">Mark Paid</span> calls <span className="font-mono">bescom_bill.mark_paid</span> scoped strictly to that <span className="font-mono">account_id</span>.
            </li>
          </ol>

          <div className="border-t border-slate-200 pt-4">
            <h3 className="text-xs font-semibold text-slate-900">
              REST Webhook Push Example
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Route bills to any configured BESCOM Account ID:
            </p>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-100 p-3 font-mono text-[11px] text-slate-800">
{`POST /api/services/bescom_bill/push_bill
{
  "account_id": "${activeConfig.accountId}",
  "bill_no": "43340727C051234",
  "net_payable": 2410.00,
  "consumption_units": 219,
  "due_date": "2027-01-19"
}`}
            </pre>
          </div>
        </aside>
      </div>
    </div>
  );
}
