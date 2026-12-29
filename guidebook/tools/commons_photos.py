#!/usr/bin/env python3
"""위키미디어 커먼즈 사진 검색·다운로드 (가이드북용, 인쇄 해상도 기준).

사용법
  python3 commons_photos.py search "Shiroyama Kagoshima" [--min-width 2400] [--limit 12] [--out res.json]
  python3 commons_photos.py get res.json 0 out.jpg        # 검색 결과의 0번 원본을 받아 저장
  python3 commons_photos.py get-url <원본URL> out.jpg      # URL로 직접

규칙
- 라이선스: CC0 / CC BY / CC BY-SA / 퍼블릭도메인만 (NC·ND 제외)
- 인쇄 기준: 가로 7in(히어로) 기준 200dpi → 폭 1400px 이상, 300dpi → 2100px 이상
- 429(요청 과다)가 나면 오래 기다렸다 한 번에 하나씩 받는다. 연속 호출 금지.
"""
import json, re, sys, time, urllib.parse, urllib.request

UA = 'guidebook-photo-picker/1.0 (art travel guidebook tool)'
OK = re.compile(r'^(CC0|CC BY|CC BY-SA|Public domain|PD)', re.I)
BAD_TITLE = re.compile(r'map|logo|plan|floor|poster|diagram|stamp|flag|crest|icon|sign', re.I)


def _get(url, tries=4, wait=20):
    err = None
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=40).read()
        except Exception as e:  # 429 포함
            err = e
            time.sleep(wait * (i + 1))
    raise err


def _txt(h):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]*>', '', h or '')).strip()


def search(q, min_width=1400, limit=12):
    u = ('https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=40'
         '&gsrsearch=' + urllib.parse.quote(q + ' filetype:bitmap') +
         '&prop=imageinfo&iiprop=url|size|mime|extmetadata')
    j = json.loads(_get(u))
    out = []
    for p in (j.get('query', {}).get('pages', {}) or {}).values():
        ii = (p.get('imageinfo') or [None])[0]
        if not ii or ii['mime'] not in ('image/jpeg', 'image/png'):
            continue
        md = ii.get('extmetadata', {})
        lic = _txt(md.get('LicenseShortName', {}).get('value'))
        if not OK.match(lic) or re.search('NC|ND', lic):
            continue
        title = re.sub(r'\.\w+$', '', p['title'][5:])
        w, h = ii['width'], ii['height']
        if w < min_width:
            continue
        r = w / h
        score = min(w, 4000) / 100 + (15 if 1.25 <= r <= 2 else 0) - (60 if BAD_TITLE.search(title) else 0)
        out.append(dict(title=title, w=w, h=h, dpi_at_7in=round(w / 7), license=lic,
                        artist=_txt(md.get('Artist', {}).get('value'))[:80],
                        page=ii['descriptionurl'], url=ii['url'], score=round(score, 1)))
    return sorted(out, key=lambda x: -x['score'])[:limit]


def download(url, path):
    for i in range(5):
        data = _get(url, tries=1)
        if data[:2] == b'\xff\xd8' or data[:4] == b'\x89PNG':
            open(path, 'wb').write(data)
            return len(data)
        time.sleep(90 * (i + 1))
    raise RuntimeError('이미지를 받지 못했습니다(요청 제한). 시간을 두고 다시 시도하세요.')


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a:
        print(__doc__); sys.exit(1)
    if a[0] == 'search':
        mw = int(a[a.index('--min-width') + 1]) if '--min-width' in a else 1400
        lim = int(a[a.index('--limit') + 1]) if '--limit' in a else 12
        res = search(a[1], mw, lim)
        if '--out' in a:
            json.dump(res, open(a[a.index('--out') + 1], 'w'), ensure_ascii=False, indent=1)
        for i, x in enumerate(res):
            print(i, x['w'], 'x', x['h'], x['license'], x['title'][:60], '|', x['artist'][:20])
    elif a[0] == 'get':
        res = json.load(open(a[1])); x = res[int(a[2])]
        print(download(x['url'], a[3]), 'bytes', x['page'])
    elif a[0] == 'get-url':
        print(download(a[1], a[2]), 'bytes')
