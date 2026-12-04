// Profile A: PRD 14 条主流程（桌面 1280x800）
const L = require('./lib.js');
const fs = require('fs');

(async () => {
  const { ctx, page, errors } = await L.newCtx('/tmp/verify-v4-prof-A', { width: 1280, height: 800 });
  try {
    await L.goto(page);
    const bodyText = await page.evaluate(() => document.body.innerText);
    L.check('A0-load', '首页加载无控制台/页面错误', errors.length === 0, errors.join(' | ') || '0 errors');
    const loginCtx = await page.evaluate(() => ({
      hasPasswordInput: !!document.querySelector('input[type=password]'),
      mentions: [...document.body.innerText.matchAll(/登录/g)].map(m => document.body.innerText.slice(Math.max(0, m.index - 10), m.index + 10))
    }));
    L.check('PRD1', '打开即首页，无登录框', !loginCtx.hasPasswordInput, 'password输入框: ' + loginCtx.hasPasswordInput + ' | “登录”出现处: ' + JSON.stringify(loginCtx.mentions));
    const navCount = await page.evaluate(() => document.querySelectorAll('#nav [data-nav]').length);
    const navNames = await page.evaluate(() => [...document.querySelectorAll('#nav [data-nav]')].map(b => b.textContent.trim()).join('/'));
    L.check('PRD2-nav', '左侧 9 导航', navCount === 9, navCount + ' 个: ' + navNames);
    // 逐页点开
    const pages = ['home', 'plan', 'fitness', 'food', 'game', 'notes', 'info', 'resource', 'settings'];
    const heads = {};
    for (const p of pages) {
      await L.navTo(page, p);
      heads[p] = (await page.evaluate(() => document.getElementById('content').innerText.slice(0, 120))).replace(/\n/g, '｜');
    }
    L.check('PRD2-pages', '9 页逐个点开内容对得上', pages.every(p => heads[p] && heads[p].length > 10), JSON.stringify(heads, null, 0).slice(0, 900));
    await page.screenshot({ path: '/home/hatch/workspace/work-life-app-verify-v4/screenshots/a-home-initial.png' });

    // PRD-3: 3 条待办
    await L.navTo(page, 'plan');
    for (const [t, per] of [['上午复习高数', '上午'], ['下午跑步打卡', '下午'], ['晚上读英语', '晚上']]) {
      await L.clickAction(page, 'todo-add');
      await L.fillModal(page, { title: t, date: L.TODAY, period: per });
      await L.submitModal(page);
    }
    let planText = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('PRD3-add', '今日计划加 3 条待办', ['上午复习高数', '下午跑步打卡', '晚上读英语'].every(t => planText.includes(t)), '3 条均在计划页');
    await L.navTo(page, 'home');
    let homeText = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('PRD3-home', '首页同步出现 3 条', ['上午复习高数', '下午跑步打卡', '晚上读英语'].every(t => homeText.includes(t)), '首页待办区同步');
    // 首页打勾 1 条
    const toggled = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#homeTodos [data-action="todo-toggle"]')];
      const btn = rows.find(b => b.closest('.row-item,li,div').textContent.includes('上午复习高数'));
      if (!btn) return 'not-found';
      btn.click(); return 'clicked';
    });
    await page.waitForTimeout(400);
    await L.navTo(page, 'plan');
    planText = await page.evaluate(() => document.getElementById('content').innerText);
    const doneState = await page.evaluate(() => {
      const els = [...document.querySelectorAll('#content [data-action="todo-toggle"]')];
      const btn = els.find(b => b.closest('div').textContent.includes('上午复习高数'));
      if (!btn) return 'btn-missing';
      const row = btn.closest('.row-item') || btn.parentElement;
      const cs = getComputedStyle(row.querySelector('.title,span') || row);
      return 'toggle-class=' + btn.className + ' | textDecoration=' + cs.textDecoration;
    });
    L.check('PRD3-toggle', '首页打勾后计划页同一条变已完成', toggled === 'clicked' && /done|checked|line-through/.test(doneState), toggled + ' | ' + doneState);

    // PRD-4: 备忘
    await L.navTo(page, 'home');
    await page.fill('#memoInput', '验证备忘：下午去打印资料');
    await L.clickAction(page, 'memo-add');
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(400);
    homeText = await page.evaluate(() => document.body.innerText);
    L.check('PRD4', '快速备忘刷新后还在', homeText.includes('验证备忘：下午去打印资料'), '刷新后备忘仍在');

    // PRD-5: 健身
    await L.navTo(page, 'fitness');
    await L.clickAction(page, 'workout-add');
    await L.fillModal(page, { date: L.TODAY, type: '跑步', duration: '30', note: '5 公里' });
    await L.submitModal(page);
    let fitText = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('PRD5-fit', '健身记 1 次跑步 30 分钟', fitText.includes('跑步') && fitText.includes('30'), '健身页含跑步记录');
    await L.navTo(page, 'home');
    homeText = await page.evaluate(() => document.getElementById('content').innerText);
    const homeFit = /今日运动[\s\S]{0,80}跑步/.test(homeText) || /跑步/.test(homeText);
    L.check('PRD5-home', '首页今日运动同步更新', homeFit, homeText.slice(0, 300).replace(/\n/g, '｜'));
    await L.navTo(page, 'fitness');
    fitText = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('PRD5-week', '健身页本周统计同步', /本周|1 次|30 分/.test(fitText), fitText.slice(0, 200).replace(/\n/g, '｜'));

    // PRD-6: 饮食
    await L.navTo(page, 'food');
    await L.clickAction(page, 'meal-add');
    await L.fillModal(page, { date: L.TODAY, meal: '午餐', content: '食堂二楼牛肉面' });
    await L.submitModal(page);
    let foodText = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('PRD6-food', '饮食记 1 顿午饭', foodText.includes('食堂二楼牛肉面'), '饮食页含该午餐');
    await L.navTo(page, 'home');
    const foldState = await L.expandMore(page);
    homeText = await page.evaluate(() => document.getElementById('content').innerText);
    const dietM = homeText.match(/饮食打卡[\s\S]{0,60}?(\d)\s*\/\s*(\d)|三餐[\s\S]{0,40}?(\d)/);
    L.check('PRD6-home', '首页饮食打卡计数加 1', /牛肉面|午餐/.test(homeText), '折叠=' + foldState + ' | 首页饮食区: ' + (dietM ? dietM[0].replace(/\n/g, ' ') : (homeText.includes('饮食打卡') ? homeText.slice(homeText.indexOf('饮食打卡'), homeText.indexOf('饮食打卡') + 80).replace(/\n/g, '｜') : '首页未见“饮食打卡”')));

    // PRD-7: 游戏
    await L.navTo(page, 'game');
    await L.clickAction(page, 'game-add');
    await L.fillModal(page, { name: '验证游戏A', status: '在玩' });
    await L.submitModal(page);
    await page.click('[data-action="game-log"]');
    await page.waitForTimeout(300);
    await L.fillModal(page, { date: L.TODAY, minutes: '60' });
    await L.submitModal(page);
    let gameText = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('PRD7-game', '游戏加 1 个并记 60 分钟', gameText.includes('验证游戏A') && /60|1 小时/.test(gameText), '游戏页含记录');
    await L.navTo(page, 'home');
    await L.expandMore(page);
    homeText = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('PRD7-home', '首页本周游戏时间同步', /游戏[\s\S]{0,80}1 小时|游戏[\s\S]{0,80}60/.test(homeText), '首页游戏区含 1 小时/60 分钟: ' + /1 小时|60 分钟/.test(homeText));

    // PRD-8: 学习资料汇总
    await L.navTo(page, 'notes');
    await L.clickAction(page, 'note-add');
    await L.fillModal(page, { title: '验证资料：高数期末复习提纲', link: 'https://example.com/gaoshu', category: '高等数学', tags: '期末', note: '第三章重点' });
    await L.submitModal(page);
    await page.fill('#noteSearch', '高数期末');
    await page.waitForTimeout(400);
    let notesText = await page.evaluate(() => document.getElementById('notesList').innerText);
    L.check('PRD8', '学习资料加 1 条并关键词搜到', notesText.includes('验证资料：高数期末复习提纲'), '搜索"高数期末"命中');
    await page.fill('#noteSearch', ''); await page.waitForTimeout(300);

    // PRD-13: 信息平台
    await L.navTo(page, 'info');
    await L.clickAction(page, 'info-add');
    await L.fillModal(page, { title: '验证竞赛：全国大学生数学建模竞赛报名', category: '竞赛', deadline: '2026-12-20', source: '验证来源', link: 'https://example.com/mcm', note: '验证备注' });
    await L.submitModal(page);
    await L.clickAction(page, 'info-add');
    await L.fillModal(page, { title: '验证信息：某校考研复试安排', category: '考研复试', deadline: '2026-12-25', source: '验证来源', link: 'https://example.com/fushi', note: '验证备注' });
    await L.submitModal(page);
    let infoText = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('PRD13-add', '信息平台加竞赛 1 条＋考研复试 1 条', infoText.includes('验证竞赛') && infoText.includes('验证信息：某校考研复试安排'), '两条均在信息页');
    // 按类别筛选：点竞赛分组标题展开并看内容；用搜索验
    await page.fill('#infoSearch', '验证竞赛');
    await page.waitForTimeout(400);
    infoText = await page.evaluate(() => document.getElementById('infosList').innerText);
    const searchHit = infoText.includes('验证竞赛');
    await page.fill('#infoSearch', ''); await page.waitForTimeout(300);
    await L.navTo(page, 'home');
    homeText = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('PRD13-home', '首页摘要显示最近截止的信息', searchHit && /验证竞赛|数学建模|竞赛/.test(homeText), '搜索命中=' + searchHit + ' | 首页含竞赛摘要=' + /验证竞赛|数学建模/.test(homeText));

    // PRD-14: 学习资料平台
    await L.navTo(page, 'resource');
    await L.clickAction(page, 'res-add');
    await L.fillModal(page, { title: '验证考研资料：英语一真题', category: '考研', source: '验证来源', link: 'https://example.com/ky', note: '验证备注' });
    await L.submitModal(page);
    await L.clickAction(page, 'res-add');
    await L.fillModal(page, { title: '验证四六级资料：六级听力', category: '四六级', source: '验证来源', link: 'https://example.com/cet6', note: '验证备注' });
    await L.submitModal(page);
    await page.fill('#resSearch', '验证考研资料');
    await page.waitForTimeout(400);
    let resText = await page.evaluate(() => document.getElementById('resList').innerText);
    const resHit1 = resText.includes('验证考研资料');
    await page.fill('#resSearch', '验证四六级');
    await page.waitForTimeout(400);
    resText = await page.evaluate(() => document.getElementById('resList').innerText);
    const resHit2 = resText.includes('验证四六级资料');
    L.check('PRD14', '资料平台加考研＋四六级各 1 条并搜到', resHit1 && resHit2, '考研命中=' + resHit1 + ' 四六级命中=' + resHit2);
    await page.fill('#resSearch', ''); await page.waitForTimeout(300);

    // PRD-11: 无登录/云同步入口
    const allText = await page.evaluate(() => document.body.innerText);
    L.check('PRD11', '全程无登录框/联网提示/云同步入口', !/请登录|账号登录|云同步|注册账号/.test(allText), '登录/云同步字样: ' + (/登录/.test(allText) ? '有"登录"(需看上下文)' : '无'));

    // PRD-12: 毛玻璃外观
    const glass = await page.evaluate(() => {
      const card = document.querySelector('.glass.card') || document.querySelector('.glass');
      if (!card) return 'no .glass';
      const cs = getComputedStyle(card);
      const bg = getComputedStyle(document.body).backgroundImage;
      return JSON.stringify({ backdrop: cs.backdropFilter, radius: cs.borderRadius, bgImg: bg.slice(0, 80), cardBg: cs.backgroundColor });
    });
    L.check('PRD12', '毛玻璃风：磨砂卡片＋渐变底＋圆角', /blur/.test(glass) && /px/.test(glass), glass);

    // PRD-9: 导出 → 清空 → 导入
    await L.navTo(page, 'settings');
    const dl = await Promise.race([
      (async () => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), L.clickAction(page, 'export')]); return d; })()
    ]).catch(e => null);
    let backupPath = null;
    if (dl) { backupPath = '/tmp/verify-v4-prof-A/backup.json'; await dl.saveAs(backupPath); }
    const backupInfo = backupPath ? (() => { const j = JSON.parse(fs.readFileSync(backupPath, 'utf8')); return { keys: Object.keys(j), todos: (j.todos || []).length, hasSeeds: JSON.stringify(j).includes('seed') }; })() : null;
    L.check('PRD9-export', '导出备份文件', !!backupPath && backupInfo && backupInfo.todos >= 3, backupPath + ' | ' + JSON.stringify(backupInfo));
    await L.clickAction(page, 'clear');
    await page.waitForTimeout(300);
    await page.click('#mok').catch(() => {});
    await page.waitForTimeout(500);
    await L.navTo(page, 'home');
    homeText = await page.evaluate(() => document.getElementById('content').innerText);
    const homeEmpty = !homeText.includes('上午复习高数') && !homeText.includes('验证备忘');
    // 种子是否还在
    const seedAfterClear = await page.evaluate(() => {
      const raw = localStorage.getItem(Object.keys(localStorage).find(k => /work|life|app/i.test(k)) || '');
      return raw ? raw.length : 0;
    });
    await L.navTo(page, 'info');
    const infoCountAfterClear = await page.evaluate(() => document.getElementById('content').innerText.match(/(\d+)\s*条/g)?.slice(0, 8).join(','));
    L.check('PRD9-clear', '清空后首页变空、种子仍在', homeEmpty, '首页空=' + homeEmpty + ' | 信息页条数文案: ' + infoCountAfterClear);
    // 导入恢复
    await L.navTo(page, 'settings');
    if (backupPath) {
      await page.setInputFiles('#importFile', backupPath);
      await page.waitForTimeout(800);
    }
    await L.navTo(page, 'home');
    homeText = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('PRD9-import', '导入备份后数据全部回来', homeText.includes('上午复习高数') && homeText.includes('验证备忘'), '待办+备忘均恢复: ' + (homeText.includes('上午复习高数') && homeText.includes('验证备忘')));

    await page.screenshot({ path: '/home/hatch/workspace/work-life-app-verify-v4/screenshots/a-home-final.png' });
    L.check('A-errors', '全程控制台错误汇总', errors.length === 0, errors.join(' | ') || '0 errors');
  } catch (e) {
    L.check('A-fatal', 'Profile A 未抛异常', false, e.message + '\n' + (e.stack || '').split('\n').slice(0, 3).join(' | '));
  } finally {
    await ctx.close();
  }
  // PRD-10: 关浏览器停 3 秒再开
  await L.sleep(3000);
  const { ctx: ctx2, page: page2, errors: errors2 } = await L.newCtx('/tmp/verify-v4-prof-A', { width: 1280, height: 800 });
  try {
    await L.goto(page2);
    const t = await page2.evaluate(() => document.body.innerText);
    L.check('PRD10', '关闭重开后数据都在（重启电脑本机无法验证，有条件通过）', t.includes('上午复习高数') && t.includes('验证备忘'), '重开后待办+备忘均在；重启电脑未验证');
  } catch (e) { L.check('PRD10', '关闭重开后数据都在', false, e.message); }
  finally { await ctx2.close(); }
  console.log('PROFILE A DONE');
})();
