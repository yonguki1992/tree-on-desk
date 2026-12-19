import { useEffect } from 'react'

/** 창 연결만 확인하는 자리표시자. 오꾸는 T005, 사용법은 T007에서 바꾼다. */
export default function PlaceholderPage({ title }: { title: string }): React.JSX.Element {
  useEffect(() => {
    document.title = title
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') window.close()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [title])

  return (
    <main className="placeholder">
      <h1>{title}</h1>
      <p>준비 중입니다.</p>
      <button type="button" onClick={() => window.close()}>
        닫기
      </button>
    </main>
  )
}
