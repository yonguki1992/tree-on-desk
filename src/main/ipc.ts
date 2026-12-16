import { app, BrowserWindow, ipcMain } from 'electron'
import type { WidgetState } from '../shared/types.ts'
import type { WidgetStore } from './store.ts'

/** 확정된 상태를 열린 모든 창에 보낸다. */
export function broadcastState(state: WidgetState): void {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send('state:changed', state)
}

export function registerIpc(store: WidgetStore): void {
  ipcMain.handle('app:get-version', () => app.getVersion())
  ipcMain.handle('state:get', () => store.get())
  ipcMain.handle('state:update', (_event, patch: unknown) => {
    // 창 위치는 Main이 창을 옮길 때만 기록한다(RendererStatePatch).
    if (typeof patch === 'object' && patch !== null && 'position' in patch) {
      throw new TypeError('창 위치는 Renderer에서 바꿀 수 없습니다.')
    }
    return store.update(patch)
  })
}
