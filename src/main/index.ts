import { join } from 'node:path'
import { app, BrowserWindow, screen } from 'electron'
import ElectronStore from 'electron-store'
import type { WidgetState } from '../shared/types.ts'
import { widgetHeight } from '../shared/widgetState.ts'
import { broadcastState, registerIpc } from './ipc.ts'
import { clampToWorkArea } from './position.ts'
import { createWidgetStore, setAsideBrokenFile } from './store.ts'

const windowSize = (width: number): { width: number; height: number } => ({
  width,
  height: widgetHeight(width)
})

/** 저장된 위치와 가장 가까운 모니터의 작업 영역 안으로 맞춘다. 저장한 적이 없으면 OS 기본 위치로 연다. */
function restorePosition({
  position,
  width
}: WidgetState): { x: number; y: number } | undefined {
  if (!position) return undefined
  const bounds = { x: Math.round(position.x), y: Math.round(position.y), ...windowSize(width) }
  return clampToWorkArea(bounds, screen.getDisplayMatching(bounds).workArea)
}

/** 창 크기를 상태에 맞춘다. 커진 창이 화면 밖으로 나가면 바꾸기 전에 있던 모니터 안으로 옮긴다. */
function resizeTreeWindow(win: BrowserWindow, width: number): void {
  const before = win.getBounds()
  const size = windowSize(width)
  if (before.width === size.width && before.height === size.height) return
  const { workArea } = screen.getDisplayMatching(before)
  win.setBounds({ ...clampToWorkArea({ ...before, ...size }, workArea), ...size })
}

function createTreeWindow(state: WidgetState): BrowserWindow {
  const win = new BrowserWindow({
    ...windowSize(state.width),
    ...restorePosition(state),
    transparent: true,
    frame: false,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    backgroundColor: '#00000000',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  win.once('ready-to-show', () => win.show())

  // 동일 renderer 번들을 해시 라우팅으로 재사용한다(#/ = 위젯, 이후 #/editor 등).
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void win.loadURL(`${devUrl}#/`)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'), { hash: '/' })
  }
  return win
}

function start(): void {
  setAsideBrokenFile(join(app.getPath('userData'), 'config.json'))
  const storage = new ElectronStore<Record<string, unknown>>({ name: 'config' })
  let treeWindow: BrowserWindow | null = null
  const store = createWidgetStore(storage, (state) => {
    if (treeWindow) resizeTreeWindow(treeWindow, state.width)
    broadcastState(state)
  })
  const openTreeWindow = (): void => {
    treeWindow = createTreeWindow(store.get())
    treeWindow.once('closed', () => (treeWindow = null))
  }
  registerIpc(store)

  void app.whenReady().then(() => {
    // macOS는 skipTaskbar만으로 Dock 아이콘이 숨겨지지 않는다.
    if (process.platform === 'darwin') app.dock?.hide()
    openTreeWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) openTreeWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}

// 두 프로세스가 같은 저장 파일을 덮어쓰지 않도록 하나만 실행한다.
if (app.requestSingleInstanceLock()) start()
else app.quit()
