import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_MESSAGE_TEMPLATE, settingsPayload, shouldMigrateLocalSettings } from '../src/finance/logic.ts';

const root = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf-8');

test('Lembretes: migra localStorage só na primeira vez e com conteúdo', () => {
  const local = { pixKey: 'pix@x.com', template: DEFAULT_MESSAGE_TEMPLATE };
  assert.equal(shouldMigrateLocalSettings({ isDefault: true }, true, local), true);
  assert.equal(shouldMigrateLocalSettings({ isDefault: false }, true, local), false, 'servidor já tem preferências');
  assert.equal(shouldMigrateLocalSettings({ isDefault: true }, false, local), false, 'nada no navegador');
  assert.equal(shouldMigrateLocalSettings({ isDefault: true }, true, { pixKey: ' ', template: DEFAULT_MESSAGE_TEMPLATE }), false, 'só defaults');
  assert.equal(shouldMigrateLocalSettings({ isDefault: true }, true, { pixKey: '', template: 'Oi {nome}' }), true);
});

test('Lembretes: payload do PUT /billing/settings normaliza campos', () => {
  assert.deepEqual(settingsPayload({ pixKey: '  ', messageTemplate: ' Oi ', daysBefore: 99, remindDueToday: 1, remindOverdue: 0 }), {
    pixKey: null, messageTemplate: 'Oi', daysBefore: 15, remindDueToday: true, remindOverdue: false,
  });
  assert.equal(settingsPayload({ pixKey: 'a', messageTemplate: 'b', daysBefore: -3, remindDueToday: true, remindOverdue: true }).daysBefore, 0);
});

test('Lembretes: FinancePage usa backend (settings/reminders) e painel com WhatsApp', () => {
  const page = read('src/pages/FinancePage.tsx');
  assert.match(page, /apiClient\.get\('\/billing\/settings'\)/);
  assert.match(page, /apiClient\.get\('\/billing\/reminders'\)/);
  assert.match(page, /<RemindersPanel/);
  assert.match(page, /<BillingPreferences/);
  const panel = read('src/finance/reminders.tsx');
  assert.match(panel, /Cobrar no WhatsApp/);
  assert.match(panel, /Marcar como lembrado/);
  assert.match(panel, /\/reminded`/);
  assert.match(panel, /apiClient\.put\('\/billing\/settings'/);
});
