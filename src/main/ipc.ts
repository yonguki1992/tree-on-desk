import { app, BrowserWindow, clipboard, ipcMain } from 'electron'
import type { WidgetState } from '../shared/types.ts'
import { deletePreset, savePreset } from './presets.ts'
import { logFailure, type WidgetStore } from './store.ts'
import type { TreeController } from './treeController.ts'

/** 확정된 상태를 열린 모든 창에 보낸다. */
export function broadcastState(state: WidgetState): void {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send('state:changed', state)
}

export function registerIpc(
  store: WidgetStore,
  tree: TreeController,
  showMenu: (window: BrowserWindow) => void
): void {
  ipcMain.handle('app:get-version', () => app.getVersion())
  ipcMain.handle('state:get', () => store.get())
  ipcMain.handle('state:update', (event, patch: unknown) => tree.updateFrom(event.sender, patch))

  ipcMain.handle('preset:save', (_event, name: unknown, ornaments: unknown) =>
    savePreset(store, name, ornaments)
  )
  ipcMain.handle('preset:delete', (_event, id: unknown) => deletePreset(store, id))

  // Renderer는 clipboard 모듈을 쓸 수 없어 Main이 대신 읽고 쓴다.
  ipcMain.handle('clipboard:read-text', () => clipboard.readText())
  ipcMain.handle('clipboard:write-text', (_event, text: unknown) => {
    if (typeof text !== 'string') throw new TypeError('복사할 내용은 문자열이어야 합니다.')
    return clipboard.writeText(text)
  })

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
