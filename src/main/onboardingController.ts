import type { BrowserWindow, Screen } from 'electron'

interface Options {
  screen: Pick<Screen, 'getPrimaryDisplay' | 'on' | 'off'>
  createWindow: () => BrowserWindow
  hasSeen: () => boolean
  /** 사용자가 창을 닫았을 때만 부른다. 다 보기 전에 앱을 끝내거나 창이 고장 나면 부르지 않는다. */
  markSeen: () => void
  isQuitting: () => boolean
}

/** 다른 이동이 시작돼 취소된 로드. 실패가 아니다. */
const ERR_ABORTED = -3

/** 사용법 창을 하나만 열고 주 모니터의 작업 영역을 덮게 유지한다. electron은 주입받아 단위 테스트에서 대체한다. */
export function createOnboardingController({
  screen,
  createWindow,
  hasSeen,
  markSeen,
  isQuitting
}: Options) {
  let win: BrowserWindow | null = null

  function open(): void {
    if (win) {
      win.show()
      win.focus()
      return
    }
    const opened = createWindow()
    win = opened
    let failed = false

    // 좌표는 모두 배율을 적용한 DIP다.
    const cover = (): void => opened.setBounds(screen.getPrimaryDisplay().workArea)
    // 배율이 다른 모니터가 섞여 있으면 생성할 때 준 크기가 달라질 수 있어 표시한 뒤 한 번 더 맞춘다.
    opened.once('show', cover)
    screen.on('display-metrics-changed', cover)
    screen.on('display-added', cover)
    screen.on('display-removed', cover)

    /** 화면이 없으면 ESC와 버튼을 쓸 수 없다. 항상 위 창이 남지 않게 없애고 메뉴에서 새로 열 수 있게 한다. */
    const discard = (reason: string): void => {
      if (failed) return
      failed = true
      console.error(`사용법 창을 닫습니다. ${reason}`)
      // 이벤트를 보낸 webContents를 그 처리 중에 없애지 않는다.
      setImmediate(() => {
        if (!opened.isDestroyed()) opened.destroy()
      })
    }
    opened.webContents.on('did-fail-load', (_event, code, description, _url, isMainFrame) => {
      if (isMainFrame && code !== ERR_ABORTED) discard(`불러오기 실패: ${description} (${code})`)
    })
    opened.webContents.on('render-process-gone', (_event, { reason, exitCode }) =>
      discard(`화면 프로세스 종료: ${reason} (${exitCode})`)
    )

    opened.once('closed', () => {
      screen.off('display-metrics-changed', cover)
      screen.off('display-added', cover)
      screen.off('display-removed', cover)
      win = null
      if (!failed && !isQuitting() && !hasSeen()) markSeen()
    })
  }

  return {
    open,
    /** 본 적이 없을 때만 연다. 위젯이 표시되기 전에 메뉴로 이미 보고 닫았으면 다시 열지 않는다. */
    openIfUnseen(): void {
      if (!hasSeen()) open()
    }
  }
}
