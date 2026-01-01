import { FileHandleManager } from '../core/FileHandleManager'
import * as path from 'path'
import * as fs from 'fs-extra'
import { performance } from 'perf_hooks'
import type {
  BatchOperation,
  BatchResult,
  FileOperationResult,
  WriteOptions,
  ReadOptions,
  PerformanceStats
} from '../types'

/**
 * 高级文件操作API
 * 
 * 提供更便捷和高级的文件操作接口
 */
export class AdvancedFileOperations {
  private manager: FileHandleManager

  constructor(manager?: FileHandleManager) {
    this.manager = manager || new FileHandleManager()
  }

  // =========================================
  //  智能文件操作
  // =========================================

  /**
   * 智能写入 - 自动选择最优写入策略
   */
  async smartWrite(
    filePath: string, 
    content: string | Buffer, 
    options: WriteOptions & { analyze?: boolean } = {}
  ): Promise<FileOperationResult<void>> {
    const analyze = options.analyze !== false
    
    if (analyze) {
      const stats = await this.analyzeFile(filePath)
      
      // 根据文件大小选择策略
      if (stats.size > 10 * 1024 * 1024) { // 10MB
        // 大文件使用流式写入
        return this.streamWrite(filePath, content, options)
      } else if (stats.frequency > 5) { // 高频写入
        // 高频文件使用防抖写入
        return this.debouncedWrite(filePath, content, options)
      } else {
        // 普通文件使用原子写入
        return this.manager.writeFile(filePath, content, { ...options, atomic: true })
      }
    } else {
      return this.manager.writeFile(filePath, content, { ...options, atomic: true })
    }
  }

  /**
   * 流式写入 - 适用于大文件
   */
  async streamWrite(
    filePath: string, 
    content: string | Buffer, 
    options: WriteOptions & { chunkSize?: number } = {}
  ): Promise<FileOperationResult<void>> {
    const startTime = performance.now()
    const chunkSize = options.chunkSize || 64 * 1024 // 64KB chunks
    
    try {
      const resolvedPath = path.resolve(filePath)
      
      // 确保目录存在
      if (options.createDirectories) {
        await fs.ensureDir(path.dirname(resolvedPath))
      }

      const tempPath = `${resolvedPath}.tmp.${Date.now()}`
      
      // 创建写入流
      const writeStream = fs.createWriteStream(tempPath)
      const buffer = Buffer.isBuffer(content) ? content : Buffer.from(content, options.encoding || 'utf8')
      
      // 分块写入
      for (let i = 0; i < buffer.length; i += chunkSize) {
        const chunk = buffer.slice(i, i + chunkSize)
        
        await new Promise<void>((resolve, reject) => {
          writeStream.write(chunk, (error) => {
            if (error) reject(error)
            else resolve()
          })
        })
      }
      
      // 完成写入
      await new Promise<void>((resolve, reject) => {
        writeStream.end((error) => {
          if (error) reject(error)
          else resolve()
        })
      })
      
      // 原子性替换
      await fs.move(tempPath, resolvedPath, { overwrite: true })
      
      return {
        success: true,
        stats: this.manager.getPerformanceStats()
      }
      
    } catch (error) {
      return {
        success: false,
        error: error as any
      }
    }
  }

  /**
   * 防抖写入 - 适用于频繁写入的场景
   */
  private debouncedWriteQueue = new Map<string, NodeJS.Timeout>()
  
  async debouncedWrite(
    filePath: string, 
    content: string | Buffer, 
    options: WriteOptions & { delay?: number } = {}
  ): Promise<FileOperationResult<void>> {
    const delay = options.delay || 300
    const resolvedPath = path.resolve(filePath)
    
    // 清除之前的定时器
    if (this.debouncedWriteQueue.has(resolvedPath)) {
      clearTimeout(this.debouncedWriteQueue.get(resolvedPath)!)
    }
    
    return new Promise((resolve) => {
      const timeoutId = setTimeout(async () => {
        const result = await this.manager.writeFile(resolvedPath, content, options)
        this.debouncedWriteQueue.delete(resolvedPath)
        resolve(result)
      }, delay)
      
      this.debouncedWriteQueue.set(resolvedPath, timeoutId)
    })
  }

  /**
   * 增量写入 - 只写入变化的部分
   */
  async incrementalWrite(
    filePath: string, 
    newContent: string | Buffer, 
    options: WriteOptions & { checkDiff?: boolean } = {}
  ): Promise<FileOperationResult<void>> {
    const checkDiff = options.checkDiff !== false
    
    if (checkDiff && await fs.pathExists(filePath)) {
      try {
        const existing = await this.manager.readFile(filePath, { cache: false })
        
        if (Buffer.from(existing.data as string).equals(Buffer.from(newContent))) {
          // 内容相同，跳过写入
          return {
            success: true,
            stats: this.manager.getPerformanceStats()
          }
        }
      } catch {
        // 读取失败，继续写入
      }
    }
    
    return this.manager.writeFile(filePath, newContent, options)
  }

  // =========================================
  //  批量操作增强
  // =========================================

  /**
   * 智能批量操作 - 自动优化操作顺序
   */
  async smartBatch(operations: BatchOperation[]): Promise<FileOperationResult<BatchResult>> {
    // 分析操作依赖关系
    const optimizedOps = this.optimizeBatchOperations(operations)
    
    // 分组执行
    const groups = this.groupOperationsByDependency(optimizedOps)
    
    let finalResult: BatchResult = {
      successCount: 0,
      failureCount: 0,
      results: []
    }
    
    for (const group of groups) {
      const result = await this.manager.batchExecute(group)
      
      if (result.success && result.data) {
        finalResult.successCount += result.data.successCount
        finalResult.failureCount += result.data.failureCount
        finalResult.results.push(...result.data.results)
      } else {
        // 组失败，标记所有操作为失败
        finalResult.failureCount += group.length
        finalResult.results.push(...group.map(op => ({
          operation: op,
          success: false,
          error: new Error('批量操作组执行失败')
        })))
      }
    }
    
    return {
      success: finalResult.failureCount === 0,
      data: finalResult
    }
  }

  /**
   * 优化批量操作顺序
   */
  private optimizeBatchOperations(operations: BatchOperation[]): BatchOperation[] {
    // 按目录分组，减少目录切换开销
    const dirGroups = new Map<string, BatchOperation[]>()
    
    for (const op of operations) {
      const dir = path.dirname(op.path)
      if (!dirGroups.has(dir)) {
        dirGroups.set(dir, [])
      }
      dirGroups.get(dir)!.push(op)
    }
    
    // 按目录名排序，提高缓存局部性
    const sortedDirs = Array.from(dirGroups.keys()).sort()
    
    const optimized: BatchOperation[] = []
    for (const dir of sortedDirs) {
      // 同目录内按操作类型排序：删除 -> 写入 -> 读取
      const ops = dirGroups.get(dir)!
      const sorted = ops.sort((a, b) => {
        const order = { delete: 0, rename: 1, write: 2, read: 3 }
        return order[a.type] - order[b.type]
      })
      optimized.push(...sorted)
    }
    
    return optimized
  }

  /**
   * 按依赖关系分组操作
   */
  private groupOperationsByDependency(operations: BatchOperation[]): BatchOperation[][] {
    const groups: BatchOperation[][] = []
    const processed = new Set<string>()
    
    while (processed.size < operations.length) {
      const currentGroup: BatchOperation[] = []
      
      for (const op of operations) {
        if (processed.has(op.path)) continue
        
        // 检查是否有依赖
        const hasDependency = operations.some(other => 
          !processed.has(other.path) && 
          this.hasDependency(other, op)
        )
        
        if (!hasDependency) {
          currentGroup.push(op)
          processed.add(op.path)
        }
      }
      
      if (currentGroup.length === 0) {
        // 避免死锁，将剩余操作全部加入当前组
        const remaining = operations.filter(op => !processed.has(op.path))
        currentGroup.push(...remaining)
        remaining.forEach(op => processed.add(op.path))
      }
      
      groups.push(currentGroup)
    }
    
    return groups
  }

  /**
   * 检查操作依赖关系
   */
  private hasDependency(op1: BatchOperation, op2: BatchOperation): boolean {
    // op1 依赖 op2 的情况
    if (op1.type === 'write' && op2.type === 'delete' && op1.path === op2.path) {
      return true
    }
    if (op1.type === 'rename' && op2.type === 'write' && op1.path === op2.path) {
      return true
    }
    // 更多依赖关系...
    return false
  }

  // =========================================
  //  文件分析和监控
  // =========================================

  /**
   * 分析文件信息
   */
  async analyzeFile(filePath: string): Promise<{
    size: number
    lastModified: Date
    frequency: number
    complexity: 'low' | 'medium' | 'high'
    recommendations: string[]
  }> {
    try {
      const resolvedPath = path.resolve(filePath)
      const stats = await fs.stat(resolvedPath)
      
      // 基础信息
      const size = stats.size
      const lastModified = stats.mtime
      
      // 频率分析（基于文件扩展名和大小估算）
      let frequency = 1
      const ext = path.extname(filePath).toLowerCase()
      
      if (['.log', '.tmp', '.cache'].includes(ext)) {
        frequency = 10 // 高频文件
      } else if (['.json', '.xml', '.yaml'].includes(ext) && size < 1024 * 1024) {
        frequency = 5 // 中频配置文件
      } else if (['.js', '.ts', '.py', '.java'].includes(ext)) {
        frequency = 3 // 中频代码文件
      }
      
      // 复杂度分析
      let complexity: 'low' | 'medium' | 'high' = 'low'
      if (size > 50 * 1024 * 1024) complexity = 'high'
      else if (size > 5 * 1024 * 1024) complexity = 'medium'
      
      // 推荐策略
      const recommendations: string[] = []
      
      if (size > 10 * 1024 * 1024) {
        recommendations.push('建议使用流式写入')
      }
      if (frequency > 5) {
        recommendations.push('建议使用防抖写入')
      }
      if (complexity === 'high') {
        recommendations.push('建议启用缓存')
        recommendations.push('考虑分块处理')
      }
      
      return {
        size,
        lastModified,
        frequency,
        complexity,
        recommendations
      }
      
    } catch (error) {
      // 文件不存在或无法访问
      return {
        size: 0,
        lastModified: new Date(),
        frequency: 1,
        complexity: 'low',
        recommendations: ['文件不存在，将创建新文件']
      }
    }
  }

  /**
   * 监控文件操作性能
   */
  createPerformanceMonitor() {
    const operations = new Map<string, {
      count: number
      totalTime: number
      avgTime: number
      errors: number
    }>()
    
    return {
      recordOperation(operation: string, duration: number, success: boolean) {
        if (!operations.has(operation)) {
          operations.set(operation, { count: 0, totalTime: 0, avgTime: 0, errors: 0 })
        }
        
        const stats = operations.get(operation)!
        stats.count++
        stats.totalTime += duration
        stats.avgTime = stats.totalTime / stats.count
        if (!success) stats.errors++
      },
      
      getReport() {
        return Array.from(operations.entries()).map(([op, stats]) => ({
          operation: op,
          ...stats,
          errorRate: stats.errors / stats.count * 100
        }))
      },
      
      clear() {
        operations.clear()
      }
    }
  }

  // =========================================
  //  实用工具方法
  // =========================================

  /**
   * 复制文件（优化版）
   */
  async optimizedCopy(srcPath: string, destPath: string): Promise<FileOperationResult<void>> {
    const srcStats = await this.analyzeFile(srcPath)
    
    if (srcStats.size > 100 * 1024 * 1024) { // 100MB
      // 大文件使用流式复制
      return this.streamCopy(srcPath, destPath)
    } else {
      // 小文件直接复制
      return this.manager.batchExecute([{
        type: 'read',
        path: srcPath,
        options: { cache: false }
      }]).then(async readResult => {
        if (readResult.success && readResult.data?.results[0].success) {
          const content = readResult.data.results[0].result
          return this.manager.writeFile(destPath, content, { createDirectories: true })
        } else {
          return {
            success: false,
            error: new Error('读取源文件失败')
          }
        }
      })
    }
  }

  /**
   * 流式复制
   */
  private async streamCopy(srcPath: string, destPath: string): Promise<FileOperationResult<void>> {
    try {
      await fs.ensureDir(path.dirname(destPath))
      
      const readStream = fs.createReadStream(srcPath)
      const writeStream = fs.createWriteStream(destPath)
      
      return new Promise((resolve) => {
        readStream.pipe(writeStream)
        
        writeStream.on('finish', () => {
          resolve({
            success: true,
            stats: this.manager.getPerformanceStats()
          })
        })
        
        writeStream.on('error', (error) => {
          resolve({
            success: false,
            error
          })
        })
        
        readStream.on('error', (error) => {
          resolve({
            success: false,
            error
          })
        })
      })
    } catch (error) {
      return {
        success: false,
        error: error as any
      }
    }
  }

  /**
   * 获取管理器实例
   */
  getManager(): FileHandleManager {
    return this.manager
  }

  /**
   * 清理资源
   */
  async cleanup(): Promise<void> {
    // 清理防抖队列
    for (const timeoutId of this.debouncedWriteQueue.values()) {
      clearTimeout(timeoutId)
    }
    this.debouncedWriteQueue.clear()
    
    // 清理管理器
    await this.manager.cleanup()
  }
}