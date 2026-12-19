import { contextBridge, ipcRenderer } from 'electron'
import type { Point, WidgetState } from '../shared/types'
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
  },
  tree: {
    setInteractive: (interactive) => ipcRenderer.send('tree:set-interactive', interactive),
    getCursor: () => ipcRenderer.invoke('tree:get-cursor'),
    onCursor: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, point: Point): void => listener(point)
      ipcRenderer.on('tree:cursor', handler)
      return () => ipcRenderer.off('tree:cursor', handler)
    },
    dragStart: () => ipcRenderer.send('tree:drag-start'),
    dragMove: () => ipcRenderer.send('tree:drag-move'),
    dragEnd: () => ipcRenderer.send('tree:drag-end'),
    showMenu: () => ipcRenderer.send('tree:show-menu'),
    stepWidth: (steps, atCursor) => ipcRenderer.send('tree:step-width', steps, atCursor)
  }
}

contextBridge.exposeInMainWorld('api', api)
