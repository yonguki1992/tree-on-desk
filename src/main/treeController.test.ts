import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { BrowserWindow, Rectangle } from 'electron'
import type { WidgetState } from '../shared/types.ts'
import { DEFAULT_WIDGET_STATE, shapeKey } from '../shared/widgetState.ts'
import { createWidgetStore, logFailure } from './store.ts'
import { createTreeController, type TreeController } from './treeController.ts'

const workArea = { x: 0, y: 0, width: 1920, height: 1080 }
/** 아래 테스트는 기본값과 관계없이 280px·항상 위 꺼짐에서 시작한다. */
const BASE: WidgetState = { ...DEFAULT_WIDGET_STATE, width: 280, alwaysOnTop: false }

/** Linux 눈 내리기 창 대역. 받은 이벤트 처리기를 직접 부를 수 있다. */
function fakeSnowWindow(parent: BrowserWindow) {
  const listeners = new Map<string, () => void>()
  const snow = {
    parent,
    bounds: { ...parent.getBounds() } as Rectangle,
    onTop: false,
    destroyed: false,
    moves: 0,
    getBounds: () => snow.bounds,
    setBounds: (next: Rectangle) => {
      snow.bounds = next
      snow.moves += 1
    },
    isAlwaysOnTop: () => snow.onTop,
    setAlwaysOnTop: (next: boolean) => (snow.onTop = next),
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

function setup(saved: Partial<WidgetState> = {}, platform = 'win32') {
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
  const win = {
    webContents: {},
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
    close: () => close()
  }
}

test('드래그한 만큼 창을 옮기고 끝날 때 한 번만 저장한다', () => {
  const { tree, cursor, changes, bounds } = setup()
  Object.assign(cursor, { x: 150, y: 250 })
  tree.dragStart()
  for (const [x, y] of [[160, 260], [400, 300], [-500, 310]] as const) {
    Object.assign(cursor, { x, y })
    tree.dragMove()
  }
  assert.deepEqual(bounds(), { x: -550, y: 260, width: 280, height: 360 })
  assert.equal(changes.length, 0)
  tree.dragEnd()
  tree.dragEnd()
  assert.equal(changes.length, 1)
  assert.deepEqual(changes[0]!.position, { x: -550, y: 260 })
  Object.assign(cursor, { x: 0, y: 0 })
  tree.dragMove()
  assert.equal(bounds().x, -550)
})

test('움직이지 않은 클릭은 저장하지 않는다', () => {
  const { tree, changes } = setup()
  tree.dragStart()
  tree.dragMove()
  tree.dragEnd()
  assert.equal(changes.length, 0)
})

test('잠그면 드래그를 시작하지 않고, 끄는 중에 잠그면 그 자리에서 멈춰 저장한다', () => {
  const locked = setup({ locked: true })
  locked.tree.dragStart()
  locked.cursor.x = 50
  locked.tree.dragMove()
  assert.equal(locked.bounds().x, 100)

  const { tree, cursor, changes, bounds } = setup()
  tree.dragStart()
  cursor.x = 30
  tree.dragMove()
  tree.update({ locked: true })
  cursor.x = 300
  tree.dragMove()
  tree.dragEnd()
  assert.equal(bounds().x, 130)
  assert.equal(changes.length, 1)
  assert.deepEqual(changes[0]!.position, { x: 130, y: 200 })
})

test('커진 창을 작업 영역 안으로 옮기고 크기와 위치를 한 번에 저장한다', () => {
  const { tree, changes, bounds } = setup({ position: { x: 1640, y: 720 } })
  tree.update({ width: 560 })
  assert.deepEqual(bounds(), { x: 1360, y: 360, width: 560, height: 720 })
  assert.equal(changes.length, 1)
  assert.deepEqual(changes[0]!.position, { x: 1360, y: 360 })
})

test('연속 단계 입력을 빠뜨리지 않고 최소·최대에서는 저장하지 않는다', () => {
  const { tree, changes, bounds } = setup({ width: 140 })
  tree.stepWidth(-1, false)
  assert.equal(changes.length, 0)
  for (let i = 0; i < 7; i++) tree.stepWidth(1, false)
  tree.stepWidth(3, false)
  assert.equal(changes.at(-1)!.width, 280)
  assert.equal(bounds().height, 360)
  tree.stepWidth(100, false)
  const count = changes.length
  assert.equal(changes.at(-1)!.width, 560)
  tree.stepWidth(1, false)
  assert.equal(changes.length, count)
})

test('휠은 포인터가 가리키는 지점을 기준으로 크기를 바꾼다', () => {
  const { tree, cursor, bounds } = setup({ position: { x: 600, y: 300 }, width: 560 })
  Object.assign(cursor, { x: 600 + 420, y: 300 + 540 })
  for (let i = 0; i < 20; i++) tree.stepWidth(-1, true)
  const { x, y, width, height } = bounds()
  assert.equal(width, 280)
  assert.ok(Math.abs((cursor.x - x) / width - 0.75) < 0.02)
  assert.ok(Math.abs((cursor.y - y) / height - 0.75) < 0.02)
})

test('끄는 중에 크기를 바꿔도 다음 이동에서 창이 튀지 않는다', () => {
  const { tree, cursor, bounds, changes } = setup({ position: { x: 100, y: 100 } })
  Object.assign(cursor, { x: 200, y: 200 })
  tree.dragStart()
  cursor.x = 220
  tree.dragMove()
  tree.stepWidth(10, true)
  const { x, y } = bounds()
  cursor.x += 1
  tree.dragMove()
  assert.deepEqual(bounds(), { x: x + 1, y, width: 420, height: 540 })
  tree.dragEnd()
  assert.deepEqual(changes.at(-1)!.position, { x: x + 1, y })
})

test('다른 창은 위젯 크기를, 모든 창은 위치와 사용법 기록을 바꿀 수 없고 나머지 변경은 받는다', () => {
  const { tree, win, changes, bounds } = setup()
  const editor = {}
  assert.throws(() => tree.updateFrom(editor, { width: 560 }), TypeError)
  assert.throws(() => tree.updateFrom(editor, { theme: 'vector', width: 560 }), TypeError)
  for (const sender of [editor, win.webContents]) {
    assert.throws(() => tree.updateFrom(sender, { position: { x: 0, y: 0 } }), TypeError)
    for (const hasSeenOnboarding of [true, false]) {
      assert.throws(() => tree.updateFrom(sender, { theme: 'vector', hasSeenOnboarding }), TypeError)
    }
    assert.throws(() => tree.updateFrom(sender, null), TypeError)
  }
  assert.equal(changes.length, 0)
  tree.updateFrom(editor, { ornaments: [], customPresets: [] })
  tree.updateFrom(win.webContents, { width: 420 })
  assert.equal(changes.length, 2)
  assert.equal(bounds().width, 420)
})

test('저장에 실패하면 창을 확정된 크기와 위치로 유지하고 이후 입력은 정상 동작한다', (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const { tree, cursor, changes, bounds, failSaving } = setup()
  const before = bounds()
  failSaving(true)
  logFailure(() => tree.stepWidth(2, true))
  assert.deepEqual(bounds(), before)
  tree.dragStart()
  cursor.x = 50
  tree.dragMove()
  assert.equal(bounds().x, 150)
  logFailure(tree.dragEnd)
  assert.deepEqual(bounds(), before)
  assert.equal(log.mock.callCount(), 2)
  assert.equal(changes.length, 0)
  failSaving(false)
  tree.stepWidth(1, false)
  assert.equal(bounds().width, 294)
})

test('항상 위를 창에 반영하고 잘못된 변경은 거부한다', () => {
  const { tree, changes, onTop } = setup()
  tree.update({ alwaysOnTop: true })
  assert.equal(onTop(), true)
  assert.throws(() => tree.update({ width: 300 }), TypeError)
  assert.throws(() => tree.update(null), TypeError)
  assert.equal(changes.length, 1)
})

test('Windows·macOS는 투과를 켜고 끄며 창 모양을 바꾸지 않는다', () => {
  for (const platform of ['win32', 'darwin']) {
    const { tree, ignored, shapes } = setup({}, platform)
    tree.setInteractive(true)
    tree.setInteractive(false)
    const key = shapeKey(BASE)
    tree.setShape(key, { width: 280, height: 360 }, [{ x: 0, y: 0, width: 1, height: 1 }])
    tree.update({ width: 420 })
    assert.deepEqual(ignored, [true, false, true])
    assert.deepEqual(shapes, [])
  }
})

const shapeState = { ...BASE }
const view = { width: 280, height: 360 }
const whole = [{ x: 0, y: 0, ...view }]
const outline = [{ x: 10, y: 20, width: 30, height: 40 }]

test('Linux는 그림이 바뀌면 창 전체를 열고 새 모양을 받아 적용한다', () => {
  const { tree, ignored, shapes } = setup({}, 'linux')
  assert.deepEqual(shapes, [whole])
  tree.setInteractive(false)
  assert.deepEqual(ignored, [])
  tree.setShape(shapeKey(shapeState), view, outline)
  assert.deepEqual(shapes, [whole, outline])
  tree.update({ lightMode: 'off', locked: true })
  assert.equal(shapes.length, 2)
  tree.update({ theme: 'vector' })
  assert.deepEqual(shapes.at(-1), whole)
  tree.update({ width: 420 })
  assert.deepEqual(shapes.at(-1), [{ x: 0, y: 0, width: 420, height: 540 }])
})

test('Linux는 눈 효과를 바꿔도 창 모양을 다시 계산하지 않는다', () => {
  const { tree, shapes } = setup({}, 'linux')
  tree.setShape(shapeKey(shapeState), view, outline)
  assert.deepEqual(shapes, [whole, outline])
  for (const patch of [{ snowfall: true }, { treeSnow: true }, { snowfall: false, treeSnow: false }]) {
    tree.update(patch)
  }
  assert.deepEqual(shapes, [whole, outline])
  // 눈 효과를 켠 뒤에도 같은 키로 계산한 모양을 받는다.
  tree.update({ snowfall: true, treeSnow: true })
  assert.equal(shapeKey({ ...shapeState, snowfall: true, treeSnow: true }), shapeKey(shapeState))
  tree.setShape(shapeKey(shapeState), view, [{ x: 1, y: 2, width: 3, height: 4 }])
  assert.deepEqual(shapes.at(-1), [{ x: 1, y: 2, width: 3, height: 4 }])
})

test('너비가 같아도 이전 테마·장식으로 계산한 모양은 버린다', () => {
  const { tree, shapes } = setup({}, 'linux')
  const old = shapeKey(shapeState)
  const star = { instanceId: 'a', ornamentId: 'star_gold', x: 0.5, y: 0.5 }
  for (const patch of [{ theme: 'vector' as const }, { ornaments: [star] }]) {
    tree.update(patch)
    const count = shapes.length
    tree.setShape(old, view, outline)
    assert.equal(shapes.length, count)
    assert.deepEqual(shapes.at(-1), whole)
  }
  const now = { ...shapeState, theme: 'vector' as const, ornaments: [star] }
  tree.setShape(shapeKey(now), view, outline)
  assert.deepEqual(shapes.at(-1), outline)
})

test('저장 너비가 아니라 실제 창 크기에 맞춘 모양을 받는다', () => {
  const { tree, shapes, resizeByOs } = setup({ width: 350 }, 'linux')
  const key = shapeKey({ ...shapeState, width: 350 })
  // 배율 125%에서 350×450으로 연 창의 실제 크기
  resizeByOs(352, 456)
  const edge = [{ x: 351, y: 455, width: 1, height: 1 }]
  tree.setShape(key, { width: 352, height: 456 }, edge)
  assert.deepEqual(shapes.at(-1), edge)
  // 실행 중 배율이 바뀌기 전 크기로 계산한 모양은 버린다.
  resizeByOs(280, 360)
  tree.setShape(key, { width: 352, height: 456 }, outline)
  assert.deepEqual(shapes.at(-1), edge)
})

test('창 모양을 바꾸지 못해도 크기와 상태를 반영하고 다음 변경에서 다시 적용한다', (t) => {
  t.mock.method(console, 'error', () => {})
  const { tree, shapes, changes, bounds, failShape } = setup({}, 'linux')
  failShape(true)
  tree.update({ width: 420 })
  assert.equal(bounds().width, 420)
  assert.equal(changes.at(-1)?.width, 420)
  assert.equal(shapes.length, 1)
  failShape(false)
  tree.update({ lightMode: 'off' })
  assert.deepEqual(shapes.at(-1), [{ x: 0, y: 0, width: 420, height: 540 }])

  // 계산한 모양을 적용하지 못한 경우에도 다음 변경에서 그 모양을 다시 적용한다.
  failShape(true)
  tree.setShape(shapeKey({ ...shapeState, width: 420 }), { width: 420, height: 540 }, outline)
  assert.equal(shapes.length, 2)
  failShape(false)
  tree.update({ lightMode: 'on' })
  tree.update({ lightMode: 'off' })
  assert.deepEqual(shapes.slice(2), [outline])
})

test('창을 사라지게 하거나 벗어나는 모양은 적용하지 않는다', () => {
  const { tree, shapes } = setup({}, 'linux')
  const key = shapeKey(shapeState)
  const rect = { x: 0, y: 0, width: 10, height: 10 }
  const bad: unknown[] = [
    null,
    [],
    [null],
    [rect, { ...rect, x: -1 }],
    [{ ...rect, width: 281 }],
    [{ ...rect, y: 351 }],
    [{ ...rect, height: 0 }],
    [{ ...rect, x: 0.5 }],
    [{ ...rect, width: Number.NaN }]
  ]
  for (const rects of bad) tree.setShape(key, view, rects)
  for (const wrong of [null, {}, { width: Number.NaN, height: 360 }, { width: 294, height: 378 }]) {
    tree.setShape(key, wrong, [rect])
  }
  assert.equal(shapes.length, 1)
})

test('편집 창이 열린 동안에만 항상 위를 풀고 저장값은 바꾸지 않는다', () => {
  const { tree, changes, onTop } = setup({ alwaysOnTop: true })
  assert.equal(onTop(), true)
  tree.setEditorOpen(true)
  assert.equal(onTop(), false)
  // 편집 중 다른 상태가 저장돼도 다시 위로 올라오지 않는다.
  tree.update({ theme: 'vector' })
  assert.deepEqual([onTop(), changes.at(-1)!.alwaysOnTop], [false, true])
  tree.setEditorOpen(false)
  assert.equal(onTop(), true)
  assert.equal(changes.length, 1)
})

test('편집 중에 바꾼 항상 위는 바로 저장하고 편집 창이 닫힐 때 최신 값으로 적용한다', () => {
  for (const initial of [false, true]) {
    const { tree, changes, onTop } = setup({ alwaysOnTop: initial })
    tree.setEditorOpen(true)
    for (const next of [!initial, initial, !initial]) {
      tree.update({ alwaysOnTop: next })
      assert.deepEqual([changes.at(-1)!.alwaysOnTop, onTop()], [next, false])
    }
    tree.setEditorOpen(false)
    assert.equal(onTop(), !initial)
  }
})

test('위젯 없이 편집 창만 열려 있어도 동작하고, 다시 연 위젯은 편집 창을 가리지 않는다', () => {
  const { tree, close, onTop, win } = setup({ alwaysOnTop: true })
  close()
  tree.setEditorOpen(true)
  win.setAlwaysOnTop(true) // 새 창은 저장값대로 만들어진다.
  tree.open()
  assert.equal(onTop(), false)
  close()
  assert.doesNotThrow(() => tree.setEditorOpen(false))
})

test('140px 창도 드래그·크기 변경·잠금을 그대로 처리한다', () => {
  const { tree, cursor, bounds, changes } = setup({ width: 140, position: { x: 10, y: 10 } })
  assert.deepEqual(bounds(), { x: 10, y: 10, width: 140, height: 180 })
  tree.dragStart()
  Object.assign(cursor, { x: 30, y: 40 })
  tree.dragMove()
  tree.dragEnd()
  assert.deepEqual(changes.at(-1)!.position, { x: 40, y: 50 })
  tree.stepWidth(-1, false)
  assert.equal(changes.length, 1)
  tree.update({ width: 280 })
  assert.deepEqual(bounds(), { x: 40, y: 50, width: 280, height: 360 })
})

test('Windows·macOS는 눈 내리기를 켜도 따로 창을 만들지 않는다', () => {
  for (const platform of ['win32', 'darwin']) {
    const { tree, snows } = setup({ snowfall: true }, platform)
    tree.update({ snowfall: false })
    tree.update({ snowfall: true })
    assert.equal(snows.length, 0)
  }
})

test('Linux는 눈 내리기를 켠 동안만 위젯 창 위에 같은 자리·크기의 눈 창을 둔다', () => {
  const { tree, win, snows, snow, bounds } = setup({}, 'linux')
  assert.equal(snows.length, 0)
  tree.update({ snowfall: true })
  assert.equal(snow().length, 1)
  assert.equal(snow()[0]!.parent, win)
  assert.deepEqual(snow()[0]!.getBounds(), bounds())
  // 다른 상태가 바뀌어도 새로 만들지 않는다.
  tree.update({ theme: 'vector', treeSnow: true })
  assert.equal(snows.length, 1)
  tree.update({ snowfall: false })
  assert.equal(snow().length, 0)
  tree.update({ snowfall: true })
  assert.deepEqual([snows.length, snow().length], [2, 1])
})

test('Linux 눈 창은 저장된 눈 내리기로 열리고 위젯 창이 닫히면 함께 닫힌다', () => {
  const { tree, snows, snow, close } = setup({ snowfall: true }, 'linux')
  assert.equal(snow().length, 1)
  close()
  assert.equal(snow().length, 0)
  // 위젯 없이 바뀐 상태는 창을 만들지 않는다.
  tree.update({ snowfall: false })
  tree.update({ snowfall: true })
  assert.equal(snows.length, 1)
  tree.open()
  assert.equal(snow().length, 1)
})

test('Linux 눈 창은 드래그·크기 변경·저장 실패 복구 때 위젯 창을 따라간다', (t) => {
  t.mock.method(console, 'error', () => {})
  const { tree, cursor, snow, bounds, failSaving } = setup({ snowfall: true }, 'linux')
  const [overlay] = snow()
  tree.dragStart()
  for (const [x, y] of [[5, 5], [40, -20], [120, 60]] as const) {
    Object.assign(cursor, { x, y })
    tree.dragMove()
    assert.deepEqual(overlay!.getBounds(), bounds())
  }
  tree.dragEnd()
  tree.stepWidth(5, false)
  assert.deepEqual(overlay!.getBounds(), { ...bounds(), width: 350, height: 450 })

  const before = bounds()
  failSaving(true)
  tree.dragStart()
  cursor.x += 30
  tree.dragMove()
  assert.equal(overlay!.getBounds().x, before.x + 30)
  logFailure(tree.dragEnd)
  assert.deepEqual([bounds(), overlay!.getBounds()], [before, before])
  // 바뀐 것이 없으면 다시 옮기지 않는다.
  failSaving(false)
  const moves = overlay!.moves
  tree.update({ lightMode: 'off' })
  assert.equal(overlay!.moves, moves)
})

test('Linux 눈 창은 창 관리자가 표시하며 옮긴 자리를 위젯 창에 다시 맞춘다', () => {
  const { snow, bounds } = setup({ snowfall: true }, 'linux')
  const [overlay] = snow()
  overlay!.bounds = { x: 0, y: 0, width: 280, height: 360 }
  overlay!.emit('show')
  assert.deepEqual(overlay!.getBounds(), bounds())
})

test('Linux 눈 창의 항상 위는 위젯 창과 같이 바뀌고 편집 창이 열린 동안 함께 풀린다', () => {
  const { tree, snow, onTop } = setup({ snowfall: true, alwaysOnTop: true }, 'linux')
  const [overlay] = snow()
  assert.deepEqual([onTop(), overlay!.onTop], [true, true])
  tree.setEditorOpen(true)
  assert.deepEqual([onTop(), overlay!.onTop], [false, false])
  tree.setEditorOpen(false)
  assert.deepEqual([onTop(), overlay!.onTop], [true, true])
  tree.update({ alwaysOnTop: false })
  assert.deepEqual([onTop(), overlay!.onTop], [false, false])
})

test('Linux 눈 창이 따로 닫혀도 다음 상태 반영 때 다시 만든다', () => {
  const { tree, snows, snow } = setup({ snowfall: true }, 'linux')
  snows[0]!.destroy()
  assert.equal(snow().length, 0)
  tree.update({ lightMode: 'off' })
  assert.deepEqual([snows.length, snow().length], [2, 1])
})
