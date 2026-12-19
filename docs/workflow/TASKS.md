# 작업 카드 규칙

## 위치와 형식

- 루트 `tasks/<ID>.json`에 작업 하나당 파일 하나를 둔다. 예: `tasks/T001.json`.
- [카드 양식](../templates/TASK.json)을 복사한다. UTF-8, 2칸 들여쓰기, strict JSON을 쓴다.
- 아래 10개 필드만 쓴다. 중첩 카드나 추가 필드를 만들지 않는다.

| 필드 | 타입 | 내용 |
| --- | --- | --- |
| id | string | 파일명과 같은 작업 ID |
| title | string | 작업 제목 |
| status | string | todo / in_progress / blocked / review / done |
| owner | string | yonguki1992 / codex / claude 중 한 명. 미배정 todo만 빈 문자열 |
| branch | string | 실제 작업 브랜치. 미착수 todo는 빈 문자열 |
| dependsOn | string[] | 선행 작업 ID. 존재하는 카드만, 순환 금지 |
| scope | string[] | 변경 범위·경로 |
| acceptance | string[] | 완료 조건 |
| evidence | string[] | 실제 검증 결과·미실행 이유·근거 |
| handoff | string | 다음 행동·차단 사유·PR 링크·기준 SHA·관련 결정 |

핫픽스 ID는 `HF<숫자3자리>`(예 `HF001`)이고 필드는 같다. 상세는 [협업 운영 절차](COLLABORATION.md)의 핫픽스 규칙을 따른다.

## 상태

`todo → in_progress → review → done`

- `blocked`: 선행 결정·환경·작업이 막고 있다. 원인과 해제 조건을 handoff에 적는다.
- `review`: 구현·검증을 마치고 사용자 판단을 기다린다. 수정이 필요하면 `in_progress`로 되돌린다.
- `done`: 용욱님만 전환한다. 필요한 PR을 병합한 뒤 카드를 직접 고치고 알린다. AI는 done으로 바꾸거나 이를 위한 후속 PR을 만들지 않는다.

그 밖의 상태는 Claude Code가 고친다. 상태가 바뀌면 해당 카드만 고친다. Todo나 과거 기록과 상태를 맞추는 작업을 따로 만들지 않는다. 카드끼리 모순되거나 PR 사실과 다르면 해당 카드를 확인해 바로잡는다.
