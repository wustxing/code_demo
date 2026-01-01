/**
 * 高级API导出
 * 
 * 提供更高级的文件操作功能
 */

export { AdvancedFileOperations } from './advanced/AdvancedFileOperations'

// 便捷高级操作
export { 
  smartWrite, 
  streamWrite, 
  optimizedCopy,
  analyzeFile 
} from './advanced/AdvancedOperationsHelpers'

// 高级类型
export type {
  FileAnalysis,
  WriteStrategy,
  OptimizationLevel
} from './advanced/types'