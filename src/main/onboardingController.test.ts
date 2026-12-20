import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test, type TestContext } from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import type { BrowserWindow, Rectangle, Screen } from 'electron'
import { createOnboardingController } from './onboardingController.ts'

const DISPLAY_EVENTS = ['display-metrics-changed', 'display-added', 'display-removed']

class FakeWindow extends EventEmitter {
  webContents = new EventEmitter()
  covered: Rectangle[] = []
  focused = 0
  destroyed = false
  setBounds(bounds: Rectangle): void {
    this.covered.push(bounds)
  }
  show(): void {
    this.emit('show')
  }
  focus(): void {
    this.focused += 1
  }
  isDestroyed(): boolean {
    return this.destroyed
  }
  destroy(): void {
    this.destroyed = true
    this.emit('closed')
  }
}

function setup({ seen = false, quitting = false, saveFails = false } = {}) {
  const state = {
    seen,
    quitting,
    marked: 0,
    workArea: { x: 0, y: 25, width: 1920, height: 1055 } as Rectangle
  }
  const windows: FakeWindow[] = []
  const screen = Object.assign(new EventEmitter(), {
    getPrimaryDisplay: () => ({ workArea: state.workArea })
  })
  const onboarding = createOnboardingController({
    screen: screen as unknown as Screen,
    createWindow: () => {
      const win = new FakeWindow()
      windows.push(win)
      return win as unknown as BrowserWindow
    },
    hasSeen: () => state.seen,
    markSeen: () => {
      state.marked += 1
      if (!saveFails) state.seen = true
    },
    isQuitting: () => state.quitting
  })
  return { onboarding, windows, screen, state }
}

const silenceErrors = (t: TestContext) => t.mock.method(console, 'error', () => {})

test('본 적이 없을 때만 자동으로 열고 메뉴에서는 언제든 연다', () => {
  const { onboarding, windows } = setup({ seen: true })
  onboarding.openIfUnseen()
  assert.equal(windows.length, 0)
  onboarding.open()
  assert.equal(windows.length, 1)
})

test('위젯이 늦게 표시되는 동안 메뉴로 보고 닫았으면 자동으로 다시 열지 않는다', () => {
  const { onboarding, windows } = setup()
  const widget = new EventEmitter()
  widget.once('show', onboarding.openIfUnseen)
  onboarding.open()
  windows[0]!.emit('closed')
  widget.emit('show')
  assert.equal(windows.length, 1)
})

test('메뉴로 연 채 위젯이 표시되면 새로 만들지 않고 앞으로 가져온다', () => {
  const { onboarding, windows } = setup()
  onboarding.open()
  onboarding.openIfUnseen()
  assert.equal(windows.length, 1)
  assert.equal(windows[0]!.focused, 1)
})

test('닫으면 한 번만 기록하고 이미 봤으면 다시 기록하지 않는다', () => {
  const { onboarding, windows, state } = setup()
  onboarding.open()
  windows[0]!.emit('closed')
  onboarding.open()
  windows[1]!.emit('closed')
  assert.equal(state.marked, 1)
})

test('저장하지 못했으면 다음에 닫을 때 다시 기록한다', () => {
  const { onboarding, windows, state } = setup({ saveFails: true })
  onboarding.open()
  windows[0]!.emit('closed')
  onboarding.open()
  windows[1]!.emit('closed')
  assert.equal(state.marked, 2)
})

test('앱을 끝내면서 닫히면 기록하지 않는다', () => {
  const { onboarding, windows, state } = setup({ quitting: true })
  onboarding.open()
  windows[0]!.emit('closed')
  assert.equal(state.marked, 0)
})

const FAILURES: [string, (win: FakeWindow) => void][] = [
  [
    '불러오기 실패',
    (win) => win.webContents.emit('did-fail-load', {}, -6, 'ERR_FILE_NOT_FOUND', 'file:///', true)
  ],
  [
    '화면 프로세스 종료',
    (win) => win.webContents.emit('render-process-gone', {}, { reason: 'crashed', exitCode: 5 })
  ]
]
for (const [name, fail] of FAILURES) {
  test(`${name}: 창을 없애되 본 것으로 기록하지 않고 메뉴로 새로 열 수 있다`, async (t) => {
    const errors = silenceErrors(t)
    const { onboarding, windows, screen, state } = setup()
    onboarding.open()
    fail(windows[0]!)
    fail(windows[0]!)
    await nextTurn()
    assert.ok(windows[0]!.destroyed)
    assert.equal(errors.mock.callCount(), 1)
    assert.equal(state.marked, 0)
    for (const event of DISPLAY_EVENTS) assert.equal(screen.listenerCount(event), 0)

    onboarding.open()
    assert.equal(windows.length, 2)
    windows[1]!.emit('closed')
    assert.equal(state.marked, 1)
  })
}

test('취소된 로드나 하위 프레임의 실패로는 창을 없애지 않는다', async () => {
  const { onboarding, windows } = setup()
  onboarding.open()
  const { webContents } = windows[0]!
  webContents.emit('did-fail-load', {}, -3, 'ERR_ABORTED', 'file:///', true)
  webContents.emit('did-fail-load', {}, -6, 'ERR_FILE_NOT_FOUND', 'file:///', false)
  await nextTurn()
  assert.equal(windows[0]!.destroyed, false)
})

test('표시한 뒤와 배율·모니터 구성이 바뀔 때 주 모니터 작업 영역을 덮는다', () => {
  const { onboarding, windows, screen, state } = setup()
  onboarding.open()
  windows[0]!.emit('show')
  const areas = [
    { x: 0, y: 0, width: 1280, height: 680 },
    { x: 0, y: 0, width: 2560, height: 1400 },
    { x: -1440, y: -100, width: 1440, height: 900 }
  ]
  DISPLAY_EVENTS.forEach((event, index) => {
    state.workArea = areas[index]!
    screen.emit(event)
  })
  assert.deepEqual(windows[0]!.covered, [{ x: 0, y: 25, width: 1920, height: 1055 }, ...areas])
})

test('닫히면 화면 변경을 더 듣지 않는다', () => {
  const { onboarding, windows, screen } = setup()
  onboarding.open()
  windows[0]!.emit('closed')
  for (const event of DISPLAY_EVENTS) screen.emit(event)
  assert.deepEqual(windows[0]!.covered, [])
})
