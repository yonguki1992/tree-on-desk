# Tree on Desk 프로젝트 지침

## 제품 범위

작업 중 모니터 한구석에 두는 데스크톱 크리스마스 트리 위젯이다. 기획서 v1.1 초안은 오너먼트 자유 배치, 조명과 테마 전환, 로컬 프리셋과 JSON 공유를 제안한다. 제품 작업은 용욱님이 채택한 범위로 카드를 만든다.

## 스택과 모듈 경계

대상은 Windows와 macOS다. Electron, React, TypeScript를 `electron-vite`로 빌드한다(T001). Main이 창과 저장 상태를 관리하고 Renderer가 트리와 편집 화면을 그린다.

| 경로 | 책임 |
| --- | --- |
| `src/main/index.ts` | 앱 수명주기와 단일 실행, TreeWindow 생성(투명·무테·작업표시줄 숨김)과 저장 위치 복원 |
| `src/main/store.ts` | 위젯 상태의 단일 기준. 변경을 검증해 합치고 `electron-store` 파일에 저장. 읽을 수 없는 파일은 `config.json.broken-<시각>`으로 보존 |
| `src/main/position.ts` | 창 위치를 모니터 작업 영역 안으로 보정 |
| `src/main/ipc.ts` | 상태 조회·변경 IPC 핸들러, 확정 상태를 열린 창에 전달 |
| `src/shared/types.ts`, `src/shared/widgetState.ts` | Main·preload·renderer 공용 상태 타입, 기본값과 유효성 검사 |
| `src/preload/index.ts`, `src/preload/api.d.ts` | contextBridge로 허용된 호출만 `window.api`에 노출하고 그 타입을 정의 |
| `src/renderer/` | React 단일 번들. 창 종류는 해시 라우트(`#/`, 이후 `#/editor`, `#/onboarding`)로 구분 |
| `electron.vite.config.ts`, `tsconfig*.json` | 빌드 설정과 Node(main·preload)/Web(renderer) 타입 검사 범위 |

## 앱 개발·검증 명령

Node 22.12.0 이상(Electron 45 요구, `package.json` engines)에서 저장소 루트 기준으로 실행한다. Electron 바이너리는 `npm ci`로 설치되지 않는다. `npm run dev`와 `npm run preview`가 실행 전에 `install-electron`으로 잠금 파일 버전을 내려받으며, 이미 있으면 건너뛴다.

```sh
npm ci              # 의존성 설치(lockfile 기준)
npm run dev         # 개발 모드: renderer dev server + Electron TreeWindow 실행
npm run typecheck   # main·preload·renderer 타입 검사
npm test            # 상태 저장·창 위치 단위 테스트(node:test)
npm run build       # 타입 검사 후 out/ 에 main·preload·renderer 번들 생성
npm run preview     # 빌드 결과로 앱 실행
```

배포 패키징(`electron-builder`)은 T008에서 추가한다.

## 하네스 검증과 업데이트

저장소 루트에서 아래 명령을 실행한다.

```sh
node --test scripts/branch-guard.test.mjs
```

[공통 하네스 저장소](https://github.com/yonguki1992/private-harness-boilerplate)의 체크아웃에서 `python3 harness.py status <프로젝트 경로>`로 설치 버전과 공통 파일을 확인한다. 새 버전을 반영할 때는 작업 브랜치에서 `update`를 실행한 뒤 같은 검사를 반복한다. 설치한 원본 커밋은 [.harness-revision](../.harness-revision)에 기록한다.

이 프로젝트는 공통 하네스 0.2.0 위에 Herdr + Cloud Co-op 전용 규칙을 더했다([H-004](../tasks/H-004.json)). 그래서 `AGENTS.md`, `docs/workflow/`, `docs/templates/REVIEW.md`, `scripts/branch-guard.mjs`가 원본과 다르다. `update` 후에는 이 차이가 남아 있는지 확인한다.
