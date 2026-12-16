export interface WindowApi {
  platform: string
  getVersion: () => Promise<string>
}

declare global {
  interface Window {
    api: WindowApi
  }
}
