import { FileHandleManager } from '../core/FileHandleManager'
import { AdvancedFileOperations } from '../advanced/AdvancedFileOperations'
import { PerformanceMonitor } from '../monitor/PerformanceMonitor'
import type { FileHandleManagerOptions } from '../types'

/**
 * 创建文件句柄管理器
 */
export function createFileHandleManager(options?: FileHandleManagerOptions): FileHandleManager {
  return new FileHandleManager(options)
}

/**
 * 创建高级文件操作实例
 */
export function createAdvancedOperations(manager?: FileHandleManager): AdvancedFileOperations {
  return new AdvancedFileOperations(manager)
}

/**
 * 创建性能监控器
 */
export function createPerformanceMonitor(): PerformanceMonitor {
  return new PerformanceMonitor()
}

/**
 * 创建完整的文件操作套件
 */
export function createFileSuite(options?: FileHandleManagerOptions) {
  const manager = createFileHandleManager(options)
  const advanced = createAdvancedOperations(manager)
  const monitor = createPerformanceMonitor()
  
  return {
    manager,
    advanced,
    monitor,
    
    // 便捷方法
    async readFile(path: string, options?: any) {
      return manager.readFile(path, options)
    },
    
    async writeFile(path: string, data: any, options?: any) {
      return manager.writeFile(path, data, options)
    },
    
    async batchExecute(operations: any[]) {
      return manager.batchExecute(operations)
    },
    
    getStats() {
      return manager.getPerformanceStats()
    },
    
    async cleanup() {
      await manager.cleanup()
      await advanced.cleanup()
    }
  }
}