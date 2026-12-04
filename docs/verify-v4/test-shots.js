// 5 版主题截图：1280 宽桌面截图 → PIL 缩到 810 宽 JPEG q78
const L = require('./lib.js');
const fs = require('fs');
const { execSync } = require('child_process');
(async () => {
  const { ctx, page } = await L.newCtx('/tmp/verify-v4-prof-T', { width: 1280, height: 1000 });
  try {
    await L.goto(page);
    const names = { glass: '玻璃', tech: '科技', cartoon: '卡通', mono: '简约黑白', autonight: '日夜' };
    for (const s of ['glass', 'tech', 'cartoon', 'mono', 'autonight']) {
      await L.navTo(page, 'settings');
      await page.evaluate(st => { const b = document.querySelector(`[data-action="style-set"][data-style-val="${st}"]`); if (b) b.click(); }, s);
      await page.waitForTimeout(500);
      await L.navTo(page, 'home');
      await page.waitForTimeout(300);
      const tmp = `/tmp/verify-v4-prof-T/shot-${s}.png`;
      const out = `/home/hatch/workspace/work-life-app-verify-v4/screenshots/theme-${s}-${names[s]}.jpg`;
      await page.screenshot({ path: tmp });
      execSync(`python3 -c "from PIL import Image; im=Image.open('${tmp}'); w,h=im.size; im2=im.resize((810,int(h*810/w)), Image.LANCZOS); im2.save('${out}','JPEG',quality=78)"`);
      const sz = fs.statSync(out).size;
      const dims = execSync(`python3 -c "from PIL import Image; print(Image.open('${out}').size)"`).toString().trim();
      console.log('THEME-SHOT', s, names[s], dims, Math.round(sz / 1024) + 'KB');
      L.check('SHOT-' + s, '主题截图 ' + names[s] + '（810 宽 JPEG q78）', sz > 10000 && dims.startsWith('(810,'), out + ' ' + dims + ' ' + Math.round(sz / 1024) + 'KB');
    }
  } catch (e) {
    L.check('T-fatal', '主题截图未抛异常', false, e.message);
  } finally { await ctx.close(); }
  console.log('THEME SHOTS DONE');
})();
