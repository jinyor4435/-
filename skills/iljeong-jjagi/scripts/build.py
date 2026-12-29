#!/usr/bin/env python3
"""일정 데이터(JSON)를 점검하고 일정짜기 앱(단일 HTML)으로 만든다.

  python3 build.py plan.json 결과.html          점검 후 생성
  python3 build.py plan.json --check            점검만

오류가 있으면 만들지 않고 종료 코드 1. 경고는 알리되 만든다.
"""
import datetime as dt, hashlib, html, json, pathlib, re, sys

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
        if b.get("per") not in ("p", "g"):
            err.append(f"예산 '{n}': per는 p(1인) 또는 g(단체)여야 합니다")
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


def total(p):
    rate = p.get("rate", 1)
    return sum(b["price"] * b["qty"] * (rate if b["cur"] != "KRW" else 1) * (p["people"] if b["per"] == "p" else 1)
               for b in p.get("budget", []) if b.get("on", True)) * 1.05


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


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    try:
        p = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        sys.exit(f"JSON 형식 오류: {e}")
    err, warn = check(p)
    if not err:
        err, more = check_rfp(p)
        warn += more
    for x in err:
        print("오류:", x)
    for x in warn:
        print("경고:", x)
    if err:
        sys.exit(1)
    won = total(p)
    print(f"점검 통과: {len(p['days'])}일, 예산(예비비 5% 포함) 전체 {won:,.0f}원, 1인당 {won/p['people']:,.0f}원")
    if sys.argv[2] == "--check":
        return
    # 내용이 바뀌면 id도 바뀌어, 브라우저에 저장된 이전 수정본을 덮어쓰지 않는다
    raw = json.dumps(p, ensure_ascii=False, sort_keys=True)
    p["id"] = f"{p['id']}-{hashlib.sha256(raw.encode()).hexdigest()[:8]}"
    data = json.dumps(p, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    meta = f"{p['dest']} {len(p['days'])}일 일정 플래너. 노란 머리띠 아래 날짜별 시간표가 있고, 일정 편집, 시간 겹침·휴무일 점검, 자동 배치, 예산 계산, 준비 체크리스트를 제공한다. Trip itinerary planner."
    fill = {"__TITLE__": html.escape(p["title"]), "__META__": html.escape(meta), "__DATA__": data}
    tpl = (pathlib.Path(__file__).parent.parent / "assets/template.html").read_text(encoding="utf-8")
    out = pathlib.Path(sys.argv[2])
    out.write_text(re.sub("|".join(fill), lambda m: fill[m[0]], tpl), encoding="utf-8")
    print("생성:", out.resolve())


if __name__ == "__main__":
    main()
