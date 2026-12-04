const fs = require('fs');
const s = fs.readFileSync('/home/hatch/workspace/your_files/gong-zuo-sheng-huo-zhuan-shu-app/gong-zuo-sheng-huo-zhuan-shu-app.html', 'utf8');
function extract(name) {
  const i = s.indexOf('var ' + name + ' = [');
  const j = s.indexOf('];', i);
  return eval(s.slice(i + ('var ' + name + ' = ').length, j + 1));
}
const infos = extract('SEED_INFOS');
const videos = extract('SEED_VIDEOS');
const res = extract('SEED_RESOURCES');
console.log('SEED_INFOS total', infos.length);
const ci = {}; infos.forEach(x => ci[x.category] = (ci[x.category] || 0) + 1);
console.log(' infos by cat:', JSON.stringify(ci));
console.log('SEED_VIDEOS total', videos.length);
console.log('SEED_RESOURCES total', res.length);
const cr = {}; res.forEach(x => cr[x.category] = (cr[x.category] || 0) + 1);
console.log(' res by cat:', JSON.stringify(cr));
const cf = {}; res.forEach(x => cf[x.fmt] = (cf[x.fmt] || 0) + 1);
console.log(' res by fmt:', JSON.stringify(cf));
infos.forEach(x => { if (/2030/.test(x.note || '')) console.log('2030 in:', x.title, '| has 推算:', /推算/.test(x.note)); });
console.log('videos dup bv:', videos.length - new Set(videos.map(v => v.bv)).size);
console.log('videos missing cover:', videos.filter(v => !v.cover).length, 'missing dur:', videos.filter(v => !v.dur).length, 'missing p:', videos.filter(v => !v.p).length);
console.log('infos missing link:', infos.filter(x => !x.link).length, 'missing source:', infos.filter(x => !x.source).length);
console.log('res fmt Word:', res.filter(x => /Word/i.test(x.fmt)).length);
console.log('res note mentions Word版 0条:', res.filter(x => /Word/.test(x.note || '')).length);
// check page text for "0 条" claims
console.log('page has 暂无核实到的链接:', (s.match(/暂无核实到的链接/g) || []).length);
console.log('page has 0 条:', (s.match(/0 条/g) || []).length);
