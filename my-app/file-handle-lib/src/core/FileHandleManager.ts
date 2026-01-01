import * as fs from 'fs-extra'
import * as path from 'path'
import { EventEmitter } from 'events'
import { performance } from 'perf_hooks'
import chokidar from 'chokidar'
import type {
  FileHandleInfo,
  LockOptions,
  WriteOptions,
  ReadOptions,
  BatchOperation,
  BatchResult,
  PerformanceStats,
  WatchOptions,
  FileEvent,
  FileHandleManagerOptions,
  CacheEntry,
  FileLock,
  ErrorWithCode,
  FileOperationResult
} from '../types'

/**
 * 高性能文件句柄管理器
 * 
 * 特性：
 * - 智能文件句柄池管理
 * - 多级缓存机制
 * - 批量操作优化
 * - 性能监控和统计
 * - 跨平台文件监听
 */
export class FileHandleManager extends EventEmitter {
  private readonly options: Required<FileHandleManagerOptions>
  private readonly handlePool = new Map<string, FileHandleInfo>()
  private readonly cache = new Map<string, CacheEntry>()
  private readonly locks = new Map<string, FileLock>()
  private watcher: chokidar.FSWatcher | null = null
  private performanceStats: PerformanceStats = {
    totalOperations: 0,
    avgOperationTime: 0,
    cacheHitRate: 0,
    openHandles: 0,
    memoryUsage: process.memoryUsage()
  }

  constructor(options: FileHandleManagerOptions = {}) {
    super()
    
    this.options = {
      maxHandles: 1000,
      enableCache: true,
      cacheSize: 100,
      enableMonitoring: true,
      defaultLockOptions: {
        mode: 'exclusive',
        blocking: false,
        timeout: 5000
      },
      ...options
    }

    // 定期清理缓存
    if (this.options.enableCache) {
      setInterval(() => this.cleanupCache(), 30000)
    }

    // 定期更新性能统计
    if (this.options.enableMonitoring) {
      setInterval(() => this.updatePerformanceStats(), 5000)
    }
  }

  // =========================================
  //  核心文件句柄管理
  // =========================================

  /**
   * 获取或创建文件句柄
   */
  private async getHandle(filePath: string, isDirectory = false): Promise<FileHandleInfo> {
    // 检查缓存
    if (this.handlePool.has(filePath)) {
      const handle = this.handlePool.get(filePath)!
      
      // 验证句柄是否仍然有效
      try {
        const stats = await fs.stat(filePath)
        handle.lastModified = stats.mtime
        handle.size = stats.size
        return handle
      } catch {
        // 文件可能被删除，清理句柄
        this.releaseHandle(filePath)
      }
    }

    // 检查句柄数量限制
    if (this.handlePool.size >= this.options.maxHandles) {
      await this.releaseLeastRecentlyUsed()
    }

    // 创建新句柄
    const resolvedPath = path.resolve(filePath)
    
    try {
      const fd = await fs.open(resolvedPath, isDirectory ? 'r' : 'r+')
      const stats = await fs.stat(resolvedPath)
      
      const handleInfo: FileHandleInfo = {
        path: resolvedPath,
        fd: fd.fd,
        isDirectory,
        size: stats.size,
        lastModified: stats.mtime,
        created: stats.birthtime
      }

      this.handlePool.set(resolvedPath, handleInfo)
      this.performanceStats.openHandles = this.handlePool.size

      return handleInfo
    } catch (error) {
      throw new Error(`无法创建文件句柄: ${resolvedPath} - ${error}`)
    }
  }

  /**
   * 释放文件句柄
   */
  private async releaseHandle(filePath: string): Promise<void> {
    const handle = this.handlePool.get(filePath)
    if (handle) {
      try {
        await fs.close(handle.fd)
      } catch {
        // 忽略关闭错误
      }
      this.handlePool.delete(filePath)
      this.performanceStats.openHandles = this.handlePool.size
    }
  }

  /**
   * 释放最少使用的句柄
   */
  private async releaseLeastRecentlyUsed(): Promise<void> {
    let oldestPath = ''
    let oldestTime = Date.now()

    for (const [path, handle] of this.handlePool.entries()) {
      if (handle.lastModified && handle.lastModified.getTime() < oldestTime) {
        oldestTime = handle.lastModified.getTime()
        oldestPath = path
      }
    }

    if (oldestPath) {
      await this.releaseHandle(oldestPath)
    }
  }

  // =========================================
  //  文件锁定机制
  // =========================================

  /**
   * 锁定文件
   */
  async lockFile(filePath: string, options: LockOptions = {}): Promise<FileOperationResult<void>> {
    const startTime = performance.now()
    const lockOptions = { ...this.options.defaultLockOptions, ...options }
    
    try {
      const resolvedPath = path.resolve(filePath)
      
      // 检查是否已被锁定
      if (this.locks.has(resolvedPath)) {
        const existingLock = this.locks.get(resolvedPath)!
        
        if (existingLock.mode === 'exclusive' || lockOptions.mode === 'exclusive') {
          if (lockOptions.blocking) {
            // 阻塞等待锁释放
            await this.waitForLock(resolvedPath, lockOptions.timeout || 5000)
          } else {
            throw new Error(`文件已被锁定: ${resolvedPath}`)
          }
        }
      }

      // 创建锁
      const lock: FileLock = {
        path: resolvedPath,
        mode: lockOptions.mode,
        timestamp: Date.now(),
        timeout: lockOptions.timeout
      }

      this.locks.set(resolvedPath, lock)
      
      // 获取文件句柄以实现物理锁定
      await this.getHandle(resolvedPath)

      return this.createSuccessResult(undefined, startTime)
      
    } catch (error) {
      return this.createErrorResult(error as ErrorWithCode, startTime)
    }
  }

  /**
   * 解锁文件
   */
  async unlockFile(filePath: string): Promise<FileOperationResult<void>> {
    const startTime = performance.now()
    
    try {
      const resolvedPath = path.resolve(filePath)
      
      this.locks.delete(resolvedPath)
      
      // 不立即释放句柄，让缓存机制管理
      
      return this.createSuccessResult(undefined, startTime)
      
    } catch (error) {
      return this.createErrorResult(error as ErrorWithCode, startTime)
    }
  }

  /**
   * 等待锁释放
   */
  private async waitForLock(filePath: string, timeout: number): Promise<void> {
    const startTime = Date.now()
    
    while (this.locks.has(filePath) && Date.now() - startTime < timeout) {
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    
    if (this.locks.has(filePath)) {
      throw new Error(`等待文件锁超时: ${filePath}`)
    }
  }

  // =========================================
  //  文件读写操作
  // =========================================

  /**
   * 读取文件
   */
  async readFile(filePath: string, options: ReadOptions = {}): Promise<FileOperationResult<string | Buffer>> {
    const startTime = performance.now()
    
    try {
      const resolvedPath = path.resolve(filePath)
      
      // 检查缓存
      if (options.cache !== false && this.options.enableCache) {
        const cached = this.getCachedData<string | Buffer>(resolvedPath)
        if (cached) {
          return this.createSuccessResult(cached, startTime, true)
        }
      }

      // 获取文件句柄
      const handle = await this.getHandle(resolvedPath)
      
      let result: string | Buffer
      
      if (options.range) {
        // 范围读取
        const buffer = Buffer.allocUnsafe(options.range.end ? options.range.end - options.range.start + 1 : 1024)
        const { bytesRead } = await fs.read(handle.fd, buffer, 0, buffer.length, options.range.start)
        result = buffer.slice(0, bytesRead)
      } else {
        // 完整读取
        result = await fs.readFile(resolvedPath, { encoding: options.encoding })
      }

      // 缓存结果
      if (options.cache !== false && this.options.enableCache) {
        this.setCachedData(resolvedPath, result, 30000) // 30秒TTL
      }

      return this.createSuccessResult(result, startTime)
      
    } catch (error) {
      return this.createErrorResult(error as ErrorWithCode, startTime)
    }
  }

  /**
   * 写入文件
   */
  async writeFile(filePath: string, data: string | Buffer, options: WriteOptions = {}): Promise<FileOperationResult<void>> {
    const startTime = performance.now()
    
    try {
      const resolvedPath = path.resolve(filePath)
      
      // 创建目录（如果需要）
      if (options.createDirectories) {
        await fs.ensureDir(path.dirname(resolvedPath))
      }

      // 原子性写入
      if (options.atomic) {
        await this.atomicWrite(resolvedPath, data, options)
      } else {
        await this.directWrite(resolvedPath, data, options)
      }

      // 清理相关缓存
      this.invalidateCache(resolvedPath)

      return this.createSuccessResult(undefined, startTime)
      
    } catch (error) {
      return this.createErrorResult(error as ErrorWithCode, startTime)
    }
  }

  /**
   * 直接写入
   */
  private async directWrite(filePath: string, data: string | Buffer, options: WriteOptions): Promise<void> {
    const handle = await this.getHandle(filePath)
    
    if (options.mode === 'append') {
      await fs.appendFile(filePath, data, { encoding: options.encoding as BufferEncoding })
    } else if (options.mode === 'prepend') {
      const existing = await fs.readFile(filePath)
      await fs.writeFile(filePath, data + existing)
    } else {
      await fs.writeFile(filePath, data, { encoding: options.encoding as BufferEncoding })
    }
  }

  /**
   * 原子性写入
   */
  private async atomicWrite(filePath: string, data: string | Buffer, options: WriteOptions): Promise<void> {
    const tempPath = `${filePath}.tmp.${Date.now()}.${Math.random().toString(36).substr(2, 9)}`
    
    try {
      await fs.writeFile(tempPath, data, { encoding: options.encoding as BufferEncoding })
      await fs.move(tempPath, filePath, { overwrite: true })
    } catch (error) {
      try {
        await fs.remove(tempPath)
      } catch {
        // 忽略清理错误
      }
      throw error
    }
  }

  // =========================================
  //  批量操作
  // =========================================

  /**
   * 批量执行文件操作
   */
  async batchExecute(operations: BatchOperation[]): Promise<FileOperationResult<BatchResult>> {
    const startTime = performance.now()
    const result: BatchResult = {
      successCount: 0,
      failureCount: 0,
      results: []
    }

    // 按类型分组操作以优化性能
    const groupedOps = this.groupOperations(operations)
    
    for (const [type, ops] of groupedOps.entries()) {
      const typeResults = await this.executeBatchByType(type, ops)
      result.results.push(...typeResults)
      result.successCount += typeResults.filter(r => r.success).length
      result.failureCount += typeResults.filter(r => !r.success).length
    }

    return this.createSuccessResult(result, startTime)
  }

  /**
   * 按类型分组操作
   */
  private groupOperations(operations: BatchOperation[]): Map<string, BatchOperation[]> {
    const groups = new Map<string, BatchOperation[]>()
    
    for (const op of operations) {
      if (!groups.has(op.type)) {
        groups.set(op.type, [])
      }
      groups.get(op.type)!.push(op)
    }
    
    return groups
  }

  /**
   * 按类型执行批量操作
   */
  private async executeBatchByType(type: string, operations: BatchOperation[]): Promise<any[]> {
    switch (type) {
      case 'read':
        return Promise.all(
          operations.map(op => 
            this.readFile(op.path, op.options as ReadOptions)
              .then(result => ({ operation: op, success: true, result: result.data }))
              .catch(error => ({ operation: op, success: false, error }))
          )
        )
      
      case 'write':
        return Promise.all(
          operations.map(op => 
            this.writeFile(op.path, op.data!, op.options as WriteOptions)
              .then(() => ({ operation: op, success: true }))
              .catch(error => ({ operation: op, success: false, error }))
          )
        )
      
      case 'delete':
        return Promise.all(
          operations.map(op => 
            this.deleteFile(op.path)
              .then(() => ({ operation: op, success: true }))
              .catch(error => ({ operation: op, success: false, error }))
          )
        )
      
      default:
        throw new Error(`不支持的批量操作类型: ${type}`)
    }
  }

  // =========================================
  //  文件监听
  // =========================================

  /**
   * 启动文件监听
   */
  async startWatching(paths: string | string[], options: WatchOptions = {}): Promise<void> {
    if (this.watcher) {
      await this.stopWatching()
    }

    const watchOptions = {
      ignored: options.ignored || ['**/node_modules/**', '**/.git/**'],
      persistent: true,
      ignoreInitial: true,
      ...options
    }

    this.watcher = chokidar.watch(paths, watchOptions)

    this.watcher.on('all', (event, filePath) => {
      if (!options.events || options.events.includes(event as any)) {
        const fileEvent: FileEvent = {
          type: event as any,
          path: filePath,
          timestamp: Date.now()
        }
        
        this.emit('fileChange', fileEvent)
        
        // 清理相关缓存
        this.invalidateCache(filePath)
      }
    })

    this.watcher.on('error', error => {
      this.emit('error', error)
    })
  }

  /**
   * 停止文件监听
   */
  async stopWatching(): Promise<void> {
    if (this.watcher) {
      await this.watcher.close()
      this.watcher = null
    }
  }

  // =========================================
  //  缓存管理
  // =========================================

  /**
   * 获取缓存数据
   */
  private getCachedData<T>(key: string): T | null {
    if (!this.options.enableCache) return null
    
    const entry = this.cache.get(key)
    if (!entry) return null
    
    // 检查TTL
    if (Date.now() - entry.timestamp > entry.ttl) {
      this.cache.delete(key)
      return null
    }
    
    entry.hits++
    return entry.data
  }

  /**
   * 设置缓存数据
   */
  private setCachedData<T>(key: string, data: T, ttl: number): void {
    if (!this.options.enableCache) return
    
    // 检查缓存大小限制
    if (this.cache.size >= this.options.cacheSize) {
      this.evictOldestCache()
    }
    
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl,
      hits: 0
    })
  }

  /**
   * 清理过期缓存
   */
  private cleanupCache(): void {
    const now = Date.now()
    
    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > entry.ttl) {
        this.cache.delete(key)
      }
    }
  }

  /**
   * 驱逐最旧的缓存
   */
  private evictOldestCache(): void {
    let oldestKey = ''
    let oldestTime = Date.now()
    
    for (const [key, entry] of this.cache.entries()) {
      if (entry.timestamp < oldestTime) {
        oldestTime = entry.timestamp
        oldestKey = key
      }
    }
    
    if (oldestKey) {
      this.cache.delete(oldestKey)
    }
  }

  /**
   * 使缓存失效
   */
  private invalidateCache(filePath: string): void {
    const resolvedPath = path.resolve(filePath)
    this.cache.delete(resolvedPath)
    
    // 也清理父目录的缓存（可能影响目录统计）
    const parentDir = path.dirname(resolvedPath)
    this.cache.delete(parentDir)
  }

  // =========================================
  //  工具方法
  // =========================================

  /**
   * 删除文件
   */
  private async deleteFile(filePath: string): Promise<void> {
    await this.unlockFile(filePath)
    await this.releaseHandle(filePath)
    await fs.remove(filePath)
    this.invalidateCache(filePath)
  }

  /**
   * 更新性能统计
   */
  private updatePerformanceStats(): void {
    this.performanceStats.memoryUsage = process.memoryUsage()
    
    // 计算缓存命中率
    let totalHits = 0
    let totalEntries = 0
    
    for (const entry of this.cache.values()) {
      totalHits += entry.hits
      totalEntries++
    }
    
    this.performanceStats.cacheHitRate = totalEntries > 0 ? (totalHits / (totalEntries + this.performanceStats.totalOperations)) * 100 : 0
  }

  /**
   * 创建成功结果
   */
  private createSuccessResult<T>(data: T, startTime: number, cacheHit = false): FileOperationResult<T> {
    const duration = performance.now() - startTime
    this.updateOperationStats(duration, !cacheHit)
    
    return Promise.resolve({
      success: true,
      data,
      stats: this.getPerformanceStats()
    })
  }

  /**
   * 创建错误结果
   */
  private createErrorResult(error: ErrorWithCode, startTime: number): FileOperationResult<never> {
    const duration = performance.now() - startTime
    this.updateOperationStats(duration, false)
    
    return Promise.resolve({
      success: false,
      error
    })
  }

  /**
   * 更新操作统计
   */
  private updateOperationStats(duration: number, updateAvg = true): void {
    this.performanceStats.totalOperations++
    
    if (updateAvg) {
      const total = this.performanceStats.totalOperations
      const current = this.performanceStats.avgOperationTime
      this.performanceStats.avgOperationTime = ((current * (total - 1)) + duration) / total
    }
  }

  // =========================================
  //  公共API
  // =========================================

  /**
   * 获取性能统计
   */
  getPerformanceStats(): PerformanceStats {
    return { ...this.performanceStats }
  }

  /**
   * 清理所有资源
   */
  async cleanup(): Promise<void> {
    await this.stopWatching()
    
    // 释放所有句柄
    const releasePromises = Array.from(this.handlePool.keys()).map(path => this.releaseHandle(path))
    await Promise.all(releasePromises)
    
    // 清理缓存
    this.cache.clear()
    this.locks.clear()
  }

  /**
   * 获取当前状态
   */
  getStatus() {
    return {
      openHandles: this.handlePool.size,
      cacheSize: this.cache.size,
      activeLocks: this.locks.size,
      isWatching: this.watcher !== null,
      stats: this.getPerformanceStats()
    }
  }
}