// src/main/security-manager.ts
import { exec } from 'child_process'
import { promisify } from 'util'
import path from 'path'
import fs from 'fs-extra'
import chokidar from 'chokidar'

const execAsync = promisify(exec)
// 🚫 黑名单列表
const IGNORE_DIRS = ['.git', 'node_modules', 'dist', 'build', '.vscode', '.idea']

export class SecurityManager {
  private rootPath = ''
  private watcher: chokidar.FSWatcher | null = null
  private isWindows = process.platform === 'win32'

  /**
   * 🔒 开启“完全独占模式”
   */
  async lockProject(dirPath: string) {
    this.rootPath = dirPath
    console.log(`🛡️ 正在开启独占模式 (智能排除): ${dirPath}`)

    // 1. 系统级权限锁定 (递归)
    // await this.applySystemLock(dirPath, true)
        // 1. 智能遍历并锁定
    await this.applySmartLock(dirPath, true)

    // 2. 启动哨兵 (防止漏网之鱼)
    this.startSentry(dirPath)
  }

  /**
   * 🔓 关闭独占模式 (恢复权限)
   */
  async unlockProject() {
    if (!this.rootPath) return

    console.log(`🔓 正在解除独占模式...`)
    
    // 1. 关闭哨兵
    if (this.watcher) {
      await this.watcher.close()
      this.watcher = null
    }

    // 2. 恢复系统权限
    await this.applySystemLock(this.rootPath, false, true) // true 表示强制递归
    this.rootPath = ''
  }

  /**
   * ✏️ 特权写入文件
   */
  async privilegedWrite(filePath: string, content: string) {
    // 1. 临时解锁单个文件
    await this.unlockSingleFile(filePath)

    try {
      // 2. 写入
      await fs.writeFile(filePath, content, 'utf-8')
    } finally {
      // 3. 立即回锁
      await this.lockSingleFile(filePath)
    }
  }

  /**
   * 📄 特权创建文件/文件夹
   */
  async privilegedCreate(targetPath: string, type: 'file' | 'directory') {
    const parentDir = path.dirname(targetPath)
    
    // 1. 解锁父目录 (才有权限创建子项)
    await this.unlockSingleFile(parentDir)

    try {
      if (type === 'directory') {
        await fs.ensureDir(targetPath)
      } else {
        await fs.ensureFile(targetPath)
      }
    } finally {
      // 3. 回锁父目录 & 锁定新文件
      await this.lockSingleFile(parentDir)
      await this.lockSingleFile(targetPath)
    }
  }

  /**
   * 🗑️ 特权删除
   */
  async privilegedDelete(targetPath: string) {
    const parentDir = path.dirname(targetPath)
    
    // 1. 解锁父目录 (才有权限删除子项) 和 目标本身
    await this.unlockSingleFile(parentDir)
    await this.unlockSingleFile(targetPath) // 防止自身只读无法删除

    try {
      await fs.remove(targetPath)
    } finally {
      // 3. 回锁父目录
      await this.lockSingleFile(parentDir)
    }
  }

   /**
   * ✨ 特权重命名 (或移动)
   * 逻辑：解锁旧父目录 & 文件 -> 重命名 -> 锁旧父目录 & 锁新文件
   */
  async privilegedRename(oldPath: string, newPath: string) {
    const oldParent = path.dirname(oldPath)
    const newParent = path.dirname(newPath)
    
    // 判断是否是移动到另一个文件夹 (通常重命名是在同一个文件夹，但也支持移动)
    const isMove = oldParent !== newParent

    // 1. 解锁阶段
    // 解锁旧父目录 (允许从中移除条目)
    await this.unlockSingleFile(oldParent)
    
    // 解锁文件本身 (允许修改其元数据/路径，Windows 上 Deny Delete 也会阻止重命名)
    await this.unlockSingleFile(oldPath)

    // 如果是移动到不同目录，还需要解锁目标父目录
    if (isMove) {
      await this.unlockSingleFile(newParent)
    }

    try {
      // 2. 执行重命名
      await fs.rename(oldPath, newPath)
    } finally {
      // 3. 回锁阶段 (无论成功失败，都要尝试恢复锁)
      
      // 恢复旧父目录
      await this.lockSingleFile(oldParent)

      // 如果是移动，恢复新父目录
      if (isMove) {
        await this.lockSingleFile(newParent)
      }

      // ⚠️ 关键：新路径下的文件必须被锁住 (因为重命名后，原有的路径失效，新路径可能失去了锁)
      // (虽然在同一个盘符下移动通常保留 ACL，但为了保险起见，显式锁一次)
      if (await fs.pathExists(newPath)) {
        await this.lockSingleFile(newPath)
      }
    }
  }

  // =========================================
  //  底层系统命令实现
  // =========================================

   // =========================================
  //  核心优化：智能锁定逻辑
  // =========================================

  private async applySmartLock(basePath: string, isLock: boolean) {
    // 读取根目录下的第一级内容
    const items = await fs.readdir(basePath, { withFileTypes: true })

    for (const item of items) {
      const fullPath = path.join(basePath, item.name)

      // 1. 检查是否在黑名单中
      if (IGNORE_DIRS.includes(item.name)) {
        console.log(`⏩ 跳过忽略目录: ${item.name}`)
        continue
      }

      // 2. 执行锁定
      if (item.isDirectory()) {
        // 如果是普通文件夹 (如 src)，执行递归锁定 (/T)
        // 这样 src 下面有 1000 个文件也会被一次性锁住，效率很高
        await this.applySystemLock(fullPath, isLock, true)
      } else {
        // 如果是文件，直接锁
        await this.lockSingleFile(fullPath)
      }
    }
    
    // 最后，别忘了锁根目录本身（防止根目录被重命名），但不递归
    // 注意：这里我们只锁根目录的“属性”，不加 /T
    await this.lockSingleFile(basePath) 
  }
   // 修改底层的命令执行方法，增加 recursive 参数
  private async applySystemLock(targetPath: string, isLock: boolean, recursive: boolean) {
    if (this.isWindows) {
      // Windows: 使用 icacls 拒绝写入和删除
      // /deny Everyone:(OI)(CI)(DE,DC,WD,AD,WEA,WA)
      // OI: Object Inherit (对象继承)
      // CI: Container Inherit (容器继承)
      // DE: Delete, DC: Delete Child
      // WD: Write Data, AD: Append Data
       const perm = isLock 
        ? '/deny Everyone:(OI)(CI)(DE,DC,WD,AD,WEA,WA)' 
        : '/remove:d Everyone'
        // 关键：只有 recursive 为 true 时才加 /T
      const recursiveFlag = recursive ? '/T' : ''
       const cmd = `icacls "${targetPath}" ${perm} ${recursiveFlag} /C /Q`
      try { await execAsync(cmd) } catch (e) {}
    //   const cmd = isLock
    //     ? `icacls "${targetPath}" /deny Everyone:(OI)(CI)(DE,DC,WD,AD,WEA,WA) /T /C /Q`
    //     : `icacls "${targetPath}" /remove:d Everyone /T /C /Q`
      
    //   try { await execAsync(cmd) } catch (e) { /* 忽略部分权限错误 */ }

    } else {
      // Mac/Linux: 移除写权限 (chmod -R a-w)
      // 注意：这在 Linux 上不能完全防止拥有者删除，但能防止修改
         // Mac/Linux
      const perm = isLock ? 'a-w' : 'u+w'
      const recursiveFlag = recursive ? '-R' : ''
      const cmd = `chmod ${recursiveFlag} ${perm} "${targetPath}"`
      try { await execAsync(cmd) } catch (e) {}
    }
  }

  private async lockSingleFile(targetPath: string) {
    if (this.isWindows) {
      // 锁定单个文件 (不带 /T 递归)
      await execAsync(`icacls "${targetPath}" /deny Everyone:(DE,DC,WD,AD,WEA,WA) /C /Q`)
    } else {
      await execAsync(`chmod a-w "${targetPath}"`)
    }
  }

  private async unlockSingleFile(targetPath: string) {
    if (this.isWindows) {
      await execAsync(`icacls "${targetPath}" /remove:d Everyone /C /Q`)
    } else {
      await execAsync(`chmod u+w "${targetPath}"`)
    }
  }

  // =========================================
  //  哨兵模式：防止外部强行创建文件
  // =========================================
  private startSentry(dirPath: string) {
    this.watcher = chokidar.watch(dirPath, {
      ignored: /(^|[\/\\])\../,
      ignoreInitial: true, // 不处理已存在的文件
      persistent: true
    })

    // 如果检测到有新文件/文件夹被外部创建（此时我们没有调用 privilegedCreate）
    // 说明用户可能通过更高权限强行塞了文件进来
    // 策略：立即锁定它，或者根据需求直接删除它
    this.watcher.on('add', async (filePath) => {
        console.warn(`🚨 检测到外部新增文件: ${filePath}，正在强制锁定...`)
        await this.lockSingleFile(filePath)
    })
    
    this.watcher.on('addDir', async (p) => {
        await this.lockSingleFile(p)
    })
  }
}

export const securityManager = new SecurityManager()