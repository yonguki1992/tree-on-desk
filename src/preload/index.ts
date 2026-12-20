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
  },
  presets: {
    save: (name, ornaments) => ipcRenderer.invoke('preset:save', name, ornaments),
    delete: (id) => ipcRenderer.invoke('preset:delete', id)
  },
  clipboard: {
    readText: () => ipcRenderer.invoke('clipboard:read-text'),
    writeText: (text) => ipcRenderer.invoke('clipboard:write-text', text)
  },
  tree: {
    setInteractive: (interactive) => ipcRenderer.send('tree:set-interactive', interactive),
    getCursor: () => ipcRenderer.invoke('tree:get-cursor'),
    setShape: (key, view, rects) => ipcRenderer.send('tree:set-shape', key, view, rects),
    dragStart: () => ipcRenderer.send('tree:drag-start'),
    dragMove: () => ipcRenderer.send('tree:drag-move'),
    dragEnd: () => ipcRenderer.send('tree:drag-end'),
    showMenu: () => ipcRenderer.send('tree:show-menu'),
    stepWidth: (steps, atCursor) => ipcRenderer.send('tree:step-width', steps, atCursor)
  }
}

contextBridge.exposeInMainWorld('api', api)
