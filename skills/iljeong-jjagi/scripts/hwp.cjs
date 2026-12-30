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
const CORE = require('../assets/core.js');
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

const B = (type, w, color) => ({ type, width: w, color }), none = B(0, 0, C.white);
function blank(m) {
  const d = m.HwpDocument.createEmpty(); d.createBlankDocument();
  d.setPageDef(0, JSON.stringify({ ...JSON.parse(d.getPageDef(0)), marginLeft: 2500, marginRight: 2500, marginTop: 2400, marginBottom: 1800, marginHeader: 0, marginFooter: 0 }));
  return { d, font: d.findOrCreateFontId(FONT), para: 0 };
}
/* 본문 한 줄. 다음 내용이 들어갈 문단을 뒤에 하나 만든다 */
function textLine(c, t, o = {}) {
  if (t) c.d.insertText(0, c.para, 0, t);
  c.d.applyCharFormat(0, c.para, 0, t.length, JSON.stringify({ fontId: c.font, fontSize: o.size || 1000, bold: !!o.bold, textColor: o.color || C.ink }));
  c.d.applyParaFormat(0, c.para, JSON.stringify({ alignment: o.align || 'left', lineSpacing: o.space || 160, lineSpacingType: 'Percent' }));
  c.d.insertParagraph(0, c.para + 1); c.para++;
}
function addLogo(c, logo) {
  if (!logo) return;
  const h = 5200, w = Math.round(h * logo.w / logo.h), pic = JSON.parse(c.d.insertPicture(0, c.para, 0, '', logo.data, w, h, logo.w, logo.h, 'png', '로고'));
  c.d.setPictureProperties(0, pic.paraIdx, pic.controlIdx, JSON.stringify({ treatAsChar: true }));
  c.d.applyParaFormat(0, c.para, JSON.stringify({ alignment: 'center' }));
  c.d.insertParagraph(0, c.para + 1); c.para++;
}
/* 표를 만들고 칸 쓰기 함수를 돌려준다. lines의 각 줄은 {t,size,bold,color} 또는 {seg:[그 묶음]} */
function table(c, widths, rows, merges, size, space, align = 'Center') {
  const d = c.d, made = JSON.parse(d.createTableEx(JSON.stringify({ sectionIdx: 0, paraIdx: c.para, charOffset: 0, rowCount: rows, colCount: widths.length, treatAsChar: false, colWidths: widths, rowHeights: Array(rows).fill(300) })));
  const P = made.paraIdx, T = made.controlIdx, idx = {};
  merges.forEach(x => d.mergeTableCells(0, P, T, ...x));
  d.setTableProperties(0, P, T, JSON.stringify({ pageBreak: 1, repeatHeader: true, horzAlign: align }));
  const n = JSON.parse(d.getTableDimensions(0, P, T)).cellCount;
  for (let k = 0; k < n; k++) { const f = JSON.parse(d.getCellInfo(0, P, T, k)); idx[f.row + ',' + f.col] = k; }
  const cell = (r, col, lines, o = {}) => {
    const k = idx[r + ',' + col];
    if (k === undefined) throw Error(`칸 없음 ${r},${col}`);
    const L = lines.map(l => l.seg || [l]), txt = L.map(g => g.map(x => x.t).join(''));
    txt.forEach((t, q) => { if (q) d.splitParagraphInCell(0, P, T, k, q - 1, d.getCellParagraphLength(0, P, T, k, q - 1)); if (t) d.insertTextInCell(0, P, T, k, q, 0, t); });
    L.forEach((g, q) => {
      let at = 0;
      for (const x of g) { d.applyCharFormatInCell(0, P, T, k, q, at, at + x.t.length, JSON.stringify({ fontId: c.font, fontSize: x.size || size, bold: !!x.bold, textColor: x.color || C.ink })); at += x.t.length; }
      d.applyParaFormatInCell(0, P, T, k, q, JSON.stringify({ alignment: o.left ? 'left' : 'center', lineSpacing: o.space || space, lineSpacingType: 'Percent' }));
    });
    d.setCellProperties(0, P, T, k, JSON.stringify({
      applyInnerMargin: true, paddingLeft: o.left ? 500 : 60, paddingRight: o.left ? 300 : 60, paddingTop: o.pad ?? 140, paddingBottom: o.pad ?? 140, verticalAlign: o.mid ? 1 : 0,
      ...(o.height ? { height: o.height } : {}),
      ...(o.fill ? { fillType: 'solid', fillColor: o.fill, patternColor: o.fill, patternType: -1 } : {}),
      borderLeft: o.l || none, borderRight: o.r || none, borderTop: o.top || none, borderBottom: o.bottom || none, isHeader: !!o.head }));
  };
  return { cell, P, T, end: () => { const b = JSON.parse(d.getTableBBox(0, P, T)), g = JSON.parse(d.getPageInfo(0)); return (b.y + b.height) / g.height; } };
}

/* 견적서 1쪽 */
function drawQuote(c, p, co, stamp, logo) {
  const d = c.d, q = CORE.quoteDoc(p, co), G = '#b8dccf', W = [6700, 25600, 9200, 13000], line = B(1, 1, '#bfbfbf'), date = q.date || new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
  addLogo(c, logo); textLine(c, ''); textLine(c, '견적서', { size: 2000, bold: true, align: 'center' }); textLine(c, '');
  if (co.rows?.length) {
    const t = table(c, [8000, 21000], co.rows.length, [], 1000, 130, 'Right');
    co.rows.forEach((r, i) => { t.cell(i, 0, [{ t: r[0] }], { left: true, mid: true, height: 1950 }); t.cell(i, 1, [{ t: r[1] }], { left: true, mid: true, height: 1950 }); });
    c.para = t.P + 1;
    if (stamp) {
      const b = JSON.parse(d.getTableBBox(0, t.P, t.T)), h = 4300, U = 75, row = b.height / co.rows.length, k = Math.max(0, co.rows.findIndex(r => /대표/.test(r[0])));
      const at = b.x + b.width * 8 / 29 + 6.5 + width(co.rows[k][1]) * 13.4;
      const s = JSON.parse(d.insertPicture(0, 0, 0, '', stamp.data, Math.round(h * stamp.w / stamp.h), h, stamp.w, stamp.h, 'png', '도장'));
      d.setPictureProperties(0, s.paraIdx, s.controlIdx, JSON.stringify({ treatAsChar: false, textWrap: 'InFrontOfText', vertRelTo: 'Paper', horzRelTo: 'Paper', vertAlign: 'Top', horzAlign: 'Left', horzOffset: Math.round((at - 45) * U), vertOffset: Math.round((b.y + row * (k + .5)) * U - h / 2) }));
    }
  }
  textLine(c, `발송일 : ${date.replaceAll('-', '.')}  `, { align: 'right', color: '#5b3a1e' });
  const rows = 7, t = table(c, W, rows, [2, 3, 4, 5, 6].map(r => [r, 1, r, 3]), 1000, 150);
  const head = (r, col, x) => t.cell(r, col, [{ t: x, bold: true }], { fill: G, mid: true, top: line, bottom: line });
  const max = (n) => n / 1000 - 1, body = (r, L, o = {}) => t.cell(r, 1, L, { left: true, mid: true, top: line, bottom: line, r: line, height: Math.max(3400, L.length * 10 * (o.space || 150) + 900), ...o });
  head(0, 0, '수    신'); head(0, 2, '발    신'); head(1, 0, '기    간'); head(1, 2, '인원 및 객실');
  body(0, [{ t: q.to }]); t.cell(0, 3, wrap(q.from, max(W[3])).map(t => ({ t })), { left: true, mid: true, top: line, bottom: line, r: line });
  body(1, [{ t: q.period }]); t.cell(1, 3, q.rooms.map(x => ({ t: '√ ' + x })), { left: true, mid: true, top: line, bottom: line, r: line, space: 130 });
  const full = max(W[1] + W[2] + W[3]), many = (L, mark) => L.flatMap(x => x.split('\n').flatMap((y, i) => wrap(y, full - 2).map((z, j) => ({ t: (i || j ? '   ' : mark) + z }))));
  head(2, 0, '사업명'); body(2, wrap(q.project, full).map(t => ({ t })));
  head(3, 0, '여행 경비'); body(3, [{ seg: [{ t: q.head, bold: true }, { t: q.cost, bold: true, color: C.red }] }]);
  head(4, 0, '포함사항'); body(4, many(q.include, '◐ '), { space: 190 });
  head(5, 0, '불포함사항'); body(5, wrap(q.exclude, full).map(t => ({ t })));
  head(6, 0, '비고사항'); body(6, many(q.notes, '* '), { space: 190 });
  c.para = t.P + 1;
  textLine(c, '☞ 상기 일정은 항공 및 현지 사정에 의해 변동될 수도 있습니다.', { size: 900 });
}

/* 일정표. 견적서 뒤에 이어 붙일 때는 로고를 뺀다 */
function drawTable(c, p, logo, size, space) {
  const d = c.d;
  addLogo(c, logo);
  const N = p.days.length, [y, mo, da] = p.start.split('-').map(Number);
  const hotelName = i => i < N - 1 ? ((p.days[i].items || []).find(x => x.type === 'stay')?.place || p.days[i].hotel || p.hotel || '') : '';
  const plan = p.days.map((x, i) => ({ x, i, rows: dayRows(x, size / 100), hotel: hotelName(i) }));
  // 앞날 체크인한 호텔이 이어진다
  plan.forEach((q, i) => { if (i && i < N - 1 && !(q.x.items || []).some(x => x.type === 'stay') && !q.x.hotel) q.hotel = plan[i - 1].hotel; });
  let R = 1; plan.forEach(q => { q.r = R; R += q.hotel ? 2 : 1; }); const foot = R++;
  const thin = B(1, 0, C.line), thick = B(1, 9, C.bar), merges = plan.filter(q => q.hotel).flatMap(q => [0, 1, 2, 3, 5].map(x => [q.r, x, q.r + 1, x]));
  const t = table(c, COLS, R, [...merges, [foot, 0, foot, 5]], size, space);
  const cell = (r, col, L, o = {}) => t.cell(r, col, L, { l: col ? thin : none, r: col < 5 && !o.span ? thin : none, ...o });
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
  return t;
}
/* 한 쪽에 들어갈 때까지 줄 간격, 글자 크기 순으로 줄인다. 한글과의 오차를 감안해 아래 여백을 남긴다 */
function fit(m, p, logo) {
  for (const [s, l] of [[1000, 160], [1000, 145], [1000, 130], [950, 130], [900, 130], [900, 120], [850, 120]]) {
    const c = blank(m), t = drawTable(c, p, logo, s, l);
    if (c.d.pageCount() === 1 && t.end() < .955) return [s, l];
  }
  return [1000, 145];
}

async function main() {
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
  const m = await engine(), c = blank(m); let used = null;
  if (quote) drawQuote(c, p, co, stamp, logo);
  if (doc !== '견적서') {
    if (quote) { c.d.applyParaFormat(0, c.para, JSON.stringify({ pageBreakBefore: true })); }
    used = fit(m, p, quote ? null : logo); const t = drawTable(c, p, quote ? null : logo, ...used);
    if (quote) for (let i = t.P + 1; i < c.d.getParagraphCount(0); i++) c.d.applyParaFormat(0, i, JSON.stringify({ pageBreakBefore: false }));   // 표 뒤 문단이 쪽 나눔을 물려받아 빈 쪽이 생긴다
  }
  fs.writeFileSync(a[1], /x$/i.test(a[1]) ? c.d.exportHwpx() : c.d.exportHwp());
  const back = new m.HwpDocument(new Uint8Array(fs.readFileSync(a[1])));   // 저장본을 다시 열어 확인
  console.log(`생성: ${path.resolve(a[1])} (${doc}, ${back.pageCount()}쪽${used ? `, 일정표 글자 ${used[0] / 100}pt 줄 간격 ${used[1]}%` : ''})`);
  if (quote) { const x = CORE.price(p); console.log(`견적가 1인 ${x.per.toLocaleString()}원, 전체 ${x.total.toLocaleString()}원 (원가 ${Math.round(x.cost).toLocaleString()}원, 마진 ${p.quote?.margin || 0}%)`); }
  if (back.pageCount() > (doc === '모두' ? 2 : 1)) console.log('주의: 예상보다 쪽수가 많습니다. 미리보기를 확인하세요');
  if (png) {
    let pw; try { pw = require('playwright'); } catch { return console.log('playwright가 없어 미리보기는 건너뜁니다'); }
    const b = await pw.chromium.launch(), g = await b.newPage({ deviceScaleFactor: 2 });
    for (let i = 0; i < back.pageCount(); i++) { await g.setContent('<style>svg text{font-family:"Malgun Gothic","Noto Sans CJK KR","NanumGothic",sans-serif!important;font-variant-emoji:text}</style><body style="margin:0">' + back.renderPageSvg(i)); await (await g.$('svg')).screenshot({ path: i ? png.replace(/(\.png)?$/, `-${i + 1}.png`) : png }); }
    await b.close();
  }
}
main().catch(e => die('실패: ' + (e?.stack || e)));
