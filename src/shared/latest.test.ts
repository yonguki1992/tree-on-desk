import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLatest } from './latest.ts'

test('더 새로운 작업을 시작하기 전까지만 최신이다', () => {
  const start = createLatest()
  const first = start()
  assert.ok(first())
  assert.ok(first())
  const second = start()
  assert.equal(first(), false)
  assert.ok(second())
})

test('서로 다른 대상의 작업은 영향을 주지 않는다', () => {
  const title = createLatest()
  const name = createLatest()
  const savedTitle = title()
  const savedName = name()
  title()
  assert.equal(savedTitle(), false)
  assert.ok(savedName())
})
