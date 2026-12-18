# 에셋 목록과 제작 규격

[T003-A](../../tasks/T003-A.json)의 산출물이다. [T003-B](../../tasks/T003-B.json)가 이 목록으로 전체 파일을 제작한다.

## 결정 구분

**용욱님 채택**

- 화풍: Gemini 픽셀·벡터 시안 각 1장. 네 단으로 처진 가지, 왼쪽 위 광원, 테라코타 화분. 픽셀은 짙은 외곽선, 벡터는 둥근 가지 끝과 면 분할을 쓴다. 원본 시안은 저장소에 넣지 않았다.
- [`samples/`](samples/)의 시안 전체. 픽셀 트리는 첫 시안에 대한 수정 의견을 반영해 70×90 논리 격자에 그리고 최근접 2배로 확대한 140×180 PNG(2×2px 도트)다.
- 캔버스와 트리 기준 사각형
- `pinecone`을 포함한 오너먼트 11종의 ID·너비 비율·중심점과 제작 크기·종횡비
- 전구 2레이어 × 2색상, A/B 교대 점등
- 트레이 아이콘 구성과 `resources/tray/` 경로
- 상태에 `lightColor: 'warm' | 'multicolor'`(기본 `'warm'`) 추가. T003이 상태 계약과 렌더링을, T004가 메뉴를 맡는다.

**T003 착수 전 결정**

- `sm`·`md`·`lg` 표시 너비를 140·280·420px로 할지, 기획서 예시인 200·280·360px로 할지 정한다. 근거는 [T003-B·T003 인계](#t003-bt003-인계)에 적었다.

## 좌표 규격

| 항목 | 값 |
| --- | --- |
| 캔버스 | 140×180(7:9). 픽셀은 140×180 투명 PNG, 벡터는 `viewBox="0 0 140 180"` |
| 트리 기준 사각형 | x 16, y 18, 너비 108, 높이 144. 화분을 포함한 본체가 네 변에 닿는다 |
| 투명 여백 | 좌우 16, 상하 18 |
| 상대 좌표 | 기준 사각형의 왼쪽 위가 (0,0), 오른쪽 아래가 (1,1) |
| 캔버스 좌표 | `cx = 16 + x × 108`, `cy = 18 + y × 144` |
| 장식 너비 | `108 × 너비 비율 × scale`. 높이는 파일의 종횡비를 따른다 |
| 장식 중심점 | 모두 (0.5, 0.5). 고리를 포함한 이미지 전체의 중심을 (`cx`, `cy`)에 놓는다 |

기본 크기에서는 (0,0)~(1,1) 어디에 놓아도 캔버스 밖으로 잘리지 않는다. 가장 넓은 `star_gold`의 절반 너비가 9.7로 여백 16보다 작다.

## 트리 본체와 전구

경로는 `src/renderer/src/assets/` 기준이다. 모두 캔버스 전체 크기로 만들어 (0,0)에 겹친다.

| 용도 | 픽셀 | 벡터 |
| --- | --- | --- |
| 트리 본체(장식·전구 없음) | `pixel/tree.png` | `vector/tree.svg` |
| 웜 전구 A | `pixel/lights_warm_a.png` | `vector/lights_warm_a.svg` |
| 웜 전구 B | `pixel/lights_warm_b.png` | `vector/lights_warm_b.svg` |
| 멀티컬러 전구 A | `pixel/lights_multi_a.png` | `vector/lights_multi_a.svg` |
| 멀티컬러 전구 B | `pixel/lights_multi_b.png` | `vector/lights_multi_b.svg` |

레이어 규칙:

- 픽셀 전구 레이어도 본체와 같은 2×2px 도트로 그린다.
- `on`은 A와 B를 함께 표시하고, `blinking`은 A와 B를 번갈아 표시하며, `off`는 둘 다 숨긴다.
- A와 B의 전구 위치는 겹치지 않는다. 전선은 두 파일의 같은 자리에 똑같이 그려 교대할 때 사라지지 않게 한다.
- 두 색상과 두 테마의 전구 위치를 같게 해 전환할 때 움직이지 않게 한다.
- 쌓는 순서는 본체, 전구, 오너먼트다.

## 오너먼트 11종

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

제작 너비는 `108 × 비율`을 정수로 반올림한 값이라 비율로 계산한 너비와 최대 0.5px 다르다.

## 트레이 아이콘

위치는 `resources/tray/`다. 앱이 창 테마와 무관하게 Main에서 읽는다.

| 플랫폼 | 파일 | 규격 |
| --- | --- | --- |
| Windows | `tray.ico` | 16·20·24·32·48px 컬러를 한 파일에 포함 |
| macOS | `trayTemplate.png` | 16×16 단색과 투명도(Template Image) |
| macOS Retina | `trayTemplate@2x.png` | 32×32 단색과 투명도 |
| Linux(개발·테스트용) | `tray.png` | 32×32 컬러 |

## 시안

| 파일 | 내용 |
| --- | --- |
| [`samples/pixel/tree.png`](samples/pixel/tree.png), [`samples/vector/tree.svg`](samples/vector/tree.svg) | 장식·전구가 없는 본체 단독 |
| [`samples/pixel/star_gold.png`](samples/pixel/star_gold.png), [`samples/vector/star_gold.svg`](samples/vector/star_gold.svg) | 금색 별 단품 |
| [`samples/pixel/ball_red.png`](samples/pixel/ball_red.png), [`samples/vector/ball_red.svg`](samples/vector/ball_red.svg) | 빨간 볼 단품 |
| [`samples/comparison.png`](samples/comparison.png) | 본체 단독, 같은 좌표의 장식 배치, 기준 영역과 중심점 비교 |
| [`samples/size-check.png`](samples/size-check.png) | 어두운·밝은 배경에서 크기별 식별성 비교 |

![두 테마 비교 시안](samples/comparison.png)

비교 시안의 배치 좌표는 `star_gold` (0.50, 0.02)와 `ball_red` (0.40, 0.20), (0.62, 0.27), (0.30, 0.40), (0.54, 0.46), (0.74, 0.50), (0.20, 0.64), (0.44, 0.68), (0.66, 0.66)이다.

## T003-B·T003 인계

T003-B:

- 채택된 시안 6개는 같은 이름으로 `src/renderer/src/assets/`에 옮겨 쓸 수 있다. 전구 8개, 나머지 오너먼트 9종(18개), 트레이 아이콘 4개는 아직 만들지 않았다.
- 픽셀 PNG는 투명도 0과 255만 쓰고 캔버스·제작 크기 표의 크기로 납품한다. SVG에는 비트맵을 넣지 않는다.
- 픽셀 본체는 2×2px 도트, 장식 단품은 1px 도트다. 볼은 너비가 11px이라 2px 도트로 바꾸면 5~6칸만 남아 고리와 하이라이트를 표현하기 어렵다. 나머지 장식도 채택된 시안처럼 1px 도트로 그린다.
- SVG 안의 `id`는 파일마다 다르게 짓는다. 인라인으로 함께 넣을 때 `clipPath`가 충돌하지 않는다.

T003:

- **픽셀 표시 크기 결정이 필요하다.** 기획서 예시 너비 200·280·360px은 원본의 1.43·2·2.57배다. 280px만 정수배라 나머지는 픽셀 굵기가 고르지 않다. 140·280·420px(1·2·3배)이면 고르지만 `sm`과 `lg`가 예시와 달라진다. OS 배율 125%·150%에서도 같은 문제가 생길 수 있다.
- 픽셀 장식은 140×180 좌표에서 제작 크기 그대로 정수 위치에 놓고 전체를 최근접 방식으로 확대하면 픽셀 격자가 맞는다. 이때 중심은 최대 0.5px 어긋난다. `scale`이 1이 아닌 장식은 따로 확인해야 한다.
- `lightColor`는 공용 타입, 기본값, 검증에 함께 추가한다. 기존 저장 파일에 필드가 없으면 현재 복구 로직이 기본값을 채운다. 색상 선택 메뉴는 [T004](../../tasks/T004.json)에서 연결한다.
