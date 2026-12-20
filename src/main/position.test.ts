import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clampToWorkArea, fitSize, positionBeside, type Rect } from './position.ts'

const size = { width: 280, height: 360 }
const primary = { x: 0, y: 25, width: 1920, height: 1055 }
const left = { x: -1440, y: -100, width: 1440, height: 900 }

test('작업 영역 안의 위치는 그대로 둔다', () => {
  assert.deepEqual(clampToWorkArea({ x: 100, y: 200, ...size }, primary), { x: 100, y: 200 })
  assert.deepEqual(clampToWorkArea({ x: -1000, y: -50, ...size }, left), { x: -1000, y: -50 })
})

test('가장자리에 걸치거나 벗어난 위치는 창 전체가 보이게 옮긴다', () => {
  assert.deepEqual(clampToWorkArea({ x: 1919, y: 1079, ...size }, primary), { x: 1640, y: 720 })
  assert.deepEqual(clampToWorkArea({ x: -279, y: -300, ...size }, primary), { x: 0, y: 25 })
})

test('음수 좌표 보조 모니터에서도 그 모니터 안으로 옮긴다', () => {
  assert.deepEqual(clampToWorkArea({ x: -1700, y: -400, ...size }, left), { x: -1440, y: -100 })
  assert.deepEqual(clampToWorkArea({ x: -10, y: 790, ...size }, left), { x: -280, y: 440 })
})

test('작업 영역이 창보다 작으면 왼쪽 위를 맞춘다', () => {
  const tiny = { x: 10, y: 20, width: 200, height: 200 }
  assert.deepEqual(clampToWorkArea({ x: 500, y: 500, ...size }, tiny), { x: 10, y: 20 })
})

const editor = { width: 960, height: 720 }
const overlaps = (widget: Rect, { x, y }: { x: number; y: number }): boolean =>
  x < widget.x + widget.width &&
  widget.x < x + editor.width &&
  y < widget.y + widget.height &&
  widget.y < y + editor.height

test('편집 창은 위젯 옆의 넓은 쪽에 간격을 두고 세로 중심을 맞춘다', () => {
  assert.deepEqual(positionBeside({ x: 100, y: 400, ...size }, editor, primary), { x: 396, y: 220 })
  assert.deepEqual(positionBeside({ x: 1600, y: 400, ...size }, editor, primary), { x: 624, y: 220 })
})

test('위젯이 구석에 있어도 편집 창 전체가 작업 영역 안에 있고 위젯과 겹치지 않는다', () => {
  for (const workArea of [primary, left]) {
    const right = workArea.x + workArea.width - size.width
    const bottom = workArea.y + workArea.height - size.height
    for (const x of [workArea.x, right]) {
      for (const y of [workArea.y, bottom]) {
        const widget = { x, y, ...size }
        const position = positionBeside(widget, editor, workArea)
        assert.deepEqual(clampToWorkArea({ ...position, ...editor }, workArea), position)
        assert.ok(!overlaps(widget, position))
      }
    }
  }
})

test('옆자리가 모자라면 넓은 쪽 끝에 맞추고 겹침을 허용한다', () => {
  const widget = { x: 900, y: 400, ...size }
  const position = positionBeside(widget, editor, primary)
  assert.deepEqual(position, { x: 0, y: 220 })
  assert.ok(overlaps(widget, position))
  // 간격까지 딱 들어가면 겹치지 않고, 1px이라도 모자라면 작업 영역을 우선한다.
  assert.equal(positionBeside({ ...widget, x: 976 }, editor, primary).x, 0)
  assert.equal(positionBeside({ ...widget, x: 664 }, editor, primary).x, 960)
  const tiny = { x: 10, y: 20, width: 800, height: 600 }
  assert.deepEqual(positionBeside({ x: 10, y: 20, ...size }, editor, tiny), { x: 10, y: 20 })
})

test('작업 영역이 편집 창보다 작으면 넘치는 쪽만 줄여 창 전체가 들어간다', () => {
  const cases = [
    [{ width: 1920, height: 1040 }, editor],
    [{ width: 1092, height: 576 }, { width: 960, height: 576 }],
    [{ width: 800, height: 1240 }, { width: 800, height: 720 }],
    [{ width: 900, height: 600 }, { width: 900, height: 600 }],
    // 평소 최소 크기(720×560)보다 작은 화면: 1366×768을 배율 150%로 쓸 때
    [{ width: 910, height: 472 }, { width: 910, height: 472 }]
  ] as const
  for (const [area, expected] of cases) {
    const fitted = fitSize(editor, area)
    assert.deepEqual(fitted, expected)
    for (const origin of [{ x: 0, y: 0 }, { x: -1440, y: 25 }]) {
      const workArea = { ...origin, ...area }
      for (const x of [origin.x, origin.x + area.width - size.width]) {
        const widget = { x, y: origin.y + area.height - size.height, ...size }
        const position = positionBeside(widget, fitted, workArea)
        assert.ok(position.x >= origin.x && position.x + fitted.width <= origin.x + area.width)
        assert.ok(position.y >= origin.y && position.y + fitted.height <= origin.y + area.height)
      }
    }
  }
})
