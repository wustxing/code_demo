/**
 * 库常量定义
 */

// 默认配置
export const DEFAULT_CONFIG = {
  MAX_HANDLES: 1000,
  CACHE_SIZE: 100,
  CACHE_TTL: 30000,
  BATCH_DELAY: 200,
  WRITE_DEBOUNCE_DELAY: 300,
  MONITORING_INTERVAL: 5000,
  SNAPSHOT_HISTORY_SIZE: 100,
  OPERATION_HISTORY_SIZE: 1000
} as const

// 文件大小阈值（字节）
export const FILE_SIZE_THRESHOLDS = {
  SMALL: 1024 * 1024,        // 1MB
  MEDIUM: 10 * 1024 * 1024,  // 10MB
  LARGE: 100 * 1024 * 1024,  // 100MB
  HUGE: 1024 * 1024 * 1024   // 1GB
} as const

// 默认忽略模式
export const DEFAULT_IGNORE_PATTERNS = [
  '**/node_modules/**',
  '**/.git/**',
  '**/dist/**',
  '**/build/**',
  '**/coverage/**',
  '**/.nyc_output/**',
  '**/*.tmp',
  '**/*.log',
  '**/.DS_Store',
  '**/Thumbs.db'
] as const

// 告警阈值
export const DEFAULT_ALERT_THRESHOLDS = {
  OPERATION_TIME: 1000,        // 1秒
  MEMORY_USAGE: 500 * 1024 * 1024,  // 500MB
  OPEN_HANDLES: 100,
  CACHE_HIT_RATE: 80,          // 80%
  SUCCESS_RATE: 95             // 95%
} as const

// 操作优先级
export const OPERATION_PRIORITY = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3
} as const

// 文件类型频率映射
export const FILE_FREQUENCY_MAP = {
  '.log': 10,
  '.tmp': 10,
  '.cache': 10,
  '.json': 5,
  '.xml': 5,
  '.yaml': 5,
  '.yml': 5,
  '.js': 3,
  '.ts': 3,
  '.py': 3,
  '.java': 3,
  '.cpp': 2,
  '.c': 2,
  '.h': 2,
  '.hpp': 2,
  '.txt': 1,
  '.md': 1,
  '.readme': 1
} as const

// 错误代码映射
export const ERROR_CODES = {
  FILE_NOT_FOUND: 'ENOENT',
  PERMISSION_DENIED: 'EACCES',
  FILE_LOCKED: 'ELOCKED',
  HANDLE_LIMIT_EXCEEDED: 'EMFILE',
  DISK_FULL: 'ENOSPC',
  INVALID_PATH: 'EINVAL',
  TIMEOUT: 'ETIMEDOUT',
  CACHE_ERROR: 'ECACHE',
  MONITOR_ERROR: 'EMONITOR'
} as const

// 性能等级
export const PERFORMANCE_LEVELS = {
  EXCELLENT: { min: 0, max: 100, color: '#22c55e' },
  GOOD: { min: 100, max: 300, color: '#3b82f6' },
  FAIR: { min: 300, max: 1000, color: '#f59e0b' },
  POOR: { min: 1000, max: Infinity, color: '#ef4444' }
} as const

// 缓存策略
export const CACHE_STRATEGIES = {
  LRU: 'lru',
  LFU: 'lfu',
  FIFO: 'fifo',
  TTL: 'ttl'
} as const

// 监控事件类型
export const MONITOR_EVENTS = {
  OPERATION_STARTED: 'operationStarted',
  OPERATION_COMPLETED: 'operationCompleted',
  FILE_CHANGE: 'fileChange',
  ALERT: 'alert',
  MONITORING_STARTED: 'monitoringStarted',
  MONITORING_STOPPED: 'monitoringStopped',
  SNAPSHOT_TAKEN: 'snapshotTaken',
  CLEARED: 'cleared'
} as const

// 平台特定配置
export const PLATFORM_CONFIG = {
  win32: {
    maxHandles: 2048,
    chunkSize: 64 * 1024,
    watcherOptions: {
      usePolling: false,
      interval: 100
    }
  },
  darwin: {
    maxHandles: 1024,
    chunkSize: 128 * 1024,
    watcherOptions: {
      usePolling: false,
      interval: 50
    }
  },
  linux: {
    maxHandles: 1024,
    chunkSize: 64 * 1024,
    watcherOptions: {
      usePolling: true,
      interval: 100
    }
  }
} as const

// 正则表达式模式
export const REGEX_PATTERNS = {
  FILE_EXTENSION: /\.(.+)$/,
  WINDOWS_PATH: /^[a-zA-Z]:\\/,
  UNIX_PATH: /^\//,
  TEMP_FILE: /\.tmp\.\d+\.[a-f0-9]+$/,
  VERSION_NUMBER: /\d+\.\d+\.\d+/,
  UUID: /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
} as const

// 时间单位（毫秒）
export const TIME_UNITS = {
  SECOND: 1000,
  MINUTE: 60 * 1000,
  HOUR: 60 * 60 * 1000,
  DAY: 24 * 60 * 60 * 1000
} as const

// 内存单位（字节）
export const MEMORY_UNITS = {
  KB: 1024,
  MB: 1024 * 1024,
  GB: 1024 * 1024 * 1024,
  TB: 1024 * 1024 * 1024 * 1024
} as const