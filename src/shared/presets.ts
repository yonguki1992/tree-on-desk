import { isRegisteredOrnament } from './ornaments.ts'
import type { PlacedOrnament, TreePreset } from './types.ts'
import { isPlacedOrnament, isRecord, MAX_PRESET_NAME_LENGTH } from './widgetState.ts'

/** 공유 JSON의 안전 상한. 비정상적으로 큰 입력이 화면과 저장 파일에 들어오지 않게 한다. */
export const MAX_SHARE_BYTES = 64 * 1024
export const MAX_SHARE_ORNAMENTS = 100
export const MAX_SHARE_SCALE = 2

type Placement = readonly [ornamentId: string, x: number, y: number]

const recommended = (id: string, name: string, placements: readonly Placement[]): TreePreset => ({
  id,
  name,
  ornaments: placements.map(([ornamentId, x, y], index) => ({
    instanceId: `${id}-${index + 1}`,
    ornamentId,
    x,
    y,
    scale: 1
  }))
})

/**
 * 기본 제공 프리셋. 뒤에 적은 장식이 위에 그려진다. 개인 프리셋 개수에 넣지 않는다.
 * 꾸미기 창에서 같은 장식을 다시 놓을 수 있도록 모두 기본 크기로 둔다.
 */
export const RECOMMENDED_PRESETS: readonly TreePreset[] = [
  recommended('recommended-classic', '클래식 크리스마스', [
    ['ball_red', 0.43, 0.2],
    ['ball_gold', 0.59, 0.24],
    ['candy_cane', 0.34, 0.35],
    ['ribbon_gold', 0.52, 0.38],
    ['ball_red', 0.69, 0.4],
    ['ball_gold', 0.25, 0.53],
    ['ball_red', 0.42, 0.53],
    ['candy_cane', 0.61, 0.55],
    ['bell', 0.77, 0.56],
    ['ball_red', 0.16, 0.7],
    ['bell', 0.33, 0.69],
    ['ribbon_red', 0.5, 0.68],
    ['ball_gold', 0.67, 0.71],
    ['ball_red', 0.84, 0.7],
    ['star_gold', 0.5, 0.04]
  ]),
  recommended('recommended-winter', '겨울 눈꽃', [
    ['snowflake', 0.42, 0.2],
    ['ball_blue', 0.58, 0.24],
    ['ball_white', 0.35, 0.36],
    ['pinecone', 0.51, 0.38],
    ['snowflake', 0.67, 0.39],
    ['snowflake', 0.26, 0.54],
    ['ball_blue', 0.42, 0.55],
    ['ball_white', 0.59, 0.55],
    ['snowflake', 0.76, 0.55],
    ['ball_blue', 0.16, 0.7],
    ['pinecone', 0.32, 0.7],
    ['snowflake', 0.48, 0.7],
    ['pinecone', 0.66, 0.7],
    ['ball_white', 0.83, 0.7],
    ['snowflake', 0.5, 0.04]
  ]),
  recommended('recommended-gifts', '선물 가득', [
    ['ball_gold', 0.43, 0.21],
    ['sock', 0.59, 0.25],
    ['ribbon_red', 0.36, 0.36],
    ['candy_cane', 0.53, 0.38],
    ['ball_blue', 0.68, 0.4],
    ['sock_green', 0.26, 0.54],
    ['gift_red', 0.44, 0.54],
    ['ribbon_gold', 0.61, 0.55],
    ['sock', 0.77, 0.56],
    ['candy_cane', 0.17, 0.69],
    ['ball_gold', 0.34, 0.7],
    ['gift_mint', 0.51, 0.69],
    ['sock_green', 0.68, 0.69],
    ['ribbon_red', 0.84, 0.69],
    ['gift', 0.07, 0.95],
    ['gift_red', 0.23, 0.95],
    ['gift_mint', 0.77, 0.95],
    ['gift', 0.93, 0.95],
    ['star_gold', 0.5, 0.04]
  ])
]

/** UTF-8 바이트 수는 문자열 길이보다 작을 수 없으므로 아주 긴 입력은 변환하지 않고 거부한다. */
export const isWithinShareLimit = (text: string): boolean =>
  text.length <= MAX_SHARE_BYTES && new TextEncoder().encode(text).length <= MAX_SHARE_BYTES

export const TOO_LARGE_REASON = 'JSON이 너무 큽니다. 64KiB까지 불러올 수 있습니다.'

/** 계약에 있는 값만 옮긴다. 모르는 필드가 저장 파일이나 공유 JSON에 따라가지 않게 한다. */
const pickOrnament = ({ instanceId, ornamentId, x, y, scale }: PlacedOrnament): PlacedOrnament => ({
  instanceId,
  ornamentId,
  x,
  y,
  ...(scale === undefined ? {} : { scale })
})

/** 이름을 저장할 수 있는 길이로 줄인다. 이모지 같은 글자를 반으로 자르지 않는다. */
export function trimPresetName(name: string): string {
  let result = ''
  for (const char of name.trim()) {
    if (result.length + char.length > MAX_PRESET_NAME_LENGTH) break
    result += char
  }
  return result.trim()
}

export type ShareResult<Value> = { ok: true; value: Value } | { ok: false; reason: string }
const reject = (reason: string): { ok: false; reason: string } => ({ ok: false, reason })

function parseOrnaments(values: unknown[]): ShareResult<PlacedOrnament[]> {
  const seen = new Set<string>()
  const ornaments: PlacedOrnament[] = []
  for (const [index, value] of values.entries()) {
    const label = `${index + 1}번째 장식`
    if (!isPlacedOrnament(value)) return reject(`${label}의 정보나 좌표가 올바르지 않습니다.`)
    if (!isRegisteredOrnament(value.ornamentId)) return reject(`${label}은 이 앱에 없는 장식입니다.`)
    if (value.scale !== undefined && value.scale > MAX_SHARE_SCALE) {
      return reject(`${label}이 너무 큽니다.`)
    }
    if (seen.has(value.instanceId)) return reject(`${label}의 ID가 다른 장식과 겹칩니다.`)
    seen.add(value.instanceId)
    ornaments.push(pickOrnament(value))
  }
  return { ok: true, value: ornaments }
}

/** 공유 JSON을 읽는다. 하나라도 잘못되면 일부만 쓰지 않고 전체를 거부한다. */
export function parseSharedPreset(text: string): ShareResult<TreePreset> {
  if (!isWithinShareLimit(text)) return reject(TOO_LARGE_REASON)
  if (text.trim() === '') return reject('불러올 JSON이 없습니다.')
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return reject('JSON 형식이 올바르지 않습니다. 전체를 복사했는지 확인해 주세요.')
  }
  if (!isRecord(data)) return reject('트리 프리셋 JSON이 아닙니다.')
  const { id, name, ornaments } = data
  if (typeof id !== 'string' || id === '') return reject('id가 없거나 올바르지 않습니다.')
  if (typeof name !== 'string') return reject('name이 없거나 올바르지 않습니다.')
  if (!Array.isArray(ornaments)) return reject('ornaments가 없거나 올바르지 않습니다.')
  if (ornaments.length > MAX_SHARE_ORNAMENTS) {
    return reject(`장식은 ${MAX_SHARE_ORNAMENTS}개까지 불러올 수 있습니다.`)
  }
  const parsed = parseOrnaments(ornaments)
  return parsed.ok ? { ok: true, value: { id, name, ornaments: parsed.value } } : parsed
}

/**
 * 공유 JSON을 만든다. 받는 쪽과 같은 규칙으로 확인해 불러올 수 없는 JSON은 내보내지 않는다.
 * 이 앱에 없는 장식은 화면에 보이지 않으므로 빼고 만든다.
 */
export function serializePreset({ id, name, ornaments }: TreePreset): ShareResult<string> {
  const visible = ornaments.filter(({ ornamentId }) => isRegisteredOrnament(ornamentId))
  const text = JSON.stringify({ id, name, ornaments: visible.map(pickOrnament) })
  const parsed = parseSharedPreset(text)
  return parsed.ok ? { ok: true, value: text } : parsed
}
