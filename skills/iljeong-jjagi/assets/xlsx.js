/* 르뮤제 양식의 산출내역서(엑셀)를 만든다. 화면(브라우저)과 scripts/xlsx.cjs(node)가 함께 쓴다.
 * 소계와 총계는 엑셀 수식이고, 총액은 견적서 금액(CORE.price)과 같다. */
const XLSXDOC = (CORE => {
/* [키, 이름, 소계 이름, 개인경비 여부, 예산 항목 이름으로 고르는 규칙]. 위에서부터 먼저 맞는 곳에 넣는다 */
const CATS = [
  ['staff', '인솔자 \n제반비용', '인솔자 제반비용', 0, /^인솔자/],
  ['ins', '', '', 0, /보험/],
  ['air', '항공', '항공', 1, /항공/],
  ['meal', '식사', '식사', 1, /조식|중식|석식|점심|저녁|식사|식비|도시락/],
  ['hotel', '호텔', '호텔', 1, /호텔|숙박|객실|숙소/],
  ['visit', '기관 섭외비', '섭외비', 0, /섭외|교류|회의실|기관|통역 장비/],
  ['labor', '인건비', '인건비', 0, /가이드|안내원|통역|봉사료|인건비/],
  ['bus', '차량비', '차량비', 0, /버스|차량|전철|교통|철도|택시/],
  ['entry', '입장료', '입장료', 1, /입장|체험|카페|뮤지엄|박물관|미술관|관람|투어|견학/],
  ['etc', '기타', '기타', 0, /./]];
const ORDER = ['air', 'hotel', 'meal', 'entry', 'bus', 'visit', 'staff', 'labor', 'etc'], NONE = /^(-|개별|자유식|불포함|기내식)?$/;
const won = v => Math.round(v).toLocaleString('ko-KR');

/* 화면 미리보기와 엑셀이 함께 쓰는 내용 */
function sheet(t, co = {}) {
  const q = CORE.quoteDoc(t, co), P = CORE.price(t), n = t.people, r = CORE.rooms(t), G = Object.fromEntries(ORDER.map(k => [k, []]));
  for (const b of t.budget.filter(b => b.on !== false && b.price > 0 && b.qty > 0)) {
    let k = b.cat || CATS.find(c => c[4].test(b.name))[0]; if (!G[k]) k = 'etc';
    const krw = b.cur === 'KRW', unit = krw ? b.price : Math.round(b.price * t.rate / 10) * 10, f = b.per === 'p' ? n : b.per === 'r' ? r : 1;
    const note = [b.per === 'r' && `2인1실 기준 ${r}실${n % 2 ? ' (1인실 1실 포함)' : ''}`, !krw && `현지 ${won(b.price)}${t.currency?.name || b.cur}`].filter(Boolean).join(', ');
    const row = (name, e) => G[k].push({ unit, e, f, sum: unit * e * f, name, note });
    const M = [['l', '중식', /중식|점심|오찬/], ['d', '석식', /석식|저녁|만찬/]].find(x => x[2].test(b.name));
    const days = M && b.per === 'p' ? t.days.flatMap((d, i) => (d.meals?.[M[0]] != null ? !NONE.test(d.meals[M[0]]) : (d.items || []).some(x => x.type === 'meal' && M[2].test(x.name))) ? [i + 1] : []) : [];
    if (days.length && days.length === +b.qty) days.forEach(d => row(`${d}일차 ${M[1]}`, 1)); else row(b.name.replace(/, 2인 1실(?=\))/, ''), +b.qty);
  }
  /* 예비비, 마진, 올림을 모아 견적 총액에 맞춘다 */
  const rest = P.total - Object.values(G).flat().reduce((s, x) => s + x.sum, 0);
  if (Math.abs(rest) >= 1) G.etc.push({ unit: rest, e: 1, f: 1, sum: rest, name: rest > 0 ? '여행 진행 수수료' : '금액 조정', note: '', fee: true });
  const secs = ORDER.filter(k => G[k].length).map(k => { const c = CATS.find(c => c[0] === k); return { key: k, name: c[1], sub: c[2], own: !!c[3], rows: G[k], sum: G[k].reduce((s, x) => s + x.sum, 0) }; });
  const terms = (co.terms || '').replace(/^\(|\)$/g, '').replace(/^특별약관 적용:\s*/, '');
  const notes = [`현지 상황에 따라 일정이 다소 변경될 수 있습니다. (연수기간: ${q.period})`, `불포함사항: ${q.exclude}`, terms && `취소 특별약관: ${terms}`, !t.quote?.confirmed && `단가 확정 전의 추정 금액입니다.${t.budget.some(b => b.on !== false && b.cur !== 'KRW') ? ` (${t.currency?.unit > 1 ? t.currency.unit : 1}${t.currency?.name || ''}=${won(t.rate * (t.currency?.unit || 1))}원 기준)` : ''}`].filter(Boolean).map((x, i) => `${i + 1}. ${x}`);
  return { to: q.to, from: (co.rows || []).find(x => /업체명|상호/.test(x[0]))?.[1] || q.from, people: n, title: `${q.project}\n${won(P.total)}원(VAT${t.quote?.vat || '포함'})`, secs, total: P.total, per: P.per, rest, notes };
}

const X = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/* 서식 목록: 같은 서식은 한 번만 적는다 */
function styles() {
  const uniq = () => { const L = []; return { L, id: x => { let i = L.indexOf(x); return i < 0 ? L.push(x) - 1 : i; } }; };
  const F = uniq(), I = uniq(), D = uniq(), C = uniq();
  const id = (o = {}) => {
    const f = F.id(`<font>${o.b ? '<b/>' : ''}<sz val="${o.sz || 13}"/><color rgb="FF${o.color || '000000'}"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font>`);
    const l = o.fill ? 2 + I.id(`<fill><patternFill patternType="solid"><fgColor rgb="FF${o.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const [L, R, T, B] = o.bd || [0, 0, 0, 0], e = (n, s) => s ? `<${n} style="${s}"><color auto="1"/></${n}>` : `<${n}/>`;
    const d = D.id(`<border>${e('left', L)}${e('right', R)}${e('top', T)}${e('bottom', B)}<diagonal/></border>`);
    return C.id(`<xf numFmtId="${o.nf || 0}" fontId="${f}" fillId="${l}" borderId="${d}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${o.al || 'center'}" vertical="center"${o.wrap ? ' wrapText="1"' : ''}/></xf>`);
  };
  id();
  const list = (n, L, pre = '') => `<${n} count="${L.length + (pre ? 2 : 0)}">${pre}${L.join('')}</${n}>`;
  return { id, xml: () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${list('fonts', F.L)}${list('fills', I.L, '<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>')}${list('borders', D.L)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${list('cellXfs', C.L)}<cellStyles count="1"><cellStyle name="표준" xfId="0" builtinId="0"/></cellStyles></styleSheet>` };
}

function sheetXml(S, st, tab) {
  const R = new Map(), H = {}, merges = [], t = 'thin', m = 'medium', K = 'BCDEFGHI';
  const put = (c, r, v, o) => { if (!R.has(r)) R.set(r, {}); R.get(r)[c] = [v, st.id(o)]; };
  const span = (a, b, r1, r2, v, o) => {      // 합친 칸도 테두리가 끊기지 않게 모든 칸에 서식을 준다
    const [L, Rt, T, B] = o.bd || [0, 0, 0, 0], x1 = K.indexOf(a), x2 = K.indexOf(b);
    for (let r = r1; r <= r2; r++) for (let x = x1; x <= x2; x++) put(K[x], r, r === r1 && x === x1 ? v : null, { ...o, bd: [x === x1 ? L : 0, x === x2 ? Rt : 0, r === r1 ? T : 0, r === r2 ? B : 0] });
    if (r1 !== r2 || a !== b) merges.push(`${a}${r1}:${b}${r2}`);
  };
  H[1] = 6; for (let r = 2; r <= 5; r++) H[r] = 20; H[6] = 29.25; H[7] = 6.75; H[8] = 4.5;
  [...K].forEach(c => { put(c, 2, null, { bd: [0, 0, m, 0] }); put(c, 8, null, { bd: [0, 0, 0, 'double'] }); });
  [['수신:', S.to], ['발신:', S.from], ['인원:', S.people]].forEach(([a, v], i) => { span('B', 'C', 9 + i, 9 + i, a, { al: 'left', bd: [0, 0, 0, m] }); span('D', 'G', 9 + i, 9 + i, v, { al: i < 2 ? 'left' : 'right', bd: [0, 0, 0, m] }); H[9 + i] = 30; });
  span('H', 'I', 9, 11, S.title, { b: 1, sz: 16, wrap: 1 }); H[12] = 30;
  const hd = { b: 1, sz: 14, fill: 'D0CECE' }; let r = 13; H[r] = 30;
  span('B', 'C', r, r, '항 목 ', { ...hd, bd: [m, t, m, m] });
  [['D', '단 가'], ['E', '박수/횟수'], ['F', '수량/인원'], ['G', '합 계 '], ['H', '항목'], ['I', '비고']].forEach(([c, v]) => put(c, r, v, { ...hd, bd: [t, c === 'I' ? m : t, m, m] }));
  r++; const sums = [], groups = [];
  S.secs.forEach(s => {
    const a = r, z = r + s.rows.length - 1, last = z + (s.own ? 2 : 1);
    if (groups.at(-1)?.own !== s.own) groups.push({ own: s.own, a }); groups.at(-1).z = last;
    s.rows.forEach((x, i) => {
      const top = i ? t : m; H[r] = Math.max(30, 18 * x.name.split('\n').length + 12);
      put('D', r, x.unit, { nf: 41, al: 'right', bd: [t, t, top, t] }); put('E', r, x.e, { bd: [t, t, top, t] }); put('F', r, x.f, { bd: [t, t, top, t] });
      put('G', r, { f: `D${r}*E${r}*F${r}`, v: x.sum }, { nf: 41, al: 'right', bd: [t, t, top, t] });
      put('H', r, x.name, { wrap: 1, bd: [t, t, top, t] }); put('I', r, x.note || null, { wrap: 1, bd: [t, m, top, t] }); r++;
    });
    const sub = (name, f, v, fill, bot) => { H[r] = 30; span('D', 'F', r, r, name, { b: 1, fill, bd: [t, t, t, bot] }); put('G', r, { f, v }, { b: 1, nf: 41, al: 'right', fill, bd: [t, t, t, bot] }); put('H', r, null, { bd: [t, t, t, bot] }); put('I', r, null, { bd: [t, m, t, bot] }); r++; };
    if (s.own) sub(`${s.sub} 1인 금액`, `G${r + 1}/$D$11`, s.sum / S.people, 'E2F0D9', t);
    sums.push(`G${r}`); sub(`${s.sub} 총 합계 금액`, `SUM(G${a}:G${z})`, s.sum, 'A8D08F', m);
    span('C', 'C', a, last, s.name, { wrap: 1, bd: [t, t, m, m] });
  });
  groups.forEach(g => span('B', 'B', g.a, g.z, g.own ? '개\n인\n경\n비' : '공\n동\n경\n비', { b: 1, sz: 14, wrap: 1, fill: 'F2F2F2', bd: [m, t, m, m] }));
  const y = { b: 1, sz: 14, fill: 'FFF7CC' }; H[r] = 30;
  span('B', 'C', r, r, 'Total(KRW)', { b: 1, al: 'left', bd: [m, t, m, m] }); span('D', 'F', r, r, '총 합계', { ...y, bd: [t, t, m, m] });
  put('G', r, { f: sums.join('+'), v: S.total }, { ...y, nf: 41, al: 'right', bd: [t, t, m, m] }); put('H', r, '1인 금액', { ...y, bd: [t, t, m, m] }); put('I', r, { f: `G${r}/$D$11`, v: S.per }, { ...y, nf: 3, bd: [t, m, m, m] });
  r++; H[r] = 24; put('B', r, '※비고사항※', { b: 1, color: '0000FF' }); r++;
  H[r] = 21 * S.notes.length + 24; span('B', 'I', r, r, S.notes.join('\n'), { al: 'left', wrap: 1, bd: [m, m, m, m] });
  const val = ([v, s], ref) => v == null ? `<c r="${ref}" s="${s}"/>` : typeof v === 'object' ? `<c r="${ref}" s="${s}"><f>${v.f}</f><v>${v.v}</v></c>` : typeof v === 'number' ? `<c r="${ref}" s="${s}"><v>${v}</v></c>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
  const W = [2.125, 18, 23.25, 13.875, 12.375, 11.25, 18.75, 53, 46.75];
  return { end: r, xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><tabColor rgb="FFDAE3F3"/><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="B1:I${r}"/><sheetViews><sheetView showGridLines="0"${tab ? '' : ' tabSelected="1"'} zoomScale="70" zoomScaleNormal="70" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="19.25"/><cols>${W.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${Array.from({ length: r }, (_, i) => i + 1).map(n => `<row r="${n}"${H[n] ? ` ht="${H[n]}" customHeight="1"` : ''}>${[...K].filter(c => R.get(n)?.[c]).map(c => val(R.get(n)[c], c + n)).join('')}</row>`).join('')}</sheetData><mergeCells count="${merges.length}">${merges.map(x => `<mergeCell ref="${x}"/>`).join('')}</mergeCells><printOptions horizontalCentered="1"/><pageMargins left="0.43" right="0.35" top="0.28" bottom="0.35" header="0.31" footer="0.31"/><pageSetup paperSize="9" fitToWidth="1" fitToHeight="1" orientation="portrait"/>${'%DRAW%'}</worksheet>` };
}

/* 압축하지 않는 zip */
function zip(L) {
  const T = [...Array(256)].map((_, n) => { for (let k = 8; k--;) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; }), crc = b => { let c = -1; for (const x of b) c = T[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0; };
  const d = new Date(), dd = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate(), tt = d.getHours() << 11 | d.getMinutes() << 5, out = [], dir = [], enc = new TextEncoder(); let at = 0, ds = 0;
  const H = (sig, F) => { const b = new DataView(new ArrayBuffer(4 + F.reduce((a, x) => a + x[0], 0))); let o = 4; b.setUint32(0, sig, true); F.forEach(([n, v]) => { n === 2 ? b.setUint16(o, v, true) : b.setUint32(o, v, true); o += n; }); return new Uint8Array(b.buffer); };
  L.forEach(([name, b]) => {
    if (typeof b === 'string') b = enc.encode(b);
    const n = enc.encode(name), c = [[2, 20], [2, 2048], [2, 0], [2, tt], [2, dd], [4, crc(b)], [4, b.length], [4, b.length], [2, n.length], [2, 0]], h = H(0x04034b50, c), e = H(0x02014b50, [[2, 20], ...c, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]);
    out.push(h, n, b); dir.push(e, n); at += h.length + n.length + b.length; ds += e.length + n.length;
  });
  const all = [...out, ...dir, H(0x06054b50, [[2, 0], [2, 0], [2, L.length], [2, L.length], [4, ds], [4, at], [2, 0]])], r = new Uint8Array(all.reduce((a, x) => a + x.length, 0)); let o = 0;
  all.forEach(x => { r.set(x, o); o += x.length; }); return r;
}

/* 일정 여러 개(비교안)를 주면 한 파일에 시트로 나눠 담는다. img는 머리글 그림 {data,w,h} */
function make(L, { co = {}, img = null } = {}) {
  const st = styles(), used = new Set(), S = L.map((t, i) => {
    const base = (t.label || '산출내역서').replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 28) || '산출내역서'; let name = base, k = 2; while (used.has(name)) name = `${base} ${k++}`; used.add(name);
    return { name, ...sheetXml(sheet(t, co), st, i) };
  });
  const N = 'http://schemas.openxmlformats.org/', hd = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', rel = R => `${hd}<Relationships xmlns="${N}package/2006/relationships">${R.map(([i, t, g]) => `<Relationship Id="${i}" Type="${N}officeDocument/2006/relationships/${t}" Target="${g}"/>`).join('')}</Relationships>`;
  const cy = 1190625, cx = img ? Math.round(cy * img.w / img.h) : 0;
  const files = [
    ['[Content_Types].xml', `${hd}<Types xmlns="${N}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${S.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>${img ? `<Override PartName="/xl/drawings/drawing${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>` : ''}`).join('')}</Types>`],
    ['_rels/.rels', rel([['rId1', 'officeDocument', 'xl/workbook.xml']])],
    ['xl/workbook.xml', `${hd}<workbook xmlns="${N}spreadsheetml/2006/main" xmlns:r="${N}officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${S.map((s, i) => `<sheet name="${X(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${S.map((s, i) => `<definedName name="_xlnm.Print_Area" localSheetId="${i}">'${X(s.name.replaceAll("'", "''"))}'!$A$1:$I$${s.end}</definedName>`).join('')}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', rel([...S.map((_, i) => [`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`]), ['rIdS', 'styles', 'styles.xml']])],
    ['xl/styles.xml', st.xml()],
  ];
  S.forEach((s, i) => {
    files.push([`xl/worksheets/sheet${i + 1}.xml`, s.xml.replace('%DRAW%', img ? '<drawing r:id="rId1"/>' : '')]);
    if (!img) return;
    files.push([`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, rel([['rId1', 'drawing', `../drawings/drawing${i + 1}.xml`]])], [`xl/drawings/_rels/drawing${i + 1}.xml.rels`, rel([['rId1', 'image', '../media/image1.png']])],
      [`xl/drawings/drawing${i + 1}.xml`, `${hd}<xdr:wsDr xmlns:xdr="${N}drawingml/2006/spreadsheetDrawing" xmlns:a="${N}drawingml/2006/main"><xdr:oneCellAnchor><xdr:from><xdr:col>${cx > 2e6 ? 5 : 7}</xdr:col><xdr:colOff>${cx > 2e6 ? 676275 : 0}</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>66675</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="머리글"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="${N}officeDocument/2006/relationships" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`]);
  });
  if (img) files.push(['xl/media/image1.png', img.data]);
  return zip(files);
}
return { sheet, make, zip };
})(typeof CORE == 'undefined' ? require('./core.js') : CORE);
if (typeof module != 'undefined') module.exports = XLSXDOC;
