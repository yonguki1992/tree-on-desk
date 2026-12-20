import { type Box, CANVAS, TREE_RECT } from './ornaments.ts'
import type { PlacedOrnament, Point } from './types.ts'

/** 화면 좌표를 트리 기준 상대 좌표로 바꾼다. canvas는 화면에 표시된 TreeCanvas의 영역이다. */
export const toTreePoint = (point: Point, canvas: Box): Point => ({
  x: (((point.x - canvas.x) / canvas.width) * CANVAS.width - TREE_RECT.x) / TREE_RECT.width,
  y: (((point.y - canvas.y) / canvas.height) * CANVAS.height - TREE_RECT.y) / TREE_RECT.height
})

/** 좌표 변환에서 생기는 계산 오차. 화면에서는 구분할 수 없는 크기다. */
const EDGE_TOLERANCE = 1e-9
const snapToEdge = (value: number): number => {
  // 0을 더해 -0을 0으로 바꾼다.
  const edge = Math.round(value) + 0
  return (edge === 0 || edge === 1) && Math.abs(value - edge) < EDGE_TOLERANCE ? edge : value
}

/** 잡은 지점에서 장식 중심까지의 상대 거리. 크기가 바뀌어도 장식의 같은 지점을 가리킨다. */
export function grabOffset(placed: Point, point: Point, canvas: Box): Point {
  const grabbed = toTreePoint(point, canvas)
  return { x: placed.x - grabbed.x, y: placed.y - grabbed.y }
}

/**
 * 포인터가 point에 있을 때의 장식. 항상 지금 표시된 canvas로 계산해 끄는 중에 창이 바뀌어도 맞는다.
 * 경계에 놓은 장식이 계산 오차로 밖이 되지 않게 0과 1로 맞춘다.
 */
export function dragTo(
  placed: PlacedOrnament,
  offset: Point,
  point: Point,
  canvas: Box
): PlacedOrnament {
  const { x, y } = toTreePoint(point, canvas)
  return { ...placed, x: snapToEdge(x + offset.x), y: snapToEdge(y + offset.y) }
}

/** 저장할 수 있는 좌표(0~1)인지 확인한다. 경계는 안쪽이다. */
export const isInsideTree = ({ x, y }: Point): boolean => x >= 0 && x <= 1 && y >= 0 && y <= 1

export const removeOrnament = (
  ornaments: PlacedOrnament[],
  instanceId: string
): PlacedOrnament[] => ornaments.filter((placed) => placed.instanceId !== instanceId)

/** 새 장식은 더하고 있던 장식은 옮긴다. 마지막에 놓은 장식이 맨 위에 그려진다. */
export const placeOnTop = (
  ornaments: PlacedOrnament[],
  placed: PlacedOrnament
): PlacedOrnament[] => [...removeOrnament(ornaments, placed.instanceId), placed]

/** 순서(겹침)까지 같은 배치인지 비교한다. */
export const isSameLayout = (a: PlacedOrnament[], b: PlacedOrnament[]): boolean =>
  JSON.stringify(a) === JSON.stringify(b)

/**
 * 저장 파일에 같은 instanceId가 있으면 하나만 옮기거나 지울 수 없으므로 뒤의 것에 새 ID를 준다.
 * 편집 중 상태를 다시 받아도 ID가 바뀌지 않도록 같은 입력에는 같은 결과를 낸다.
 */
export function withUniqueIds(ornaments: PlacedOrnament[]): PlacedOrnament[] {
  const taken = new Set(ornaments.map(({ instanceId }) => instanceId))
  const seen = new Set<string>()
  return ornaments.map((placed) => {
    let { instanceId } = placed
    if (seen.has(instanceId)) {
      for (let copy = 2; taken.has(instanceId); copy += 1) instanceId = `${placed.instanceId}#${copy}`
      taken.add(instanceId)
    }
    seen.add(instanceId)
    return instanceId === placed.instanceId ? placed : { ...placed, instanceId }
  })
}
