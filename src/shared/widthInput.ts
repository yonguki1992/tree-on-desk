/** 마우스 휠 한 칸의 wheelDeltaY. 트랙패드는 더 작은 값을 여러 번 보낸다. */
const WHEEL_NOTCH = 120

/**
 * 휠 입력을 모아 한 칸이 찰 때마다 크기 단계로 바꾼다(위로 굴리면 +).
 * 한 번에 여러 칸이 들어오면 그만큼 돌려주고, 방향이 바뀌면 모은 값을 버린다.
 */
export function createWheelStepper(): (wheelDeltaY: number) => number {
  let pending = 0
  return (wheelDeltaY) => {
    // 값이 없는 입력이 누적값을 NaN으로 만들면 이후 정상 입력도 쓸 수 없다.
    if (!Number.isFinite(wheelDeltaY)) return 0
    if (pending * wheelDeltaY < 0) pending = 0
    pending += wheelDeltaY
    const steps = Math.trunc(pending / WHEEL_NOTCH)
    pending -= steps * WHEEL_NOTCH
    return steps
  }
}

interface KeyInput {
  key: string
  code: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
}

/** Ctrl(macOS는 Cmd도)을 크기 조절 키로 쓴다. */
export const isSizeModifier = (
  input: Pick<KeyInput, 'ctrlKey' | 'metaKey'>,
  platform: string
): boolean => input.ctrlKey || (platform === 'darwin' && input.metaKey)

/** 크기 단축키가 뜻하는 동작. 한글 입력 중에는 key가 'Process'라 물리 키(code)로 판단한다. */
export function widthShortcut(input: KeyInput, platform: string): 1 | -1 | 'reset' | null {
  if (!isSizeModifier(input, platform) || input.altKey) return null
  const key = input.key === 'Process' ? input.code : input.key
  if (['+', '=', 'Equal', 'NumpadAdd'].includes(key)) return 1
  if (['-', '_', 'Minus', 'NumpadSubtract'].includes(key)) return -1
  if (['0', 'Digit0', 'Numpad0'].includes(key)) return 'reset'
  return null
}
