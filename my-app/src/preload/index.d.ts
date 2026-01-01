import { ElectronAPI } from '@electron-toolkit/preload'

export interface SecurityAPI {
  /**
   * 打开系统弹窗选择文件夹，并开启 ACL 独占锁定
   * @returns 选中的文件夹路径，如果取消则返回 null
   */
  openProject: () => Promise<string | null>;

  /**
   * 释放所有锁并关闭工程
   */
  closeProject: () => Promise<void>;

  /**
   * 【特权】写入文件内容
   * 即使文件被系统锁定为只读，此方法仍可写入
   */
  writeFile: (path: string, content: string) => Promise<boolean>;

  /**
   * 【特权】创建文件或文件夹
   * @param path 完整路径
   * @param type 类型
   */
  create: (path: string, type: 'file' | 'directory') => Promise<boolean>;

  /**
   * 【特权】删除文件或文件夹
   */
  delete: (path: string) => Promise<boolean>;

  /**
   * 读取目录下的文件列表 (用于 UI 显示)
   */
  readDir: (path: string) => Promise<{ tree: FileNode[], projectInfo: string }>;
  readFile: (path: string) => Promise<string>;
}
interface ProjectAPI {
  open: () => Promise<string | null>;
  close: () => Promise<void>;
  toggleLock: (locked: boolean) => Promise<boolean>;
  writeFile: (path: string, content: string) => Promise<void>;
  create: (path: string, type: 'file' | 'directory') => Promise<void>;
  delete: (path: string) => Promise<void>;
  readDir: (path: string) => Promise<{ tree: FileNode[], projectInfo: string }>;
  rename: (oldPath: string, newName: string) => Promise<string>;
  readFile: (path: string) => Promise<string>;
}
declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      checkCursorOutside: () => Promise<boolean>
      activateCurrentWindow: () => Promise<boolean>
    },
    lockAPI: {
      selectAndOpenProject: () => Promise<string | null>;
      openProject: (path: string) => Promise<boolean>;
      closeProject: () => Promise<void>;
      writeFile: (path: string, content: string) => Promise<boolean>;
      delete: (path: string) => Promise<void>;
      rename: (oldPath: string, newName: string) => Promise<string>;

    },
    // 假设你还需要读取目录和文件内容（复用之前的 fsAPI 或 fileExplorerAPI）
    // fileExplorerAPI?: {
    //   readDir: (path: string) => Promise<any[]>;
    //   openFile: (path: string) => Promise<void>; // 这里演示只负责打开外部，读取内容需另加
    // };
    // 简单的读取文件内容 API (如果没有请在 preload 补充)
    // fsAPI: {
    //   readFile: (path: string) => Promise<string>;
    //   readDir: (path: string) => Promise<any[]>; // 简化版读目录
    // },
    securityAPI: SecurityAPI;
    projectAPI:ProjectAPI

  }
}
