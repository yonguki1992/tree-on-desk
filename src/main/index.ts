import { join } from 'node:path'
import { app, BrowserWindow, ipcMain } from 'electron'

// 위젯 본체 기본 크기. 크기 프리셋(sm/md/lg)은 T002 이후 저장 상태와 함께 연결한다.
const TREE_WINDOW_SIZE = { width: 280, height: 360 }

function createTreeWindow(): BrowserWindow {
  const win = new BrowserWindow({
    ...TREE_WINDOW_SIZE,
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

ipcMain.handle('app:get-version', () => app.getVersion())

app.whenReady().then(() => {
  // macOS는 skipTaskbar만으로 Dock 아이콘이 숨겨지지 않는다.
  if (process.platform === 'darwin') app.dock?.hide()
  createTreeWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createTreeWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
