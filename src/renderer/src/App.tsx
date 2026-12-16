import { useEffect, useState } from 'react'

// 해시 라우팅 진입점. T001에서는 위젯 자리표시자만 그린다.
export default function App(): React.JSX.Element {
  const [version, setVersion] = useState('')

  useEffect(() => {
    void window.api.getVersion().then(setVersion)
  }, [])

  return (
    <main className="widget" data-route={window.location.hash || '#/'}>
      <div className="placeholder-tree" aria-label="트리 자리표시자" />
      <p className="caption">
        Tree on Desk {version && `v${version}`} · {window.api.platform}
      </p>
    </main>
  )
}
