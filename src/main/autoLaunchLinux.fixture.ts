import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type AutoLaunchNotice, createAutoLaunch, type LoginItems } from './autoLaunch.ts'
import { parseDesktopEntry } from './autoLaunchLinux.ts'

/** Linux 자동 실행 테스트가 함께 쓰는 준비 코드 */
export const noLoginItems = {} as LoginItems
/**
 * Windows에서는 쓰지 않는 Linux 경로다. Windows 경로의 \\는 Exec에 담을 수 없어 지원하지 않음이 되고,
 * 실행 권한(chmod)과 /bin/sh도 없어 Linux 동작을 확인할 수 없다.
 */
export const onPosix = { skip: process.platform === 'win32' ? 'POSIX 경로·실행 권한과 /bin/sh가 필요하다' : false }

/** 임시 홈 아래에 $0과 인자를 기록하는 가짜 AppImage를 두고 자동 실행을 만든다. */
export function setup(
  t: { after: (fn: () => void) => void },
  appName = 'Tree on Desk.AppImage',
  env: Record<string, string | undefined> = {}
) {
  const root = mkdtempSync(join(tmpdir(), 'tod-autostart-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const record = join(root, 'ran.txt')
  const appImage = join(root, 'apps', appName)
  mkdirSync(join(appImage, '..'), { recursive: true })
  writeFileSync(appImage, `#!/bin/sh\nprintf '%s\\n' "$0" "$@" > '${record}'\n`)
  chmodSync(appImage, 0o755)
  const userData = join(root, 'config', 'tree-on-desk')
  const fullEnv = { APPIMAGE: appImage, XDG_CONFIG_HOME: join(root, 'config'), XDG_CURRENT_DESKTOP: 'X-Cinnamon', ...env }
  const make = (extra: Record<string, string | undefined> = {}) =>
    createAutoLaunch({
      platform: 'linux',
      isPackaged: true,
      env: { ...fullEnv, ...extra },
      homedir: root,
      userData,
      app: noLoginItems
    })
  const dir = join(root, 'config', 'autostart')
  const desktop = join(dir, 'tree-on-desk.desktop')
  const launcher = join(userData, 'autostart-launcher.sh')
  /** 세션처럼 desktop 파일의 Exec를 실행해 기록된 $0과 인자를 돌려준다. */
  const launch = (): string[] => {
    const exec = parseDesktopEntry(readFileSync(desktop, 'utf8')).get('Exec')!
    const match = /^\/bin\/sh "([^"]+)" ([0-7]+)( .+)?$/.exec(exec)
    assert.ok(match, exec)
    execFileSync('/bin/sh', [match[1]!, match[2]!, ...(match[3] ? match[3].trim().split(' ') : [])])
    return readFileSync(record, 'utf8').trimEnd().split('\n')
  }
  return { root, appImage, userData, dir, desktop, launcher, autoLaunch: make(), make, launch }
}

export function notices() {
  const seen: AutoLaunchNotice[] = []
  return { seen, notify: (notice: AutoLaunchNotice) => seen.push(notice) }
}

