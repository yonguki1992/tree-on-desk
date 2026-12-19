import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { BrowserWindow, Rectangle } from 'electron'
import type { WidgetState } from '../shared/types.ts'
import { DEFAULT_WIDGET_STATE } from '../shared/widgetState.ts'
import { createWidgetStore, logFailure } from './store.ts'
import { createTreeController, type TreeController } from './treeController.ts'

const workArea = { x: 0, y: 0, width: 1920, height: 1080 }

function setup(saved: Partial<WidgetState> = {}, platform = 'win32') {
  const cursor = { x: 0, y: 0 }
  const changes: WidgetState[] = []
  const ignored: boolean[] = []
  const shapes: Rectangle[][] = []
  const state = { ...DEFAULT_WIDGET_STATE, position: { x: 100, y: 200 }, ...saved }
  let failing = false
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
    setShape: (rects: Rectangle[]) => shapes.push(rects),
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
    bounds: () => bounds,
    onTop: () => onTop,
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
  const { tree, changes, bounds } = setup()
  tree.stepWidth(-1, false)
  assert.equal(changes.length, 0)
  for (let i = 0; i < 7; i++) tree.stepWidth(1, false)
  tree.stepWidth(3, false)
  assert.equal(changes.at(-1)!.width, 420)
  assert.equal(bounds().height, 540)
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

test('다른 창은 위젯 크기를, 모든 창은 위치를 바꿀 수 없고 나머지 변경은 받는다', () => {
  const { tree, win, changes, bounds } = setup()
  const editor = {}
  assert.throws(() => tree.updateFrom(editor, { width: 560 }), TypeError)
  assert.throws(() => tree.updateFrom(editor, { theme: 'vector', width: 560 }), TypeError)
  for (const sender of [editor, win.webContents]) {
    assert.throws(() => tree.updateFrom(sender, { position: { x: 0, y: 0 } }), TypeError)
    assert.throws(() => tree.updateFrom(sender, null), TypeError)
  }
  assert.equal(changes.length, 0)
  tree.updateFrom(editor, { ornaments: [], customPresets: [], hasSeenOnboarding: true })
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
    tree.setShape(280, [{ x: 0, y: 0, width: 1, height: 1 }])
    tree.update({ width: 420 })
    assert.deepEqual(ignored, [true, false, true])
    assert.deepEqual(shapes, [])
  }
})

test('Linux는 그림이 바뀌면 창 전체를 열고 새 모양을 받아 적용한다', () => {
  const { tree, ignored, shapes } = setup({}, 'linux')
  const rects = [{ x: 10, y: 20, width: 30, height: 40 }]
  assert.deepEqual(shapes, [[{ x: 0, y: 0, width: 280, height: 360 }]])
  tree.setInteractive(false)
  assert.deepEqual(ignored, [])
  tree.setShape(280, rects)
  assert.deepEqual(shapes.at(-1), rects)
  tree.update({ lightMode: 'off', locked: true })
  assert.equal(shapes.length, 2)
  tree.update({ theme: 'vector' })
  assert.deepEqual(shapes.at(-1), [{ x: 0, y: 0, width: 280, height: 360 }])
  tree.update({ width: 420 })
  assert.deepEqual(shapes.at(-1), [{ x: 0, y: 0, width: 420, height: 540 }])
  // 이전 너비로 계산해 늦게 도착한 모양은 버린다.
  tree.setShape(280, rects)
  assert.equal(shapes.length, 4)
})

test('창을 사라지게 하거나 벗어나는 모양은 적용하지 않는다', () => {
  const { tree, shapes } = setup({}, 'linux')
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
  for (const rects of bad) tree.setShape(280, rects)
  assert.equal(shapes.length, 1)
})
