import { type Box, CANVAS, TREE_RECT } from './ornaments.ts'
import type { PlacedOrnament, Point, ViewSize } from './types.ts'

/** 화면 좌표를 트리 기준 상대 좌표로 바꾼다. canvas는 화면에 표시된 TreeCanvas의 영역이다. */
export const toTreePoint = (point: Point, canvas: Box): Point => ({
  x: (((point.x - canvas.x) / canvas.width) * CANVAS.width - TREE_RECT.x) / TREE_RECT.width,
  y: (((point.y - canvas.y) / canvas.height) * CANVAS.height - TREE_RECT.y) / TREE_RECT.height
})

/**
 * 포인터가 from에서 to로 움직인 만큼 장식을 옮긴다. 잡은 지점과 중심의 간격이 유지된다.
 * 이동량만 더하므로 가장자리(0·1)에 있던 장식을 나란히 옮겨도 계산 오차로 밖에 나가지 않는다.
 */
export const moveBy = (
  placed: PlacedOrnament,
  from: Point,
  to: Point,
  canvas: ViewSize
): PlacedOrnament => ({
  ...placed,
  x: placed.x + ((to.x - from.x) / canvas.width) * (CANVAS.width / TREE_RECT.width),
  y: placed.y + ((to.y - from.y) / canvas.height) * (CANVAS.height / TREE_RECT.height)
})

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
