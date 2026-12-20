/**
 * 새 작업을 시작할 때마다 돌려준 함수를 부른다. 그때 받은 함수로 더 새로운 작업이 없었는지 확인한다.
 * 먼저 시작해 늦게 끝난 작업이 나중 작업의 결과를 덮지 않게 한다.
 */
export function createLatest(): () => () => boolean {
  let current = 0
  return () => {
    current += 1
    const started = current
    return () => started === current
  }
}
