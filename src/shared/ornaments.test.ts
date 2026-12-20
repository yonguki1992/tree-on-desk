import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { CANVAS, ORNAMENTS, ornamentBox, TREE_RECT } from './ornaments.ts'

const assets = new URL('../renderer/src/assets/', import.meta.url)
const layers = [
  'tree',
  'lights_off',
  'lights_warm_a',
  'lights_warm_b',
  'lights_multi_a',
  'lights_multi_b'
]
const place = (ornamentId: string, x: number, y: number, scale?: number) => ({
  instanceId: 'i',
  ornamentId,
  x,
  y,
  scale
})

test('오너먼트 16종과 트리·전구 레이어가 두 테마의 파일과 1:1로 대응한다', () => {
  const names = [...ORNAMENTS.map(({ id }) => id), ...layers].sort()
  assert.equal(ORNAMENTS.length, 16)
  assert.equal(new Set(names).size, 22)
  for (const [theme, ext] of [['pixel', 'png'], ['vector', 'svg']]) {
    const files = readdirSync(new URL(`${theme}/`, assets)).sort()
    assert.deepEqual(files, names.map((name) => `${name}.${ext}`))
  }
})

test('제작 크기가 PNG 크기·SVG 종횡비와 같다', () => {
  for (const { id, width, height, widthRatio } of ORNAMENTS) {
    const png = readFileSync(new URL(`pixel/${id}.png`, assets))
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height], id)
    assert.equal(Math.round(TREE_RECT.width * widthRatio), width, id)
    const svg = readFileSync(new URL(`vector/${id}.svg`, assets), 'utf8')
    const [, w, h] = /viewBox="0 0 (\d+) (\d+)"/.exec(svg)!
    assert.equal(Number(w) * height, Number(h) * width, id)
  }
})

test('처음 11종의 ID는 저장 파일과 공유 JSON이 쓰므로 그대로 남아 있다', () => {
  assert.deepEqual(
    ORNAMENTS.slice(0, 11).map(({ id }) => id),
    ['star_gold', 'ball_red', 'ball_gold', 'ball_blue', 'bell', 'sock', 'candy_cane', 'gift', 'ribbon_red', 'snowflake', 'pinecone']
  )
})

test('색 변형은 원본과 크기·벡터 도형이 같고 색과 이름만 다르다', () => {
  const find = (id: string) => ORNAMENTS.find((ornament) => ornament.id === id)!
  const shapeOf = (id: string) =>
    readFileSync(new URL(`vector/${id}.svg`, assets), 'utf8')
      .replace(/<title>.*<\/title>/, '')
      .replaceAll(`${id.replace('_', '-')}-`, '')
      .replace(/#[0-9a-f]{6}/g, '색')
  for (const [id, original] of [
    ['gift_red', 'gift'],
    ['gift_mint', 'gift'],
    ['ribbon_gold', 'ribbon_red'],
    ['sock_green', 'sock'],
    ['ball_white', 'ball_red']
  ] as const) {
    const { widthRatio, width, height } = find(original)
    const variant = find(id)
    assert.deepEqual([variant.widthRatio, variant.width, variant.height], [widthRatio, width, height])
    assert.equal(shapeOf(id), shapeOf(original), id)
  }
})

test('벡터 파일의 id는 서로 겹치지 않고 자기 파일 안의 id만 참조한다', () => {
  const seen = new Set<string>()
  for (const file of readdirSync(new URL('vector/', assets))) {
    const svg = readFileSync(new URL(`vector/${file}`, assets), 'utf8')
    const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id!)
    for (const id of ids) {
      assert.ok(!seen.has(id), `${file} ${id}`)
      seen.add(id)
    }
    for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(id!), `${file} ${id}`)
  }
})

test('트리·전구 레이어는 두 테마 모두 캔버스 크기(140×180)다', () => {
  for (const name of layers) {
    const png = readFileSync(new URL(`pixel/${name}.png`, assets))
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [140, 180], name)
    assert.match(readFileSync(new URL(`vector/${name}.svg`, assets), 'utf8'), /viewBox="0 0 140 180"/)
  }
})

test('켜진 전구 A·B는 꺼진 전구와 같은 자리를 나눠 갖고 전선을 포함하지 않는다', () => {
  const read = (name: string) => readFileSync(new URL(`vector/lights_${name}.svg`, assets), 'utf8')
  // 전구 몸통은 반지름 2.2인 원이다. 후광과 하이라이트는 반지름이 다르다.
  const bulbs = (svg: string) =>
    [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="2\.2"/g)].map(([, x, y]) => `${x},${y}`)
  const off = bulbs(read('off'))
  assert.equal(new Set(off).size, 21)
  assert.match(read('off'), /<path/)
  for (const color of ['warm', 'multi']) {
    const [a, b] = [read(`${color}_a`), read(`${color}_b`)]
    assert.deepEqual([bulbs(a).length, bulbs(b).length], [10, 11], color)
    assert.deepEqual([...bulbs(a), ...bulbs(b)].sort(), [...off].sort(), color)
    assert.doesNotMatch(a + b, /<path/, color)
  }
})

test('모든 장식의 중심이 두 테마에서 같은 상대 좌표에 놓이고 캔버스를 벗어나지 않는다', () => {
  for (const { id } of ORNAMENTS) {
    for (const [x, y] of [[0, 0], [1, 1], [0.5, 0.02], [0.36, 0.33], [0.83, 0.67]] as const) {
      for (const theme of ['pixel', 'vector'] as const) {
        const box = ornamentBox(place(id, x, y), theme)!
        const tolerance = theme === 'pixel' ? 0.5 + 1e-9 : 1e-9
        assert.ok(Math.abs(box.x + box.width / 2 - (16 + x * 108)) <= tolerance, `${id} ${theme}`)
        assert.ok(Math.abs(box.y + box.height / 2 - (18 + y * 144)) <= tolerance, `${id} ${theme}`)
        assert.ok(box.x >= 0 && box.x + box.width <= CANVAS.width, `${id} ${theme}`)
        assert.ok(box.y >= 0 && box.y + box.height <= CANVAS.height, `${id} ${theme}`)
      }
    }
  }
})

test('픽셀은 정수 좌표와 최소 1px을 지키고 벡터는 배율을 그대로 쓴다', () => {
  assert.deepEqual(ornamentBox(place('star_gold', 0.5, 0.5), 'pixel'), {
    x: 61,
    y: 81,
    width: 19,
    height: 18
  })
  const scaled = ornamentBox(place('ball_red', 0.123, 0.456, 1.3), 'pixel')!
  assert.ok(Object.values(scaled).every(Number.isInteger))
  assert.deepEqual([scaled.width, scaled.height], [14, 18])
  const tiny = ornamentBox(place('ball_red', 0.5, 0.5, 0.001), 'pixel')!
  assert.deepEqual([tiny.width, tiny.height], [1, 1])
  const vector = ornamentBox(place('gift', 0.5, 0.5, 2), 'vector')!
  assert.ok(Math.abs(vector.width - 108 * 0.14 * 2) < 1e-9)
  assert.ok(Math.abs(vector.height - vector.width) < 1e-9)
})

test('목록에 없는 ID는 그리지 않는다', () => {
  for (const id of ['future_ornament', 'tree', 'constructor', '__proto__']) {
    assert.equal(ornamentBox(place(id, 0.5, 0.5), 'pixel'), null)
  }
})

test('좌표를 유한수로 계산할 수 없는 배율은 그리지 않는다', () => {
  for (const theme of ['pixel', 'vector'] as const) {
    assert.equal(ornamentBox(place('star_gold', 0.5, 0.5, Number.MAX_VALUE), theme), null)
    for (const scale of [Number.MIN_VALUE, 1, 1e6]) {
      const box = ornamentBox(place('star_gold', 0.5, 0.5, scale), theme)!
      assert.ok(Object.values(box).every(Number.isFinite), `${theme} ${scale}`)
    }
  }
})
