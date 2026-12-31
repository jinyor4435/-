/* 아트어라운드 가이드북 메이커
 * 입력(프로젝트 JSON) → 페이지 모델(요소 목록) → ① 미리보기 캔버스 ② PDF ③ 레이어 PSD
 * 세 출력이 같은 페이지 모델을 쓰므로 화면에서 본 그대로 PSD 레이어가 나온다.
 */
(function () {
  'use strict';

  const PW = 595.276, PH = 841.89, M = 45;           // A4 (pt)
  const CW = PW - M * 2;                              // 콘텐츠 폭
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ------------------------------------------------------------------ 상태 */
  const LS_PROJECT = 'gb_project_v1', LS_SETTINGS = 'gb_settings_v1';
  const DEFAULT_SETTINGS = {
    apiKey: '', model: 'claude-sonnet-5-5',
    font: 'Noto Sans KR', psFontRegular: 'NotoSansKR-Regular', psFontBold: 'NotoSansKR-Bold',
    dpi: window.__WEB__ ? 150 : 200
  };
  const THEMES = [
    { name: '스위스 블루', c: '#1f78c1' }, { name: '야마나시 레드', c: '#d4213d' },
    { name: '강원 블랙', c: '#222222' }, { name: '시모세 네이비', c: '#2b4a8a' },
    { name: '포레스트', c: '#2e7d57' }, { name: '선셋', c: '#e0803a' }
  ];

  let settings = Object.assign({}, DEFAULT_SETTINGS, safeParse(lsGet(LS_SETTINGS)));
  let P = safeParse(lsGet(LS_PROJECT)) || blankProject();
  const photos = new Map();                            // id -> {bmp,w,h,blob}

  function safeParse(s) { try { return JSON.parse(s); } catch (e) { return null; } }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }   // 샌드박스에서는 막힐 수 있음
  function uid() { return Math.random().toString(36).slice(2, 9); }

  function blankProject() {
    return {
      meta: { region: 'Region', regionKo: '', subtitle: 'Art Meets the Journey', dates: '2026. 1. 1 – 1. 4', nights: '3박 4일',
        tagline: '아트어라운드와 함께하는 예술 여행', badge: '', accent: '#1f78c1' },
      days: [{ label: 'Day 1', date: '1.1', dow: 'THU', lines: '10:00 출발\n12:00 점심 식사\n@ 호텔 숙박' }],
      places: [{ id: uid(), day: 1, titleKo: '장소 이름', nameEn: 'Place Name', keywords: '', body: '', photos: [] }],
      premium: { on: false, title: '', desc: '', photo: null },
      coverPhoto: null
    };
  }

  function sampleProject() {
    return {
      meta: { region: 'Switzerland', regionKo: '스위스', subtitle: 'Art Meets the Alps', dates: '2026. 2. 1 – 2. 9', nights: '8박 9일',
        tagline: '아트어라운드와 함께 공간으로 읽는 유럽의 예술', badge: '부산/서울 출발 선택 가능', accent: '#1f78c1' },
      days: [
        { label: 'Day 1', date: '2.1', dow: 'SUN', lines: '말펜사 도착\n@ 공항 호텔 숙박' },
        { label: 'Day 2', date: '2.2', dow: 'MON', lines: '생모리츠 이동 (약 3시간) → 세간티니 미술관\n@ 다보스 숙박' },
        { label: 'Day 3', date: '2.3', dow: 'TUE', lines: '키르히너 미술관\n@ 다보스 숙박' },
        { label: 'Day 4', date: '2.4', dow: 'WED', lines: '7132 Therme 이동\n@ 7132 Therme 숙박' },
        { label: 'Day 5', date: '2.5', dow: 'THU', lines: '취리히 이동(약 2시간) → 취리히 시립미술관\n@ 취리히 숙박' },
        { label: 'Day 6', date: '2.6', dow: 'FRI', lines: '바젤 방문 → 바이엘러 재단 미술관\n@ 취리히 숙박' },
        { label: 'Day 7', date: '2.7', dow: 'SAT', lines: '로잔으로 이동(약 2시간 30분) → Villa le Lac\n말펜사 이동(약 3시간 30분)\n@ 공항 호텔 숙박' },
        { label: 'Day 8', date: '2.8', dow: 'SUN', lines: '최후의 만찬 (산타 마리아 델레 그라치에 성당)\nBrera 미술관' },
        { label: 'Day 9', date: '2.9', dow: 'MON', lines: '귀국' }
      ],
      places: [
        { id: uid(), day: 2, titleKo: '알프스의 빛을 그린 화가의 성전', nameEn: 'Segantini Museum', keywords: '', photos: [],
          body: '알프스의 대표 예술가 조반니 세간티니(Giovanni Segantini)의 작품을 한곳에 모은 세간티니 미술관은 장대한 돔 형태의 건물과 함께 생전 그가 바라보았던 자연의 빛을 그대로 담고 있습니다. 세간티니는 특유의 세밀한 붓질과 투명한 하늘빛 표현으로 알프스의 공기와 감성을 시각적으로 재현한 화가로, 그의 작품 세계를 가장 온전히 만날 수 있는 공간입니다.\n특히 ‘삶·죽음·자연’을 주제로 한 알프스 3부작은 이 미술관의 핵심으로, 웅장한 돔홀에서 작품이 전하는 서정적 울림이 더욱 깊게 다가옵니다. 미술관 주변의 생 모리츠 호수와 산맥 풍경은 작품 속 풍경과 자연스럽게 이어져 여행자들에게 시간과 공간이 연결되는 특별한 경험을 선사합니다.' },
        { id: uid(), day: 3, titleKo: '알프스 속 현대미술의 빛 상자', nameEn: 'Kirchner Museum Davos', keywords: '', photos: [],
          body: '다보스(Davos)에 위치한 키르히너 미술관은 표현주의 화가 에른스트 루트비히 키르히너의 작품 세계를 담은 현대적 미술관입니다. 기곤 & 가이어(Gigon/Guyer)가 설계한 유리 상자 형태의 건물은 알프스의 차가운 자연광을 내부로 끌어들여, 작품의 강렬한 색채와 선이 더욱 빛나도록 섬세하게 구성되었습니다. 베를린 시절의 역동적인 도시 풍경부터 다보스에서의 평온한 삶을 담은 후기 작품까지, 키르히너의 변화와 감정을 한눈에 따라갈 수 있다는 점이 큰 매력입니다.' },
        { id: uid(), day: 4, titleKo: '발스의 돌과 빛이 만든 성소', nameEn: '7132 Thermal Baths', keywords: '페터 춤토르, 석재, 온천 건축', photos: [], body: '' },
        { id: uid(), day: 5, titleKo: '스위스 최대의 미술 아카이브', nameEn: 'Kunsthaus Zürich', keywords: '', photos: [], body: '' }
      ],
      premium: { on: true, title: '7132 THERME VALS', desc: '피터 춤토르의 대표작, 건축 그 자체가 감각이 되는 공간에서의 하룻밤\n자연 · 재료 · 빛이 하나로 어우러진 특별한 체류 경험을 제공합니다', photo: null },
      coverPhoto: null
    };
  }

  /* ------------------------------------------------------------------ 저장 */
  let saveT;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => { try { localStorage.setItem(LS_PROJECT, JSON.stringify(P)); } catch (e) { /* 용량 초과 등 */ } }, 300);
  }
  function saveSettings() { try { localStorage.setItem(LS_SETTINGS, JSON.stringify(settings)); } catch (e) { /* 무시 */ } }

  /* ------------------------------------------------------------------ 사진 저장소 (IndexedDB) */
  let dbp;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('gb_photos', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('p');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function idb(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => { const tx = d.transaction('p', mode); const rq = fn(tx.objectStore('p')); tx.oncomplete = () => res(rq && rq.result); tx.onerror = () => rej(tx.error); });
  }
  async function loadPhotoBlob(id, blob) {
    const bmp = await createImageBitmap(blob);
    photos.set(id, { bmp, w: bmp.width, h: bmp.height, blob });
  }
  async function restorePhotos() {
    const ids = new Set(usedPhotoIds());
    for (const id of ids) {
      try {
        let blob = await idb('readonly', (s) => s.get(id));
        if (!blob && P.credits && P.credits[id] && P.credits[id].src) {          // 출처 링크로 다시 내려받기
          const r = await fetch(P.credits[id].src); if (r.ok) { blob = await r.blob(); await idb('readwrite', (s) => s.put(blob, id)); }
        }
        if (blob) await loadPhotoBlob(id, blob);
      } catch (e) { /* 없는 사진은 자리표시자 */ }
    }
  }
  function usedPhotoIds() {
    const a = [];
    if (P.coverPhoto) a.push(P.coverPhoto);
    if (P.premium && P.premium.photo) a.push(P.premium.photo);
    P.places.forEach((p) => a.push(...p.photos));
    return a;
  }
  async function addFiles(files) {
    const ids = [];
    for (const f of files) {
      if (!/^image\//.test(f.type)) continue;
      ids.push(await addBlob(f));
    }
    return ids;
  }
  async function addBlob(f) {
    {
      const src = await createImageBitmap(f);
      const k = Math.min(1, 3200 / Math.max(src.width, src.height));
      const c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
      const id = uid();
      await loadPhotoBlob(id, blob);
      try { await idb('readwrite', (s) => s.put(blob, id)); } catch (e) { /* 저장소 사용 불가(미리보기 등) — 이번 세션에서만 유지 */ }
      return id;
    }
  }

  /* ------------------------------------------------------------------ 텍스트 레이아웃 */
  const mc = document.createElement('canvas').getContext('2d');
  function fontStr(o, scale) {
    return `${o.italic ? 'italic ' : ''}${o.bold ? 700 : 400} ${(o.size * (scale || 1)).toFixed(2)}px "${settings.font}","Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif`;
  }
  function measure(str, o) {
    mc.font = fontStr(o); mc.letterSpacing = o.tracking ? (o.tracking * o.size / 1000) + 'px' : '0px';
    return mc.measureText(str).width;
  }
  /** 문단·어절 단위 줄바꿈. 반환: [{s, para, join}] join = 다음 줄과 이을 때 넣을 문자 */
  function wrap(text, w, o) {
    const out = [];
    String(text || '').split('\n').forEach((para, pi) => {
      const words = para.split(/ +/).filter((x, i, a) => x !== '' || a.length === 1);
      if (!para.trim()) { out.push({ s: '', para: pi, join: ' ' }); return; }
      let line = '', join = ' ';
      const push = (j) => { out.push({ s: line, para: pi, join: j }); line = ''; };
      words.forEach((word) => {
        const cand = line ? line + ' ' + word : word;
        if (measure(cand, o) <= w) { line = cand; return; }
        if (line) push(' ');
        if (measure(word, o) <= w) { line = word; return; }
        // 한 어절이 줄보다 길면 글자 단위로 자른다
        let buf = '';
        for (const ch of word) {
          if (measure(buf + ch, o) > w && buf) { line = buf; push(''); buf = ''; }
          buf += ch;
        }
        line = buf;
      });
      if (line) out.push({ s: line, para: pi, join: ' ' });
    });
    return out;
  }
  function placeLines(lines, o) {
    const gap = o.paraGap || 0; let y = 0, prev = null;
    lines.forEach((l) => { if (prev !== null && l.para !== prev) y += gap; l.y = y; y += o.lineH; prev = l.para; });
    return y;
  }
  /** 한 칸(zone)에 본문을 채우고 넘치는 나머지 텍스트를 돌려준다 */
  function fillZone(text, zone, style) {
    const o = Object.assign({}, style);
    const all = wrap(text, zone.w, o);
    const taken = []; let y = 0, prev = null, i = 0;
    for (; i < all.length; i++) {
      const l = all[i];
      const add = (prev !== null && l.para !== prev ? (o.paraGap || 0) : 0);
      if (y + add + o.lineH > zone.h + 0.01) break;
      y += add; l.y = y; y += o.lineH; prev = l.para; taken.push(l);
    }
    const rest = []; let cur = null;
    all.slice(i).forEach((l) => {
      if (!cur || cur.para !== l.para) { cur = { para: l.para, t: '' }; rest.push(cur); }
      cur.t += (cur.t ? cur.j : '') + l.s; cur.j = l.join;
    });
    const restText = rest.map((r) => r.t).join('\n').replace(/^\n+/, '');
    const el = Object.assign({ t: 'text', x: zone.x, y: zone.y, w: zone.w, h: y, text: taken.map((l, k) => (k && l.para !== taken[k - 1].para ? '\n' : '') + l.s).join('').length ? joinLines(taken) : '', lines: taken, align: 'left' }, o);
    const cont = taken.length > 0 && i < all.length && all[i].para === taken[taken.length - 1].para;
    return { el, rest: restText, used: y, cont };
  }
  function joinLines(lines) {
    let s = '';
    lines.forEach((l, i) => { if (i) s += (l.para !== lines[i - 1].para ? '\n' : lines[i - 1].join); s += l.s; });
    return s;
  }

  /* ------------------------------------------------------------------ 페이지 모델 */
  const hexRGB = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const n = m ? parseInt(m[1], 16) : 0; return { r: n >> 16 & 255, g: n >> 8 & 255, b: n & 255 }; };
  const rgba = (h, a) => { const c = hexRGB(h); return `rgba(${c.r},${c.g},${c.b},${a})`; };

  function T(name, group, x, y, w, text, o) {
    o = Object.assign({ size: 9, lineH: 0, color: '#222', align: 'left', bold: false }, o);
    if (!o.lineH) o.lineH = Math.round(o.size * 1.45 * 10) / 10;
    const lines = wrap(text, w, o); const h = placeLines(lines, o);
    return Object.assign({ t: 'text', name, group, x, y, w, h, text: String(text || ''), lines }, o);
  }
  const R = (name, group, x, y, w, h, fill) => ({ t: 'rect', name, group, x, y, w, h, fill });
  const L = (name, group, x, y, w, color, th) => ({ t: 'rect', name, group, x, y, w, h: th || 0.6, fill: color });
  const IMG = (name, group, x, y, w, h, id, contain) => (contain ? { t: 'img', name, group, x, y, w, h, id, contain: true } : { t: 'img', name, group, x, y, w, h, id });

  function header(page, dayText, titleKo, nameEn) {
    const a = P.meta.accent;
    page.els.push(T('ART AROUND (small)', 'Header', M, 31, 120, 'ART AROUND', { size: 6, tracking: 300, color: '#777' }));
    page.els.push(T('Region', 'Header', M + 90, 22, CW - 180, P.meta.region, { size: 16, bold: true, color: a, align: 'center' }));
    if (dayText) page.els.push(T('DAY', 'Header', PW - M - 120, 30, 120, dayText, { size: 8, color: '#444', align: 'right' }));
    page.els.push(L('Header line', 'Header', M, 50, CW, a, 0.9));
    if (titleKo) {
      page.els.push(T('Title KO', 'Header', M, 60, CW * 0.62, titleKo, { size: 11, bold: true, color: '#111' }));
      page.els.push(T('Name EN', 'Header', M + CW * 0.55, 63, CW * 0.45, nameEn, { size: 8, bold: true, color: a, align: 'right' }));
    }
  }
  function footer(page, n) {
    page.els.push(L('Footer line', 'Footer', M, PH - 44, CW, '#d8dbe0', 0.5));
    page.els.push(T('Footer logo', 'Footer', M, PH - 36, 160, 'ART AROUND', { size: 6, tracking: 300, color: '#666' }));
    page.els.push(T('Page number', 'Footer', PW - M - 60, PH - 36, 60, 'p ' + String(n).padStart(2, '0'), { size: 6.5, bold: true, color: P.meta.accent, align: 'right' }));
  }

  function coverPage() {
    const m = P.meta, p = { name: 'Cover', els: [] };
    if (P.coverPhoto) p.els.push(IMG('Cover photo', 'Photo', 0, 0, PW, PH, P.coverPhoto));
    else p.els.push(R('Cover color', 'Photo', 0, 0, PW, PH, m.accent));
    p.els.push(R('Cover overlay', 'Photo', 0, 0, PW, PH, 'rgba(0,0,0,0.28)'));
    p.els.push(T('Logo', 'Cover', 0, 62, PW, 'ART AROUND', { size: 9, tracking: 400, color: '#fff', align: 'center' }));
    p.els.push(T('Region', 'Cover', 40, PH * 0.27, PW - 80, m.region, { size: 52, bold: true, color: '#fff', align: 'center', lineH: 60 }));
    p.els.push(T('Subtitle', 'Cover', 40, PH * 0.27 + 78, PW - 80, m.subtitle, { size: 16, color: '#fff', align: 'center' }));
    p.els.push(T('Dates', 'Cover', 40, PH - 96, PW - 80, m.dates, { size: 11, tracking: 250, color: '#fff', align: 'center' }));
    return p;
  }

  function parseDayLines(s) {
    return String(s || '').split('\n').map((x) => x.trim()).filter(Boolean).map((raw) => {
      if (raw.startsWith('@')) return { note: raw.replace(/^@\s*/, '') };
      const tm = /^(\d{1,2}:\d{2})\s+(.*)$/.exec(raw);
      const body = tm ? tm[2] : raw, time = tm ? tm[1] : '';
      const [txt, sub] = body.split(/\s*\|\s*/);
      return { time, text: txt, sub: sub || '' };
    });
  }

  function itineraryPage() {
    const m = P.meta, a = m.accent, p = { name: 'Itinerary', els: [] };
    p.els.push(T('Itinerary', 'Header', M, 26, 200, 'Itinerary', { size: 14, bold: true, italic: true, color: a }));
    p.els.push(T('Trip info', 'Header', PW - M - 260, 31, 260, [m.regionKo || m.region, m.nights].filter(Boolean).join('  |  '), { size: 8.5, bold: true, color: '#333', align: 'right' }));
    if (m.badge) p.els.push(T('Badge', 'Header', PW - M - 260, 15, 260, m.badge, { size: 6.5, color: a, align: 'right' }));
    p.els.push(L('Header line', 'Header', M, 50, CW, a, 0.9));
    p.els.push(T('Tagline', 'Header', M, 62, CW, m.tagline, { size: 9.5, color: '#333', align: 'center' }));

    const top = 92, bottom = P.premium.on ? PH - 44 - 150 : PH - 60, avail = bottom - top;
    const days = P.days.map((d) => ({ d, items: parseDayLines(d.lines) }));
    const natural = days.map((x) => Math.max(66, x.items.length * 14.5 + 20));
    const sum = natural.reduce((s, v) => s + v, 0), f = avail / (sum || 1), sf = Math.min(f, 1.6);
    const fs = Math.max(6.6, Math.min(10.2, 8.2 * Math.pow(sf, 0.6))), lh = Math.max(9.5, 14.5 * Math.min(sf, 1.5));
    let y = top;
    days.forEach((x, i) => {
      const h = natural[i] * f, d = x.d;
      p.els.push(T(d.label + ' label', 'Day ' + (i + 1), M, y + 6, 70, d.label, { size: 12, bold: true, color: a }));
      p.els.push(T(d.label + ' date', 'Day ' + (i + 1), M, y + 24, 70, [d.date, d.dow].filter(Boolean).join(' '), { size: 7, color: '#777' }));
      let iy = y + 7;
      x.items.forEach((it, k) => {
        if (it.note) {
          p.els.push(T(`${d.label} note ${k + 1}`, 'Day ' + (i + 1), M + 98, iy, 300, '● ' + it.note, { size: fs - 0.4, color: a, lineH: lh }));
        } else {
          if (it.time) p.els.push(T(`${d.label} time ${k + 1}`, 'Day ' + (i + 1), M + 78, iy, 36, it.time, { size: fs, bold: true, color: '#333', lineH: lh }));
          p.els.push(T(`${d.label} item ${k + 1}`, 'Day ' + (i + 1), M + (it.time ? 116 : 78), iy, 270, it.text + (it.sub ? '' : ''), { size: fs, color: '#222', lineH: lh }));
          if (it.sub) p.els.push(T(`${d.label} sub ${k + 1}`, 'Day ' + (i + 1), M + (it.time ? 116 : 78) + measure(it.text, { size: fs }) + 6, iy, 160, '| ' + it.sub, { size: fs - 0.6, color: a, lineH: lh }));
        }
        iy += lh;
      });
      const pl = P.places.find((q) => Number(q.day) === i + 1 && q.photos[0]);
      if (pl) p.els.push(IMG(d.label + ' photo', 'Day ' + (i + 1), PW - M - 110, y + 4, 110, Math.max(40, h - 10), pl.photos[0]));
      if (i < days.length - 1) p.els.push(L(d.label + ' divider', 'Day ' + (i + 1), M, y + h, CW, '#d8dbe0', 0.5));
      y += h;
    });

    if (P.premium.on) {
      const by = PH - 44 - 140;
      p.els.push(R('Premium box', 'Premium Point', M, by, CW, 132, rgba(a, 0.1)));
      p.els.push(T('Premium label', 'Premium Point', M + 14, by + 10, 200, 'Premium Point', { size: 9, bold: true, italic: true, color: a }));
      p.els.push(T('Premium title', 'Premium Point', M + 14, by + 30, CW * 0.52, P.premium.title, { size: 16, bold: true, color: '#111', lineH: 20 }));
      p.els.push(T('Premium desc', 'Premium Point', M + 14, by + 56, CW * 0.52, P.premium.desc, { size: 8, color: '#333', lineH: 12.5 }));
      p.els.push(IMG('Premium photo', 'Premium Point', M + CW * 0.58, by + 10, CW * 0.42 - 12, 112, P.premium.photo));
    }
    return p;
  }

  /** 장소 페이지 한 장의 요소를 주어진 글자 크기·대표사진 높이·줄간격 배율로 배치해 본다 */
  function placeLayout(pl, size, heroH, lm) {
    const top = 92, bottom = PH - 56, ph = pl.photos, els = [];
    const style = { size, lineH: size * 1.62 * lm, paraGap: size * 0.7, color: '#333', bold: false };
    const hp = ph[0] && pl.fit && pl.fit[ph[0]] === 'contain' && photos.get(ph[0]);      // 대표 사진도 잘리지 않게 전체 표시
    if (hp) heroH = Math.min(CW * hp.h / hp.w, 470);
    els.push(IMG('Hero photo', 'Photos', M, top, CW, heroH, ph[0] || null, !!hp));
    let y = top + heroH + 12, rest = pl.body || '';
    const put = (zone) => { const r = fillZone(rest, zone, style); r.el.name = 'Body'; r.el.group = 'Body'; if (r.el.lines.length) els.push(r.el); rest = r.rest; };
    const rem = ph.slice(1, 5), noText = !rest;
    const row = (ids, y0, h0) => {                           // 사진 한 줄(가로 균등)
      const n = Math.min(3, ids.length), g = 10, w = (CW - g * (n - 1)) / n;
      ids.slice(0, n).forEach((id, i) => els.push(IMG('Photo ' + (i + 2), 'Photos', M + i * (w + g), y0, w, h0, id)));
    };
    if (noText && rem.length) {
      row(rem, y, bottom - y);
    } else if (rem.length === 1 || rem.length === 2) {
      const Hb = bottom - y, Hf = Math.max(130, Math.min(330, Hb * 0.55)), fw = 215, gap = 10;
      const first = fillZone(rest, { x: M, y, w: CW - fw - 14, h: Hf }, style);
      first.el.name = 'Body'; first.el.group = 'Body'; if (first.el.lines.length) els.push(first.el); rest = first.rest;
      const fT0 = Math.max(first.used, 120), fh = (fT0 - gap * (rem.length - 1)) / rem.length;   // 사진 높이를 글 높이에 맞춘다
      const keep = (id) => pl.fit && pl.fit[id] === 'contain' && photos.get(id);                 // 잘리지 않게 전체 표시
      const hs = rem.map((id) => (keep(id) ? Math.min(220, fw * photos.get(id).h / photos.get(id).w) : fh));
      const fT = Math.max(fT0, hs.reduce((s2, v) => s2 + v, 0) + gap * (rem.length - 1));
      let yy = y;
      rem.forEach((id, i) => { els.push(IMG('Photo ' + (i + 2), 'Photos', M + CW - fw, yy, fw, hs[i], id, !!keep(id))); yy += hs[i] + gap; });
      if (rest) { const y2 = y + fT + 6 + (first.cont ? 0 : style.paraGap); put({ x: M, y: y2, w: CW, h: bottom - y2 }); }
    } else {
      if (rem.length >= 3) { const rowH = Math.max(90, Math.min(150, heroH * 0.42)); row(rem, y, rowH); y += rowH + 12; }
      put({ x: M, y, w: CW, h: bottom - y });
    }
    return { els, rest, style };
  }

  /** 본문이 한 페이지를 꽉 채우도록 글자 크기·사진 높이·줄간격을 찾는다 */
  function fitPlace(pl) {
    const HMIN = 190, HDEF = 268, HMAX = 470, ok = (s, h, lm) => !placeLayout(pl, s, h, lm).rest;
    if (!(pl.body || '').trim()) return placeLayout(pl, 9.2, HMAX, 1);
    let s = 10.4;
    while (s >= 8.2 && !ok(s, HDEF, 1)) s = Math.round((s - 0.2) * 10) / 10;
    let h = HDEF, lm = 1;
    if (s < 8.2) {                                           // 길다 → 사진을 줄여 본다
      s = 8.2; h = HDEF; while (h > HMIN && !ok(s, h, 1)) h -= 10;
      if (!ok(s, h, 1)) return placeLayout(pl, 8.6, HDEF, 1);   // 그래도 넘치면 계속 페이지로
      return placeLayout(pl, s, h, 1);
    }
    s = Math.min(s, 9.8);
    while (h + 10 <= HMAX && ok(s, h + 10, 1)) h += 10;      // 남는 공간은 대표 사진을 키워 채운다
    while (s + 0.2 <= 11 && ok(s + 0.2, h, 1)) s = Math.round((s + 0.2) * 10) / 10;
    let lo = 1, hi = 1.2;                                      // 마지막 여백은 줄간격으로 맞춘다
    for (let k = 0; k < 7; k++) { const mid = (lo + hi) / 2; if (ok(s, h, mid)) lo = mid; else hi = mid; }
    return placeLayout(pl, s, h, lo);
  }

  function placePages(pl) {
    const out = [], top = 92, bottom = PH - 56;
    const mk = (cont) => { const p = { name: pl.titleKo || 'Place', els: [], place: pl }; header(p, pl.day ? 'DAY ' + pl.day : 'INFO', pl.titleKo + (cont ? ' (계속)' : ''), pl.nameEn); return p; };
    const lay = fitPlace(pl);
    let p = mk(false); out.push(p); p.els.push(...lay.els);
    let rest = lay.rest, guard = 0;
    while (rest && guard++ < 6) {                              // 넘친 본문은 계속 페이지로
      p = mk(true); out.push(p);
      let zy = top;
      if (guard === 1 && pl.photos.length >= 5) { p.els.push(IMG('Photo 5', 'Photos', M, top, CW, 200, pl.photos[4])); zy = top + 212; }
      const r = fillZone(rest, { x: M, y: zy, w: CW, h: bottom - zy }, lay.style);
      r.el.name = 'Body'; r.el.group = 'Body'; p.els.push(r.el); rest = r.rest;
    }
    return out;
  }

  function creditsPage() {
    const used = new Set(usedPhotoIds()), list = Object.keys(P.credits || {}).filter((id) => used.has(id));
    if (!list.length) return null;
    const p = { name: 'Photo Credits', els: [] }; header(p, '', '', '');
    p.els.push(T('Credits title', 'Credits', M, 62, CW, 'Photo Credits', { size: 11, bold: true, color: '#111' }));
    const txt = list.map((id) => { const c = P.credits[id]; return `${c.where ? c.where + ' — ' : ''}${c.title} / ${c.artist || 'Unknown'} / ${c.license} (${c.page})`; }).join('\n');
    const r = fillZone(txt, { x: M, y: 90, w: CW, h: PH - 56 - 90 }, { size: 6.8, lineH: 10.5, paraGap: 3, color: '#444', bold: false });
    r.el.name = 'Credits'; r.el.group = 'Credits'; p.els.push(r.el);
    return p;
  }

  function buildPages() {
    const pages = [coverPage(), itineraryPage()];
    const sorted = P.places.map((x, i) => ({ x, i })).sort((u, v) => ((u.x.front ? -1 : (Number(u.x.day) || 99)) - (v.x.front ? -1 : (Number(v.x.day) || 99))) || (u.i - v.i)).map((o) => o.x);
    sorted.forEach((pl) => pages.push(...placePages(pl)));
    const cp = P.meta.showCredits ? creditsPage() : null; if (cp) pages.push(cp);
    pages.forEach((pg, i) => { pg.no = i + 1; if (i >= 1) footer(pg, i + 1); });
    return pages;
  }

  /* ------------------------------------------------------------------ 그리기 */
  function drawContain(ctx, bmp, x, y, w, h) {                // 잘리지 않게 전체를 보여 준다
    ctx.fillStyle = '#f3f5f6'; ctx.fillRect(x, y, w, h);
    const k = Math.min(w / bmp.width, h / bmp.height), dw = bmp.width * k, dh = bmp.height * k;
    ctx.drawImage(bmp, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  function drawCover(ctx, bmp, x, y, w, h) {
    const k = Math.max(w / bmp.width, h / bmp.height), sw = w / k, sh = h / k;
    ctx.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, x, y, w, h);
  }
  function drawPlaceholder(ctx, el, s) {
    ctx.fillStyle = '#e4e7ec'; ctx.fillRect(el.x * s, el.y * s, el.w * s, el.h * s);
    ctx.strokeStyle = '#c3c8d0'; ctx.lineWidth = s; ctx.setLineDash([6 * s, 4 * s]);
    ctx.strokeRect(el.x * s + s, el.y * s + s, el.w * s - 2 * s, el.h * s - 2 * s); ctx.setLineDash([]);
    ctx.fillStyle = '#8b93a1'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.max(8, Math.min(14, el.h / 6)) * s}px "${settings.font}",sans-serif`;
    ctx.fillText('PHOTO', (el.x + el.w / 2) * s, (el.y + el.h / 2) * s);
  }
  function drawText(ctx, el, s, ox, oy) {
    ctx.font = fontStr(el, s); ctx.fillStyle = el.color; ctx.textBaseline = 'alphabetic';
    ctx.letterSpacing = el.tracking ? (el.tracking * el.size * s / 1000) + 'px' : '0px'; ctx.textAlign = 'left';
    el.lines.forEach((l) => {
      let x = el.x;
      if (el.align !== 'left') { const lw = measure(l.s, el); x = el.align === 'center' ? el.x + (el.w - lw) / 2 : el.x + el.w - lw; }
      const by = el.y + l.y + (el.lineH - el.size) / 2 + el.size * 0.82;
      ctx.fillText(l.s, (x - (ox || 0)) * s, (by - (oy || 0)) * s);
    });
    ctx.letterSpacing = '0px';
  }
  function drawEl(ctx, el, s) {
    if (el.t === 'rect') { ctx.fillStyle = el.fill; ctx.fillRect(el.x * s, el.y * s, el.w * s, el.h * s); }
    else if (el.t === 'img') { const ph = el.id && photos.get(el.id); if (ph) (el.contain ? drawContain : drawCover)(ctx, ph.bmp, el.x * s, el.y * s, el.w * s, el.h * s); else drawPlaceholder(ctx, el, s); }
    else drawText(ctx, el, s);
  }
  function renderPage(page, s) {
    const c = document.createElement('canvas'); c.width = Math.round(PW * s); c.height = Math.round(PH * s);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, c.width, c.height); ctx.clip();
    page.els.forEach((el) => {
      if (el.t === 'img') { ctx.save(); ctx.beginPath(); ctx.rect(el.x * s, el.y * s, el.w * s, el.h * s); ctx.clip(); drawEl(ctx, el, s); ctx.restore(); }
      else drawEl(ctx, el, s);
    });
    ctx.restore();
    return c;
  }

  /* ------------------------------------------------------------------ 미리보기 */
  let renderT;
  function scheduleRender() { clearTimeout(renderT); renderT = setTimeout(renderPreview, 120); save(); }
  async function renderPreview() {
    try { await document.fonts.load(`700 12px "${settings.font}"`, '가A'); await document.fonts.load(`400 12px "${settings.font}"`, '가A'); } catch (e) { /* 폰트 없음 → 대체 폰트 */ }
    const pages = buildPages();
    const host = $('#pages'); host.innerHTML = '';
    const z = Number($('#zoom').value) / 100, dpr = Math.min(2, window.devicePixelRatio || 1);
    pages.forEach((pg) => {
      const c = renderPage(pg, 1.6 * dpr);
      const d = document.createElement('div'); d.className = 'pg'; d.style.width = Math.round(PW * 1.1 * z * 1.0) + 'px';
      d.innerHTML = `<span class="tag">${pg.no}. ${esc(pg.name)}</span>`; d.appendChild(c); host.appendChild(d);
    });
    $('#pageCount').textContent = `총 ${pages.length}페이지 (A4)`;
    window.__pages = pages;
  }

  /* ------------------------------------------------------------------ 내보내기: ZIP / PDF / PSD */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function makeZip(files) {                                  // 무압축(store) ZIP
    const enc = new TextEncoder(), parts = [], central = []; let off = 0;
    files.forEach((f) => {
      const nm = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint32(14, crc, true); h.setUint32(18, sz, true); h.setUint32(22, sz, true); h.setUint16(26, nm.length, true);
      parts.push(new Uint8Array(h.buffer), nm, f.data);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint32(16, crc, true); c.setUint32(20, sz, true); c.setUint32(24, sz, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nm); off += 30 + nm.length + sz;
    });
    const cs = central.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
  }

  function makePdf(jpegs) {                                  // 페이지당 JPEG 한 장짜리 최소 PDF
    const enc = new TextEncoder(), chunks = [], offs = []; let pos = 0;
    const add = (x) => { const u = typeof x === 'string' ? enc.encode(x) : x; chunks.push(u); pos += u.length; };
    const obj = (n, body) => { offs[n] = pos; add(`${n} 0 obj\n`); add(body); add('\nendobj\n'); };
    add('%PDF-1.4\n%âãÏÓ\n');
    const n = jpegs.length, kids = jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${n} >>`);
    jpegs.forEach((j, i) => {
      const pg = 3 + i * 3, ct = pg + 1, im = pg + 2, content = `q ${PW.toFixed(3)} 0 0 ${PH.toFixed(3)} 0 0 cm /Im0 Do Q`;
      obj(pg, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW.toFixed(3)} ${PH.toFixed(3)}] /Contents ${ct} 0 R /Resources << /XObject << /Im0 ${im} 0 R >> >> >>`);
      obj(ct, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
      offs[im] = pos; add(`${im} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${j.w} /Height ${j.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.data.length} >>\nstream\n`);
      add(j.data); add('\nendstream\nendobj\n');
    });
    const total = 3 + n * 3, xr = pos; add(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let i = 1; i < total; i++) add(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
    add(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`);
    return new Blob(chunks, { type: 'application/pdf' });
  }

  function groupsOf(page, s) {
    const W = Math.round(PW * s), H = Math.round(PH * s), groups = [], byName = new Map();
    const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
    const bctx = bg.getContext('2d'); bctx.fillStyle = '#fff'; bctx.fillRect(0, 0, W, H);
    const children = [{ name: 'Background', canvas: bg }];
    page.els.forEach((el) => {
      const left = Math.round(el.x * s), top = Math.round(el.y * s);
      let layer;
      if (el.t === 'text') {
        if (!el.lines.length) return;
        const tw = Math.ceil((el.w + 4) * s), th = Math.ceil((el.h + el.size) * s);
        const c = document.createElement('canvas'); c.width = tw; c.height = th;
        const ctx = c.getContext('2d'); drawText(ctx, Object.assign({}, el), s, el.x, el.y);
        const col = hexRGB(el.color), ps = el.bold ? settings.psFontBold : settings.psFontRegular;
        layer = { name: el.name + ': ' + el.text.replace(/\s+/g, ' ').slice(0, 24), left, top, canvas: c,
          text: { text: el.text.replace(/\n/g, '\r'), transform: [1, 0, 0, 1, left, top], shapeType: 'box', boxBounds: [0, 0, el.w * s, Math.max(el.h, el.lineH) * s],
            antiAlias: 'smooth', style: { font: { name: ps }, fontSize: el.size * s, fillColor: col, leading: el.lineH * s, autoLeading: false, tracking: el.tracking || 0 },
            paragraphStyle: { justification: el.align === 'center' ? 'center' : el.align === 'right' ? 'right' : 'left', spaceAfter: (el.paraGap || 0) * s } } };
      } else {
        const w = Math.max(1, Math.round(el.w * s)), h = Math.max(1, Math.round(el.h * s));
        const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
        const e2 = Object.assign({}, el, { x: 0, y: 0 }); drawEl(ctx, e2, s);
        layer = { name: (el.t === 'img' ? (el.id && photos.get(el.id) ? 'Photo: ' : 'Photo placeholder: ') : 'Shape: ') + el.name, left, top, canvas: c };
      }
      const gname = el.group || 'Layers';
      if (!byName.has(gname)) { const g = { name: gname, opened: true, children: [] }; byName.set(gname, g); groups.push(g); }
      byName.get(gname).children.push(layer);
    });
    return { width: W, height: H, children: [...children, ...groups] };
  }

  function busy(msg, frac) {
    const b = $('#busy'); b.hidden = msg == null; if (msg != null) { $('#busyMsg').textContent = msg; $('#busyBar').style.width = Math.round((frac || 0) * 100) + '%'; }
  }
  const tick = () => new Promise((r) => setTimeout(r, 20));
  async function download(blob, name) {
    if (window.__WEB__) {                                    // 게시 웹 버전: 플랫폼 저장 기능을 쓴다
      const d = window.claude && await window.claude.use('downloads');
      if (!d) { toast('이 화면에서는 파일 저장을 쓸 수 없습니다. 저장소의 guidebook/index.html(파일 버전)을 쓰세요.'); return; }
      try { await d.save({ filename: name, data: blob }); }
      catch (e) { try { await d.save({ filename: name, data: new Uint8Array(await blob.arrayBuffer()) }); } catch (e2) { toast('저장하지 못했습니다: ' + (e2.message || e2)); } }
      return;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  const fileBase = () => (P.meta.region || 'guidebook').replace(/[^\w가-힣-]+/g, '_');

  // 인쇄 해상도 검사: 사진이 지면에 놓인 크기 기준 유효 dpi (cover 확대 기준)
  const PRINT_MIN_DPI = 200;
  function lowRes(pg) {
    const r = [];
    (pg.els || []).forEach((el) => {
      if (el.t !== 'img' || !el.id) return; const ph = photos.get(el.id); if (!ph) return;
      const dpi = Math.round(72 / (el.contain ? Math.min(el.w / ph.w, el.h / ph.h) : Math.max(el.w / ph.w, el.h / ph.h)));
      if (dpi < PRINT_MIN_DPI) r.push({ id: el.id, dpi });
    });
    return r;
  }
  function lowResAll(pages) { return pages.flatMap((pg, i) => lowRes(pg).map((x) => ({ ...x, page: i + 1 }))); }
  async function exportPSD() {
    try {
      await renderPreview();
      const pages = window.__pages, s = settings.dpi / 72, files = [];
      { const lr = lowResAll(pages); if (lr.length) toast(`⚠ 저해상도 사진 ${lr.length}장 (인쇄 ${PRINT_MIN_DPI}dpi 미만): ${lr.map((x) => x.page + '쪽 ' + x.dpi + 'dpi').join(', ')}`); }
      for (let i = 0; i < pages.length; i++) {
        busy(`PSD 만드는 중… ${i + 1}/${pages.length}`, i / pages.length); await tick();
        const doc = groupsOf(pages[i], s);
        doc.canvas = renderPage(pages[i], s);                 // 합성 이미지(탐색기·미리보기용)
        doc.imageResources = { resolutionInfo: { horizontalResolution: settings.dpi, horizontalResolutionUnit: 'PPI', widthUnit: 'Inches', verticalResolution: settings.dpi, verticalResolutionUnit: 'PPI', heightUnit: 'Inches' } };
        const buf = agPsd.writePsd(doc, { generateThumbnail: true, invalidateTextLayers: false });
        files.push({ name: `${String(i + 1).padStart(2, '0')}_${pages[i].name.replace(/[^\w가-힣-]+/g, '_').slice(0, 30)}.psd`, data: new Uint8Array(buf) });
      }
      busy('압축 파일 만드는 중…', 0.97); await tick();
      download(makeZip(files), `${fileBase()}_PSD.zip`); busy(null);
      toast(`PSD ${files.length}개가 들어 있는 ZIP을 저장했습니다.\n포토샵에서 열어 레이어(그룹)별로 수정하세요.`);
    } catch (e) { busy(null); console.error(e); toast('PSD 내보내기 실패: ' + e.message); }
  }

  async function exportPDF() {
    try {
      await renderPreview();
      const pages = window.__pages, s = 200 / 72, jp = [];
      { const lr = lowResAll(pages); if (lr.length) toast(`⚠ 저해상도 사진 ${lr.length}장 (인쇄 ${PRINT_MIN_DPI}dpi 미만): ${lr.map((x) => x.page + '쪽 ' + x.dpi + 'dpi').join(', ')}`); }
      for (let i = 0; i < pages.length; i++) {
        busy(`PDF 만드는 중… ${i + 1}/${pages.length}`, i / pages.length); await tick();
        const c = renderPage(pages[i], s), blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
        jp.push({ w: c.width, h: c.height, data: new Uint8Array(await blob.arrayBuffer()) });
      }
      download(makePdf(jp), `${fileBase()}.pdf`); busy(null); toast('PDF를 저장했습니다.');
    } catch (e) { busy(null); console.error(e); toast('PDF 내보내기 실패: ' + e.message); }
  }

  /* ------------------------------------------------------------------ 사진 검색 (Wikimedia Commons) */
  const OK_LIC = /^(CC0|CC BY|CC BY-SA|Public domain|PD|Attribution)/i;
  const strip = (h) => String(h || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  async function commonsSearch(q) {
    const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=40&gsrsearch='
      + encodeURIComponent(q + ' filetype:bitmap') + '&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1920';
    const r = await fetch(u); if (!r.ok) throw new Error('검색 서버 응답 ' + r.status);
    const j = await r.json(), pages = Object.values((j.query && j.query.pages) || {});
    const out = pages.map((p) => {
      const ii = p.imageinfo && p.imageinfo[0]; if (!ii || !/^image\/(jpeg|png)$/.test(ii.mime)) return null;
      const md = ii.extmetadata || {}, lic = strip(md.LicenseShortName && md.LicenseShortName.value);
      if (!OK_LIC.test(lic) || /NC|ND/.test(lic)) return null;
      if (ii.width < 1400) return null;                                   // 인쇄 200dpi 미만(가로 7in 기준) 제외
      const title = p.title.replace(/^File:/, '').replace(/\.\w+$/, '');
      const thumb = ii.thumburl || ii.url, small = /\/\d+px-/.test(thumb) ? thumb.replace(/\/\d+px-/, '/320px-') : thumb;
      let score = Math.min(ii.width, 3600) / 100 + (ii.width / ii.height >= 1.25 && ii.width / ii.height <= 2 ? 15 : 0) - (ii.width < 1600 ? 40 : 0)
        - (/map|logo|plan|floor|poster|diagram|stamp|flag|crest/i.test(title) ? 60 : 0) + (md.QualityImage ? 20 : 0) + (md.Categories && /Featured|Quality/i.test(md.Categories.value) ? 15 : 0);
      return { title, w: ii.width, h: ii.height, thumb, small, license: lic, artist: strip(md.Artist && md.Artist.value).slice(0, 80), page: ii.descriptionurl, score };
    }).filter(Boolean).sort((a, b) => b.score - a.score);
    return out;
  }
  async function takeCommons(hit, where) {
    const r = await fetch(hit.thumb); if (!r.ok) throw new Error('사진 내려받기 실패 ' + r.status);
    const id = await addBlob(await r.blob());
    P.credits = P.credits || {}; P.credits[id] = { title: hit.title, artist: hit.artist, license: hit.license, page: hit.page, src: hit.thumb, where };
    return id;
  }
  let pkFor = -1;
  function openPicker(i) {
    pkFor = i; const pl = P.places[i]; $('#picker').hidden = false; $('#pkQ').value = pl.nameEn || pl.titleKo; runPicker();
  }
  async function runPicker() {
    const g = $('#pkGrid'); g.innerHTML = '<div class="hint">검색 중…</div>';
    try {
      const res = await commonsSearch($('#pkQ').value);
      g.innerHTML = res.length ? '' : '<div class="hint">인쇄 해상도(폭 1400px 이상)·무료 라이선스 조건에 맞는 사진이 없습니다. 영어 검색어를 바꿔 보세요.</div>';
      res.forEach((h) => {
        const d = document.createElement('div'); d.className = 'pkc';
        d.innerHTML = `<img loading="lazy" src="${esc(h.small)}"><div><b>${h.w}×${h.h}</b> · ≈${Math.round(h.w / 7)}dpi · ${esc(h.license)}<br>${esc(h.artist || '저작자 미상')}</div>`;
        d.onclick = async () => { d.style.opacity = .5; try { const id = await takeCommons(h, P.places[pkFor].nameEn); P.places[pkFor].photos.push(id); renderPanel(); scheduleRender(); toast('사진을 추가했습니다 (출처는 마지막 페이지에 기록).'); } catch (e) { toast(e.message); } d.style.opacity = 1; };
        g.appendChild(d);
      });
    } catch (e) { g.innerHTML = `<div class="hint">검색 실패: ${esc(e.message)}<br>위키미디어 요청 제한이거나 이 화면에서 외부 접속이 막힌 경우입니다. 잠시 뒤 다시 시도하거나 사진을 직접 올려 주세요.</div>`; }
  }
  async function autoFillPhotos(btn) {
    const todo = P.places.filter((p) => !p.photos.length); if (!todo.length) { toast('사진이 비어 있는 장소가 없습니다.'); return; }
    btn.disabled = true; let n = 0;
    for (let k = 0; k < todo.length; k++) {
      busy(`대표 사진 고르는 중… ${k + 1}/${todo.length} ${todo[k].nameEn}`, k / todo.length);
      try {
        const res = await commonsSearch(todo[k].nameEn); const picks = [];
        res.forEach((h) => { if (h.score > 0 && picks.length < 3 && !picks.some((x) => x.title === h.title)) picks.push(h); });
        for (const h of picks) { todo[k].photos.push(await takeCommons(h, todo[k].nameEn)); n++; }
      } catch (e) { console.warn(e); }
    }
    busy(null); btn.disabled = false; renderPanel(); scheduleRender();
    toast(`사진 ${n}장을 골라 넣었습니다.\n각 장소의 사진을 꼭 눈으로 확인하고, 엉뚱한 사진은 × 로 지우세요.`);
  }
  $('#pkClose').onclick = () => { $('#picker').hidden = true; };
  $('#pkForm').onsubmit = (e) => { e.preventDefault(); runPicker(); };

  /* ------------------------------------------------------------------ AI 본문 초안 */
  const STYLE_SAMPLE = '알프스의 대표 예술가 조반니 세간티니의 작품을 한곳에 모은 세간티니 미술관은 장대한 돔 형태의 건물과 함께 생전 그가 바라보았던 자연의 빛을 그대로 담고 있습니다. 세간티니는 특유의 세밀한 붓질과 투명한 하늘빛 표현으로 알프스의 공기와 감성을 시각적으로 재현한 화가로, 그의 작품 세계를 가장 온전히 만날 수 있는 공간입니다.';
  async function aiDraft(pl, btn) {
    const smp = window.__WEB__ && window.claude ? await window.claude.use('sample') : null;
    if (!smp && !settings.apiKey) { toast(window.__WEB__ ? '이 화면에서는 AI 작성을 쓸 수 없습니다.' : '설정에서 Claude API 키를 먼저 입력하세요.'); return; }
    const prompt = `당신은 문화예술 여행사 "아트어라운드"의 가이드북 에디터입니다. 아래 장소의 소개글 초안을 한국어로 작성하세요.

[여행지] ${P.meta.region} ${P.meta.regionKo || ''}
[장소] ${pl.titleKo} (${pl.nameEn})
[꼭 넣을 키워드/메모] ${pl.keywords || '없음'}
${pl.body ? '[기존 초안 — 이를 다듬어 확장]\n' + pl.body : ''}

문체 기준(기존 가이드북 톤):
- 차분하고 품격 있는 안내문체. "~입니다/합니다" 종결. 과장·광고 문구 금지.
- 2~3개 문단, 전체 600~900자. 문단은 줄바꿈으로 구분. 제목·글머리표·마크다운 금지.
- 건축·작가·작품·공간 경험을 중심으로, 여행자가 현장에서 무엇을 보고 느낄지 구체적으로.
- 확실하지 않은 연도·수치·고유명사는 쓰지 말 것. 모르면 일반적 서술로 돌린다.
- 문체 샘플: ${STYLE_SAMPLE}

본문 텍스트만 출력하세요.`;
    btn.disabled = true; const old = btn.textContent; btn.textContent = '작성 중…';
    try {
      if (smp) {
        const out = await smp(prompt);
        pl.body = String(out.text || '').trim(); renderPanel(); scheduleRender(); toast('초안을 넣었습니다. 사실관계(연도·수치·고유명사)는 꼭 확인하세요.'); return;
      }
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': settings.apiKey.trim(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: settings.model, max_tokens: 1800, messages: [{ role: 'user', content: prompt }] })
      });
      const j = await r.json();
      if (!r.ok) throw new Error((j.error && j.error.message) || r.status);
      pl.body = j.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
      renderPanel(); scheduleRender(); toast('초안을 넣었습니다. 사실관계(연도·수치·고유명사)는 꼭 확인하세요.');
    } catch (e) { toast('AI 작성 실패: ' + e.message); btn.disabled = false; btn.textContent = old; }
  }

  /* ------------------------------------------------------------------ 편집 패널 */
  const openSecs = new Set(['meta', 'places']);
  function get(path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), P); }
  function set(path, v) { const ks = path.split('.'), last = ks.pop(); ks.reduce((o, k) => o[k], P)[last] = v; }

  const fld = (label, path, o) => {
    o = o || {}; const v = esc(get(path));
    const inp = o.area ? `<textarea rows="${o.area}" data-b="${path}" placeholder="${esc(o.ph || '')}">${v}</textarea>` : `<input type="${o.type || 'text'}" data-b="${path}" value="${v}" placeholder="${esc(o.ph || '')}">`;
    return `<label class="f">${label}${inp}</label>`;
  };
  const photoThumbs = (ids, owner) => `<div class="thumbs">${ids.map((id, i) => `<div class="th ${i === 0 && owner.hero ? 'hero' : ''}" title="${photos.has(id) ? '' : '사진 파일 없음 — 다시 올려주세요'}">${photos.has(id) ? `<img src="${URL.createObjectURL(photos.get(id).blob)}">` : '?'}<b data-act="rmph" data-i="${i}" ${owner.attr}>×</b>${owner.hero && i > 0 ? `<i data-act="hero" data-i="${i}" ${owner.attr}>대표</i>` : ''}</div>`).join('')}</div>`;

  function renderPanel() {
    const m = P.meta, sec = (id, title, inner) => `<details data-sec="${id}" ${openSecs.has(id) ? 'open' : ''}><summary>${title}</summary><div class="sec">${inner}</div></details>`;
    const themes = THEMES.map((t) => `<button title="${t.name}" data-act="theme" data-c="${t.c}" style="background:${t.c}"></button>`).join('');
    let h = '';
    h += sec('meta', '① 기본 정보 · 표지', `
      <div class="row">${fld('지역명 (영문, 표지·머리글)', 'meta.region')}${fld('지역명 (한글)', 'meta.regionKo')}</div>
      ${fld('부제', 'meta.subtitle')}
      <div class="row">${fld('날짜', 'meta.dates')}${fld('기간', 'meta.nights')}</div>
      ${fld('일정표 한 줄 소개', 'meta.tagline')}${fld('일정표 상단 배지 (선택)', 'meta.badge')}<label class="f"><span><input type="checkbox" data-bc="meta.showCredits" ${m.showCredits ? 'checked' : ''} style="display:inline;width:auto"> 마지막에 사진 출처(Photo Credits) 페이지 넣기</span></label>
      <label class="f">포인트 컬러<div class="colors"><input type="color" data-b="meta.accent" value="${esc(m.accent)}" style="width:44px;height:28px;padding:0">${themes}</div></label>
      <label class="f">표지 사진<input type="file" accept="image/*" data-act="coverFile"></label>
      ${P.coverPhoto ? photoThumbs([P.coverPhoto], { attr: 'data-own="cover"' }) : ''}`);
    h += sec('days', '② 일정표', `<div class="hint">한 줄 = 한 항목. 앞에 <b>10:30</b>처럼 시간을 쓰면 시간 열로, <b>@ 다보스 숙박</b>은 강조색 숙소 표시, <b>항목 | 메모</b>는 같은 줄 보조 메모입니다.</div>
      ${P.days.map((d, i) => `<div class="card"><h4>${esc(d.label)} <span><button class="small" data-act="dayup" data-i="${i}">↑</button><button class="small" data-act="daydown" data-i="${i}">↓</button><button class="small" data-act="daydel" data-i="${i}">삭제</button></span></h4>
        <div class="row">${fld('라벨', `days.${i}.label`)}${fld('날짜', `days.${i}.date`)}${fld('요일', `days.${i}.dow`)}</div>${fld('내용', `days.${i}.lines`, { area: 4 })}</div>`).join('')}
      <button data-act="dayadd">+ 일차 추가</button>`);
    h += sec('places', '③ 장소 페이지', `<button data-act="autophoto" style="margin-bottom:6px">✨ 빈 장소에 대표 사진 자동 선정</button><div class="hint">Wikimedia Commons에서 라이선스·해상도·가로형 기준으로 골라 넣습니다. 장소명이 영문 정식 명칭일수록 정확합니다. 반드시 눈으로 확인하세요.</div>
      ${P.places.map((p, i) => `<div class="card"><h4>${esc(p.titleKo || '새 장소')} <span><button class="small" data-act="plup" data-i="${i}">↑</button><button class="small" data-act="pldown" data-i="${i}">↓</button><button class="small" data-act="pldel" data-i="${i}">삭제</button></span></h4>
        <div class="row" style="align-items:flex-end"><div style="flex:0 0 70px">${fld('일차(0=안내)', `places.${i}.day`, { type: 'number' })}</div>${fld('한글 제목', `places.${i}.titleKo`)}</div>
        ${fld('영문 장소명', `places.${i}.nameEn`)}${fld('AI에 알려줄 키워드/메모', `places.${i}.keywords`, { ph: '건축가, 대표 작품, 꼭 언급할 내용' })}
        ${fld('본문', `places.${i}.body`, { area: 7 })}
        <div style="display:flex;gap:6px;margin-top:6px"><button data-act="ai" data-i="${i}">✨ AI로 본문 초안</button><span class="hint" style="align-self:center">${(p.body || '').length}자</span></div>
        ${photoThumbs(p.photos, { hero: true, attr: `data-own="pl${i}"` })}
        <button data-act="pick" data-i="${i}" style="margin-top:6px">🔍 사진 검색 (무료 라이선스)</button>
        <label class="f">사진 추가 (첫 장 = 대표 사진, 최대 5장 활용)<input type="file" accept="image/*" multiple data-act="plFile" data-i="${i}"></label></div>`).join('')}
      <button data-act="pladd">+ 장소 추가</button>`);
    h += sec('premium', '④ Premium Point (일정표 하단 박스)', `<label class="f"><input type="checkbox" data-bc="premium.on" ${P.premium.on ? 'checked' : ''} style="display:inline;width:auto"> 표시</label>
      ${fld('제목', 'premium.title')}${fld('설명', 'premium.desc', { area: 3 })}
      <label class="f">사진<input type="file" accept="image/*" data-act="premFile"></label>${P.premium.photo ? photoThumbs([P.premium.photo], { attr: 'data-own="prem"' }) : ''}`);
    h += sec('set', '⑤ 설정 · 폰트 · AI', `
      ${`<label class="f only-file">Claude API 키 (AI 본문용, 이 브라우저에만 저장)<input type="password" data-s="apiKey" value="${esc(settings.apiKey)}" placeholder="sk-ant-…"></label>`}
      <label class="f only-file">모델<select data-s="model"><option value="claude-sonnet-5-5" ${settings.model === 'claude-sonnet-5-5' ? 'selected' : ''}>Sonnet 5.5 (빠름)</option><option value="claude-opus-5-5" ${settings.model === 'claude-opus-5-5' ? 'selected' : ''}>Opus 5.5 (고품질)</option></select></label>
      <div class="hint">폰트는 디자이너 PC에 설치된 폰트 이름과 같아야 PSD에서 글자가 그대로 열립니다.</div>
      <label class="f">미리보기 폰트(패밀리명)<input data-s="font" value="${esc(settings.font)}"></label>
      <div class="row"><label class="f">PSD 폰트 이름(Regular)<input data-s="psFontRegular" value="${esc(settings.psFontRegular)}"></label><label class="f">PSD 폰트 이름(Bold)<input data-s="psFontBold" value="${esc(settings.psFontBold)}"></label></div>
      <label class="f">PSD 해상도<select data-s="dpi"><option value="150" ${settings.dpi == 150 ? 'selected' : ''}>150 dpi (가벼움)</option><option value="200" ${settings.dpi == 200 ? 'selected' : ''}>200 dpi</option><option value="300" ${settings.dpi == 300 ? 'selected' : ''}>300 dpi (인쇄용, 용량 큼)</option></select></label>
      <label class="f">폰트 파일 불러오기 (미리보기용, .ttf/.otf)<input type="file" accept=".ttf,.otf,.woff,.woff2" data-act="fontFile"></label>`);
    $('#panel').innerHTML = h;
  }

  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 4500); }

  function owned(el) {       // data-own → 사진 id 배열
    const o = el.dataset.own;
    if (o === 'cover') return { arr: [P.coverPhoto], rm: () => { P.coverPhoto = null; } };
    if (o === 'prem') return { arr: [P.premium.photo], rm: () => { P.premium.photo = null; } };
    return { arr: P.places[Number(o.slice(2))].photos };
  }

  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.b) { set(t.dataset.b, t.type === 'number' ? Number(t.value) : t.value); scheduleRender(); }
    else if (t.dataset.s) { settings[t.dataset.s] = t.dataset.s === 'dpi' ? Number(t.value) : t.value; saveSettings(); if (t.dataset.s === 'font') scheduleRender(); }
  });
  document.addEventListener('change', async (e) => {
    const t = e.target, a = t.dataset.act;
    if (t.dataset.bc) { set(t.dataset.bc, t.checked); scheduleRender(); }
    else if (a === 'coverFile') { const [id] = await addFiles(t.files); if (id) { P.coverPhoto = id; renderPanel(); scheduleRender(); } }
    else if (a === 'premFile') { const [id] = await addFiles(t.files); if (id) { P.premium.photo = id; renderPanel(); scheduleRender(); } }
    else if (a === 'plFile') { const ids = await addFiles(t.files); P.places[Number(t.dataset.i)].photos.push(...ids); renderPanel(); scheduleRender(); }
    else if (a === 'fontFile') {
      const f = t.files[0]; if (!f) return;
      const name = f.name.replace(/\.\w+$/, ''), face = new FontFace(name, await f.arrayBuffer());
      document.fonts.add(await face.load()); settings.font = name; saveSettings(); renderPanel(); scheduleRender(); toast(`폰트 "${name}" 적용 (미리보기 전용)`);
    }
  });
  document.addEventListener('toggle', (e) => { const d = e.target; if (d.dataset && d.dataset.sec) (d.open ? openSecs.add(d.dataset.sec) : openSecs.delete(d.dataset.sec)); }, true);
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-act]'); if (!t) return;
    const a = t.dataset.act, i = Number(t.dataset.i), mv = (arr, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
    const redo = () => { renderPanel(); scheduleRender(); };
    if (a === 'theme') { P.meta.accent = t.dataset.c; redo(); }
    else if (a === 'dayadd') { const n = P.days.length + 1; P.days.push({ label: 'Day ' + n, date: '', dow: '', lines: '' }); redo(); }
    else if (a === 'daydel') { P.days.splice(i, 1); redo(); }
    else if (a === 'dayup') { mv(P.days, -1); redo(); } else if (a === 'daydown') { mv(P.days, 1); redo(); }
    else if (a === 'pladd') { P.places.push({ id: uid(), day: P.days.length ? P.days.length : 1, titleKo: '새 장소', nameEn: 'Place', keywords: '', body: '', photos: [] }); redo(); }
    else if (a === 'pldel') { P.places.splice(i, 1); redo(); }
    else if (a === 'plup') { mv(P.places, -1); redo(); } else if (a === 'pldown') { mv(P.places, 1); redo(); }
    else if (a === 'ai') aiDraft(P.places[i], t);
    else if (a === 'pick') openPicker(i);
    else if (a === 'autophoto') autoFillPhotos(t);
    else if (a === 'rmph') { const o = owned(t); if (o.rm) o.rm(); else o.arr.splice(i, 1); redo(); }
    else if (a === 'hero') { const o = owned(t); const [x] = o.arr.splice(i, 1); o.arr.unshift(x); redo(); }
  });

  $('#zoom').addEventListener('input', renderPreview);
  $('#btnPsd').onclick = exportPSD; $('#btnPdf').onclick = exportPDF;
  /** 앱 안에서 띄우는 선택창 (게시 화면에서는 브라우저 기본 확인창이 막혀 있다) */
  function askChoice(msg, options) {
    return new Promise((res) => {
      $('#dlgMsg').textContent = msg;
      const box = $('#dlgBtns'); box.innerHTML = '';
      options.concat([{ label: '취소', value: null }]).forEach((o) => {
        const b = document.createElement('button'); b.textContent = o.label; if (o.primary) b.className = 'primary';
        b.onclick = () => { $('#dlg').hidden = true; res(o.value); }; box.appendChild(b);
      });
      $('#dlg').hidden = false;
    });
  }
  const resetTo = (proj) => { P = proj; renderPanel(); scheduleRender(); };
  $('#btnNew').onclick = async () => {
    if (await askChoice('현재 프로젝트를 지우고 새로 시작할까요?\n(저장하지 않은 내용은 사라집니다)', [{ label: '새로 시작', value: true, primary: true }])) resetTo(blankProject());
  };
  $('#btnSample').onclick = async () => {
    const opts = [];
    if (PRESET0) opts.push({ label: '시모세 (사진 포함)', value: 'preset', primary: true });
    opts.push({ label: '스위스 (사진 없음)', value: 'swiss', primary: !PRESET0 });
    const v = await askChoice('샘플을 불러올까요? 현재 내용은 사라집니다.', opts);
    if (v === 'preset') resetTo(JSON.parse(JSON.stringify(PRESET0))); else if (v === 'swiss') resetTo(sampleProject());
  };
  $('#btnSave').onclick = () => download(new Blob([JSON.stringify(P, null, 1)], { type: 'application/json' }), `${fileBase()}_project.json`);
  $('#btnLoad').onclick = () => $('#fileLoad').click();
  $('#fileLoad').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { P = JSON.parse(await f.text()); await restorePhotos(); renderPanel(); scheduleRender(); toast('프로젝트를 불러왔습니다. (사진은 이 브라우저에 저장된 것만 복원됩니다)'); } catch (err) { toast('불러오기 실패: ' + err.message); } };

  // 테스트·디버깅용
  window.GB = { commonsSearch, takeCommons, autoFillPhotos,  get P() { return P; }, set P(v) { P = v; }, sampleProject, renderPreview, exportPSD, buildPages, addFiles, renderPanel, photos };

  /* ------------------------------------------------------------------ 전체화면 뷰어 */
  const PRESET0 = window.__PRESET__ ? JSON.parse(JSON.stringify(window.__PRESET__.project)) : null;
  let vw = 0;
  async function showViewer(k) {
    const pages = window.__pages || buildPages(); vw = Math.max(0, Math.min(pages.length - 1, k));
    const v = $('#viewer'); v.hidden = false;
    const c = renderPage(pages[vw], 2.2); c.style.maxHeight = 'calc(100vh - 90px)'; c.style.maxWidth = '94vw'; c.style.width = 'auto'; c.style.height = 'auto';
    const box = $('#vwCanvas'); box.innerHTML = ''; box.appendChild(c);
    { const lr = lowRes(pages[vw]); $('#vwInfo').textContent = `${vw + 1} / ${pages.length}  ·  ${pages[vw].name}` + (lr.length ? `  ·  ⚠ 저해상도 ${lr.map((x) => x.dpi + 'dpi').join(', ')}` : '  ·  ✓ 인쇄 해상도'); }
  }
  $('#btnView').onclick = () => showViewer(0);
  $('#vwPrev').onclick = () => showViewer(vw - 1); $('#vwNext').onclick = () => showViewer(vw + 1);
  $('#vwClose').onclick = () => { $('#viewer').hidden = true; };
  document.addEventListener('keydown', (e) => {
    if ($('#viewer').hidden) return;
    if (e.key === 'ArrowRight') showViewer(vw + 1); else if (e.key === 'ArrowLeft') showViewer(vw - 1); else if (e.key === 'Escape') $('#viewer').hidden = true;
  });

  function b64blob(b64, type) { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); }
  (async function init() {
    if (window.__PRESET__) {                                  // 미리보기 전용 빌드: 프로젝트와 사진이 파일 안에 들어 있다
      P = window.__PRESET__.project;
      for (const [id, b64] of Object.entries(window.__PRESET__.photos || {})) await loadPhotoBlob(id, b64blob(b64, 'image/jpeg'));
      document.body.classList.add(window.__WEB__ ? 'web-mode' : 'preview-only');
    } else {
      if (!P.places || !P.days || !P.meta) P = blankProject();
      await restorePhotos();
    }
    renderPanel(); renderPreview();
  })();
})();
