import type { BrowserWindow, Screen } from 'electron'
import type { Point, WidgetState } from '../shared/types.ts'
import { assertStatePatch, stepWidth } from '../shared/widgetState.ts'
import { clampToWorkArea, dragPosition, treeWindowSize, zoomPosition } from './position.ts'
import type { WidgetStore } from './store.ts'

const CURSOR_POLL_MS = 50

interface Options {
  store: WidgetStore
  screen: Pick<Screen, 'getCursorScreenPoint' | 'getDisplayMatching'>
  createWindow: (state: WidgetState) => BrowserWindow
  platform: string
}

export type TreeController = ReturnType<typeof createTreeController>

/** 위젯 창의 크기·위치·클릭 투과를 상태와 맞춘다. electron은 주입받아 단위 테스트에서 대체한다. */
export function createTreeController({ store, screen, createWindow, platform }: Options) {
  let win: BrowserWindow | null = null
  let drag: { cursor: Point; origin: Point } | null = null
  let poll: ReturnType<typeof setInterval> | undefined

  const windowPosition = (target: BrowserWindow): Point => {
    const { x, y } = target.getBounds()
    return { x, y }
  }

  function cursorInWindow(target: BrowserWindow): Point {
    const cursor = screen.getCursorScreenPoint()
    const { x, y } = target.getBounds()
    return { x: cursor.x - x, y: cursor.y - y }
  }

  function setInteractive(interactive: boolean): void {
    clearInterval(poll)
    if (!win) return
    const target = win
    target.setIgnoreMouseEvents(!interactive, { forward: true })
    // Linux는 forward를 지원하지 않아 투과 중 포인터가 트리로 돌아온 것을 창이 알 수 없다.
    if (interactive || platform !== 'linux') return
    let last: Point | null = null
    poll = setInterval(() => {
      const point = cursorInWindow(target)
      if (last && last.x === point.x && last.y === point.y) return
      last = point
      const { width, height } = target.getBounds()
      if (point.x < 0 || point.y < 0 || point.x >= width || point.y >= height) return
      target.webContents.send('tree:cursor', point)
    }, CURSOR_POLL_MS)
  }

  /**
   * 크기 변경이나 잠금으로 창 위치가 정해지면 같은 변경에 position을 함께 담는다.
   * 저장과 알림이 한 번씩만 일어난다. 크기는 anchor를 주면 그 지점을, 없으면 왼쪽 위를 기준으로 바꾼다.
   */
  function update(patch: unknown, anchor?: Point): WidgetState {
    assertStatePatch(patch)
    const state = store.get()
    const next = { ...patch }
    if (win && patch.width !== undefined && patch.width !== state.width) {
      const before = win.getBounds()
      const { workArea } = screen.getDisplayMatching(before)
      const origin = anchor ? zoomPosition(before, patch.width, anchor) : before
      const target = { x: origin.x, y: origin.y, ...treeWindowSize(patch.width) }
      next.position = clampToWorkArea(target, workArea)
    } else if (win && patch.locked && drag) {
      next.position = windowPosition(win)
    }
    return store.update(next)
  }

  return {
    open(): void {
      if (win) return
      win = createWindow(store.get())
      win.once('closed', () => {
        clearInterval(poll)
        win = null
        drag = null
      })
      setInteractive(false)
    },
    isOpen: () => win !== null,
    isSender: (sender: unknown): boolean => win !== null && sender === win.webContents,
    window: () => win,
    setInteractive,
    getCursor: (): Point => (win ? cursorInWindow(win) : { x: -1, y: -1 }),
    update: (patch: unknown): WidgetState => update(patch),
    /** atCursor면 포인터가 가리키는 지점을 기준으로 바꿔 연속 휠 입력 중 트리가 포인터를 벗어나지 않게 한다. */
    stepWidth(steps: number, atCursor: boolean): void {
      const { width } = store.get()
      const next = stepWidth(width, steps)
      if (next !== width) {
        update({ width: next }, atCursor ? screen.getCursorScreenPoint() : undefined)
      }
    },
    /** 저장된 상태를 창에 반영한다. */
    applyState(state: WidgetState): void {
      if (state.locked) drag = null
      if (!win) return
      const bounds = win.getBounds()
      const size = treeWindowSize(state.width)
      if (bounds.width !== size.width || bounds.height !== size.height) {
        win.setBounds({ ...(state.position ?? windowPosition(win)), ...size })
      }
      if (win.isAlwaysOnTop() !== state.alwaysOnTop) win.setAlwaysOnTop(state.alwaysOnTop)
    },
    dragStart(): void {
      if (!win || store.get().locked) return
      drag = { cursor: screen.getCursorScreenPoint(), origin: windowPosition(win) }
    },
    dragMove(): void {
      if (!win || !drag) return
      const position = dragPosition(drag.origin, drag.cursor, screen.getCursorScreenPoint())
      // setPosition만 쓰면 배율이 다른 모니터를 오갈 때 반올림으로 창 크기가 조금씩 변한다.
      win.setBounds({ ...position, ...treeWindowSize(store.get().width) })
    },
    dragEnd(): void {
      if (!win || !drag) return
      const { origin } = drag
      drag = null
      const position = windowPosition(win)
      if (position.x !== origin.x || position.y !== origin.y) store.update({ position })
    }
  }
}
