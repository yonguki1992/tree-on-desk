# 협업 운영 절차

## 역할과 변경 소유권

역할은 [AGENTS.md](../../AGENTS.md)를 따른다. AI 중 저장소 파일을 고치는 것은 Claude Code뿐이다. agy와 Codex는 읽고 의견을 내며, 고칠 내용은 Claude Code에 전달한다. 독립 검토를 했다고 허위로 쓰지 않는다.

Codex를 쓸 수 없을 때는 용욱님이 이미 결정한 내용에 한해 Claude Code가 카드·스펙부터 구현까지 진행할 수 있다. 이때 PR에 독립 리뷰가 없다고 적는다. 리뷰를 기다릴지 병합할지는 용욱님이 정한다.

동시 작업은 작업별 브랜치와 별도 worktree를 쓴다. 같은 작업 디렉터리를 두 세션이 동시에 고치지 않는다. 카드의 변경 경로가 겹치면 순서를 먼저 정한다.

`package.json`, lockfile, 빌드 설정, shared 계약, migration 번호, AGENTS.md, MODULES.md, TODO.md는 공유 파일이다. 카드에서 변경 담당을 정하고 동시에 고치지 않는다. lockfile은 손으로 편집하지 않는다.

## 브랜치 정책

- 핫픽스를 제외한 모든 작업은 `develop`을 통합 기준으로 쓴다. fetch 후 최신 `origin/develop`에서 `feat/<ID>-...`, `fix/<ID>-...`, `docs/<ID>-...` 브랜치를 만든다. 예: `feat/H-004-db`.
- 일반 PR은 `작업 브랜치 → develop`이고 base를 명시한다. PR 작성·검토 때 base, 실제 diff, 선행 PR, CI를 확인한다.
- 열린 PR이 있는 작업을 재개할 때는 그 PR의 최신 리뷰와 CI를 먼저 확인한다.
- `main`은 사용자가 검증된 변경을 반영하는 기준 브랜치다. `develop → main` 통합 PR은 사용자가 시점과 범위를 정할 때 준비한다.
- 클라우드 세션이 배정하는 `claude/*` 브랜치는 쓰지 않는다. Claude Code의 branch-guard 훅이 이를 검사하지만 셸을 완전히 해석하지 않는 안전장치이며 GitHub branch protection을 대신하지 않는다.
- 카드 branch에는 실제 작업 브랜치를, handoff에는 base와 기준 SHA를 적는다.

## 배포 버전 결함 수정(hotfix)

- 대상은 main에 반영되어 배포된 버전의 결함 중 다음 정기 통합까지 기다리기 어려운 것이다. 기능 추가·리팩터링은 일반 작업이다.
- 사용자가 핫픽스 처리를 명시한 경우에만 최신 `origin/main`에서 `hotfix/HF001-<설명>` 브랜치를 만든다. handoff에 기준 main SHA·결함 배포 버전·사유를 남긴다.
- 패치 버전을 올리고 버전 파일·잠금 파일·릴리스 문서를 같은 브랜치에서 갱신한다(예 0.4.0 → 0.4.1). lockfile은 패키지 도구로 갱신한다. develop에 이미 준비 중인 더 높은 버전을 낮추지 않는다.
- 같은 hotfix 브랜치로 main 대상 PR과 develop 대상 PR을 열고 서로 링크한다. 두 PR 본문과 카드 handoff에 "main·develop 모두 병합 필요"를 적는다.
- develop과 충돌하면 최신 `origin/develop`에서 `hotfix/HF001-<설명>-develop` 통합 브랜치를 만들어 hotfix 브랜치를 merge하고, 그 브랜치로 새 develop PR을 연다. 원본 hotfix 브랜치에는 develop 변경을 합치지 않는다. 원본 hotfix에 수정이 추가되면 통합 브랜치에 다시 merge하고 develop PR의 diff와 CI를 확인한다. 기존 PR 종료와 원격 브랜치 삭제는 사용자가 한다.
- 두 대상 모두 검증과 병합이 확인된 뒤에만 용욱님이 카드를 done으로 바꾼다.
- 배포본에서 재현된 결함은 수정 후 같은 조건의 결과를 evidence에 남긴다.

## 진행 순서

### Phase 1. 설계 합의

용욱님, agy, 로컬 Codex가 저장소를 읽으며 설계를 토론한다. 이 단계에서는 파일을 고치지 않는다. agy가 용욱님이 채택한 안을 [합의 메모](PLANNING-BRIEF.md)로 정리한다. 원하는 동작이 이미 분명하면 Phase 2부터 시작한다.

### Phase 2. 구현과 PR

1. agy가 합의 메모를 herdr로 Claude Code에 전달한다.
2. Claude Code가 [작업 카드](TASKS.md)를 만들거나 갱신한다. 범위·완료 조건·담당·변경 경로·의존 작업을 적고, 요구사항이 미정이면 blocked로 드러낸다.
3. 필요한 최소 변경을 구현한다. 계약 변경은 호출부·테스트를 함께 고친다.
4. 변경 범위에 맞게 검증하고 결과를 카드 evidence와 PR 본문에 남긴다. push하고 PR을 만든 뒤 카드를 `review`로 둔다.

### Phase 3. 검토

| PR 종류 | 검토자 | 방식 |
| --- | --- | --- |
| 코드 포함 | Codex Cloud | 원격 샌드박스에서 테스트와 리뷰 |
| 문서·에셋만 변경 | 로컬 Codex | 읽기 전용 경량 검토 |

결과는 모두 [리뷰 양식](../templates/REVIEW.md)에 맞춰 GitHub PR 댓글로 남긴다. push 전에 로컬에서 주고받은 검토는 PR 본문에 출처와 대상 커밋을 적는다.

### Phase 4. 반영과 완료

1. Claude Code가 일반 댓글과 인라인 리뷰 댓글을 모두 회수한다. `gh pr view --comments`에는 인라인 댓글이 나오지 않으므로 따로 조회한다.

   ```sh
   gh pr view <번호> --comments
   gh api --paginate 'repos/{owner}/{repo}/pulls/<번호>/comments'
   ```

2. 합의한 설계 안의 단순 수정은 아래 순서로 반영한다. 이전 검토는 이전 head에만 유효하므로 push로 끝내지 않는다.
   1. 카드를 `in_progress`로 바꾸고 수정한다.
   2. 수정이 영향을 주는 범위를 다시 검증하고 카드 evidence를 갱신한다.
   3. push하고 PR 댓글로 회신한다. 지적별 반영 내용과 새 커밋 SHA를 적고, 반영하지 않은 지적은 이유를 적는다.
   4. Phase 3으로 돌아가 새 head의 재검토를 받고 CI 결과를 확인한다. 새 지적이나 CI 실패가 있으면 처음부터 반복한다.
   5. 재검토와 CI가 끝나면 카드를 `review`로 되돌린다. 이 복귀 커밋은 아래 조건을 모두 지킬 때만 재검토를 생략한다.
      - 해당 카드의 `status`를 `in_progress`에서 `review`로 바꾸고, 이미 수행한 검토·검증 결과를 `evidence`와 `handoff`에 기록하는 변경만 담는다.
      - `git diff <검토 SHA> <최종 head SHA>`로 그 변경만 있는지 확인하고, 두 SHA를 PR 댓글에 적는다.
      - 최종 head의 CI 결과를 확인한다.

      `scope`, `acceptance`, `dependsOn` 등 카드의 다른 필드를 바꾸거나 `evidence`·`handoff`에 새 요구사항이나 결정을 더하면 카드만 고쳤더라도 Phase 3 검토를 받는다.

   독립 검토를 받을 수 없으면 검증과 CI 확인까지 마친 뒤 `review`로 되돌린다. 최신 head가 미검토라는 점과 마지막으로 검토받은 SHA를 카드와 PR 댓글에 적어 알린다. 검토를 기다릴지 병합할지는 용욱님이 정한다.
3. 설계를 바꿔야 하거나 Codex와 합의하지 못하면 수정을 멈추고 agy에 알린다. agy가 herdr로 중재하고 Phase 1로 돌아간다. 제품 결정은 용욱님이 한다.
4. 용욱님이 병합하고 `tasks/<ID>.json`을 직접 done으로 바꾼 뒤 알린다. AI는 done 처리용 PR을 만들지 않는다.

결함·후속 작업은 해당 카드에 적고, 계획이 바뀔 때만 Todo를 고친다.

## PR 댓글

- 모든 AI가 용욱님의 GitHub 계정으로 댓글을 남기므로 제목 맨 앞에 반드시 `[Claude]` 또는 `[Codex]`를 붙인다. 예: `# [Claude] PR #7 검토 반영`
- 검토 댓글에는 대상 커밋 SHA를, 회신 댓글에는 반영한 커밋 SHA를 적는다.
- agy는 댓글을 쓰지 않는다.

## 커밋

커밋은 작업 ID를 포함한 작은 논리 단위로 만든다. 요청받지 않은 force push, 대규모 정리, 타인 변경 복구를 하지 않는다. 실제로 만들거나 조회한 브랜치·커밋·PR만 기록한다.
