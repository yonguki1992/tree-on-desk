import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMessageSlot } from './messageSlot.ts'

function setup() {
  let message: string | null = null
  const slot = createMessageSlot<string>((next) => (message = next))
  return { slot, message: () => message }
}

test('떠나면 안내를 지우고 돌아와서 띄운 안내는 보인다', () => {
  const { slot, message } = setup()
  slot.show('저장했습니다.')
  assert.equal(message(), '저장했습니다.')
  slot.leave()
  assert.equal(message(), null)
  slot.show('복사했습니다.')
  assert.equal(message(), '복사했습니다.')
})

test('떠나지 않았으면 기다린 요청의 안내를 띄운다', () => {
  const { slot, message } = setup()
  const request = slot.begin()
  request.show('저장했습니다.')
  assert.equal(message(), '저장했습니다.')
})

test('떠나기 전에 시작한 요청은 돌아온 뒤에 끝나도 안내를 남기지 않는다', () => {
  const { slot, message } = setup()
  const request = slot.begin()
  slot.leave()
  request.show('저장하지 못했습니다.')
  assert.equal(message(), null)

  const next = slot.begin()
  next.show('새 요청')
  request.show('늦은 요청')
  assert.equal(message(), '새 요청')
})

test('시작한 뒤 다른 안내를 띄웠거나 떠났으면 최신 요청이 아니다', () => {
  const { slot } = setup()
  const first = slot.begin()
  assert.ok(first.isLatest())
  slot.show('불러왔습니다.')
  assert.equal(first.isLatest(), false)

  const second = slot.begin()
  slot.leave()
  assert.equal(second.isLatest(), false)
  assert.ok(slot.begin().isLatest())
})
