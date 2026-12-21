import { join } from 'node:path'
import { app, dialog, Menu, nativeImage, Tray } from 'electron'
import type { BrowserWindow } from 'electron'
import type { WidgetState } from '../shared/types.ts'
import { logFailure } from './store.ts'
import { type AutoLaunch, type AutoLaunchNotice, readAutoLaunch, toggleAutoLaunch } from './autoLaunch.ts'
import { menuTemplate, type MenuActions } from './menuTemplate.ts'

const TRAY_ICONS: Partial<Record<NodeJS.Platform, string>> = {
  win32: 'tray.ico',
  darwin: 'trayTemplate.png'
}

/** 배포본은 extraResources로 app.asar 밖(resources/tray)에 두고, 개발 중에는 저장소의 resources/tray를 쓴다. */
function trayIcon(): Electron.NativeImage {
  const file = TRAY_ICONS[process.platform] ?? 'tray.png'
  const base = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources')
  const icon = nativeImage.createFromPath(join(base, 'tray', file))
  if (icon.isEmpty()) console.error('트레이 아이콘을 읽지 못했습니다.', join(base, 'tray', file))
  if (process.platform === 'darwin') icon.setTemplateImage(true)
  return icon
}

export interface CommonMenu {
  popup: (window: BrowserWindow) => void
  /** 트레이 메뉴의 선택 표시를 현재 상태로 다시 만든다. */
  refreshTray: () => void
}

const AUTO_LAUNCH_NOTICES: Record<AutoLaunchNotice, { message: string; detail: string }> = {
  failed: {
    message: '시작 시 자동 실행을 바꾸지 못했습니다.',
    detail: '메뉴의 체크 표시는 지금 OS 설정을 따릅니다. Windows는 작업 관리자의 시작 앱에서 꺼 두었는지 확인해 주세요.'
  },
  needsApproval: {
    message: '로그인 항목 허용이 필요합니다.',
    detail: '시스템 설정 → 일반 → 로그인 항목에서 Tree on Desk를 허용해 주세요.'
  }
}

/** 확인을 기다리는 동안에도 위젯과 메뉴가 동작하도록 비동기 대화 상자로 알린다. */
function showAutoLaunchNotice(notice: AutoLaunchNotice): void {
  void dialog.showMessageBox({
    type: notice === 'failed' ? 'warning' : 'info',
    title: '시작 시 자동 실행',
    ...AUTO_LAUNCH_NOTICES[notice],
    buttons: ['확인'],
    noLink: true
  })
}

/** 트레이 아이콘을 만들고 트리와 같은 메뉴를 연결한다. 시작 시 자동 실행은 메뉴를 만들 때마다 OS에서 다시 읽는다. */
export function createCommonMenu(
  getState: () => WidgetState,
  actions: Omit<MenuActions, 'setAutoLaunch'>,
  autoLaunch: AutoLaunch
): CommonMenu {
  const tray = new Tray(trayIcon())
  const build = (): Menu =>
    Menu.buildFromTemplate(
      menuTemplate(
        getState(),
        {
          ...actions,
          update: (patch) => {
            logFailure(() => actions.update(patch))
            // 같은 크기를 다시 누르거나 저장에 실패하면 상태는 그대로인데 OS가 체크만 바꾸므로 항상 다시 만든다.
            refreshTray()
          },
          setAutoLaunch: (enabled) => {
            toggleAutoLaunch(autoLaunch, enabled, showAutoLaunchNotice)
            // 성공·실패 모두 OS의 실제 상태로 체크를 다시 맞춘다.
            refreshTray()
          }
        },
        readAutoLaunch(autoLaunch)
      )
    )
  const refreshTray = (): void => tray.setContextMenu(build())

  tray.setToolTip('Tree on Desk')
  refreshTray()
  return { popup: (window) => build().popup({ window }), refreshTray }
}

/**
 * Electron 기본 메뉴는 Ctrl+±를 화면 확대에 써서 크기 단축키와 겹친다.
 * macOS는 복사·붙여넣기 단축키가 메뉴에 달려 있어 필요한 항목만 남긴다.
 */
export function setApplicationMenu(): void {
  Menu.setApplicationMenu(
    process.platform === 'darwin'
      ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }])
      : null
  )
}
