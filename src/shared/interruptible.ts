const INPUT_EVENTS = ['pointerdown', 'pointerup', 'click', 'keydown']

/**
 * 결과를 기다리는 동안 target에 새 입력이 들어오면 바로 null을 돌려준다.
 * 늦게 온 결과가 사용자가 그사이 한 일을 덮지 않게 한다. 이때 늦은 결과와 오류는 버린다.
 */
export function unlessInterrupted<Value>(
  target: EventTarget,
  pending: Promise<Value>
): Promise<Value | null> {
  const listeners = new AbortController()
  const interrupted = new Promise<null>((resolve) => {
    for (const type of INPUT_EVENTS) {
      target.addEventListener(type, () => resolve(null), {
        capture: true,
        signal: listeners.signal
      })
    }
  })
  return Promise.race([pending, interrupted]).finally(() => listeners.abort())
}
