import { readFileSync, renameSync } from 'node:fs'
import type { WidgetState } from '../shared/types.ts'
import { assertStatePatch, isRecord, restoreWidgetState } from '../shared/widgetState.ts'

/** electron-store에서 쓰는 부분. `store`에 대입하면 파일에 동기적으로 저장한다. */
interface Storage {
  store: Record<string, unknown>
}

export interface WidgetStore {
  get: () => WidgetState
  /** 바뀐 필드만 받아 현재 상태에 합친다. 저장에 성공한 상태만 확정해 알린다. */
  update: (patch: unknown) => WidgetState
}

/**
 * 저장 파일을 상태로 읽을 수 없으면 옆에 `.broken-<시각>` 이름으로 옮겨 둔다.
 * 기본값으로 시작해 새로 저장해도 이전 배치와 프리셋을 복구할 원본이 남는다.
 */
export function setAsideBrokenFile(path: string): void {
  let text: string
  try {
    text = readFileSync(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw error
  }
  try {
    if (isRecord(JSON.parse(text))) return
  } catch {
    // JSON이 아니면 아래에서 옮긴다.
  }
  renameSync(path, `${path}.broken-${Date.now()}`)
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
