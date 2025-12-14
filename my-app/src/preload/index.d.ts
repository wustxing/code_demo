import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      checkCursorOutside: () => Promise<boolean>
      activateCurrentWindow: () => Promise<boolean>
    }
  }
}
