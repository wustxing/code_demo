import { EventEmitter } from 'events'
import { performance } from 'perf_hooks'
import * as os from 'os'
import type { PerformanceStats } from '../types'

/**
 * 性能监控器
 * 
 * 提供详细的性能监控和分析功能
 */
export class PerformanceMonitor extends EventEmitter {
  private metrics = new Map<string, any>()
  private operations: Array<{
    id: string
    type: string
    startTime: number
    endTime?: number
    duration?: number
    success: boolean
    error?: string
    metadata?: any
  }> = []
  private snapshots: PerformanceStats[] = []
  private alertThresholds = new Map<string, number>()
  private isMonitoring = false
  private monitoringInterval: NodeJS.Timeout | null = null

  constructor() {
    super()
    this.setupDefaultThresholds()
  }

  // =========================================
  //  监控控制
  // =========================================

  /**
   * 开始监控
   */
  startMonitoring(intervalMs: number = 5000): void {
    if (this.isMonitoring) return
    
    this.isMonitoring = true
    this.monitoringInterval = setInterval(() => {
      this.takeSnapshot()
    }, intervalMs)
    
    this.emit('monitoringStarted')
  }

  /**
   * 停止监控
   */
  stopMonitoring(): void {
    if (!this.isMonitoring) return
    
    this.isMonitoring = false
    
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval)
      this.monitoringInterval = null
    }
    
    this.emit('monitoringStopped')
  }

  /**
   * 记录操作开始
   */
  startOperation(
    type: string, 
    id: string = this.generateId(),
    metadata?: any
  ): void {
    const operation = {
      id,
      type,
      startTime: performance.now(),
      success: false,
      metadata
    }
    
    this.operations.push(operation)
    this.emit('operationStarted', operation)
  }

  /**
   * 记录操作结束
   */
  endOperation(
    id: string, 
    success: boolean, 
    error?: string
  ): void {
    const operation = this.operations.find(op => op.id === id)
    
    if (!operation) {
      console.warn(`操作未找到: ${id}`)
      return
    }
    
    const endTime = performance.now()
    operation.endTime = endTime
    operation.duration = endTime - operation.startTime
    operation.success = success
    operation.error = error
    
    this.updateMetrics(operation)
    this.checkAlerts(operation)
    
    this.emit('operationCompleted', operation)
  }

  /**
   * 记录自定义指标
   */
  recordMetric(name: string, value: number, unit?: string): void {
    this.metrics.set(name, {
      value,
      unit,
      timestamp: Date.now(),
      history: this.metrics.get(name)?.history || []
    })
    
    // 保留最近100个历史记录
    const metric = this.metrics.get(name)!
    if (metric.history.length > 100) {
      metric.history.shift()
    }
    metric.history.push({ value, timestamp: Date.now() })
  }

  // =========================================
  //  性能快照
  // =========================================

  /**
   * 获取当前性能快照
   */
  getCurrentSnapshot(): PerformanceStats {
    const memUsage = process.memoryUsage()
    const cpuUsage = process.cpuUsage()
    
    // 计算操作统计
    const recentOps = this.getRecentOperations(60000) // 最近1分钟
    const avgOpTime = recentOps.length > 0 
      ? recentOps.reduce((sum, op) => sum + (op.duration || 0), 0) / recentOps.length 
      : 0
    
    const successRate = recentOps.length > 0 
      ? (recentOps.filter(op => op.success).length / recentOps.length) * 100 
      : 100
    
    return {
      totalOperations: this.operations.length,
      avgOperationTime: avgOpTime,
      cacheHitRate: this.metrics.get('cacheHitRate')?.value || 0,
      openHandles: this.metrics.get('openHandles')?.value || 0,
      memoryUsage: {
        rss: memUsage.rss,
        heapTotal: memUsage.heapTotal,
        heapUsed: memUsage.heapUsed,
        external: memUsage.external
      }
    }
  }

  /**
   * 获取性能报告
   */
  getPerformanceReport(timeRangeMs: number = 300000): {
    summary: any
    operations: any
    trends: any
    alerts: any
    recommendations: string[]
  } {
    const recentOps = this.getRecentOperations(timeRangeMs)
    const recentSnapshots = this.getRecentSnapshots(timeRangeMs)
    
    // 摘要统计
    const summary = {
      totalOperations: recentOps.length,
      successfulOperations: recentOps.filter(op => op.success).length,
      failedOperations: recentOps.filter(op => !op.success).length,
      averageDuration: this.calculateAverage(recentOps.map(op => op.duration || 0)),
      successRate: this.calculateSuccessRate(recentOps),
      memoryPeak: this.calculateMemoryPeak(recentSnapshots),
      cpuUsage: this.getCpuUsage()
    }
    
    // 操作类型分析
    const operationsByType = this.groupOperationsByType(recentOps)
    
    // 趋势分析
    const trends = this.analyzeTrends(recentSnapshots)
    
    // 告警统计
    const alerts = this.getActiveAlerts()
    
    // 性能建议
    const recommendations = this.generateRecommendations(summary, trends, alerts)
    
    return {
      summary,
      operations: operationsByType,
      trends,
      alerts,
      recommendations
    }
  }

  // =========================================
  //  告警系统
  // =========================================

  /**
   * 设置告警阈值
   */
  setAlertThreshold(metric: string, threshold: number): void {
    this.alertThresholds.set(metric, threshold)
  }

  /**
   * 检查告警
   */
  private checkAlerts(operation: any): void {
    // 操作时间告警
    const timeThreshold = this.alertThresholds.get('operationTime')
    if (timeThreshold && operation.duration && operation.duration > timeThreshold) {
      this.emit('alert', {
        type: 'SLOW_OPERATION',
        message: `操作 ${operation.type} 执行时间过长: ${operation.duration.toFixed(2)}ms`,
        operation,
        threshold: timeThreshold
      })
    }
    
    // 内存使用告警
    const memoryThreshold = this.alertThresholds.get('memoryUsage')
    if (memoryThreshold) {
      const currentMemory = process.memoryUsage().heapUsed
      if (currentMemory > memoryThreshold) {
        this.emit('alert', {
          type: 'HIGH_MEMORY_USAGE',
          message: `内存使用过高: ${(currentMemory / 1024 / 1024).toFixed(2)}MB`,
          current: currentMemory,
          threshold: memoryThreshold
        })
      }
    }
  }

  /**
   * 获取活跃告警
   */
  getActiveAlerts(): any[] {
    const alerts: any[] = []
    
    // 检查当前指标是否超过阈值
    const currentSnapshot = this.getCurrentSnapshot()
    
    for (const [metric, threshold] of this.alertThresholds.entries()) {
      let currentValue: number | undefined
      let unit: string | undefined
      
      switch (metric) {
        case 'operationTime':
          currentValue = currentSnapshot.avgOperationTime
          unit = 'ms'
          break
        case 'memoryUsage':
          currentValue = currentSnapshot.memoryUsage.heapUsed
          unit = 'bytes'
          break
        case 'openHandles':
          currentValue = currentSnapshot.openHandles
          unit = 'count'
          break
      }
      
      if (currentValue && currentValue > threshold) {
        alerts.push({
          type: 'THRESHOLD_EXCEEDED',
          metric,
          currentValue,
          threshold,
          unit,
          severity: this.getAlertSeverity(metric, currentValue, threshold)
        })
      }
    }
    
    return alerts
  }

  // =========================================
  //  趋势分析
  // =========================================

  /**
   * 分析性能趋势
   */
  private analyzeTrends(snapshots: PerformanceStats[]): any {
    if (snapshots.length < 2) {
      return { message: '数据不足，无法分析趋势' }
    }
    
    const memoryTrend = this.calculateTrend(snapshots.map(s => s.memoryUsage.heapUsed))
    const operationTimeTrend = this.calculateTrend(snapshots.map(s => s.avgOperationTime))
    const handlesTrend = this.calculateTrend(snapshots.map(s => s.openHandles))
    
    return {
      memory: {
        trend: memoryTrend,
        description: this.describeTrend(memoryTrend, '内存使用')
      },
      operationTime: {
        trend: operationTimeTrend,
        description: this.describeTrend(operationTimeTrend, '操作时间')
      },
      openHandles: {
        trend: handlesTrend,
        description: this.describeTrend(handlesTrend, '打开句柄数')
      },
      timeRange: {
        start: snapshots[0] ? new Date(Date.now() - snapshots.length * 5000) : new Date(),
        end: new Date(),
        sampleCount: snapshots.length
      }
    }
  }

  /**
   * 计算趋势斜率
   */
  private calculateTrend(values: number[]): number {
    if (values.length < 2) return 0
    
    const n = values.length
    const sumX = (n * (n - 1)) / 2
    const sumY = values.reduce((sum, val) => sum + val, 0)
    const sumXY = values.reduce((sum, val, index) => sum + val * index, 0)
    const sumX2 = (n * (n - 1) * (2 * n - 1)) / 6
    
    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX)
    
    return slope
  }

  /**
   * 描述趋势
   */
  private describeTrend(trend: number, metric: string): string {
    const absTrend = Math.abs(trend)
    
    if (absTrend < 0.01) {
      return `${metric}保持稳定`
    } else if (trend > 0) {
      if (absTrend > 1) {
        return `${metric}快速增长（${trend.toFixed(2)}/时间单位）`
      } else {
        return `${metric}缓慢增长（${trend.toFixed(2)}/时间单位）`
      }
    } else {
      if (absTrend > 1) {
        return `${metric}快速下降（${trend.toFixed(2)}/时间单位）`
      } else {
        return `${metric}缓慢下降（${trend.toFixed(2)}/时间单位）`
      }
    }
  }

  // =========================================
  //  建议生成
  // =========================================

  /**
   * 生成性能建议
   */
  private generateRecommendations(summary: any, trends: any, alerts: any[]): string[] {
    const recommendations: string[] = []
    
    // 基于操作统计的建议
    if (summary.averageDuration > 100) {
      recommendations.push('平均操作时间较长，建议优化文件操作策略')
    }
    
    if (summary.successRate < 95) {
      recommendations.push('操作成功率较低，建议检查错误处理逻辑')
    }
    
    // 基于趋势的建议
    if (trends.memory?.trend > 1000) {
      recommendations.push('内存使用呈上升趋势，建议检查内存泄漏')
    }
    
    if (trends.operationTime?.trend > 10) {
      recommendations.push('操作时间呈上升趋势，建议检查性能瓶颈')
    }
    
    // 基于告警的建议
    if (alerts.some(alert => alert.type === 'HIGH_MEMORY_USAGE')) {
      recommendations.push('内存使用过高，建议启用缓存清理或增加内存限制')
    }
    
    if (alerts.some(alert => alert.type === 'SLOW_OPERATION')) {
      recommendations.push('存在慢操作，建议使用批量操作或流式处理')
    }
    
    // 基于系统资源的建议
    const totalMemory = os.totalmem()
    const freeMemory = os.freemem()
    const memoryUsagePercent = ((totalMemory - freeMemory) / totalMemory) * 100
    
    if (memoryUsagePercent > 80) {
      recommendations.push('系统内存使用率过高，建议释放不必要的资源')
    }
    
    return recommendations
  }

  // =========================================
  //  工具方法
  // =========================================

  private setupDefaultThresholds(): void {
    this.alertThresholds.set('operationTime', 1000) // 1秒
    this.alertThresholds.set('memoryUsage', 500 * 1024 * 1024) // 500MB
    this.alertThresholds.set('openHandles', 100)
  }

  private generateId(): string {
    return `op_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private updateMetrics(operation: any): void {
    // 更新操作类型统计
    const typeKey = `operation_${operation.type}`
    const current = this.metrics.get(typeKey) || { count: 0, totalTime: 0, errors: 0 }
    
    current.count++
    current.totalTime += operation.duration || 0
    if (!operation.success) current.errors++
    
    this.metrics.set(typeKey, current)
  }

  private getRecentOperations(timeMs: number): any[] {
    const cutoff = Date.now() - timeMs
    return this.operations.filter(op => op.startTime > cutoff)
  }

  private getRecentSnapshots(timeMs: number): PerformanceStats[] {
    const cutoff = Date.now() - timeMs
    return this.snapshots.filter(snapshot => 
      // 假设快照时间戳存储在快照对象中
      (snapshot as any).timestamp > cutoff
    )
  }

  private calculateAverage(values: number[]): number {
    if (values.length === 0) return 0
    return values.reduce((sum, val) => sum + val, 0) / values.length
  }

  private calculateSuccessRate(operations: any[]): number {
    if (operations.length === 0) return 100
    return (operations.filter(op => op.success).length / operations.length) * 100
  }

  private calculateMemoryPeak(snapshots: PerformanceStats[]): number {
    if (snapshots.length === 0) return 0
    return Math.max(...snapshots.map(s => s.memoryUsage.heapUsed))
  }

  private getCpuUsage(): any {
    const cpus = os.cpus()
    return {
      count: cpus.length,
      model: cpus[0]?.model,
      speed: cpus[0]?.speed
    }
  }

  private groupOperationsByType(operations: any[]): any {
    const groups = new Map<string, any[]>()
    
    for (const op of operations) {
      if (!groups.has(op.type)) {
        groups.set(op.type, [])
      }
      groups.get(op.type)!.push(op)
    }
    
    const result: any = {}
    for (const [type, ops] of groups.entries()) {
      result[type] = {
        count: ops.length,
        successCount: ops.filter(op => op.success).length,
        failureCount: ops.filter(op => !op.success).length,
        averageDuration: this.calculateAverage(ops.map(op => op.duration || 0))
      }
    }
    
    return result
  }

  private getAlertSeverity(metric: string, current: number, threshold: number): 'low' | 'medium' | 'high' | 'critical' {
    const ratio = current / threshold
    
    if (ratio > 2) return 'critical'
    if (ratio > 1.5) return 'high'
    if (ratio > 1.2) return 'medium'
    return 'low'
  }

  private takeSnapshot(): void {
    const snapshot = this.getCurrentSnapshot()
    ;(snapshot as any).timestamp = Date.now()
    this.snapshots.push(snapshot)
    
    // 保留最近100个快照
    if (this.snapshots.length > 100) {
      this.snapshots.shift()
    }
    
    this.emit('snapshotTaken', snapshot)
  }

  // =========================================
  //  公共API
  // =========================================

  /**
   * 获取所有指标
   */
  getMetrics(): any {
    const result: any = {}
    for (const [key, value] of this.metrics.entries()) {
      result[key] = value
    }
    return result
  }

  /**
   * 清除所有数据
   */
  clear(): void {
    this.operations = []
    this.snapshots = []
    this.metrics.clear()
    this.emit('cleared')
  }

  /**
   * 导出性能数据
   */
  exportData(): {
    operations: any[]
    snapshots: PerformanceStats[]
    metrics: any
    exportTime: Date
  } {
    return {
      operations: [...this.operations],
      snapshots: [...this.snapshots],
      metrics: this.getMetrics(),
      exportTime: new Date()
    }
  }
}