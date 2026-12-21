import type { App } from 'electron'
import { linuxAutoLaunch } from './autoLaunchLinux.ts'

/** Windows 시작프로그램 레지스트리 값 이름 */
export const AUTO_LAUNCH_NAME = 'Tree on Desk'
/** 트레이 메뉴 체크를 OS 상태에 맞추려고 다시 읽는 간격. Linux 트레이는 메뉴를 열기 전 이벤트가 없다. */
export const AUTO_LAUNCH_POLL_MS = 5000

export type LoginItems = Pick<App, 'getLoginItemSettings' | 'setLoginItemSettings'>

interface Options {
  platform: string
  isPackaged: boolean
  env: Record<string, string | undefined>
  homedir: string
  /** Linux 런처를 둘 앱 데이터 폴더 */
  userData: string
  app: LoginItems
}

export interface AutoLaunch {
  /** 지금 실행 형태에서 자동 실행을 켜고 끌 수 있는지. false면 메뉴 항목을 비활성화한다. */
  supported: boolean
  /** OS에 실제로 등록되어 있고 꺼져 있지 않은지. 읽지 못하면 예외를 던진다. */
  isEnabled: () => boolean
  /**
   * OS 설정을 바꾸고 바꾼 뒤의 실제 상태를 돌려준다. 지원하지 않으면 거부한다.
   * needsApproval: macOS가 사용자 승인(시스템 설정 → 로그인 항목)을 기다린다.
   */
  setEnabled: (enabled: boolean) => { enabled: boolean; needsApproval: boolean }
}

/** 메뉴에 보일 상태. enabled가 null이면 OS 상태를 읽지 못했다. */
export interface AutoLaunchState {
  supported: boolean
  enabled: boolean | null
}

export type AutoLaunchNotice = 'failed' | 'unreadable' | 'needsApproval'

/** 경로 비교는 Windows에서 대소문자와 구분자를 가리지 않는다. */
const sameWindowsPath = (a: string, b: string): boolean =>
  a.replaceAll('/', '\\').toLowerCase() === b.replaceAll('/', '\\').toLowerCase()

function unsupported(): AutoLaunch {
  return {
    supported: false,
    isEnabled: () => false,
    setEnabled: () => {
      throw new Error('이 실행 형태에서는 시작 시 자동 실행을 쓸 수 없습니다.')
    }
  }
}

/**
 * Windows 포터블: 압축을 푼 임시 실행 파일이 아니라 사용자가 받은 exe를 현재 사용자(HKCU) Run에 등록한다.
 * 같은 이름·경로·인자 없음·사용자 범위인 항목만 이 앱의 등록으로 본다. 작업 관리자에서 끄면 enabled가 false가 되고,
 * Electron은 켜기 요청 때 그 표시(StartupApproved)를 지워 다시 켠다.
 */
function windows(app: LoginItems, path: string): AutoLaunch {
  const isEnabled = (): boolean =>
    app
      .getLoginItemSettings({ path, args: [] })
      .launchItems.some(
        (item) =>
          item.name === AUTO_LAUNCH_NAME &&
          item.scope === 'user' &&
          item.args.length === 0 &&
          sameWindowsPath(item.path, path) &&
          item.enabled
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

/**
 * 시작 시 자동 실행. 상태는 저장 파일에 두지 않고 OS 설정을 그때그때 읽고 바꾼다.
 * 개발 중이거나 OS별 실행 경로를 알 수 없으면(Windows 포터블이 아닌 exe, AppImage가 아닌 Linux 실행) 지원하지 않는다.
 */
export function createAutoLaunch({ platform, isPackaged, env, homedir, userData, app }: Options): AutoLaunch {
  if (!isPackaged) return unsupported()
  if (platform === 'darwin') return mac(app)
  if (platform === 'win32') {
    const path = env['PORTABLE_EXECUTABLE_FILE']
    return path ? windows(app, path) : unsupported()
  }
  if (platform === 'linux') return linuxAutoLaunch({ env, homedir, userData }) ?? unsupported()
  return unsupported()
}

/** 메뉴에 보일 자동 실행 상태. 읽지 못하면 꺼짐으로 단정하지 않고 null로 둔다. */
export function readAutoLaunch(autoLaunch: AutoLaunch): AutoLaunchState {
  if (!autoLaunch.supported) return { supported: false, enabled: false }
  try {
    return { supported: true, enabled: autoLaunch.isEnabled() }
  } catch (error) {
    console.error('시작 시 자동 실행 상태를 읽지 못했습니다.', error)
    return { supported: true, enabled: null }
  }
}

/**
 * 메뉴에서 자동 실행을 켜고 끈다. 바꾸기 전에 OS 상태를 다시 읽어, 읽지 못하면 바꾸지 않고
 * 이미 원하는 상태면(다른 곳에서 바뀐 뒤 남은 메뉴) 그대로 둔다. 실패해도 예외를 밖으로 내지 않고 로그와 안내로 알린다.
 * 바꾼 뒤 실제 상태가 원하는 값과 다르면(예: 그룹 정책이 막음) 실패로 알린다.
 */
export function toggleAutoLaunch(
  autoLaunch: AutoLaunch,
  enabled: boolean,
  notify: (notice: AutoLaunchNotice) => void
): void {
  if (!autoLaunch.supported) return
  const current = readAutoLaunch(autoLaunch).enabled
  if (current === null) {
    notify('unreadable')
    return
  }
  if (current === enabled) return
  try {
    const result = autoLaunch.setEnabled(enabled)
    if (result.needsApproval) notify('needsApproval')
    else if (result.enabled !== enabled) notify('failed')
  } catch (error) {
    console.error('시작 시 자동 실행을 바꾸지 못했습니다.', error)
    notify('failed')
  }
}

const CHECK_HINTS: Record<string, string> = {
  win32: '작업 관리자의 시작 앱이나 그룹 정책이 Tree on Desk를 막고 있지 않은지 확인해 주세요.',
  darwin: '시스템 설정 → 일반 → 로그인 항목에서 Tree on Desk를 확인해 주세요.',
  linux:
    '~/.config/autostart 폴더 권한과 AppImage 위치를 확인해 주세요. AppImage를 옮겼다면 새 위치에서 실행한 뒤 다시 켜 주세요.'
}

/** 안내 대화 상자 문구. 확인할 곳은 OS마다 다르다. */
export function autoLaunchNotice(notice: AutoLaunchNotice, platform: string): { message: string; detail: string } {
  if (notice === 'needsApproval') {
    return {
      message: '로그인 항목 허용이 필요합니다.',
      detail: '시스템 설정 → 일반 → 로그인 항목에서 Tree on Desk를 허용해 주세요.'
    }
  }
  const hint = CHECK_HINTS[platform] ?? ''
  return notice === 'unreadable'
    ? { message: '시작 시 자동 실행 상태를 확인할 수 없어 바꾸지 않았습니다.', detail: hint }
    : { message: '시작 시 자동 실행을 바꾸지 못했습니다.', detail: `메뉴의 체크 표시는 지금 OS 설정을 따릅니다. ${hint}` }
}

/**
 * OS 상태를 주기적으로 다시 읽어, 트레이에 지금 표시된 값(shown)과 다르면 onChange를 부른다(트레이 메뉴 다시 만들기).
 * 비교 기준을 마지막 조회값이 아니라 표시된 값으로 두어, 조회 사이에 앱과 OS에서 번갈아 바뀌어도 어긋난 채 남지 않는다.
 * 시스템 설정·작업 관리자·세션 설정에서 바꾸거나 macOS 승인이 끝난 경우를 반영한다. 멈추는 함수를 돌려준다.
 */
export function watchAutoLaunch(
  autoLaunch: AutoLaunch,
  shown: () => boolean | null,
  onChange: () => void,
  intervalMs = AUTO_LAUNCH_POLL_MS
): () => void {
  if (!autoLaunch.supported) return () => {}
  const timer = setInterval(() => {
    if (readAutoLaunch(autoLaunch).enabled !== shown()) onChange()
  }, intervalMs)
  timer.unref?.()
  return () => clearInterval(timer)
}
