/**
 * Electron 应用集成示例
 * 展示如何在 Electron 主进程中使用文件句柄库
 */

import { app, BrowserWindow, ipcMain } from 'electron'
import { createFileSuite, createPerformanceMonitor } from '../src'
import path from 'path'

class ElectronFileManager {
  private fileSuite: ReturnType<typeof createFileSuite>
  private monitor: ReturnType<typeof createPerformanceMonitor>
  private mainWindow: BrowserWindow | null = null

  constructor() {
    // 创建完整的文件操作套件
    this.fileSuite = createFileSuite({
      maxHandles: 500,
      enableCache: true,
      enableMonitoring: true
    })
    
    // 创建性能监控器
    this.monitor = createPerformanceMonitor()
    
    this.setupIPC()
    this.setupMonitoring()
  }

  /**
   * 设置 IPC 处理器
   */
  private setupIPC() {
    // 文件读取
    ipcMain.handle('file-read', async (_, filePath: string, options?: any) => {
      const operationId = `read-${Date.now()}`
      this.monitor.startOperation('file-read', operationId)
      
      try {
        const result = await this.fileSuite.readFile(filePath, options)
        this.monitor.endOperation(operationId, true)
        return result
      } catch (error) {
        this.monitor.endOperation(operationId, false, (error as Error).message)
        throw error
      }
    })

    // 文件写入
    ipcMain.handle('file-write', async (_, filePath: string, data: any, options?: any) => {
      const operationId = `write-${Date.now()}`
      this.monitor.startOperation('file-write', operationId, { 
        fileSize: data?.length || 0 
      })
      
      try {
        const result = await this.fileSuite.writeFile(filePath, data, {
          atomic: true,
          createDirectories: true,
          ...options
        })
        this.monitor.endOperation(operationId, true)
        return result
      } catch (error) {
        this.monitor.endOperation(operationId, false, (error as Error).message)
        throw error
      }
    })

    // 批量文件操作
    ipcMain.handle('file-batch', async (_, operations: any[]) => {
      const operationId = `batch-${Date.now()}`
      this.monitor.startOperation('file-batch', operationId, { 
        operationCount: operations.length 
      })
      
      try {
        const result = await this.fileSuite.batchExecute(operations)
        this.monitor.endOperation(operationId, true)
        return result
      } catch (error) {
        this.monitor.endOperation(operationId, false, (error as Error).message)
        throw error
      }
    })

    // 智能写入
    ipcMain.handle('file-smart-write', async (_, filePath: string, data: any, options?: any) => {
      const operationId = `smart-write-${Date.now()}`
      this.monitor.startOperation('smart-write', operationId)
      
      try {
        const result = await this.fileSuite.advanced.smartWrite(filePath, data, options)
        this.monitor.endOperation(operationId, true)
        return result
      } catch (error) {
        this.monitor.endOperation(operationId, false, (error as Error).message)
        throw error
      }
    })

    // 文件分析
    ipcMain.handle('file-analyze', async (_, filePath: string) => {
      return this.fileSuite.advanced.analyzeFile(filePath)
    })

    // 获取性能统计
    ipcMain.handle('file-stats', async () => {
      return this.fileSuite.getStats()
    })

    // 获取性能报告
    ipcMain.handle('performance-report', async () => {
      return this.monitor.getPerformanceReport()
    })

    // 文件监听控制
    ipcMain.handle('file-watch-start', async (_, paths: string[], options?: any) => {
      await this.fileSuite.manager.startWatching(paths, options)
      return { success: true }
    })

    ipcMain.handle('file-watch-stop', async () => {
      await this.fileSuite.manager.stopWatching()
      return { success: true }
    })
  }

  /**
   * 设置性能监控
   */
  private setupMonitoring() {
    // 开始监控
    this.monitor.startMonitoring(3000) // 3秒间隔

    // 设置告警阈值
    this.monitor.setAlertThreshold('operationTime', 1000) // 1秒
    this.monitor.setAlertThreshold('memoryUsage', 200 * 1024 * 1024) // 200MB
    this.monitor.setAlertThreshold('openHandles', 200)

    // 监听告警
    this.monitor.on('alert', (alert) => {
      console.warn('🚨 文件操作告警:', alert.message)
      
      // 发送告警到渲染进程
      if (this.mainWindow) {
        this.mainWindow.webContents.send('performance-alert', alert)
      }
    })

    // 监听文件变化
    this.fileSuite.manager.on('fileChange', (event) => {
      console.log('📁 文件变化:', event.type, event.path)
      
      // 发送文件变化事件到渲染进程
      if (this.mainWindow) {
        this.mainWindow.webContents.send('file-change', event)
      }
    })

    // 应用退出时清理
    app.on('will-quit', async () => {
      await this.cleanup()
    })
  }

  /**
   * 设置主窗口引用
   */
  setMainWindow(window: BrowserWindow) {
    this.mainWindow = window
  }

  /**
   * 清理资源
   */
  async cleanup() {
    console.log('🧹 清理文件管理器资源...')
    
    try {
      await this.fileSuite.cleanup()
      this.monitor.stopMonitoring()
      await this.monitor.cleanup()
      console.log('✅ 资源清理完成')
    } catch (error) {
      console.error('❌ 资源清理失败:', error)
    }
  }
}

// 导出单例实例
export const fileManager = new ElectronFileManager()

/**
 * 创建带文件管理功能的窗口
 */
export function createFileManagedWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  })

  // 设置主窗口引用
  fileManager.setMainWindow(mainWindow)

  return mainWindow
}

/**
 * 预加载脚本内容
 */
export const preloadScript = `
const { contextBridge, ipcRenderer } = require('electron')

// 暴露文件操作API到渲染进程
contextBridge.exposeInMainWorld('fileAPI', {
  // 基础文件操作
  readFile: (filePath, options) => ipcRenderer.invoke('file-read', filePath, options),
  writeFile: (filePath, data, options) => ipcRenderer.invoke('file-write', filePath, data, options),
  
  // 批量操作
  batchExecute: (operations) => ipcRenderer.invoke('file-batch', operations),
  
  // 高级操作
  smartWrite: (filePath, data, options) => ipcRenderer.invoke('file-smart-write', filePath, data, options),
  analyzeFile: (filePath) => ipcRenderer.invoke('file-analyze', filePath),
  
  // 监控和统计
  getStats: () => ipcRenderer.invoke('file-stats'),
  getPerformanceReport: () => ipcRenderer.invoke('performance-report'),
  
  // 文件监听
  startWatching: (paths, options) => ipcRenderer.invoke('file-watch-start', paths, options),
  stopWatching: () => ipcRenderer.invoke('file-watch-stop'),
  
  // 事件监听
  onFileChange: (callback) => {
    ipcRenderer.on('file-change', (_, event) => callback(event))
  },
  onPerformanceAlert: (callback) => {
    ipcRenderer.on('performance-alert', (_, alert) => callback(alert))
  },
  
  // 移除监听器
  removeAllListeners: (channel) => {
    ipcRenderer.removeAllListeners(channel)
  }
})
`

// 使用示例
export const rendererUsageExample = `
// 在渲染进程中使用
async function exampleUsage() {
  try {
    // 读取文件
    const result = await window.fileAPI.readFile('./config.json')
    if (result.success) {
      console.log('配置文件内容:', result.data)
    }
    
    // 智能写入
    await window.fileAPI.smartWrite('./output.txt', 'Hello Electron!')
    
    // 批量操作
    const batchResult = await window.fileAPI.batchExecute([
      { type: 'write', path: './file1.txt', data: 'Content 1' },
      { type: 'write', path: './file2.txt', data: 'Content 2' }
    ])
    
    // 获取性能统计
    const stats = await window.fileAPI.getStats()
    console.log('文件操作统计:', stats)
    
    // 监听文件变化
    window.fileAPI.onFileChange((event) => {
      console.log('文件已变化:', event.path)
    })
    
    // 监听性能告警
    window.fileAPI.onPerformanceAlert((alert) => {
      console.warn('性能告警:', alert.message)
    })
    
    // 开始文件监听
    await window.fileAPI.startWatching(['./src', './config'], {
      ignored: ['**/node_modules/**']
    })
    
  } catch (error) {
    console.error('文件操作失败:', error)
  }
}

// 执行示例
exampleUsage()
`

export default fileManager