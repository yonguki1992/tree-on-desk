# 공통 에이전트 작업 규칙

## 역할

- 김용욱: 요구사항·우선순위와 PR 승인·거절·병합·닫기를 결정하고 실행한다. 병합 후 `tasks/<ID>.json`을 done으로 바꾸는 일도 직접 한다. AI는 approve/reject/merge/close, auto-merge 설정, done 처리용 후속 PR 생성을 하지 않고 검토 의견과 권고만 남긴다.
- Antigravity(agy, Gemini): 저장소를 직접 읽는 기획·오케스트레이터. herdr(hc)로 로컬 Codex와 Claude Code를 조율하고 비주얼 시안을 만든다. PR 댓글은 확인만 하고 쓰지 않는다. Claude Code와 Codex의 의견이 갈리면 herdr로 중재한다. 저장소 파일을 직접 고치지 않으며, 시안은 Claude Code가 저장소에 반영한다.
- Claude Code: AI 중 유일하게 저장소 파일을 고친다(Single Writer). 구현, 문서·시안 반영, 커밋, push, PR 생성을 맡는다. PR의 일반 댓글과 인라인 리뷰 댓글을 회수해 단순 수정은 반영하고 다시 push한다.
- Codex: 저장소 파일을 고치지 않고 검토한다. PR 검토 결과는 대상 커밋 SHA와 함께 PR 댓글로 남기고, 재검토 때는 기존 지적의 반영 여부를 적는다.
  - 로컬 Codex(herdr): 읽기 전용 설계 토론, 문서·에셋 등 경량 PR 검토
  - Codex Cloud: 코드가 포함된 PR의 원격 샌드박스 테스트와 리뷰
- 문서에 없는 제품 요구사항을 확정 사실로 만들지 않는다.

## 브랜치

일반 작업은 최신 `origin/develop`에서 작업 브랜치를 만들어 develop 대상 PR로 제안한다. AI는 main/develop에 직접 push하지 않는다. 핫픽스를 포함한 상세 정책은 [협업 운영 절차](docs/workflow/COLLABORATION.md)에 있다.

## 작업 기록

- 현재 작업 상태는 `tasks/<ID>.json`의 `status`만 기준으로 삼는다. 형식은 [작업 카드 규칙](docs/workflow/TASKS.md)을 따른다.
- `docs/TODO.md`는 목표·우선순위·순서와 카드 링크만 둔다. 상태를 옮겨 적지 않는다.
- PR 사실은 GitHub에서, 구현 사실은 코드와 검증에서 확인한다.

## 작업 시작

배정된 작업 카드와 실제 Git 상태를 확인한다. 제품 범위와 검증 명령은 [프로젝트 지침](docs/PROJECT.md), 협업 절차는 [협업 운영 절차](docs/workflow/COLLABORATION.md), 검증 기록 형식은 [검증과 완료 기준](docs/workflow/QUALITY.md)에서 필요할 때 찾아 읽는다. 다른 사람의 변경을 되돌리거나 덮어쓰지 않는다.

## 구현

- 과도한 추상화나 빈 계층을 만들지 않는다. 300줄을 넘는 수기 코드 파일은 책임 분리를 검토하고, 유지하면 카드에 이유를 남긴다.
- 구조 변경 시 모듈 목록과 관련 문서를 같은 변경에서 갱신한다. 확정 스택이나 주요 경계 변경은 ADR로 제안하고 사용자 결정을 받는다.
- 비밀키·실사용 로그·개인 경로·실DB를 Git에 넣지 않는다. 테스트 fixture는 익명화한 최소 데이터로 만든다.

## 작업 종료

- 수행한 검증 명령, 결과, 미실행 항목과 이유를 카드 evidence와 PR 본문에 남긴다. 실행하지 않은 것을 성공이라고 쓰지 않는다.
- 구현·검증을 마치고 PR에서 검토나 사용자 판단을 기다리는 작업은 `review`로 둔다. 지적을 반영하는 동안은 PR이 열려 있어도 `in_progress`로 되돌린다. 복귀 시점은 [협업 운영 절차](docs/workflow/COLLABORATION.md)의 Phase 4를 따른다. 구현 완료와 사용자 병합 완료를 구분한다. `done`은 용욱님이 병합 후 직접 기록한다.
- PR 댓글은 제목 맨 앞에 `[Claude]` 또는 `[Codex]`를 붙인다.
- PR이 인계 기록이다. 작업을 중간에 멈추거나 담당자가 바뀔 때만 `docs/handoffs/YYYY-MM-DD-<TASK-ID>-<agent>.md`에 [인계 양식](docs/templates/HANDOFF.md)으로 스냅샷을 남긴다. 날짜는 Asia/Seoul 기준이고 과거 스냅샷은 덮어쓰지 않는다.
