// src/main/ipc/security-ipc.ts
import { ipcMain, dialog } from 'electron'
import { securityManager } from './security-manager'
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
export function setupSecurityIPC() {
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

    // 3. 读取文件内容
    ipcMain.handle('fs-read-file', async (_, filePath: string) => {
        return await fs.readFile(filePath, 'utf-8')
    })
    // 1. 选择并锁定工程
    ipcMain.handle('sec-open-project', async () => {
        const { canceled, filePaths } = await dialog.showOpenDialog({
            properties: ['openDirectory']
        })
        if (canceled || filePaths.length === 0) return null

        const path = filePaths[0]
        await securityManager.lockProject(path)
        return path
    })

    // 2. 解锁并关闭
    ipcMain.handle('sec-close-project', async () => {
        await securityManager.unlockProject()
    })

    // 3. 特权操作
    ipcMain.handle('sec-write-file', async (_, { path, content }) => {
        await securityManager.privilegedWrite(path, content)
        return true
    })

    ipcMain.handle('sec-create', async (_, { path, type }) => {
        await securityManager.privilegedCreate(path, type)
        return true
    })

    ipcMain.handle('sec-delete', async (_, path) => {
        await securityManager.privilegedDelete(path)
        return true
    })
}