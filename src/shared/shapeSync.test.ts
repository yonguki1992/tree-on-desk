import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Box } from './ornaments.ts'
import { createShapeSync } from './shapeSync.ts'

const A: Box[] = [{ x: 1, y: 1, width: 1, height: 1 }]
const B: Box[] = [{ x: 2, y: 2, width: 2, height: 2 }]
const WHOLE: Box[] = [{ x: 0, y: 0, width: 280, height: 360 }]
const settle = () => new Promise((resolve) => setImmediate(resolve))

function setup() {
  const view = { width: 280, height: 360, scale: 1 }
  const sent: { key: string; rects: Box[] }[] = []
  const errors: unknown[] = []
  const jobs: { resolve: (rects: Box[]) => void; reject: (error: Error) => void }[] = []
  const sync = createShapeSync<string>({
    getView: () => ({ ...view }),
    compute: () => new Promise((resolve, reject) => jobs.push({ resolve, reject })),
    send: (key, _view, rects) => sent.push({ key, rects }),
    onError: (error) => errors.push(error)
  })
  return { view, sent, errors, jobs, sync }
}

test('그림이 바뀌면 크기가 같아도 이전 모양을 다시 보내지 않는다', async () => {
  const { sync, jobs, sent, errors } = setup()
  sync.setSource('pixel', 'pixel')
  jobs[0]!.resolve(A)
  await settle()
  assert.deepEqual(sent.map((s) => s.rects), [WHOLE, A])
  assert.deepEqual(sync.rects(), A)

  sync.setSource('vector', 'vector')
  sync.refresh()
  assert.equal(sync.rects(), null)
  assert.deepEqual(sent.slice(2), [{ key: 'vector', rects: WHOLE }])

  // 계산에 실패하면 창 전체로 남고, 다음 갱신에서 다시 계산한다.
  jobs[1]!.reject(new Error('계산 오류'))
  await settle()
  assert.equal(errors.length, 1)
  assert.equal(sync.rects(), null)
  sync.refresh()
  assert.equal(jobs.length, 3)
  jobs[2]!.resolve(B)
  await settle()
  assert.deepEqual(sent.slice(3), [{ key: 'vector', rects: WHOLE }, { key: 'vector', rects: B }])
})

test('늦게 끝난 이전 계산은 버린다', async () => {
  const { sync, jobs, sent } = setup()
  sync.setSource('pixel', 'pixel')
  sync.setSource('vector', 'vector')
  jobs[1]!.resolve(B)
  jobs[0]!.resolve(A)
  await settle()
  assert.deepEqual(sync.rects(), B)
  assert.ok(sent.every((s) => s.rects !== A))
})

test('표시 영역이나 배율이 바뀌면 다시 계산하고 그대로면 같은 모양을 다시 보낸다', async () => {
  const { sync, jobs, sent, view } = setup()
  sync.setSource('pixel', 'pixel')
  jobs[0]!.resolve(A)
  await settle()
  sync.refresh()
  assert.equal(jobs.length, 1)
  assert.deepEqual(sent.at(-1)!.rects, A)
  for (const change of [{ width: 281 }, { scale: 1.25 }]) {
    Object.assign(view, change)
    const count: number = jobs.length
    sync.refresh()
    assert.equal(jobs.length, count + 1)
    assert.equal(sync.rects(), null)
  }
})

test('휠을 굴리는 동안에는 보내지 않고 끝나면 마지막 그림으로 맞춘다', async () => {
  const { sync, jobs, sent } = setup()
  sync.setSource('280', '280')
  sync.hold(true)
  jobs[0]!.resolve(A)
  sync.setSource('294', '294')
  sync.setSource('308', '308')
  await settle()
  assert.equal(jobs.length, 1)
  assert.deepEqual(sent.map((s) => s.key), ['280'])
  sync.hold(false)
  jobs[1]!.resolve(B)
  await settle()
  assert.deepEqual(sent.slice(1), [{ key: '308', rects: WHOLE }, { key: '308', rects: B }])
})
