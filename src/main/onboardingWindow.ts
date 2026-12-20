import type { BrowserWindow, Screen } from 'electron'

type OnboardingScreen = Pick<Screen, 'getPrimaryDisplay' | 'on' | 'off'>

/**
 * 사용법 창이 열려 있는 동안 주 모니터의 작업 영역을 덮게 유지하고, 닫히면 알린다.
 * 배율·해상도·작업 표시줄이나 주 모니터가 바뀌면 다시 맞춘다. 좌표는 모두 배율을 적용한 DIP다.
 * electron은 주입받아 단위 테스트에서 대체한다.
 */
export function manageOnboardingWindow(
  win: BrowserWindow,
  screen: OnboardingScreen,
  onClosed: () => void
): void {
  const cover = (): void => win.setBounds(screen.getPrimaryDisplay().workArea)
  // 배율이 다른 모니터가 섞여 있으면 생성할 때 준 크기가 달라질 수 있어 표시한 뒤 한 번 더 맞춘다.
  win.once('show', cover)
  screen.on('display-metrics-changed', cover)
  screen.on('display-added', cover)
  screen.on('display-removed', cover)
  win.once('closed', () => {
    screen.off('display-metrics-changed', cover)
    screen.off('display-added', cover)
    screen.off('display-removed', cover)
    onClosed()
  })
}
