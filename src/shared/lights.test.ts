import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ALL_LIGHTS_ON, nextLightDelay, nextLightFrame } from './lights.ts'

test('무작위 점멸은 같은 조합을 반복하지 않고 네 조합을 모두 쓴다', () => {
  const seen = new Set([JSON.stringify(ALL_LIGHTS_ON)])
  const queue = [ALL_LIGHTS_ON]
  for (const current of queue) {
    for (const value of [0, 0.34, 0.67, 0.999]) {
      const next = nextLightFrame(current, () => value)
      assert.notDeepEqual(next, current)
      if (!seen.has(JSON.stringify(next))) queue.push(next)
      seen.add(JSON.stringify(next))
    }
  }
  assert.equal(seen.size, 4)
})

test('전환 간격은 300~900ms 안에서 달라진다', () => {
  assert.equal(nextLightDelay(() => 0), 300)
  assert.equal(nextLightDelay(() => 0.5), 600)
  assert.ok(nextLightDelay(() => 0.999) < 900)
})
