import { join } from 'node:path'
import { app, BrowserWindow, screen } from 'electron'
import type { BrowserWindowConstructorOptions } from 'electron'
import type { WidgetState } from '../shared/types.ts'
import { clampToWorkArea, treeWindowSize } from './position.ts'

type Route = '/' | '/editor' | '/onboarding'

/** 같은 renderer 번들을 해시 라우트로 나눠 쓰는 창을 만든다. */
function createWindow(route: Route, options: BrowserWindowConstructorOptions): BrowserWindow {
  const win = new BrowserWindow({
    show: false,
    ...options,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  win.once('ready-to-show', () => win.show())

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) void win.loadURL(`${devUrl}#${route}`)
  else void win.loadFile(join(__dirname, '../renderer/index.html'), { hash: route })
  return win
}

const OVERLAY: BrowserWindowConstructorOptions = {
  transparent: true,
  frame: false,
  skipTaskbar: true,
  resizable: false,
  hasShadow: false,
  backgroundColor: '#00000000'
}

/** 저장된 위치와 가장 가까운 모니터의 작업 영역 안으로 맞춘다. 저장한 적이 없으면 OS 기본 위치로 연다. */
function restorePosition({ position, width }: WidgetState): { x: number; y: number } | undefined {
  if (!position) return undefined
  const bounds = {
    x: Math.round(position.x),
    y: Math.round(position.y),
    ...treeWindowSize(width)
  }
  return clampToWorkArea(bounds, screen.getDisplayMatching(bounds).workArea)
}

export function createTreeWindow(state: WidgetState): BrowserWindow {
  return createWindow('/', {
    ...OVERLAY,
    ...treeWindowSize(state.width),
    ...restorePosition(state),
    alwaysOnTop: state.alwaysOnTop
  })
}

/** 이미 열려 있으면 새로 만들지 않고 앞으로 가져온다. */
function singleton(create: () => BrowserWindow): () => void {
  let win: BrowserWindow | null = null
  return () => {
    if (win) {
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
      return
    }
    win = create()
    win.once('closed', () => (win = null))
  }
}

export const openEditorWindow = singleton(() =>
  createWindow('/editor', { width: 960, height: 720, title: '오꾸' })
)

export const openOnboardingWindow = singleton(() =>
  createWindow('/onboarding', {
    ...OVERLAY,
    ...screen.getPrimaryDisplay().workArea,
    alwaysOnTop: true
  })
)
