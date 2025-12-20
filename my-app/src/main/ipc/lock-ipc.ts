// src/main/ipc/lock-ipc.ts
import { dialog, ipcMain } from 'electron'
import { lockManager } from './lock-manager'

export function setupLockIPC() {
   // ✅ 1. 弹出系统对话框选择目录 -> 然后锁定
  ipcMain.handle('lock-select-and-open', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: '选择要独占锁定的工程目录',
      properties: ['openDirectory', 'createDirectory'] // 允许选文件夹，允许新建
    })

    if (canceled || filePaths.length === 0) {
      return null // 用户取消
    }

    const selectedPath = filePaths[0]

    // 开始锁定
    await lockManager.lockDirectory(selectedPath)

    // 返回选中的路径给前端显示
    return selectedPath
  })
  // 1. 打开并锁定工程
  ipcMain.handle('lock-open-project', async (_, dirPath: string) => {
    await lockManager.lockDirectory(dirPath)
    return true
  })

  // 2. 关闭工程（释放锁）
  ipcMain.handle('lock-close-project', async () => {
    await lockManager.unlockAll()
  })

  // 3. 特权写入 (替代 fs.writeFile)
  ipcMain.handle('lock-write-file', async (_, { filePath, content }) => {
    return await lockManager.writeLockedFile(filePath, content)
  })

  // 4. 特权删除
  ipcMain.handle('lock-delete', async (_, filePath: string) => {
    return await lockManager.deleteLockedEntry(filePath)
  })
  
  // 5. 特权重命名
  ipcMain.handle('lock-rename', async (_, { oldPath, newName }) => {
    return await lockManager.renameLockedEntry(oldPath, newName)
  })
}