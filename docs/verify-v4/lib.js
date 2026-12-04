// 工作生活专属 App 新版独立验证（只验证，不改 App）
// 用法：node verify.js [profileA|profileB|profileC|themes|mobile|static]
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

const HTML = 'file:///home/hatch/workspace/your_files/gong-zuo-sheng-huo-zhuan-shu-app/gong-zuo-sheng-huo-zhuan-shu-app.html';
const OUT = '/home/hatch/workspace/work-life-app-verify-v4';
const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const RESULTS = path.join(OUT, 'results.json');

let results = [];
try { results = JSON.parse(fs.readFileSync(RESULTS, 'utf8')); } catch (e) { results = []; }
function check(id, name, pass, evidence) {
  results.push({ id, name, pass: !!pass, evidence: String(evidence == null ? '' : evidence).slice(0, 600), at: new Date().toISOString() });
  console.log((pass ? 'PASS ' : 'FAIL ') + id + ' ' + name + ' :: ' + String(evidence).slice(0, 200));
  fs.writeFileSync(RESULTS, JSON.stringify(results, null, 2));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function newCtx(userDataDir, viewport) {
  const ctx = await chromium.launchPersistentContext(userDataDir, {
    executablePath: EXE, headless: true,
    viewport: viewport || { width: 1280, height: 800 },
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => errors.push('reqfail: ' + r.url().slice(0, 120)));
  return { ctx, page, errors };
}

async function goto(page, nav) {
  await page.goto(HTML, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  if (nav) {
    await page.click(`#nav [data-nav="${nav}"]`).catch(async () => {
      await page.click(`#tabbar [data-nav="${nav}"]`);
    });
    await page.waitForTimeout(350);
  }
}
async function clickAction(page, action, extra = '') {
  await page.click(`[data-action="${action}"]${extra}`);
  await page.waitForTimeout(300);
}
async function fillModal(page, fields) {
  for (const [name, val] of Object.entries(fields)) {
    const sel = `#mf-${name}`;
    await page.waitForSelector(sel, { timeout: 3000 });
    const tag = await page.evaluate(s => document.querySelector(s).tagName, sel);
    if (tag === 'SELECT') await page.selectOption(sel, val);
    else { await page.fill(sel, val); }
  }
}
async function submitModal(page) {
  await page.click('#mform button[type="submit"]');
  await page.waitForTimeout(350);
}
async function navTo(page, nav) {
  const overlayOpen = await page.evaluate(() => document.getElementById('overlay').classList.contains('open')).catch(() => false);
  if (overlayOpen) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
  const ok = await page.click(`#nav [data-nav="${nav}"]`, { timeout: 5000 }).then(() => true).catch(() => false);
  if (!ok) await page.click(`#tabbar [data-nav="${nav}"]`, { timeout: 5000 });
  await page.waitForTimeout(350);
}
async function expandMore(page) {
  // 首页“更多”折叠区：点开后再读摘要
  const opened = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('[data-action="fold-toggle"]')];
    const b = btns.find(x => /更多|展开|收起/.test(x.textContent));
    if (!b) return 'no-fold-btn';
    const wasOpen = b.getAttribute('aria-expanded') === 'true' || /收起/.test(b.textContent);
    if (!wasOpen) { b.click(); return 'opened'; }
    return 'already-open';
  });
  await page.waitForTimeout(300);
  return opened;
}
async function ls(page, expr) {
  return page.evaluate(expr);
}
function contrast(fg, bg) {
  const lum = c => {
    const m = c.match(/[\d.]+/g).map(Number);
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]);
  };
  const l1 = lum(fg), l2 = lum(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
const TODAY = '2026-12-04';
const TOMORROW = '2026-12-05';
const NEXT_MON = '2026-12-07';

module.exports = { chromium, fs, path, HTML, OUT, EXE, RESULTS, check, sleep, newCtx, goto, navTo, expandMore, clickAction, fillModal, submitModal, ls, contrast, TODAY, TOMORROW, NEXT_MON, results };
