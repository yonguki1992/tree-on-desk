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
 * 결과를 돌려줄 곳이 없는 이벤트(메뉴, 단방향 IPC)에서 쓴다.
 * 저장 실패가 처리되지 않은 예외로 번지지 않게 기록만 하고 이전 상태로 계속 동작한다.
 */
export function logFailure(action: () => void): void {
  try {
    action()
  } catch (error) {
    console.error('위젯 변경을 적용하지 못했습니다.', error)
  }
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
