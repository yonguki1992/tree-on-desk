/** 겹친 ID 중 뒤의 것에 새 ID를 준다. 순서를 유지하고 같은 입력에는 같은 결과를 낸다. */
export function uniqueIds(ids: readonly string[]): string[] {
  const taken = new Set(ids)
  const seen = new Set<string>()
  return ids.map((id) => {
    let unique = id
    if (seen.has(id)) {
      for (let copy = 2; taken.has(unique); copy += 1) unique = `${id}#${copy}`
      taken.add(unique)
    }
    seen.add(unique)
    return unique
  })
}
