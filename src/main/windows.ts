import { join } from 'node:path'
import { app, BrowserWindow, dialog, type NativeImage, nativeImage, screen } from 'electron'
import type { BrowserWindowConstructorOptions, WebFrameMain } from 'electron'
import type { WidgetState } from '../shared/types.ts'
import { clampToWorkArea, fitSize, positionBeside, type Rect, treeWindowSize } from './position.ts'

type Route = '/' | '/editor' | '/onboarding' | '/snowfall'

let linuxIcon: NativeImage | undefined | null = null

/**
 * Linux는 창 아이콘(_NET_WM_ICON)을 실행 파일에서 가져오지 않아, 지정하지 않으면 작업 표시줄·창 전환기에 기본 아이콘이 보인다.
 * 배포본은 extraResources로 넣은 icon.png, 개발 중에는 저장소의 build/icon.png를 한 번만 읽는다. 읽지 못하면 아이콘 없이 연다.
 */
function windowIcon(): NativeImage | undefined {
  if (process.platform !== 'linux') return undefined
  if (linuxIcon !== null) return linuxIcon
  const file = app.isPackaged ? join(process.resourcesPath, 'icon.png') : join(app.getAppPath(), 'build', 'icon.png')
  const image = nativeImage.createFromPath(file)
  if (image.isEmpty()) console.error('창 아이콘을 읽지 못했습니다.', file)
  // 원본 1024px를 그대로 넘기면 창마다 4MB짜리 X11 속성이 된다. 정수배로 줄여 도트를 유지한다.
  linuxIcon = image.isEmpty() ? undefined : image.resize({ width: 256, height: 256, quality: 'good' })
  return linuxIcon
}

/** 같은 renderer 번들을 해시 라우트로 나눠 쓰는 창을 만든다. inactive면 포커스를 가져가지 않고 표시한다. */
function createWindow(
  route: Route,
  options: BrowserWindowConstructorOptions,
  inactive = false
): BrowserWindow {
  const icon = windowIcon()
  const win = new BrowserWindow({
    show: false,
    ...(icon ? { icon } : {}),
    ...options,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      // 배포본에서는 개발자 도구를 열 수 없게 한다. 개발 중(npm run dev·preview)에는 그대로 쓴다.
      devTools: !app.isPackaged,
      nodeIntegration: false,
      sandbox: true
    }
  })
  win.once('ready-to-show', () => (inactive ? win.showInactive() : win.show()))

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

/**
 * Linux 위젯 창 위에 겹쳐 트리 주변 여백까지 눈을 그리는 창. 입력은 모두 아래로 통과한다.
 * 자리·크기·항상 위는 treeController가 위젯 창에 맞춘다.
 * X11에서 focusable: false는 창 관리자가 창을 다루지 않게 해 항상 위 전환이 듣지 않으므로 포커스 없이 표시만 한다.
 */
export function createSnowfallWindow(parent: BrowserWindow): BrowserWindow {
  const win = createWindow(
    '/snowfall',
    { ...OVERLAY, ...parent.getBounds(), parent },
    true
  )
  win.setIgnoreMouseEvents(true)
  return win
}

/** 이미 열려 있으면 새로 만들지 않고 앞으로 가져온다. */
function singleton<Args extends unknown[]>(
  create: (...args: Args) => BrowserWindow
): (...args: Args) => void {
  let win: BrowserWindow | null = null
  return (...args) => {
    if (win) {
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
      return
    }
    win = create(...args)
    win.once('closed', () => (win = null))
  }
}

let quitting = false
app.once('before-quit', () => (quitting = true))
export const isQuitting = (): boolean => quitting

/**
 * 편집 창은 적용하지 않은 변경이 있으면 beforeunload로 닫기를 막는다. 이때 확인을 받고 닫는다.
 * 확인창을 기다리는 동안에도 위젯과 트레이가 동작하도록 동기 대화 상자를 쓰지 않는다. 앱을 끝낼 때는 묻지 않는다.
 */
function confirmUnappliedClose(win: BrowserWindow): void {
  let asking = false
  win.webContents.on('will-prevent-unload', (event) => {
    if (quitting) {
      event.preventDefault()
      return
    }
    if (asking) return
    asking = true
    void dialog
      .showMessageBox(win, {
        type: 'question',
        title: '트리 꾸미기',
        message: '적용하지 않은 변경이 있습니다.',
        detail: '지금 닫으면 바꾼 배치가 사라집니다.',
        buttons: ['계속 꾸미기', '적용하지 않고 닫기'],
        defaultId: 0,
        cancelId: 0,
        noLink: true
      })
      .then(({ response }) => {
        asking = false
        if (response === 1 && !win.isDestroyed()) win.destroy()
      })
  })
}

const EDITOR_SIZE = { width: 960, height: 720 }
const EDITOR_MIN_SIZE = { width: 720, height: 560 }
/** Linux는 창 크기에 제목 표시줄이 들어가지 않고 열기 전에는 높이를 알 수 없어 넉넉히 비워 둔다. */
const TITLE_BAR = process.platform === 'linux' ? 48 : 0

let editorWindow: BrowserWindow | null = null

/** 편집 창의 최상위 화면인지 확인한다. 안에 들어간 다른 프레임은 아니다. */
export const isEditorFrame = (frame: WebFrameMain | null): boolean =>
  frame !== null && frame === editorWindow?.webContents.mainFrame

/** 편집 창을 놓을 수 있는 영역. 위젯이 없으면 주 모니터를 쓴다. */
function editorArea(widget: Rect | undefined): Rect {
  const display = widget ? screen.getDisplayMatching(widget) : screen.getPrimaryDisplay()
  const { x, y, width, height } = display.workArea
  return { x, y: y + TITLE_BAR, width, height: height - TITLE_BAR }
}

/**
 * 처음 열 때만 위젯 옆에 놓는다. 위젯이 없으면 OS 기본 위치로 연다.
 * 작업 영역이 최소 크기보다도 작으면 최소 크기를 함께 낮춰 창 전체가 보이게 한다.
 * 닫기는 확인창에서 취소할 수 있으므로 창이 실제로 닫힌 뒤(closed)에 닫혔다고 알린다.
 */
export const openEditorWindow = singleton(
  (widget: Rect | undefined, onOpenChange: (open: boolean) => void) => {
    const area = editorArea(widget)
    const size = fitSize(EDITOR_SIZE, area)
    const minSize = fitSize(EDITOR_MIN_SIZE, area)
    const win = createWindow('/editor', {
      ...size,
      ...(widget && positionBeside(widget, size, area)),
      minWidth: minSize.width,
      minHeight: minSize.height,
      title: '트리 꾸미기',
      backgroundColor: '#1c2a2b'
    })
    confirmUnappliedClose(win)
    editorWindow = win
    onOpenChange(true)
    win.once('closed', () => {
      editorWindow = null
      onOpenChange(false)
    })
    return win
  }
)

export function createOnboardingWindow(): BrowserWindow {
  return createWindow('/onboarding', {
    ...OVERLAY,
    ...screen.getPrimaryDisplay().workArea,
    title: '사용법',
    alwaysOnTop: true
  })
}
