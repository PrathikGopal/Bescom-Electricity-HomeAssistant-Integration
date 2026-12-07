/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { AddAccountModal } from './components/AddAccountModal';
import { IntegrationCodeView } from './components/IntegrationCodeView';
import { LovelaceYamlView } from './components/LovelaceYamlView';
import { MonthlyLedgerView } from './components/MonthlyLedgerView';
import { OverviewView } from './components/OverviewView';
import { SidebarConfig } from './components/SidebarConfig';
import { SimulateBillModal } from './components/SimulateBillModal';
import { TopBar, WorkspaceTab } from './components/TopBar';
import {
  BescomAccountConfig,
  BescomAccountEntry,
  BescomBillRecord,
  DEFAULT_ACCOUNT_CONFIG,
  INITIAL_ACCOUNTS,
  deriveHaEntities,
} from './utils/bescomBill';
import {
  generateAutomationsYaml,
  generateIntegrationFiles,
  generateLovelaceYaml,
} from './utils/haIntegrationGenerator';
import { buildZipArchive } from './utils/zipBuilder';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [accounts, setAccounts] = useState<BescomAccountEntry[]>(INITIAL_ACCOUNTS);
  const [activeAccountId, setActiveAccountId] = useState<string>(
    INITIAL_ACCOUNTS[0].config.accountId
  );
  const [isSimulateOpen, setIsSimulateOpen] = useState(false);
  const [isAddAccountOpen, setIsAddAccountOpen] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  const activeEntry =
    accounts.find((a) => a.config.accountId === activeAccountId) ?? accounts[0];
  const config = activeEntry.config;
  const bills = activeEntry.bills;
  const latestBill = bills[0] ?? null;

  const entities = useMemo(
    () => deriveHaEntities(latestBill, config),
    [latestBill, config]
  );

  const integrationFiles = useMemo(() => generateIntegrationFiles(), []);

  const lovelaceYaml = useMemo(
    () => generateLovelaceYaml(accounts),
    [accounts]
  );

  const automationsYaml = useMemo(
    () => generateAutomationsYaml(accounts),
    [accounts]
  );

  const handleUpdateActiveConfig = (nextConfig: BescomAccountConfig) => {
    setAccounts((prev) =>
      prev.map((entry) =>
        entry.config.accountId === activeEntry.config.accountId
          ? { ...entry, config: nextConfig }
          : entry
      )
    );
    if (nextConfig.accountId !== activeAccountId) {
      setActiveAccountId(nextConfig.accountId);
    }
  };

  const handleResetActiveConfig = () => {
    if (activeEntry.config.id === DEFAULT_ACCOUNT_CONFIG.id) {
      handleUpdateActiveConfig(DEFAULT_ACCOUNT_CONFIG);
    }
  };

  const handleAddAccount = (newConfig: BescomAccountConfig) => {
    setAccounts((prev) => [...prev, { config: newConfig, bills: [] }]);
    setActiveAccountId(newConfig.accountId);
  };

  const handleRemoveAccount = (accountId: string) => {
    setAccounts((prev) => {
      if (prev.length <= 1) return prev;
      const filtered = prev.filter((a) => a.config.accountId !== accountId);
      if (activeAccountId === accountId && filtered[0]) {
        setActiveAccountId(filtered[0].config.accountId);
      }
      return filtered;
    });
  };

  const handleTogglePaid = (billId: string) => {
    setAccounts((prev) =>
      prev.map((entry) =>
        entry.config.accountId === activeEntry.config.accountId
          ? {
              ...entry,
              bills: entry.bills.map((bill) =>
                bill.id === billId
                  ? { ...bill, status: bill.status === 'paid' ? 'unpaid' : 'paid' }
                  : bill
              ),
            }
          : entry
      )
    );
  };

  const handleAddBill = (newBill: BescomBillRecord) => {
    setAccounts((prev) =>
      prev.map((entry) =>
        entry.config.accountId === activeEntry.config.accountId
          ? { ...entry, bills: [newBill, ...entry.bills] }
          : entry
      )
    );
  };

  const handleDownloadZip = () => {
    const entries = [
      ...integrationFiles.map((file) => ({
        path: file.path,
        content: file.content,
      })),
      { path: 'lovelace_dashboard.yaml', content: lovelaceYaml },
      { path: 'automations.yaml', content: automationsYaml },
    ];

    const archive = buildZipArchive(entries);
    const blob = new Blob([archive.slice()], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'bescom_bill_ha_integration.zip';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);

    setDownloadSuccess(true);
    window.setTimeout(() => setDownloadSuccess(false), 2200);
  };

  return (
    <div id="top" className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onDownloadZip={handleDownloadZip}
        downloadSuccess={downloadSuccess}
      />

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col lg:flex-row">
        <SidebarConfig
          accounts={accounts}
          activeAccountId={activeEntry.config.accountId}
          config={config}
          onSelectAccount={setActiveAccountId}
          onOpenAddAccount={() => setIsAddAccountOpen(true)}
          onRemoveAccount={handleRemoveAccount}
          onChange={handleUpdateActiveConfig}
          onReset={handleResetActiveConfig}
        />

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          {activeTab === 'overview' && (
            <OverviewView
              config={config}
              latestBill={latestBill}
              entities={entities}
              onTogglePaid={handleTogglePaid}
              onOpenSimulateModal={() => setIsSimulateOpen(true)}
            />
          )}

          {activeTab === 'code' && (
            <IntegrationCodeView
              files={integrationFiles}
              onDownloadZip={handleDownloadZip}
            />
          )}

          {activeTab === 'lovelace' && (
            <LovelaceYamlView
              accounts={accounts}
              activeConfig={config}
              lovelaceYaml={lovelaceYaml}
              automationsYaml={automationsYaml}
            />
          )}

          {activeTab === 'ledger' && (
            <MonthlyLedgerView
              config={config}
              bills={bills}
              onTogglePaid={handleTogglePaid}
              onOpenSimulateModal={() => setIsSimulateOpen(true)}
            />
          )}
        </main>
      </div>

      {isSimulateOpen && (
        <SimulateBillModal
          config={config}
          latestBill={latestBill}
          onClose={() => setIsSimulateOpen(false)}
          onAddBill={handleAddBill}
        />
      )}

      {isAddAccountOpen && (
        <AddAccountModal
          existingAccountIds={accounts.map((a) => a.config.accountId)}
          onClose={() => setIsAddAccountOpen(false)}
          onAddAccount={handleAddAccount}
        />
      )}
    </div>
  );
}
