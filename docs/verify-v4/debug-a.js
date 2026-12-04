const L = require('./lib.js');
(async () => {
  const { ctx, page, errors } = await L.newCtx('/tmp/verify-v4-prof-A', { width: 1280, height: 800 });
  await L.goto(page);
  console.log('LOGIN-CTX:', await page.evaluate(() => {
    const t = document.body.innerText;
    return { hasPasswordInput: !!document.querySelector('input[type=password]'), loginMentions: [...t.matchAll(/登录/g)].map(m => t.slice(Math.max(0, m.index - 12), m.index + 12)) };
  }));
  await L.navTo(page, 'game');
  console.log('GAME-PAGE:', (await page.evaluate(() => document.getElementById('content').innerText)).slice(0, 500).replace(/\n/g, '｜'));
  const r = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('[data-action="game-log"]')];
    return btns.map(b => ({ txt: b.textContent.trim(), row: b.closest('div').textContent.slice(0, 60) }));
  });
  console.log('GAME-LOG-BTNS:', JSON.stringify(r));
  if (r.length) {
    await page.evaluate(() => { document.querySelector('[data-action="game-log"]').click(); });
    await page.waitForTimeout(500);
    console.log('MODAL-HTML:', await page.evaluate(() => document.getElementById('modalBox').innerHTML.slice(0, 800)));
    console.log('OVERLAY-OPEN:', await page.evaluate(() => document.getElementById('overlay').className));
  }
  // home 更多折叠
  await L.navTo(page, 'home');
  const fold = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('[data-action="fold-toggle"]')].map(b => b.textContent.trim());
    return btns;
  });
  console.log('HOME-FOLD-BTNS:', JSON.stringify(fold));
  const before = await page.evaluate(() => document.getElementById('content').innerText);
  console.log('HOME-HAS-饮食打卡-before:', before.includes('饮食打卡'), '| HAS-游戏-before:', before.includes('游戏时间'));
  if (fold.length) {
    await page.evaluate(() => { document.querySelector('[data-action="fold-toggle"]').click(); });
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => document.getElementById('content').innerText);
    console.log('HOME-HAS-饮食打卡-after:', after.includes('饮食打卡'), '| HAS-游戏-after:', after.includes('游戏时间'));
    const di = after.indexOf('饮食打卡');
    console.log('DIET-CTX:', di >= 0 ? after.slice(di, di + 120).replace(/\n/g, '｜') : 'n/a');
    const gi = after.indexOf('游戏');
    console.log('GAME-CTX:', gi >= 0 ? after.slice(gi, gi + 120).replace(/\n/g, '｜') : 'n/a');
  }
  console.log('ERRORS:', errors.join(' | ') || 'none');
  await ctx.close();
})();
