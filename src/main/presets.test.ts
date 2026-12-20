import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PlacedOrnament, WidgetState } from '../shared/types.ts'
import { deletePreset, savePreset } from './presets.ts'
import {
  currentLayout,
  draftReducer,
  initDraft
} from '../shared/ornamentDraft.ts'
import { createWidgetStore } from './store.ts'

const star: PlacedOrnament = { instanceId: 'i-1', ornamentId: 'star_gold', x: 0, y: 1 }
const bell: PlacedOrnament = { instanceId: 'i-2', ornamentId: 'bell', x: 0.5, y: 0.5, scale: 1.5 }
const saved = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ id: `p-${index}`, name: `${index}`, ornaments: [star] }))

function setup(initial: Record<string, unknown> = {}) {
  let text = JSON.stringify(initial)
  let failing = false
  const changes: WidgetState[] = []
  const storage = {
    get store() {
      return JSON.parse(text) as Record<string, unknown>
    },
    set store(value) {
      if (failing) throw new Error('디스크 오류')
      text = JSON.stringify(value)
    }
  }
  return {
    store: createWidgetStore(storage, (state) => changes.push(state)),
    changes,
    reopen: () => createWidgetStore(storage, () => {}).get(),
    failSaving: (next: boolean) => (failing = next)
  }
}

test('개인 프리셋을 이름·배치와 함께 저장하고 다시 열어도 유지하며 위젯 배치는 그대로다', () => {
  const { store, reopen } = setup({ ornaments: [star] })
  const { customPresets, ornaments } = savePreset(store, '  우리 트리 ', [bell, star])
  assert.deepEqual(ornaments, [star])
  assert.deepEqual(customPresets, [
    { id: customPresets[0]!.id, name: '우리 트리', ornaments: [bell, star] }
  ])
  assert.deepEqual(reopen().customPresets, customPresets)
})

test('세 번째 저장은 성공하고 네 번째는 거부하며 기존 3개를 유지한다', () => {
  const { store, changes, reopen } = setup({ customPresets: saved(2) })
  savePreset(store, '셋째', [star])
  const before = store.get()
  assert.equal(before.customPresets.length, 3)
  assert.throws(() => savePreset(store, '넷째', [bell]), RangeError)
  assert.throws(() => store.update({ customPresets: saved(4) }), TypeError)
  assert.equal(store.get(), before)
  assert.equal(changes.length, 1)
  assert.deepEqual(reopen().customPresets, before.customPresets)
  deletePreset(store, 'p-0')
  savePreset(store, '넷째', [bell])
  assert.deepEqual(store.get().customPresets.map(({ name }) => name), ['1', '셋째', '넷째'])
})

test('같은 배치를 저장해도 ID는 매번 새로 만든다', () => {
  const { store } = setup()
  for (let count = 0; count < 3; count += 1) savePreset(store, '같은 이름', [star])
  assert.equal(new Set(store.get().customPresets.map(({ id }) => id)).size, 3)
})

test('빈 이름·긴 이름·잘못된 배치는 저장하지 않는다', () => {
  const { store, changes } = setup()
  for (const name of ['', '  ', '가'.repeat(31), null, 1]) {
    assert.throws(() => savePreset(store, name, [star]), TypeError)
  }
  for (const ornaments of [null, {}, [{}], Array(2), [star, , star], [{ ...star, x: 2 }], [{ ...star, scale: 0 }]]) {
    assert.throws(() => savePreset(store, '이름', ornaments), TypeError)
  }
  assert.equal(changes.length, 0)
  savePreset(store, '가'.repeat(30), [])
  assert.equal(store.get().customPresets.length, 1)
})

test('지정한 프리셋 하나만 지우고 없는 ID는 무시한다', () => {
  const { store, changes } = setup({ customPresets: saved(3) })
  for (const id of ['none', undefined, null]) deletePreset(store, id)
  assert.equal(changes.length, 0)
  deletePreset(store, 'p-1')
  assert.deepEqual(store.get().customPresets.map(({ id }) => id), ['p-0', 'p-2'])
})

test('파일에 쓰지 못하면 저장·삭제 전 프리셋을 유지한다', () => {
  const { store, failSaving, changes } = setup({ customPresets: saved(1) })
  failSaving(true)
  assert.throws(() => savePreset(store, '이름', [star]), /디스크 오류/)
  assert.throws(() => deletePreset(store, 'p-0'), /디스크 오류/)
  assert.deepEqual(store.get().customPresets, saved(1))
  assert.equal(changes.length, 0)
})

test('저장 파일의 프리셋이 3개를 넘으면 유효한 앞의 3개를, 이 앱에 없는 장식은 그대로 살린다', () => {
  const future = { ...star, ornamentId: 'future' }
  const [first, ...rest] = saved(5)
  const { store } = setup({ customPresets: [null, { ...first, ornaments: [future] }, ...rest] })
  assert.deepEqual(store.get().customPresets, [{ ...first, ornaments: [future] }, rest[0], rest[1]])
})

test('빈 슬롯이나 겹친 ID가 있는 프리셋 목록은 거부한다', () => {
  const { store, changes } = setup({ customPresets: saved(1) })
  const [first, second] = saved(2)
  for (const customPresets of [
    Array(3),
    [first, , second],
    [first, { ...second, id: first!.id }],
    [{ ...first, ornaments: Array(1) }]
  ]) {
    assert.throws(() => store.update({ customPresets }), TypeError)
  }
  assert.throws(() => store.update({ ornaments: Array(1) }), TypeError)
  assert.equal(changes.length, 0)
})

test('저장 파일의 겹친 프리셋 ID는 이름·순서를 지키며 나누고, 고른 것만 지운다', () => {
  const customPresets = ['A', 'B', 'C'].map((name) => ({ id: 'same', name, ornaments: [star] }))
  const { store, reopen } = setup({ customPresets })
  const restored = store.get().customPresets
  assert.deepEqual(restored.map(({ name }) => name), ['A', 'B', 'C'])
  assert.equal(new Set(restored.map(({ id }) => id)).size, 3)
  assert.deepEqual(reopen().customPresets, restored)
  deletePreset(store, restored[1]!.id)
  assert.deepEqual(reopen().customPresets, [restored[0], restored[2]])
})

test('이 앱에 없는 장식은 새로 받지 않고, 이미 저장돼 있던 것은 계속 쓸 수 있다', () => {
  const future = { ...star, instanceId: 'f', ornamentId: 'future' }
  const clean = setup({ ornaments: [star] })
  assert.throws(() => savePreset(clean.store, '이름', [star, future]), /등록되지 않은 장식: future/)
  assert.throws(() => clean.store.update({ ornaments: [future] }), TypeError)
  assert.throws(
    () => clean.store.update({ customPresets: [{ id: 'p', name: 'n', ornaments: [future] }] }),
    TypeError
  )
  assert.equal(clean.changes.length, 0)

  for (const initial of [
    { ornaments: [future] },
    { customPresets: [{ id: 'p', name: 'n', ornaments: [future] }] }
  ]) {
    const { store } = setup(initial)
    store.update({ ornaments: [future, star] })
    savePreset(store, '이름', [future, star])
    assert.deepEqual(store.get().customPresets.at(-1)!.ornaments, [future, star])
    assert.throws(() => store.update({ ornaments: [{ ...future, ornamentId: 'other' }] }), TypeError)
  }
})

test('이 앱에 없는 장식이 든 프리셋을 불러온 뒤 원본을 지워도 초안을 적용하고 다시 저장한다', () => {
  const future = { ...star, instanceId: 'f', ornamentId: 'future' }
  const initial = { customPresets: [{ id: 'old', name: '옛 트리', ornaments: [future, bell] }] }
  for (const finish of ['apply', 'save'] as const) {
    const { store, reopen } = setup(initial)
    const draft = draftReducer(initDraft(store.get().ornaments), {
      type: 'edit',
      ornaments: [...store.get().customPresets[0]!.ornaments, star]
    })
    deletePreset(store, 'old')
    assert.deepEqual(store.get().customPresets, [])
    const expected = [future, bell, star]
    if (finish === 'apply') {
      store.update({ ornaments: currentLayout(draft) })
      assert.deepEqual(reopen().ornaments, expected)
    } else {
      savePreset(store, '새 트리', currentLayout(draft))
      assert.deepEqual(reopen().customPresets[0]!.ornaments, expected)
    }
    // 복원한 적 없는 ID는 계속 거부한다.
    const added = { ...future, ornamentId: 'brand_new' }
    assert.throws(() => store.update({ ornaments: [future, added] }), /brand_new/)
    assert.throws(() => savePreset(store, '이름', [added]), /brand_new/)
  }
})
