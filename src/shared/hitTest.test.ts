import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isOpaqueAt } from './hitTest.ts'

test('불투명한 칸만 맞고 투명·범위 밖은 통과시킨다', () => {
  const mask = new Uint8ClampedArray(140 * 180 * 4)
  const paint = (column: number, row: number, alpha: number) => {
    mask[(row * 140 + column) * 4 + 3] = alpha
  }
  paint(70, 90, 255)
  paint(139, 179, 255)
  paint(10, 10, 127)
  assert.equal(isOpaqueAt(mask, 0.5, 0.5), true)
  assert.equal(isOpaqueAt(mask, 69.9 / 140, 0.5), false)
  assert.equal(isOpaqueAt(mask, 10.5 / 140, 10.5 / 180), false)
  assert.equal(isOpaqueAt(mask, 0.9999, 0.9999), true)
  for (const [x, y] of [[1, 0.9999], [0.9999, 1], [-0.001, 0.5], [Number.NaN, 0.5]] as const) {
    assert.equal(isOpaqueAt(mask, x, y), false)
  }
})
