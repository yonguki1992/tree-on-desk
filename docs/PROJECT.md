# Tree on Desk 프로젝트 지침

## 제품 범위

작업 중 모니터 한구석에 두는 데스크톱 크리스마스 트리 위젯이다. 기획서 v1.1 초안은 오너먼트 자유 배치, 조명과 테마 전환, 로컬 프리셋과 JSON 공유를 제안한다. 제품 작업은 용욱님이 채택한 범위로 카드를 만든다.

## 스택과 모듈 경계

대상은 Windows, macOS, Linux(X11과 XWayland)다. 네이티브 Wayland는 지원 범위에서 우선 제외한다. Electron, React, TypeScript를 `electron-vite`로 빌드한다(T001). Main이 창과 저장 상태를 관리하고 Renderer가 트리와 편집 화면을 그린다.

| 경로 | 책임 |
| --- | --- |
| `src/main/index.ts` | 앱 수명주기와 단일 실행. 앱 이름을 `Tree on Desk`로 정하고(`app.setName`, `package.json` productName과 같음), 저장 위치는 앱 데이터 폴더의 `tree-on-desk`로 고정(앱 이름과 무관, `--user-data-dir`을 넘기면 그 값). 저장소·위젯 창·메뉴·IPC를 연결. 사용법을 본 적이 없으면 위젯이 보인 뒤 사용법 창을 연다 |
| `src/main/windows.ts` | 위젯·트리 꾸미기(`#/editor`)·사용법(`#/onboarding`)·Linux 눈 내리기(`#/snowfall`) 창 생성. 눈 내리기 창은 위젯 창을 부모로 둔 투명 창으로, 입력을 모두 통과시키고(`setIgnoreMouseEvents(true)`) 포커스 없이 표시한다(`showInactive`, X11 창 관리자가 항상 위를 다루도록 `focusable: false`는 쓰지 않음). 트리 꾸미기와 사용법은 하나씩만 연다. 트리 꾸미기는 처음 열 때 위젯 옆에 놓고, 작업 영역이 작으면 창을 줄여 전체가 보이게 한다. 적용하지 않은 변경이 있는 트리 꾸미기 창은 확인을 받고 닫으며 앱 종료는 막지 않는다. Linux에서는 모든 창에 앱 아이콘(배포본 `icon.png`(extraResources), 개발 중 `build/icon.png`)을 256px로 줄여 창 아이콘으로 준다 |
| `src/main/onboardingController.ts` | 사용법 창을 하나만 열고, 열린 동안 주 모니터의 작업 영역을 덮게 유지(배율·모니터 구성 변경 대응). 사용자가 닫으면 봤다고 기록한다. 불러오기에 실패하거나 화면 프로세스가 죽으면 기록 없이 창을 없애 메뉴로 다시 열 수 있게 한다 |
| `src/main/treeController.ts` | 위젯 창의 크기·드래그·위치 저장·클릭 투과. Windows·macOS는 포인터 판정에 따라 마우스 무시를 켜고 끄고, Linux는 창 모양(`setShape`)을 트리 윤곽으로 자른다. 트리 꾸미기 창이 열린 동안에는 저장값을 두고 위젯의 항상 위만 잠시 푼다. Linux는 눈 내리기를 켠 동안만 눈 내리기 창을 위젯 창이 보인 뒤에 두고 위젯 창의 자리·크기(크기 변경, 저장 실패 복구, 창 관리자의 이동·크기 변경 포함)와 항상 위를 맞추며, 드래그 동안에는 눈 창을 숨기고 요청을 보내지 않다가 놓으면 새 자리에서 포커스 없이 다시 보이며, 끄거나 위젯 창이 닫히면 없앤다. 눈 창이 포커스를 받으면 위젯 창에 돌려준다 |
| `src/main/autoLaunch.ts`, `src/main/autoLaunchLinux.ts` | 시작 시 자동 실행. 저장 파일 없이 OS 설정을 직접 읽고 바꾸며, 읽지 못하면 상태를 단정하지 않고(확인 불가) 바꾸기 전에 다시 읽는다. Windows 포터블은 `PORTABLE_EXECUTABLE_FILE`을 `Tree on Desk` 이름으로 현재 사용자 로그인 항목에 등록하고 같은 이름·경로·인자 없음인 사용자 범위 항목만 본다(작업 관리자에서 끄면 꺼짐). macOS는 앱을 로그인 항목으로 등록하고 승인 대기(`requires-approval`)를 알린다. Linux AppImage는 XDG autostart desktop 파일과 userData의 고정 런처(`autostart-launcher.sh`)를 무작위 임시 폴더에 쓴 뒤 rename으로 바꿔 넣고, desktop 파일을 쓰지 못하면 런처를 원래대로 돌린다. 읽기는 막지 않는 모드로 열어 일반 파일만 읽는다(FIFO·디렉터리는 확인 불가). Exec는 `/bin/sh "<런처>" <AppImage 경로 바이트의 8진수>`로 GLib·systemd 모두 escape 해석이 필요 없다. Hidden·`X-*-Autostart-enabled=false`·OnlyShowIn/NotShowIn·TryExec·AutostartCondition·다른 경로·런처 변경·AppImage 없음은 꺼짐으로 본다. FUSE 없이 실행 중이면 `--appimage-extract-and-run`을 붙인다. 개발 중이거나 경로를 Exec에 담을 수 없으면 지원하지 않는다 |
| `src/main/menuTemplate.ts`, `src/main/trayAndMenu.ts` | 트리 우클릭과 트레이가 함께 쓰는 메뉴 항목(테마 아래 `눈 효과`: 눈 내리기·트리에 눈 덮기 체크와 모두 켜기·끄기, 위치 잠금 아래 `시작 시 자동 실행`: 메뉴를 만들 때마다 OS 상태를 다시 읽고, 바꾼 뒤와, 5초 주기 확인에서 트레이에 표시된 값과 OS 상태가 다를 때 트레이를 다시 만들며, 실패·확인 불가·승인 대기는 OS별 문구의 대화 상자로 알림), 트레이 아이콘과 앱 메뉴. 트레이 아이콘은 배포본에서 `resources/tray`(extraResources), 개발 중에는 저장소의 `resources/tray`에서 읽는다 |
| `src/main/store.ts` | 위젯 상태의 단일 기준. 변경을 검증해 합치고 `electron-store` 파일에 저장. 읽을 수 없는 파일은 `config.json.broken-<시각>`으로, 개인 프리셋이 3개를 넘는 파일은 `config.json.presets-<내용 해시>`로 원본을 보존. 이 앱에 없는 장식은 시작할 때 저장 파일에 있던 것만 앱을 끌 때까지 허용 |
| `src/main/position.ts` | 창 크기·위치 계산(작업 영역 보정, 드래그, 포인터 기준 크기 변경, 위젯 옆 창 배치) |
| `src/main/ipc.ts` | 상태 조회·변경과 위젯 조작 IPC. 위젯 조작과 크기 변경은 위젯 창이 보낸 것만 처리. 상태 변경은 위젯과 편집 창만 할 수 있고, 창 위치와 사용법 기록은 Main만 바꾼다. 확정 상태를 열린 창에 전달. 개인 프리셋 저장·삭제와 클립보드는 편집 창이 보낸 요청만 처리 |
| `src/main/presets.ts` | 개인 프리셋 저장·삭제. 이름과 3개 한도를 확인하고 새 ID를 만든다. 위젯 배치는 바꾸지 않는다 |
| `src/main/shareClipboard.ts` | 공유 JSON 한도(UTF-8 64KiB) 안에서 클립보드 쓰기 |
| `src/shared/types.ts`, `src/shared/widgetState.ts` | Main·preload·renderer 공용 상태 타입, 기본값·크기 규격·유효성 검사와 이전 저장값 변환. 처음 실행 기본값은 멀티컬러 조명·항상 위·140px이고 저장 파일의 유효한 값은 그대로 쓴다. 너비는 140~560px(14px 간격), 빠른 크기는 140·280·560px이며 너비 대신 `size`를 저장하던 이전 파일은 그때 크기(280·420·560px)로 옮긴다. 눈 효과(`snowfall`, `treeSnow`)는 기본 꺼짐이고 창 모양 키(`shapeKey`)에 넣지 않는다 |
| `src/shared/ornaments.ts` | 오너먼트 16종 목록과 상대 좌표를 캔버스 좌표로 바꾸는 계산 |
| `src/shared/ornamentEdit.ts`, `src/shared/ornamentDraft.ts` | 편집 화면의 좌표 변환·이동·삭제 판정과 배치 목록 계산. `ornamentDraft.ts`는 초안과 저장된 배치의 전환 |
| `src/shared/presets.ts` | 추천 프리셋 3종, 공유 JSON을 만들고 읽을 때의 검증과 안전 상한 |
| `src/shared/uniqueIds.ts`, `src/shared/latest.ts`, `src/shared/messageSlot.ts` | 겹친 ID 나누기, 더 새로운 작업이 있었는지 판정, 가장 최근 작업의 안내만 남기는 처리 |
| `src/shared/onboarding.ts` | 사용법 카드의 범위 제한과 스와이프 판정 |
| `src/shared/lights.ts` | 무작위 점멸의 다음 조합과 간격 계산 |
| `src/shared/snow.ts` | 내리는 눈송이의 위치·크기·속도·흔들림 계산. 픽셀 테마는 캔버스 1px 격자에 맞춘다 |
| `src/shared/hitTest.ts`, `src/shared/widthInput.ts` | 불투명 영역 판정과 창 모양 사각형, 창 모양의 재계산 시점(`shapeSync`), 휠·단축키를 크기 단계로 바꾸는 계산 |
| `src/preload/index.ts`, `src/preload/api.d.ts` | contextBridge로 허용된 호출만 `window.api`에 노출하고 그 타입을 정의 |
| `src/renderer/` | React 단일 번들. 창 종류는 해시 라우트(`#/`, `#/editor`, `#/onboarding`, Linux 눈 내리기 `#/snowfall`)로 구분 |
| `src/renderer/src/pages/WidgetPage.tsx`, `useTreeInteraction.ts` | 위젯 화면. 상태를 구독(`useWidgetState.ts`, 편집 화면과 공용)해 TreeCanvas에 전달하고(Linux는 내리는 눈을 그리지 않고 `SnowfallPage.tsx`의 눈 내리기 창이 트리 주변 여백까지 그린다. 모든 OS에서 위젯을 끌어 옮기는 동안 내리는 눈을 숨겼다가 놓거나 취소·잠금되면 다시 보인다), 트리 위의 드래그·우클릭·크기 입력을 Main에 전달 |
| `src/renderer/src/pages/EditorPage.tsx`, `useOrnamentDrag.ts` | 트리 꾸미기 화면. 초안을 창 안에만 두고 적용할 때만 `updateState({ ornaments })`로 저장. 새 장식 배치와 기존 장식 이동을 같은 끌기로 처리 |
| `src/renderer/src/pages/OnboardingPage.tsx`, `onboarding.css` | 사용법 화면. 어두운 배경 위 3장 카드를 스와이프·좌우 키·점으로 넘긴다. 현재 점은 막대로 늘어난다. 작업 영역이 작으면 그림을 줄이거나 숨기고 글을 스크롤한다. 그림은 `TreeCanvas`와 추천 프리셋을 다시 쓰고, 종료는 창을 닫기만 하며 기록은 Main이 한다 |
| `src/renderer/src/components/` | props만으로 그리는 공용 트리(`TreeCanvas`: 본체 → 쌓인 눈 → 전구 → 오너먼트 → 내리는 눈), 조명(`LightLayer`), 내리는 눈(`SnowfallLayer`: CSS transform 애니메이션, 입력 통과, 끄면 언마운트, 동작 줄이기 설정과 창이 안 보일 때 정지), 장식 팔레트(`OrnamentPalette`), 프리셋 패널(`PresetPanel`), 공유 JSON 입력과 불러오기(`SharePanel`), 미리보기 오른쪽 위의 공유 버튼(`ShareButton`), 본체·장식의 클릭 영역과 Linux 창 모양(`hitMask`), 테마별 에셋 주소 |
| `electron.vite.config.ts`, `tsconfig*.json` | 빌드 설정과 Node(main·preload)/Web(renderer) 타입 검사 범위 |
| `electron-builder.yml` | 배포 패키징. Windows 포터블 exe(x64), macOS dmg·zip(arm64·x64, ad-hoc 서명), Linux AppImage(x64). app.asar에는 `out/`과 런타임 의존성만 넣고 트레이 아이콘은 밖에 둔다. 앱·실행 파일 이름은 `productName`(`Tree on Desk`)이고 Linux만 `linux.executableName`(`tree-on-desk`)을 쓴다. 배포 파일 이름(`artifactName`)은 `package.json`의 `name`을 따른다 |
| `scripts/after-pack-linux.mjs` | Linux 실행 파일을 `<이름>.bin`으로 바꾸고 같은 이름의 셸 런처로 감싸 `--ozone-platform=x11`을 붙인다. 사용자가 `--ozone-platform`을 넘기면 그 값을 쓰고, 공백으로 나눈 형태는 Chromium이 읽는 등호 형태로 바꾼다. 값이 없으면 종료 코드 2로 알린다. `--` 뒤 앱 인자는 건드리지 않는다 |
| `build/`, `scripts/make-app-icons.py` | 배포용 앱 아이콘(png·ico·icns)과 생성 스크립트. 픽셀 테마의 트리·전구·첫 추천 프리셋을 앱과 같은 좌표로 겹친다 |
| `resources/tray/` | OS별 트레이 아이콘(Windows ico, macOS 템플릿 이미지, Linux png) |
| `.github/workflows/release.yml` | 수동 실행과 `v*` 태그에서 세 OS 배포본을 만들어 아티팩트로 올린다. 태그면 `package.json` 버전과 맞는지 확인하고 Release 초안에 붙인다 |

## 앱 개발·검증 명령

Node 22.12.0 이상(Electron 45 요구, `package.json` engines)에서 저장소 루트 기준으로 실행한다. Electron 바이너리는 `npm ci`로 설치되지 않는다. `npm run dev`와 `npm run preview`가 실행 전에 `install-electron`으로 잠금 파일 버전을 내려받으며, 이미 있으면 건너뛴다.

```sh
npm ci              # 의존성 설치(lockfile 기준)
npm run dev         # 개발 모드: renderer dev server + Electron TreeWindow 실행
npm run typecheck   # main·preload·renderer 타입 검사
npm test            # 상태 저장·위젯 창·메뉴·장식 좌표·에셋·편집·프리셋·입력·사용법·눈 효과·자동 실행 단위 테스트(node:test)
npm run build       # 타입 검사 후 out/ 에 main·preload·renderer 번들 생성
npm run preview     # 빌드 결과로 앱 실행
```

Linux의 Wayland 세션에서는 X11(XWayland)로 실행한다. Electron이 시작할 때 화면 방식을 정하므로 앱 코드가 아니라 실행 인자로 지정해야 한다.

```sh
npm run dev -- -- --ozone-platform=x11
```

### 배포 패키징

각 OS의 배포본은 그 OS에서 만든다. 결과는 `dist/`에 생긴다. 서명 인증서는 쓰지 않는다.

```sh
npm run package:linux   # tree-on-desk-<버전>-linux-x86_64.AppImage
npm run package:win     # tree-on-desk-<버전>-win-x64.exe (portable)
npm run package:mac     # tree-on-desk-<버전>-mac-{arm64,x64}.{dmg,zip}
node --test scripts/after-pack-linux.test.mjs   # Linux 런처의 인자 처리(Windows 제외)
```

GitHub Actions `Release` 워크플로는 Node 24로 `npm ci` → `typecheck` → `test` → `build` → `electron-builder --publish never`를 OS마다 실행한다. `v*` 태그면 Release 초안을 만든다. `electron-winstaller`의 설치 스크립트는 Squirrel.Windows용이라 쓰지 않으며 npm의 설치 스크립트 승인 목록에 넣지 않는다.

## 하네스 검증과 업데이트

저장소 루트에서 아래 명령을 실행한다.

```sh
node --test scripts/branch-guard.test.mjs
```

설치한 [공통 하네스](https://github.com/yonguki1992/private-harness-boilerplate) 원본 커밋은 [.harness-revision](../.harness-revision)에 기록한다. 이 값은 `harness.py`만 바꾸고 손으로 고치지 않는다.

### 원본과 다른 파일

이 프로젝트는 공통 하네스 0.2.0(`b2d65d3`) 위에 Herdr + Cloud Co-op 전용 규칙을 더했다([H-004](../tasks/H-004.json)). 관리 파일 중 아래 7개의 차이는 의도한 것이다.

| 관리 파일 | 전용 변경 |
| --- | --- |
| `AGENTS.md` | AI별 역할, 단일 작성자, done 직접 기록, 댓글 표기 |
| `docs/workflow/COLLABORATION.md` | 4단계 절차, 검토자 구분, 재검증 흐름, PR 댓글 규칙 |
| `docs/workflow/TASKS.md` | done 전환 권한 |
| `docs/workflow/QUALITY.md` | 검토 SHA와 검토 환경별 기록 기준 |
| `docs/templates/REVIEW.md` | `[Codex]` 제목 |
| `scripts/branch-guard.mjs` | 핫픽스 done 기록 안내 문구 |
| `scripts/branch-guard.test.mjs` | 위 문구의 기대값 검사 |

공통 하네스 체크아웃에서 `python3 harness.py status <프로젝트 경로>`를 실행하면 이 7개가 `Modified managed files`로 나오고 종료 코드는 1이다. 목록이 표와 같으면 정상이다. 표에 없는 파일이 나오면 원인을 먼저 확인한다. 전용 변경을 더하거나 없애면 표도 고친다.

### 새 버전 반영

관리 파일이 원본과 다르면 `update`는 `Review local changes before updating.`으로 중단한다. 검사를 우회하지 않고 작업 브랜치에서 다음 순서로 진행한다.

1. 작업 트리가 깨끗한지 확인하고 `status` 목록을 표와 대조한다. 전용 변경은 현재 커밋에 보존된다.
2. 다른 파일을 `.harness-revision` 커밋의 `core/` 내용으로 되돌려 이 변경만 커밋한다. 파일마다 공통 하네스 체크아웃에서 `git show <설치 커밋>:core/<파일>`로 원본을 얻는다.
3. `python3 harness.py update <프로젝트 경로>`를 실행하고 결과를 커밋한다. 이때 `.harness-revision`도 갱신된다.
4. 2번 커밋을 `git revert`해 전용 변경을 새 원본 위에 다시 적용한다. 충돌하면 원본의 새 내용과 전용 규칙을 모두 살려 합친다.
5. 충돌이 없었어도 새 원본과 전용 규칙이 모순되지 않는지 읽어 확인한다. 하네스 검증 명령을 실행하고 `status` 목록을 표와 다시 대조한다.
6. 검증 결과를 카드에 남기고 PR을 만든다. 2~4번의 중간 커밋만 따로 push하지 않는다.
