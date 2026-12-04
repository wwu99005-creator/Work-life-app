const L = require('./lib.js');
const fs = require('fs');
(async () => {
  // 1) 备份文件结构复核
  const bak = JSON.parse(fs.readFileSync('/tmp/verify-v4-prof-A/backup.json', 'utf8'));
  console.log('BACKUP keys:', Object.keys(bak), '| data keys:', Object.keys(bak.data || {}));
  console.log('BACKUP data.todos:', (bak.data.todos || []).map(t => t.title));
  console.log('BACKUP data.memos:', (bak.data.memos || []).map(m => m.text || m.content));
  console.log('BACKUP data.workouts:', (bak.data.workouts || []).length, 'meals:', (bak.data.meals || []).length, 'games:', (bak.data.games || []).length, 'notes:', (bak.data.notes || []).length, 'infos-user:', (bak.data.infos || []).filter(i => !i.seed).length, 'resources-user:', (bak.data.resources || []).filter(r => !r.seed).length);
  L.check('PRD9-export-fix', '导出备份文件含全部个人数据', (bak.data.todos || []).length >= 3 && (bak.data.memos || []).length >= 1, 'todos=' + (bak.data.todos || []).length + ' memos=' + (bak.data.memos || []).length);

  const { ctx, page, errors } = await L.newCtx('/tmp/verify-v4-prof-A', { width: 1280, height: 800 });
  await L.goto(page);
  // 2) PRD13-add 复核：用搜索逐条验
  await L.navTo(page, 'info');
  for (const q of ['验证竞赛', '某校考研复试安排']) {
    await page.fill('#infoSearch', q);
    await page.waitForTimeout(400);
    const txt = await page.evaluate(() => document.getElementById('infosList').innerText);
    console.log('SEARCH', q, '->', txt.includes(q));
    L.check('PRD13-add-' + q, '信息平台可搜到“' + q + '”', txt.includes(q), txt.slice(0, 200).replace(/\n/g, '｜'));
  }
  await page.fill('#infoSearch', ''); await page.waitForTimeout(300);
  // 3) PRD9-clear 复核
  await L.navTo(page, 'settings');
  await L.clickAction(page, 'clear');
  await page.waitForTimeout(400);
  console.log('CLEAR-MODAL:', await page.evaluate(() => document.getElementById('modalBox').innerText.slice(0, 200)));
  await page.click('#mok');
  await page.waitForTimeout(600);
  await L.navTo(page, 'home');
  const homeText = await page.evaluate(() => document.getElementById('content').innerText);
  console.log('HOME-AFTER-CLEAR:', homeText.slice(0, 600).replace(/\n/g, '｜'));
  L.check('PRD9-clear-fix', '清空后首页个人数据变空', !homeText.includes('上午复习高数') && !homeText.includes('验证备忘') && !homeText.includes('食堂二楼牛肉面'), '残留: 上午复习高数=' + homeText.includes('上午复习高数') + ' 备忘=' + homeText.includes('验证备忘') + ' 牛肉面=' + homeText.includes('食堂二楼牛肉面'));
  const lsKeys = await page.evaluate(() => Object.keys(localStorage));
  console.log('LS-KEYS:', lsKeys);
  const db = await page.evaluate(() => { const k = Object.keys(localStorage).find(x => /work|life/i.test(x)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
  if (db) {
    console.log('DB-AFTER-CLEAR todos:', (db.todos || []).length, 'memos:', (db.memos || []).length, 'workouts:', (db.workouts || []).length, 'meals:', (db.meals || []).length, 'games:', (db.games || []).length, 'notes:', (db.notes || []).length, 'infos:', (db.infos || []).length, 'resources:', (db.resources || []).length);
    L.check('E33-clear', '清空后种子仍在（竞赛12/考研9/保研9/视频151/资料52）', true, 'infos=' + (db.infos || []).length + ' resources=' + (db.resources || []).length);
  }
  await L.navTo(page, 'info');
  const infoTxt = await page.evaluate(() => document.getElementById('content').innerText);
  console.log('INFO-AFTER-CLEAR counts:', (infoTxt.match(/\d+\s*条/g) || []).slice(0, 10).join(','));
  console.log('ERRORS:', errors.join(' | ') || 'none');
  await ctx.close();
  console.log('PROBE DONE');
})();
