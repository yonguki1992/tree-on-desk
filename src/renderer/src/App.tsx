import EditorPage from './pages/EditorPage'
import OnboardingPage from './pages/OnboardingPage'
import SnowfallPage from './pages/SnowfallPage'
import WidgetPage from './pages/WidgetPage'

// 창마다 다른 해시로 같은 번들을 연다(src/main/windows.ts).
export default function App(): React.JSX.Element {
  switch (window.location.hash) {
    case '#/editor':
      return <EditorPage />
    case '#/onboarding':
      return <OnboardingPage />
    case '#/snowfall':
      return <SnowfallPage />
    default:
      return <WidgetPage />
  }
}
