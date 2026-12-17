/* Utilitários dos testes visuais do tutorial guiado (Playwright).
 * Uso: PLAYWRIGHT_MODULE=/caminho/node_modules/playwright OUT=/pasta node scripts/onboarding-e2e/<teste>.cjs
 * Nada sai para a internet: o app só fala com localhost e o portal tem a API simulada. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('fs');

const OUT = process.env.OUT || '/tmp/onboarding-e2e';
fs.mkdirSync(OUT, { recursive: true });
const WEB = process.env.WEB || 'http://localhost:5191';
const APP = process.env.APP || 'http://localhost:5197';
const SIZES = [[320, 568], [390, 844], [768, 1024], [1024, 768], [1440, 900]];
const TRAINER = { id: 'trainer-demo', name: 'Treinador Demo', email: 'demo@example.com', role: 'TRAINER' };

const results = [];
const check = (n, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${n} ${extra}`);

async function geometry(page, cardSel, ringSel) {
  return page.evaluate(([c, r]) => {
    const card = document.querySelector(c)?.getBoundingClientRect();
    const ring = r ? document.querySelector(r)?.getBoundingClientRect() : null;
    return {
      vw: innerWidth,
      vh: innerHeight,
      card: card && { x: card.x, y: card.y, w: card.width, h: card.height },
      ring: ring && { x: ring.x, y: ring.y, w: ring.width, h: ring.height },
    };
  }, [cardSel, ringSel]);
}

/** Balão inteiro na tela, alvo visível e balão sem cobrir o recorte. */
function judge(name, g) {
  if (!g.card) return check(name, false, 'sem balão');
  const c = g.card;
  const inside = c.x >= 0 && c.y >= 0 && c.x + c.w <= g.vw + 0.5 && c.y + c.h <= g.vh + 0.5;
  let overlap = false;
  let ringIn = true;
  if (g.ring) {
    const r = g.ring;
    overlap = !(c.x + c.w <= r.x + 2 || r.x + r.w <= c.x + 2 || c.y + c.h <= r.y + 2 || r.y + r.h <= c.y + 2);
    ringIn = r.y + r.h > 0 && r.y < g.vh && r.x < g.vw && r.x + r.w > 0;
  }
  check(name, inside && !overlap && ringIn, JSON.stringify({ inside, overlap, ringIn }));
}

async function portalContext(browser, viewport, opts = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: opts.reducedMotion ?? 'reduce' });
  const user = opts.user ?? TRAINER;
  await ctx.addInitScript(([u, admin]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    if (admin) {
      localStorage.setItem('dragoncorp_admin_token', 'x');
      localStorage.setItem('dragoncorp_admin_user', JSON.stringify(u));
    } else {
      localStorage.setItem('dragoncorp_token', 'x');
      localStorage.setItem('dragoncorp_user', JSON.stringify(u));
    }
  }, [user, Boolean(opts.admin)]);
  const events = [];
  await ctx.route('**/api/v1/**', (route) => {
    const req = route.request();
    const url = req.url();
    if (url.includes('/admin/auth/me')) return route.fulfill({ json: { user } });
    if (url.includes('/auth/me')) return route.fulfill({ json: { user, trainerProfile: null, subscription: null } });
    if (url.includes('/onboarding/progress')) return route.fulfill({ json: { state: null } });
    if (url.includes('/onboarding/events')) {
      events.push(req.postDataJSON());
      return route.fulfill({ status: 202, json: { ok: true } });
    }
    return route.fulfill({ status: 503, json: { message: 'offline (teste)' } });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, errors, events };
}

async function appLogin(browser, viewport, email, password = '123456', opts = {}) {
  const ctx = await browser.newContext({ viewport, reducedMotion: opts.reducedMotion ?? 'reduce' });
  await ctx.route('**/*', (r) => (new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${APP}/login`);
  await page.waitForSelector('input[type=email]', { timeout: 30000 });
  await page.fill('input[type=email]', email);
  await page.fill('input[type=password]', password);
  await page.getByText('Entrar', { exact: true }).click();
  await page.waitForTimeout(6000);
  // modal de boas-vindas antigo: o tour guiado espera ele fechar
  for (let i = 0; i < 6; i += 1) {
    const legacy = page.getByText(/Cadastre seus Alunos|Prescreva Treinos e|Acompanhe e Personalize|Seu Treino na Palma|Registre suas Cargas|Feedbacks e Comunica/).locator('visible=true');
    if ((await legacy.count()) && !(await page.locator('[data-testid="tour-card"]').count())) {
      await page.getByText('Pular', { exact: true }).locator('visible=true').first().click().catch(() => undefined);
      await page.waitForTimeout(800);
    } else break;
  }
  await page.waitForTimeout(1200);
  return { ctx, page, errors };
}

/**
 * Mede a troca de passo: tempo até o novo título aparecer e tempo total em que
 * NÃO havia balão na tela (amostras a cada ~16 ms).
 */
async function measureTransition(page, cardSel, titleSel, press) {
  const before = await page.locator(titleSel).first().textContent().catch(() => null);
  await page.evaluate(([c, t, b]) => {
    window.__tr = { start: performance.now(), gone: 0, last: performance.now(), newAt: null };
    const tick = () => {
      const now = performance.now();
      const card = document.querySelector(c);
      const visible = card && card.getBoundingClientRect().width > 0 && getComputedStyle(card).opacity !== '0';
      if (!visible) window.__tr.gone += now - window.__tr.last;
      const title = document.querySelector(t)?.textContent;
      if (title && title !== b && window.__tr.newAt === null) window.__tr.newAt = now - window.__tr.start;
      window.__tr.last = now;
      if (now - window.__tr.start < 2000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [cardSel, titleSel, before]);
  await press();
  await page.waitForTimeout(2100);
  return page.evaluate(() => ({ newTitleMs: Math.round(window.__tr.newAt ?? -1), hiddenMs: Math.round(window.__tr.gone) }));
}

module.exports = { chromium, OUT, WEB, APP, SIZES, TRAINER, results, check, geometry, judge, portalContext, appLogin, measureTransition };
