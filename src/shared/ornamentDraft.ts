import { isSameLayout, withUniqueIds } from './ornamentEdit.ts'
import type { PlacedOrnament } from './types.ts'

/** 편집 창의 초안. 저장된 배치는 Main이 알려 준 것만 쓴다. */
export interface DraftState {
  /** Main에서 받은 원본. 같은 배치를 다시 처리하지 않도록 비교할 때 쓴다. */
  source: PlacedOrnament[]
  saved: PlacedOrnament[]
  /** null이면 편집한 것이 없어 저장된 배치를 따라간다. */
  draft: PlacedOrnament[] | null
  /** 저장을 요청하고 응답을 기다리는 배치 */
  submitted: PlacedOrnament[] | null
  result: 'applied' | 'failed' | null
}

export type DraftAction =
  | { type: 'saved'; ornaments: PlacedOrnament[] }
  | { type: 'edit'; ornaments: PlacedOrnament[] }
  | { type: 'revert' | 'submit' | 'applied' | 'failed' }

export const initDraft = (source: PlacedOrnament[]): DraftState => ({
  source,
  saved: withUniqueIds(source),
  draft: null,
  submitted: null,
  result: null
})

export const currentLayout = ({ draft, saved }: DraftState): PlacedOrnament[] => draft ?? saved

export const isDirty = ({ draft, saved }: DraftState): boolean =>
  draft !== null && !isSameLayout(draft, saved)

/** 안내할 내용. 저장 중에 더 편집했으면 성공 응답이 와도 적용하지 않은 변경이 있다고 알린다. */
export function draftNotice(state: DraftState): 'idle' | 'dirty' | 'applied' | 'failed' {
  if (isDirty(state)) return state.result === 'failed' ? 'failed' : 'dirty'
  return state.result === 'applied' ? 'applied' : 'idle'
}

/**
 * 초안이 저장된 배치와 같아지면 버려 이후 바뀐 배치를 따라가게 한다.
 * 저장 중에는 곧 저장된 배치가 바뀌므로 응답을 받은 뒤에 판단한다.
 */
const settle = (state: DraftState): DraftState =>
  state.draft && !state.submitted && !isDirty(state) ? { ...state, draft: null } : state

export function draftReducer(state: DraftState, action: DraftAction): DraftState {
  switch (action.type) {
    case 'saved':
      return settle({
        ...state,
        source: action.ornaments,
        saved: withUniqueIds(action.ornaments)
      })
    case 'edit':
      return settle({ ...state, draft: action.ornaments, result: null })
    case 'revert':
      return state.submitted ? state : { ...state, draft: null, result: null }
    case 'submit':
      return { ...state, submitted: currentLayout(state), result: null }
    case 'applied':
      return settle({
        ...state,
        // 제출한 뒤 편집하지 않았을 때만 초안을 버린다.
        draft: state.draft === state.submitted ? null : state.draft,
        submitted: null,
        result: 'applied'
      })
    case 'failed':
      return settle({ ...state, submitted: null, result: 'failed' })
  }
}
