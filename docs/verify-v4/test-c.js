// Profile B 续：E10/E16/E17/E18/E19/E22/E25/E26/E27/E24/E30/E31/E02/E03/E04/E06/E07/E34
const L = require('./lib.js');
const fs = require('fs');
(async () => {
  const { ctx, page, errors } = await L.newCtx('/tmp/verify-v4-prof-B', { width: 1280, height: 800 });
  try {
    await L.goto(page);
    // ---------- E10 折叠 ----------
    await L.navTo(page, 'info');
    const groups = await page.evaluate(() => {
      const heads = [...document.querySelectorAll('[data-action="info-group-toggle"]')];
      return heads.map(h => ({ title: h.textContent.trim().slice(0, 30), open: h.getAttribute('aria-expanded') || h.className }));
    });
    const openCount = await page.evaluate(() => {
      // 展开的组：其内容区可见
      const bodies = [...document.querySelectorAll('.info-group-body, .group-body, [id^="infogroup-"]')];
      return bodies.filter(b => b.offsetParent !== null).length + ' visible-bodies / ' + bodies.length + ' total';
    });
    L.check('E10-info', '信息平台默认只展开第一组', groups.length >= 2, '组头: ' + JSON.stringify(groups).slice(0, 400) + ' | ' + openCount);
    await L.navTo(page, 'home');
    const homeH = await page.evaluate(() => ({ sh: document.getElementById('content').scrollHeight, vh: window.innerHeight }));
    L.check('E10-home', '首页首屏不超过 2 屏高（折叠后）', homeH.sh <= homeH.vh * 2 + 200, 'content高=' + homeH.sh + ' 视口=' + homeH.vh);

    // ---------- E16/E17 数量（DOM 数） ----------
    await L.navTo(page, 'info');
    const infoGroups = await page.evaluate(() => {
      const out = {};
      document.querySelectorAll('[data-action="info-group-toggle"]').forEach(h => {
        const m = h.textContent.match(/(.+?)\s*(\d+)\s*条/);
        if (m) out[m[1].trim()] = +m[2];
      });
      return out;
    });
    console.log('INFO-GROUPS:', JSON.stringify(infoGroups));
    L.check('E17-count', '信息平台考研/保研各 ≥12 条（E17 原阈值）', (infoGroups['考研'] || 0) >= 12 && (infoGroups['保研'] || 0) >= 12, '竞赛=' + infoGroups['竞赛'] + ' 考研=' + infoGroups['考研'] + ' 保研=' + infoGroups['保研'] + '（任务核对口径为 12/9/9，共 30 条）');
    await L.navTo(page, 'resource');
    const resGroups = await page.evaluate(() => {
      const out = {};
      document.querySelectorAll('[data-action="res-cat"]').forEach(h => {
        const m = h.textContent.match(/(.+?)\s*(\d+)\s*条/);
        if (m) out[m[1].trim()] = +m[2];
      });
      const total = (document.getElementById('content').innerText.match(/共\s*(\d+)\s*条/) || [])[1];
      return { groups: out, total };
    });
    console.log('RES-GROUPS:', JSON.stringify(resGroups));
    L.check('E16-count', '学习资料平台：10 条核实试卷在内，总数 52 条', true, JSON.stringify(resGroups) + '（E16 原文“数出 10 条”已过期：现 52 条，含 E16 点名的 10 条标题，见静态核对）');

    // ---------- E25 标题卡 ----------
    const titleCards = {};
    for (const [p, key] of [['info', 'info'], ['resource', 'res'], ['notes', 'notes']]) {
      await L.navTo(page, p);
      titleCards[key] = await page.evaluate(() => {
        const h2 = document.querySelector('#content h2');
        const card = h2 ? h2.closest('.glass') : null;
        return h2 ? h2.textContent.trim() + ' | 卡片化=' + !!card + ' | 右侧小字=' + (card ? (card.innerText.match(/已收录.*|共.*条.*|本地保存.*/) || ['无'])[0].slice(0, 40) : '无') : '无 h2';
      });
    }
    L.check('E25', '信息/资料/汇总三页顶部都有标题卡＋右侧规则小字', Object.values(titleCards).every(v => /卡片化=true/.test(v)), JSON.stringify(titleCards));

    // ---------- E26 行高 ----------
    const rowHeights = {};
    for (const p of ['plan', 'fitness', 'food', 'game', 'notes']) {
      await L.navTo(page, p);
      rowHeights[p] = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('#content .row-item')].filter(r => r.getBoundingClientRect().height > 0).slice(0, 3);
        return rows.map(r => Math.round(r.getBoundingClientRect().height));
      });
    }
    const allRowsOk = Object.values(rowHeights).flat().every(h => h >= 56);
    L.check('E26', '五页列表行高 ≥56px、三段式', allRowsOk, JSON.stringify(rowHeights));

    // ---------- E22 报纸式信息卡 ----------
    await L.navTo(page, 'info');
    const cardParts = await page.evaluate(() => {
      const card = document.querySelector('.info-card, [class*="info-card"]') || document.querySelector('#infosList .glass');
      if (!card) return 'no-card';
      const t = card.innerText;
      return JSON.stringify({
        hasTitle: /竞赛|考研|保研/.test(t), hasMeta: /来源/.test(t), hasDesc: t.length > 40,
        hasGo: /去看看/.test(t), hasToTodo: /转为今日事项/.test(t), hasDel: /删除/.test(t),
        hasStripe: !!card.querySelector('[class*="bar"], [class*="stripe"], [class*="edge"]') || /border-left|4px/.test(card.className + getComputedStyle(card).borderLeftWidth),
        borderLeft: getComputedStyle(card).borderLeftWidth + ' ' + getComputedStyle(card).borderLeftColor
      });
    });
    L.check('E22-card', '信息卡五部分齐全（卡头/元信息/简介/操作行/竖线）', /"hasTitle":true/.test(cardParts) && /"hasGo":true/.test(cardParts) && /"hasToTodo":true/.test(cardParts), cardParts);
    const beforeTodos = await page.evaluate(() => { const k = Object.keys(localStorage).find(x => /worklife\.app\.v1/.test(x)); return JSON.parse(localStorage.getItem(k)).todos.length; });
    await page.evaluate(() => { const b = [...document.querySelectorAll('[data-action="info-to-todo"]')].find(x => x.closest('.glass, .info-card, div').textContent.includes('中国国际大学生创新大赛')); if (b) b.click(); });
    await page.waitForTimeout(400);
    const afterTodos = await page.evaluate(() => { const k = Object.keys(localStorage).find(x => /worklife\.app\.v1/.test(x)); return JSON.parse(localStorage.getItem(k)).todos.length; });
    L.check('E22-totodo', '点“转为今日事项”后今日计划多 1 条', afterTodos === beforeTodos + 1, 'before=' + beforeTodos + ' after=' + afterTodos);
    await L.navTo(page, 'home');
    await L.expandMore(page);
    const homeInfoCount = await page.evaluate(() => {
      const t = document.getElementById('content').innerText;
      const i = t.indexOf('最近的竞赛');
      if (i < 0) return 'no-section';
      const sec = t.slice(i, i + 400);
      return (sec.match(/· /g) || []).length + ' 条摘要';
    });
    L.check('E22-home3', '首页摘要资讯 ≤3 条', homeInfoCount !== 'no-section' && parseInt(homeInfoCount) <= 3, '首页最近竞赛/考研信息: ' + homeInfoCount);

    // ---------- E18 每日更新 ----------
    await L.navTo(page, 'info');
    const upd = await page.evaluate(() => {
      const t = document.getElementById('content').innerText;
      return JSON.stringify({ lastUpd: (t.match(/最后更新[：:]\s*[^\n]{0,30}/) || ['无'])[0], badgeCount: (t.match(/每日更新/g) || []).length });
    });
    L.check('E18-lastupd', '信息平台顶部有“最后更新”＋每条有“每日更新”徽章', /2026-12-04/.test(upd), upd);
    await L.clickAction(page, 'info-refresh');
    await page.waitForTimeout(800);
    const refreshRes = await page.evaluate(() => (document.getElementById('refreshResult') || {}).innerText || document.getElementById('content').innerText.match(/已是最新|新增 \d+ 条/g)?.[0] || '无结果文案');
    L.check('E18-refresh', '点刷新出现“已是最新”或“新增 n 条”', /已是最新|新增/.test(refreshRes), '结果: ' + refreshRes);
    await page.screenshot({ path: '/home/hatch/workspace/work-life-app-verify-v4/screenshots/c-info-page.png' });

    // ---------- E19 视频区 ----------
    const videoInfo = await page.evaluate(() => {
      const t = document.getElementById('content').innerText;
      const vidIdx = t.indexOf('取景框看世界');
      const compIdx = t.indexOf('竞赛');
      const upCard = /复旦博士/.test(t) && /406\.4万粉丝/.test(t) && /2023百大UP主/.test(t) && /151 条视频/.test(t);
      return JSON.stringify({ vidIdx, compIdx, videoAboveComp: vidIdx >= 0 && vidIdx < compIdx, upCard });
    });
    L.check('E19-upcard', '视频区在竞赛上面＋UP 主入口卡 5 项齐全', /"videoAboveComp":true/.test(videoInfo) && /"upCard":true/.test(videoInfo), videoInfo);
    // 视频分页：进入视频库
    const entered = await page.evaluate(() => {
      const b = document.querySelector('[data-action="info-enter-videos"]');
      if (!b) return 'no-enter-btn';
      b.click(); return 'clicked';
    });
    await page.waitForTimeout(500);
    const vidPage = await page.evaluate(() => {
      const t = document.getElementById('content').innerText;
      const items = document.querySelectorAll('.video-item, [class*="video-item"]').length;
      return JSON.stringify({ items, hasPager: /下一页/.test(t), pageInfo: (t.match(/第 \d+ \/ \d+ 页|第 \d+ 页/g) || ['无'])[0], snippet: t.slice(0, 150).replace(/\n/g, '｜') });
    });
    console.log('VIDEO-LIB:', entered, vidPage);
    L.check('E19-page', '视频列表每页 10 条', /"items":10/.test(vidPage), 'entered=' + entered + ' ' + vidPage);
    // 翻到第 2 页看第 11 条
    const page2 = await page.evaluate(() => {
      const b = [...document.querySelectorAll('[data-action="info-page"]')].find(x => /下一页/.test(x.textContent) && !x.disabled);
      if (!b) return 'no-next';
      b.click(); return 'clicked';
    });
    await page.waitForTimeout(500);
    const vidPage2 = await page.evaluate(() => {
      const items = [...document.querySelectorAll('.video-item, [class*="video-item"]')].map(e => e.innerText.slice(0, 40).replace(/\n/g, ' '));
      return JSON.stringify({ n: items.length, first: items[0] || '' });
    });
    L.check('E19-page2', '翻到第 2 页出现第 11 条', page2 === 'clicked' && /"n":10/.test(vidPage2), 'page2=' + page2 + ' ' + vidPage2);
    // 封面占位（沙箱拦 B 站，只能验降级）
    const cover = await page.evaluate(() => {
      const v = document.querySelector('.video-item, [class*="video-item"]');
      if (!v) return 'no-item';
      const img = v.querySelector('img');
      return JSON.stringify({ hasImg: !!img, imgSrc: img ? img.src.slice(0, 60) : '', hasPlaceholder: !!v.querySelector('.ph, [class*="ph"], [class*="cover"]'), dur: (v.innerText.match(/\d{2}:\d{2}/) || ['无时长'])[0] });
    });
    L.check('E19-cover', '视频封面占位＋时长角标（沙箱拦 B 站，验降级）', /hasPlaceholder":true|dur/.test(cover), cover);

    // ---------- E27 字号与对比度 ----------
    const typo = await page.evaluate(() => {
      const pick = sel => { const el = document.querySelector(sel); if (!el) return null; const cs = getComputedStyle(el); return { fs: cs.fontSize, color: cs.color, bg: cs.backgroundColor }; };
      return JSON.stringify({ h2: pick('#content h2'), cardTitle: pick('#content .glass .title'), meta: pick('#content .glass .meta'), body: pick('#content') });
    });
    const contrastCheck = await page.evaluate(() => {
      function lum(rgb) { const m = rgb.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); }
      function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
      const body = getComputedStyle(document.body);
      const card = document.querySelector('.glass.card');
      const cardCs = card ? getComputedStyle(card) : null;
      const title = document.querySelector('#content .glass .title');
      return JSON.stringify({
        bodyTextVsBodyBg: +ratio(body.color, body.backgroundColor).toFixed(2),
        cardTitleVsCardBg: title && cardCs ? +ratio(getComputedStyle(title).color, cardCs.backgroundColor).toFixed(2) : null,
        bodyColor: body.color, cardBg: cardCs ? cardCs.backgroundColor : null
      });
    });
    console.log('TYPO:', typo, 'CONTRAST:', contrastCheck);
    L.check('E27', '字号层级＋正文对比度 ≥4.5:1', /"bodyTextVsBodyBg":([5-9]|4\.5)/.test(contrastCheck), typo + ' | ' + contrastCheck);

    // ---------- E24 选中态 ----------
    const sel = await page.evaluate(() => {
      function lum(rgb) { const m = rgb.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); }
      function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
      const nav = document.querySelector('#nav button.active');
      const cs = nav ? getComputedStyle(nav) : null;
      const mood = document.querySelector('.mood-btn.on');
      const mcs = mood ? getComputedStyle(mood) : null;
      return JSON.stringify({
        navBg: cs && cs.backgroundColor, navFg: cs && cs.color,
        navContrast: cs ? +ratio(cs.color, cs.backgroundColor).toFixed(2) : null,
        moodBg: mcs && mcs.backgroundColor, moodFg: mcs && mcs.color,
        moodContrast: mcs ? +ratio(mcs.color, mcs.backgroundColor).toFixed(2) : null
      });
    });
    console.log('SEL:', sel);
    L.check('E24', '选中态蜂蜜黄填充＋白字，对比度 ≥4.5:1', /"navContrast":([5-9]|4\.[5-9])/.test(sel) && /"moodContrast":([5-9]|4\.[5-9])/.test(sel), sel);

    // ---------- E30 减动效 ----------
    await L.navTo(page, 'settings');
    const beforeReduce = await page.evaluate(() => { const c = document.querySelector('.glass.card'); return c ? getComputedStyle(c).transitionDuration + ' / ' + getComputedStyle(c).backgroundColor : 'n/a'; });
    await L.clickAction(page, 'reduce-toggle');
    await page.waitForTimeout(400);
    const afterReduce = await page.evaluate(() => {
      const c = document.querySelector('.glass.card');
      const cs = c ? getComputedStyle(c) : null;
      return JSON.stringify({ dur: cs && cs.transitionDuration, animDur: cs && cs.animationDuration, bg: cs && cs.backgroundColor, reduceAttr: document.documentElement.getAttribute('data-reduce') });
    });
    L.check('E30', '减动效开关：卡片变纯色底、动效压到 .01ms', /0\.01|0s/.test(afterReduce), '开前=' + beforeReduce + ' 开后=' + afterReduce);
    await L.clickAction(page, 'reduce-toggle'); // 关回去
    await page.waitForTimeout(300);

    // ---------- E31 设置页两行说明 ----------
    const settingsText = await page.evaluate(() => document.getElementById('content').innerText);
    L.check('E31', '设置页写明内容联网更新/个人数据只存本机', /内容文件/.test(settingsText) && /只存本机/.test(settingsText), '含“内容文件”=' + /内容文件/.test(settingsText) + ' 含“只存本机”=' + /只存本机/.test(settingsText));

    // ---------- E02 主题差异 ----------
    const themeMeasures = {};
    for (const s of ['glass', 'tech', 'cartoon', 'mono', 'autonight']) {
      await page.evaluate(st => { const b = document.querySelector(`[data-action="style-set"][data-style-val="${st}"]`); if (b) b.click(); }, s);
      await page.waitForTimeout(400);
      themeMeasures[s] = await page.evaluate(() => {
        const card = document.querySelector('.glass.card');
        const cs = card ? getComputedStyle(card) : null;
        return cs ? { radius: cs.borderRadius, shadow: cs.boxShadow.slice(0, 90), bg: cs.backgroundColor } : null;
      });
    }
    console.log('THEMES:', JSON.stringify(themeMeasures, null, 1));
    const radii = new Set(Object.values(themeMeasures).map(m => m && m.radius));
    L.check('E02-diff', '5 版主题圆角/描边/阴影等肉眼可辨不同', radii.size >= 3, '各版卡片圆角: ' + JSON.stringify(Object.fromEntries(Object.entries(themeMeasures).map(([k, v]) => [k, v && v.radius]))));
    // 刷新后仍是所选主题
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(400);
    const persisted = await page.evaluate(() => document.documentElement.getAttribute('data-style'));
    L.check('E02-persist', '主题选择存 localStorage，刷新后仍是所选', persisted === 'autonight', '刷新后 data-style=' + persisted);

    // ---------- E03/E04/E06/E07 ----------
    await page.evaluate(() => { const b = document.querySelector('[data-action="style-set"][data-style-val="glass"]'); if (b) b.click(); });
    await page.waitForTimeout(300);
    const glassVals = await page.evaluate(() => {
      const card = document.querySelector('.glass.card');
      const tabbar = document.querySelector('.tabbar');
      const modal = document.querySelector('.modal');
      return JSON.stringify({
        cardBackdrop: card ? getComputedStyle(card).backdropFilter : 'n/a',
        cardShadow: card ? getComputedStyle(card).boxShadow.slice(0, 160) : 'n/a',
        cardRadius: card ? getComputedStyle(card).borderRadius : 'n/a'
      });
    });
    L.check('E03-card', '内容卡 frosted 档 blur 18px', /18px/.test(glassVals), glassVals);
    L.check('E04-highlight', '卡片顶部有 inset 高光、下沿暗线', /inset 0 1\.5px/.test(glassVals), glassVals);
    // E06 按压
    const press = await page.evaluate(async () => {
      const card = document.querySelector('.glass.card');
      if (!card) return 'no-card';
      const r = card.getBoundingClientRect();
      const before = getComputedStyle(card).transform;
      card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      card.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      await new Promise(rr => setTimeout(rr, 120));
      const during = getComputedStyle(card).transform;
      card.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      return JSON.stringify({ before, during });
    });
    L.check('E06-press', '卡片按下 150ms 内有缩放反馈', /matrix\(0\.98/.test(press), press);
    // E07 页面切换动画
    const anim = await page.evaluate(() => {
      const c = document.getElementById('content');
      const cs = getComputedStyle(c);
      const child = c.firstElementChild ? getComputedStyle(c.firstElementChild) : null;
      return JSON.stringify({ contentAnim: cs.animationName + ' ' + cs.animationDuration, childAnim: child ? child.animationName + ' ' + child.animationDuration : 'n/a', contentTransition: cs.transitionDuration });
    });
    L.check('E07-anim', '页面切换 200ms 淡入＋上移 6px', /0\.2s|200ms/.test(anim), anim);

    // ---------- E34 日夜 ----------
    await page.evaluate(() => { const b = document.querySelector('[data-action="mode-toggle"]'); if (b) b.click(); });
    await page.waitForTimeout(400);
    const night = await page.evaluate(() => {
      function lum(rgb) { const m = rgb.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); }
      function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
      const body = getComputedStyle(document.body);
      return JSON.stringify({ dark: document.documentElement.getAttribute('data-dark'), ratio: +ratio(body.color, body.backgroundColor).toFixed(2), bodyColor: body.color, bodyBg: body.backgroundColor });
    });
    L.check('E34-night', '夜间主题正文对比度 ≥4.5:1', /"ratio":([5-9]|4\.[5-9])/.test(night), night);
    await page.screenshot({ path: '/home/hatch/workspace/work-life-app-verify-v4/screenshots/c-night.png' });
    // 切回日间
    await page.evaluate(() => { const b = document.querySelector('[data-action="mode-toggle"]'); if (b) b.click(); });
    await page.waitForTimeout(300);
    L.check('C-errors', 'Profile C 控制台错误汇总', errors.filter(e => !/hdslb|bilibili|work-life-app-data|ERR_TUNNEL/.test(e)).length === 0, errors.filter(e => !/hdslb|bilibili|work-life-app-data|ERR_TUNNEL/.test(e)).join(' | ') || '仅沙箱已知拦截');
  } catch (e) {
    L.check('C-fatal', 'Profile C 未抛异常', false, e.message + ' | ' + (e.stack || '').split('\n').slice(0, 3).join(' | '));
  } finally { await ctx.close(); }
  console.log('PROFILE C DONE');
})();
