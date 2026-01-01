import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
// 自定义 API
const api = {
  // 调用主进程检测坐标
  checkCursorOutside: () => ipcRenderer.invoke('check-cursor-outside-window'),
  activateCurrentWindow: () => ipcRenderer.invoke('activate-current-window'),


}

const lockAPI = {
  // 修改为不传参数，让后端弹窗
  selectAndOpenProject: () => ipcRenderer.invoke('lock-select-and-open'),
  openProject: (path: string) => ipcRenderer.invoke('lock-open-project', path),
  closeProject: () => ipcRenderer.invoke('lock-close-project'),
  writeFile: (path: string, content: string) => ipcRenderer.invoke('lock-write-file', { filePath: path, content }),
  delete: (path: string) => ipcRenderer.invoke('lock-delete', path),
  rename: (oldPath: string, newName: string) => ipcRenderer.invoke('lock-rename', { oldPath, newName })
}
const fsAPI = {
  // openProject: () => ipcRenderer.invoke('fs-open-project-dialog'),
  readDir: (path: string) => ipcRenderer.invoke('fs-read-project-tree', path),
  readFile: (path: string) => ipcRenderer.invoke('fs-read-file', path),
  // saveFile: (path: string, content: string) => ipcRenderer.invoke('fs-save-file', { filePath: path, content }),
  // createEntry: (parentPath: string, name: string, type: 'file' | 'directory') => 
  //   ipcRenderer.invoke('fs-create-entry', { parentPath, name, type }),
  // deleteEntry: (path: string) => ipcRenderer.invoke('fs-delete-entry', path)
}

const securityAPI = {
  openProject: () => ipcRenderer.invoke('sec-open-project'),
  closeProject: () => ipcRenderer.invoke('sec-close-project'),
  writeFile: (path: string, content: string) => ipcRenderer.invoke('sec-write-file', { path, content }),
  create: (path: string, type: 'file' | 'directory') => ipcRenderer.invoke('sec-create', { path, type }),
  delete: (path: string) => ipcRenderer.invoke('sec-delete', path),
  readDir: (path: string) => ipcRenderer.invoke('fs-read-project-tree', path),
  readFile: (path: string) => ipcRenderer.invoke('fs-read-file', path),
}

const projectAPI = {
  open: () => ipcRenderer.invoke('prj-open'),
  close: () => ipcRenderer.invoke('prj-close'),

  // 切换模式：传 true 开启独占，传 false 关闭
  toggleLock: (locked: boolean) => ipcRenderer.invoke('prj-toggle-lock', locked),

  // 统一的操作接口
  writeFile: (path: string, content: string) => ipcRenderer.invoke('prj-write', { path, content }),
  create: (path: string, type: 'file' | 'directory') => ipcRenderer.invoke('prj-create', { path, type }),
  delete: (path: string) => ipcRenderer.invoke('prj-delete', path),

  readDir: (path: string) => ipcRenderer.invoke('fs-read-project-tree', path),
  // ✅ 新增
  rename: (oldPath: string, newName: string) =>
    ipcRenderer.invoke('prj-rename', { oldPath, newName }),
  readFile: (path: string) => ipcRenderer.invoke('prj-read', path),
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
    contextBridge.exposeInMainWorld('lockAPI', lockAPI)
    contextBridge.exposeInMainWorld('fsAPI', fsAPI)
    contextBridge.exposeInMainWorld('securityAPI', securityAPI)
    contextBridge.exposeInMainWorld('projectAPI', projectAPI)

  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
  // @ts-ignore
  window.lockAPI = lockAPI
  // @ts-ignore
  window.fsAPI = fsAPI
  // @ts-ignore
  window.securityAPI = securityAPI
  // @ts-ignore
  window.projectAPI = projectAPI

}
