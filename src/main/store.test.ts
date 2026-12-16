import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { DEFAULT_WIDGET_STATE } from '../shared/widgetState.ts'
import { createWidgetStore, setAsideBrokenFile } from './store.ts'

const star = { instanceId: 'i-1', ornamentId: 'star_gold', x: 0, y: 1 }
const preset = { id: 'p-1', name: '기본', ornaments: [star] }

/** JSON 파일처럼 직렬화해 보관하는 저장소 */
function fakeStorage(initial: unknown = {}) {
  let text = JSON.stringify(initial)
  return {
    get store() {
      return JSON.parse(text) as Record<string, unknown>
    },
    set store(value) {
      text = JSON.stringify(value)
    }
  }
}

test('저장된 값이 없으면 기본값으로 시작한다', () => {
  assert.deepEqual(createWidgetStore(fakeStorage(), () => {}).get(), DEFAULT_WIDGET_STATE)
})

test('모든 필드를 연속으로 바꿔도 유실 없이 다시 열 때 복원한다', () => {
  const storage = fakeStorage()
  const seen: unknown[] = []
  const store = createWidgetStore(storage, (state) => seen.push(state))
  const expected = {
    theme: 'vector',
    lightMode: 'blinking',
    size: 'lg',
    alwaysOnTop: true,
    locked: true,
    hasSeenOnboarding: true,
    position: { x: -120, y: 40 },
    ornaments: [star, { ...star, instanceId: 'i-2', scale: 1.5 }],
    customPresets: [preset]
  }
  for (const [key, value] of Object.entries(expected)) store.update({ [key]: value })
  assert.deepEqual(store.get(), expected)
  assert.equal(seen.length, Object.keys(expected).length)
  assert.deepEqual(seen.at(-1), expected)
  assert.deepEqual(createWidgetStore(storage, () => {}).get(), expected)
  assert.deepEqual(DEFAULT_WIDGET_STATE.ornaments, [])
})

test('잘못된 변경은 전체를 거부하고 상태·저장·알림을 건드리지 않는다', () => {
  const storage = fakeStorage()
  const store = createWidgetStore(storage, () => assert.fail('알림이 없어야 한다'))
  const bad: unknown[] = [
    null,
    [],
    { theme: 'neon' },
    { locked: 'yes' },
    { unknown: 1 },
    { theme: undefined },
    { theme: 'vector', size: 'xl' },
    { position: { x: Number.NaN, y: 0 } },
    { ornaments: [{ ...star, x: 1.01 }] },
    { ornaments: [{ ...star, y: -0.01 }] },
    { ornaments: [{ ...star, scale: 0 }] },
    { customPresets: [{ ...preset, ornaments: [{}] }] },
    JSON.parse('{"__proto__": 1}')
  ]
  for (const patch of bad) assert.throws(() => store.update(patch), TypeError, JSON.stringify(patch))
  assert.deepEqual(store.get(), DEFAULT_WIDGET_STATE)
  assert.deepEqual(storage.store, {})
})

test('손상된 필드만 기본값으로 두고 유효한 값과 항목은 살린다', () => {
  const storage = fakeStorage({
    theme: 'vector',
    size: 'huge',
    ornaments: [star, { ...star, x: 9 }],
    customPresets: 'broken',
    legacy: true
  })
  assert.deepEqual(createWidgetStore(storage, () => {}).get(), {
    ...DEFAULT_WIDGET_STATE,
    theme: 'vector',
    ornaments: [star]
  })
})

test('프리셋 안의 잘못된 장식만 버리고 다시 저장한 뒤에도 프리셋을 유지한다', () => {
  const storage = fakeStorage({
    customPresets: [
      { ...preset, ornaments: [star, { ...star, instanceId: 'i-2', x: 9 }, null] },
      { ...preset, id: '' },
      { id: 'p-2', name: '장식 없음' },
      null
    ]
  })
  const store = createWidgetStore(storage, () => {})
  assert.deepEqual(store.get().customPresets, [preset])
  store.update({ theme: 'vector' })
  assert.deepEqual(createWidgetStore(storage, () => {}).get().customPresets, [preset])
})

test('읽을 수 없는 저장 파일만 원본 그대로 옮겨 둔다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tree-store-'))
  const path = join(dir, 'config.json')
  try {
    setAsideBrokenFile(path)
    assert.deepEqual(readdirSync(dir), [])

    writeFileSync(path, '{"theme":"vector"}')
    setAsideBrokenFile(path)
    assert.deepEqual(readdirSync(dir), ['config.json'])

    for (const broken of ['{"theme": "vec', '', '[]']) {
      writeFileSync(path, broken)
      setAsideBrokenFile(path)
      const [name, ...rest] = readdirSync(dir)
      assert.deepEqual(rest, [])
      assert.match(name!, /^config\.json\.broken-\d+$/)
      assert.equal(readFileSync(join(dir, name!), 'utf8'), broken)
      rmSync(join(dir, name!))
    }
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test('저장에 실패하면 이전 상태를 유지하고 알리지 않는다', () => {
  const storage = {
    get store() {
      return {}
    },
    set store(_value: Record<string, unknown>) {
      throw new Error('디스크 오류')
    }
  }
  const store = createWidgetStore(storage, () => assert.fail('알림이 없어야 한다'))
  assert.throws(() => store.update({ theme: 'vector' }), /디스크 오류/)
  assert.equal(store.get().theme, 'pixel')
})
