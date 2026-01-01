/**
 * @advanced/file-handle-lib
 * 
 * 高性能文件句柄操作库
 * 
 * 特性：
 * - 智能文件句柄池管理
 * - 多级缓存机制
 * - 批量操作优化
 * - 性能监控和统计
 * - 跨平台文件监听
 * - TypeScript 完全支持
 */

// 核心导出
export { FileHandleManager } from './core/FileHandleManager'

// 高级API导出
export { AdvancedFileOperations } from './advanced/AdvancedFileOperations'

// 性能监控导出
export { PerformanceMonitor } from './monitor/PerformanceMonitor'

// 类型导出
export type {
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
} from './types'

// 便捷函数
export { createFileHandleManager, createAdvancedOperations, createPerformanceMonitor } from './utils/factories'

// 常量
export * from './utils/constants'

// 版本信息
export const VERSION = '1.0.0'