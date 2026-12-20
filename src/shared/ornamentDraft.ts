import { isSameLayout, withUniqueIds } from './ornamentEdit.ts'
import type { PlacedOrnament } from './types.ts'

/** 편집 창의 초안. 저장된 배치는 Main이 알려 준 것만 쓴다. */
export interface DraftState {
  /** Main에서 받은 원본. 같은 배치를 다시 처리하지 않도록 비교할 때 쓴다. */
  source: PlacedOrnament[]
  saved: PlacedOrnament[]
  /** null이면 편집한 것이 없어 저장된 배치를 따라간다. */
  draft: PlacedOrnament[] | null
  /** 저장을 요청한 배치. 성공 응답과 저장된 배치 알림을 모두 받으면 끝난다. 둘의 순서는 정해 두지 않는다. */
  submitted: { ornaments: PlacedOrnament[]; accepted: boolean; confirmed: boolean } | null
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

/**
 * 저장 중에는 곧 제출한 배치로 바뀔 수도, 실패해 지금 배치로 남을 수도 있다.
 * 둘 중 하나와 다르면 적용하지 않은 변경으로 보고 닫기 전에 확인한다.
 */
export const isDirty = ({ draft, saved, submitted }: DraftState): boolean =>
  draft !== null &&
  (!isSameLayout(draft, saved) ||
    (submitted !== null && !isSameLayout(draft, submitted.ornaments)))

/** 안내할 내용. 저장 중에 더 편집했으면 성공 응답이 와도 적용하지 않은 변경이 있다고 알린다. */
export function draftNotice(state: DraftState): 'idle' | 'dirty' | 'applied' | 'failed' {
  if (isDirty(state)) return state.result === 'failed' ? 'failed' : 'dirty'
  return state.result === 'applied' ? 'applied' : 'idle'
}

/**
 * 초안이 저장된 배치와 같아지면 버려 이후 바뀐 배치를 따라가게 한다.
 * 저장 중에는 저장된 배치가 곧 바뀌므로 저장이 끝난 뒤에 판단한다.
 */
function settle(state: DraftState): DraftState {
  const { submitted } = state
  if (submitted) {
    if (!submitted.accepted || !submitted.confirmed) return state
    // 제출한 뒤 편집하지 않았으면 그사이 다른 배치가 저장됐어도 그 배치를 따라간다.
    const draft = state.draft === submitted.ornaments ? null : state.draft
    return settle({ ...state, draft, submitted: null, result: 'applied' })
  }
  return state.draft && !isDirty(state) ? { ...state, draft: null } : state
}

export function draftReducer(state: DraftState, action: DraftAction): DraftState {
  switch (action.type) {
    case 'saved': {
      const { submitted } = state
      return settle({
        ...state,
        source: action.ornaments,
        saved: withUniqueIds(action.ornaments),
        submitted: submitted && {
          ...submitted,
          confirmed:
            submitted.confirmed || isSameLayout(action.ornaments, submitted.ornaments)
        }
      })
    }
    case 'edit':
      return settle({ ...state, draft: action.ornaments, result: null })
    case 'revert':
      return state.submitted ? state : { ...state, draft: null, result: null }
    case 'submit':
      return {
        ...state,
        submitted: { ornaments: currentLayout(state), accepted: false, confirmed: false },
        result: null
      }
    case 'applied':
      return settle({
        ...state,
        submitted: state.submitted && { ...state.submitted, accepted: true }
      })
    case 'failed':
      return settle({ ...state, submitted: null, result: 'failed' })
  }
}
