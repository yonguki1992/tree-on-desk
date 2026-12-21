import { homedir } from 'node:os'
import { join } from 'node:path'
import { app, screen } from 'electron'
import ElectronStore from 'electron-store'
import { createAutoLaunch } from './autoLaunch.ts'
import { broadcastState, registerIpc } from './ipc.ts'
import { createOnboardingController } from './onboardingController.ts'
import { createWidgetStore, logFailure, preserveSavedFile } from './store.ts'
import { type CommonMenu, createCommonMenu, setApplicationMenu } from './trayAndMenu.ts'
import { createTreeController } from './treeController.ts'
import {
  createOnboardingWindow,
  createSnowfallWindow,
  createTreeWindow,
  isEditorFrame,
  isQuitting,
  openEditorWindow
} from './windows.ts'

function start(): void {
  preserveSavedFile(join(app.getPath('userData'), 'config.json'))
  const storage = new ElectronStore<Record<string, unknown>>({ name: 'config' })
  let menu: CommonMenu | null = null
  const store = createWidgetStore(storage, (state) => {
    tree.applyState(state)
    broadcastState(state)
    menu?.refreshTray()
  })

  const openTree = (): void => {
    if (tree.isOpen()) return
    tree.open()
    // 위젯을 닫으면 앱을 끝낸다. macOS는 앱을 다시 활성화하면 위젯을 새로 연다.
    if (process.platform !== 'darwin') tree.window()?.once('closed', () => app.quit())
  }
  const tree = createTreeController({
    store,
    screen: {
      getCursorScreenPoint: () => screen.getCursorScreenPoint(),
      getDisplayMatching: (rect) => screen.getDisplayMatching(rect)
    },
    createWindow: createTreeWindow,
    createSnowWindow: createSnowfallWindow,
    platform: process.platform
  })

  void app.whenReady().then(() => {
    // macOS는 skipTaskbar만으로 Dock 아이콘이 숨겨지지 않는다.
    if (process.platform === 'darwin') app.dock?.hide()
    setApplicationMenu()
    const onboarding = createOnboardingController({
      screen,
      createWindow: createOnboardingWindow,
      hasSeen: () => store.get().hasSeenOnboarding,
      markSeen: () => logFailure(() => tree.update({ hasSeenOnboarding: true })),
      isQuitting
    })
    const commonMenu = createCommonMenu(
      store.get,
      {
        update: tree.update,
        openEditor: () => openEditorWindow(tree.window()?.getBounds(), tree.setEditorOpen),
        openOnboarding: onboarding.open,
        quit: () => app.quit()
      },
      createAutoLaunch({
        platform: process.platform,
        isPackaged: app.isPackaged,
        env: process.env,
        homedir: homedir(),
        userData: app.getPath('userData'),
        app
      })
    )
    menu = commonMenu
    registerIpc(store, tree, commonMenu.popup, isEditorFrame)
    openTree()
    // 위젯이 나중에 표시되면 사용법 창의 포커스와 맨 앞 자리를 빼앗으므로 위젯이 보인 뒤에 연다.
    tree.window()?.once('show', onboarding.openIfUnseen)
    app.on('activate', openTree)
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}

// 개발 중에도 메뉴·알림 등에 보이는 앱 이름을 배포본과 같게 맞춘다.
app.setName('Tree on Desk')

// 앱 이름(productName 'Tree on Desk')을 따르면 저장 위치가 달라진다.
// 이전 버전·개발 중과 같은 tree-on-desk 폴더를 쓰도록 단일 실행 잠금보다 먼저 정한다. --user-data-dir을 넘기면 그 값을 쓴다.
if (!app.commandLine.hasSwitch('user-data-dir')) {
  app.setPath('userData', join(app.getPath('appData'), 'tree-on-desk'))
}

// 두 프로세스가 같은 저장 파일을 덮어쓰지 않도록 하나만 실행한다.
if (app.requestSingleInstanceLock()) start()
else app.quit()
