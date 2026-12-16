import { contextBridge, ipcRenderer } from 'electron'
import type { WidgetState } from '../shared/types'
import type { WindowApi } from './api'

// Renderer에는 ipcRenderer를 직접 노출하지 않고 허용된 호출만 window.api로 연다.
const api: WindowApi = {
  platform: process.platform,
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  getState: () => ipcRenderer.invoke('state:get'),
  updateState: (patch) => ipcRenderer.invoke('state:update', patch),
  onStateChanged: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, state: WidgetState): void => listener(state)
    ipcRenderer.on('state:changed', handler)
    return () => ipcRenderer.off('state:changed', handler)
  }
}

contextBridge.exposeInMainWorld('api', api)
