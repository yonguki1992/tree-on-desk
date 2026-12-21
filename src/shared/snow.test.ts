import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSnowflakes, pixelSteps, SNOWFLAKE_COUNT } from './snow.ts'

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

/** CSS steps(n)(jump-end)로 from에서 to까지 나눈 위치들 */
const stepped = (from: number, to: number, steps: number): number[] =>
  Array.from({ length: steps + 1 }, (_, index) => from + ((to - from) * index) / steps)

test('픽셀 눈송이는 애니메이션 중간에도 캔버스 1px 격자 위에 있고 한 단계에 1px씩 움직인다', () => {
  const flakes = createSnowflakes('pixel', 200, sequence(0.13, 0.58, 0.91, 0.27, 0.44, 0.76, 0.05, 0.99, 0))
  // 흔들림이 없거나 가장 큰 경우도 넣는다.
  for (const sway of [0, -6, 6]) flakes.push({ ...flakes[0]!, sway })
  for (const flake of flakes) {
    const steps = pixelSteps(flake)
    assert.ok(Number.isInteger(steps.fall) && Number.isInteger(steps.sway) && steps.sway >= 1)
    // global.css의 snowfall-pixel(-size → 180), snowsway-pixel(0 → sway → 0)과 같은 구간이다.
    const fall = stepped(-flake.size, 180, steps.fall)
    const sway = [...stepped(0, flake.sway, steps.sway), ...stepped(flake.sway, 0, steps.sway)]
    for (const positions of [fall, sway]) {
      assert.ok(positions.every(Number.isInteger), JSON.stringify(flake))
      for (let index = 1; index < positions.length; index += 1) {
        assert.ok(Math.abs(positions[index]! - positions[index - 1]!) <= 1, JSON.stringify(flake))
      }
    }
  }
})
