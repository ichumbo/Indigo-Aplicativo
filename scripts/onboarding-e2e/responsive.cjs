/* Responsivo do tutorial (portal + app web): 5 tamanhos, tour aberto e resize.
 * ONLY=web|app limita a uma plataforma. */
const { chromium, OUT, WEB, SIZES, results, check, geometry, judge, portalContext, appLogin } = require('./lib.cjs');

async function portal(browser, w, h) {
  const { ctx, page, errors } = await portalContext(browser, { width: w, height: h });
  await page.goto(`${WEB}/dashboard`);
  await page.waitForSelector('.dc-tour__card');
  for (let i = 0; i < 7; i += 1) {
    await page.waitForTimeout(450);
    const title = await page.locator('.dc-tour__title').textContent();
    judge(`portal ${w}x${h} intro passo ${i + 1} (${title})`, await geometry(page, '.dc-tour__card', '.dc-tour__ring'));
    if (i === 1 || i === 6) await page.screenshot({ path: `${OUT}/portal-${w}x${h}-intro-${i + 1}.png` });
    await page.keyboard.press('ArrowRight');
  }
  for (const path of ['/avaliacoes', '/protocolos', '/alunos']) {
    await page.goto(`${WEB}${path}`);
    await page.waitForTimeout(1600);
    if (await page.locator('.dc-tour__card').count()) {
      judge(`portal ${w}x${h} ${path}`, await geometry(page, '.dc-tour__card', '.dc-tour__ring'));
      await page.screenshot({ path: `${OUT}/portal-${w}x${h}${path.replace('/', '-')}.png` });
    } else check(`portal ${w}x${h} ${path} abre tour`, false);
  }
  check(`portal ${w}x${h} sem erros JS`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

async function app(browser, w, h) {
  const { ctx, page, errors } = await appLogin(browser, { width: w, height: h }, 'treinador@dragoncorp.app');
  const next = () =>
    page
      .locator('[data-testid="tour-card"] [aria-label="Próximo passo"], [data-testid="tour-card"] [aria-label="Avançar sem fazer a ação"], [data-testid="tour-card"] [aria-label="Concluir tutorial"]')
      .first()
      .click();
  for (let i = 0; i < 6; i += 1) {
    if (!(await page.locator('[data-testid="tour-card"]').count())) {
      check(`app ${w}x${h} intro passo ${i + 1}`, false, 'sem balão');
      break;
    }
    judge(`app ${w}x${h} intro passo ${i + 1}`, await geometry(page, '[data-testid="tour-card"]', '[data-testid="tour-ring"]'));
    if (i === 0 || i === 2) await page.screenshot({ path: `${OUT}/app-${w}x${h}-intro-${i + 1}.png` });
    await next();
    await page.waitForTimeout(800);
  }
  await page.locator('[data-testid="tour-tab.profile"]').click();
  await page.waitForTimeout(2500);
  for (let i = 0; i < 2; i += 1) {
    if (!(await page.locator('[data-testid="tour-card"]').count())) break;
    const g = await geometry(page, '[data-testid="tour-card"]', '[data-testid="tour-ring"]');
    judge(`app ${w}x${h} perfil passo ${i + 1}`, g);
    if (!g.ring) check(`app ${w}x${h} perfil passo ${i + 1} tem recorte`, false);
    await page.screenshot({ path: `${OUT}/app-${w}x${h}-perfil-${i + 1}.png` });
    await next();
    await page.waitForTimeout(1500);
  }
  check(`app ${w}x${h} sem erros JS`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  const only = process.env.ONLY;
  for (const [w, h] of SIZES) {
    if (only !== 'app') await portal(browser, w, h).catch((e) => check(`portal ${w}x${h}`, false, e.message.split('\n')[0]));
    if (only !== 'web') await app(browser, w, h).catch((e) => check(`app ${w}x${h}`, false, e.message.split('\n')[0]));
  }
  if (only !== 'app') {
    const { ctx, page } = await portalContext(browser, { width: 1440, height: 900 });
    await page.goto(`${WEB}/dashboard`);
    await page.waitForSelector('.dc-tour__card');
    await page.keyboard.press('ArrowRight');
    for (const [w, h] of [[320, 568], [768, 1024], [1024, 768], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(900);
      judge(`portal resize →${w}x${h}`, await geometry(page, '.dc-tour__card', '.dc-tour__ring'));
      await page.screenshot({ path: `${OUT}/portal-resize-${w}x${h}.png` });
    }
    await ctx.close();
  }
  if (only !== 'web') {
    const { ctx, page } = await appLogin(browser, { width: 1440, height: 900 }, 'treinador@dragoncorp.app');
    for (const [w, h] of [[320, 568], [768, 1024], [1024, 768], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(1200);
      judge(`app resize →${w}x${h}`, await geometry(page, '[data-testid="tour-card"]', '[data-testid="tour-ring"]'));
      await page.screenshot({ path: `${OUT}/app-resize-${w}x${h}.png` });
    }
    await ctx.close();
  }
  await browser.close();
  console.log(results.join('\n'));
  console.log(`TOTAL ${results.filter((r) => r.startsWith('PASS')).length}/${results.length}`);
})();
