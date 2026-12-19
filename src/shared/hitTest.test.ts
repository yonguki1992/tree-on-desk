import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isInRects, isOpaqueAt, visibleRects } from './hitTest.ts'

/** 글자마다 한 픽셀: '#' 불투명, '+' 반투명, '.' 투명 */
function maskOf(...rows: string[]) {
  const alpha = { '#': 255, '+': 1, '.': 0 } as Record<string, number>
  const width = rows[0]!.length
  return {
    data: rows.flatMap((row) => [...row].flatMap((pixel) => [0, 0, 0, alpha[pixel]!])),
    width,
    height: rows.length
  }
}

test('불투명한 칸만 맞고 반투명·투명·범위 밖은 통과시킨다', () => {
  const mask = maskOf('#+.', '..#')
  assert.equal(isOpaqueAt(mask, 0.1, 0.1), true)
  assert.equal(isOpaqueAt(mask, 0.5, 0.1), false)
  assert.equal(isOpaqueAt(mask, 0.1, 0.9), false)
  assert.equal(isOpaqueAt(mask, 0.9999, 0.9999), true)
  for (const [x, y] of [[1, 0.9], [0.9, 1], [-0.001, 0.1], [Number.NaN, 0.1]] as const) {
    assert.equal(isOpaqueAt(mask, x, y), false)
  }
})

test('보이는 픽셀과 둘레 1px만 겹침 없이 덮고 위아래로 같은 구간을 합친다', () => {
  const mask = maskOf('#.......', '........', '........', '....+#..', '....##..', '........', '.......#')
  const rects = visibleRects(mask)
  assert.deepEqual(rects, [
    { x: 0, y: 0, width: 2, height: 2 },
    { x: 3, y: 2, width: 4, height: 3 },
    { x: 3, y: 5, width: 5, height: 1 },
    { x: 6, y: 6, width: 2, height: 1 }
  ])
  const alphaAt = (x: number, y: number) => mask.data[(y * mask.width + x) * 4 + 3] ?? 0
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      const near = [-1, 0, 1].some((dy) =>
        [-1, 0, 1].some((dx) => x + dx >= 0 && x + dx < mask.width && alphaAt(x + dx, y + dy) > 0)
      )
      const hits = rects.filter((rect) => isInRects([rect], { x: x + 0.5, y: y + 0.5 }))
      assert.equal(hits.length, near ? 1 : 0, `${x},${y}`)
    }
  }
})

test('빈 그림은 빈 목록이다', () => {
  assert.deepEqual(visibleRects(maskOf('..', '..')), [])
})
