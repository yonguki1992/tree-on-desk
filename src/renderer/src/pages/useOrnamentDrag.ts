import { type PointerEvent, type RefObject, useEffect, useRef, useState } from 'react'
import { dragTo, grabOffset, isInsideTree, toTreePoint } from '../../../shared/ornamentEdit'
import type { PlacedOrnament, Point } from '../../../shared/types'

/** 이만큼 움직여야 끌기로 본다. 클릭만으로 위치나 겹침 순서가 바뀌지 않게 한다. */
const DRAG_THRESHOLD = 3

interface Grab {
  pointerId: number
  from: Point
  placed: PlacedOrnament
  /** 잡은 지점에서 장식 중심까지의 상대 거리 */
  offset: Point
}

export interface OrnamentDrag {
  /** 지금 포인터 위치에 놓은 장식. 트리 밖이면 좌표가 0~1을 벗어난다. */
  placed: PlacedOrnament
  inside: boolean
}

const clientPoint = (event: PointerEvent): Point => ({ x: event.clientX, y: event.clientY })

/**
 * 새 장식 배치와 기존 장식 이동을 같은 흐름으로 처리한다. 놓을 때만 onDrop을 부르고 취소하면 아무 일도 하지 않는다.
 * 끄는 동안 장식 요소의 순서가 바뀌므로 포인터는 항상 남아 있는 rootRef가 잡는다.
 */
export function useOrnamentDrag(
  rootRef: RefObject<HTMLElement | null>,
  canvasRef: RefObject<HTMLElement | null>,
  onDrop: (drop: OrnamentDrag) => void
) {
  const grabRef = useRef<Grab | null>(null)
  const dragRef = useRef<OrnamentDrag | null>(null)
  const [drag, setDrag] = useState<OrnamentDrag | null>(null)

  const show = (next: OrnamentDrag | null): void => {
    dragRef.current = next
    setDrag(next)
  }
  /** 진행 중이던 끌기를 되돌린다. 되돌릴 것이 없으면 false다. */
  const cancel = (): boolean => {
    const grab = grabRef.current
    if (!grab) return false
    grabRef.current = null
    show(null)
    if (rootRef.current?.hasPointerCapture(grab.pointerId)) {
      rootRef.current.releasePointerCapture(grab.pointerId)
    }
    return true
  }
  /** 다른 손가락의 취소로 지금 끌기가 끝나지 않게 한다. */
  const cancelPointer = (event: PointerEvent): void => {
    if (event.pointerId === grabRef.current?.pointerId) cancel()
  }
  useEffect(() => {
    window.addEventListener('blur', cancel)
    return () => window.removeEventListener('blur', cancel)
  })

  const begin = (event: PointerEvent, placed: PlacedOrnament): void => {
    const canvas = canvasRef.current?.getBoundingClientRect()
    // macOS의 Ctrl+클릭은 우클릭이다.
    if (event.button !== 0 || (window.api.platform === 'darwin' && event.ctrlKey)) return
    if (grabRef.current || !rootRef.current || !canvas) return
    rootRef.current.setPointerCapture(event.pointerId)
    const from = clientPoint(event)
    grabRef.current = {
      pointerId: event.pointerId,
      from,
      placed,
      offset: grabOffset(placed, from, canvas)
    }
  }
  const move = (event: PointerEvent): void => {
    const grab = grabRef.current
    const canvas = canvasRef.current?.getBoundingClientRect()
    if (!grab || !canvas || event.pointerId !== grab.pointerId) return
    const to = clientPoint(event)
    const distance = Math.hypot(to.x - grab.from.x, to.y - grab.from.y)
    if (!dragRef.current && distance < DRAG_THRESHOLD) return
    const placed = dragTo(grab.placed, grab.offset, to, canvas)
    show({ placed, inside: isInsideTree(placed) })
  }

  return {
    drag,
    cancel,
    isActive: () => grabRef.current !== null,
    grabPlaced: begin,
    /** 팔레트에서 꺼낸 장식은 중심이 포인터를 따라온다. */
    grabNew(event: PointerEvent, ornamentId: string): void {
      const canvas = canvasRef.current?.getBoundingClientRect()
      if (!canvas) return
      const point = toTreePoint(clientPoint(event), canvas)
      begin(event, { instanceId: crypto.randomUUID(), ornamentId, ...point, scale: 1 })
    },
    rootHandlers: {
      onPointerMove: move,
      onPointerUp(event: PointerEvent): void {
        if (event.pointerId !== grabRef.current?.pointerId) return
        move(event)
        const drop = dragRef.current
        cancel()
        if (drop) onDrop(drop)
      },
      onPointerCancel: cancelPointer,
      onLostPointerCapture: cancelPointer
    }
  }
}
