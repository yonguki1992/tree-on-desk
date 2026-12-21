import type { BrowserWindow, Rectangle } from 'electron'
import type { WidgetState } from '../shared/types.ts'
import { DEFAULT_WIDGET_STATE } from '../shared/widgetState.ts'
import { createWidgetStore } from './store.ts'
import { createTreeController, type TreeController } from './treeController.ts'

// treeController 테스트가 함께 쓰는 가짜 창·저장소. 파일 이름이 *.test.ts가 아니라 테스트로 실행되지 않는다.

const workArea = { x: 0, y: 0, width: 1920, height: 1080 }
/** 아래 테스트는 기본값과 관계없이 280px·항상 위 꺼짐에서 시작한다. */
export const BASE: WidgetState = { ...DEFAULT_WIDGET_STATE, width: 280, alwaysOnTop: false }

/**
 * Linux 눈 내리기 창 대역. 받은 이벤트 처리기를 직접 부를 수 있고, 창에 보낸 요청을 calls에 남긴다.
 * 실제 창처럼 처음에는 보이지 않고 appear()(ready-to-show 뒤 표시)나 showInactive()로 보이며 show를 알린다.
 */
function fakeSnowWindow(parent: BrowserWindow) {
  const listeners = new Map<string, () => void>()
  const calls: string[] = []
  const snow = {
    calls,
    visible: false,
    on: (event: string, listener: () => void) => listeners.set(event, listener),
    parent,
    bounds: { ...parent.getBounds() } as Rectangle,
    onTop: false,
    destroyed: false,
    moves: 0,
    getBounds: () => {
      calls.push('getBounds')
      return snow.bounds
    },
    setBounds: (next: Rectangle) => {
      calls.push('setBounds')
      snow.bounds = next
      snow.moves += 1
    },
    isAlwaysOnTop: () => {
      calls.push('isAlwaysOnTop')
      return snow.onTop
    },
    setAlwaysOnTop: (next: boolean) => {
      calls.push('setAlwaysOnTop')
      snow.onTop = next
    },
    hide: () => {
      calls.push('hide')
      snow.visible = false
    },
    showInactive: () => {
      calls.push('showInactive')
      snow.appear()
    },
    /** windows.ts가 ready-to-show에서 처음 표시한다. */
    appear: () => {
      snow.visible = true
      listeners.get('show')?.()
    },
    isDestroyed: () => snow.destroyed,
    destroy: () => {
      snow.destroyed = true
      listeners.get('closed')?.()
    },
    once: (event: string, listener: () => void) => listeners.set(event, listener),
    emit: (event: string) => listeners.get(event)?.()
  }
  return snow
}

/** shown이 false면 위젯 창이 아직 표시되지 않은 상태로 연다. show()로 표시한다. */
export function setup(saved: Partial<WidgetState> = {}, platform = 'win32', shown = true) {
  const cursor = { x: 0, y: 0 }
  const changes: WidgetState[] = []
  const ignored: boolean[] = []
  const shapes: Rectangle[][] = []
  const snows: ReturnType<typeof fakeSnowWindow>[] = []
  const state = { ...BASE, position: { x: 100, y: 200 }, ...saved }
  let failing = false
  let shapeFails = false
  const storage = {
    get store() {
      return { ...state } as Record<string, unknown>
    },
    set store(_value) {
      if (failing) throw new Error('디스크 오류')
    }
  }
  let bounds: Rectangle = { ...state.position!, width: state.width, height: (state.width * 9) / 7 }
  let onTop = state.alwaysOnTop
  let close = () => {}
  let focused = 0
  let visible = shown
  const listeners = new Map<string, (() => void)[]>()
  const emit = (event: string) => listeners.get(event)?.forEach((listener) => listener())
  const win = {
    webContents: {},
    focus: () => (focused += 1),
    isVisible: () => visible,
    on: (event: string, listener: () => void) =>
      listeners.set(event, [...(listeners.get(event) ?? []), listener]),
    setShape: (rects: Rectangle[]) => {
      if (shapeFails) throw new Error('모양 오류')
      shapes.push(rects)
    },
    getBounds: () => bounds,
    setBounds: (next: Rectangle) => (bounds = next),
    isAlwaysOnTop: () => onTop,
    setAlwaysOnTop: (next: boolean) => (onTop = next),
    setIgnoreMouseEvents: (ignore: boolean) => ignored.push(ignore),
    once: (_event: string, listener: () => void) => (close = listener)
  }
  const tree: TreeController = createTreeController({
    store: createWidgetStore(storage, (next) => {
      changes.push(next)
      tree.applyState(next)
    }),
    screen: {
      getCursorScreenPoint: () => ({ ...cursor }),
      getDisplayMatching: () => ({ workArea }) as Electron.Display
    },
    createWindow: () => win as unknown as BrowserWindow,
    createSnowWindow: (parent) => {
      const snow = fakeSnowWindow(parent)
      snows.push(snow)
      return snow as unknown as BrowserWindow
    },
    platform
  })
  tree.open()
  return {
    tree,
    win,
    cursor,
    changes,
    ignored,
    shapes,
    snows,
    /** 지금 열려 있는 눈 내리기 창 */
    snow: () => snows.filter((snow) => !snow.destroyed),
    bounds: () => bounds,
    onTop: () => onTop,
    /** 배율 때문에 OS가 요청과 다른 크기로 만든 창 */
    resizeByOs: (width: number, height: number) => (bounds = { ...bounds, width, height }),
    failShape: (next: boolean) => (shapeFails = next),
    failSaving: (next: boolean) => (failing = next),
    show: () => {
      visible = true
      emit('show')
    },
    /** 위젯 창에 focus()를 부른 횟수 */
    focused: () => focused,
    /** 창 관리자가 위젯 창을 옮기거나 크기를 바꾼다. Electron처럼 move·resize를 알린다. */
    moveByWm: (next: Rectangle) => {
      bounds = next
      emit('move')
      emit('resize')
    },
    close: () => close()
  }
}
