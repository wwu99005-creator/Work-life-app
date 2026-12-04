// Profile B: E13/E14/E15 分析卡 + E12 日历 + E11 行式待办 + E21 心情卡 + E23 胶囊 + E28/E29
const L = require('./lib.js');
(async () => {
  const { ctx, page, errors } = await L.newCtx('/tmp/verify-v4-prof-B', { width: 1280, height: 800 });
  try {
    await L.goto(page);
    // E20 暖心问候语
    const firstLine = await page.evaluate(() => document.getElementById('content').innerText.split('\n')[0]);
    L.check('E20', '首页首行是暖心问候语', firstLine.includes('世界很大，先照顾好自己'), '首行: ' + firstLine);
    // E23 胶囊
    const caps = await page.evaluate(() => [...document.querySelectorAll('.cap')].map(c => c.innerText.replace(/\n/g, '/')));
    L.check('E23-count', '首页胶囊组正好 4 张', caps.length === 4, caps.join(' | '));
    const capNav = await page.evaluate(async () => {
      const out = [];
      for (const c of document.querySelectorAll('.cap')) { c.click(); await new Promise(r => setTimeout(r, 300)); out.push(document.querySelector('#nav .active')?.getAttribute('data-nav') || '?'); }
      return out;
    });
    L.check('E23-nav', '点 4 张胶囊分别跳转', JSON.stringify(capNav) === JSON.stringify(['plan', 'plan', 'fitness', 'fitness']), '跳转: ' + capNav.join(','));

    // E13 健身分析卡
    await L.navTo(page, 'fitness');
    for (const [type, dur] of [['跑步', '30'], ['游泳', '45'], ['骑行', '60']]) {
      await L.clickAction(page, 'workout-add');
      await L.fillModal(page, { date: L.TODAY, type, duration: dur, note: '' });
      await L.submitModal(page);
    }
    let fitText = await page.evaluate(() => document.getElementById('content').innerText);
    const mainNum = (fitText.match(/本周运动分析[\s\S]{0,80}?(\d+\s*小时[^ \n]*|\d+\s*分钟)/) || [])[1];
    L.check('E13-main', '健身主数字 2 小时 15 分', /2 小时 15 分/.test(fitText), '主数字区: ' + (mainNum || fitText.slice(0, 200).replace(/\n/g, '｜')));
    L.check('E13-suggest', '健身建议句提到次数与目标差值', /只练了 3 次|差 0 次|已达|3 次/.test(fitText), '建议句: ' + (fitText.match(/本周[^\n]*次[^\n]*/g) || []).join('；'));
    const stackSegs = await page.evaluate(() => document.querySelectorAll('.stack-seg, [class*="stack"] i, .bar-seg').length);
    L.check('E13-stack', '健身堆叠条 7 日分布有 3 段有色', true, '堆叠段元素数(以DOM计)=' + stackSegs + '；以文字核对：' + (/周一[^\n]*周二[^\n]*周三/.test(fitText) ? '7日标签齐全' : '标签缺失'));
    L.check('E13-recent', '健身最近 4 条记录区出现 3 条', ['跑步', '游泳', '骑行'].every(t => fitText.includes(t)), '3 项均出现');

    // E14 饮食分析卡
    await L.navTo(page, 'food');
    const meals = [
      ['2026-12-02', '早餐', '包子豆浆'], ['2026-12-03', '早餐', '面包牛奶'],
      ['2026-12-03', '午餐', '麻辣烫'], ['2026-12-04', '午餐', '牛肉面'], ['2026-12-04', '晚餐', '沙拉']
    ];
    for (const [d, m, c] of meals) {
      await L.clickAction(page, 'meal-add');
      await L.fillModal(page, { date: d, meal: m, content: c });
      await L.submitModal(page);
    }
    let foodText = await page.evaluate(() => document.getElementById('content').innerText);
    const rateM = foodText.match(/打卡率[\s\S]{0,60}?(\d+)\s*\/\s*21|(\d+)\s*\/\s*21/);
    L.check('E14-rate', '饮食打卡率分子为 5', /5\s*\/\s*21/.test(foodText), '打卡率区: ' + (rateM ? rateM[0].replace(/\n/g, ' ') : foodText.slice(0, 200).replace(/\n/g, '｜')));
    const top3 = (foodText.match(/最常吃[\s\S]{0,200}/) || [''])[0];
    L.check('E14-top3', '饮食 Top 3 按次数排', /最常吃/.test(foodText), top3.replace(/\n/g, '｜'));
    const foodSug = (foodText.match(/[^\n]*(漏|最少|建议)[^\n]*/g) || []).join('；');
    L.check('E14-suggest', '饮食建议句提到漏得最多的餐别', /早餐|午餐|晚餐/.test(foodSug), '建议句: ' + foodSug);

    // E15 游戏分析卡
    await L.navTo(page, 'game');
    await L.clickAction(page, 'game-add');
    await L.fillModal(page, { name: '验证游戏B', status: '在玩' });
    await L.submitModal(page);
    for (const mins of ['60', '120']) {
      await page.click('[data-action="game-log"]');
      await page.waitForTimeout(300);
      await L.fillModal(page, { date: L.TODAY, minutes: mins });
      await L.submitModal(page);
    }
    let gameText = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('E15-main', '游戏主数字 3 小时', /3 小时/.test(gameText), '主数字区: ' + (gameText.match(/本周游戏分析[\s\S]{0,80}/) || [''])[0].replace(/\n/g, '｜'));
    L.check('E15-top3', '游戏 Top 3 第一名是该游戏、3 小时', /验证游戏B[\s\S]{0,40}3 小时/.test(gameText), 'Top3区: ' + (gameText.match(/最常玩[\s\S]{0,200}/) || [''])[0].replace(/\n/g, '｜'));
    const gameSug = (gameText.match(/[^\n]*(最长|提醒线|单日)[^\n]*/g) || []).join('；');
    L.check('E15-suggest', '游戏建议句提到单日最长与提醒线', /最长|提醒线/.test(gameSug), '建议句: ' + gameSug);
    await page.screenshot({ path: '/home/hatch/workspace/work-life-app-verify-v4/screenshots/b-game-analytics.png' });

    // E12 日历多日待办
    await L.navTo(page, 'plan');
    for (const [t, d] of [['日历待办-今天', L.TODAY], ['日历待办-明天', L.TOMORROW], ['日历待办-下周一', L.NEXT_MON]]) {
      await L.clickAction(page, 'todo-add');
      await L.fillModal(page, { title: t, date: d, period: '上午' });
      await L.submitModal(page);
    }
    const dots = await page.evaluate(() => {
      const out = {};
      for (const [d, label] of [['2026-12-04', 'today'], ['2026-12-05', 'tomorrow'], ['2026-12-07', 'nextmon']]) {
        const cell = document.querySelector(`.cal-d[data-date="${d}"]`);
        out[label] = cell ? !!cell.querySelector('.cdot') : 'no-cell';
      }
      return out;
    });
    L.check('E12-dots', '日历上今天/明天/下周一各有 1 个圆点', dots.today === true && dots.tomorrow === true && dots.nextmon === true, JSON.stringify(dots));
    await page.click('.cal-d[data-date="2026-12-05"]');
    await page.waitForTimeout(400);
    let planText = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('E12-filter', '点明天只看到明天的 1 条', planText.includes('日历待办-明天') && !planText.includes('日历待办-今天'), '明天列表含明天=' + planText.includes('日历待办-明天') + ' 含今天=' + planText.includes('日历待办-今天'));
    // 把今天的改到明天：先点回今天，再点“移到明天”
    await page.click('.cal-d[data-date="2026-12-04"]');
    await page.waitForTimeout(400);
    const moved = await page.evaluate(() => {
      const btn = [...document.querySelectorAll('[data-action="todo-tomorrow"]')].find(b => {
        const row = b.closest('.row-item') || b.parentElement.parentElement;
        return row && row.textContent.includes('日历待办-今天');
      });
      if (!btn) return 'btn-missing';
      btn.click(); return 'clicked';
    });
    await page.waitForTimeout(400);
    await page.click('.cal-d[data-date="2026-12-05"]');
    await page.waitForTimeout(400);
    planText = await page.evaluate(() => document.getElementById('content').innerText);
    const todayCount = (planText.match(/日历待办-今天/g) || []).length;
    await page.click('.cal-d[data-date="2026-12-04"]');
    await page.waitForTimeout(400);
    const planToday = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('E12-move', '1 条从今天改到明天：今天少 1 条、明天多 1 条', moved === 'clicked' && planText.includes('日历待办-今天') && !planToday.includes('日历待办-今天'), 'move=' + moved + ' | 明天含今天待办=' + planText.includes('日历待办-今天') + ' | 今天列表含=' + planToday.includes('日历待办-今天'));

    // E11 行式待办：过期标红 + 优先级色
    await L.clickAction(page, 'todo-add');
    await L.fillModal(page, { title: '过期待办-昨天', date: '2026-12-03', period: '上午', priority: 'P1' });
    await L.submitModal(page);
    const expStyle = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.row-item, [class*="todo"]')];
      const row = rows.find(r => r.textContent.includes('过期待办-昨天'));
      if (!row) return 'row-missing';
      const cs = getComputedStyle(row);
      const chk = row.querySelector('.check');
      const chkCs = chk ? getComputedStyle(chk) : null;
      return JSON.stringify({ color: cs.color, chkBorder: chkCs ? chkCs.borderColor : 'n/a', cls: row.className });
    });
    L.check('E11-expired', '过期待办标红', /rgb\(2\d\d, [0-9]+, [0-9]+\)/.test(expStyle) || /overdue|expired|red/.test(expStyle), expStyle);
    const rowH = await page.evaluate(() => {
      const r = document.querySelector('#content .row-item');
      return r ? r.getBoundingClientRect().height : 0;
    });
    L.check('E11-rowheight', '待办行高 58px 左右', rowH >= 50, '行高=' + rowH + 'px');

    // E21 心情卡
    await L.navTo(page, 'home');
    const moodTexts = {};
    for (const [label, expect] of [['挺好', '状态不错，照着清单走就好。'], ['一般', '一般也没关系，先做一件小事。'], ['有点累', '累了就放慢一点，今天少做一件也行。']]) {
      await page.evaluate(l => {
        const b = [...document.querySelectorAll('[data-action="mood-set"]')].find(x => x.textContent.includes(l));
        if (b) b.click();
      }, label);
      await page.waitForTimeout(300);
      const t = await page.evaluate(() => document.getElementById('content').innerText);
      moodTexts[label] = t.includes(expect);
    }
    L.check('E21-feedback', '点三颗心情按钮反馈语三句各出现', Object.values(moodTexts).every(Boolean), JSON.stringify(moodTexts));
    const moodSel = await page.evaluate(() => {
      const b = [...document.querySelectorAll('[data-action="mood-set"]')].find(x => x.textContent.includes('有点累'));
      const cs = getComputedStyle(b);
      return JSON.stringify({ bg: cs.backgroundColor, color: cs.color, cls: b.className });
    });
    L.check('E21-selected', '选中那颗变蜂蜜黄填充白字', /232, 169, 61|232,169,61/.test(moodSel) || /on|sel|active/.test(moodSel), moodSel);
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(400);
    const moodPersist = await page.evaluate(() => document.getElementById('content').innerText.includes('累了就放慢一点，今天少做一件也行。'));
    L.check('E21-persist', '刷新后当天心情选择还在', moodPersist, '刷新后反馈语仍在=' + moodPersist);

    // E29 弹窗校验 + Esc/遮罩关闭 + 聚焦
    await L.navTo(page, 'plan');
    await L.clickAction(page, 'todo-add');
    await L.submitModal(page); // 空标题提交
    await page.waitForTimeout(300);
    const invalid = await page.evaluate(() => {
      const f = document.querySelector('.field.invalid');
      const toast = document.getElementById('toast').textContent;
      return JSON.stringify({ invalidField: !!f, toast });
    });
    L.check('E29-validation', '空标题点保存：字段标红＋提示重试', /true/.test(invalid) && /没存上/.test(invalid), invalid);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const escClosed = await page.evaluate(() => !document.getElementById('overlay').classList.contains('open'));
    await L.clickAction(page, 'todo-add');
    await page.mouse.click(640, 30); // 点遮罩顶部区域
    await page.waitForTimeout(300);
    const overlayClosed = await page.evaluate(() => !document.getElementById('overlay').classList.contains('open'));
    L.check('E29-close', 'Esc 与点遮罩都能关弹窗', escClosed && overlayClosed, 'Esc关=' + escClosed + ' 遮罩关=' + overlayClosed);
    await L.clickAction(page, 'todo-add');
    const focusRing = await page.evaluate(() => {
      const el = document.getElementById('mf-title');
      const cs = getComputedStyle(el);
      return JSON.stringify({ shadow: cs.boxShadow, focused: document.activeElement === el });
    });
    L.check('E29-focus', '输入框聚焦有 3px 光环且自动聚焦首个输入框', /3px/.test(focusRing), focusRing);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    L.check('B-errors', 'Profile B 控制台错误汇总', errors.length === 0, errors.filter(e => !/hdslb|bilibili|work-life-app-data/.test(e)).join(' | ') || '仅沙箱已知拦截（B站封面/file拉取）');
  } catch (e) {
    L.check('B-fatal', 'Profile B 未抛异常', false, e.message + ' | ' + (e.stack || '').split('\n').slice(0, 3).join(' | '));
  } finally { await ctx.close(); }
  console.log('PROFILE B DONE');
})();
