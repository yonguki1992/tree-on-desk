import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSnowflakes, SNOWFLAKE_COUNT } from './snow.ts'

const sequence = (...values: number[]) => {
  let index = 0
  return () => values[index++ % values.length]!
}

test('눈송이는 캔버스 안에서 시작하고 처음부터 화면 곳곳에 흩어져 있다', () => {
  for (const theme of ['pixel', 'vector'] as const) {
    for (const random of [() => 0, () => 0.999, sequence(0.1, 0.7, 0.3, 0.9, 0.5, 0.2)]) {
      const flakes = createSnowflakes(theme, SNOWFLAKE_COUNT, random)
      assert.equal(flakes.length, SNOWFLAKE_COUNT)
      for (const { x, size, duration, delay, sway, opacity } of flakes) {
        assert.ok(x >= 0 && x + size <= 140, `${theme} x=${x} size=${size}`)
        assert.ok(size > 0 && size <= 3)
        assert.ok(duration >= 7 && duration <= 13)
        assert.ok(delay <= 0 && delay > -duration)
        assert.ok(Math.abs(sway) <= 6)
        assert.ok(opacity >= 0.65 && opacity <= 1)
      }
    }
  }
})

test('픽셀 테마의 눈송이는 캔버스 1px 격자에 맞춘다', () => {
  const flakes = createSnowflakes('pixel', 50, sequence(0.13, 0.58, 0.91, 0.27, 0.44, 0.76, 0.05))
  for (const { x, size, sway } of flakes) {
    assert.ok([x, size, sway].every(Number.isInteger), JSON.stringify({ x, size, sway }))
  }
  assert.deepEqual(new Set(flakes.map(({ size }) => size)), new Set([1, 2]))
  assert.ok(createSnowflakes('vector', 50).some(({ size }) => !Number.isInteger(size)))
})
