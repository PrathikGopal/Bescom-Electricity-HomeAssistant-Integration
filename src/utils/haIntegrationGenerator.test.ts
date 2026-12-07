import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BescomAccountEntry,
  DEFAULT_ACCOUNT_CONFIG,
  INITIAL_ACCOUNTS,
} from './bescomBill';
import {
  generateIntegrationFiles,
  generateLovelaceYaml,
  generateAutomationsYaml,
} from './haIntegrationGenerator';
import { buildZipArchive, crc32 } from './zipBuilder';

test('generateIntegrationFiles produces generic multi-account custom_component with no hardcoded personal Account ID', () => {
  const files = generateIntegrationFiles();
  const paths = files.map((f) => f.path);

  assert.ok(paths.includes('custom_components/bescom_bill/__init__.py'));
  assert.ok(paths.includes('custom_components/bescom_bill/manifest.json'));
  assert.ok(paths.includes('custom_components/bescom_bill/config_flow.py'));
  assert.ok(paths.includes('custom_components/bescom_bill/coordinator.py'));
  assert.ok(paths.includes('custom_components/bescom_bill/sensor.py'));
  assert.ok(paths.includes('custom_components/bescom_bill/binary_sensor.py'));

  const constPy = files.find((f) => f.path.endsWith('const.py'));
  assert.ok(constPy);
  assert.equal(constPy.content.includes('2243135158'), false);
  assert.equal(constPy.content.includes('ADITYA VARDARAJAN'), false);

  const configFlowPy = files.find((f) => f.path.endsWith('config_flow.py'));
  assert.ok(configFlowPy?.content.includes('vol.Required(CONF_ACCOUNT_ID): str'));
  assert.ok(configFlowPy?.content.includes('async_set_unique_id(f"bescom_{account_id}")'));
  assert.ok(configFlowPy?.content.includes('_abort_if_unique_id_configured()'));

  const initPy = files.find((f) => f.path.endsWith('__init__.py'));
  assert.ok(initPy?.content.includes('if not hass.data[DOMAIN]:'));

  const readme = files.find((f) => f.path === 'README.md');
  assert.ok(readme?.content.includes('## Lovelace UI Example'));
  assert.ok(readme?.content.includes('## Automation Examples'));
  assert.ok(readme?.content.includes('Via HACS'));
});

test('Lovelace and Automations YAML generate separate sections for multiple accounts', () => {
  const accounts: BescomAccountEntry[] = [
    ...INITIAL_ACCOUNTS,
    {
      config: {
        ...DEFAULT_ACCOUNT_CONFIG,
        id: 'acc-9988776655',
        accountLabel: 'Office',
        accountId: '9988776655',
        rrNumber: 'C8EH99887',
      },
      bills: [],
    },
  ];

  const lovelace = generateLovelaceYaml(accounts);
  assert.ok(lovelace.includes('sensor.bescom_home_net_payable'));
  assert.ok(lovelace.includes('sensor.bescom_office_net_payable'));
  assert.ok(lovelace.includes('account_id: "2243135158"'));
  assert.ok(lovelace.includes('account_id: "9988776655"'));

  const automations = generateAutomationsYaml(accounts);
  assert.ok(automations.includes('binary_sensor.bescom_home_new_bill_available'));
  assert.ok(automations.includes('binary_sensor.bescom_office_new_bill_available'));
});

test('buildZipArchive produces a valid PKZIP archive with expected header signatures and CRC32', () => {
  const sampleBytes = new TextEncoder().encode('123456789');
  assert.equal(crc32(sampleBytes), 0xcbf43926);

  const files = generateIntegrationFiles();
  const zipBytes = buildZipArchive(files.map((f) => ({ path: f.path, content: f.content })));

  assert.equal(zipBytes[0], 0x50);
  assert.equal(zipBytes[1], 0x4b);
  assert.equal(zipBytes[2], 0x03);
  assert.equal(zipBytes[3], 0x04);

  const eocdOffset = zipBytes.length - 22;
  assert.equal(zipBytes[eocdOffset], 0x50);
  assert.equal(zipBytes[eocdOffset + 1], 0x4b);
  assert.equal(zipBytes[eocdOffset + 2], 0x05);
  assert.equal(zipBytes[eocdOffset + 3], 0x06);
});

test('Repository root includes valid HACS custom_components/bescom_bill files matching generator', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  const rootDir = process.cwd();
  const files = generateIntegrationFiles().filter((f) => f.path !== 'README.md');

  for (const file of files) {
    const fullPath = path.join(rootDir, file.path);
    assert.ok(fs.existsSync(fullPath), `Missing HACS repository file: ${file.path}`);
    const diskContent = fs.readFileSync(fullPath, 'utf8').trimEnd();
    assert.equal(diskContent, file.content.trimEnd(), `Drift detected in ${file.path}`);
  }

  const hacs = JSON.parse(fs.readFileSync(path.join(rootDir, 'hacs.json'), 'utf8'));
  assert.equal(hacs.name, 'BESCOM Monthly Electricity Bill');

  const manifest = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'custom_components/bescom_bill/manifest.json'), 'utf8')
  );
  assert.equal(manifest.domain, 'bescom_bill');
  assert.equal(manifest.config_flow, true);
  assert.ok(manifest.version);
});
