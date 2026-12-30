# plan.json 형식

전체 예시는 `example-tokyo.json`. 아래에 없는 값은 만들지 않는다. 날짜는 `YYYY-MM-DD`, 시각은 `HH:MM`(24시간).

## 필수

| 키 | 뜻 |
|---|---|
| `id` | 영문 소문자와 하이픈. 예: `osaka-bakery-2027` |
| `title`, `dest`, `start` | 일정 이름, 목적지, 출발일 |
| `people` | 전체 인원(인솔 포함) |
| `days` | 날짜 순서 목록. `{"title": "", "items": []}` |

### days[].items[]

| 키 | 뜻 |
|---|---|
| `s`, `e`, `type`, `name` | 시작, 종료, 종류, 이름 (필수) |
| `type` | `expo` 박람회, `visit` 견학·탐방, `learn` 교육·교류, `meal` 식사, `move` 이동, `stay` 숙소 |
| `place`, `desc` | 장소, 한두 문장 설명 |
| `st` | `book` 예약 필요, `ask` 협의 필요, `tbd` 시간 미확정. 확정이면 생략 |
| `closed` | 쉬는 요일을 붙여 쓴다. `"화"`, `"토일"` |
| `open`, `close` | 영업시간. 적어야 점검된다 |

호텔 체크인은 `type: "stay"`로 두고 `place`에 호텔 이름을 쓴다. 화면에서 호텔을 바꾸면 이 칸이 따라 바뀐다.

### 한글 일정표에만 쓰는 값

| 위치 | 키 | 뜻 |
|---|---|---|
| 항목 | `region`, `via` | 지역, 교통편(편명·전용버스·도보). 바뀌는 곳에만 적는다 |
| 항목 | `sheet` | 일정표에 쓸 짧은 문구. `false`면 일정표에서 뺀다 |
| 항목 | `note` | 문구 아래 한 줄 설명 (방문 목적 등) |
| 항목 | `culture` | `true`면 문화탐방(초록) |
| 항목 | `air` | 시각을 빨강으로 할지. 생략하면 공항·입출국 이동을 자동으로 찾는다 |
| 날짜 | `meals` | `{"b":"호텔식","l":"도시락","d":"현지식"}`. 생략하면 식사 항목에서 찾고 없으면 `-` |
| 호텔 | `en`, `addr`, `tel` | 영문 이름, 주소, 전화. 첫 숙박일에만 표시 |

이름이 '점심', '저녁 식사'뿐인 항목은 일정 칸에서 빠지고 식사 칸에만 나온다. 호텔은 `stay` 항목의 `place`를 다음 날로 이어 쓰고 마지막 날에는 넣지 않는다.

## 제안요청서가 있을 때: `rfp`

```json
"rfp": {
  "name": "2027년 ○○대학교 해외연수 용역 제안요청서",
  "limits": {"from": "2027-03-08", "to": "2027-03-19", "days": 4, "people": 25, "total": 45000000, "per": 1800000},
  "rows": [
    {"ask": "식품 관련 박람회 1회 이상 참관", "src": "5쪽 과업내용 2-가", "answer": "2일차 종일, 3일차 오전 FOODEX 관람", "state": "ok"},
    {"ask": "현지 대학 교류 1회", "src": "5쪽 2-나", "answer": "4일차 오전 배정, 섭외 전", "state": "ask"}
  ]
}
```

`limits`는 문서에 적힌 것만 넣는다. `days`와 `people`은 정확히 같아야 통과한다. "25명 내외"처럼 여유가 있으면 `limits`에서 빼고 `rows`에 적는다. `total`과 `per`는 상한(원)이며 예비비 5%를 더한 금액과 비교한다. `state`: `ok` 반영, `ask` 협의 필요, `no` 미반영.

## 돈

- `currency`: `{"code":"JPY","name":"엔","unit":100}`. `unit`은 환율을 보여 줄 단위(엔 100, 달러 1). 국내면 생략.
- `rate`: 현지 통화 **1단위**당 원. 100엔이 930원이면 `9.3`.
- `budget[]`: `{"name","price","cur","per","qty"}`. `cur`는 현지 통화 코드나 `KRW`, `per`는 `p`(1인당), `g`(단체 전체), `r`(객실당, 2인 1실로 계산), `qty`는 횟수·박수. 빼 두려면 `"on": false`. 산출내역서의 항목은 이름으로 정하며, 바꾸려면 `cat`에 `air` 항공, `hotel` 호텔, `meal` 식사, `entry` 입장료, `bus` 차량비, `visit` 기관 섭외비, `staff` 인솔자 제반비용, `labor` 인건비, `etc` 기타를 적는다. 객실료 행에는 `"hotel": "room"`, 조식 행에는 `"hotel": "breakfast"`를 달면 호텔을 바꿀 때 요금이 따라 바뀐다.
- `quote`: `{"to","project","margin","round"}`. `margin`은 원가에 더할 %, `round`는 1인 금액 올림 단위(원). 필요할 때만 `per`(1인 금액 직접 지정), `from`, `date`, `rooms`·`include`·`notes`(목록), `exclude`, `vat`, `confirmed`(단가를 모두 확정했을 때 `true`). 생략하면 일정과 예산으로 문구를 만든다.

## 호텔을 바꾸면 따라 바뀌게 하기

호텔에서 나가거나 돌아오는 이동 항목에 `"leg": "venue", "dir": "out"`(돌아올 때는 `back`)을 단다. `leg`는 구간 이름이며 영문으로 자유롭게 짓는다. `pad`는 이동 시간에 더할 여유 분이다.

호텔에는 `"legs": {"venue": {"min": 30, "via": "전철", "desc": "환승 1회"}}`처럼 구간마다 분, 교통편, 설명을 적고 `price`(객실 1박), `breakfast`(1인 조식, 포함이면 0), 필요하면 `breakfastFrom`(조식 시작 시각)을 넣는다. 모르는 구간은 비워 두면 화면이 직접 확인하라고 알린다. 정확한 모양은 예시 파일을 본다.

## 비교안과 비상 계획

- `label`, `note`: 기본안 이름과 한 줄 설명. 예: `A안 기본`
- `alts[]`: 기본안과 다른 점만 적는다. `{"label","note","hotel","remove":[{"day","name"}],"set":[{"day","name",바꿀 값}],"add":[{"day",항목}],"budget":{"행 이름 앞부분":{바꿀 값}}}`. 없는 예산 행은 새로 생기므로 `price`, `cur`, `per`, `qty`를 모두 쓴다.
- `backups[]`: 안내만이면 `{"day","when","tip"}`. 일정을 바꾸면 `{"day","when","replace","name","place","desc","ja","open","close","closed"}`. `replace`는 바꿀 항목 이름의 앞부분이고, 시각은 원래 항목을 따른다.

## 현장용 화면

| 키 | 뜻 |
|---|---|
| `tz` | 현지 시간대. 예: `Asia/Tokyo`. '지금'과 '다음' 일정을 고르는 기준 |
| 항목 `meet` | 집합 장소 |
| 항목 `ja`, 호텔 `ja` | 현지어 이름·주소. 지도 검색과 기사에게 보여 주기에 쓴다 |
| `contacts[]`, `emergency[]` | `{"name","tel","note"}`. 연락처는 비워 두면 화면에서 직접 넣는다 |

## 선택

| 키 | 형식 |
|---|---|
| `vehicle` | 현지 이동 수단. `전용버스`로 두면 공항·항공을 뺀 모든 `move` 항목의 `via`가 같은지, 전철 같은 다른 교통편이 섞이지 않았는지 비교안과 호텔 변경까지 점검 |
| `goal` | 첫 화면 소개 한 문장 |
| `event` | `{"name","match","from","to","venue"}`. 이름에 `match`가 든 `expo` 항목이 기간 안인지 점검 |
| `hotels[]` | `{"name","min","max","desc"}`. 행사장까지 도보 분의 최소·최대, 가까운 순 |
| `hotel` | 고른 호텔. `hotels`의 이름과 같게 |
| `hotelsTitle`, `hotelsIntro` | 제목, 무엇까지의 시간인지와 확인 못 한 것 |
| `culture[]` | `{"name","travel","place","desc","when","day","s","e","open","close","st"}`. `travel`은 "약 15분"(호텔마다 다르면 `travelBy`에 `{호텔 이름: 시간}`), `when`은 권할 시점, `day`(1부터)·`s`·`e`는 '일정에 넣기' 기본값 |
| `cultureTitle`, `cultureIntro` | 제목, 출발 기준점 |
| `excluded` | 휴관 등으로 뺀 곳과 이유 |
| `missionsTitle`, `missionsIntro`, `missions[]` | 조별 임무. `[주제, 할 일, 생각할 질문]` |
| `todo[]` | `{"due","text"}` |
| `checks[]` | `[제목, 설명]`. 확정 전에 확인할 것 |
| `sources[]`, `checkedOn` | `[이름, URL]`, 조사한 날짜 |
| `places[]` | 화면의 '새 일정 짜기' 후보지. `{"name","min","open","close","closed","type","st","place","only"}`. 여기서 `min`은 머무는 분, `only`는 갈 수 있는 기간 `[시작, 끝]` |
