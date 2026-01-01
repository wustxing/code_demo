// src/main/ipc/project-ipc.ts
import { ipcMain, dialog } from 'electron'
import { fileService } from './file-service'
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
export function setupProjectIPC() {
// 2. 读取整个工程结构
    ipcMain.handle('fs-read-project-tree', async (_, rootPath: string) => {
        try {
            if (!fs.existsSync(rootPath)) throw new Error('Path not found')

            // 读取或创建工程配置文件
            // const configPath = path.join(rootPath, 'project.config.json')
            let projectInfo = { name: path.basename(rootPath), version: '1.0.0' }

            // if (fs.existsSync(configPath)) {
            //     projectInfo = await fs.readJson(configPath)
            // } else {
            //     // await fs.writeJson(configPath, projectInfo, { spaces: 2 })
            //     await securityManager.privilegedWrite(configPath,JSON.stringify(projectInfo))
            // }
            // console.log('Project Info:', projectInfo,rootPath)

            const tree = buildFileTree(rootPath)
            return { tree, projectInfo }
        } catch (error) {
            console.error(error)
            throw error
        }
    })
  // 1. 打开并选择工程
  ipcMain.handle('prj-open', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openDirectory']
    })
    if (canceled || !filePaths.length) return null
    
    const path = filePaths[0]
    await fileService.openProject(path)
    return path
  })

  // 2. 关闭
  ipcMain.handle('prj-close', () => fileService.closeProject())

  // 3. 切换锁定状态
  ipcMain.handle('prj-toggle-lock', (_, locked: boolean) => fileService.toggleLockMode(locked))

  // 4. 统一 CRUD
  ipcMain.handle('prj-write', (_, { path, content }) => fileService.writeFile(path, content))
//   ipcMain.handle('prj-create', (_, { path, type }) => fileService.createFile(path, type))
  ipcMain.handle('prj-delete', (_, path) => fileService.deleteEntry(path))
    // ✅ 新增：读取文件
  ipcMain.handle('prj-read', (_, path) => fileService.readFile(path))

  // ✅ 新增：创建 (注意参数解构)
  ipcMain.handle('prj-create', (_, { path, type }) => fileService.createEntry(path, type))
    // ✅ 新增：重命名
  // 参数接收一个对象 { oldPath, newName }
  ipcMain.handle('prj-rename', (_, { oldPath, newName }) => 
    fileService.renameEntry(oldPath, newName)
  )
}