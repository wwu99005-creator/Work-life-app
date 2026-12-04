const L = require('./lib.js');
(async () => {
  const { ctx, page, errors } = await L.newCtx('/tmp/verify-v4-prof-A', { width: 1280, height: 800 });
  await L.goto(page);
  await L.navTo(page, 'settings');
  await L.clickAction(page, 'clear');
  await page.waitForTimeout(400);
  await page.click('#mok'); // 第一次确认“继续”
  await page.waitForTimeout(400);
  const modal2 = await page.evaluate(() => document.getElementById('modalBox').innerText.slice(0, 120));
  console.log('SECOND-MODAL:', modal2.replace(/\n/g, '｜'));
  await page.click('#mok'); // 第二次确认“确认清空全部”
  await page.waitForTimeout(600);
  await L.navTo(page, 'home');
  const homeText = await page.evaluate(() => document.getElementById('content').innerText);
  const empty = !homeText.includes('上午复习高数') && !homeText.includes('验证备忘') && !homeText.includes('食堂二楼牛肉面') && !homeText.includes('验证游戏A');
  L.check('PRD9-clear2', '两次确认后清空，首页个人数据变空', empty, '残留: 待办=' + homeText.includes('上午复习高数') + ' 备忘=' + homeText.includes('验证备忘') + ' 游戏=' + homeText.includes('验证游戏A'));
  const db = await page.evaluate(() => { const k = Object.keys(localStorage).find(x => /worklife\.app\.v1/.test(x)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
  console.log('DB-AFTER-CLEAR2 todos:', (db.todos || []).length, 'memos:', (db.memos || []).length, 'workouts:', (db.workouts || []).length, 'meals:', (db.meals || []).length, 'games:', (db.games || []).length, 'notes:', (db.notes || []).length, 'infos:', (db.infos || []).length, 'resources:', (db.resources || []).length);
  const seedsOk = (db.infos || []).length === 181 && (db.resources || []).length === 52;
  L.check('E33-seeds', '清空后种子仍在（信息181=30文字+151视频，资料52）', seedsOk, 'infos=' + (db.infos || []).length + ' resources=' + (db.resources || []).length);
  // 导入恢复（真正的 round-trip）
  await L.navTo(page, 'settings');
  await page.setInputFiles('#importFile', '/tmp/verify-v4-prof-A/backup.json');
  await page.waitForTimeout(900);
  await L.navTo(page, 'home');
  const homeText2 = await page.evaluate(() => document.getElementById('content').innerText);
  L.check('PRD9-import2', '导入备份后数据全部回来（真清空后）', homeText2.includes('上午复习高数') && homeText2.includes('验证备忘') && homeText2.includes('食堂二楼牛肉面'), '待办=' + homeText2.includes('上午复习高数') + ' 备忘=' + homeText2.includes('验证备忘') + ' 午餐=' + homeText2.includes('食堂二楼牛肉面'));
  console.log('ERRORS:', errors.join(' | ') || 'none');
  await ctx.close();
  console.log('PROBE2 DONE');
})();
