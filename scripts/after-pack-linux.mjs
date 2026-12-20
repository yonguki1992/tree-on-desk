// electron-builder afterPack 훅. Linux 배포본이 Wayland 세션에서도 X11(XWayland)로 뜨게 한다.
// Electron은 앱 코드가 돌기 전에 화면 방식을 정하므로 실행 파일 앞에서 인자를 넣어야 한다.
// .desktop의 실행 인자만으로는 AppImage를 직접 실행할 때 빠지므로 실제 실행 파일을 런처로 감싼다.
import { chmod, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/** 사용자가 --ozone-platform을 직접 넘기면 그 값을 그대로 쓴다. */
export const launcherScript = (binary) => `#!/bin/sh
here=$(dirname "$(readlink -f "$0")")
for arg in "$@"; do
  case "$arg" in
    --ozone-platform|--ozone-platform=*) exec "$here/${binary}" "$@" ;;
  esac
done
exec "$here/${binary}" --ozone-platform=x11 "$@"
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
