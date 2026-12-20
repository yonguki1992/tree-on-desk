import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import type { BrowserWindow, Rectangle, Screen } from 'electron'
import { manageOnboardingWindow } from './onboardingWindow.ts'

const DISPLAY_EVENTS = ['display-metrics-changed', 'display-added', 'display-removed']

function setup() {
  let workArea: Rectangle = { x: 0, y: 25, width: 1920, height: 1055 }
  const covered: Rectangle[] = []
  let closed = 0
  const screen = Object.assign(new EventEmitter(), { getPrimaryDisplay: () => ({ workArea }) })
  const win = Object.assign(new EventEmitter(), {
    setBounds: (bounds: Rectangle) => covered.push(bounds)
  })
  manageOnboardingWindow(
    win as unknown as BrowserWindow,
    screen as unknown as Screen,
    () => (closed += 1)
  )
  return {
    win,
    screen,
    covered,
    closedCount: () => closed,
    setWorkArea: (next: Rectangle) => (workArea = next)
  }
}

test('표시한 뒤 주 모니터 작업 영역에 다시 맞춘다', () => {
  const { win, covered } = setup()
  win.emit('show')
  assert.deepEqual(covered, [{ x: 0, y: 25, width: 1920, height: 1055 }])
})

test('배율이나 모니터 구성이 바뀌면 새 작업 영역을 덮는다', () => {
  const { screen, covered, setWorkArea } = setup()
  const areas = [
    { x: 0, y: 0, width: 1280, height: 680 },
    { x: 0, y: 0, width: 2560, height: 1400 },
    { x: -1440, y: -100, width: 1440, height: 900 }
  ]
  DISPLAY_EVENTS.forEach((event, index) => {
    setWorkArea(areas[index]!)
    screen.emit(event)
  })
  assert.deepEqual(covered, areas)
})

test('닫히면 한 번 알리고 화면 변경을 더 듣지 않는다', () => {
  const { win, screen, covered, closedCount } = setup()
  win.emit('closed')
  assert.equal(closedCount(), 1)
  for (const event of DISPLAY_EVENTS) {
    assert.equal(screen.listenerCount(event), 0)
    screen.emit(event)
  }
  assert.deepEqual(covered, [])
})
