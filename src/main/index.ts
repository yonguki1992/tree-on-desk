import { join } from 'node:path'
import { app, screen } from 'electron'
import ElectronStore from 'electron-store'
import { broadcastState, registerIpc } from './ipc.ts'
import { createWidgetStore, preserveSavedFile } from './store.ts'
import { type CommonMenu, createCommonMenu, setApplicationMenu } from './trayAndMenu.ts'
import { createTreeController } from './treeController.ts'
import { createTreeWindow, isEditorFrame, openEditorWindow, openOnboardingWindow } from './windows.ts'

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
    platform: process.platform
  })

  void app.whenReady().then(() => {
    // macOS는 skipTaskbar만으로 Dock 아이콘이 숨겨지지 않는다.
    if (process.platform === 'darwin') app.dock?.hide()
    setApplicationMenu()
    const commonMenu = createCommonMenu(store.get, {
      update: tree.update,
      openEditor: () => openEditorWindow(tree.window()?.getBounds(), tree.setEditorOpen),
      openOnboarding: openOnboardingWindow,
      quit: () => app.quit()
    })
    menu = commonMenu
    registerIpc(store, tree, commonMenu.popup, isEditorFrame)
    openTree()
    app.on('activate', openTree)
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}

// 두 프로세스가 같은 저장 파일을 덮어쓰지 않도록 하나만 실행한다.
if (app.requestSingleInstanceLock()) start()
else app.quit()
