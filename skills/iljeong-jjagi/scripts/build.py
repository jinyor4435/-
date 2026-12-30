#!/usr/bin/env python3
"""일정 데이터(JSON)를 점검하고 일정짜기 앱(단일 HTML)으로 만든다.

  python3 build.py plan.json 결과.html          점검 후 생성
  python3 build.py plan.json --check            점검만
  python3 build.py plan.json 현장.html --field  인솔자용 화면만 (원가·견적·비교안을 뺀다)
  --hwp를 붙이면 화면에 '한글 일정표' 버튼이 생긴다. 결과 옆 hwp/ 폴더도 함께 올려야 한다
  --sync를 붙이면 claude.ai 저장소와 연동한다. 화면에서 원가를 빼고, 저장소에 넣을 자료를 결과 옆 store/에 만든다
  --public을 붙이면 private/company.json의 회사 정보를 넣지 않는다

오류가 있으면 만들지 않고 종료 코드 1. 경고는 알리되 만든다.
"""
import base64, datetime as dt, hashlib, html, json, pathlib, re, shutil, subprocess, sys, time

ROOT = pathlib.Path(__file__).resolve().parent.parent

TYPES = {"expo", "visit", "learn", "meal", "move", "stay"}
STATES = {"ok", "book", "ask", "tbd"}
WEEK = "월화수목금토일"


def mins(v):
    if not isinstance(v, str) or not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", v):
        raise ValueError(v)
    return int(v[:2]) * 60 + int(v[3:])


def day(v):
    if not isinstance(v, str) or not re.fullmatch(r"\d{4}-\d\d-\d\d", v):
        raise ValueError(v)
    return dt.date.fromisoformat(v)


def num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and v >= 0


def check(p):
    err, warn = [], []
    for k in ("id", "title", "dest", "start", "people", "days"):
        if not p.get(k):
            err.append(f"필수 항목이 없습니다: {k}")
    if err:
        return err, warn
    try:
        start = day(p["start"])
    except ValueError:
        return [f"start 날짜 형식 오류: {p['start']}"], warn
    if not (isinstance(p["people"], int) and p["people"] > 0):
        err.append("people은 1 이상의 정수여야 합니다")
    ev = p.get("event")
    if ev:
        try:
            if day(ev["from"]) > day(ev["to"]):
                err.append("event 기간의 시작이 끝보다 늦습니다")
            if not ev["name"]:
                err.append("event.name이 비었습니다")
        except (KeyError, ValueError) as e:
            err.append(f"event에는 name, from, to가 필요합니다 ({e})")
            ev = None

    for i, d in enumerate(p["days"]):
        date = start + dt.timedelta(days=i)
        wd, last, rows = WEEK[date.weekday()], None, []
        for x in d.get("items", []):
            at = f"{i+1}일차({date.month}/{date.day} {wd}) {x.get('name', '이름 없음')}"
            if not x.get("name"):
                err.append(f"{at}: name이 없습니다")
            if x.get("type") not in TYPES:
                err.append(f"{at}: type은 {sorted(TYPES)} 중 하나여야 합니다")
            if x.get("st", "ok") not in STATES:
                err.append(f"{at}: st는 {sorted(STATES)} 중 하나여야 합니다")
            try:
                s, e = mins(x.get("s")), mins(x.get("e"))
                o = mins(x["open"]) if x.get("open") else 0
                c = mins(x["close"]) if x.get("close") else 1440
            except ValueError as bad:
                err.append(f"{at}: 시각은 HH:MM이어야 합니다 ({bad})")
                continue
            if e <= s:
                err.append(f"{at}: 종료가 시작보다 빠릅니다")
            if wd in x.get("closed", ""):
                err.append(f"{at}: {wd}요일은 휴무입니다")
            if s < o or e > c:
                err.append(f"{at}: 영업시간({x.get('open','')}~{x.get('close','')}) 밖입니다")
            if ev and x.get("type") == "expo" and (ev.get("match") or ev["name"]) in x.get("name", ""):
                if not day(ev["from"]) <= date <= day(ev["to"]):
                    err.append(f"{at}: 행사 기간 밖입니다")
            rows.append((s, e, at, x))
        rows.sort(key=lambda r: r[0])
        for r in rows:
            if last and r[0] < last[1]:
                err.append(f"{r[2]}: '{last[3]['name']}'과 시간이 겹칩니다")
            if last and r[0] == last[1] and "move" not in (r[3].get("type"), last[3].get("type")):
                a, b = last[3].get("place"), r[3].get("place")
                if a and b and a.split(" (")[0] != b.split(" (")[0]:
                    warn.append(f"{r[2]}: 앞 일정과 장소가 다른데 이동 시간이 없습니다")
            if not last or r[1] > last[1]:
                last = r
        if not rows:
            warn.append(f"{i+1}일차에 일정이 없습니다")
        elif not any(r[3].get("type") == "meal" for r in rows):
            warn.append(f"{i+1}일차에 식사가 없습니다")

    cur = (p.get("currency") or {}).get("code", "KRW")
    if p.get("currency") and not all(p["currency"].get(k) for k in ("code", "name", "unit")):
        err.append("currency에는 code, name, unit이 필요합니다")
    if cur != "KRW" and not (num(p.get("rate")) and p["rate"] > 0):
        err.append("외화를 쓰면 rate(현지 통화 1단위당 원)가 필요합니다")
    for b in p.get("budget", []):
        n = b.get("name", "예산")
        if b.get("cur") not in {"KRW", cur}:
            err.append(f"예산 '{n}': cur는 KRW 또는 {cur}여야 합니다")
        if b.get("per") not in ("p", "g", "r"):
            err.append(f"예산 '{n}': per는 p(1인), g(단체), r(객실)이어야 합니다")
        if not num(b.get("price")) or not num(b.get("qty")):
            err.append(f"예산 '{n}': price와 qty는 0 이상의 숫자여야 합니다")
    for t in p.get("todo", []):
        try:
            if day(t.get("due")) > start:
                warn.append(f"할 일 '{t.get('text')}': 기한이 출발일보다 늦습니다")
        except ValueError:
            err.append(f"할 일 '{t.get('text')}': due 날짜 형식 오류")
    for x in p.get("hotels", []):
        if not (x.get("name") and num(x.get("min")) and num(x.get("max")) and x["min"] <= x["max"]):
            err.append(f"호텔 '{x.get('name')}': name과 min ≤ max(분)가 필요합니다")
    if p.get("hotel") and p.get("hotels") and p["hotel"] not in [x.get("name") for x in p["hotels"]]:
        err.append("hotel이 hotels 목록에 없습니다")
        for k, v in x.get("legs", {}).items():
            if not num(v.get("min")):
                err.append(f"호텔 '{x['name']}'의 이동 구간 {k}: min(분)이 필요합니다")
    # 단체 이동 수단을 정했으면 다른 교통편이 섞이지 않았는지 본다
    if p.get("vehicle"):
        other = r"전철|지하철|유리카모메|시내버스|노선버스|택시|도보로|걸어"
        for i, d in enumerate(p["days"], 1):
            for x in d.get("items", []):
                air = x.get("air", bool(re.search(r"공항|직항|입국|출국|귀국", x["name"])) and x.get("via") != p["vehicle"])
                if x.get("type") == "move" and not air and x.get("via") != p["vehicle"]:
                    err.append(f"{i}일차 '{x['name']}': 이동은 {p['vehicle']}여야 합니다 (지금: {x.get('via') or '없음'})")
                elif x.get("type") != "move" and x.get("via") and re.search(other, x["via"]) or x.get("type") == "move" and re.search(other, x.get("desc", "")):
                    err.append(f"{i}일차 '{x['name']}': {p['vehicle']}가 아닌 교통편이 적혀 있습니다")
    keys = {x["leg"] for d in p["days"] for x in d.get("items", []) if x.get("leg")}
    for d in p["days"]:
        for x in d.get("items", []):
            if x.get("leg") and x.get("dir") not in ("out", "back"):
                err.append(f"'{x['name']}': leg가 있으면 dir(out 호텔 출발·back 호텔 도착)이 필요합니다")
    for x in p.get("hotels", []):
        lack = keys - set(x.get("legs", {}))
        if lack:
            warn.append(f"호텔 '{x['name']}': 이동 시간 없음 ({', '.join(sorted(lack))}). 이 호텔로 바꾸면 이동 시각은 그대로 남습니다")
    for x in p.get("backups", []):
        if not (isinstance(x.get("day"), int) and 1 <= x["day"] <= len(p["days"]) and x.get("when") and (x.get("tip") or x.get("name") and x.get("replace"))):
            err.append(f"비상 계획 '{x.get('when')}': day, when과 tip 또는 (replace, name)이 필요합니다")
    for k in ("contacts", "emergency"):
        if any(not (x.get("name") and x.get("tel")) for x in p.get(k, [])):
            err.append(f"{k}에는 name과 tel이 필요합니다")
    for x in p.get("culture", []):
        if not x.get("name") or not 1 <= x.get("day", 1) <= len(p["days"]):
            err.append(f"탐방지 '{x.get('name')}': name과 올바른 day(1부터)가 필요합니다")
        for k in ("s", "e", "open", "close"):
            try:
                x.get(k) and mins(x[k])
            except ValueError:
                err.append(f"탐방지 '{x.get('name')}': {k} 시각 형식 오류")
    for x in p.get("places", []):
        if not (x.get("name") and num(x.get("min")) and x["min"] > 0 and x.get("type", "visit") in TYPES):
            err.append(f"후보지 '{x.get('name')}': name, min(분), type을 확인하세요")
    for k, n in (("missions", 3), ("checks", 2), ("sources", 2)):
        if any(not isinstance(x, list) or len(x) != n for x in p.get(k, [])):
            err.append(f"{k}의 각 줄은 {n}칸짜리 목록이어야 합니다")
    for x in p.get("sources", []):
        if len(x) == 2 and not re.match(r"https?://", str(x[1])):
            err.append(f"출처 '{x[0]}': http(s) 주소가 아닙니다")
    if not p.get("sources"):
        warn.append("출처가 없습니다. 조사한 사실이 있으면 sources에 적으세요")
    return err, warn


def core(p, body):
    """화면과 같은 계산(assets/core.js)을 돌린다."""
    js = f"const C=require({json.dumps(str(ROOT / 'assets/core.js'))}),p=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(JSON.stringify((()=>{{{body}}})()))"
    r = subprocess.run(["node", "-e", js], input=json.dumps(p), capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr.strip()[-600:])
    return json.loads(r.stdout)


def total(p):
    """견적가 전체: 원가(예비비 5% 포함)에 마진을 더해 올림한 1인 금액 × 인원"""
    return core(p, "p.budget??=[];return C.price(p)")["total"]


def check_variants(p):
    """비교안, 비상 계획, 호텔 바꾸기를 실제로 적용해 보고 같은 점검을 돌린다."""
    err, warn = [], []
    p = {**p, "budget": p.get("budget", [])}
    rows = core(p, """const o=[];(p.alts||[]).forEach((a,i)=>{const r=C.applyAlt(p,a,i);o.push(['비교안 '+a.label,r.t,r.miss,1])});
(p.backups||[]).forEach((b,i)=>{if(!b.name)return;const t=structuredClone(p),ok=C.swap(t,t.backups[i]);o.push(['비상 계획 '+b.when+' → '+b.name,t,ok?[]:[b.replace],1])});
(p.hotels||[]).forEach(x=>{if(x.name==p.hotel)return;const t=structuredClone(p);C.setHotel(t,x.name);o.push(['호텔 변경 '+x.name,t,[],0])});return o""")
    for name, t, miss, hard in rows:
        for x in miss:
            err.append(f"{name}: '{x}'를 찾지 못했습니다")
        (err if hard else warn).extend(f"{name}: {x}" for x in check(t)[0])
    return err, warn


def check_rfp(p):
    """제안요청서 한도와 대응표. 한도를 어기면 탈락·감점 사유라 오류로 막는다."""
    err, warn, r = [], [], p.get("rfp")
    if not r:
        return err, warn
    if not r.get("name"):
        err.append("rfp.name(제안요청서 제목)이 없습니다")
    lim, n = r.get("limits", {}), len(p["days"])
    first = day(p["start"])
    last = first + dt.timedelta(days=n - 1)
    try:
        if lim.get("from") and first < day(lim["from"]) or lim.get("to") and last > day(lim["to"]):
            err.append(f"제안요청서 기간({lim.get('from','')} ~ {lim.get('to','')})을 벗어납니다: {first} ~ {last}")
    except ValueError as e:
        err.append(f"rfp.limits 날짜 형식 오류: {e}")
    if lim.get("days") and lim["days"] != n:
        err.append(f"제안요청서는 {lim['days']}일인데 일정은 {n}일입니다")
    if lim.get("people") and lim["people"] != p["people"]:
        err.append(f"제안요청서는 {lim['people']}명인데 일정은 {p['people']}명입니다")
    if lim.get("total") and total(p) > lim["total"]:
        err.append(f"전체 예산 {total(p):,.0f}원이 한도 {lim['total']:,.0f}원을 넘습니다")
    if lim.get("per") and total(p) / p["people"] > lim["per"]:
        err.append(f"1인당 예산 {total(p)/p['people']:,.0f}원이 한도 {lim['per']:,.0f}원을 넘습니다")
    rows = r.get("rows", [])
    if not rows:
        err.append("rfp.rows(요구사항 대응표)가 비었습니다")
    for x in rows:
        if not x.get("ask") or not x.get("answer") or x.get("state") not in ("ok", "ask", "no"):
            err.append(f"대응표 '{x.get('ask')}': ask, answer와 state(ok·ask·no)가 필요합니다")
        elif x["state"] == "no":
            warn.append(f"미반영 요구사항: {x['ask']}")
        if not x.get("src"):
            warn.append(f"대응표 '{x.get('ask')}': 제안요청서의 쪽·항목(src)이 없습니다")
    return err, warn


def pic(f):
    b = f.read_bytes()
    return {"b": base64.b64encode(b).decode(), "w": int.from_bytes(b[16:20], "big"), "h": int.from_bytes(b[20:24], "big")}


def pdf_engine(to):
    """참고파일 PDF를 화면에서 읽는 pdf.js. 처음 한 번 npm에서 받아 둔다. 글꼴표는 한국어·일본어만 담는다."""
    c = pathlib.Path.home() / ".cache/iljeong-jjagi/pdfjs-5.4.624"
    if not (c / "package/legacy/build/pdf.min.mjs").exists():
        c.mkdir(parents=True, exist_ok=True)
        subprocess.run(["npm", "pack", "pdfjs-dist@5.4.624", "--silent"], cwd=c, check=True, stdout=subprocess.DEVNULL)
        subprocess.run(["tar", "xzf", "pdfjs-dist-5.4.624.tgz"], cwd=c, check=True)
    p = c / "package"
    to.mkdir(exist_ok=True)
    for a, b in (("legacy/build/pdf.min.mjs", "pdf.min.mjs"), ("legacy/build/pdf.worker.min.mjs", "pdf.worker.min.mjs"), ("LICENSE", "LICENSE.txt"), ("wasm/openjpeg.wasm", "openjpeg.wasm"), ("wasm/jbig2.wasm", "jbig2.wasm")):
        shutil.copyfile(p / a, to / b)
    keep = re.compile(r"(KSC|UniKS|Adobe-Korea1|UniJIS-U|Adobe-Japan1|90msp?-RKSJ|EUC-[HV]\.|[HV]\.bcmap$)")
    d = {f.stem: base64.b64encode(f.read_bytes()).decode() for f in sorted((p / "cmaps").glob("*.bcmap")) if keep.match(f.name)}
    (to / "cmaps.js").write_text("/* Adobe CMap Resources, BSD-3-Clause */\nconst D=" + json.dumps(d) + ";export class Factory{async fetch({name}){if(!D[name])throw Error('no cmap '+name);return{cMapData:Uint8Array.from(atob(D[name]),c=>c.charCodeAt(0)),isCompressed:true}}}", encoding="utf-8")


def write_store(p, company, to, pid):
    """저장 연동: 원가가 든 일정은 저장소에 넣을 파일로 빼고, 화면에는 원가 없는 사본만 돌려준다."""
    if not re.fullmatch(r"[A-Za-z0-9_.~:@+-]{1,150}", pid):
        sys.exit("오류: --sync에는 id를 영문, 숫자, -, _로만 적어야 합니다")
    js = """const S=require(%s),L=p.alts||[];p.id=%s;const places=p.places;delete p.places;const a=structuredClone(p);delete a.alts;if(L.length)a.group=a.id;
const T=[a,...L.map((x,i)=>C.applyAlt({...a},x,i).t)];T.forEach((t,k)=>{let n=0;const id=(x,c)=>x.id??=c+k+'-'+(n++).toString(36);t.rate??=1;
t.days.forEach(d=>d.items.forEach(x=>{id(x,'i');for(const q of['desc','place','closed'])x[q]??='';x.st??='ok'}));(t.budget??=[]).forEach(x=>{id(x,'b');x.on??=true});(t.todo??=[]).forEach(x=>{id(x,'t');x.done??=false})});T[0].live=true;
return{trips:T,copy:S.strip(T[0]),view:{...S.strip(T[0]),mode:'sync',...(places?{places}:{})}}""" % (json.dumps(str(ROOT / "assets/sync.js")), json.dumps(pid))
    r = core(p, js)
    shutil.rmtree(to, ignore_errors=True)
    to.mkdir()
    now, head, docs = int(time.time() * 1000), ROOT / "private/letterhead.png", {}
    for t in r["trips"]:
        docs[f"office/{t['id']}"] = {"v": now, "t": t}
    docs[f"field/{r['copy']['id']}"] = {"at": now, "t": r["copy"]}
    pf = ROOT / "private/prices.json"
    docs["config/company"] = {"co": company, "head": pic(head) if head.exists() else None, "prices": json.loads(pf.read_text(encoding="utf-8"))["항목"] if pf.exists() else []}
    for k, v in docs.items():
        f = to / (k.replace("/", "__").replace(":", "_") + ".json")
        f.write_text(json.dumps(v, ensure_ascii=False), encoding="utf-8")
        print(f"저장소에 넣을 것: {k} ← {f}")
    return r["view"]


def main():
    field, public, hwp, sync = (x in sys.argv for x in ("--field", "--public", "--hwp", "--sync"))
    sys.argv = [x for x in sys.argv if x not in ("--field", "--public", "--hwp", "--sync")]
    if len(sys.argv) != 3 or sync and (field or public):
        sys.exit(__doc__)
    try:
        p = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        sys.exit(f"JSON 형식 오류: {e}")
    err, warn = check(p)
    if not err:
        try:
            for f in (check_rfp, check_variants):
                e, more = f(p)
                err += e
                warn += more
        except FileNotFoundError:
            sys.exit("오류: node가 필요합니다")
    for x in err:
        print("오류:", x)
    for x in warn:
        print("경고:", x)
    if err:
        sys.exit(1)
    c = core({**p, "budget": p.get("budget", [])}, "return[[p.label||'기본',C.price(p)],...(p.alts||[]).map((a,i)=>[a.label,C.price(C.applyAlt(p,a,i).t)])]")
    print(f"점검 통과: {len(p['days'])}일")
    for name, x in c:
        print(f"  {name}: 1인 견적가 {x['per']:,.0f}원, 전체 {x['total']:,.0f}원 (원가 {x['cost']:,.0f}원)")
    if sys.argv[2] == "--check":
        return
    if field:
        keep = ("id", "title", "label", "dest", "start", "people", "tz", "hotel", "contacts", "emergency", "backups", "days")
        q = {k: p[k] for k in keep if k in p}
        q["hotels"] = [{k: h[k] for k in ("name", "ja", "tel", "min", "max") if k in h} for h in p.get("hotels", []) if h["name"] == p.get("hotel")]
        p = {**q, "budget": [], "todo": [], "mode": "field"}
    full = json.loads(json.dumps(p))
    # 내용이 바뀌면 id도 바뀌어, 브라우저에 저장된 이전 수정본을 덮어쓰지 않는다
    raw = json.dumps(p, ensure_ascii=False, sort_keys=True)
    p["id"] = f"{p['id']}-{hashlib.sha256(raw.encode()).hexdigest()[:8]}"
    def js(v):
        return json.dumps(v, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    cf = ROOT / "private/company.json"
    company = json.loads(cf.read_text(encoding="utf-8")) if cf.exists() and not public and not field else {}
    meta = f"{p['dest']} {len(p['days'])}일 일정 플래너. 노란 머리띠 아래 날짜별 시간표가 있고, 일정 편집, 시간 겹침·휴무일 점검, 자동 배치, 예산 계산, 준비 체크리스트를 제공한다. Trip itinerary planner."
    sync_js = ""
    if sync:
        pdf_engine(pathlib.Path(sys.argv[2]).resolve().parent / "pdf")
        p = write_store(full, company, pathlib.Path(sys.argv[2]).resolve().parent / "store", p["id"])
        company, sync_js = {}, (ROOT / "assets/sync.js").read_text(encoding="utf-8")
    fill = {"__SYNC__": sync_js, "__REFS__": (ROOT / "assets/refs.js").read_text(encoding="utf-8") if sync else "", "__RF__": "true" if sync else "false", "__TITLE__": html.escape(("현장용 " if field else "") + p["title"]), "__META__": html.escape(meta), "__DATA__": js(p), "__COMPANY__": js(company),
            "__CORE__": (ROOT / "assets/core.js").read_text(encoding="utf-8"), "__HWPDOC__": "", "__HW__": "false", "__XLSXDOC__": "", "__LOGO__": "null", "__HEAD__": "null"}
    if not field:
        fill["__XLSXDOC__"] = (ROOT / "assets/xlsx.js").read_text(encoding="utf-8")
        fill["__LOGO__"] = js(pic(ROOT / "assets/logo.png"))
        head = ROOT / "private/letterhead.png"
        if head.exists() and not public and not sync:
            fill["__HEAD__"] = js(pic(head))
    if hwp and not field:
        eng = pathlib.Path(subprocess.run(["node", str(ROOT / "scripts/hwp.cjs"), "--engine"], check=True, capture_output=True, text=True).stdout.strip())
        to = pathlib.Path(sys.argv[2]).resolve().parent / "hwp"
        to.mkdir(exist_ok=True)
        for a, b in (("rhwp.js", "rhwp.js"), ("rhwp_bg.wasm", "rhwp_bg.wasm"), ("LICENSE", "LICENSE.txt")):
            shutil.copyfile(eng / a, to / b)
        fill["__HW__"] = "true"
        fill["__HWPDOC__"] = (ROOT / "assets/hwpdoc.js").read_text(encoding="utf-8")
    tpl = (ROOT / "assets/template.html").read_text(encoding="utf-8")
    out = pathlib.Path(sys.argv[2])
    out.write_text(re.sub("|".join(fill), lambda m: fill[m[0]], tpl), encoding="utf-8")
    print("생성:", out.resolve())


if __name__ == "__main__":
    main()
