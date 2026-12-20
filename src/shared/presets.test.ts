import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isInsideTree, isSameLayout, withUniqueIds } from './ornamentEdit.ts'
import { CANVAS, ORNAMENTS, ornamentBox } from './ornaments.ts'
import {
  MAX_SHARE_BYTES,
  MAX_SHARE_ORNAMENTS,
  parseSharedPreset,
  RECOMMENDED_PRESETS,
  serializePreset,
  trimPresetName
} from './presets.ts'
import type { PlacedOrnament, TreePreset } from './types.ts'

const star: PlacedOrnament = { instanceId: 'i-1', ornamentId: 'star_gold', x: 0, y: 1 }
const preset: TreePreset = { id: 'p-1', name: '기본', ornaments: [star] }
const parse = (value: unknown) => parseSharedPreset(JSON.stringify(value))
const withOrnament = (change: object) => ({ ...preset, ornaments: [{ ...star, ...change }] })
const many = (count: number): PlacedOrnament[] =>
  Array.from({ length: count }, (_, index) => ({ ...star, instanceId: `i-${index}` }))
const serialize = (value: TreePreset): string => {
  const result = serializePreset(value)
  assert.ok(result.ok)
  return result.value
}

test('복사한 JSON을 다시 읽으면 장식·좌표·배율·겹침 순서가 같다', () => {
  const ornaments = [
    { ...star, x: 0.1 + 0.2, y: 1 / 3, scale: 1.3 },
    { ...star, instanceId: 'i-2', ornamentId: 'bell', x: 1, y: 0 },
    { ...star, instanceId: 'i-3', scale: 2 }
  ]
  const result = parseSharedPreset(serialize({ ...preset, ornaments }))
  assert.ok(result.ok)
  assert.deepEqual(result.value, { ...preset, ornaments })
  assert.ok(isSameLayout(result.value.ornaments, ornaments))
  assert.deepEqual(parse({ ...preset, ornaments: [] }), {
    ok: true,
    value: { ...preset, ornaments: [] }
  })
})

test('깨진 JSON, 빠진 필드, 잘못된 장식이 하나라도 있으면 전체를 거부한다', () => {
  for (const text of ['', '  \n', '{', '안녕', JSON.stringify(preset).slice(0, -1)]) {
    assert.equal(parseSharedPreset(text).ok, false, text)
  }
  const { id, name, ornaments } = preset
  const bad: unknown[] = [
    null,
    [],
    'text',
    ornaments,
    { name, ornaments },
    { id, ornaments },
    { id, name },
    { id: '', name, ornaments },
    { id: 1, name, ornaments },
    { id, name: 1, ornaments },
    { id, name, ornaments: {} },
    { id, name, ornaments: [null] },
    { id, name, ornaments: [star, star] },
    ...['instanceId', 'ornamentId', 'x', 'y'].map((key) => withOrnament({ [key]: undefined })),
    ...['future', 'tree', '__proto__', 'constructor'].map((ornamentId) =>
      withOrnament({ ornamentId })
    ),
    ...[-0.001, 1.001, '0.5', null].flatMap((value) => [
      withOrnament({ x: value }),
      withOrnament({ y: value })
    ]),
    ...[0, -1, 2.0001, '1', null].map((scale) => withOrnament({ scale }))
  ]
  for (const value of bad) assert.equal(parse(value).ok, false, JSON.stringify(value))
  // JSON에는 NaN·Infinity가 없지만 지나치게 큰 수는 Infinity로 읽힌다.
  const raw = (x: string, scale: string) =>
    `{"id":"p","name":"n","ornaments":[{"instanceId":"i","ornamentId":"bell","x":${x},"y":0,"scale":${scale}}]}`
  assert.equal(parseSharedPreset(raw('1', '2')).ok, true)
  for (const [x, scale] of [['1e999', '1'], ['NaN', '1'], ['0', '1e999'], ['0', 'NaN']] as const) {
    assert.equal(parseSharedPreset(raw(x, scale)).ok, false)
  }
})

test('좌표 0과 1, 생략한 scale은 받고 모르는 필드는 버린다', () => {
  const result = parse({ ...preset, extra: 1, ornaments: [{ ...star, extra: 1 }] })
  assert.deepEqual(result, { ok: true, value: preset })
})

test('장식은 100개, 크기는 UTF-8 64KiB까지만 받는다', () => {
  assert.equal(parse({ ...preset, ornaments: many(MAX_SHARE_ORNAMENTS) }).ok, true)
  assert.equal(parse({ ...preset, ornaments: many(MAX_SHARE_ORNAMENTS + 1) }).ok, false)
  const text = JSON.stringify(preset)
  const size = new TextEncoder().encode(text).length
  assert.equal(parseSharedPreset(text + ' '.repeat(MAX_SHARE_BYTES - size)).ok, true)
  assert.equal(parseSharedPreset(text + ' '.repeat(MAX_SHARE_BYTES - size + 1)).ok, false)
  // 글자 수는 한도 안이지만 한글은 3바이트라 넘는다.
  const korean = JSON.stringify({ ...preset, name: '가'.repeat(MAX_SHARE_BYTES / 3) })
  assert.ok(korean.length < MAX_SHARE_BYTES)
  assert.equal(parseSharedPreset(korean).ok, false)
})

test('받는 쪽이 거부할 배치는 내보내지 않고, 보이지 않는 장식은 뺀다', () => {
  assert.equal(serializePreset({ ...preset, ornaments: many(101) }).ok, false)
  assert.equal(serializePreset(withOrnament({ scale: 3 })).ok, false)
  const { value } = JSON.parse(
    JSON.stringify(serializePreset({ ...withOrnament({ extra: 'x' }), extra: 'x' } as TreePreset))
  ) as { value: string }
  assert.deepEqual(JSON.parse(value), preset)
  // 모르는 필드 때문에 한도를 넘는 저장값도 공유할 때는 필드를 빼므로 복사할 수 있다.
  assert.equal(serializePreset(withOrnament({ extra: 'x'.repeat(MAX_SHARE_BYTES) })).ok, true)
  const hidden = { ...star, instanceId: 'i-2', ornamentId: 'future' }
  assert.deepEqual(parseSharedPreset(serialize({ ...preset, ornaments: [hidden, star] })), {
    ok: true,
    value: preset
  })
})

test('추천 프리셋 3종은 공유 규칙을 지키고 서로 ID가 겹치지 않는다', () => {
  assert.deepEqual(
    RECOMMENDED_PRESETS.map(({ name }) => name),
    ['클래식 크리스마스', '겨울 눈꽃', '선물 가득']
  )
  assert.equal(new Set(RECOMMENDED_PRESETS.map(({ id }) => id)).size, 3)
  for (const recommended of RECOMMENDED_PRESETS) {
    assert.deepEqual(parseSharedPreset(serialize(recommended)), { ok: true, value: recommended })
    assert.deepEqual(withUniqueIds(recommended.ornaments), recommended.ornaments)
    // 꾸미기 창에는 장식 크기 조절이 없어, 다르면 사용자가 같은 배치를 만들 수 없다.
    assert.ok(recommended.ornaments.every(({ scale }) => scale === 1))
  }
  const used = new Set(
    RECOMMENDED_PRESETS.flatMap(({ ornaments }) => ornaments.map(({ ornamentId }) => ornamentId))
  )
  assert.equal(used.size, ORNAMENTS.length)
})

test('추천 프리셋은 두 테마에서 같은 자리에 그려지고 캔버스를 벗어나지 않는다', () => {
  for (const { name, ornaments } of RECOMMENDED_PRESETS) {
    for (const placed of ornaments) {
      assert.ok(isInsideTree(placed))
      const [pixel, vector] = (['pixel', 'vector'] as const).map((theme) => {
        const box = ornamentBox(placed, theme)!
        assert.ok(box.x >= 0 && box.x + box.width <= CANVAS.width, `${name} ${placed.instanceId}`)
        assert.ok(box.y >= 0 && box.y + box.height <= CANVAS.height, `${name} ${placed.instanceId}`)
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      })
      assert.ok(Math.abs(pixel!.x - vector!.x) <= 0.5 + 1e-9)
      assert.ok(Math.abs(pixel!.y - vector!.y) <= 0.5 + 1e-9)
    }
  }
})

test('공유받은 이름은 저장할 수 있는 길이로 줄이고 글자를 반으로 자르지 않는다', () => {
  assert.equal(trimPresetName('  우리 트리 '), '우리 트리')
  assert.equal(trimPresetName('가'.repeat(40)), '가'.repeat(30))
  assert.equal(trimPresetName(`${'가'.repeat(29)}🎄`), '가'.repeat(29))
  assert.equal(trimPresetName(' \n '), '')
})
