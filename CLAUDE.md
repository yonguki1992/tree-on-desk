# Claude Code 진입점

@AGENTS.md

## 브랜치

- 작업 브랜치는 최신 `origin/develop`에서 `feat|fix|docs/<작업ID>-<설명>`으로 만들고 PR base는 `develop`으로 명시한다. 클라우드 세션이 배정하는 `claude/*` 브랜치는 쓰지 않는다.
- 핫픽스와 예외는 [협업 운영 절차](docs/workflow/COLLABORATION.md)를 따른다.
- `.claude/settings.json`의 branch-guard 훅이 규칙에 맞지 않는 브랜치 생성과 main·develop·`claude/*` push를 거부한다. 거부되면 우회하지 말고 규칙에 맞는 브랜치로 바꾸거나 사용자에게 묻는다.

사용자가 규칙이 바뀌었다고 알리면 현재 브랜치와 upstream을 확인하고 AGENTS.md와 담당 카드를 다시 읽는다.
