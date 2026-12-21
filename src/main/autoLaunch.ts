import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { App } from 'electron'

/** Windows 시작프로그램 레지스트리 값 이름이자 Linux 자동 실행 항목의 표시 이름 */
export const AUTO_LAUNCH_NAME = 'Tree on Desk'
const DESKTOP_FILE = 'tree-on-desk.desktop'

export type LoginItems = Pick<App, 'getLoginItemSettings' | 'setLoginItemSettings'>

interface Options {
  platform: string
  isPackaged: boolean
  env: Record<string, string | undefined>
  homedir: string
  app: LoginItems
}

export interface AutoLaunch {
  /** 지금 실행 형태에서 자동 실행을 켜고 끌 수 있는지. false면 메뉴 항목을 비활성화한다. */
  supported: boolean
  /** OS에 실제로 등록되어 있고 꺼져 있지 않은지. 지원하지 않으면 false다. */
  isEnabled: () => boolean
  /**
   * OS 설정을 바꾸고 바꾼 뒤의 실제 상태를 돌려준다. 지원하지 않으면 거부한다.
   * needsApproval: macOS가 사용자 승인(시스템 설정 → 로그인 항목)을 기다린다.
   */
  setEnabled: (enabled: boolean) => { enabled: boolean; needsApproval: boolean }
}

/**
 * XDG Desktop Entry의 Exec 인자 하나를 큰따옴표로 감싼다.
 * 따옴표 안에서 ", `, $, \는 백슬래시로 escape하고, 문자열 값 규칙이 먼저 적용되므로 그 백슬래시를 다시 두 번 쓴다.
 * %는 필드 코드라 따옴표 안에서도 %%로 쓴다.
 */
export function quoteExecArg(value: string): string {
  let quoted = ''
  for (const char of value) {
    if (char === '%') quoted += '%%'
    else if ('"`$\\'.includes(char)) quoted += `\\\\${char === '\\' ? '\\\\' : char}`
    else quoted += char
  }
  return `"${quoted}"`
}

/**
 * 고정 셸 래퍼로 실행 파일을 인자로 넘긴다. 실행 파일 자리에 경로를 두면 구현마다 다른 escape 해석을 받는다.
 * 래퍼가 받는 인자는 sh, -c, exec "$@", tree-on-desk($0), 경로다.
 */
export function desktopEntry(executable: string): string {
  return [
    '[Desktop Entry]',
    'Type=Application',
    `Name=${AUTO_LAUNCH_NAME}`,
    `Exec=/bin/sh -c ${quoteExecArg('exec "$@"')} tree-on-desk ${quoteExecArg(executable)}`,
    'Terminal=false',
    'X-GNOME-Autostart-enabled=true',
    ''
  ].join('\n')
}

/** 경로 비교는 Windows에서 대소문자와 구분자를 가리지 않는다. */
const sameWindowsPath = (a: string, b: string): boolean =>
  a.replaceAll('/', '\\').toLowerCase() === b.replaceAll('/', '\\').toLowerCase()

const isMissing = (error: unknown): boolean =>
  (error as NodeJS.ErrnoException).code === 'ENOENT'

function unsupported(): AutoLaunch {
  return {
    supported: false,
    isEnabled: () => false,
    setEnabled: () => {
      throw new Error('이 실행 형태에서는 시작 시 자동 실행을 쓸 수 없습니다.')
    }
  }
}

/** Windows 포터블: 압축을 푼 임시 실행 파일이 아니라 사용자가 받은 exe를 등록한다. */
function windows(app: LoginItems, path: string): AutoLaunch {
  const isEnabled = (): boolean =>
    app
      .getLoginItemSettings({ path, args: [] })
      .launchItems.some(
        (item) => item.name === AUTO_LAUNCH_NAME && sameWindowsPath(item.path, path) && item.enabled
      )
  return {
    supported: true,
    isEnabled,
    setEnabled(enabled) {
      app.setLoginItemSettings({ openAtLogin: enabled, path, args: [], name: AUTO_LAUNCH_NAME })
      return { enabled: isEnabled(), needsApproval: false }
    }
  }
}

/** macOS: 앱 자체를 로그인 항목(mainAppService)으로 등록한다. */
function mac(app: LoginItems): AutoLaunch {
  const isEnabled = (): boolean => {
    const { status, openAtLogin } = app.getLoginItemSettings()
    // status가 없는 이전 macOS는 openAtLogin으로 판단한다.
    return status === undefined ? openAtLogin : status === 'enabled'
  }
  return {
    supported: true,
    isEnabled,
    setEnabled(enabled) {
      app.setLoginItemSettings({ openAtLogin: enabled })
      const needsApproval = enabled && app.getLoginItemSettings().status === 'requires-approval'
      return { enabled: isEnabled(), needsApproval }
    }
  }
}

/** Linux AppImage: XDG autostart 폴더에 desktop 파일을 두고 지운다. */
function linux(env: Options['env'], homedir: string, executable: string): AutoLaunch {
  const configHome = env['XDG_CONFIG_HOME'] || join(homedir, '.config')
  const file = join(configHome, 'autostart', DESKTOP_FILE)
  const expected = desktopEntry(executable)
  const isEnabled = (): boolean => {
    let text: string
    try {
      text = readFileSync(file, 'utf8')
    } catch (error) {
      if (isMissing(error)) return false
      throw error
    }
    // 사용자가 세션 설정에서 끈 항목(Hidden=true)이나 다른 위치·버전의 AppImage를 가리키는 항목은 켜진 것으로 보지 않는다.
    if (/^Hidden\s*=\s*true\s*$/m.test(text)) return false
    const exec = expected.split('\n').find((line) => line.startsWith('Exec='))!
    return text.split('\n').some((line) => line.trimEnd() === exec)
  }
  return {
    supported: true,
    isEnabled,
    setEnabled(enabled) {
      if (enabled) {
        mkdirSync(dirname(file), { recursive: true })
        // 쓰다가 실패해도 반쯤 쓴 항목이 남지 않도록 같은 폴더의 임시 파일을 옮겨 바꾼다.
        const temp = `${file}.${process.pid}.tmp`
        try {
          writeFileSync(temp, expected, { mode: 0o644 })
          renameSync(temp, file)
        } catch (error) {
          try {
            unlinkSync(temp)
          } catch (cleanup) {
            if (!isMissing(cleanup)) console.error('임시 파일을 지우지 못했습니다.', cleanup)
          }
          throw error
        }
      } else {
        try {
          unlinkSync(file)
        } catch (error) {
          if (!isMissing(error)) throw error
        }
      }
      return { enabled: isEnabled(), needsApproval: false }
    }
  }
}

/**
 * 시작 시 자동 실행. 상태는 저장 파일에 두지 않고 OS 설정을 그때그때 읽고 바꾼다.
 * 개발 중이거나 OS별 실행 경로를 알 수 없으면(Windows 포터블이 아닌 exe, AppImage가 아닌 Linux 실행) 지원하지 않는다.
 */
export function createAutoLaunch({ platform, isPackaged, env, homedir, app }: Options): AutoLaunch {
  if (!isPackaged) return unsupported()
  if (platform === 'darwin') return mac(app)
  if (platform === 'win32') {
    const path = env['PORTABLE_EXECUTABLE_FILE']
    return path ? windows(app, path) : unsupported()
  }
  if (platform === 'linux') {
    const path = env['APPIMAGE']
    // 줄바꿈은 Exec 한 줄에 담을 수 없다.
    return path && !/[\r\n]/.test(path) ? linux(env, homedir, path) : unsupported()
  }
  return unsupported()
}

export type AutoLaunchNotice = 'failed' | 'needsApproval'

/** 메뉴에 보일 자동 실행 상태. 읽지 못하면 꺼진 것으로 보인다. */
export function readAutoLaunch(autoLaunch: AutoLaunch): { supported: boolean; enabled: boolean } {
  if (!autoLaunch.supported) return { supported: false, enabled: false }
  try {
    return { supported: true, enabled: autoLaunch.isEnabled() }
  } catch (error) {
    console.error('시작 시 자동 실행 상태를 읽지 못했습니다.', error)
    return { supported: true, enabled: false }
  }
}

/**
 * 메뉴에서 자동 실행을 켜고 끈다. 실패해도 예외를 밖으로 내지 않고 로그와 안내로 알린다.
 * 바뀐 뒤 실제 상태가 원하는 값과 다르면(예: Windows 작업 관리자에서 꺼 둠) 실패로 알린다.
 */
export function toggleAutoLaunch(
  autoLaunch: AutoLaunch,
  enabled: boolean,
  notify: (notice: AutoLaunchNotice) => void
): void {
  if (!autoLaunch.supported) return
  try {
    const result = autoLaunch.setEnabled(enabled)
    if (result.needsApproval) notify('needsApproval')
    else if (result.enabled !== enabled) notify('failed')
  } catch (error) {
    console.error('시작 시 자동 실행을 바꾸지 못했습니다.', error)
    notify('failed')
  }
}
