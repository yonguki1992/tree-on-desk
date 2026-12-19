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

test('오너먼트 11종과 트리·전구 레이어가 두 테마의 파일과 1:1로 대응한다', () => {
  const names = [...ORNAMENTS.map(({ id }) => id), ...layers].sort()
  assert.equal(ORNAMENTS.length, 11)
  assert.equal(new Set(names).size, 17)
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
