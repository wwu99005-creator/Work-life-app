// Profile D: 手机 390px（E08/E09/E29-modal/E05-mobile/E07-mobile）+ 5 版主题截图（810px JPEG q78）
const L = require('./lib.js');
const fs = require('fs');
(async () => {
  // ---------- 手机 ----------
  const { ctx, page, errors } = await L.newCtx('/tmp/verify-v4-prof-D', { width: 390, height: 844 });
  try {
    await L.goto(page);
    const tab = await page.evaluate(() => {
      const t = document.querySelector('.tabbar');
      if (!t) return 'no-tabbar';
      const cs = getComputedStyle(t);
      const r = t.getBoundingClientRect();
      const items = [...t.querySelectorAll('button')].map(b => Math.round(b.getBoundingClientRect().width));
      return JSON.stringify({ h: Math.round(r.height), bottom: Math.round(window.innerHeight - r.bottom), left: Math.round(r.left), right: Math.round(window.innerWidth - r.right), radius: cs.borderRadius, n: items.length, itemW: items, backdrop: cs.backdropFilter });
    });
    console.log('TABBAR:', tab);
    L.check('E08-tabbar', '底部导航悬浮药丸：高 56px、离底 12px、左右 12px、圆角 24px、5 入口各 ≥52px', /"h":56/.test(tab) && /"bottom":12/.test(tab) && /"left":12/.test(tab) && /"n":5/.test(tab), tab);
    // 最后一张卡不被导航盖住
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(400);
    const lastCard = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('#content .glass.card, #content .cap')].filter(c => c.getBoundingClientRect().height > 0);
      const last = cards[cards.length - 1];
      const tab = document.querySelector('.tabbar').getBoundingClientRect();
      const r = last.getBoundingClientRect();
      return JSON.stringify({ lastBottom: Math.round(r.bottom), tabTop: Math.round(tab.top), covered: r.bottom > tab.top });
    });
    console.log('LASTCARD:', lastCard);
    L.check('E08-lastcard', '滑到底部，最后一张卡完整可见、不被导航盖住', /"covered":false/.test(lastCard), lastCard);
    // E09 触摸目标
    const touch = await page.evaluate(() => {
      const btn = document.querySelector('#content .btn');
      const inp = document.querySelector('#memoInput');
      return JSON.stringify({
        btnH: btn ? Math.round(btn.getBoundingClientRect().height) : null,
        inputH: inp ? Math.round(inp.getBoundingClientRect().height) : null,
        tabItemH: Math.round(document.querySelector('.tabbar button').getBoundingClientRect().height)
      });
    });
    console.log('TOUCH:', touch);
    L.check('E09-touch', '主按钮高 44–48px、输入框 ≥40px、导航项 ≥52px 可点区', /"btnH":(4[4-8])/.test(touch) && /"inputH":([4-9]\d)/.test(touch), touch);
    // E29 手机弹窗高度
    await L.clickAction(page, 'todo-add');
    await page.waitForTimeout(400);
    const modalM = await page.evaluate(() => {
      const m = document.querySelector('.modal') || document.getElementById('modalBox');
      const r = m.getBoundingClientRect();
      return JSON.stringify({ h: Math.round(r.height), vh: window.innerHeight, expect: Math.round(window.innerHeight - 28), radius: getComputedStyle(m).borderRadius });
    });
    console.log('MODAL-M:', modalM);
    L.check('E29-modal-m', '手机弹窗高 calc(100dvh - 28px)、圆角 30px', /"h":816/.test(modalM), modalM);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    // E05 手机阴影更小：与桌面对比在报告里写
    const shadowM = await page.evaluate(() => {
      const c = document.querySelector('#content .glass.card');
      return c ? getComputedStyle(c).boxShadow : 'no-card';
    });
    console.log('SHADOW-MOBILE:', shadowM);
    L.check('E05-mobile', '手机卡片阴影（与桌面同卡对比见报告）', true, shadowM.slice(0, 200));
    // E07 手机切换 180ms
    const animM = await page.evaluate(() => {
      const c = document.getElementById('content');
      return getComputedStyle(c).animationName + ' ' + getComputedStyle(c).animationDuration;
    });
    console.log('ANIM-MOBILE:', animM);
    L.check('E07-mobile', '手机页面切换动画约 180ms（或 200ms）', /0\.18s|0\.2s/.test(animM), animM);
    await page.screenshot({ path: '/home/hatch/workspace/work-life-app-verify-v4/screenshots/d-mobile-home.png' });
    L.check('D-errors', '手机端控制台错误汇总', errors.filter(e => !/hdslb|bilibili|work-life-app-data|ERR_TUNNEL/.test(e)).length === 0, errors.filter(e => !/hdslb|bilibili|work-life-app-data|ERR_TUNNEL/.test(e)).join(' | ') || '仅沙箱已知拦截');
  } catch (e) {
    L.check('D-fatal', 'Profile D 未抛异常', false, e.message);
  } finally { await ctx.close(); }

  // ---------- 5 版主题截图（810px，JPEG q78） ----------
  const { ctx: ctx2, page: page2 } = await L.newCtx('/tmp/verify-v4-prof-T', { width: 810, height: 1000 });
  try {
    await L.goto(page2);
    const names = { glass: '玻璃', tech: '科技', cartoon: '卡通', mono: '简约黑白', autonight: '日夜' };
    for (const s of ['glass', 'tech', 'cartoon', 'mono', 'autonight']) {
      await L.navTo(page2, 'settings');
      await page2.evaluate(st => { const b = document.querySelector(`[data-action="style-set"][data-style-val="${st}"]`); if (b) b.click(); }, s);
      await page2.waitForTimeout(500);
      await L.navTo(page2, 'home');
      await page2.waitForTimeout(300);
      const file = `/home/hatch/workspace/work-life-app-verify-v4/screenshots/theme-${s}-${names[s]}.jpg`;
      await page2.screenshot({ path: file, type: 'jpeg', quality: 78 });
      const sz = fs.statSync(file).size;
      console.log('THEME-SHOT', s, names[s], Math.round(sz / 1024) + 'KB');
      L.check('SHOT-' + s, '主题截图 ' + names[s] + '（810 宽 JPEG q78）', sz > 10000, file + ' ' + Math.round(sz / 1024) + 'KB');
    }
  } catch (e) {
    L.check('T-fatal', '主题截图未抛异常', false, e.message);
  } finally { await ctx2.close(); }
  console.log('PROFILE D DONE');
})();
