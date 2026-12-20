export interface MessageSlot<Message> {
  show: (next: Message | null) => void
  /** 화면을 떠날 때 부른다. 안내를 지우고, 그 전에 시작한 요청의 늦은 안내도 버린다. */
  leave: () => void
  /** 결과를 기다리는 요청을 시작할 때 부른다. */
  begin: () => {
    /** 시작한 뒤 화면을 떠난 적이 없을 때만 안내를 바꾼다. */
    show: (next: Message | null) => void
    /** 시작한 뒤 다른 안내를 띄우거나 화면을 떠난 적이 없는지 확인한다. */
    isLatest: () => boolean
  }
}

/** 한 자리에 하나만 띄우는 작업 결과 안내. 늦게 끝난 요청이 이미 떠난 화면에 안내를 남기지 않게 한다. */
export function createMessageSlot<Message>(
  onChange: (message: Message | null) => void
): MessageSlot<Message> {
  let visit = 0
  let shown = 0
  const show = (next: Message | null): void => {
    shown += 1
    onChange(next)
  }
  return {
    show,
    leave() {
      visit += 1
      show(null)
    },
    begin() {
      const startedVisit = visit
      const startedShown = shown
      return {
        show(next) {
          if (visit === startedVisit) show(next)
        },
        isLatest: () => shown === startedShown
      }
    }
  }
}
