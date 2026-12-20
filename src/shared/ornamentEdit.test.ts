import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  dragTo,
  grabOffset,
  isInsideTree,
  isSameLayout,
  placeOnTop,
  removeOrnament,
  toTreePoint,
  withUniqueIds
} from './ornamentEdit.ts'
import { type Box, CANVAS, ornamentBox, TREE_RECT } from './ornaments.ts'
import type { PlacedOrnament, Point } from './types.ts'
import { isPlacedOrnament } from './widgetState.ts'

const place = (instanceId: string, x = 0.5, y = 0.5): PlacedOrnament => ({
  instanceId,
  ornamentId: 'ball_red',
  x,
  y
})
const near = (actual: number, expected: number): void =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`)

test('화면 좌표와 장식이 그려지는 위치가 서로 맞는다', () => {
  for (const width of [280, 434, 560]) {
    const canvas = { x: 37, y: 11, width, height: (width * 9) / 7 }
    const scale = width / CANVAS.width
    for (const [x, y] of [[0, 0], [1, 1], [0.5, 0.02], [0.36, 0.83]] as const) {
      const box = ornamentBox(place('a', x, y), 'vector')!
      const point = toTreePoint(
        {
          x: canvas.x + (box.x + box.width / 2) * scale,
          y: canvas.y + (box.y + box.height / 2) * scale
        },
        canvas
      )
      near(point.x, x)
      near(point.y, y)
    }
  }
})

/** 화면에서 상대 좌표 (x, y)가 있는 지점 */
const screenPoint = (x: number, y: number, canvas: Box): Point => ({
  x: canvas.x + ((TREE_RECT.x + x * TREE_RECT.width) * canvas.width) / CANVAS.width,
  y: canvas.y + ((TREE_RECT.y + y * TREE_RECT.height) * canvas.height) / CANVAS.height
})
const canvasOf = (width: number, x = 32, y = 24): Box => ({ x, y, width, height: (width * 9) / 7 })
const widths = Array.from({ length: 41 }, (_, i) => 280 + i * 14)
const corners = [[0, 0], [1, 0], [0, 1], [1, 1]] as const
const CENTERED = { x: 0, y: 0 }

test('이동은 잡은 지점과 중심의 간격과 다른 값을 유지한다', () => {
  const canvas = canvasOf(280)
  const origin = { ...place('a', 0.25, 0.5), scale: 1.3 }
  const offset = grabOffset(origin, { x: 103, y: 207 }, canvas)
  // 2배로 표시한 트리에서 기준 사각형은 216×288이다.
  const moved = dragTo(origin, offset, { x: 103 + 108, y: 207 - 72 }, canvas)
  near(moved.x, 0.75)
  near(moved.y, 0.25)
  assert.deepEqual({ ...moved, x: 0, y: 0 }, { ...origin, x: 0, y: 0 })
  assert.equal(origin.x, 0.25)
})

test('경계 0과 1은 안쪽이다', () => {
  for (const [x, y] of corners) assert.ok(isInsideTree({ x, y }))
  for (const [x, y] of [[-1e-9, 0.5], [1 + 1e-9, 0.5], [0.5, -0.1], [0.5, 1.1], [NaN, 0.5]]) {
    assert.ok(!isInsideTree({ x, y }))
  }
})

test('새 장식과 기존 장식을 네 모서리에 놓으면 정확히 0·1로 저장한다', () => {
  for (const width of widths) {
    for (const canvas of [canvasOf(width), canvasOf(width, 33.5, 16.25)]) {
      for (const [x, y] of corners) {
        const target = screenPoint(x, y, canvas)
        const origin = place('a', 0.37, 0.61)
        const grab = screenPoint(0.4, 0.59, canvas)
        const offset = grabOffset(origin, grab, canvas)
        const center = screenPoint(origin.x, origin.y, canvas)
        const pointer = { x: target.x + grab.x - center.x, y: target.y + grab.y - center.y }
        for (const moved of [
          dragTo(origin, CENTERED, target, canvas),
          dragTo(origin, offset, pointer, canvas)
        ]) {
          assert.deepEqual([moved.x, moved.y], [x, y], `${width}`)
          assert.ok(isInsideTree(moved) && isPlacedOrnament(moved))
        }
      }
    }
  }
})

test('계산 오차보다 크게 벗어나면 밖으로 판정하고 좌표를 당기지 않는다', () => {
  const canvas = canvasOf(420)
  for (const [x, y] of corners) {
    const edge = screenPoint(x, y, canvas)
    const outside = { x: edge.x + (x ? 0.01 : -0.01), y: edge.y }
    assert.ok(!isInsideTree(dragTo(place('a'), CENTERED, outside, canvas)))
  }
})

test('경계를 따라 옮겨도 밖으로 판정하지 않는다', () => {
  for (const width of widths) {
    const canvas = canvasOf(width)
    const offset = grabOffset(place('a', 1, 0.2), { x: 371.3, y: 200 }, canvas)
    for (let y = 0; y < 100; y += 7) {
      assert.equal(dragTo(place('a', 1, 0.2), offset, { x: 371.3, y: 200 + y }, canvas).x, 1)
    }
  }
})

test('끄는 중에 트리의 크기나 위치가 바뀌어도 지금 보이는 곳에 놓인다', () => {
  const before = canvasOf(420)
  for (const after of [canvasOf(280), canvasOf(420, 90, 60), canvasOf(560, 5, 7)]) {
    const target = screenPoint(0.5, 0.5, after)
    const created = dragTo(place('a', 2.1, -0.2), CENTERED, target, after)
    near(created.x, 0.5)
    near(created.y, 0.5)
    // 장식의 같은 지점을 잡고 있으므로 새 크기에서 그 지점이 포인터 아래에 있어야 한다.
    const origin = place('a', 0.3, 0.7)
    const offset = grabOffset(origin, screenPoint(0.32, 0.69, before), before)
    const moved = dragTo(origin, offset, screenPoint(0.52, 0.49, after), after)
    near(moved.x, 0.5)
    near(moved.y, 0.5)
  }
})

test('같은 장식을 두 번 놓아도 따로 옮기고 지우며, 옮긴 것이 맨 위로 온다', () => {
  const before = [place('a'), place('b'), place('c')]
  const moved = placeOnTop(before, place('a', 0.1, 0.2))
  assert.deepEqual(moved, [place('b'), place('c'), place('a', 0.1, 0.2)])
  assert.deepEqual(placeOnTop(before, place('d')).map(({ instanceId }) => instanceId), ['a', 'b', 'c', 'd'])
  assert.deepEqual(removeOrnament(before, 'b'), [place('a'), place('c')])
  assert.deepEqual(removeOrnament(before, 'none'), before)
  assert.equal(before.length, 3)
})

test('좌표나 겹침 순서가 다르면 다른 배치로 본다', () => {
  assert.ok(isSameLayout([place('a'), place('b')], [place('a'), place('b')]))
  assert.ok(!isSameLayout([place('a'), place('b')], [place('b'), place('a')]))
  assert.ok(!isSameLayout([place('a')], [place('a', 0.6)]))
})

test('겹친 instanceId는 뒤의 것만 바꾸고 결과가 항상 같다', () => {
  const saved = [place('a', 0.1), place('a#2', 0.2), place('a', 0.3), place('a', 0.4), place('b')]
  const fixed = withUniqueIds(saved)
  assert.deepEqual(fixed.map(({ instanceId }) => instanceId), ['a', 'a#2', 'a#3', 'a#4', 'b'])
  assert.deepEqual(fixed.map(({ x }) => x), saved.map(({ x }) => x))
  assert.deepEqual(withUniqueIds(saved), fixed)
  assert.deepEqual(withUniqueIds(fixed), fixed)
})
