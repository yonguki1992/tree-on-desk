<div align="center">

# Tree on Desk

<img src="docs/images/widget-preview.png" alt="'클래식 크리스마스' 프리셋으로 꾸민 픽셀 테마 트리 위젯. 트리에 눈이 쌓여 있고 주변에 눈이 내린다" width="240">

*모니터 한구석에, 조용한 크리스마스.*

</div>

일 년 내내 모니터를 봤으니, 연말에는 트리도 좀 봅시다. 클릭은 투과되고, 전구는 반짝이며, 꾸민 트리는 JSON으로 동료에게 보낼 수 있습니다.

트리를 끌어 원하는 자리에 두고, 오너먼트를 꾸미고, 조명과 테마(픽셀·벡터)를 바꿀 수 있습니다. 장식을 다는 데 실적도, 계정도, 운도 필요 없습니다.

## 설치와 실행

[Releases](https://github.com/yonguki1992/tree-on-desk/releases)에서 OS에 맞는 파일을 받습니다. 설치 과정 없이 바로 실행합니다.

| OS | 파일 | 실행 |
| --- | --- | --- |
| Windows 10/11 (x64) | `tree-on-desk-<버전>-win-x64.exe` | 포터블 실행 파일을 더블클릭 |
| macOS 13 이상 (Apple Silicon) | `tree-on-desk-<버전>-mac-arm64.dmg` 또는 `.zip` | dmg: 열어서 `Tree on Desk.app`을 응용 프로그램 폴더로 끌어다 놓고 실행. zip: 압축을 풀어 나온 `Tree on Desk.app`을 응용 프로그램 폴더로 옮긴 뒤 실행 |
| macOS 13 이상 (Intel) | `tree-on-desk-<버전>-mac-x64.dmg` 또는 `.zip` | 위와 같음 |
| Linux (x64) | `tree-on-desk-<버전>-linux-x86_64.AppImage` | `chmod +x`로 실행 권한을 준 뒤 실행 |

처음 실행하면 사용법이 나옵니다. 트리나 트레이 아이콘을 우클릭하면 메뉴가 열리고, 메뉴의 **사용법 다시 보기**로 다시 볼 수 있습니다. 설정은 OS의 앱 데이터 폴더 아래 `tree-on-desk`에 저장됩니다.

### 시작 시 자동 실행

메뉴의 **시작 시 자동 실행**을 켜면 PC에 로그인할 때 트리가 함께 뜹니다. 체크 표시는 앱 설정이 아니라 OS의 실제 등록 상태를 따르고, 시스템 설정 등에서 바꾸면 메뉴에도 반영됩니다.

- **Windows**: 받은 포터블 exe의 위치를 현재 사용자의 시작프로그램에 등록합니다. 작업 관리자의 **시작 앱**에서 꺼 두면 메뉴에도 꺼진 것으로 보이고, 메뉴에서 다시 켜면 다시 켜집니다.
- **macOS**: 앱을 로그인 항목에 등록합니다. 허용이 필요하다는 안내가 나오면 **시스템 설정 → 일반 → 로그인 항목**에서 Tree on Desk를 허용합니다. 앱을 응용 프로그램 폴더로 옮긴 뒤 켜는 것을 권장합니다.
- **Linux**: `~/.config/autostart/tree-on-desk.desktop`(또는 `$XDG_CONFIG_HOME/autostart`)과, 이것이 실행하는 런처 `~/.config/tree-on-desk/autostart-launcher.sh`를 만듭니다. 세션 설정에서 끈 항목은 꺼진 것으로 보입니다. `--appimage-extract-and-run`으로 실행 중에 켜면 로그인 때도 같은 방식으로 실행합니다. 설정 폴더 경로에 `"` `` ` `` `$` `\` `%`가 있으면 이 항목을 쓸 수 없어 비활성화됩니다.

Windows 포터블 exe와 Linux AppImage는 파일 위치로 등록합니다. 파일을 옮기거나 새 버전 파일로 바꾸면 자동 실행이 꺼진 것으로 보이니, 새 파일을 실행한 뒤 메뉴에서 다시 켜 주세요. 개발 중(`npm run dev`)에는 이 항목을 쓸 수 없습니다.

### 서명하지 않은 배포본 안내

이 배포본은 코드 서명 인증서 없이 만듭니다. 처음 실행할 때 OS가 경고를 띄웁니다. 아래 방법으로 경고를 넘기는 것은 이 저장소의 [Releases](https://github.com/yonguki1992/tree-on-desk/releases)에서 직접 받은 파일일 때만 하세요.

- **Windows SmartScreen**: "Windows의 PC 보호" 창에서 **추가 정보** → **실행**을 누릅니다.
- **macOS Gatekeeper**: ad-hoc 서명만 되어 있어 "확인되지 않은 개발자" 경고가 나옵니다. 앱을 우클릭(또는 Control+클릭)해 **열기**를 고르거나, **시스템 설정 → 개인정보 보호 및 보안**에서 **그래도 열기**를 누릅니다. macOS 15 이상에서는 시스템 설정 경로만 쓸 수 있습니다.

### Linux: X11과 XWayland

X11 세션과, Wayland 세션의 XWayland에서 동작합니다. 네이티브 Wayland는 지원하지 않습니다. 투명 창의 클릭 투과와 창 위치 지정이 X11에 의존하기 때문입니다.

AppImage는 실행할 때 `--ozone-platform=x11`을 자동으로 붙여 Wayland 세션에서도 XWayland로 뜹니다. 직접 `--ozone-platform=<값>`(또는 `--ozone-platform <값>`)을 넘기면 그 값을 씁니다. AppImage 실행에 FUSE가 필요합니다. FUSE가 없으면 `--appimage-extract-and-run`을 붙여 실행합니다.

트레이 아이콘은 StatusNotifierItem(AppIndicator)을 지원하는 패널에 나타납니다. GNOME은 AppIndicator 확장이 필요합니다. 트레이가 없어도 트리 우클릭 메뉴로 모든 기능을 쓸 수 있습니다.

## 개발

Node 22.12.0 이상이 필요합니다. 저장소 루트에서 실행합니다.

```sh
npm ci              # 의존성 설치
npm run dev         # 개발 모드로 실행
npm run typecheck   # 타입 검사
npm test            # 단위 테스트
npm run build       # out/ 에 번들 생성
```

Linux Wayland 세션에서 개발 모드를 띄울 때는 `npm run dev -- -- --ozone-platform=x11`을 씁니다.

### 배포본 만들기

각 OS의 배포본은 그 OS에서 만듭니다. 결과는 `dist/`에 생깁니다.

```sh
npm run package:linux   # AppImage (x64)
npm run package:win     # 포터블 exe (x64)
npm run package:mac     # dmg·zip (arm64, x64), ad-hoc 서명
```

GitHub Actions의 **Release** 워크플로가 세 OS에서 배포본을 만들어 아티팩트로 올립니다. `v<버전>` 태그를 push하면 태그와 `package.json` 버전이 같은지 확인한 뒤 Release 초안에 파일을 붙입니다. 초안 공개는 사람이 합니다.

앱 아이콘(`build/icon.*`)은 `python3 scripts/make-app-icons.py`(Pillow 필요)로 다시 만듭니다.

협업 규칙과 상세 구조는 [AGENTS.md](AGENTS.md)와 [프로젝트 지침](docs/PROJECT.md)을 봅니다.

올해도 수고하셨습니다. 메리 크리스마스! 🎄
