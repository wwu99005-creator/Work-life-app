const L = require('./lib.js');
(async () => {
  const { ctx, page, errors } = await L.newCtx('/tmp/verify-v4-prof-B', { width: 1280, height: 800 });
  await L.goto(page);
  // E23-nav 重测：每次重新查询胶囊再点
  const navs = [];
  for (let i = 0; i < 4; i++) {
    await L.navTo(page, 'home');
    await page.evaluate(idx => { document.querySelectorAll('.cap')[idx].click(); }, i);
    await page.waitForTimeout(350);
    navs.push(await page.evaluate(() => document.querySelector('#nav .active')?.getAttribute('data-nav')));
  }
  L.check('E23-nav2', '点 4 张胶囊分别跳转到对应模块', JSON.stringify(navs) === JSON.stringify(['plan', 'plan', 'fitness', 'fitness']), '跳转: ' + navs.join(','));
  // E13 堆叠条真实 DOM
  await L.navTo(page, 'fitness');
  const stack = await page.evaluate(() => {
    const html = document.getElementById('content').innerHTML;
    const i = html.indexOf('本周运动分析');
    return html.slice(i, i + 2500);
  });
  console.log('STACK-HTML:', stack.replace(/</g, '\n<').slice(0, 2200));
  // E11 行高与过期红字
  await L.navTo(page, 'plan');
  const rows = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('#content .todo, #content .row-item, #content [class*="todo"]').forEach(r => {
      const rect = r.getBoundingClientRect();
      if (rect.height > 0) out.push({ h: Math.round(rect.height), cls: r.className, txt: r.textContent.slice(0, 30) });
    });
    return out.slice(0, 8);
  });
  console.log('ROWS:', JSON.stringify(rows));
  const overdue = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#content *')].filter(e => e.textContent === '过期待办-昨天' || (e.children.length === 0 && e.textContent.includes('过期待办')));
    const row = document.querySelector('.todo.overdue');
    if (!row) return 'no .todo.overdue';
    const reds = [];
    row.querySelectorAll('*').forEach(el => {
      const c = getComputedStyle(el).color;
      if (/rgb\(2\d\d,/.test(c) && !/29, 29, 31/.test(c)) reds.push(el.tagName + '.' + el.className + '=' + c + ' "' + el.textContent.slice(0, 20) + '"');
    });
    return JSON.stringify({ rowColor: getComputedStyle(row).color, reds });
  });
  console.log('OVERDUE:', overdue);
  // E29 原生校验探查
  await L.clickAction(page, 'todo-add');
  const v = await page.evaluate(() => {
    const el = document.getElementById('mf-title');
    return JSON.stringify({ valid: el.validity.valid, valueMissing: el.validity.valueMissing, msg: el.validationMessage, formNoValidate: document.getElementById('mform').noValidate });
  });
  console.log('VALIDITY:', v);
  await page.click('#mform button[type="submit"]');
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => JSON.stringify({
    invalidField: !!document.querySelector('.field.invalid'),
    toast: document.getElementById('toast').textContent,
    overlayOpen: document.getElementById('overlay').classList.contains('open'),
    activeIsTitle: document.activeElement && document.activeElement.id === 'mf-title'
  }));
  console.log('AFTER-EMPTY-SUBMIT:', after);
  L.check('E29-validation2', '空标题提交：浏览器原生校验拦截，App 三处变红是否发生', false, 'validity=' + v + ' | after=' + after + '（若 invalidField=false 且 toast 为空，则 E29 三处变红未实现）');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // E28：删光今日计划看空状态
  const delCount = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('[data-action="todo-del"]')];
    return btns.length;
  });
  console.log('TODO-DEL-BTNS:', delCount);
  // 逐个删（每次重查，避免 stale）
  for (let i = 0; i < 10; i++) {
    const n = await page.evaluate(() => document.querySelectorAll('[data-action="todo-del"]').length);
    if (!n) break;
    await page.evaluate(() => document.querySelector('[data-action="todo-del"]').click());
    await page.waitForTimeout(300);
    // 软删除可能弹确认/直接进回收站
    const mokVisible = await page.evaluate(() => { const m = document.getElementById('mok'); return m && document.getElementById('overlay').classList.contains('open') ? true : false; });
    if (mokVisible) { await page.click('#mok'); await page.waitForTimeout(300); }
  }
  await page.waitForTimeout(400);
  const emptyText = await page.evaluate(() => document.getElementById('content').innerText);
  console.log('EMPTY-PLAN:', emptyText.slice(0, 500).replace(/\n/g, '｜'));
  L.check('E28-empty', '清空今日计划后出现空状态三件套', /还没有安排|先记一件/.test(emptyText), emptyText.slice(0, 300).replace(/\n/g, '｜'));
  // E28 七格打卡行（心情卡星期行）
  await L.navTo(page, 'home');
  const weekRow = await page.evaluate(() => {
    const moods = [...document.querySelectorAll('.mood-week span, .week-dots span, [class*="week"] span')].map(s => s.textContent.trim());
    return JSON.stringify(moods);
  });
  console.log('WEEK-ROW:', weekRow);
  await ctx.close();
  console.log('PROBE-B2 DONE');
})();
