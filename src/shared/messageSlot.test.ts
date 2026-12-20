import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMessageSlot } from './messageSlot.ts'

function setup() {
  let message: string | null = null
  const slot = createMessageSlot<string>((next) => (message = next))
  return { slot, message: () => message }
}

test('기다린 요청의 안내를 띄우고 지울 수 있다', () => {
  const { slot, message } = setup()
  slot.begin().show('저장했습니다.')
  assert.equal(message(), '저장했습니다.')
  slot.show(null)
  assert.equal(message(), null)
})

test('화면을 떠나며 지우면 그 전에 시작한 요청은 돌아온 뒤에 끝나도 안내를 남기지 않는다', () => {
  const { slot, message } = setup()
  const request = slot.begin()
  slot.show(null)
  assert.equal(request.isLatest(), false)
  request.show('저장하지 못했습니다.')
  assert.equal(message(), null)
})

test('끝난 순서와 관계없이 나중에 시작한 요청의 안내만 남는다', () => {
  for (const order of [
    ['first', 'second'],
    ['second', 'first']
  ] as const) {
    const { slot, message } = setup()
    const requests = { first: slot.begin(), second: slot.begin() }
    for (const name of order) requests[name].show(name)
    assert.equal(message(), 'second')
  }
})

test('나중 요청이 아직 끝나지 않았어도 이전 요청의 안내를 띄우지 않는다', () => {
  const { slot, message } = setup()
  const first = slot.begin()
  slot.begin()
  first.show('복사했습니다.')
  assert.equal(message(), null)
})

test('요청을 기다리는 동안 바로 띄운 안내를 늦은 결과가 덮지 않는다', () => {
  const { slot, message } = setup()
  const copy = slot.begin()
  slot.show('불러왔습니다.')
  copy.show('클립보드를 쓸 수 없습니다.')
  assert.equal(message(), '불러왔습니다.')
})
