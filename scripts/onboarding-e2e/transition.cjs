/* Troca de passo: quanto tempo o balão fica fora da tela e quando o novo título aparece. */
const { chromium, WEB, results, check, portalContext, appLogin, measureTransition } = require('./lib.cjs');

const LIMIT_HIDDEN_MS = Number(process.env.LIMIT_HIDDEN_MS ?? 50);

(async () => {
  const browser = await chromium.launch();
  const only = process.env.ONLY;
  const rows = [];
  for (const motion of ['no-preference', 'reduce']) {
    for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      if (only !== 'app') {
        const { ctx, page } = await portalContext(browser, vp, { reducedMotion: motion });
        await page.goto(`${WEB}/dashboard`);
        await page.waitForSelector('.dc-tour__card');
        for (let i = 0; i < 4; i += 1) {
          const m = await measureTransition(page, '.dc-tour__card', '.dc-tour__title', () => page.keyboard.press('ArrowRight'));
          rows.push({ plat: 'portal', motion, vp: vp.width, step: i + 1, ...m });
        }
        await ctx.close();
        // admin: alvos na sidebar/gaveta (passos que esperam o alvo)
        const adm = await portalContext(browser, vp, {
          reducedMotion: motion,
          admin: true,
          user: { id: 'adm-super', name: 'Admin', email: 'a@example.com', role: 'SUPER_ADMIN', status: 'ACTIVE', permissions: ['*'] },
        });
        await adm.page.goto(`${WEB}/admin`);
        await adm.page.waitForSelector('.dc-tour__card');
        for (let i = 0; i < 4; i += 1) {
          const m = await measureTransition(adm.page, '.dc-tour__card', '.dc-tour__title', () => adm.page.keyboard.press('ArrowRight'));
          rows.push({ plat: 'portal', motion, vp: vp.width, step: `admin ${i + 1}`, ...m });
        }
        await adm.ctx.close();
      }
      if (only !== 'web') {
        const { ctx, page } = await appLogin(browser, vp, 'treinador@dragoncorp.app', '123456', { reducedMotion: motion });
        for (let i = 0; i < 4; i += 1) {
          const btn = page
            .locator('[data-testid="tour-card"] [aria-label="Próximo passo"], [data-testid="tour-card"] [aria-label="Avançar sem fazer a ação"]')
            .first();
          if (!(await btn.count())) break;
          const m = await measureTransition(page, '[data-testid="tour-card"]', '[data-testid="tour-card"] [role="heading"]', () => btn.click());
          rows.push({ plat: 'app', motion, vp: vp.width, step: i + 1, ...m });
        }
        // perfil: segundo passo exige rolar até o alvo
        const skip = page.locator('[data-testid="tour-card"] [aria-label="Pular tutorial"]');
        if (await skip.count()) await skip.click();
        await page.locator('[data-testid="tour-tab.profile"]').click();
        await page.waitForTimeout(2500);
        const nb = page.locator('[data-testid="tour-card"] [aria-label="Próximo passo"]').first();
        if (await nb.count()) {
          const m = await measureTransition(page, '[data-testid="tour-card"]', '[data-testid="tour-card"] [role="heading"]', () => nb.click());
          rows.push({ plat: 'app', motion, vp: vp.width, step: 'perfil 1', ...m });
        } else check(`app ${vp.width} ${motion} tour do perfil abriu`, false);
        await ctx.close();
      }
    }
  }
  await browser.close();
  for (const r of rows) {
    check(
      `${r.plat} ${r.vp} ${r.motion} passo ${r.step} → seguinte: balão fora ${r.hiddenMs} ms, novo título em ${r.newTitleMs} ms`,
      r.hiddenMs <= LIMIT_HIDDEN_MS && r.newTitleMs >= 0
    );
  }
  const max = (k, p) => Math.max(...rows.filter((r) => r.plat === p).map((r) => r[k]));
  console.log(results.join('\n'));
  for (const p of ['portal', 'app']) if (rows.some((r) => r.plat === p)) console.log(`MAX ${p}: balão fora ${max('hiddenMs', p)} ms; novo título ${max('newTitleMs', p)} ms`);
})();
