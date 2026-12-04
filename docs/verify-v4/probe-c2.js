const L = require('./lib.js');
(async () => {
  const { ctx, page, errors } = await L.newCtx('/tmp/verify-v4-prof-B', { width: 1280, height: 800 });
  await L.goto(page);
  // ---- E25：标题卡真实结构 ----
  for (const p of ['info', 'resource', 'notes']) {
    await L.navTo(page, p);
    const t = await page.evaluate(() => {
      const c = document.getElementById('content');
      const first = c.innerText.split('\n').slice(0, 6).join('｜');
      const h = c.querySelector('h1,h2,h3,.page-title,.title-card');
      return JSON.stringify({ first, headingTag: h ? h.tagName + '.' + h.className : 'none', headingText: h ? h.textContent.trim().slice(0, 40) : '' });
    });
    console.log('TITLECARD-' + p + ':', t);
  }
  // ---- E26：各页可见行高 ----
  for (const p of ['food', 'game', 'notes']) {
    await L.navTo(page, p);
    const hs = await page.evaluate(() => [...document.querySelectorAll('#content .row-item')].filter(r => r.getBoundingClientRect().height > 0).slice(0, 3).map(r => Math.round(r.getBoundingClientRect().height)));
    console.log('ROWH-' + p + ':', JSON.stringify(hs));
  }
  await L.navTo(page, 'plan');
  const planRows = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#content .row-item, #content .todo')].filter(r => r.getBoundingClientRect().height > 0).slice(0, 4);
    return JSON.stringify(rows.map(r => ({ h: Math.round(r.getBoundingClientRect().height), cls: r.className.slice(0, 30), txt: r.textContent.slice(0, 24) })));
  });
  console.log('ROWH-plan:', planRows);
  // ---- E19：视频区与竞赛组 DOM 顺序 + 视频库结构 ----
  await L.navTo(page, 'info');
  const order = await page.evaluate(() => {
    const all = [...document.querySelectorAll('#content *')];
    const vidSec = all.find(e => e.textContent.trim() === '取景框看世界' || (e.children.length === 0 && e.textContent.includes('取景框看世界')));
    const compHead = [...document.querySelectorAll('[data-action="info-group-toggle"]')].find(h => h.textContent.includes('竞赛'));
    const allHeads = [...document.querySelectorAll('[data-action="info-group-toggle"]')].map(h => h.textContent.trim().replace(/\s+/g, ' ').slice(0, 24));
    // 视频区容器：找包含“进入视频库”按钮的最近 section
    const enterBtn = document.querySelector('[data-action="info-enter-videos"]');
    const vidSection = enterBtn ? enterBtn.closest('section,div') : null;
    return JSON.stringify({
      heads: allHeads,
      vidSectionBeforeComp: vidSection && compHead ? (vidSection.compareDocumentPosition(compHead) & 4) !== 0 : 'n/a',
      enterBtnText: enterBtn ? enterBtn.textContent.trim() : 'none'
    });
  });
  console.log('VIDEO-ORDER:', order);
  // 点进入视频库，看真实列表结构
  await page.evaluate(() => { const b = document.querySelector('[data-action="info-enter-videos"]'); if (b) b.click(); });
  await page.waitForTimeout(600);
  const lib = await page.evaluate(() => {
    const c = document.getElementById('content');
    const overlay = document.getElementById('overlay');
    const scope = overlay.classList.contains('open') ? document.getElementById('modalBox') : c;
    const txt = scope.innerText.slice(0, 400).replace(/\n/g, '｜');
    const imgs = scope.querySelectorAll('img').length;
    const items = scope.querySelectorAll('[class*="video"], [class*="vitem"], .row-item').length;
    const pager = (scope.innerText.match(/第 \d+ \/ \d+ 页|下一页|上一页/g) || []).join(',');
    return JSON.stringify({ inModal: overlay.classList.contains('open'), imgs, items, pager, txt });
  });
  console.log('VIDEO-LIB2:', lib);
  // 视频库第 1 页条目数（用行级元素数）
  const libCount = await page.evaluate(() => {
    const scope = document.getElementById('overlay').classList.contains('open') ? document.getElementById('modalBox') : document.getElementById('content');
    const rows = [...scope.querySelectorAll('.row-item, [class*="v-item"], [class*="video-card"], li')].filter(r => r.getBoundingClientRect().height > 0);
    return JSON.stringify({ n: rows.length, first: rows[0] ? rows[0].innerText.slice(0, 60).replace(/\n/g, ' ') : '' });
  });
  console.log('VIDEO-LIB-COUNT:', libCount);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // ---- E22：文字信息卡 + 转为今日事项（先展开竞赛组） ----
  await L.navTo(page, 'info');
  await page.evaluate(() => {
    const h = [...document.querySelectorAll('[data-action="info-group-toggle"]')].find(x => x.textContent.includes('竞赛'));
    if (h && /▸/.test(h.textContent)) h.click();
  });
  await page.waitForTimeout(500);
  const card2 = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#infosList .glass, #infosList [class*="card"]')].filter(e => /去看看/.test(e.innerText) && /中国国际大学生创新大赛/.test(e.innerText));
    if (!cards.length) return 'no-target-card; first-cards=' + [...document.querySelectorAll('#infosList .glass')].slice(0, 3).map(e => e.innerText.slice(0, 40).replace(/\n/g, ' ')).join(' || ');
    const card = cards[0];
    const cs = getComputedStyle(card);
    return JSON.stringify({ hasGo: /去看看/.test(card.innerText), hasToTodo: /转为今日事项/.test(card.innerText), hasDel: /删除/.test(card.innerText), hasMeta: /来源/.test(card.innerText), borderLeft: cs.borderLeftWidth + ' ' + cs.borderLeftColor, cls: card.className });
  });
  console.log('CARD2:', card2);
  const before = await page.evaluate(() => { const k = Object.keys(localStorage).find(x => /worklife\.app\.v1/.test(x)); return JSON.parse(localStorage.getItem(k)).todos.length; });
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('[data-action="info-to-todo"]')].find(x => {
      let p = x; for (let i = 0; i < 6 && p; i++) { if (p.textContent.includes('中国国际大学生创新大赛')) return true; p = p.parentElement; } return false;
    });
    if (b) b.click();
  });
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => { const k = Object.keys(localStorage).find(x => /worklife\.app\.v1/.test(x)); return JSON.parse(localStorage.getItem(k)).todos.length; });
  console.log('TOTODO before=' + before + ' after=' + after);
  L.check('E22-totodo2', '展开竞赛组后点“转为今日事项”，今日计划多 1 条', after === before + 1, 'before=' + before + ' after=' + after);
  // ---- E22-home3：首页摘要条数（数“· ”条目） ----
  await L.navTo(page, 'home');
  await L.expandMore(page);
  const homeSec = await page.evaluate(() => {
    const t = document.getElementById('content').innerText;
    const i = t.indexOf('最近的竞赛');
    if (i < 0) return 'no-section';
    const sec = t.slice(i, t.indexOf('去看看', i) + 10);
    return sec.replace(/\n/g, '｜');
  });
  console.log('HOME-INFO-SEC:', homeSec);
  // ---- E27：首页卡片级对比度 ----
  const contrast2 = await page.evaluate(() => {
    function lum(rgb) { const m = rgb.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); }
    function ratio(a, b) { const x = lum(a), y = lum(b); return +((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2); }
    const card = document.querySelector('#content .glass.card');
    const cs = getComputedStyle(card);
    const title = card.querySelector('.title, h2, h3, b, strong') || card;
    const meta = card.querySelector('.meta, [class*="meta"]');
    // 有效背景：卡片底色叠在页面渐变上近似取卡片底色（alpha 合成到白底）
    function flatten(rgba, base) { const m = rgba.match(/[\d.]+/g).map(Number); const a = m.length > 3 ? m[3] : 1; return [Math.round(m[0] * a + base[0] * (1 - a)), Math.round(m[1] * a + base[1] * (1 - a)), Math.round(m[2] * a + base[2] * (1 - a))]; }
    const bgFlat = flatten(cs.backgroundColor, [255, 255, 255]);
    const bgStr = `rgb(${bgFlat.join(', ')})`;
    return JSON.stringify({
      cardBg: cs.backgroundColor, cardBgFlat: bgStr,
      titleColor: getComputedStyle(title).color, titleFs: getComputedStyle(title).fontSize,
      titleRatio: ratio(getComputedStyle(title).color, bgStr),
      metaRatio: meta ? ratio(getComputedStyle(meta).color, bgStr) : null,
      metaFs: meta ? getComputedStyle(meta).fontSize : null,
      h2fs: (() => { const h = document.querySelector('#content h2'); return h ? getComputedStyle(h).fontSize : 'no-h2'; })()
    });
  });
  console.log('CONTRAST2:', contrast2);
  // ---- E03/E04/E06：切回玻璃主题，在首页量 ----
  await page.evaluate(() => { const b = document.querySelector('[data-action="style-set"][data-style-val="glass"]'); if (b) b.click(); });
  await page.waitForTimeout(400);
  console.log('STYLE-NOW:', await page.evaluate(() => document.documentElement.getAttribute('data-style')));
  const glass2 = await page.evaluate(() => {
    const card = document.querySelector('#content .glass.card');
    const cs = card ? getComputedStyle(card) : null;
    return cs ? JSON.stringify({ backdrop: cs.backdropFilter, shadow: cs.boxShadow.slice(0, 200), radius: cs.borderRadius }) : 'no-card';
  });
  console.log('GLASS2:', glass2);
  L.check('E03-card2', '玻璃主题内容卡 frosted 档 blur 18px', /18px/.test(glass2), glass2);
  L.check('E04-highlight2', '玻璃主题卡片顶部 inset 高光', /inset 0 1\.5px/.test(glass2), glass2);
  // E06 真实鼠标按下
  const press2 = await page.evaluate(async () => {
    const card = document.querySelector('#content .glass.card');
    if (!card) return 'no-card';
    const r = card.getBoundingClientRect();
    return JSON.stringify({ x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) });
  });
  const pt = JSON.parse(press2);
  const beforeT = await page.evaluate(() => { const c = document.querySelector('#content .glass.card'); return getComputedStyle(c).transform; });
  await page.mouse.move(pt.x, pt.y); await page.mouse.down();
  await page.waitForTimeout(120);
  const duringT = await page.evaluate(() => { const c = document.querySelector('#content .glass.card'); return getComputedStyle(c).transform; });
  await page.mouse.up();
  console.log('PRESS2 before=' + beforeT + ' during=' + duringT);
  L.check('E06-press2', '真实鼠标按下卡片有缩放反馈', /0\.98/.test(duringT), 'before=' + beforeT + ' during=' + duringT);
  // ---- E30：减动效下卡片是否纯色底 + backdrop ----
  await L.navTo(page, 'settings');
  await L.clickAction(page, 'reduce-toggle');
  await page.waitForTimeout(400);
  const reduce2 = await page.evaluate(() => {
    const c = document.querySelector('.glass.card');
    const cs = c ? getComputedStyle(c) : null;
    return cs ? JSON.stringify({ bg: cs.backgroundColor, backdrop: cs.backdropFilter, dur: cs.transitionDuration }) : 'no-card';
  });
  console.log('REDUCE2:', reduce2);
  await L.clickAction(page, 'reduce-toggle');
  await page.waitForTimeout(300);
  // ---- E34-night：夜间卡片级对比度 ----
  await page.evaluate(() => { const b = document.querySelector('[data-action="mode-toggle"]'); if (b) b.click(); });
  await page.waitForTimeout(400);
  const night2 = await page.evaluate(() => {
    function lum(rgb) { const m = rgb.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); }
    function ratio(a, b) { const x = lum(a), y = lum(b); return +((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2); }
    function flatten(rgba, base) { const m = rgba.match(/[\d.]+/g).map(Number); const a = m.length > 3 ? m[3] : 1; return `rgb(${Math.round(m[0] * a + base[0] * (1 - a))}, ${Math.round(m[1] * a + base[1] * (1 - a))}, ${Math.round(m[2] * a + base[2] * (1 - a))})`; }
    const card = document.querySelector('.glass.card');
    const cs = getComputedStyle(card);
    const bgFlat = flatten(cs.backgroundColor, [10, 12, 16]);
    const title = card.querySelector('.title, h2, h3') || card;
    return JSON.stringify({ dark: document.documentElement.getAttribute('data-dark'), cardBg: cs.backgroundColor, cardBgFlat: bgFlat, titleColor: getComputedStyle(title).color, ratio: ratio(getComputedStyle(title).color, bgFlat) });
  });
  console.log('NIGHT2:', night2);
  await ctx.close();
  console.log('PROBE-C2 DONE');
})();
