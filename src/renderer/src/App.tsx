import PlaceholderPage from './pages/PlaceholderPage'
import WidgetPage from './pages/WidgetPage'

// 창마다 다른 해시로 같은 번들을 연다(src/main/windows.ts).
export default function App(): React.JSX.Element {
  switch (window.location.hash) {
    case '#/editor':
      return <PlaceholderPage title="오꾸" />
    case '#/onboarding':
      return <PlaceholderPage title="사용법" />
    default:
      return <WidgetPage />
  }
}
