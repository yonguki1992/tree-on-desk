import type { BrowserWindow, Screen } from 'electron'
import type { Box } from '../shared/ornaments.ts'
import type { Point, ViewSize, WidgetState } from '../shared/types.ts'
import { assertStatePatch, isRecord, shapeKey, stepWidth } from '../shared/widgetState.ts'
import { clampToWorkArea, dragPosition, type Rect, treeWindowSize, zoomPosition } from './position.ts'
import { logFailure, type WidgetStore } from './store.ts'

interface Options {
  store: WidgetStore
  screen: Pick<Screen, 'getCursorScreenPoint' | 'getDisplayMatching'>
  createWindow: (state: WidgetState) => BrowserWindow
  /** Linux 눈 내리기 창. 위젯 창을 부모로 받는다. */
  createSnowWindow: (parent: BrowserWindow) => BrowserWindow
  platform: string
}

/** OS 배율의 반올림으로 Main과 Renderer가 본 창 크기가 다를 수 있는 폭 */
const VIEW_TOLERANCE = 2

/** Renderer가 본 표시 영역이 지금 창과 같은지 확인한다. */
function isViewOf(value: unknown, bounds: ViewSize): value is ViewSize {
  if (!isRecord(value)) return false
  const { width, height } = value as Record<keyof ViewSize, number>
  return (
    Math.abs(width - bounds.width) <= VIEW_TOLERANCE &&
    Math.abs(height - bounds.height) <= VIEW_TOLERANCE
  )
}

/** 표시 영역 안에 있는 정수 사각형인지 확인한다. */
function isRectWithin(value: unknown, view: ViewSize): value is Box {
  if (!isRecord(value)) return false
  const { x, y, width, height } = value as Record<keyof Box, number>
  return (
    [x, y, width, height].every(Number.isInteger) &&
    x >= 0 &&
    y >= 0 &&
    width > 0 &&
    height > 0 &&
    x + width <= view.width &&
    y + height <= view.height
  )
}

export type TreeController = ReturnType<typeof createTreeController>

/** 위젯 창의 크기·위치·클릭 투과를 상태와 맞춘다. electron은 주입받아 단위 테스트에서 대체한다. */
export function createTreeController({
  store,
  screen,
  createWindow,
  createSnowWindow,
  platform
}: Options) {
  let win: BrowserWindow | null = null
  /** shown: 창이 처음 표시됐는지(ready-to-show 전이면 false), hidden: 드래그 동안 숨겼는지 */
  let snow: { win: BrowserWindow; shown: boolean; hidden: boolean } | null = null
  /** moved: 이번 드래그에서 창을 실제로 옮겼는지 */
  let drag: { cursor: Point; origin: Point; moved: boolean } | null = null
  let editorOpen = false
  let shape: { key: string; rects: Box[]; applied: boolean } | null = null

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

  /** 창 모양을 바꾸지 못해도 크기 반영과 상태 알림은 이어 간다. 실패한 모양은 다음 변경 때 다시 적용한다. */
  function applyShape(target: BrowserWindow): void {
    const next = shape
    if (!next || next.applied) return
    logFailure(() => {
      target.setShape(next.rects)
      next.applied = true
    })
  }

  /**
   * Linux는 forward를 지원하지 않아 창 모양을 잘라 클릭을 통과시킨다.
   * 그림이 바뀌면 새 모양을 받을 때까지 창 전체를 쓴다. 이전 모양으로 잘리거나 휠 입력이 끊기지 않게 한다.
   */
  function syncShape(target: BrowserWindow, state: WidgetState): void {
    if (platform !== 'linux') return
    const key = shapeKey(state)
    if (shape?.key !== key) {
      shape = { key, rects: [{ x: 0, y: 0, ...treeWindowSize(state.width) }], applied: false }
    }
    applyShape(target)
  }

  /**
   * 위젯 창이 계산한 모양을 적용한다. 다른 그림이나 다른 창 크기로 계산해 늦게 도착한 모양은 버린다.
   * 빈 목록은 창을 사라지게 하므로 쓰지 않는다.
   */
  function setShape(key: unknown, view: unknown, rects: unknown): void {
    if (!win || platform !== 'linux' || key !== shapeKey(store.get())) return
    if (!isViewOf(view, win.getBounds()) || !Array.isArray(rects) || rects.length === 0) return
    if (!rects.every((rect) => isRectWithin(rect, view))) return
    shape = { key: shapeKey(store.get()), rects, applied: false }
    applyShape(win)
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

  /** 편집 창이 열린 동안에는 위젯이 그 창을 가리지 않게 항상 위를 풀어 둔다. 저장된 설정은 바꾸지 않는다. */
  function syncAlwaysOnTop(target: BrowserWindow): void {
    const onTop = store.get().alwaysOnTop && !editorOpen
    if (target.isAlwaysOnTop() !== onTop) target.setAlwaysOnTop(onTop)
  }

  function closeSnow(): void {
    const target = snow?.win
    snow = null
    if (target && !target.isDestroyed()) target.destroy()
  }

  function openSnow(parent: BrowserWindow): NonNullable<typeof snow> {
    const entry = { win: createSnowWindow(parent), shown: false, hidden: false }
    entry.win.once('closed', () => {
      if (snow === entry) snow = null
    })
    entry.win.on('show', () => {
      if (snow !== entry) return
      entry.shown = true
      // 첫 표시가 드래그 중에 늦게 도착하면 다시 숨긴다. 아니면 창 관리자가 표시하며 옮긴 자리를 다시 맞춘다.
      if (entry.hidden) entry.win.hide()
      else syncSnow()
    })
    // 창 관리자가 눈 창에 포커스를 주면(편집 창을 닫은 뒤 등) 키 입력을 받는 위젯 창에 돌려준다.
    // 눈 창이 포커스를 받은 때만 부르므로 다른 앱의 포커스를 가져오지 않는다.
    entry.win.on('focus', () => {
      if (snow === entry && win) win.focus()
    })
    return entry
  }

  /**
   * Linux는 위젯 창을 트리 윤곽으로 잘라 클릭을 통과시키므로 여백에 내리는 눈을 그 창에 그릴 수 없다.
   * 눈 내리기를 켠 동안만 클릭이 모두 통과하는 투명 창을 위젯 창과 같은 자리·크기·항상 위로 겹친다.
   */
  function syncSnow(): void {
    if (platform !== 'linux') return
    if (!win || !store.get().snowfall) {
      closeSnow()
      return
    }
    // 끄는 동안 눈 창을 매번 따라 옮기면 X11 왕복 때문에 위젯 이동이 늦어진다.
    // 창을 실제로 옮기기 시작하면 숨겨 두고 그 사이에는 눈 창에 아무 요청도 보내지 않으며, 드래그가 끝나면 새 자리에서 다시 보인다.
    // 아직 표시되지 않은 창은 첫 표시 때 숨긴다(show 처리).
    if (drag?.moved) {
      if (snow && !snow.hidden) {
        snow.hidden = true
        if (snow.shown) snow.win.hide()
      }
      return
    }
    // 위젯 창보다 먼저 표시된 눈 창은 창 관리자가 작업표시줄 제외를 놓칠 때가 있어 위젯 창이 보인 뒤에 만든다.
    if (!snow && !win.isVisible()) return
    snow ??= openSnow(win)
    const target = snow.win
    const bounds = win.getBounds()
    const current = target.getBounds()
    if (
      current.x !== bounds.x ||
      current.y !== bounds.y ||
      current.width !== bounds.width ||
      current.height !== bounds.height
    ) {
      target.setBounds(bounds)
    }
    syncAlwaysOnTop(target)
    if (snow.hidden) {
      snow.hidden = false
      // 위젯 창의 키 입력을 빼앗지 않도록 포커스 없이 다시 보인다. 아직 표시 전이면 ready-to-show가 보인다.
      if (snow.shown) target.showInactive()
    }
  }

  /** 위젯 창을 옮기고 눈 내리기 창을 따라오게 한다. */
  function setTreeBounds(target: BrowserWindow, bounds: Rect): void {
    target.setBounds(bounds)
    syncSnow()
  }

  /** 끄는 중에 다시 부르면(크기 변경) 기준만 바꾸고 이미 옮겼다는 기록은 유지한다. */
  function startDrag(target: BrowserWindow): void {
    drag = {
      cursor: screen.getCursorScreenPoint(),
      origin: windowPosition(target),
      moved: drag?.moved ?? false
    }
  }

  return {
    open(): void {
      if (win) return
      win = createWindow(store.get())
      win.once('closed', () => {
        win = null
        drag = null
        shape = null
        closeSnow()
      })
      // 창 관리자가 위젯 창을 옮기거나 크기를 바꿔도 눈 창이 따라오게 한다.
      win.on('move', syncSnow)
      win.on('resize', syncSnow)
      win.on('show', syncSnow)
      syncShape(win, store.get())
      syncAlwaysOnTop(win)
      syncSnow()
      setInteractive(false)
    },
    isOpen: () => win !== null,
    isSender,
    window: () => win,
    setInteractive,
    /** 편집 창이 열리고 완전히 닫힌 때 부른다. */
    setEditorOpen(open: boolean): void {
      editorOpen = open
      if (win) syncAlwaysOnTop(win)
      syncSnow()
    },
    setShape,
    getCursor: (): Point => (win ? cursorInWindow(win) : { x: -1, y: -1 }),
    update: (patch: unknown): WidgetState => update(patch),
    /** Renderer가 보낸 변경. 창 위치와 사용법을 봤다는 기록은 Main만, 창 크기는 위젯 창만 바꿀 수 있다. */
    updateFrom(sender: unknown, patch: unknown): WidgetState {
      assertStatePatch(patch)
      if ('position' in patch) throw new TypeError('창 위치는 Renderer에서 바꿀 수 없습니다.')
      if ('hasSeenOnboarding' in patch) {
        throw new TypeError('사용법을 봤다는 기록은 Renderer에서 바꿀 수 없습니다.')
      }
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
      syncShape(win, state)
      const bounds = win.getBounds()
      const size = treeWindowSize(state.width)
      if (bounds.width !== size.width || bounds.height !== size.height) {
        win.setBounds({ ...(state.position ?? windowPosition(win)), ...size })
      }
      syncAlwaysOnTop(win)
      syncSnow()
    },
    dragStart(): void {
      if (!win || store.get().locked) return
      drag = null
      startDrag(win)
    },
    dragMove(): void {
      if (!win || !drag) return
      const position = dragPosition(drag.origin, drag.cursor, screen.getCursorScreenPoint())
      // 포인터가 움직이지 않은 입력으로 창을 건드리지 않는다. 클릭만으로 눈 창이 깜박이지 않는다.
      const current = windowPosition(win)
      if (position.x === current.x && position.y === current.y) return
      drag.moved = true
      // setPosition만 쓰면 배율이 다른 모니터를 오갈 때 반올림으로 창 크기가 조금씩 변한다.
      setTreeBounds(win, { ...position, ...treeWindowSize(store.get().width) })
    },
    dragEnd(): void {
      if (!win || !drag) return
      const { origin } = drag
      drag = null
      const position = windowPosition(win)
      try {
        if (position.x === origin.x && position.y === origin.y) return
        store.update({ position })
      } catch (error) {
        // 저장하지 못한 위치에 창만 남지 않도록 마지막으로 확정된 자리로 되돌린다.
        win.setBounds({ ...origin, ...treeWindowSize(store.get().width) })
        throw error
      } finally {
        // 드래그 동안 숨긴 눈 창을 확정된 자리로 옮겨 다시 보인다.
        syncSnow()
      }
    }
  }
}
