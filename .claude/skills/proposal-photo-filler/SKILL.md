---
name: "proposal-photo-filler"
description: "제안서 PPT의 빈 사진 자리에 맞는 호텔·항공·방문지 사진을 찾아 채우거나, 제안서·일정표에 맞는 대표사진 후보를 모을 때 사용. '사진 채워줘', '사진 서칭', '대표사진 찾아줘'에 반응."
---

# 제안서 사진 서칭과 채우기

사용자는 한국어로 소통한다. 입력에 따라 결과물이 다르다.
- **PPT(.pptx)를 받으면:** 빈 사진 자리를 채운 새 PPT와 출처 목록을 준다.
- **PDF·일정표·글만 받으면:** 항목별 후보 2~3장(첫 장이 추천)을 한눈에 보는 이미지, 사진 파일 묶음, 출처 목록을 준다.

## 1. 사진 자리와 필요한 사진 정리
1. 원본은 절대 덮어쓰지 않는다. 복사본으로 작업하고 버전을 올린 이름으로 저장한다(v5면 v6).
2. LibreOffice로 PDF 변환 후 모든 쪽을 이미지로 본다. 회색 상자, `[사진: ...]` 문구가 빈 자리다. 이 문구는 이미지 안에 그려져 있을 수 있으니 글자 검색만 믿지 않는다.
3. 아래 `slots.py`로 그림의 쪽·shape_id·가로세로 비율을 뽑아 화면과 맞춘다. 겹쳐서 가려진 그림도 확인한다.
4. 이미 들어 있는 실제 사진, 로고, 장식은 건드리지 않는다.
5. 본문에서 호텔 정식 명칭과 주소, 항공사·편명·시각, 방문기관, 식사, 차량을 읽고 자리마다 무엇이 필요한지 정한다. 같은 장소가 여러 번 나오면 서로 다른 사진을 쓴다.

## 2. 사진 찾기
- **방문지·음식·항공기·차량:** Wikimedia Commons를 먼저 본다. 파일 페이지에서 저작자와 라이선스를 확인해 적는다.
- **호텔:** 공식 홈페이지를 먼저, 없으면 예약 사이트. 주소와 건물 간판으로 같은 호텔인지 확인한다. 외관, 객실(제안서의 객실 타입), 조식, 로비를 맞춘다.
- **항공사 미정:** 구간과 시각이 같은 직항편을 찾아 고르되, 시간표로 추정한 것임을 반드시 알린다. PPT의 항공사 칸은 채우지 않는다.
- 사진 속 건물이 현재의 방문지인지 확인한다. 이전·개명·공사 소식이 있으면 알린다.
- 얼굴이 크게 나온 사람, 워터마크, 흐린 사진은 피한다.
- 자리 비율로 잘라도 주인공이 남는 사진을 고른다. 설명 띠가 덮는 자리에는 아래쪽에 간판이 있는 사진을 쓰지 않는다.

## 3. 가져오기
라이선스가 허용하면 내려받고, 네트워크가 막혀 있으면 우회하지 말고 사용자의 크롬을 연결해 화면을 캡처한다.
1. 원본 페이지를 열고 쿠키 창은 거부한다. 로그인, CAPTCHA는 하지 않는다.
2. 자바스크립트로 이미지를 화면 왼쪽 위에 크게(높이 약 1200px) 띄우고 나머지 배경은 #f0f로 덮는다. 나중에 이 색을 기준으로 여백을 잘라낸다.
3. 마우스를 오른쪽 끝으로 옮긴 뒤 이미지 영역만 zoom으로 저장한다. 커서가 찍혔는지 확인한다.
4. 한 번에 3~4장씩만 캡처한다. 페이지 이동은 따로 호출한다.
5. 세로로 긴 사진은 위아래로 나눠 찍어 붙이고 이음매를 확인한다.
6. 전부 모아 한 장으로 보고 고른다. 끝나면 연 탭을 닫는다.

## 4. PPT에 넣기
`fill.py`로 자리 비율에 맞춰 자르고 그림만 교체한다. 여러 자리가 같은 이미지 파일을 공유할 수 있으므로 파일을 덮어쓰지 말고 그림마다 새로 연결한다.

설정 파일 예:
```json
[{"slide": 10, "credit_box": [0.35, 7.37, 9.3, 0.12],
  "photos": [{"shape": 24, "src": "court.png", "desc": "스포츠스쿨 야외 코트",
              "credit": "저작자, CC BY-SA 3.0 (Wikimedia Commons, 크롭 편집)", "focus": [0.5, 0.8]}]}]
```
`focus`는 자를 때 남길 위치(가로, 세로 0~1), `credit_box`는 출처 표기 위치(왼쪽, 위, 너비, 높이 인치)다. 출처는 내용과 겹치지 않는 빈 곳에 둔다.

### slots.py
```python
import sys
from pptx import Presentation
from pptx.oxml.ns import qn
def walk(shapes):
    for s in shapes:
        if s.shape_type == 6: yield from walk(s.shapes)
        else: yield s
for n, sl in enumerate(Presentation(sys.argv[1]).slides, 1):
    for s in walk(sl.shapes):
        text = s.text_frame.text if s.has_text_frame else ""
        if s._element.tag == qn("p:pic"):
            e = s._element.spPr.xfrm.ext
            rid = s._element.blipFill.find(qn("a:blip")).get(qn("r:embed"))
            part = sl.part.related_part(rid).partname if rid else "-"
            print(n, s.shape_id, "PIC", f"ratio={e.cx/e.cy:.2f}", part, s.name)
        elif "사진" in text: print(n, s.shape_id, "TEXT", text[:80])
```

### fill.py
실행: `python3 fill.py 원본.pptx 설정.json 결과.pptx`
```python
import io, json, sys
from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt
src, spec, out = sys.argv[1:4]
def walk(shapes):
    for s in shapes:
        if s.shape_type == 6: yield from walk(s.shapes)
        else: yield s
prs = Presentation(src)
for item in json.load(open(spec, encoding="utf-8")):
    sl = prs.slides[item["slide"] - 1]
    pics = {s.shape_id: s for s in walk(sl.shapes) if s._element.tag == qn("p:pic")}
    credits = []
    for f in item["photos"]:
        s = pics[f["shape"]]; e = s._element.spPr.xfrm.ext; r = e.cx / e.cy
        im = Image.open(f["src"]).convert("RGB"); W, H = im.size
        fx, fy = f.get("focus", [.5, .5])
        w, h = (W, W / r) if W / H < r else (H * r, H)
        x, y = (W - w) * fx, (H - h) * fy
        b = io.BytesIO(); im.crop([round(v) for v in (x, y, x + w, y + h)]).save(b, "JPEG", quality=92); b.seek(0)
        _, rid = sl.part.get_or_add_image_part(b)
        blip = s._element.blipFill.find(qn("a:blip")); blip.set(qn("r:embed"), rid)
        for t in blip.findall(qn("a:extLst")): blip.remove(t)
        crop = s._element.blipFill.find(qn("a:srcRect"))
        if crop is not None: s._element.blipFill.remove(crop)
        s._element.nvPicPr.cNvPr.set("descr", f["desc"])
        if f["credit"] not in credits: credits.append(f["credit"])
    box = sl.shapes.add_textbox(*[Inches(v) for v in item["credit_box"]])
    box.name = "사진 출처"; tf = box.text_frame; tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    run = tf.paragraphs[0].add_run(); run.text = "사진: " + " / ".join(credits)
    run.font.size = Pt(6); run.font.color.rgb = RGBColor(140, 140, 140)
prs.save(out)
```

## 5. 점검
- 결과를 다시 이미지로 만들어 바뀐 쪽을 모두 눈으로 본다. 빈 자리, 잘린 주인공, 가려진 간판, 내용과 겹친 출처 표기를 고친다.
- 원본과 비교해 문구가 그대로이고 다른 쪽이 바뀌지 않았는지 확인한다.

## 6. 전달
- 채운 PPT와 `사진_출처목록.csv`(쪽, 사진, 저작자·라이선스, 사용 조건, 원본 주소. utf-8-sig로 저장)를 첨부한다.
- 자유 라이선스 사진은 "출처 표시하면 사용 가능", 호텔·예약 사이트 등은 "허락 확인 필요"로 적는다. 사용자가 라이선스는 상관없다고 해도 이 구분은 남긴다.
- 답변은 짧게: 몇 곳을 채웠는지, 추정이나 예시로 넣은 사진(항공사, 차량 등), 허락이 필요한 사진, 오래된 사진, 못 찾은 자리를 쪽 번호와 함께 알린다. 확인하지 못한 것은 확인했다고 쓰지 않는다.
- 바꾸고 싶은 사진은 쪽 번호로 알려 달라고 한다.