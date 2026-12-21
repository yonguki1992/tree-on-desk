# 에셋 목록과 제작 규격

[T003-A](../../tasks/T003-A.json)에서 정한 목록과 규격이다. [T003-B](../../tasks/T003-B.json)가 이 목록으로 전체 파일을 제작했고, [T006-A](../../tasks/T006-A.json)가 색 변형 5종을 추가했다.

## 결정 구분

**용욱님 채택**

- 화풍: Gemini 픽셀·벡터 시안 각 1장. 네 단으로 처진 가지, 왼쪽 위 광원, 테라코타 화분. 픽셀은 짙은 외곽선, 벡터는 둥근 가지 끝과 면 분할을 쓴다. 원본 시안은 저장소에 넣지 않았다.
- [`samples/`](samples/)의 시안 전체. 픽셀 트리는 첫 시안에 대한 수정 의견을 반영해 70×90 논리 격자에 그리고 최근접 2배로 확대한 140×180 PNG(2×2px 도트)다.
- 캔버스와 트리 기준 사각형
- `pinecone`을 포함한 오너먼트 11종의 ID·너비 비율·중심점과 제작 크기·종횡비
- 위 11종의 색만 바꾼 변형 5종(`gift_red`, `gift_mint`, `ribbon_gold`, `sock_green`, `ball_white`)의 ID와 색 방향(T006-A)
- 꺼진 전구 베이스 1레이어와 켜진 전구 2레이어(A·B) × 2색상. 조명 패턴은 점등·전체 점멸·무작위 점멸·꺼짐 4종이며, 꺼진 순간에도 전선과 어두운 전구를 남긴다. 전구를 하나씩 따로 제어하는 안은 복잡도 때문에 채택하지 않았다(T003).
- 전구 배치 v5 시안: 비대칭 사선 전선 4줄에 전구 21개(A 10, B 11). T003-B의 26개 배치를 대신한다(T003).
- 트레이 아이콘 구성과 `resources/tray/` 경로
- 상태에 `lightColor: 'warm' | 'multicolor'` 추가. T003이 상태 계약과 렌더링을, T004가 메뉴를 맡는다. 처음 실행 기본값은 T003에서 `'warm'`이었고 T011에서 `'multicolor'`로 바꿨다.
- 위젯 너비 140~560px, 14px 간격, 7:9 비율 고정(높이는 18px 간격). 빠른 크기 `sm`·`md`·`lg`는 140·280·560px(픽셀 아트 1·2·4배)이고 기본값은 140px다(T011). T003에서 최소 크기가 장식을 붙이고 조작하기에 작다고 보고 280~560px(빠른 크기 280·420·560px)로 바꿨으나, 3대 OS 실기 테스트 피드백으로 140px을 되살렸다. 너비 대신 `size`를 저장하던 이전 파일은 그때 크기(280·420·560px)로 연다.

**Claude Code 제작 세부(검토 대상)**

- 시안이 없던 오너먼트 9종의 형태와 색, 트레이 아이콘 그림
- 색 변형 5종의 정확한 색상값(T006-A)
- T003-B에서 처음 만든 전구 26개 배치는 위 v5 시안으로 교체했다. 멀티컬러는 빨강·노랑·파랑·분홍·연두 다섯 색이다. 벡터 전구에만 반투명한 후광이 있다.

## 좌표 규격

| 항목 | 값 |
| --- | --- |
| 캔버스 | 140×180(7:9). 픽셀은 140×180 투명 PNG, 벡터는 `viewBox="0 0 140 180"` |
| 트리 기준 사각형 | x 16, y 18, 너비 108, 높이 144. 화분을 포함한 본체가 네 변에 닿는다 |
| 투명 여백 | 좌우 16, 상하 18 |
| 상대 좌표 | 기준 사각형의 왼쪽 위가 (0,0), 오른쪽 아래가 (1,1) |
| 캔버스 좌표 | `cx = 16 + x × 108`, `cy = 18 + y × 144` |
| 장식 너비 | `108 × 너비 비율 × scale`. 높이는 파일의 종횡비를 따른다 |
| 표시 크기 | 140×180 ~ 560×720, 너비 14px 간격. `sm` 140×180, `md` 280×360, `lg` 560×720 |
| 장식 중심점 | 모두 (0.5, 0.5). 고리를 포함한 이미지 전체의 중심을 (`cx`, `cy`)에 놓는다 |

기본 크기에서는 (0,0)~(1,1) 어디에 놓아도 캔버스 밖으로 잘리지 않는다. 가장 넓은 `star_gold`의 절반 너비가 9.7로 여백 16보다 작다.

## 트리 본체와 전구

경로는 `src/renderer/src/assets/` 기준이다. 모두 캔버스 전체 크기로 만들어 (0,0)에 겹친다.

| 용도 | 픽셀 | 벡터 |
| --- | --- | --- |
| 트리 본체(장식·전구 없음) | `pixel/tree.png` | `vector/tree.svg` |
| 전선과 꺼진 전구 21개 | `pixel/lights_off.png` | `vector/lights_off.svg` |
| 웜 전구 A | `pixel/lights_warm_a.png` | `vector/lights_warm_a.svg` |
| 웜 전구 B | `pixel/lights_warm_b.png` | `vector/lights_warm_b.svg` |
| 멀티컬러 전구 A | `pixel/lights_multi_a.png` | `vector/lights_multi_a.svg` |
| 멀티컬러 전구 B | `pixel/lights_multi_b.png` | `vector/lights_multi_b.svg` |

레이어 규칙:

- 픽셀 전구 레이어도 본체와 같은 2×2px 도트로 그린다.
- `lights_off`는 모든 조명 모드에서 항상 표시한다. A·B에는 전선 없이 켜진 전구만 그리고 `lights_off` 위에 올린다.
- `on`은 A와 B를 함께 표시하고 `off`는 `lights_off`만 표시한다.
- `blink_all`은 A와 B를 500ms마다 함께 켜고 끈다.
- `blink_random`은 A / B / A+B / 꺼짐을 불규칙한 순서와 간격(300~900ms)으로 바꾼다.
- A와 B의 전구 위치는 겹치지 않고, 켜진 전구는 `lights_off`의 꺼진 전구와 같은 자리에 놓여 완전히 덮는다.
- 두 색상과 두 테마의 전구 위치를 같게 해 전환할 때 움직이지 않게 한다. 픽셀은 2px 격자에 맞추므로 전구 중심이 벡터와 축마다 최대 1px(140×180 기준) 다르다.
- 픽셀 전구와 전선은 본체 실루엣 안에 있다. 벡터는 가장자리 전구의 반투명 후광이 최대 약 1px, 전선 끝과 꺼진 전구 한 곳이 0.4px 이내로 밖에 걸친다(140×180 기준).
- 쌓는 순서는 본체, 꺼진 전구, 켜진 전구, 오너먼트다.

## 오너먼트 16종

픽셀 파일은 `pixel/<ID>.png`, 벡터 파일은 `vector/<ID>.svg`다. 중심점은 모두 (0.5, 0.5)다. 제작 크기는 픽셀 PNG의 실제 크기이며, 벡터도 같은 종횡비의 viewBox를 써야 두 테마의 중심이 맞는다.

| ID | 이름 | 너비 비율 | 제작 크기 | 픽셀 | 벡터 |
| --- | --- | --- | --- | --- | --- |
| `star_gold` | 금색 별 | 18% | 19×18 | `pixel/star_gold.png` | `vector/star_gold.svg` |
| `ball_red` | 빨간 볼 | 10% | 11×14 | `pixel/ball_red.png` | `vector/ball_red.svg` |
| `ball_gold` | 금색 볼 | 10% | 11×14 | `pixel/ball_gold.png` | `vector/ball_gold.svg` |
| `ball_blue` | 파란 볼 | 10% | 11×14 | `pixel/ball_blue.png` | `vector/ball_blue.svg` |
| `bell` | 종 | 12% | 13×14 | `pixel/bell.png` | `vector/bell.svg` |
| `sock` | 양말 | 12% | 13×16 | `pixel/sock.png` | `vector/sock.svg` |
| `candy_cane` | 지팡이 사탕 | 10% | 11×17 | `pixel/candy_cane.png` | `vector/candy_cane.svg` |
| `gift` | 선물 상자 | 14% | 15×15 | `pixel/gift.png` | `vector/gift.svg` |
| `ribbon_red` | 빨간 리본 | 14% | 15×13 | `pixel/ribbon_red.png` | `vector/ribbon_red.svg` |
| `snowflake` | 눈꽃 | 12% | 13×13 | `pixel/snowflake.png` | `vector/snowflake.svg` |
| `pinecone` | 솔방울 | 11% | 12×15 | `pixel/pinecone.png` | `vector/pinecone.svg` |
| `gift_red` | 빨간 선물 상자 | 14% | 15×15 | `pixel/gift_red.png` | `vector/gift_red.svg` |
| `gift_mint` | 민트 선물 상자 | 14% | 15×15 | `pixel/gift_mint.png` | `vector/gift_mint.svg` |
| `ribbon_gold` | 금색 리본 | 14% | 15×13 | `pixel/ribbon_gold.png` | `vector/ribbon_gold.svg` |
| `sock_green` | 초록 양말 | 12% | 13×16 | `pixel/sock_green.png` | `vector/sock_green.svg` |
| `ball_white` | 하얀 볼 | 10% | 11×14 | `pixel/ball_white.png` | `vector/ball_white.svg` |

마지막 5종은 색 변형이다. 도트와 벡터 도형은 원본과 같고 색만 다르다. 원본의 모양을 고치면 변형도 함께 고친다.

| 변형 | 원본 | 색 |
| --- | --- | --- |
| `gift_red` | `gift` | 빨간 상자, 금색 리본 |
| `gift_mint` | `gift` | 밝은 민트 상자, 빨간 리본 |
| `ribbon_gold` | `ribbon_red` | 금색 |
| `sock_green` | `sock` | 트리 잎보다 밝은 초록, 흰색 커프스와 앞코 |
| `ball_white` | `ball_red` | 푸른 기가 도는 흰색, 차가운 음영, 금색 고리 |

제작 너비는 `108 × 비율`을 정수로 반올림한 값이라 비율로 계산한 너비와 최대 0.5px 다르다.

## 트레이 아이콘

위치는 `resources/tray/`다. 앱이 창 테마와 무관하게 Main에서 읽는다.

| 플랫폼 | 파일 | 규격 |
| --- | --- | --- |
| Windows | `tray.ico` | 16·20·24·32·48px 컬러를 한 파일에 포함 |
| macOS | `trayTemplate.png` | 16×16 단색과 투명도(Template Image) |
| macOS Retina | `trayTemplate@2x.png` | 32×32 단색과 투명도 |
| Linux(개발·테스트용) | `tray.png` | 32×32 컬러 |

## 검수 이미지

확인용이며 앱에서 쓰지 않는다. 앱이 읽는 개별 원본은 위 표의 `src/renderer/src/assets/`와 `resources/tray/` 파일이다.

| 파일 | 내용 |
| --- | --- |
| [`review/composite-sizes.png`](review/composite-sizes.png) | 같은 장식 배치를 두 테마에 합성. 어두운·밝은 배경. 그림 안의 `sm`·`md`·`lg`는 T003-B 당시 크기(140·280·420px)이고 전구도 교체 전 배치다 |
| [`review/app-sizes.png`](review/app-sizes.png) | T003 앱 화면 캡처. 같은 배치를 두 테마의 280·294·420·560px 창에 표시 |
| [`review/lights.png`](review/lights.png) | T003 앱 화면 캡처. v5 전구의 OFF·A·B·A+B를 두 테마와 두 색상으로 표시 |
| [`review/asset-sheet.png`](review/asset-sheet.png) | T003-B의 오너먼트 11종, 트레이 아이콘 전체. 전구 A·B·A+B는 교체 전 배치다 |
| [`review/variants.png`](review/variants.png) | 색 변형 5종과 원본 비교. 위 네 줄은 픽셀, 아래 네 줄은 벡터. 배경은 어두운색, 트리 잎색, 흰색, 밝은 회색이고 크기는 4배와 2배다 |
| [`review/recommended-presets.png`](review/recommended-presets.png) | T006-A 앱 화면 캡처. 왼쪽부터 클래식 크리스마스, 겨울 눈꽃, 선물 가득. 위는 픽셀, 아래는 벡터 |

![색 변형과 원본 비교](review/variants.png)

![추천 프리셋 3종](review/recommended-presets.png)

![앱 화면의 전구 v5](review/lights.png)

![크기별 두 테마 합성](review/composite-sizes.png)

배치 좌표는 `star_gold` (0.50, 0.02), `snowflake` (0.50, 0.17), `ball_red` (0.36, 0.33)·(0.83, 0.67), `bell` (0.62, 0.31), `pinecone` (0.50, 0.42), `sock` (0.28, 0.48), `candy_cane` (0.72, 0.48), `ball_gold` (0.17, 0.66), `ribbon_red` (0.34, 0.64), `gift` (0.51, 0.63), `ball_blue` (0.67, 0.65)이다. 조명은 웜 A+B다.

## 시안

T003-A에서 채택한 기록이다. 본체·별·빨간 볼은 이 시안을 그대로 에셋 경로로 복사했다.


| 파일 | 내용 |
| --- | --- |
| [`samples/pixel/tree.png`](samples/pixel/tree.png), [`samples/vector/tree.svg`](samples/vector/tree.svg) | 장식·전구가 없는 본체 단독 |
| [`samples/pixel/star_gold.png`](samples/pixel/star_gold.png), [`samples/vector/star_gold.svg`](samples/vector/star_gold.svg) | 금색 별 단품 |
| [`samples/pixel/ball_red.png`](samples/pixel/ball_red.png), [`samples/vector/ball_red.svg`](samples/vector/ball_red.svg) | 빨간 볼 단품 |
| [`samples/comparison.png`](samples/comparison.png) | 본체 단독, 같은 좌표의 장식 배치, 기준 영역과 중심점 비교 |
| [`samples/size-check.png`](samples/size-check.png) | 어두운·밝은 배경에서 크기별 식별성 비교 |

![두 테마 비교 시안](samples/comparison.png)

비교 시안의 배치 좌표는 `star_gold` (0.50, 0.02)와 `ball_red` (0.40, 0.20), (0.62, 0.27), (0.30, 0.40), (0.54, 0.46), (0.74, 0.50), (0.20, 0.64), (0.44, 0.68), (0.66, 0.66)이다.

## T003 인계

- 픽셀 PNG는 투명도 0과 255만 쓴다. 본체와 전구는 2×2px 도트, 장식 단품은 1px 도트다.
- SVG 안의 `id`는 파일마다 달라 인라인으로 함께 넣어도 `clipPath`가 충돌하지 않는다.
- 픽셀 장식은 140×180 좌표에서 제작 크기 그대로 정수 위치에 놓고 전체를 최근접 방식으로 확대한다. 140·280·420·560px은 1·2·3·4배 정수배이고, 그 사이 너비는 정수배가 아니라 도트 굵기가 1px 안에서 고르지 않다. 이때 중심은 원본 기준 최대 0.5px 어긋난다. 벡터는 오차가 없다.
- OS 배율 125%·150%에서는 정수배가 깨져 픽셀 굵기가 고르지 않을 수 있다. `scale`이 1이 아닌 장식도 따로 확인해야 한다.
- `lightColor`의 `'multicolor'`는 파일명의 `multi`에 대응한다. 색상·조명·크기 메뉴는 [T004](../../tasks/T004.json)에서 연결한다.
