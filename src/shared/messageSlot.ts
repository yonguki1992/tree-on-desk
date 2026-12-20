import { createLatest } from './latest.ts'

export interface MessageSlot<Message> {
  /** 안내를 바로 바꾼다. 앞서 시작한 요청의 늦은 안내는 버린다. 화면을 떠날 때는 null로 지운다. */
  show: (next: Message | null) => void
  /** 결과를 기다리는 요청을 시작할 때 부른다. 앞서 시작한 요청의 늦은 안내는 버린다. */
  begin: () => {
    /** 이 요청이 여전히 가장 최근 작업일 때만 안내를 바꾼다. */
    show: (next: Message | null) => void
    isLatest: () => boolean
  }
}

/** 한 자리에 하나만 띄우는 작업 결과 안내. 끝난 순서와 관계없이 가장 최근에 시작한 작업의 안내만 남긴다. */
export function createMessageSlot<Message>(
  onChange: (message: Message | null) => void
): MessageSlot<Message> {
  const start = createLatest()
  const show = (next: Message | null): void => {
    start()
    onChange(next)
  }
  return {
    show,
    begin() {
      const isLatest = start()
      return {
        isLatest,
        show(next) {
          if (isLatest()) show(next)
        }
      }
    }
  }
}
