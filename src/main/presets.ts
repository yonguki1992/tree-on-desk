import { randomUUID } from 'node:crypto'
import type { WidgetState } from '../shared/types.ts'
import {
  isPlacedOrnament,
  MAX_CUSTOM_PRESETS,
  MAX_PRESET_NAME_LENGTH
} from '../shared/widgetState.ts'
import type { WidgetStore } from './store.ts'

/**
 * 배치를 새 개인 프리셋으로 저장한다. 위젯의 배치는 바꾸지 않는다.
 * 공유받은 배치를 저장해도 ID가 겹치지 않도록 ID는 항상 새로 만든다.
 */
export function savePreset(store: WidgetStore, name: unknown, ornaments: unknown): WidgetState {
  const trimmed = typeof name === 'string' ? name.trim() : ''
  if (trimmed === '' || trimmed.length > MAX_PRESET_NAME_LENGTH) {
    throw new TypeError('프리셋 이름이 올바르지 않습니다.')
  }
  if (!Array.isArray(ornaments) || !ornaments.every(isPlacedOrnament)) {
    throw new TypeError('프리셋 배치가 올바르지 않습니다.')
  }
  const { customPresets } = store.get()
  if (customPresets.length >= MAX_CUSTOM_PRESETS) {
    throw new RangeError(`개인 프리셋은 ${MAX_CUSTOM_PRESETS}개까지 저장할 수 있습니다.`)
  }
  return store.update({
    customPresets: [...customPresets, { id: randomUUID(), name: trimmed, ornaments }]
  })
}

/** 이미 지운 프리셋이면 저장하지 않고 현재 상태를 돌려준다. */
export function deletePreset(store: WidgetStore, id: unknown): WidgetState {
  const { customPresets } = store.get()
  const index = customPresets.findIndex((preset) => preset.id === id)
  if (index < 0) return store.get()
  return store.update({ customPresets: customPresets.filter((_, at) => at !== index) })
}
