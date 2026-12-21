import { type RefObject, useEffect, useRef, useState } from 'react'
import { type AlphaMask, isInRects, isOpaqueAt } from '../../../shared/hitTest'
import { createShapeSync } from '../../../shared/shapeSync'
import type { Point, WidgetState } from '../../../shared/types'
import { DEFAULT_WIDGET_STATE, shapeKey } from '../../../shared/widgetState'
import { createWheelStepper, isSizeModifier, widthShortcut } from '../../../shared/widthInput'
import { createHitMask, createShape } from '../components/hitMask'

/** 휠 입력이 이 시간 동안 없으면 크기 조절이 끝난 것으로 본다. */
const WHEEL_IDLE_MS = 400

const { platform, tree, updateState } = window.api
/** Linux는 창 모양을 잘라 클릭을 통과시키고, 나머지는 포인터 위치를 판정해 투과를 켜고 끈다. */
const usesShape = platform === 'linux'
const reportError = (error: unknown): void =>
  console.error('클릭 영역을 만들지 못했습니다.', error)

const shapeSync = createShapeSync<WidgetState>({
  getView: () => ({
    width: window.innerWidth,
    height: window.innerHeight,
    scale: window.devicePixelRatio
  }),
  compute: ({ theme, ornaments }, view) => createShape(theme, ornaments, view),
  send: tree.setShape,
  onError: reportError
})

/**
 * 트리 위에서만 마우스를 받고 나머지는 뒤 창으로 통과시킨다. 드래그·메뉴·크기 입력도 여기서 Main에 전달한다.
 * 포인터를 눌러 실제로 움직이기 시작한 뒤 놓거나 취소될 때까지 true를 돌려준다(위젯을 끌어 옮기는 중).
 * 잠긴 상태에서 누르거나 끄는 중에 잠기면 Main이 창을 옮기지 않으므로 그 드래그는 false로 끝낸다.
 */
export function useTreeInteraction(
  elementRef: RefObject<HTMLElement | null>,
  state: WidgetState | null
): boolean {
  const maskRef = useRef<AlphaMask | null>(null)
  const refreshRef = useRef<() => void>(() => {})
  const [moving, setMoving] = useState(false)
  const locked = state?.locked ?? false
  const lockedRef = useRef(locked)
  lockedRef.current = locked
  /** 드래그를 시작한 포인터의 화면 좌표. 움직이기 시작하거나 취소되면 null로 비운다. */
  const pressedAtRef = useRef<Point | null>(null)
  useEffect(() => {
    if (!locked) return
    // Main은 잠금으로 이번 드래그를 끝낸다. 첫 이동 전이었어도 다시 숨기지 않도록 대기 상태까지 비운다.
    pressedAtRef.current = null
    setMoving(false)
  }, [locked])

  // 상태를 받을 때마다 배열이 새로 만들어지므로 내용이 바뀔 때만 다시 그린다.
  const maskKey = state && JSON.stringify([state.theme, state.ornaments])
  useEffect(() => {
    if (!maskKey || usesShape) return
    const [theme, ornaments] = JSON.parse(maskKey) as [
      WidgetState['theme'],
      WidgetState['ornaments']
    ]
    let current = true
    createHitMask(theme, ornaments).then((mask) => {
      if (!current) return
      maskRef.current = mask
      refreshRef.current()
    }, reportError)
    return () => {
      current = false
    }
  }, [maskKey])

  useEffect(() => {
    if (state && usesShape) shapeSync.setSource(shapeKey(state), state)
  }, [state])

  useEffect(() => {
    let interactive = false
    let dragging = false
    let wheelTimer: number | undefined
    let judged = 0
    const wheelSteps = createWheelStepper()

    const isOnTree = ({ x, y }: Point): boolean => {
      if (usesShape) {
        // 모양이 없으면 창 전체가 입력을 받으므로 어디서나 조작할 수 있게 한다.
        const rects = shapeSync.rects()
        return rects === null || isInRects(rects, { x, y })
      }
      const rect = elementRef.current?.getBoundingClientRect()
      if (!rect || !maskRef.current) return false
      return isOpaqueAt(maskRef.current, (x - rect.x) / rect.width, (y - rect.y) / rect.height)
    }
    const judge = (point: Point | null): void => {
      if (usesShape) return
      judged += 1
      // 끌거나 휠을 굴리는 동안에는 포인터가 잠시 트리를 벗어나도 계속 입력을 받는다.
      const next = dragging || wheelTimer !== undefined || (point !== null && isOnTree(point))
      if (next === interactive) return
      interactive = next
      tree.setInteractive(next)
    }
    /** 그림이나 창이 바뀌면 포인터가 그대로여도 클릭 영역을 다시 맞춘다. */
    const refresh = (): void => {
      if (usesShape) {
        shapeSync.refresh()
        return
      }
      const before = judged
      void tree.getCursor().then((point) => {
        if (judged === before) judge(point)
      })
    }
    refreshRef.current = refresh

    const endWheel = (): void => {
      if (wheelTimer === undefined) return
      window.clearTimeout(wheelTimer)
      wheelTimer = undefined
      if (usesShape) shapeSync.hold(false)
      else refresh()
    }
    const endDrag = (): void => {
      if (!dragging) return
      dragging = false
      pressedAtRef.current = null
      setMoving(false)
      tree.dragEnd()
      refresh()
    }
    const clientPoint = (event: MouseEvent): Point => ({ x: event.clientX, y: event.clientY })

    const listeners = new AbortController()
    const { signal } = listeners
    const root = document.documentElement

    root.addEventListener(
      'pointerdown',
      (event) => {
        // macOS의 Ctrl+클릭은 우클릭이다.
        if (event.button !== 0 || (platform === 'darwin' && event.ctrlKey)) return
        if (!isOnTree(clientPoint(event))) return
        root.setPointerCapture(event.pointerId)
        dragging = true
        pressedAtRef.current = lockedRef.current ? null : { x: event.screenX, y: event.screenY }
        tree.dragStart()
      },
      { signal }
    )
    root.addEventListener(
      'pointermove',
      (event) => {
        // 창에 키보드 포커스가 없으면 keyup이 오지 않으므로 Ctrl을 놓았는지 여기서도 확인한다.
        if (!isSizeModifier(event, platform)) endWheel()
        if (dragging) {
          const pressedAt = pressedAtRef.current
          if (pressedAt && (event.screenX !== pressedAt.x || event.screenY !== pressedAt.y)) {
            pressedAtRef.current = null
            if (!lockedRef.current) setMoving(true)
          }
          tree.dragMove()
        } else judge(clientPoint(event))
      },
      { signal }
    )
    root.addEventListener('pointerup', endDrag, { signal })
    root.addEventListener('pointercancel', endDrag, { signal })
    root.addEventListener('lostpointercapture', endDrag, { signal })
    root.addEventListener('mouseleave', () => judge(null), { signal })
    window.addEventListener(
      'blur',
      () => {
        endDrag()
        endWheel()
      },
      { signal }
    )
    window.addEventListener(
      'keyup',
      (event) => {
        if (!isSizeModifier(event, platform)) endWheel()
      },
      { signal }
    )
    // 창 크기가 같아도 배율만 바뀌면 resize가 오지 않을 수 있다.
    const watchScale = (): void => {
      window
        .matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
        .addEventListener(
          'change',
          () => {
            refresh()
            watchScale()
          },
          { once: true, signal }
        )
    }
    watchScale()
    window.addEventListener('resize', refresh, { signal })
    window.addEventListener(
      'contextmenu',
      (event) => {
        event.preventDefault()
        endDrag()
        if (isOnTree(clientPoint(event))) tree.showMenu()
      },
      { signal }
    )
    window.addEventListener(
      'wheel',
      (event) => {
        if (!isSizeModifier(event, platform)) return
        event.preventDefault()
        // deltaY는 OS 스크롤 설정에 따라 달라져 한 칸이 항상 120인 wheelDeltaY를 쓴다.
        const steps = wheelSteps((event as WheelEvent & { wheelDeltaY: number }).wheelDeltaY)
        if (usesShape) shapeSync.hold(true)
        if (steps !== 0) tree.stepWidth(steps, true)
        window.clearTimeout(wheelTimer)
        wheelTimer = window.setTimeout(endWheel, WHEEL_IDLE_MS)
      },
      { signal, passive: false }
    )
    window.addEventListener(
      'keydown',
      (event) => {
        const action = widthShortcut(event, platform)
        if (action === null) return
        event.preventDefault()
        if (action === 'reset') void updateState({ width: DEFAULT_WIDGET_STATE.width })
        else tree.stepWidth(action, false)
      },
      { signal }
    )
    refresh()

    return () => {
      listeners.abort()
      endWheel()
      endDrag()
      setMoving(false)
      if (interactive) tree.setInteractive(false)
    }
  }, [elementRef])
  return moving
}
