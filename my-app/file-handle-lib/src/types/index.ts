/**
 * 文件句柄操作库的核心类型定义
 */

export interface FileHandleInfo {
  /** 文件路径 */
  path: string
  /** 文件描述符 */
  fd: number
  /** 是否为目录 */
  isDirectory: boolean
  /** 文件大小 */
  size?: number
  /** 最后修改时间 */
  lastModified?: Date
  /** 创建时间 */
  created?: Date
}

export interface LockOptions {
  /** 锁定模式 */
  mode?: 'exclusive' | 'shared'
  /** 是否阻塞等待 */
  blocking?: boolean
  /** 超时时间（毫秒） */
  timeout?: number
}

export interface WriteOptions {
  /** 写入模式 */
  mode?: 'append' | 'overwrite' | 'prepend'
  /** 编码格式 */
  encoding?: BufferEncoding
  /** 是否创建不存在的目录 */
  createDirectories?: boolean
  /** 原子性写入 */
  atomic?: boolean
}

export interface ReadOptions {
  /** 编码格式 */
  encoding?: BufferEncoding
  /** 读取范围 */
  range?: { start: number; end?: number }
  /** 缓存策略 */
  cache?: boolean
}

export interface BatchOperation {
  type: 'write' | 'read' | 'delete' | 'rename' | 'copy'
  path: string
  data?: string | Buffer
  newPath?: string
  options?: WriteOptions | ReadOptions
}

export interface BatchResult {
  /** 成功的操作数量 */
  successCount: number
  /** 失败的操作数量 */
  failureCount: number
  /** 操作结果详情 */
  results: Array<{
    operation: BatchOperation
    success: boolean
    error?: Error
    result?: any
  }>
}

export interface PerformanceStats {
  /** 总操作数 */
  totalOperations: number
  /** 平均操作时间（毫秒） */
  avgOperationTime: number
  /** 缓存命中率 */
  cacheHitRate: number
  /** 当前打开的文件句柄数 */
  openHandles: number
  /** 内存使用情况 */
  memoryUsage: {
    rss: number
    heapTotal: number
    heapUsed: number
    external: number
  }
}

export interface WatchOptions {
  /** 是否监听子目录 */
  recursive?: boolean
  /** 忽略的文件/目录模式 */
  ignored?: string | string[]
  /** 文件变化时的延迟（防抖） */
  debounce?: number
  /** 监听事件类型 */
  events?: Array<'add' | 'change' | 'unlink' | 'addDir' | 'unlinkDir'>
}

export type FileEvent = {
  type: 'add' | 'change' | 'unlink' | 'addDir' | 'unlinkDir'
  path: string
  stats?: any
  timestamp: number
}

export interface FileHandleManagerOptions {
  /** 最大打开的文件句柄数 */
  maxHandles?: number
  /** 是否启用缓存 */
  enableCache?: boolean
  /** 缓存大小限制 */
  cacheSize?: number
  /** 是否启用性能监控 */
  enableMonitoring?: boolean
  /** 默认锁定选项 */
  defaultLockOptions?: LockOptions
}

export interface CacheEntry<T = any> {
  data: T
  timestamp: number
  ttl: number
  hits: number
}

export interface FileLock {
  path: string
  mode: 'exclusive' | 'shared'
  timestamp: number
  timeout?: number
}

export interface ErrorWithCode extends Error {
  code?: string
  path?: string
  syscall?: string
}

export type FileOperationResult<T = any> = Promise<{
  success: boolean
  data?: T
  error?: ErrorWithCode
  stats?: PerformanceStats
}>