#!/usr/bin/env node
/* plan.json(또는 일정 프로그램의 '백업' 내용)을 르뮤제 양식의 한글 일정표로 만든다.
 *
 *   node timetable.cjs plan.json 일정표.hwp [--png 미리보기.png] [--logo 로고.png | --no-logo]
 *
 * 결과 확장자가 .hwpx면 HWPX로 저장한다. 처음 한 번 @rhwp/core를 npm에서 받는다.
 */
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const RHWP = '0.9.3', FONT = '맑은 고딕';
const C = { ink: '#000000', red: '#ff0000', visit: '#ff6600', culture: '#008000', bar: '#3f3b3a', soft: '#efefef', line: '#d9d9d9', white: '#ffffff' };
const COLS = [6000, 5500, 5500, 4700, 26300, 6500];           // 합 54500 HWPUNIT ≈ 192mm
const die = m => { console.error(m); process.exit(1); };

async function engine() {
  const dir = path.join(os.homedir(), '.cache', 'iljeong-jjagi', RHWP), pkg = path.join(dir, 'node_modules/@rhwp/core');
  if (!fs.existsSync(path.join(pkg, 'rhwp_bg.wasm'))) {
    fs.mkdirSync(dir, { recursive: true });
    try { execFileSync('npm', ['install', '--silent', '--no-save', '--ignore-scripts', '--prefix', dir, '@rhwp/core@' + RHWP], { stdio: ['ignore', 'ignore', 'inherit'] }); }
    catch { die('@rhwp/core를 받지 못했습니다. npm 접속을 확인하세요'); }
  }
  globalThis.measureTextWidth = (f, t) => { const s = +(/([\d.]+)px/.exec(f) || [0, 12])[1]; return width(t) * s; };
  const m = await import(require('url').pathToFileURL(path.join(pkg, 'rhwp.js')));
  await m.default({ module_or_path: fs.readFileSync(path.join(pkg, 'rhwp_bg.wasm')) });
  return m;
}
const width = t => [...t].reduce((a, c) => a + (c.charCodeAt(0) > 0x2000 ? 1 : .55), 0);

/* 칸 너비에 맞춰 직접 줄을 나눈다. 자동 줄바꿈에 맡기면 시간 칸과 줄이 어긋난다 */
function wrap(t, max) {
  const out = []; let cur = '';
  for (let w of t.split(' ')) {
    if (cur && width(cur + ' ' + w) > max) { out.push(cur); cur = ''; }
    while (width(w) > max) { let n = w.length; while (width(w.slice(0, n)) > max) n--; out.push(w.slice(0, n)); w = w.slice(n); }
    cur = cur ? cur + ' ' + w : w;
  }
  return cur ? [...out, cur] : out;
}

const MEAL = [['b', '조', /조식|아침/, '호텔식'], ['l', '중', /중식|점심|오찬/, '현지식'], ['d', '석', /석식|저녁|만찬/, '현지식']];
const plainMeal = n => !n.replace(/\([^)]*\)|호텔|식사|조식|중식|석식|점심|저녁|오찬|아침|\s/g, '');

function dayRows(d, fs10) {
  const rows = [], max = (COLS[4] - 1000) / (fs10 * 100) - .3;
  const items = [...(d.items || [])].sort((a, b) => a.s < b.s ? -1 : 1);
  let region = '', via = '';
  items.forEach((x, i) => {
    if (x.sheet === false) return;
    let name = x.sheet || x.name;
    if (!x.sheet && x.type === 'meal' && plainMeal(x.name)) {
      if (!/조식|아침/.test(x.name)) return;                  // 점심·저녁은 식사 칸에만
      name = /체크아웃/.test(x.name) ? '호텔 조식 및 체크아웃' : '호텔 조식 후';
    }
    const cul = x.culture || /^문화탐방/.test(x.name);
    if (!x.sheet) name = name.replace(/^문화탐방:\s*/, '');
    const hot = ['expo', 'visit', 'learn'].includes(x.type);
    const tail = { ask: '협의 중', tbd: '예정' }[x.st];
    if (tail) name = /\)$/.test(name) ? name.slice(0, -1) + `, ${tail})` : `${name} (${tail})`;
    const color = cul ? C.culture : hot ? C.visit : C.ink, mark = cul ? '▶' : hot ? '▮' : '';
    const air = x.air ?? (x.type === 'move' && /공항|직항|입국|출국|귀국/.test(x.name));
    const r = x.region && x.region !== region ? region = x.region : '', v = x.via && x.via !== via ? via = x.via : '';
    [...wrap(mark + name, max), ...(x.note ? wrap(x.note, max) : [])].forEach((t, j) => rows.push({
      time: j ? '' : x.s, red: air, text: t, color, bold: false, region: j ? '' : r, via: j ? '' : v }));
  });
  if (!rows.length) rows.push({ time: '', text: '자유 일정', color: C.ink, region: '', via: '' });
  return rows;
}
function meals(d) {
  const m = d.meals || {};
  return MEAL.map(([k, l, re, dflt]) => {
    const x = (d.items || []).find(x => x.type === 'meal' && re.test(x.name));
    return `${l}:${m[k] ?? (x ? (/도시락/.test(x.name + (x.desc || '')) ? '도시락' : dflt) : '-')}`;
  });
}

function draw(m, p, logo, size, space) {
  const d = m.HwpDocument.createEmpty(); d.createBlankDocument();
  d.setPageDef(0, JSON.stringify({ ...JSON.parse(d.getPageDef(0)), marginLeft: 2500, marginRight: 2500, marginTop: 2400, marginBottom: 1800, marginHeader: 0, marginFooter: 0 }));
  const font = d.findOrCreateFontId(FONT);
  let para = 0;
  if (logo) {
    const h = 5200, w = Math.round(h * logo.w / logo.h);
    const pic = JSON.parse(d.insertPicture(0, 0, 0, '', logo.data, w, h, logo.w, logo.h, 'png', '로고'));
    d.setPictureProperties(0, pic.paraIdx, pic.controlIdx, JSON.stringify({ treatAsChar: true }));
    d.applyParaFormat(0, 0, JSON.stringify({ alignment: 'center' }));
    d.insertParagraph(0, 1); para = 1;
  }
  const N = p.days.length, [y, mo, da] = p.start.split('-').map(Number);
  const hotelName = i => i < N - 1 ? ((p.days[i].items || []).find(x => x.type === 'stay')?.place || p.days[i].hotel || p.hotel || '') : '';
  const plan = p.days.map((x, i) => ({ x, i, rows: dayRows(x, size / 100), hotel: hotelName(i) }));
  // 앞날 체크인한 호텔이 이어진다
  plan.forEach((q, i) => { if (i && i < N - 1 && !(q.x.items || []).some(x => x.type === 'stay') && !q.x.hotel) q.hotel = plan[i - 1].hotel; });
  let R = 1; plan.forEach(q => { q.r = R; R += q.hotel ? 2 : 1; }); const foot = R++;
  const made = JSON.parse(d.createTableEx(JSON.stringify({ sectionIdx: 0, paraIdx: para, charOffset: 0, rowCount: R, colCount: 6, treatAsChar: false, colWidths: COLS, rowHeights: Array(R).fill(300) })));
  const P = made.paraIdx, T = made.controlIdx;
  plan.forEach(q => { if (q.hotel) for (const c of [0, 1, 2, 3, 5]) d.mergeTableCells(0, P, T, q.r, c, q.r + 1, c); });
  d.mergeTableCells(0, P, T, foot, 0, foot, 5);
  d.setTableProperties(0, P, T, JSON.stringify({ pageBreak: 1, repeatHeader: true, horzAlign: 'Center' }));
  const idx = {}, dim = JSON.parse(d.getTableDimensions(0, P, T));
  for (let k = 0; k < dim.cellCount; k++) { const f = JSON.parse(d.getCellInfo(0, P, T, k)); idx[f.row + ',' + f.col] = k; }

  const B = (type, w, color) => ({ type, width: w, color }), thin = B(1, 0, C.line), none = B(0, 0, C.white), thick = B(1, 9, C.bar);
  function cell(r, c, lines, o = {}) {
    const k = idx[r + ',' + c];
    if (k === undefined) throw Error(`칸 없음 ${r},${c}`);
    lines.forEach((l, q) => {
      if (q) d.splitParagraphInCell(0, P, T, k, q - 1, d.getCellParagraphLength(0, P, T, k, q - 1));
      if (l.t) d.insertTextInCell(0, P, T, k, q, 0, l.t);
    });
    lines.forEach((l, q) => {
      d.applyCharFormatInCell(0, P, T, k, q, 0, l.t.length, JSON.stringify({ fontId: font, fontSize: l.size || size, bold: !!l.bold, textColor: l.color || C.ink }));
      d.applyParaFormatInCell(0, P, T, k, q, JSON.stringify({ alignment: o.left ? 'left' : 'center', lineSpacing: space, lineSpacingType: 'Percent' }));
    });
    d.setCellProperties(0, P, T, k, JSON.stringify({
      applyInnerMargin: true, paddingLeft: o.left ? 500 : 60, paddingRight: o.left ? 300 : 60, paddingTop: o.pad ?? 140, paddingBottom: o.pad ?? 140, verticalAlign: o.mid ? 1 : 0,
      ...(o.fill ? { fillType: 'solid', fillColor: o.fill, patternColor: o.fill, patternType: -1 } : {}),
      borderLeft: c ? thin : none, borderRight: c < 5 && !o.span ? thin : none, borderTop: o.top || none, borderBottom: o.bottom || none, isHeader: !!o.head }));
  }
  ['일자', '지역', '교통편', '시간', '일정', '식사'].forEach((t, c) => cell(0, c, [{ t, color: C.white, bold: c === 3 }], { fill: C.bar, mid: true, head: true }));
  for (const q of plan) {
    const dt = new Date(y, mo - 1, da + q.i), bottom = q.i < N - 1 ? thick : thin, L = f => q.rows.map(f);
    const top = q.i ? thick : none, side = { bottom, top };                 // 이웃 칸 테두리가 서로 덮어써서 양쪽에 같은 선을 준다
    cell(q.r, 0, [{ t: `Day ${q.i + 1}`, bold: true, color: C.bar }, { t: `${dt.getMonth() + 1}/${dt.getDate()}(${'일월화수목금토'[dt.getDay()]})` }], { ...side, mid: true });
    cell(q.r, 1, L(x => ({ t: x.region })), side);
    cell(q.r, 2, L(x => ({ t: x.via })), side);
    cell(q.r, 3, L(x => ({ t: x.time, color: x.red ? C.red : C.ink, bold: x.red })), side);
    cell(q.r, 4, L(x => ({ t: x.text, color: x.color })), { left: true, top, bottom: q.hotel ? none : bottom });
    cell(q.r, 5, meals(q.x).map(t => ({ t, color: '#082108', size: width(t) > 6 ? Math.round(size * .85) : size })), { ...side, mid: true });
    if (q.hotel) {
      const h = (p.hotels || []).find(x => x.name === q.hotel) || {}, max = (COLS[4] - 1000) / size - .3;
      const first = q.i === 0 || plan[q.i - 1].hotel !== q.hotel;
      const bf = /조식|아침/.test((p.days[q.i + 1]?.items || []).filter(x => x.type === 'meal').map(x => x.name).join()) ? ' (조식포함)' : '';
      const more = first ? [h.en, h.addr, h.tel && 'TEL ' + h.tel].filter(Boolean).flatMap(t => wrap(t, max)) : [];
      cell(q.r + 1, 4, [...wrap(`■ 호텔: ${q.hotel}${bf}`, max).map(t => ({ t, color: C.visit, bold: true })), ...more.map(t => ({ t }))], { left: true, fill: C.soft, bottom, mid: true });
    }
  }
  cell(foot, 0, [{ t: '※상기일정은 항공 및 현지 사정에 의해 변동될 수 있습니다※', color: C.white }], { fill: C.bar, mid: true, span: true });
  let bottom = 1;
  if (d.pageCount() === 1) { const b = JSON.parse(d.getTableBBox(0, P, T)), g = JSON.parse(d.getPageInfo(0)); bottom = (b.y + b.height) / g.height; }
  return { d, pages: d.pageCount(), bottom };
}

async function main() {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i < 0 ? null : a.splice(i, 2)[1]; };
  const png = opt('--png'), lf = opt('--logo'), ni = a.indexOf('--no-logo'); if (ni >= 0) a.splice(ni, 1);
  if (a.length !== 2 || !/\.hwpx?$/i.test(a[1])) die('사용법: node timetable.cjs plan.json 일정표.hwp [--png 미리보기.png] [--logo 로고.png | --no-logo]');
  let p; try { p = JSON.parse(fs.readFileSync(a[0], 'utf8')); } catch (e) { die('JSON을 읽지 못했습니다: ' + e.message); }
  if (!Array.isArray(p.days) || !p.days.length || !/^\d{4}-\d\d-\d\d$/.test(p.start)) die('start와 days가 필요합니다');
  let logo = null;
  if (ni < 0) { const b = fs.readFileSync(lf || path.join(__dirname, '../assets/logo.png')); if (b.readUInt32BE(0) !== 0x89504e47) die('로고는 PNG여야 합니다'); logo = { data: new Uint8Array(b), w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; }
  const m = await engine();
  // 한 쪽에 들어갈 때까지 줄 간격, 글자 크기 순으로 줄인다. 한글과의 오차를 감안해 아래 여백을 남긴다
  let r, used;
  for (const [s, l] of [[1000, 160], [1000, 145], [1000, 130], [950, 130], [900, 130], [900, 120], [850, 120]]) { r = draw(m, p, logo, s, l); used = [s, l]; if (r.pages === 1 && r.bottom < .955) break; }
  if (r.pages > 1) { r = draw(m, p, logo, 1000, 145); used = [1000, 145]; }
  fs.writeFileSync(a[1], /x$/i.test(a[1]) ? r.d.exportHwpx() : r.d.exportHwp());
  const back = new m.HwpDocument(new Uint8Array(fs.readFileSync(a[1])));   // 저장본을 다시 열어 확인
  console.log(`생성: ${path.resolve(a[1])} (${back.pageCount()}쪽, 글자 ${used[0] / 100}pt, 줄 간격 ${used[1]}%)`);
  if (back.pageCount() > 1) console.log('주의: 한 쪽에 들어가지 않아 여러 쪽이 되었습니다');
  if (png) {
    let pw; try { pw = require('playwright'); } catch { return console.log('playwright가 없어 미리보기는 건너뜁니다'); }
    const b = await pw.chromium.launch(), g = await b.newPage({ deviceScaleFactor: 2 });
    for (let i = 0; i < back.pageCount(); i++) { await g.setContent('<style>svg text{font-family:"Malgun Gothic","Noto Sans CJK KR","NanumGothic",sans-serif!important;font-variant-emoji:text}</style><body style="margin:0">' + back.renderPageSvg(i)); await (await g.$('svg')).screenshot({ path: i ? png.replace(/(\.png)?$/, `-${i + 1}.png`) : png }); }
    await b.close();
  }
}
main().catch(e => die('실패: ' + (e?.stack || e)));
