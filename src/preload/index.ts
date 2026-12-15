import { contextBridge, ipcRenderer } from 'electron'
import type { WindowApi } from './api'

// Renderer에는 ipcRenderer를 직접 노출하지 않고 허용된 호출만 window.api로 연다.
const api: WindowApi = {
  platform: process.platform,
  getVersion: () => ipcRenderer.invoke('app:get-version')
}

contextBridge.exposeInMainWorld('api', api)
