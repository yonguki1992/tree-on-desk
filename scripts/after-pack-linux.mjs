// electron-builder afterPack 훅. Linux 배포본이 Wayland 세션에서도 X11(XWayland)로 뜨게 한다.
// Electron은 앱 코드가 돌기 전에 화면 방식을 정하므로 실행 파일 앞에서 인자를 넣어야 한다.
// .desktop의 실행 인자만으로는 AppImage를 직접 실행할 때 빠지므로 실제 실행 파일을 런처로 감싼다.
import { chmod, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * 사용자가 화면 방식을 넘기면 그 값을 쓴다. Chromium은 `--ozone-platform=값`만 읽으므로
 * `--ozone-platform 값`(공백으로 나눈 형태)은 등호 형태로 바꿔 넘긴다. 값이 없거나 다음 인자가 다른 옵션이나 `--`처럼
 * `-`로 시작하면 값이 빠진 것으로 보고, 그 인자를 값으로 가져가지 않고 시작하지 않은 채 알린다.
 * `--` 뒤는 앱 인자이므로 건드리지 않는다.
 */
export const launcherScript = (binary) => `#!/bin/sh
here=$(dirname "$(readlink -f "$0")")
fail() {
  echo "tree-on-desk: --ozone-platform에 값이 없습니다. 예: --ozone-platform=x11" >&2
  exit 2
}
chosen=
n=$#
while [ "$n" -gt 0 ]; do
  arg=$1
  shift
  n=$((n - 1))
  case "$arg" in
    --)
      set -- "$@" "$arg"
      while [ "$n" -gt 0 ]; do
        set -- "$@" "$1"
        shift
        n=$((n - 1))
      done
      ;;
    --ozone-platform | -ozone-platform)
      [ "$n" -gt 0 ] && [ -n "$1" ] || fail
      case "$1" in -*) fail ;; esac
      chosen=1
      set -- "$@" "--ozone-platform=$1"
      shift
      n=$((n - 1))
      ;;
    --ozone-platform= | -ozone-platform=) fail ;;
    --ozone-platform=* | -ozone-platform=*)
      chosen=1
      set -- "$@" "$arg"
      ;;
    *) set -- "$@" "$arg" ;;
  esac
done
[ -n "$chosen" ] || set -- --ozone-platform=x11 "$@"
exec "$here/${binary}" "$@"
`

export default async function afterPack(context) {
  if (context.electronPlatformName !== 'linux') return
  const name = context.packager.executableName
  const launcher = join(context.appOutDir, name)
  const binary = `${name}.bin`
  await rename(launcher, join(context.appOutDir, binary))
  await writeFile(launcher, launcherScript(binary))
  await chmod(launcher, 0o755)
}
