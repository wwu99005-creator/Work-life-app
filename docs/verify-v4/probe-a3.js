const L = require('./lib.js');
(async () => {
  const { ctx, page, errors } = await L.newCtx('/tmp/verify-v4-prof-A', { width: 1280, height: 800 });
  await L.goto(page);
  await L.navTo(page, 'settings');
  await page.setInputFiles('#importFile', '/tmp/verify-v4-prof-A/backup.json');
  await page.waitForTimeout(800);
  const modal = await page.evaluate(() => document.getElementById('modalBox').innerText.slice(0, 150));
  console.log('IMPORT-MODAL:', modal.replace(/\n/g, '｜'));
  await page.click('#mok'); // 确认导入
  await page.waitForTimeout(800);
  const homeText = await page.evaluate(() => document.getElementById('content').innerText);
  L.check('PRD9-import3', '确认导入后数据全部回来（真清空后）', homeText.includes('上午复习高数') && homeText.includes('验证备忘') && homeText.includes('食堂二楼牛肉面') && homeText.includes('验证游戏A'), '待办=' + homeText.includes('上午复习高数') + ' 备忘=' + homeText.includes('验证备忘') + ' 午餐=' + homeText.includes('食堂二楼牛肉面') + ' 游戏=' + homeText.includes('验证游戏A'));
  const db = await page.evaluate(() => { const k = Object.keys(localStorage).find(x => /worklife\.app\.v1/.test(x)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
  console.log('DB-AFTER-IMPORT todos:', (db.todos || []).length, 'memos:', (db.memos || []).length, 'workouts:', (db.workouts || []).length, 'meals:', (db.meals || []).length, 'games:', (db.games || []).length, 'notes:', (db.notes || []).length, 'infos:', (db.infos || []).length, 'resources:', (db.resources || []).length);
  console.log('ERRORS:', errors.join(' | ') || 'none');
  await ctx.close();
  console.log('PROBE3 DONE');
})();
