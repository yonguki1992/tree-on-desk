import { join } from 'node:path'
import { app, BrowserWindow, screen } from 'electron'
import ElectronStore from 'electron-store'
import type { WidgetState } from '../shared/types.ts'
import { broadcastState, registerIpc } from './ipc.ts'
import { createWidgetStore } from './store.ts'

// 위젯 본체 기본 크기. 저장된 크기 프리셋(sm/md/lg)은 T003에서 트리 렌더링과 함께 연결한다.
const TREE_WINDOW_SIZE = { width: 280, height: 360 }

/** 저장된 위치가 지금 연결된 모니터에 보일 때만 쓴다. 아니면 OS 기본 위치로 연다. */
function restorePosition(saved: WidgetState['position']): { x: number; y: number } | undefined {
  if (!saved) return undefined
  const position = { x: Math.round(saved.x), y: Math.round(saved.y) }
  const { workArea } = screen.getDisplayMatching({ ...position, ...TREE_WINDOW_SIZE })
  const visible =
    position.x < workArea.x + workArea.width &&
    position.x + TREE_WINDOW_SIZE.width > workArea.x &&
    position.y < workArea.y + workArea.height &&
    position.y + TREE_WINDOW_SIZE.height > workArea.y
  return visible ? position : undefined
}

function createTreeWindow(position: WidgetState['position']): BrowserWindow {
  const win = new BrowserWindow({
    ...TREE_WINDOW_SIZE,
    ...restorePosition(position),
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
  // 파일이 JSON으로 읽히지 않으면 비우고 기본값으로 시작한다.
  const storage = new ElectronStore<Record<string, unknown>>({ clearInvalidConfig: true })
  const store = createWidgetStore(storage, broadcastState)
  registerIpc(store)

  void app.whenReady().then(() => {
    // macOS는 skipTaskbar만으로 Dock 아이콘이 숨겨지지 않는다.
    if (process.platform === 'darwin') app.dock?.hide()
    createTreeWindow(store.get().position)
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createTreeWindow(store.get().position)
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}

// 두 프로세스가 같은 저장 파일을 덮어쓰지 않도록 하나만 실행한다.
if (app.requestSingleInstanceLock()) start()
else app.quit()
