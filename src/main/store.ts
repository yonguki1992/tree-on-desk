import type { WidgetState } from '../shared/types.ts'
import { assertStatePatch, restoreWidgetState } from '../shared/widgetState.ts'

/** electron-store에서 쓰는 부분. `store`에 대입하면 파일에 동기적으로 저장한다. */
interface Storage {
  store: Record<string, unknown>
}

export interface WidgetStore {
  get: () => WidgetState
  /** 바뀐 필드만 받아 현재 상태에 합친다. 저장에 성공한 상태만 확정해 알린다. */
  update: (patch: unknown) => WidgetState
}

export function createWidgetStore(
  storage: Storage,
  onChange: (state: WidgetState) => void
): WidgetStore {
  let state = restoreWidgetState(storage.store)
  return {
    get: () => state,
    update(patch) {
      assertStatePatch(patch)
      const next = { ...state, ...patch }
      storage.store = { ...next }
      state = next
      onChange(state)
      return state
    }
  }
}
