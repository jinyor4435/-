#!/usr/bin/env python3
"""미리보기 전용 단일 HTML을 만든다 (프로젝트 JSON + 사진을 파일 안에 포함).
사용: python3 build_preview.py <project.json> <out.html> [photos.json] [--web]
--web: 편집·내보내기까지 되는 웹 버전(게시용). 없으면 보기 전용 미리보기.
photos.json = {"사진id": "JPEG 파일 경로", ...}  (없으면 사진 없이 자리표시자)
"""
import base64, json, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
web = '--web' in sys.argv
sys.argv = [x for x in sys.argv if x != '--web']
proj = json.load(open(sys.argv[1], encoding='utf-8'))
photos = {}
if len(sys.argv) > 3:
    for pid, path in json.load(open(sys.argv[3])).items():
        photos[pid] = base64.b64encode(open(path, 'rb').read()).decode()
html = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'style.css').read_text(encoding='utf-8')
js = (root / 'js' / 'app.js').read_text(encoding='utf-8')
preset = ('window.__WEB__=true;' if web else '') + 'window.__PRESET__=' + json.dumps({'project': proj, 'photos': photos}, ensure_ascii=False).replace('</', '<\\/') + ';'
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>' + css + '</style>')
if web: html = html.replace('<script src="js/vendor/ag-psd.js"></script>', '<script>' + (root / 'js' / 'vendor' / 'ag-psd.js').read_text(encoding='utf-8') + '</script>')
else: html = html.replace('<script src="js/vendor/ag-psd.js"></script>\n', '')
html = html.replace('<script src="js/app.js"></script>', '<script>' + preset + '</script>\n<script>' + js + '</script>')
html = html.replace('<title>아트어라운드 가이드북 메이커</title>', ('<title>가이드북 메이커</title>' if web else '<title>가이드북 미리보기</title>')+'\n<meta name="claude:search" content="' + ('A4 여행 가이드북을 만드는 편집 도구. 일정, 장소 소개글, 사진을 입력하면 표지, 일정표, 장소 페이지가 자동으로 꽉 차게 배치되고 PDF와 레이어 PSD로 저장할 수 있다. 여행 책자, 브로셔 제작 도구와 비슷하다.' if web else 'A4 여행 가이드북 미리보기 페이지. 표지, 일정표, 장소별 소개 페이지를 넘겨 보며 확인하고 전체화면으로 볼 수 있다. 예술 여행(아트투어) 가이드북, 여행 책자, 브로셔와 비슷하다.') + '">')
pathlib.Path(sys.argv[2]).write_text(html, encoding='utf-8')
print('ok', len(html) // 1024, 'KB', len(photos), 'photos')
