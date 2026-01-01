/**
 * 性能监控模块导出
 * 
 * 提供详细的性能监控和分析功能
 */

export { PerformanceMonitor } from './monitor/PerformanceMonitor'

// 监控工具
export {
  createPerformanceMonitor,
  createAlertSystem,
  generatePerformanceReport
} from './monitor/MonitorHelpers'

// 监控类型
export type {
  AlertConfig,
  PerformanceReport,
  TrendAnalysis,
  AlertSeverity
} from './monitor/types'