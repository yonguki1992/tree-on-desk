import assert from 'node:assert/strict'
import { test } from 'node:test'
import { unlessInterrupted } from './interruptible.ts'

function deferred() {
  let resolve!: (value: string) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<string>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}

test('입력이 없으면 결과와 오류를 그대로 전한다', async () => {
  const target = new EventTarget()
  assert.equal(await unlessInterrupted(target, Promise.resolve('JSON')), 'JSON')
  await assert.rejects(unlessInterrupted(target, Promise.reject(new Error('실패'))), /실패/)
})

test('기다리는 동안 입력이 있으면 늦은 결과와 오류를 버린다', async () => {
  for (const type of ['pointerup', 'pointercancel', 'click', 'keydown']) {
    for (const settle of ['resolve', 'reject'] as const) {
      const target = new EventTarget()
      const pending = deferred()
      const result = unlessInterrupted(target, pending.promise)
      target.dispatchEvent(new Event(type))
      pending[settle]('늦은 결과')
      assert.equal(await result, null)
    }
  }
})

test('누르는 동안 온 결과는 버리고, 취소는 클릭 처리가 끝난 뒤에 알린다', async () => {
  for (const settle of ['resolve', 'reject'] as const) {
    const target = new EventTarget()
    const pending = deferred()
    const events: string[] = []
    const result = unlessInterrupted(target, pending.promise).then((value) => {
      events.push('취소')
      return value
    })
    target.addEventListener('click', () => events.push('클릭'))
    target.dispatchEvent(new Event('pointerdown'))
    pending[settle]('늦은 결과')
    await new Promise((resolve) => setTimeout(resolve, 5))
    assert.deepEqual(events, [])
    target.dispatchEvent(new Event('pointerup'))
    await Promise.resolve()
    target.dispatchEvent(new Event('click'))
    assert.equal(await result, null)
    assert.deepEqual(events, ['클릭', '취소'])
  }
})

test('앞선 요청은 새 요청의 입력으로 취소되고 새 요청만 반영된다', async () => {
  const target = new EventTarget()
  const first = deferred()
  const second = deferred()
  const results = [unlessInterrupted(target, first.promise)]
  target.dispatchEvent(new Event('click'))
  results.push(unlessInterrupted(target, second.promise))
  second.resolve('둘째')
  first.resolve('첫째')
  assert.deepEqual(await Promise.all(results), [null, '둘째'])
})
