import { createHash } from 'node:crypto'
import { constants, copyFileSync, readFileSync, renameSync } from 'node:fs'
import type { WidgetState } from '../shared/types.ts'
import {
  assertKnownOrnaments,
  assertStatePatch,
  isRecord,
  MAX_CUSTOM_PRESETS,
  restoreWidgetState,
  unregisteredIds
} from '../shared/widgetState.ts'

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
 * 저장을 시작하면 사라질 내용이 있는 파일의 원본을 옆에 남긴다.
 * - 상태로 읽을 수 없으면 `.broken-<시각>`으로 옮기고 기본값으로 시작한다.
 * - 개인 프리셋이 한도보다 많으면 `.presets-<내용 해시>`로 복사하고 앞의 것만 쓴다.
 */
export function preserveSavedFile(path: string): void {
  let text: string
  try {
    text = readFileSync(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw error
  }
  try {
    const saved: unknown = JSON.parse(text)
    if (isRecord(saved)) {
      if (Array.isArray(saved.customPresets) && saved.customPresets.length > MAX_CUSTOM_PRESETS) {
        copyOnce(path, `${path}.presets-${createHash('sha256').update(text).digest('hex').slice(0, 12)}`)
      }
      return
    }
  } catch (error) {
    // JSON이 아니면 아래에서 옮긴다.
    if (!(error instanceof SyntaxError)) throw error
  }
  renameSync(path, `${path}.broken-${Date.now()}`)
}

/** 저장하기 전에 여러 번 실행해도 같은 원본은 한 번만 남긴다. */
function copyOnce(from: string, to: string): void {
  try {
    copyFileSync(from, to, constants.COPYFILE_EXCL)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
}

export function createWidgetStore(
  storage: Storage,
  onChange: (state: WidgetState) => void
): WidgetStore {
  let state = restoreWidgetState(storage.store)
  // 편집 창의 초안은 이미 지운 프리셋의 장식을 담고 있을 수 있어 복원한 때의 목록을 끝까지 쓴다.
  const keptIds = unregisteredIds(state)
  return {
    get: () => state,
    update(patch) {
      assertStatePatch(patch)
      assertKnownOrnaments(patch, keptIds)
      const next = { ...state, ...patch }
      storage.store = { ...next }
      state = next
      onChange(state)
      return state
    }
  }
}
