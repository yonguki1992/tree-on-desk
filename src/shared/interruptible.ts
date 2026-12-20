/**
 * 결과를 기다리는 동안 target에 새 입력이 들어오면 늦게 온 결과와 오류를 버리고 null을 돌려준다.
 * 누르는 동안 화면이 바뀌면 버튼이 밀려 클릭이 사라지므로, null은 그 입력의 처리가 끝난 뒤에 준다.
 */
export function unlessInterrupted<Value>(
  target: EventTarget,
  pending: Promise<Value>
): Promise<Value | null> {
  const listeners = new AbortController()
  return new Promise<Value | null>((resolve, reject) => {
    let interrupted = false
    const interrupt = (): void => {
      interrupted = true
    }
    const finish = (): void => {
      interrupt()
      setTimeout(() => resolve(null))
    }
    const options = { capture: true, signal: listeners.signal }
    target.addEventListener('pointerdown', interrupt, options)
    for (const type of ['pointerup', 'pointercancel', 'click', 'keydown']) {
      target.addEventListener(type, finish, options)
    }
    pending.then(
      (value) => {
        if (!interrupted) resolve(value)
      },
      (error: unknown) => {
        if (!interrupted) reject(error)
      }
    )
  }).finally(() => listeners.abort())
}
