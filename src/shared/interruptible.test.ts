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
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) {
    for (const settle of ['resolve', 'reject'] as const) {
      const target = new EventTarget()
      const pending = deferred()
      const result = unlessInterrupted(target, pending.promise)
      target.dispatchEvent(new Event(type))
      assert.equal(await result, null)
      pending[settle]('늦은 결과')
    }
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
