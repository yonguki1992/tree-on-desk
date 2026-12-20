export interface Message {
  text: string
  failed: boolean
}

/** 프리셋·공유 작업의 결과. 화면 낭독기가 바뀐 내용을 읽도록 요소는 항상 남겨 둔다. */
export default function PanelMessage({ message }: { message: Message | null }): React.JSX.Element {
  return (
    <p role="status" data-failed={message?.failed}>
      {message?.text}
    </p>
  )
}
