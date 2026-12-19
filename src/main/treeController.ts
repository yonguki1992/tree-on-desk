import type { BrowserWindow, Screen } from 'electron'
import type { Box } from '../shared/ornaments.ts'
import type { Point, WidgetState } from '../shared/types.ts'
import { assertStatePatch, isRecord, stepWidth } from '../shared/widgetState.ts'
import { clampToWorkArea, dragPosition, treeWindowSize, zoomPosition } from './position.ts'
import type { WidgetStore } from './store.ts'

interface Options {
  store: WidgetStore
  screen: Pick<Screen, 'getCursorScreenPoint' | 'getDisplayMatching'>
  createWindow: (state: WidgetState) => BrowserWindow
  platform: string
}

/** 창 안에 있는 정수 사각형인지 확인한다. */
function isRectWithin(value: unknown, size: { width: number; height: number }): value is Box {
  if (!isRecord(value)) return false
  const { x, y, width, height } = value as Record<keyof Box, number>
  return (
    [x, y, width, height].every(Number.isInteger) &&
    x >= 0 &&
    y >= 0 &&
    width > 0 &&
    height > 0 &&
    x + width <= size.width &&
    y + height <= size.height
  )
}

export type TreeController = ReturnType<typeof createTreeController>

/** 위젯 창의 크기·위치·클릭 투과를 상태와 맞춘다. electron은 주입받아 단위 테스트에서 대체한다. */
export function createTreeController({ store, screen, createWindow, platform }: Options) {
  let win: BrowserWindow | null = null
  let drag: { cursor: Point; origin: Point } | null = null
  let shapeSource = ''

  const windowPosition = (target: BrowserWindow): Point => {
    const { x, y } = target.getBounds()
    return { x, y }
  }

  const isSender = (sender: unknown): boolean => win !== null && sender === win.webContents

  function cursorInWindow(target: BrowserWindow): Point {
    const cursor = screen.getCursorScreenPoint()
    const { x, y } = target.getBounds()
    return { x: cursor.x - x, y: cursor.y - y }
  }

  function setInteractive(interactive: boolean): void {
    if (platform !== 'linux') win?.setIgnoreMouseEvents(!interactive, { forward: true })
  }

  /**
   * Linux는 forward를 지원하지 않아 창 모양을 잘라 클릭을 통과시킨다.
   * 그림이 바뀌면 새 모양을 받을 때까지 창 전체를 쓴다. 이전 모양으로 잘리거나 휠 입력이 끊기지 않게 한다.
   */
  function resetShape(target: BrowserWindow, state: WidgetState): void {
    if (platform !== 'linux') return
    const source = JSON.stringify([state.width, state.theme, state.ornaments])
    if (source === shapeSource) return
    shapeSource = source
    target.setShape([{ x: 0, y: 0, ...treeWindowSize(state.width) }])
  }

  /** 위젯 창이 계산한 모양을 적용한다. 빈 목록은 창을 사라지게 하므로 쓰지 않는다. */
  function setShape(width: unknown, rects: unknown): void {
    // 크기를 바꾸기 전에 계산한 모양이 늦게 도착하면 버린다.
    if (!win || platform !== 'linux' || width !== store.get().width) return
    if (!Array.isArray(rects) || rects.length === 0) return
    const size = treeWindowSize(width)
    if (rects.every((rect) => isRectWithin(rect, size))) win.setShape(rects)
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
    const updated = store.update(next)
    // 끄는 중에 창 크기가 바뀌면 바뀐 창과 지금 포인터를 새 기준으로 삼아야 다음 이동에서 튀지 않는다.
    if (win && drag && updated.width !== state.width) startDrag(win)
    return updated
  }

  function startDrag(target: BrowserWindow): void {
    drag = { cursor: screen.getCursorScreenPoint(), origin: windowPosition(target) }
  }

  return {
    open(): void {
      if (win) return
      win = createWindow(store.get())
      win.once('closed', () => {
        win = null
        drag = null
        shapeSource = ''
      })
      resetShape(win, store.get())
      setInteractive(false)
    },
    isOpen: () => win !== null,
    isSender,
    window: () => win,
    setInteractive,
    setShape,
    getCursor: (): Point => (win ? cursorInWindow(win) : { x: -1, y: -1 }),
    update: (patch: unknown): WidgetState => update(patch),
    /** Renderer가 보낸 변경. 창 위치는 Main만, 창 크기는 위젯 창만 바꿀 수 있다. */
    updateFrom(sender: unknown, patch: unknown): WidgetState {
      assertStatePatch(patch)
      if ('position' in patch) throw new TypeError('창 위치는 Renderer에서 바꿀 수 없습니다.')
      if ('width' in patch && !isSender(sender)) {
        throw new TypeError('위젯 크기는 위젯 창에서만 바꿀 수 있습니다.')
      }
      return update(patch)
    },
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
      resetShape(win, state)
      const bounds = win.getBounds()
      const size = treeWindowSize(state.width)
      if (bounds.width !== size.width || bounds.height !== size.height) {
        win.setBounds({ ...(state.position ?? windowPosition(win)), ...size })
      }
      if (win.isAlwaysOnTop() !== state.alwaysOnTop) win.setAlwaysOnTop(state.alwaysOnTop)
    },
    dragStart(): void {
      if (!win || store.get().locked) return
      startDrag(win)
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
      if (position.x === origin.x && position.y === origin.y) return
      try {
        store.update({ position })
      } catch (error) {
        // 저장하지 못한 위치에 창만 남지 않도록 마지막으로 확정된 자리로 되돌린다.
        win.setBounds({ ...origin, ...treeWindowSize(store.get().width) })
        throw error
      }
    }
  }
}
