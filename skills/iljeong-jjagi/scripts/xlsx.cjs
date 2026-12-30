#!/usr/bin/env node
/* plan.json(또는 일정 프로그램의 '백업' 내용)을 르뮤제 양식의 산출내역서(엑셀)로 만든다.
 *
 *   node xlsx.cjs plan.json 산출내역서.xlsx [--plan B | --all]
 *
 * --plan은 비교안 하나, --all은 모든 안을 시트로 나눠 담는다. 회사 정보와 머리글 그림은 private/에서 읽는다.
 */
const fs = require('fs'), path = require('path'), CORE = require('../assets/core.js'), XLSXDOC = require('../assets/xlsx.js');
const die = m => { console.error(m); process.exit(1); };
const a = process.argv.slice(2), all = a.includes('--all') && !!a.splice(a.indexOf('--all'), 1), k = a.indexOf('--plan'), pick = k < 0 ? null : a.splice(k, 2)[1];
if (a.length !== 2 || !/\.xlsx$/i.test(a[1])) die('사용법: node xlsx.cjs plan.json 산출내역서.xlsx [--plan B | --all]');
let p; try { p = JSON.parse(fs.readFileSync(a[0], 'utf8')); } catch (e) { die('JSON을 읽지 못했습니다: ' + e.message); }
if (!p.days?.length || !p.budget?.length) die('산출내역서에는 days와 budget이 필요합니다');
let L = [p, ...(p.alts || []).map((x, i) => CORE.applyAlt(p, x, i).t)];
if (pick) { L = L.filter(t => (t.label || '').startsWith(pick)); if (!L.length) die(`비교안 '${pick}'이 없습니다`); } else if (!all) L = [p];
const pv = f => path.join(__dirname, '../private', f), img = [pv('letterhead.png'), path.join(__dirname, '../assets/logo.png')].find(f => fs.existsSync(f)), b = fs.readFileSync(img);
const co = fs.existsSync(pv('company.json')) ? JSON.parse(fs.readFileSync(pv('company.json'), 'utf8')) : {};
fs.writeFileSync(a[1], XLSXDOC.make(L, { co, img: { data: new Uint8Array(b), w: b.readUInt32BE(16), h: b.readUInt32BE(20) } }));
console.log('생성: ' + path.resolve(a[1]));
L.forEach(t => { const s = XLSXDOC.sheet(t, co); console.log(`  ${t.label || '기본'}: 전체 ${s.total.toLocaleString()}원, 1인 ${s.per.toLocaleString()}원 (여행 진행 수수료 ${Math.round(s.rest).toLocaleString()}원)`); if (s.rest < 0) console.log('  주의: 견적가가 원가보다 낮습니다'); });
