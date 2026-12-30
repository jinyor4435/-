#!/usr/bin/env node
/* plan.json(또는 일정 프로그램의 '백업' 내용)을 르뮤제 양식의 한글 견적서·일정표로 만든다.
 *
 *   node hwp.cjs plan.json 결과.hwp [--doc 모두|견적서|일정표] [--plan B] [--png 미리보기.png]
 *                                   [--logo 로고.png | --no-logo] [--no-stamp]
 *
 * 기본은 견적서와 일정표를 한 파일에 담는다. --plan은 비교안(alts)의 이름 앞글자다.
 * 회사 정보와 도장은 private/company.json, private/stamp.png에서 읽는다.
 * 결과 확장자가 .hwpx면 HWPX로 저장한다. 처음 한 번 @rhwp/core를 npm에서 받는다.
 */
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const CORE = require('../assets/core.js'), HWPDOC = require('../assets/hwpdoc.js');
const RHWP = '0.9.3';
const die = m => { console.error(m); process.exit(1); };

async function engine(only) {
  const dir = path.join(os.homedir(), '.cache', 'iljeong-jjagi', RHWP), pkg = path.join(dir, 'node_modules/@rhwp/core');
  if (!fs.existsSync(path.join(pkg, 'rhwp_bg.wasm'))) {
    fs.mkdirSync(dir, { recursive: true });
    try { execFileSync('npm', ['install', '--silent', '--no-save', '--ignore-scripts', '--prefix', dir, '@rhwp/core@' + RHWP], { stdio: ['ignore', 'ignore', 'inherit'] }); }
    catch { die('@rhwp/core를 받지 못했습니다. npm 접속을 확인하세요'); }
  }
  if (only) return pkg;
  const m = await import(require('url').pathToFileURL(path.join(pkg, 'rhwp.js')));
  await m.default({ module_or_path: fs.readFileSync(path.join(pkg, 'rhwp_bg.wasm')) });
  return m;
}
async function main() {
  if (process.argv[2] === '--engine') return console.log(await engine(true));   // build.py --hwp가 쓴다
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i < 0 ? null : a.splice(i, 2)[1]; }, flag = k => { const i = a.indexOf(k); return i >= 0 && !!a.splice(i, 1); };
  const png = opt('--png'), lf = opt('--logo'), doc = opt('--doc') || '모두', pick = opt('--plan'), noLogo = flag('--no-logo'), noStamp = flag('--no-stamp');
  if (a.length !== 2 || !/\.hwpx?$/i.test(a[1]) || !['모두', '견적서', '일정표'].includes(doc)) die('사용법: node hwp.cjs plan.json 결과.hwp [--doc 모두|견적서|일정표] [--plan B] [--png 미리보기.png] [--logo 로고.png | --no-logo] [--no-stamp]');
  let p; try { p = JSON.parse(fs.readFileSync(a[0], 'utf8')); } catch (e) { die('JSON을 읽지 못했습니다: ' + e.message); }
  if (!Array.isArray(p.days) || !p.days.length || !/^\d{4}-\d\d-\d\d$/.test(p.start)) die('start와 days가 필요합니다');
  if (pick) { const i = (p.alts || []).findIndex(x => x.label.startsWith(pick)); if (i >= 0) p = CORE.applyAlt(p, p.alts[i], i).t; else if (!(p.label || '').startsWith(pick)) die(`비교안 '${pick}'이 없습니다: ${[p.label, ...(p.alts || []).map(x => x.label)].filter(Boolean).join(', ')}`); }
  const load = f => { const b = fs.readFileSync(f); if (b.readUInt32BE(0) !== 0x89504e47) die('그림은 PNG여야 합니다: ' + f); return { data: new Uint8Array(b), w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
  const priv = path.join(__dirname, '../private'), has = f => fs.existsSync(path.join(priv, f)), quote = doc !== '일정표';
  const logo = noLogo ? null : load(lf || path.join(__dirname, '../assets/logo.png'));
  if (quote && !(p.budget || []).length) die('견적서에는 budget이 필요합니다');
  if (quote && !has('company.json')) console.log('주의: private/company.json이 없어 회사 정보를 비웠습니다');
  const co = has('company.json') ? JSON.parse(fs.readFileSync(path.join(priv, 'company.json'), 'utf8')) : {}, stamp = noStamp || lf || noLogo || !has('stamp.png') ? null : load(path.join(priv, 'stamp.png'));
  const { bytes, pages, used, svg } = HWPDOC.make(await engine(), p, { doc, co, stamp, logo, hwpx: /x$/i.test(a[1]) });
  fs.writeFileSync(a[1], bytes);
  console.log(`생성: ${path.resolve(a[1])} (${doc}, ${pages}쪽${used ? `, 일정표 글자 ${used[0] / 100}pt 줄 간격 ${used[1]}%` : ''})`);
  if (quote) { const x = CORE.price(p); console.log(`견적가 1인 ${x.per.toLocaleString()}원, 전체 ${x.total.toLocaleString()}원 (원가 ${Math.round(x.cost).toLocaleString()}원, 마진 ${p.quote?.margin || 0}%)`); }
  if (pages > (doc === '모두' ? 2 : 1)) console.log('주의: 예상보다 쪽수가 많습니다. 미리보기를 확인하세요');
  if (png) {
    let pw; try { pw = require('playwright'); } catch { return console.log('playwright가 없어 미리보기는 건너뜁니다'); }
    const b = await pw.chromium.launch(), g = await b.newPage({ deviceScaleFactor: 2 });
    for (let i = 0; i < pages; i++) { await g.setContent('<body style="margin:0">' + svg(i)); await (await g.$('svg')).screenshot({ path: i ? png.replace(/(\.png)?$/, `-${i + 1}.png`) : png }); }
    await b.close();
  }
}
main().catch(e => die('실패: ' + (e?.stack || e)));
