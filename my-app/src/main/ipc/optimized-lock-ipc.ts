// 优化后的 IPC 处理器 - 减少通信开销
import { dialog, ipcMain } from 'electron'
import { optimizedSecurityManager } from './optimized-security-manager'

// 📊 IPC 调用统计
interface IPCStats {
  totalCalls: number
  cacheHits: number
  avgResponseTime: number
  methodStats: Record<string, { count: number; totalTime: number }>
}

const ipcStats: IPCStats = {
  totalCalls: 0,
  cacheHits: 0,
  avgResponseTime: 0,
  methodStats: {}
}

/**
 * 创建带统计的 IPC 处理器
 */
function createStatHandler<T extends any[], R>(
  method: string,
  handler: (...args: T) => Promise<R>
) {
  return async (...args: T): Promise<R> => {
    const startTime = Date.now()
    
    try {
      const result = await handler(...args)
      
      // 更新统计
      const duration = Date.now() - startTime
      updateIPCStats(method, duration)
      
      return result
    } catch (error) {
      const duration = Date.now() - startTime
      updateIPCStats(method, duration, true)
      throw error
    }
  }
}

function updateIPCStats(method: string, duration: number, isError = false) {
  ipcStats.totalCalls++
  
  if (!ipcStats.methodStats[method]) {
    ipcStats.methodStats[method] = { count: 0, totalTime: 0 }
  }
  
  ipcStats.methodStats[method].count++
  ipcStats.methodStats[method].totalTime += duration
  
  ipcStats.avgResponseTime = 
    Object.values(ipcStats.methodStats).reduce((sum, stat) => sum + stat.totalTime, 0) / 
    ipcStats.totalCalls
}

export function setupOptimizedLockIPC() {
  
  // 🚀 优化 1: 项目锁定 - 添加预检查
  ipcMain.handle('optimized-lock-select-and-open', createStatHandler(
    'optimized-lock-select-and-open',
    async () => {
      const { canceled, filePaths } = await dialog.showOpenDialog({
        title: '选择要锁定的工程目录',
        properties: ['openDirectory', 'createDirectory']
      })

      if (canceled || filePaths.length === 0) {
        return null
      }

      const selectedPath = filePaths[0]
      
      // 预检查：快速验证目录可访问性
      try {
        await optimizedSecurityManager.privilegedWrite(
          selectedPath + '/.lock-test', 
          'test'
        )
        // 清理测试文件
        await optimizedSecurityManager.privilegedDelete(
          selectedPath + '/.lock-test'
        )
      } catch (error) {
        throw new Error(`目录权限不足或被占用: ${selectedPath}`)
      }

      // 开始锁定
      await optimizedSecurityManager.lockProject(selectedPath)
      return selectedPath
    }
  ))

  // 🚀 优化 2: 批量文件操作
  ipcMain.handle('optimized-batch-write', createStatHandler(
    'optimized-batch-write',
    async (operations: Array<{ filePath: string; content: string }>) => {
      // 按目录分组，减少锁定/解锁次数
      const operationsByDir = new Map<string, Array<{ filePath: string; content: string }>>()
      
      operations.forEach(op => {
        const dir = require('path').dirname(op.filePath)
        if (!operationsByDir.has(dir)) {
          operationsByDir.set(dir, [])
        }
        operationsByDir.get(dir)!.push(op)
      })

      // 并行处理每个目录的操作
      const promises = Array.from(operationsByDir.entries()).map(async ([dir, ops]) => {
        // 一次性解锁目录
        // await optimizedSecurityManager.unlockSingleFile(dir)
        
        try {
          // 批量写入文件
          await Promise.all(
            ops.map(op => optimizedSecurityManager.privilegedWrite(op.filePath, op.content))
          )
        } finally {
          // 重新锁定目录
          // await optimizedSecurityManager.lockSingleFile(dir)
        }
      })

      await Promise.all(promises)
      return { success: true, count: operations.length }
    }
  ))

  // 🚀 优化 3: 智能读取（带缓存）
  const readCache = new Map<string, { content: string; timestamp: number }>()
  const CACHE_TTL = 5000 // 5秒缓存

  ipcMain.handle('optimized-read-file', createStatHandler(
    'optimized-read-file',
    async (filePath: string, useCache = true) => {
      // 检查缓存
      if (useCache && readCache.has(filePath)) {
        const cached = readCache.get(filePath)!
        if (Date.now() - cached.timestamp < CACHE_TTL) {
          ipcStats.cacheHits++
          return cached.content
        }
      }

      // 读取文件
      const fs = require('fs-extra')
      const content = await fs.readFile(filePath, 'utf-8')
      
      // 更新缓存
      readCache.set(filePath, { content, timestamp: Date.now() })
      
      return content
    }
  ))

  // 🚀 优化 4: 流式大文件操作
  ipcMain.handle('optimized-stream-write', createStatHandler(
    'optimized-stream-write',
    async (filePath: string, chunks: string[]) => {
      const fs = require('fs-extra')
      const path = require('path')
      
      const dir = path.dirname(filePath)
      
      // 临时解锁
      // await optimizedSecurityManager.unlockSingleFile(dir)
      // await optimizedSecurityManager.unlockSingleFile(filePath)
      
      try {
        // 使用流式写入
        const writeStream = fs.createWriteStream(filePath)
        
        for (const chunk of chunks) {
          await new Promise<void>((resolve, reject) => {
            writeStream.write(chunk, (error) => {
              if (error) reject(error)
              else resolve()
            })
          })
        }
        
        await new Promise<void>((resolve) => {
          writeStream.end(() => resolve())
        })
        
      } finally {
        // 重新锁定
        // await optimizedSecurityManager.lockSingleFile(filePath)
        // await optimizedSecurityManager.lockSingleFile(dir)
      }
      
      return { success: true, size: chunks.join('').length }
    }
  ))

  // 🚀 优化 5: 基础操作（保持兼容性）
  ipcMain.handle('optimized-lock-open-project', createStatHandler(
    'optimized-lock-open-project',
    async (_, dirPath: string) => {
      await optimizedSecurityManager.lockProject(dirPath)
      return true
    }
  ))

  ipcMain.handle('optimized-lock-close-project', createStatHandler(
    'optimized-lock-close-project',
    async () => {
      await optimizedSecurityManager.unlockProject()
      return optimizedSecurityManager.getPerformanceStats()
    }
  ))

  ipcMain.handle('optimized-lock-write-file', createStatHandler(
    'optimized-lock-write-file',
    async (_, { filePath, content }) => {
      await optimizedSecurityManager.privilegedWrite(filePath, content)
      return true
    }
  ))

  ipcMain.handle('optimized-lock-delete', createStatHandler(
    'optimized-lock-delete',
    async (_, filePath: string) => {
      await optimizedSecurityManager.privilegedDelete(filePath)
      return true
    }
  ))

  ipcMain.handle('optimized-lock-rename', createStatHandler(
    'optimized-lock-rename',
    async (_, { oldPath, newName }) => {
      const newPath = require('path').join(require('path').dirname(oldPath), newName)
      await optimizedSecurityManager.privilegedRename(oldPath, newPath)
      return newPath
    }
  ))

  // 📊 性能监控接口
  ipcMain.handle('get-performance-stats', () => {
    return {
      ipc: ipcStats,
      security: optimizedSecurityManager.getPerformanceStats(),
      cache: {
        size: readCache.size,
        hitRate: ipcStats.totalCalls > 0 ? (ipcStats.cacheHits / ipcStats.totalCalls) * 100 : 0
      }
    }
  })

  // 🧹 缓存清理
  ipcMain.handle('clear-cache', () => {
    readCache.clear()
    return { success: true }
  })
}

// 定期清理过期缓存
setInterval(() => {
  const now = Date.now()
  for (const [key, value] of readCache.entries()) {
    if (now - value.timestamp > CACHE_TTL) {
      readCache.delete(key)
    }
  }
}, CACHE_TTL)