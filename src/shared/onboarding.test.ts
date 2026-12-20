import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clampSlide, dragOffset, slideAfterSwipe } from './onboarding.ts'

test('카드는 첫 장과 마지막 장에서 멈춘다', () => {
  assert.deepEqual([-1, 0, 1, 2, 3].map(clampSlide), [0, 0, 1, 2, 2])
})

test('충분히 끌면 끈 방향으로 한 장만 넘긴다', () => {
  assert.equal(slideAfterSwipe(0, -101, 500), 1)
  assert.equal(slideAfterSwipe(0, -2000, 500), 1)
  assert.equal(slideAfterSwipe(2, 101, 500), 1)
})

test('조금만 끌거나 끝에서 더 끌면 제자리로 돌아온다', () => {
  assert.equal(slideAfterSwipe(1, -100, 500), 1)
  assert.equal(slideAfterSwipe(1, 0, 500), 1)
  assert.equal(slideAfterSwipe(0, 400, 500), 0)
  assert.equal(slideAfterSwipe(2, -400, 500), 2)
})

test('끄는 동안 포인터를 따라가고 양 끝에서는 덜 움직인다', () => {
  assert.equal(dragOffset(1, 80), 80)
  assert.equal(dragOffset(0, -80), -80)
  assert.equal(dragOffset(0, 80), 20)
  assert.equal(dragOffset(2, -80), -20)
})
