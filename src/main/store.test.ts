import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { DEFAULT_WIDGET_STATE, WIDGET_SIZE_PRESETS, widgetHeight } from '../shared/widgetState.ts'
import { createWidgetStore, preserveSavedFile } from './store.ts'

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
    lightMode: 'blink_all',
    lightColor: 'multicolor',
    snowfall: true,
    treeSnow: true,
    width: 434,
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
    { theme: 'vector', width: 574 },
    { width: 126 },
    { width: 574 },
    { width: 281 },
    { width: 287 },
    { width: '280' },
    { width: Number.NaN },
    { size: 'md' },
    { lightMode: 'blinking' },
    { lightColor: 'neon' },
    { snowfall: 'true' },
    { snowfall: 1 },
    { treeSnow: null },
    { snowfall: true, treeSnow: 'no' },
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
    lightColor: 'neon',
    snowfall: 'yes',
    treeSnow: true,
    width: 300,
    ornaments: [star, { ...star, x: 9 }],
    customPresets: 'broken',
    legacy: true
  })
  assert.deepEqual(createWidgetStore(storage, () => {}).get(), {
    ...DEFAULT_WIDGET_STATE,
    theme: 'vector',
    treeSnow: true,
    ornaments: [star]
  })
})

test('이전 버전의 저장 파일을 다른 값 유실 없이 현재 계약으로 옮긴다', () => {
  const legacy = {
    theme: 'vector',
    lightMode: 'blinking',
    alwaysOnTop: true,
    locked: true,
    hasSeenOnboarding: true,
    position: { x: 10, y: 20 },
    ornaments: [star],
    customPresets: [preset]
  }
  for (const [size, width] of [['sm', 280], ['md', 420], ['lg', 560]] as const) {
    const storage = fakeStorage({ ...legacy, size })
    const store = createWidgetStore(storage, () => {})
    // 눈 효과가 없던 버전의 파일은 둘 다 끈 상태로 연다.
    const expected = {
      ...legacy,
      lightMode: 'blink_random',
      lightColor: 'multicolor',
      snowfall: false,
      treeSnow: false,
      width
    }
    assert.deepEqual(store.get(), expected)
    store.update({ lightColor: 'warm' })
    assert.deepEqual(storage.store, { ...expected, lightColor: 'warm' })
  }
})

test('유효한 width가 레거시 size보다 우선하고 잘못된 width는 size로 복구한다', () => {
  const widthOf = (saved: unknown) => createWidgetStore(fakeStorage(saved), () => {}).get().width
  assert.equal(widthOf({ width: 294, size: 'lg' }), 294)
  assert.equal(widthOf({ width: 300, size: 'lg' }), 560)
  assert.equal(widthOf({ width: 300, size: 'toString' }), 140)
})

test('색상을 바꿔도 조명 모드를 유지한다', () => {
  const store = createWidgetStore(fakeStorage(), () => {})
  for (const lightMode of ['on', 'blink_all', 'blink_random', 'off']) {
    store.update({ lightMode })
    for (const lightColor of ['multicolor', 'warm']) {
      assert.equal(store.update({ lightColor }).lightMode, lightMode)
    }
  }
})

test('모든 너비 단계를 허용하고 높이는 18px씩 커지는 정수다', () => {
  const store = createWidgetStore(fakeStorage(), () => {})
  for (let step = 0; step <= 30; step++) {
    const width = 140 + step * 14
    assert.equal(store.update({ width }).width, width)
    assert.equal(widgetHeight(width), 180 + step * 18)
  }
  assert.deepEqual(WIDGET_SIZE_PRESETS, { sm: 140, md: 280, lg: 560 })
})

test('처음 실행하면 멀티컬러·항상 위·140px로 열고 저장 파일의 유효한 값은 그대로 둔다', () => {
  const initial = createWidgetStore(fakeStorage(), () => {}).get()
  assert.deepEqual([initial.lightColor, initial.alwaysOnTop, initial.width], ['multicolor', true, 140])
  const saved = { lightColor: 'warm', alwaysOnTop: false, width: 280 }
  const restored = createWidgetStore(fakeStorage(saved), () => {}).get()
  assert.deepEqual(
    [restored.lightColor, restored.alwaysOnTop, restored.width],
    ['warm', false, 280]
  )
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
    preserveSavedFile(path)
    assert.deepEqual(readdirSync(dir), [])

    writeFileSync(path, '{"theme":"vector"}')
    preserveSavedFile(path)
    assert.deepEqual(readdirSync(dir), ['config.json'])

    for (const broken of ['{"theme": "vec', '', '[]']) {
      writeFileSync(path, broken)
      preserveSavedFile(path)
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

test('개인 프리셋이 3개를 넘는 저장 파일은 원본을 한 번만 남겨 다른 값을 저장해도 복구할 수 있다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tree-store-'))
  const path = join(dir, 'config.json')
  const withPresets = (count: number): string =>
    JSON.stringify({
      customPresets: Array.from({ length: count }, (_, index) => ({ ...preset, id: `p-${index}` }))
    })
  try {
    writeFileSync(path, withPresets(3))
    preserveSavedFile(path)
    assert.deepEqual(readdirSync(dir), ['config.json'])

    const original = withPresets(4)
    writeFileSync(path, original)
    // 저장하지 않고 두 번 실행한 경우
    preserveSavedFile(path)
    preserveSavedFile(path)
    const storage = {
      get store() {
        return JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
      },
      set store(value) {
        writeFileSync(path, JSON.stringify(value))
      }
    }
    createWidgetStore(storage, () => {}).update({ theme: 'vector' })
    assert.equal((storage.store.customPresets as unknown[]).length, 3)
    preserveSavedFile(path)
    const [, backup, ...rest] = readdirSync(dir).sort()
    assert.deepEqual(rest, [])
    assert.match(backup!, /^config\.json\.presets-[0-9a-f]{12}$/)
    assert.equal(readFileSync(join(dir, backup!), 'utf8'), original)
  } finally {
    rmSync(dir, { recursive: true })
  }
})
