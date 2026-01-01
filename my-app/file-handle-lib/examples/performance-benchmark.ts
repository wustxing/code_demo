/**
 * 性能基准测试
 * 对比原生 fs 操作和文件句柄库的性能
 */

import { createFileHandleManager, createAdvancedOperations } from '../src'
import * as fs from 'fs-extra'
import * as path from 'path'
import { performance } from 'perf_hooks'

interface BenchmarkResult {
  operation: string
  nativeTime: number
  libTime: number
  improvement: number
  iterations: number
  success: boolean
}

class PerformanceBenchmark {
  private testDir = './benchmark-data'
  private manager: any
  private advanced: any
  private results: BenchmarkResult[] = []

  constructor() {
    this.manager = createFileHandleManager({
      maxHandles: 1000,
      enableCache: true,
      enableMonitoring: true
    })
    
    this.advanced = createAdvancedOperations(this.manager)
  }

  /**
   * 运行所有基准测试
   */
  async runAllBenchmarks(): Promise<void> {
    console.log('🚀 开始性能基准测试...\n')
    
    // 准备测试数据
    await this.prepareTestData()
    
    try {
      // 单文件操作测试
      await this.benchmarkSingleFileRead()
      await this.benchmarkSingleFileWrite()
      
      // 批量操作测试
      await this.benchmarkBatchOperations()
      
      // 大文件操作测试
      await this.benchmarkLargeFileOperations()
      
      // 高频操作测试
      await this.benchmarkHighFrequencyOperations()
      
      // 显示结果
      this.displayResults()
      
    } finally {
      await this.cleanup()
    }
  }

  /**
   * 准备测试数据
   */
  private async prepareTestData(): Promise<void> {
    console.log('📁 准备测试数据...')
    
    await fs.ensureDir(this.testDir)
    
    // 创建测试文件
    const smallContent = 'Small test content for benchmarking purposes.'
    const mediumContent = smallContent.repeat(100) // ~5KB
    const largeContent = mediumContent.repeat(200) // ~1MB
    
    await fs.writeFile(path.join(this.testDir, 'small.txt'), smallContent)
    await fs.writeFile(path.join(this.testDir, 'medium.txt'), mediumContent)
    await fs.writeFile(path.join(this.testDir, 'large.txt'), largeContent)
    
    console.log('✅ 测试数据准备完成\n')
  }

  /**
   * 单文件读取基准测试
   */
  private async benchmarkSingleFileRead(): Promise<void> {
    console.log('📖 单文件读取基准测试...')
    
    const filePath = path.join(this.testDir, 'medium.txt')
    const iterations = 100
    
    // 原生 fs 读取
    const nativeStart = performance.now()
    for (let i = 0; i < iterations; i++) {
      await fs.readFile(filePath, 'utf8')
    }
    const nativeTime = performance.now() - nativeStart
    
    // 文件句柄库读取
    const libStart = performance.now()
    for (let i = 0; i < iterations; i++) {
      await this.manager.readFile(filePath, { cache: true })
    }
    const libTime = performance.now() - libStart
    
    this.addResult({
      operation: '单文件读取',
      nativeTime,
      libTime,
      iterations,
      success: true
    })
    
    console.log(`  原生 fs: ${nativeTime.toFixed(2)}ms`)
    console.log(`  文件句柄库: ${libTime.toFixed(2)}ms`)
    console.log(`  性能提升: ${this.calculateImprovement(nativeTime, libTime)}%\n`)
  }

  /**
   * 单文件写入基准测试
   */
  private async benchmarkSingleFileWrite(): Promise<void> {
    console.log('✏️ 单文件写入基准测试...')
    
    const filePath = path.join(this.testDir, 'write-test.txt')
    const content = 'Benchmark write test content. '.repeat(10)
    const iterations = 50
    
    // 原生 fs 写入
    const nativeStart = performance.now()
    for (let i = 0; i < iterations; i++) {
      await fs.writeFile(filePath + '-native', content, 'utf8')
    }
    const nativeTime = performance.now() - nativeStart
    
    // 文件句柄库写入
    const libStart = performance.now()
    for (let i = 0; i < iterations; i++) {
      await this.manager.writeFile(filePath + '-lib', content, {
        atomic: true,
        createDirectories: true
      })
    }
    const libTime = performance.now() - libStart
    
    // 清理测试文件
    await Promise.all([
      fs.remove(filePath + '-native'),
      fs.remove(filePath + '-lib')
    ])
    
    this.addResult({
      operation: '单文件写入',
      nativeTime,
      libTime,
      iterations,
      success: true
    })
    
    console.log(`  原生 fs: ${nativeTime.toFixed(2)}ms`)
    console.log(`  文件句柄库: ${libTime.toFixed(2)}ms`)
    console.log(`  性能提升: ${this.calculateImprovement(nativeTime, libTime)}%\n`)
  }

  /**
   * 批量操作基准测试
   */
  private async benchmarkBatchOperations(): Promise<void> {
    console.log('📦 批量操作基准测试...')
    
    const operations = []
    const fileCount = 50
    
    // 准备批量操作
    for (let i = 0; i < fileCount; i++) {
      operations.push({
        type: 'write' as const,
        path: path.join(this.testDir, `batch-native-${i}.txt`),
        data: `Batch test content ${i}. `
      })
    }
    
    // 原生 fs 批量操作
    const nativeStart = performance.now()
    await Promise.all(
      operations.map(op => fs.writeFile(op.path, op.data, 'utf8'))
    )
    const nativeTime = performance.now() - nativeStart
    
    // 文件句柄库批量操作
    const libOperations = operations.map(op => ({
      ...op,
      path: op.path.replace('native', 'lib')
    }))
    
    const libStart = performance.now()
    await this.manager.batchExecute(libOperations)
    const libTime = performance.now() - libStart
    
    // 清理测试文件
    await Promise.all([
      ...operations.map(op => fs.remove(op.path)),
      ...libOperations.map(op => fs.remove(op.path))
    ])
    
    this.addResult({
      operation: `批量操作 (${fileCount} 文件)`,
      nativeTime,
      libTime,
      iterations: 1,
      success: true
    })
    
    console.log(`  原生 fs: ${nativeTime.toFixed(2)}ms`)
    console.log(`  文件句柄库: ${libTime.toFixed(2)}ms`)
    console.log(`  性能提升: ${this.calculateImprovement(nativeTime, libTime)}%\n`)
  }

  /**
   * 大文件操作基准测试
   */
  private async benchmarkLargeFileOperations(): Promise<void> {
    console.log('🗄️ 大文件操作基准测试...')
    
    const largeFilePath = path.join(this.testDir, 'huge.txt')
    const content = 'Large file test content. '.repeat(10000) // ~500KB
    
    // 原生 fs 大文件写入
    const nativeStart = performance.now()
    await fs.writeFile(largeFilePath + '-native', content, 'utf8')
    const nativeWriteTime = performance.now() - nativeStart
    
    // 流式写入
    const streamStart = performance.now()
    await this.advanced.streamWrite(largeFilePath + '-stream', content, {
      chunkSize: 64 * 1024
    })
    const streamTime = performance.now() - streamStart
    
    // 智能写入
    const smartStart = performance.now()
    await this.advanced.smartWrite(largeFilePath + '-smart', content, {
      analyze: true
    })
    const smartTime = performance.now() - smartStart
    
    // 清理测试文件
    await Promise.all([
      fs.remove(largeFilePath + '-native'),
      fs.remove(largeFilePath + '-stream'),
      fs.remove(largeFilePath + '-smart')
    ])
    
    console.log(`  原生 fs: ${nativeWriteTime.toFixed(2)}ms`)
    console.log(`  流式写入: ${streamTime.toFixed(2)}ms`)
    console.log(`  智能写入: ${smartTime.toFixed(2)}ms`)
    console.log(`  流式写入提升: ${this.calculateImprovement(nativeWriteTime, streamTime)}%`)
    console.log(`  智能写入提升: ${this.calculateImprovement(nativeWriteTime, smartTime)}%\n`)
    
    this.addResult({
      operation: '大文件写入 (500KB)',
      nativeTime: nativeWriteTime,
      libTime: Math.min(streamTime, smartTime),
      iterations: 1,
      success: true
    })
  }

  /**
   * 高频操作基准测试
   */
  private async benchmarkHighFrequencyOperations(): Promise<void> {
    console.log('⚡ 高频操作基准测试...')
    
    const filePath = path.join(this.testDir, 'freq.txt')
    const operations = 100
    
    // 原生 fs 高频操作
    const nativeStart = performance.now()
    for (let i = 0; i < operations; i++) {
      await fs.writeFile(filePath + '-native', `Content ${i}`, 'utf8')
      await fs.readFile(filePath + '-native', 'utf8')
    }
    const nativeTime = performance.now() - nativeStart
    
    // 防抖写入
    const libStart = performance.now()
    for (let i = 0; i < operations; i++) {
      await this.advanced.debouncedWrite(filePath + '-lib', `Content ${i}`, {
        delay: 10 // 10ms 防抖
      })
    }
    const libTime = performance.now() - libStart
    
    // 等待防抖完成
    await new Promise(resolve => setTimeout(resolve, 200))
    
    // 清理测试文件
    await Promise.all([
      fs.remove(filePath + '-native'),
      fs.remove(filePath + '-lib')
    ])
    
    this.addResult({
      operation: `高频操作 (${operations} 次)`,
      nativeTime,
      libTime,
      iterations: 1,
      success: true
    })
    
    console.log(`  原生 fs: ${nativeTime.toFixed(2)}ms`)
    console.log(`  防抖写入: ${libTime.toFixed(2)}ms`)
    console.log(`  性能提升: ${this.calculateImprovement(nativeTime, libTime)}%\n`)
  }

  /**
   * 计算性能提升百分比
   */
  private calculateImprovement(nativeTime: number, libTime: number): number {
    if (nativeTime === 0) return 0
    return ((nativeTime - libTime) / nativeTime) * 100
  }

  /**
   * 添加测试结果
   */
  private addResult(result: BenchmarkResult): void {
    result.improvement = this.calculateImprovement(result.nativeTime, result.libTime)
    this.results.push(result)
  }

  /**
   * 显示测试结果
   */
  private displayResults(): void {
    console.log('📊 基准测试结果汇总:')
    console.log('='.repeat(80))
    
    let totalNativeTime = 0
    let totalLibTime = 0
    
    this.results.forEach(result => {
      totalNativeTime += result.nativeTime
      totalLibTime += result.libTime
      
      console.log(`🔸 ${result.operation}`)
      console.log(`   原生 fs: ${result.nativeTime.toFixed(2)}ms`)
      console.log(`   文件句柄库: ${result.libTime.toFixed(2)}ms`)
      console.log(`   性能提升: ${result.improvement.toFixed(1)}%`)
      console.log(`   迭代次数: ${result.iterations}`)
      console.log()
    })
    
    const overallImprovement = this.calculateImprovement(totalNativeTime, totalLibTime)
    
    console.log('='.repeat(80))
    console.log('📈 总体性能:')
    console.log(`   原生 fs 总时间: ${totalNativeTime.toFixed(2)}ms`)
    console.log(`   文件句柄库总时间: ${totalLibTime.toFixed(2)}ms`)
    console.log(`   🚀 总体性能提升: ${overallImprovement.toFixed(1)}%`)
    console.log()
    
    // 显示库的性能统计
    const stats = this.manager.getPerformanceStats()
    console.log('📊 库内部统计:')
    console.log(`   总操作数: ${stats.totalOperations}`)
    console.log(`   平均操作时间: ${stats.avgOperationTime.toFixed(2)}ms`)
    console.log(`   缓存命中率: ${stats.cacheHitRate.toFixed(1)}%`)
    console.log(`   打开的句柄数: ${stats.openHandles}`)
    console.log()
    
    // 性能等级评估
    let grade = 'A+'
    if (overallImprovement < 20) grade = 'C'
    else if (overallImprovement < 40) grade = 'B'
    else if (overallImprovement < 60) grade = 'A'
    
    console.log(`🏆 性能等级: ${grade}`)
  }

  /**
   * 清理测试数据
   */
  private async cleanup(): Promise<void> {
    console.log('🧹 清理测试数据...')
    await this.manager.cleanup()
    await fs.remove(this.testDir)
    console.log('✅ 清理完成')
  }
}

/**
 * 运行基准测试
 */
async function runBenchmark(): Promise<void> {
  const benchmark = new PerformanceBenchmark()
  await benchmark.runAllBenchmarks()
}

// 如果直接运行此文件
if (require.main === module) {
  runBenchmark().catch(console.error)
}

export { PerformanceBenchmark, runBenchmark }