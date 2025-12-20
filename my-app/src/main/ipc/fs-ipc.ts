// src/main/ipc/fs-ipc.ts
import { ipcMain, dialog, BrowserWindow, shell } from 'electron'
import fs from 'fs-extra' // 建议安装 fs-extra: npm install fs-extra @types/fs-extra
import path from 'path'

// 定义文件节点类型
export interface FileNode {
  name: string
  path: string
  type: 'file' | 'directory'
  children?: FileNode[]
}

// 忽略列表
const IGNORE_LIST = ['.git', 'node_modules', '.DS_Store']

// 递归构建文件树
const buildFileTree = (dirPath: string): FileNode[] => {
  const stats = fs.statSync(dirPath)
  if (!stats.isDirectory()) return []

  const children = fs.readdirSync(dirPath)
    .filter(name => !IGNORE_LIST.includes(name))
    .map(name => {
      const fullPath = path.join(dirPath, name)
      const fileStats = fs.statSync(fullPath)
      
      const node: FileNode = {
        name,
        path: fullPath,
        type: fileStats.isDirectory() ? 'directory' : 'file'
      }

      if (node.type === 'directory') {
        node.children = buildFileTree(fullPath)
      }
      return node
    })

  // 排序：文件夹在前，文件在后
  return children.sort((a, b) => {
    if (a.type === b.type) return a.name.localeCompare(b.name)
    return a.type === 'directory' ? -1 : 1
  })
}

export function setupFsIPC() {
  
  // 1. 打开工程目录
  ipcMain.handle('fs-open-project-dialog', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openDirectory']
    })
    if (canceled) return null
    return filePaths[0]
  })

  // 2. 读取整个工程结构
  ipcMain.handle('fs-read-project-tree', async (_, rootPath: string) => {
    try {
      if (!fs.existsSync(rootPath)) throw new Error('Path not found')
      
      // 读取或创建工程配置文件
      const configPath = path.join(rootPath, 'project.config.json')
      let projectInfo = { name: path.basename(rootPath), version: '1.0.0' }
      
      if (fs.existsSync(configPath)) {
        projectInfo = await fs.readJson(configPath)
      } else {
        await fs.writeJson(configPath, projectInfo, { spaces: 2 })
      }

      const tree = buildFileTree(rootPath)
      return { tree, projectInfo }
    } catch (error) {
      console.error(error)
      throw error
    }
  })

  // 3. 读取文件内容
  ipcMain.handle('fs-read-file', async (_, filePath: string) => {
    return await fs.readFile(filePath, 'utf-8')
  })

  // 4. 保存文件
  ipcMain.handle('fs-save-file', async (_, { filePath, content }) => {
    return await fs.writeFile(filePath, content, 'utf-8')
  })

  // 5. 创建文件或文件夹
  ipcMain.handle('fs-create-entry', async (_, { parentPath, name, type }) => {
    const fullPath = path.join(parentPath, name)
    if (fs.existsSync(fullPath)) throw new Error('File already exists')
    
    if (type === 'directory') {
      await fs.ensureDir(fullPath)
    } else {
      await fs.ensureFile(fullPath)
    }
    return fullPath
  })

  // 6. 删除
  ipcMain.handle('fs-delete-entry', async (_, filePath: string) => {
    // 移入回收站 (比直接删除更安全)
    // return await shell.trashedItem(filePath)
    // 或者直接删除: 
    return await fs.remove(filePath)
  })
}