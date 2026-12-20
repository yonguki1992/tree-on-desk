import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  currentLayout,
  type DraftAction,
  type DraftState,
  draftNotice,
  draftReducer,
  initDraft,
  isDirty
} from './ornamentDraft.ts'
import type { PlacedOrnament } from './types.ts'

const layout = (x: number): PlacedOrnament[] => [
  { instanceId: 'a', ornamentId: 'bell', x, y: 0.5 }
]
const [O, A, B] = [layout(0.1), layout(0.2), layout(0.3)]
const saved = (ornaments: PlacedOrnament[]): DraftAction => ({
  type: 'saved',
  // Main이 보낸 배치는 항상 새로 복사된 객체다.
  ornaments: structuredClone(ornaments)
})
const edit = (ornaments: PlacedOrnament[]): DraftAction => ({ type: 'edit', ornaments })
const run = (...actions: DraftAction[]): DraftState => actions.reduce(draftReducer, initDraft(O))
const submit: DraftAction = { type: 'submit' }
const applied: DraftAction = { type: 'applied' }
const failed: DraftAction = { type: 'failed' }

test('적용한 뒤에는 저장된 배치를 따라가며, 응답과 상태 알림의 순서에 영향받지 않는다', () => {
  for (const actions of [
    [edit(A), submit, saved(A), applied],
    [edit(A), submit, applied, saved(A)]
  ]) {
    const state = run(...actions)
    assert.deepEqual([currentLayout(state), state.draft, draftNotice(state)], [A, null, 'applied'])
    const external = draftReducer(state, saved(B))
    assert.deepEqual([currentLayout(external), isDirty(external)], [B, false])
  }
})

test('응답 전에 다른 배치가 저장돼도 편집하지 않았으면 그 배치를 따라간다', () => {
  const state = run(edit(A), submit, saved(A), saved(B), applied)
  assert.deepEqual([currentLayout(state), isDirty(state)], [B, false])
})

test('저장 중에 편집한 초안은 응답이 와도 남고 미적용으로 안내한다', () => {
  for (const response of [applied, failed]) {
    const state = run(edit(A), submit, edit(B), saved(A), response)
    assert.deepEqual([currentLayout(state), isDirty(state)], [B, true])
    assert.equal(draftNotice(state), response === applied ? 'dirty' : 'failed')
  }
})

test('저장 중에 이전 배치로 되돌려 편집해도 그 편집을 잃지 않는다', () => {
  const state = run(edit(A), submit, edit(layout(0.1)), saved(A), applied)
  assert.deepEqual([currentLayout(state), draftNotice(state)], [O, 'dirty'])
  const rejected = run(edit(A), submit, edit(layout(0.1)), failed)
  assert.deepEqual([rejected.draft, draftNotice(rejected)], [null, 'idle'])
})

test('내용이 같은 편집은 변경으로 남지 않는다', () => {
  const state = run(edit(layout(0.1)))
  assert.equal(state.draft, null)
  assert.deepEqual(currentLayout(draftReducer(state, saved(B))), B)
  assert.equal(run(edit(A), edit(layout(0.1))).draft, null)
})

test('편집 중에는 저장된 배치가 바뀌어도 초안을 유지하고, 되돌리면 최신 배치를 보여 준다', () => {
  const state = run(edit(A), saved(B))
  assert.deepEqual([currentLayout(state), isDirty(state)], [A, true])
  const reverted = draftReducer(state, { type: 'revert' })
  assert.deepEqual([currentLayout(reverted), draftNotice(reverted)], [B, 'idle'])
})

test('저장에 실패하면 초안을 유지하고 다시 적용할 수 있다', () => {
  const state = run(edit(A), submit, failed)
  assert.deepEqual([currentLayout(state), draftNotice(state)], [A, 'failed'])
  assert.equal(draftNotice([submit, saved(A), applied].reduce(draftReducer, state)), 'applied')
})

test('중복 instanceId를 보정한 저장값은 변경으로 보지 않는다', () => {
  const state = initDraft([...O, ...O])
  assert.equal(new Set(currentLayout(state).map(({ instanceId }) => instanceId)).size, 2)
  assert.equal(isDirty(state), false)
})
