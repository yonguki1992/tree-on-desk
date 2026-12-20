import { app, BrowserWindow, clipboard, ipcMain } from 'electron'
import type { WebFrameMain } from 'electron'
import type { WidgetState } from '../shared/types.ts'
import { deletePreset, savePreset } from './presets.ts'
import { logFailure, type WidgetStore } from './store.ts'
import { readShareText, writeShareText } from './shareClipboard.ts'
import type { TreeController } from './treeController.ts'

/** 확정된 상태를 열린 모든 창에 보낸다. */
export function broadcastState(state: WidgetState): void {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send('state:changed', state)
}

export function registerIpc(
  store: WidgetStore,
  tree: TreeController,
  showMenu: (window: BrowserWindow) => void,
  isEditorFrame: (frame: WebFrameMain | null) => boolean
): void {
  ipcMain.handle('app:get-version', () => app.getVersion())
  ipcMain.handle('state:get', () => store.get())
  /** 사용법 창은 상태를 바꿀 일이 없으므로 위젯과 편집 창의 요청만 받는다. */
  ipcMain.handle('state:update', (event, patch: unknown) => {
    if (!tree.isSender(event.sender) && !isEditorFrame(event.senderFrame)) {
      throw new Error('위젯과 트리 꾸미기 창만 쓸 수 있습니다.')
    }
    return tree.updateFrom(event.sender, patch)
  })

  /** 프리셋과 클립보드는 편집 창의 요청만 받는다. Renderer는 clipboard 모듈을 쓸 수 없어 Main이 대신 읽고 쓴다. */
  const onEditor = (channel: string, handle: (...values: unknown[]) => unknown): void => {
    ipcMain.handle(channel, (event, ...values: unknown[]) => {
      if (!isEditorFrame(event.senderFrame)) throw new Error('트리 꾸미기 창만 쓸 수 있습니다.')
      return handle(...values)
    })
  }
  onEditor('preset:save', (name, ornaments) => savePreset(store, name, ornaments))
  onEditor('preset:delete', (id) => deletePreset(store, id))
  onEditor('clipboard:read-text', () => readShareText(clipboard))
  onEditor('clipboard:write-text', (text) => writeShareText(clipboard, text))

  ipcMain.handle('tree:get-cursor', (event) => {
    if (!tree.isSender(event.sender)) throw new Error('위젯 창만 쓸 수 있습니다.')
    return tree.getCursor()
  })
  /** 위젯 창이 보낸 요청만 처리한다. 편집·안내 창이 위젯을 옮기거나 투과시키지 못하게 한다. */
  const onTree = (channel: string, handle: (...values: unknown[]) => void): void => {
    ipcMain.on(channel, (event, ...values: unknown[]) => {
      if (tree.isSender(event.sender)) logFailure(() => handle(...values))
    })
  }
  onTree('tree:set-interactive', (value) => {
    if (typeof value === 'boolean') tree.setInteractive(value)
  })
  onTree('tree:set-shape', tree.setShape)
  onTree('tree:step-width', (steps, atCursor) => {
    if (Number.isSafeInteger(steps)) tree.stepWidth(steps as number, atCursor === true)
  })
  onTree('tree:drag-start', tree.dragStart)
  onTree('tree:drag-move', tree.dragMove)
  onTree('tree:drag-end', tree.dragEnd)
  onTree('tree:show-menu', () => {
    const win = tree.window()
    if (win) showMenu(win)
  })
}
