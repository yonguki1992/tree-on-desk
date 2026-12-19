import WidgetPage from './pages/WidgetPage'

// 해시 라우팅 진입점. 지금은 위젯(#/)만 있고 #/editor, #/onboarding은 T005·T007에서 더한다.
export default function App(): React.JSX.Element {
  return <WidgetPage />
}
