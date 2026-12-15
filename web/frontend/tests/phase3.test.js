import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildChargeMessage, formatBRL, normalizeWhatsappPhone, parseBRL, shiftMonth, whatsappLink } from '../src/finance/logic.ts';

const root = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf-8');

test('Fase 3: rotas novas com lazy loading e sem placeholder', () => {
  const app = read('src/App.tsx');
  for (const page of ['FinancePage', 'CheckinsPage', 'RankingsPage', 'MessagesPage', 'AgendaPage', 'SettingsPage']) {
    assert.match(app, new RegExp(`const ${page} = lazyPage\\(\\(\\) => import\\('./pages/${page}'\\)`), `${page} deve ser lazy`);
  }
  assert.doesNotMatch(app, /ComingSoonPage section=/, 'placeholders da fase 3 removidos');
});

test('Fase 3: mensagens lê ?studentId= e ?para= e usa broadcast', () => {
  const src = read('src/pages/MessagesPage.tsx');
  assert.match(src, /params\.get\('studentId'\)/);
  assert.match(src, /params\.get\('para'\)/);
  assert.match(src, /\/messages\/broadcast/);
});

test('Fase 3: configurações lê ?aba=identidade e salva em /branding', () => {
  const src = read('src/pages/SettingsPage.tsx');
  assert.match(src, /'identidade'/);
  assert.match(src, /apiClient\s*\.put\('\/branding'/);
});

test('Fase 3: capa do login em WebP otimizada', () => {
  const webp = path.join(root, 'public', 'capa-login.webp');
  assert.ok(fs.existsSync(webp), 'capa-login.webp deve existir');
  assert.ok(fs.statSync(webp).size < 200 * 1024, 'capa WebP deve ter menos de 200 kB');
  assert.match(read('src/components/layout/AuthLayout.tsx'), /capa-login\.webp/);
});

test('Financeiro: dinheiro e WhatsApp (porte de finance-logic.ts)', () => {
  assert.equal(formatBRL(123456), 'R$ 1.234,56');
  assert.equal(parseBRL('1.234,56'), 123456);
  assert.equal(parseBRL('250'), 25000);
  assert.equal(parseBRL('abc'), null);
  assert.equal(normalizeWhatsappPhone('(11) 98888-7777'), '5511988887777');
  assert.equal(normalizeWhatsappPhone('123'), null);
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  const msg = buildChargeMessage('Oi {nome}, {valor} em {vencimento}. Pix {pix}', { nome: 'Joao Silva', valor: 'R$ 250,00', vencimento: '10/12/2026', pix: '' });
  assert.equal(msg, 'Oi Joao, R$ 250,00 em 10/12/2026. Pix (informe sua chave Pix)');
  assert.match(whatsappLink('11988887777', 'oi tudo'), /^https:\/\/wa\.me\/5511988887777\?text=oi%20tudo$/);
});
