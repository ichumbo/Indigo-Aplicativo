/* Tours do painel admin por permissão + métricas anônimas (portal e admin). */
const { chromium, OUT, WEB, results, check, geometry, judge, portalContext } = require('./lib.cjs');

const ADMINS = {
  super: { id: 'adm-super', name: 'Super', email: 's@example.com', role: 'SUPER_ADMIN', status: 'ACTIVE', permissions: ['*'] },
  support: {
    id: 'adm-support', name: 'Suporte', email: 'p@example.com', role: 'SUPPORT_ADMIN', status: 'ACTIVE',
    permissions: ['users:read', 'links:read', 'links:manage', 'notifications:read', 'notifications:broadcast', 'audit:read'],
  },
  readonly: {
    id: 'adm-ro', name: 'Leitura', email: 'r@example.com', role: 'READONLY_ADMIN', status: 'ACTIVE',
    permissions: ['users:read', 'links:read', 'subscriptions:read', 'audit:read', 'notifications:read'],
  },
};
const PAGES = ['/admin/links', '/admin/notifications', '/admin/security', '/admin/settings'];
// título do 1º passo esperado (null = tour não deve aparecer)
const EXPECT = {
  super: { '/admin/links': 'Vínculos', '/admin/notifications': 'Avisos operacionais', '/admin/security': 'Segurança', '/admin/settings': 'Configurações globais' },
  support: { '/admin/links': 'Vínculos', '/admin/notifications': 'Avisos operacionais', '/admin/security': null, '/admin/settings': null },
  readonly: { '/admin/links': 'Vínculos', '/admin/notifications': 'Histórico', '/admin/security': null, '/admin/settings': null },
};
const STEPS = {
  super: { '/admin/links': 3, '/admin/notifications': 2, '/admin/security': 2, '/admin/settings': 1 },
  support: { '/admin/links': 3, '/admin/notifications': 2 },
  readonly: { '/admin/links': 2, '/admin/notifications': 1 },
};

async function firstCard(page) {
  // pula o tour geral (intro) se ele abrir primeiro
  for (let i = 0; i < 3; i += 1) {
    await page.waitForTimeout(1300);
    if (!(await page.locator('.dc-tour__card').count())) return null;
    const progress = await page.locator('.dc-tour__card').getAttribute('aria-labelledby');
    if (progress && progress.includes('-overview')) {
      await page.locator('.dc-tour__skip').click();
      continue;
    }
    return page.locator('.dc-tour__title').textContent();
  }
  return null;
}

(async () => {
  const browser = await chromium.launch();
  for (const [kind, user] of Object.entries(ADMINS)) {
    for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const { ctx, page, errors, events } = await portalContext(browser, vp, { admin: true, user });
      // dispensa o tour geral do painel para isolar os tours de página
      await page.goto(`${WEB}/admin`);
      await page.waitForTimeout(1500);
      if (await page.locator('.dc-tour__card').count()) await page.locator('.dc-tour__skip').click();
      for (const path of PAGES) {
        await page.goto(`${WEB}${path}`);
        const title = await firstCard(page);
        const want = EXPECT[kind][path];
        check(`admin ${kind} ${vp.width} ${path} → ${want ?? 'sem tour'}`, want === null ? title === null : title === want, `visto=${title}`);
        if (title && want) {
          judge(`admin ${kind} ${vp.width} ${path} balão/recorte`, await geometry(page, '.dc-tour__card', '.dc-tour__ring'));
          const total = await page.locator('.dc-tour__progress > *').count().catch(() => 0);
          if (total) check(`admin ${kind} ${vp.width} ${path} passos por permissão = ${STEPS[kind][path]}`, total === STEPS[kind][path], `visto=${total}`);
          await page.screenshot({ path: `${OUT}/admin-${kind}-${vp.width}${path.replace(/\//g, '-')}.png` });
          for (let i = 0; i < 4 && (await page.locator('.dc-tour__card').count()); i += 1) {
            await page.keyboard.press('ArrowRight');
            await page.waitForTimeout(450);
          }
        }
      }
      await page.waitForTimeout(500);
      const bad = events.filter((e) => Object.keys(e).sort().join(',') !== 'event,module');
      check(`admin ${kind} ${vp.width} métricas só {event,module}`, events.length > 0 && bad.length === 0, JSON.stringify(events.slice(0, 6)));
      check(`admin ${kind} ${vp.width} sem erros JS`, errors.length === 0, errors.slice(0, 2).join(' | '));
      await ctx.close();
    }
  }

  // portal: pular e concluir mandam métrica com o módulo
  const { ctx, page, events } = await portalContext(browser, { width: 1440, height: 900 });
  await page.goto(`${WEB}/dashboard`);
  await page.waitForSelector('.dc-tour__card');
  await page.locator('.dc-tour__skip').click();
  await page.goto(`${WEB}/avaliacoes`);
  await page.waitForSelector('.dc-tour__card');
  for (let i = 0; i < 8 && (await page.locator('.dc-tour__card').count()); i += 1) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(500);
  check('portal métrica pular = tour_skipped/inicio', events.some((e) => e.event === 'tour_skipped' && e.module === 'inicio'), JSON.stringify(events));
  check('portal métrica concluir = tour_completed', events.some((e) => e.event === 'tour_completed'), JSON.stringify(events));
  check('portal métrica sem dado pessoal', events.every((e) => Object.keys(e).sort().join(',') === 'event,module'));
  await ctx.close();

  await browser.close();
  console.log(results.join('\n'));
  console.log(`TOTAL ${results.filter((r) => r.startsWith('PASS')).length}/${results.length}`);
})();
