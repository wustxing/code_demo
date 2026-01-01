// 优化后的安全管理器 - 统一锁定机制
import { exec } from 'child_process'
import { promisify } from 'util'
import path from 'path'
import fs from 'fs-extra'
import chokidar from 'chokidar'

const execAsync = promisify(exec)

// 🚫 黑名单列表 - 扩展更多以提升性能
const IGNORE_DIRS = ['.git', 'node_modules', 'dist', 'build', '.vscode', '.idea', 'coverage', '.nyc_output', 'tmp', 'temp']
const IGNORE_FILES = ['*.log', '*.tmp', '.DS_Store', 'Thumbs.db']

// 📊 性能统计
interface PerformanceStats {
  lockCacheHits: number
  lockCacheMisses: number
  totalOperations: number
  avgOperationTime: number
}

export class OptimizedSecurityManager {
  private rootPath = ''
  private watcher: chokidar.FSWatcher | null = null
  private isWindows = process.platform === 'win32'
  
  // 🔥 新增：锁定缓存和批量操作
  private lockCache = new Map<string, boolean>() // 缓存锁定状态
  private pendingOperations = new Map<string, (() => void)[]>() // 待执行操作队列
  private batchTimeout: NodeJS.Timeout | null = null
  private readonly BATCH_DELAY = 100 // 100ms 批量延迟
  
  // 📊 性能统计
  private stats: PerformanceStats = {
    lockCacheHits: 0,
    lockCacheMisses: 0,
    totalOperations: 0,
    avgOperationTime: 0
  }

  /**
   * 🔒 优化的锁定模式
   */
  async lockProject(dirPath: string) {
    const startTime = Date.now()
    this.rootPath = dirPath
    console.log(`🛡️ 开启优化锁定模式: ${dirPath}`)

    // 1. 预扫描并缓存锁定状态
    await this.preScanAndLock(dirPath)
    
    // 2. 启动轻量级监听器
    this.startOptimizedSentry(dirPath)
    
    // 3. 启动批量处理
    this.startBatchProcessor()
    
    console.log(`🚀 锁定完成，耗时: ${Date.now() - startTime}ms`)
  }

  /**
   * 🔓 解锁模式
   */
  async unlockProject() {
    if (!this.rootPath) return

    console.log(`🔓 正在解除锁定...`)
    
    // 1. 停止批量处理
    if (this.batchTimeout) {
      clearTimeout(this.batchTimeout)
      this.batchTimeout = null
    }
    
    // 2. 执行剩余的批量操作
    await this.flushPendingOperations()
    
    // 3. 关闭监听器
    if (this.watcher) {
      await this.watcher.close()
      this.watcher = null
    }

    // 4. 批量解锁
    await this.batchUnlock(this.rootPath)
    
    // 5. 清理缓存
    this.lockCache.clear()
    this.pendingOperations.clear()
    
    console.log('📊 性能统计:', this.stats)
    this.rootPath = ''
  }

  /**
   * ✏️ 优化的特权写入 - 使用缓存和批量操作
   */
  async privilegedWrite(filePath: string, content: string) {
    const startTime = Date.now()
    
    // 1. 检查缓存状态
    const isLocked = this.getCachedLockState(filePath)
    
    // 2. 如果已锁定，直接写入；否则解锁后写入
    if (!isLocked) {
      await this.unlockSingleFile(filePath)
    }

    try {
      await fs.writeFile(filePath, content, 'utf-8')
      
      // 3. 更新缓存
      this.setCachedLockState(filePath, true)
      
    } finally {
      // 4. 如果原本未锁定，重新锁定
      if (!isLocked) {
        this.queueLockOperation(filePath)
      }
    }
    
    this.updateStats(Date.now() - startTime)
  }

  /**
   * 🗑️ 优化的特权删除
   */
  async privilegedDelete(targetPath: string) {
    const parentDir = path.dirname(targetPath)
    
    // 1. 批量解锁
    await this.batchUnlockSingle(targetPath)
    await this.batchUnlockSingle(parentDir)

    try {
      await fs.remove(targetPath)
      
      // 2. 清理缓存
      this.clearCachedLockState(targetPath)
      
    } finally {
      // 3. 重新锁定父目录
      this.queueLockOperation(parentDir)
    }
  }

  // =========================================
  //  优化核心方法
  // =========================================

  /**
   * 预扫描并建立锁定缓存
   */
  private async preScanAndLock(basePath: string) {
    const items = await fs.readdir(basePath, { withFileTypes: true })
    
    const lockPromises: Promise<void>[] = []
    
    for (const item of items) {
      const fullPath = path.join(basePath, item.name)
      
      // 检查黑名单
      if (this.shouldIgnore(item.name, item.isDirectory())) {
        continue
      }
      
      if (item.isDirectory()) {
        // 目录：递归锁定（一次性操作）
        lockPromises.push(this.applySystemLock(fullPath, true, true))
        this.setCachedLockState(fullPath, true)
      } else {
        // 文件：单文件锁定
        lockPromises.push(this.lockSingleFile(fullPath))
        this.setCachedLockState(fullPath, true)
      }
    }
    
    // 并行执行所有锁定操作
    await Promise.all(lockPromises)
    
    // 锁定根目录
    await this.lockSingleFile(basePath)
    this.setCachedLockState(basePath, true)
  }

  /**
   * 启动优化的哨兵模式
   */
  private startOptimizedSentry(dirPath: string) {
    this.watcher = chokidar.watch(dirPath, {
      ignored: [
        ...IGNORE_DIRS.map(dir => `**/${dir}/**`),
        ...IGNORE_FILES,
        /(^|[\/\\])\../
      ],
      ignoreInitial: true,
      persistent: true,
      awaitWriteFinish: {
        stabilityThreshold: 100, // 降低延迟
        pollInterval: 50
      }
    })

    // 批量处理新文件
    this.watcher.on('add', (filePath) => {
      this.queueLockOperation(filePath)
    })
    
    this.watcher.on('addDir', (dirPath) => {
      this.queueLockOperation(dirPath)
    })
    
    this.watcher.on('error', error => {
      console.error(`Watcher error: ${error}`)
    })
  }

  /**
   * 批量处理器
   */
  private startBatchProcessor() {
    this.batchTimeout = setInterval(() => {
      this.flushPendingOperations()
    }, this.BATCH_DELAY)
  }

  /**
   * 将锁定操作加入队列
   */
  private queueLockOperation(targetPath: string) {
    if (!this.pendingOperations.has(targetPath)) {
      this.pendingOperations.set(targetPath, [])
    }
    
    // 避免重复队列
    const operations = this.pendingOperations.get(targetPath)!
    if (operations.length === 0) {
      operations.push(async () => {
        await this.lockSingleFile(targetPath)
        this.setCachedLockState(targetPath, true)
      })
    }
  }

  /**
   * 执行待处理的批量操作
   */
  private async flushPendingOperations() {
    if (this.pendingOperations.size === 0) return
    
    const operations = Array.from(this.pendingOperations.entries())
    this.pendingOperations.clear()
    
    // 并行执行所有操作
    const promises = operations.map(async ([path, ops]) => {
      for (const op of ops) {
        try {
          await op()
        } catch (error) {
          console.warn(`批量操作失败: ${path}`, error)
        }
      }
    })
    
    await Promise.allSettled(promises)
  }

  /**
   * 批量解锁
   */
  private async batchUnlock(basePath: string) {
    if (this.isWindows) {
      // Windows: 一次性移除整个目录的权限
      const cmd = `icacls "${basePath}" /remove:d Everyone /T /C /Q`
      try { await execAsync(cmd) } catch (e) { }
    } else {
      // Unix: 批量修改权限
      const cmd = `chmod -R u+w "${basePath}"`
      try { await execAsync(cmd) } catch (e) { }
    }
  }

  private async batchUnlockSingle(targetPath: string) {
    if (!this.getCachedLockState(targetPath)) return // 已解锁则跳过
    
    await this.unlockSingleFile(targetPath)
    this.setCachedLockState(targetPath, false)
  }

  // =========================================
  //  缓存和工具方法
  // =========================================

  private shouldIgnore(name: string, isDir: boolean): boolean {
    if (IGNORE_DIRS.includes(name)) return true
    if (!isDir && IGNORE_FILES.some(pattern => name.match(pattern.replace('*', '.*')))) return true
    return false
  }

  private getCachedLockState(path: string): boolean {
    return this.lockCache.get(path) || false
  }

  private setCachedLockState(path: string, isLocked: boolean) {
    this.lockCache.set(path, isLocked)
  }

  private clearCachedLockState(path: string) {
    this.lockCache.delete(path)
  }

  private updateStats(operationTime: number) {
    this.stats.totalOperations++
    this.stats.avgOperationTime = 
      (this.stats.avgOperationTime * (this.stats.totalOperations - 1) + operationTime) / 
      this.stats.totalOperations
  }

  // =========================================
  //  底层系统命令（保持原有逻辑）
  // =========================================

  private async applySystemLock(targetPath: string, isLock: boolean, recursive: boolean) {
    if (this.isWindows) {
      const perm = isLock 
        ? '/deny Everyone:(OI)(CI)(DE,DC,WD,AD,WEA,WA)' 
        : '/remove:d Everyone'
      const recursiveFlag = recursive ? '/T' : ''
      const cmd = `icacls "${targetPath}" ${perm} ${recursiveFlag} /C /Q`
      try { await execAsync(cmd) } catch (e) {}
    } else {
      const perm = isLock ? 'a-w' : 'u+w'
      const recursiveFlag = recursive ? '-R' : ''
      const cmd = `chmod ${recursiveFlag} ${perm} "${targetPath}"`
      try { await execAsync(cmd) } catch (e) {}
    }
  }

  private async lockSingleFile(targetPath: string) {
    if (this.isWindows) {
      await execAsync(`icacls "${targetPath}" /deny Everyone:(DE,DC,WD,AD,WEA,WA) /C /Q`)
    } else {
      await execAsync(`chmod a-w "${targetPath}"`)
    }
  }

  private async unlockSingleFile(targetPath: string) {
    if (this.isWindows) {
      await execAsync(`icacls "${targetPath}" /remove:d Everyone /C /Q`)
    } else {
      await execAsync(`chmod u+w "${targetPath}"`)
    }
  }

  /**
   * 获取性能统计
   */
  getPerformanceStats(): PerformanceStats {
    return { ...this.stats }
  }
}

export const optimizedSecurityManager = new OptimizedSecurityManager()