import type { PlacedOrnament, TreePreset, WidgetState } from './types.ts'

export const DEFAULT_WIDGET_STATE: WidgetState = {
  theme: 'pixel',
  lightMode: 'on',
  size: 'md',
  alwaysOnTop: false,
  locked: false,
  hasSeenOnboarding: false,
  position: null,
  ornaments: [],
  customPresets: []
}

type Check = (value: unknown) => boolean

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isBoolean: Check = (value) => typeof value === 'boolean'
const isId: Check = (value) => typeof value === 'string' && value.length > 0
const isRatio: Check = (value) => typeof value === 'number' && value >= 0 && value <= 1
const oneOf =
  (...allowed: string[]): Check =>
  (value) =>
    typeof value === 'string' && allowed.includes(value)

export function isPlacedOrnament(value: unknown): value is PlacedOrnament {
  return (
    isRecord(value) &&
    isId(value.instanceId) &&
    isId(value.ornamentId) &&
    isRatio(value.x) &&
    isRatio(value.y) &&
    (value.scale === undefined || (Number.isFinite(value.scale) && (value.scale as number) > 0))
  )
}

export function isTreePreset(value: unknown): value is TreePreset {
  return (
    isRecord(value) &&
    isId(value.id) &&
    typeof value.name === 'string' &&
    Array.isArray(value.ornaments) &&
    value.ornaments.every(isPlacedOrnament)
  )
}

const CHECKS: Record<keyof WidgetState, Check> = {
  theme: oneOf('pixel', 'vector'),
  lightMode: oneOf('on', 'blinking', 'off'),
  size: oneOf('sm', 'md', 'lg'),
  alwaysOnTop: isBoolean,
  locked: isBoolean,
  hasSeenOnboarding: isBoolean,
  position: (value) =>
    value === null || (isRecord(value) && Number.isFinite(value.x) && Number.isFinite(value.y)),
  ornaments: (value) => Array.isArray(value) && value.every(isPlacedOrnament),
  customPresets: (value) => Array.isArray(value) && value.every(isTreePreset)
}

/** 계약에 맞지 않는 변경은 일부만 적용하지 않고 전체를 거부한다. */
export function assertStatePatch(patch: unknown): asserts patch is Partial<WidgetState> {
  if (!isRecord(patch)) throw new TypeError('상태 변경은 객체여야 합니다.')
  for (const [key, value] of Object.entries(patch)) {
    if (!Object.hasOwn(CHECKS, key)) throw new TypeError(`알 수 없는 상태 필드: ${key}`)
    if (!CHECKS[key as keyof WidgetState](value)) throw new TypeError(`잘못된 상태 값: ${key}`)
  }
}

/** 저장 파일을 읽는다. 없거나 잘못된 필드만 기본값으로 두고, 목록과 프리셋 안의 장식은 유효한 항목을 살린다. */
export function restoreWidgetState(saved: unknown): WidgetState {
  const state = structuredClone(DEFAULT_WIDGET_STATE)
  if (!isRecord(saved)) return state
  const candidate: Record<string, unknown> = { ...saved }
  if (Array.isArray(saved.ornaments)) candidate.ornaments = saved.ornaments.filter(isPlacedOrnament)
  if (Array.isArray(saved.customPresets)) {
    candidate.customPresets = saved.customPresets
      .map((preset: unknown) =>
        isRecord(preset) && Array.isArray(preset.ornaments)
          ? { ...preset, ornaments: preset.ornaments.filter(isPlacedOrnament) }
          : preset
      )
      .filter(isTreePreset)
  }
  for (const key of Object.keys(CHECKS) as (keyof WidgetState)[]) {
    if (CHECKS[key](candidate[key])) Object.assign(state, { [key]: candidate[key] })
  }
  return state
}
