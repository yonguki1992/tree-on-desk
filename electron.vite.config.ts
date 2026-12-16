import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

// 배포 CSP는 index.html의 script-src 'self'를 그대로 쓴다.
// 개발 서버만 React Fast Refresh 인라인 초기화 스크립트를 허용한다.
function devServerCsp(): Plugin {
  return {
    name: 'tree-on-desk:dev-csp',
    apply: 'serve',
    transformIndexHtml: (html) => html.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
  }
}

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    plugins: [react(), devServerCsp()]
  }
})
