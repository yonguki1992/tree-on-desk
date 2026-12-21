import { isRegisteredOrnament } from './ornaments.ts'
import type { PlacedOrnament, TreePreset, WidgetSize, WidgetState } from './types.ts'
import { uniqueIds } from './uniqueIds.ts'

export const MIN_WIDGET_WIDTH = 140
export const MAX_WIDGET_WIDTH = 560
/** 7의 배수라 7:9 비율의 높이도 항상 정수(18px 간격)다. */
export const WIDGET_WIDTH_STEP = 14
/** 140×180 픽셀 아트의 1·2·4배 정수배라 도트가 고르게 보인다. */
export const WIDGET_SIZE_PRESETS: Record<WidgetSize, number> = { sm: 140, md: 280, lg: 560 }
/** 너비 대신 size를 저장하던 이전 버전의 크기. 빠른 크기가 바뀌어도 그때 보던 크기를 그대로 연다. */
const LEGACY_SIZE_WIDTHS: Record<WidgetSize, number> = { sm: 280, md: 420, lg: 560 }

/** 사용자가 저장하는 프리셋의 최대 개수. 추천 프리셋은 세지 않는다. */
export const MAX_CUSTOM_PRESETS = 3
export const MAX_PRESET_NAME_LENGTH = 30

export const widgetHeight = (width: number): number => (width * 9) / 7

/** 창 모양을 정하는 상태의 키. Main과 위젯 창이 같은 그림을 두고 이야기하는지 확인할 때 쓴다. 눈 효과는 모양에 넣지 않으므로 빠진다. */
export const shapeKey = ({ width, theme, ornaments }: WidgetState): string =>
  JSON.stringify([width, theme, ornaments])

/** 14px 단계만큼 바꾼 너비. 최소·최대에서 멈춘다. */
export const stepWidth = (width: number, steps: number): number =>
  Math.min(MAX_WIDGET_WIDTH, Math.max(MIN_WIDGET_WIDTH, width + steps * WIDGET_WIDTH_STEP))

export const DEFAULT_WIDGET_STATE: WidgetState = {
  theme: 'pixel',
  lightMode: 'on',
  lightColor: 'multicolor',
  snowfall: false,
  treeSnow: false,
  width: WIDGET_SIZE_PRESETS.sm,
  alwaysOnTop: true,
  locked: false,
  hasSeenOnboarding: false,
  position: null,
  ornaments: [],
  customPresets: []
}

type Check = (value: unknown) => boolean

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
/** every는 빈 슬롯을 건너뛰므로 모든 자리를 직접 확인한다. */
function isListOf<Item>(value: unknown, check: (item: unknown) => item is Item): value is Item[] {
  if (!Array.isArray(value)) return false
  for (let index = 0; index < value.length; index += 1) {
    if (!check(value[index])) return false
  }
  return true
}
const isBoolean: Check = (value) => typeof value === 'boolean'
const isId: Check = (value) => typeof value === 'string' && value.length > 0
const isRatio: Check = (value) => typeof value === 'number' && value >= 0 && value <= 1
const isWidgetWidth: Check = (value) =>
  typeof value === 'number' &&
  value >= MIN_WIDGET_WIDTH &&
  value <= MAX_WIDGET_WIDTH &&
  value % WIDGET_WIDTH_STEP === 0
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
    isListOf(value.ornaments, isPlacedOrnament)
  )
}

const CHECKS: Record<keyof WidgetState, Check> = {
  theme: oneOf('pixel', 'vector'),
  lightMode: oneOf('on', 'blink_all', 'blink_random', 'off'),
  lightColor: oneOf('warm', 'multicolor'),
  snowfall: isBoolean,
  treeSnow: isBoolean,
  width: isWidgetWidth,
  alwaysOnTop: isBoolean,
  locked: isBoolean,
  hasSeenOnboarding: isBoolean,
  position: (value) =>
    value === null || (isRecord(value) && Number.isFinite(value.x) && Number.isFinite(value.y)),
  ornaments: (value) => isListOf(value, isPlacedOrnament),
  customPresets: (value) =>
    Array.isArray(value) &&
    value.length <= MAX_CUSTOM_PRESETS &&
    isListOf(value, isTreePreset) &&
    new Set(value.map(({ id }) => id)).size === value.length
}

/** 계약에 맞지 않는 변경은 일부만 적용하지 않고 전체를 거부한다. */
export function assertStatePatch(patch: unknown): asserts patch is Partial<WidgetState> {
  if (!isRecord(patch)) throw new TypeError('상태 변경은 객체여야 합니다.')
  for (const [key, value] of Object.entries(patch)) {
    if (!Object.hasOwn(CHECKS, key)) throw new TypeError(`알 수 없는 상태 필드: ${key}`)
    if (!CHECKS[key as keyof WidgetState](value)) throw new TypeError(`잘못된 상태 값: ${key}`)
  }
}

const ornamentIds = ({ ornaments = [], customPresets = [] }: Partial<WidgetState>): string[] =>
  [ornaments, ...customPresets.map((preset) => preset.ornaments)].flatMap((placed) =>
    placed.map(({ ornamentId }) => ornamentId)
  )

/** 다른 버전이 저장해 이미 상태에 있던, 이 앱에 없는 장식 ID */
export const unregisteredIds = (state: Partial<WidgetState>): Set<string> =>
  new Set(ornamentIds(state).filter((id) => !isRegisteredOrnament(id)))

/** 이 앱에 없는 장식을 새로 들이지 않는다. kept에 있는 ID만 예외로 받는다. */
export function assertKnownOrnaments(
  patch: Partial<WidgetState>,
  kept: ReadonlySet<string>
): void {
  for (const id of unregisteredIds(patch)) {
    if (!kept.has(id)) throw new TypeError(`등록되지 않은 장식: ${id}`)
  }
}

/** 이전 버전이 저장한 조명·크기 값을 현재 계약으로 옮긴다. */
function migrateLegacy(saved: Record<string, unknown>): Record<string, unknown> {
  const next = { ...saved }
  if (saved.lightMode === 'blinking') next.lightMode = 'blink_random'
  if (!isWidgetWidth(saved.width) && oneOf('sm', 'md', 'lg')(saved.size)) {
    next.width = LEGACY_SIZE_WIDTHS[saved.size as WidgetSize]
  }
  return next
}

/** 저장 파일을 읽는다. 없거나 잘못된 필드만 기본값으로 두고, 목록과 프리셋 안의 장식은 유효한 항목을 살린다. 프리셋은 겹친 ID를 나누고 한도까지만 남긴다. */
export function restoreWidgetState(saved: unknown): WidgetState {
  const state = structuredClone(DEFAULT_WIDGET_STATE)
  if (!isRecord(saved)) return state
  const candidate = migrateLegacy(saved)
  if (Array.isArray(saved.ornaments)) candidate.ornaments = saved.ornaments.filter(isPlacedOrnament)
  if (Array.isArray(saved.customPresets)) {
    const presets = saved.customPresets
      .map((preset: unknown) =>
        isRecord(preset) && Array.isArray(preset.ornaments)
          ? { ...preset, ornaments: preset.ornaments.filter(isPlacedOrnament) }
          : preset
      )
      .filter(isTreePreset)
      .slice(0, MAX_CUSTOM_PRESETS)
    const ids = uniqueIds(presets.map(({ id }) => id))
    candidate.customPresets = presets.map((preset, index) => ({ ...preset, id: ids[index]! }))
  }
  for (const key of Object.keys(CHECKS) as (keyof WidgetState)[]) {
    if (CHECKS[key](candidate[key])) Object.assign(state, { [key]: candidate[key] })
  }
  return state
}
