/**
 * 基础使用示例
 */

import { 
  createFileHandleManager, 
  createAdvancedOperations,
  createPerformanceMonitor 
} from '../src'

async function basicUsageExample() {
  console.log('=== 基础使用示例 ===')
  
  // 1. 创建文件句柄管理器
  const manager = createFileHandleManager({
    maxHandles: 100,
    enableCache: true,
    enableMonitoring: true
  })
  
  try {
    // 2. 写入文件
    console.log('写入文件...')
    const writeResult = await manager.writeFile('./examples/test.txt', 'Hello, File Handle Library!', {
      atomic: true,
      createDirectories: true
    })
    
    if (writeResult.success) {
      console.log('✅ 文件写入成功')
      console.log('性能统计:', writeResult.stats)
    }
    
    // 3. 读取文件
    console.log('读取文件...')
    const readResult = await manager.readFile('./examples/test.txt', {
      cache: true
    })
    
    if (readResult.success) {
      console.log('✅ 文件读取成功')
      console.log('文件内容:', readResult.data)
    }
    
    // 4. 批量操作
    console.log('执行批量操作...')
    const batchResult = await manager.batchExecute([
      {
        type: 'write',
        path: './examples/batch1.txt',
        data: 'Batch file 1'
      },
      {
        type: 'write', 
        path: './examples/batch2.txt',
        data: 'Batch file 2'
      },
      {
        type: 'read',
        path: './examples/test.txt'
      }
    ])
    
    if (batchResult.success) {
      console.log('✅ 批量操作成功')
      console.log(`成功: ${batchResult.data?.successCount}, 失败: ${batchResult.data?.failureCount}`)
    }
    
    // 5. 获取性能统计
    const stats = manager.getPerformanceStats()
    console.log('📊 性能统计:', stats)
    
  } catch (error) {
    console.error('❌ 操作失败:', error)
  } finally {
    // 6. 清理资源
    await manager.cleanup()
    console.log('🧹 资源清理完成')
  }
}

async function advancedUsageExample() {
  console.log('\n=== 高级使用示例 ===')
  
  // 创建高级操作实例
  const advanced = createAdvancedOperations()
  
  try {
    // 1. 智能写入
    console.log('智能写入测试...')
    const largeContent = 'A'.repeat(1000000) // 1MB 内容
    
    const smartWriteResult = await advanced.smartWrite('./examples/large.txt', largeContent, {
      analyze: true
    })
    
    if (smartWriteResult.success) {
      console.log('✅ 智能写入成功')
    }
    
    // 2. 文件分析
    console.log('分析文件...')
    const analysis = await advanced.analyzeFile('./examples/large.txt')
    console.log('📋 文件分析结果:', analysis)
    
    // 3. 流式写入
    console.log('流式写入测试...')
    const hugeContent = 'B'.repeat(5000000) // 5MB 内容
    
    const streamResult = await advanced.streamWrite('./examples/huge.txt', hugeContent, {
      chunkSize: 64 * 1024 // 64KB chunks
    })
    
    if (streamResult.success) {
      console.log('✅ 流式写入成功')
    }
    
    // 4. 智能批量操作
    console.log('智能批量操作测试...')
    const smartBatchResult = await advanced.smartBatch([
      {
        type: 'write',
        path: './examples/smart1.txt',
        data: 'Smart batch 1'
      },
      {
        type: 'write',
        path: './examples/smart2.txt', 
        data: 'Smart batch 2'
      },
      {
        type: 'write',
        path: './examples/smart3.txt',
        data: 'Smart batch 3'
      }
    ])
    
    if (smartBatchResult.success) {
      console.log('✅ 智能批量操作成功')
      console.log(`成功: ${smartBatchResult.data?.successCount}, 失败: ${smartBatchResult.data?.failureCount}`)
    }
    
  } catch (error) {
    console.error('❌ 高级操作失败:', error)
  } finally {
    await advanced.cleanup()
    console.log('🧹 高级操作资源清理完成')
  }
}

async function monitoringExample() {
  console.log('\n=== 性能监控示例 ===')
  
  const monitor = createPerformanceMonitor()
  const manager = createFileHandleManager()
  
  try {
    // 开始监控
    monitor.startMonitoring(1000) // 1秒间隔
    console.log('📡 性能监控已启动')
    
    // 设置告警
    monitor.setAlertThreshold('operationTime', 100) // 100ms
    monitor.setAlertThreshold('memoryUsage', 50 * 1024 * 1024) // 50MB
    
    // 监听事件
    monitor.on('alert', (alert) => {
      console.warn('⚠️ 性能告警:', alert.message)
    })
    
    monitor.on('operationStarted', (operation) => {
      console.log('🚀 操作开始:', operation.type, operation.id)
    })
    
    monitor.on('operationCompleted', (operation) => {
      const status = operation.success ? '✅' : '❌'
      console.log(status, '操作完成:', operation.type, `(${operation.duration?.toFixed(2)}ms)`)
    })
    
    // 执行一些操作来测试监控
    for (let i = 0; i < 10; i++) {
      const opId = `test-op-${i}`
      
      // 记录操作开始
      monitor.startOperation('file-write', opId)
      
      try {
        // 执行文件操作
        await manager.writeFile(`./examples/monitor-test-${i}.txt`, `Test content ${i}`, {
          atomic: true,
          createDirectories: true
        })
        
        // 记录操作成功
        monitor.endOperation(opId, true)
        
      } catch (error) {
        // 记录操作失败
        monitor.endOperation(opId, false, (error as Error).message)
      }
      
      // 短暂延迟
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    
    // 等待一些监控数据
    await new Promise(resolve => setTimeout(resolve, 2000))
    
    // 生成性能报告
    const report = monitor.getPerformanceReport()
    console.log('\n📊 性能报告:')
    console.log('摘要:', report.summary)
    console.log('操作统计:', report.operations)
    console.log('趋势分析:', report.trends)
    console.log('活跃告警:', report.alerts)
    console.log('建议:', report.recommendations)
    
    // 获取当前快照
    const snapshot = monitor.getCurrentSnapshot()
    console.log('\n📸 当前性能快照:', snapshot)
    
  } finally {
    // 停止监控
    monitor.stopMonitoring()
    console.log('📡 性能监控已停止')
    
    await manager.cleanup()
    await monitor.cleanup()
    console.log('🧹 监控资源清理完成')
  }
}

async function completeExample() {
  console.log('🚀 开始完整示例...\n')
  
  try {
    await basicUsageExample()
    await advancedUsageExample()
    await monitoringExample()
    
    console.log('\n🎉 所有示例执行完成！')
    
  } catch (error) {
    console.error('\n❌ 示例执行失败:', error)
  }
}

// 如果直接运行此文件
if (require.main === module) {
  completeExample().catch(console.error)
}

export {
  basicUsageExample,
  advancedUsageExample,
  monitoringExample,
  completeExample
}