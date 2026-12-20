import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  isInsideTree,
  isSameLayout,
  moveBy,
  placeOnTop,
  removeOrnament,
  toTreePoint,
  withUniqueIds
} from './ornamentEdit.ts'
import { CANVAS, ornamentBox } from './ornaments.ts'
import type { PlacedOrnament } from './types.ts'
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

test('이동은 포인터가 움직인 거리만 반영하고 다른 값은 유지한다', () => {
  const canvas = { width: 280, height: 360 }
  const origin = { ...place('a', 0.25, 0.5), scale: 1.3 }
  // 2배로 표시한 트리에서 기준 사각형은 216×288이다.
  const moved = moveBy(origin, { x: 103, y: 207 }, { x: 103 + 108, y: 207 - 72 }, canvas)
  near(moved.x, 0.75)
  near(moved.y, 0.25)
  assert.deepEqual({ ...moved, x: 0, y: 0 }, { ...origin, x: 0, y: 0 })
  assert.equal(origin.x, 0.25)
})

test('경계 0과 1은 안쪽이고, 경계를 따라 옮겨도 밖으로 판정하지 않는다', () => {
  for (const [x, y] of [[0, 0], [1, 1], [0, 1], [1, 0]]) assert.ok(isInsideTree({ x, y }))
  for (const [x, y] of [[-1e-9, 0.5], [1 + 1e-9, 0.5], [0.5, -0.1], [0.5, 1.1], [NaN, 0.5]]) {
    assert.ok(!isInsideTree({ x, y }))
  }
  const canvas = { width: 434, height: 558 }
  for (let y = 0; y < 200; y += 7) {
    const moved = moveBy(place('a', 1, 0.5), { x: 371.3, y: 200 }, { x: 371.3, y: 200 + y }, canvas)
    assert.equal(moved.x, 1)
    assert.ok(isInsideTree(moved) && isPlacedOrnament(moved))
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
