const L = require('./lib.js');
(async () => {
  const { ctx, page, errors } = await L.newCtx('/tmp/verify-v4-prof-B', { width: 1280, height: 800 });
  await L.goto(page);
  // ---- E19：视频分页（考研组 15 条，INFO_PAGE_SIZE）----
  await L.navTo(page, 'info');
  const pgSize = await page.evaluate(() => {
    const g = document.querySelector('#infogroup-v-考研, [id*="infogroup"]');
    const cards = [...document.querySelectorAll('#infosList .info-card')].filter(c => c.getBoundingClientRect().height > 0);
    return JSON.stringify({ visibleCards: cards.length, firstTitles: cards.slice(0, 3).map(c => c.innerText.split('\n')[0].slice(0, 30)) });
  });
  console.log('VID-P1:', pgSize);
  const pageSize = await page.evaluate(() => {
    const g = document.querySelector('#infogroup-v-考研');
    if (!g) return 'no-group';
    return g.innerText.match(/第 \d+ \/ \d+ 页 · 共 \d+ 条/)?.[0] || 'no-pager-text';
  });
  console.log('VID-PAGER:', pageSize);
  // 考研组下一页
  await page.evaluate(() => {
    const g = document.querySelector('#infogroup-v-考研');
    const b = g && [...g.querySelectorAll('[data-action="info-page"]')].find(x => /下一页/.test(x.textContent) && !x.disabled);
    if (b) b.click();
  });
  await page.waitForTimeout(500);
  const p2 = await page.evaluate(() => {
    const g = document.querySelector('#infogroup-v-考研');
    const cards = [...g.querySelectorAll('.info-card')];
    return JSON.stringify({ n: cards.length, first: cards[0] ? cards[0].innerText.split('\n')[0].slice(0, 40) : '', pager: g.innerText.match(/第 \d+ \/ \d+ 页/)?.[0] });
  });
  console.log('VID-P2:', p2);
  L.check('E19-page3', '视频组每页 10 条，翻页后出现第 11 条起', /"n":5/.test(p2), '考研组共15条，第2页应有5条: ' + p2);
  // 视频卡内容：简介/播放量/发布日期/时长角标/封面占位
  const vcard = await page.evaluate(() => {
    const g = document.querySelector('#infogroup-v-考研');
    const c = g && g.querySelector('.info-card');
    if (!c) return 'no-card';
    const img = c.querySelector('img');
    return JSON.stringify({
      hasDur: /\d{2}:\d{2}/.test(c.innerText), hasPlays: /播放/.test(c.innerText), hasDate: /发布/.test(c.innerText),
      imgSrc: img ? img.src.slice(0, 50) : 'no-img', imgLoaded: img ? img.complete && img.naturalWidth > 0 : false,
      hasPh: !!c.querySelector('.ph, .vcover, [class*="cover"]')
    });
  });
  console.log('VCARD:', vcard);
  // ---- E26：行高（meal-slot / row-item / todo）----
  await L.navTo(page, 'food');
  const mealH = await page.evaluate(() => [...document.querySelectorAll('#mealList .meal-slot')].filter(r => r.getBoundingClientRect().height > 0).slice(0, 3).map(r => Math.round(r.getBoundingClientRect().height)));
  await L.navTo(page, 'game');
  const gameH = await page.evaluate(() => [...document.querySelectorAll('#content .row-item')].filter(r => r.getBoundingClientRect().height > 0).slice(0, 3).map(r => Math.round(r.getBoundingClientRect().height)));
  const gameRowCls = await page.evaluate(() => {
    const t = document.getElementById('content').innerText;
    const row = [...document.querySelectorAll('#content [class*="row"], #content [class*="game"]')].map(e => e.className).slice(0, 12);
    return JSON.stringify({ hasGameB: t.includes('验证游戏B'), rowClasses: row });
  });
  console.log('GAME-ROW-CLS:', gameRowCls);
  await L.navTo(page, 'notes');
  const noteH = await page.evaluate(() => [...document.querySelectorAll('#content .row-item')].filter(r => r.getBoundingClientRect().height > 0).slice(0, 3).map(r => Math.round(r.getBoundingClientRect().height)));
  await L.navTo(page, 'plan');
  const todoH = await page.evaluate(() => [...document.querySelectorAll('#content .todo')].filter(r => r.getBoundingClientRect().height > 0).slice(0, 3).map(r => Math.round(r.getBoundingClientRect().height)));
  console.log('ROWH2 food=' + JSON.stringify(mealH) + ' game=' + JSON.stringify(gameH) + ' notes=' + JSON.stringify(noteH) + ' plan=' + JSON.stringify(todoH));
  const allH = [...mealH, ...gameH, ...noteH, ...todoH];
  L.check('E26b', '饮食/游戏/资料/计划列表行高 ≥56px', allH.length >= 4 && allH.every(h => h >= 56), 'food=' + JSON.stringify(mealH) + ' game=' + JSON.stringify(gameH) + ' notes=' + JSON.stringify(noteH) + ' plan=' + JSON.stringify(todoH));
  // ---- E27：字号层级 ----
  await L.navTo(page, 'info');
  const h1 = await page.evaluate(() => { const h = document.querySelector('#content h1'); return h ? getComputedStyle(h).fontSize : 'no-h1'; });
  await L.navTo(page, 'fitness');
  const typo2 = await page.evaluate(() => {
    const pick = s => { const e = document.querySelector(s); return e ? getComputedStyle(e).fontSize + ' / ' + getComputedStyle(e).fontWeight : 'none'; };
    return JSON.stringify({ anaNum: pick('.ana-num'), anaSub: pick('.ana-sub'), title: pick('#content .row-item .title'), meta: pick('#content .row-item .meta'), h1: pick('#content h1') });
  });
  console.log('TYPO2:', typo2);
  L.check('E27b', '字号层级：页头/主数字/卡片标题/正文/辅助', /"anaNum":"(2[8-9]|3[0-2])px/.test(typo2), typo2);
  // ---- E02：首页快捷入口切换主题 ----
  await L.navTo(page, 'home');
  const quickBefore = await page.evaluate(() => document.documentElement.getAttribute('data-style'));
  await page.evaluate(() => { const s = document.querySelector('[data-change="style-quick"]'); if (s) { s.value = 'tech'; s.dispatchEvent(new Event('change', { bubbles: true })); } });
  await page.waitForTimeout(400);
  const quickAfter = await page.evaluate(() => document.documentElement.getAttribute('data-style'));
  L.check('E02-quick', '首页快捷入口能切换主题', quickAfter === 'tech', '切前=' + quickBefore + ' 切后=' + quickAfter);
  // ---- E03/E04/E05/E06：玻璃主题实测 ----
  await L.navTo(page, 'settings');
  await page.evaluate(() => { const b = document.querySelector('[data-action="style-set"][data-style-val="glass"]'); if (b) b.click(); });
  await page.waitForTimeout(400);
  const styleNow = await page.evaluate(() => document.documentElement.getAttribute('data-style'));
  await L.navTo(page, 'home');
  const glass3 = await page.evaluate(() => {
    const card = document.querySelector('#content .glass.card');
    const cs = card ? getComputedStyle(card) : null;
    return cs ? JSON.stringify({ backdrop: cs.backdropFilter, shadow: cs.boxShadow, radius: cs.borderRadius }) : 'no-card';
  });
  console.log('STYLE-NOW=' + styleNow + ' GLASS3:', glass3);
  L.check('E03-card3', '玻璃主题内容卡 frosted 档 blur 18px', /18px/.test(glass3), glass3);
  L.check('E04-highlight3', '玻璃主题卡片顶部 inset 1.5px 高光＋底部暗线', /inset 0 1\.5px/.test(glass3) && /inset 0 -1px/.test(glass3), glass3);
  L.check('E05-shadow', '卡片阴影两层（扩散影＋接触影），非纯黑单层', (glass3.match(/rgba\(/g) || []).length >= 3, glass3);
  // E06：在信息卡上真实按下
  await L.navTo(page, 'info');
  const infoCardPt = await page.evaluate(() => {
    const c = document.querySelector('#infosList .info-card');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + 20) };
  });
  let pressInfo = 'no-info-card';
  if (infoCardPt) {
    await page.mouse.move(infoCardPt.x, infoCardPt.y); await page.mouse.down();
    await page.waitForTimeout(120);
    pressInfo = await page.evaluate(() => { const c = document.querySelector('#infosList .info-card'); return getComputedStyle(c).transform + ' | ' + getComputedStyle(c).boxShadow.slice(0, 80); });
    await page.mouse.up();
  }
  console.log('PRESS-INFO:', pressInfo);
  L.check('E06-press3', '信息卡按下 scale(.98)', /0\.98/.test(pressInfo), pressInfo);
  // E06 胶囊按下
  await L.navTo(page, 'home');
  const capPt = await page.evaluate(() => {
    const c = document.querySelector('.cap');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  });
  let pressCap = 'no-cap';
  if (capPt) {
    await page.mouse.move(capPt.x, capPt.y); await page.mouse.down();
    await page.waitForTimeout(120);
    pressCap = await page.evaluate(() => { const c = document.querySelector('.cap'); return getComputedStyle(c).transform; });
    await page.mouse.up();
  }
  console.log('PRESS-CAP:', pressCap);
  // ---- E30 再验（两张卡）----
  await L.navTo(page, 'settings');
  await L.clickAction(page, 'reduce-toggle');
  await page.waitForTimeout(400);
  const reduce3 = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.glass.card')].slice(0, 3);
    return JSON.stringify(cards.map(c => { const cs = getComputedStyle(c); return { bg: cs.backgroundColor, backdrop: cs.backdropFilter, dur: cs.transitionDuration }; }));
  });
  console.log('REDUCE3:', reduce3);
  L.check('E30b', '减动效开后卡片纯色底（alpha=1）＋无 backdrop＋动效 0.01ms', /"bg":"rgb\(/.test(reduce3) && /"backdrop":"none"/.test(reduce3) && /1e-05s/.test(reduce3), reduce3);
  await L.clickAction(page, 'reduce-toggle');
  await page.waitForTimeout(300);
  // 切回玻璃主题（给主题截图留干净状态）
  await page.evaluate(() => { const b = document.querySelector('[data-action="style-set"][data-style-val="glass"]'); if (b) b.click(); });
  await page.waitForTimeout(300);
  L.check('C2-errors', 'Profile C2 控制台错误汇总', errors.filter(e => !/hdslb|bilibili|work-life-app-data|ERR_TUNNEL/.test(e)).length === 0, errors.filter(e => !/hdslb|bilibili|work-life-app-data|ERR_TUNNEL/.test(e)).join(' | ') || '仅沙箱已知拦截');
  await ctx.close();
  console.log('PROBE-C3 DONE');
})();
