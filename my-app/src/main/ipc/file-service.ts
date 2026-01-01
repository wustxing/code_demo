// src/main/file-service.ts
import fs from 'fs-extra'
import path from 'path'
import { securityManager } from './security-manager' // 复用上一条回答中的 SecurityManager

export class FileService {
  // 当前是否处于锁定模式
  private isLockedMode = false
  // 当前打开的工程根目录
  private currentRootPath = ''

  /**
   * 打开工程
   */
  async openProject(dirPath: string) {
    this.currentRootPath = dirPath
    
    // 默认打开时为普通模式，或者你可以设计为默认锁定
    // 这里演示：打开时不锁，由用户手动切换，或者保持上次状态
    if (this.isLockedMode) {
      await securityManager.lockProject(dirPath)
    }
    return true
  }

  /**
   * 关闭工程
   */
  async closeProject() {
    if (this.isLockedMode) {
      await securityManager.unlockProject()
    }
    this.currentRootPath = ''
    this.isLockedMode = false
  }

  /**
   * ✨ 核心功能：切换模式
   */
  async toggleLockMode(locked: boolean) {
    if (!this.currentRootPath) throw new Error('未打开工程')

    if (locked) {
      // 切换到锁定模式
      await securityManager.lockProject(this.currentRootPath)
      this.isLockedMode = true
      console.log('🔄 模式切换: [独占锁定]')
    } else {
      // 切换到普通模式
      await securityManager.unlockProject()
      this.isLockedMode = false
      console.log('🔄 模式切换: [普通模式]')
    }
    return this.isLockedMode
  }

  /**
   * 获取当前模式
   */
  getMode() {
    return this.isLockedMode
  }

  // ==========================================
  //  统一 CRUD 操作 (自动判断模式)
  // ==========================================

  async writeFile(filePath: string, content: string) {
    if (this.isLockedMode) {
      // 🔒 锁定模式：走特权通道 (Unlock -> Write -> Lock)
      return await securityManager.privilegedWrite(filePath, content)
    } else {
      // 🔓 普通模式：走原生 Node.js API
      return await fs.writeFile(filePath, content, 'utf-8')
    }
  }

//   async createFile(targetPath: string, type: 'file' | 'directory') {
//     if (this.isLockedMode) {
//       return await securityManager.privilegedCreate(targetPath, type)
//     } else {
//       if (type === 'directory') {
//         return await fs.ensureDir(targetPath)
//       } else {
//         return await fs.ensureFile(targetPath)
//       }
//     }
//   }
  

  async deleteEntry(targetPath: string) {
    if (this.isLockedMode) {
      return await securityManager.privilegedDelete(targetPath)
    } else {
      // 普通模式直接删 (建议移入回收站，这里演示直接删)
      return await fs.remove(targetPath)
    }
  }
  
  async renameEntry(oldPath: string, newName: string) {
    const dir = path.dirname(oldPath)
    const newPath = path.join(dir, newName)
    
    if (this.isLockedMode) {
        // SecurityManager 需要补充一个 privilegedRename 方法
        // 逻辑同 delete/create：解锁父目录 -> rename -> 加锁
        // 这里暂时先用 unlock -> rename -> lock 模拟
        await securityManager.privilegedRename(oldPath, newPath) 
    } else {
        await fs.rename(oldPath, newPath)
    }
    return newPath
  }
    /**
   * 📖 读取文件内容
   * (读取通常不受写锁影响，直接读即可)
   */
  async readFile(filePath: string) {
    // 统一读取，如果文件不存在会抛错
    return await fs.readFile(filePath, 'utf-8')
  }
  /**
   * ✨ 创建文件或文件夹 (自动判断模式)
   */
  async createEntry(targetPath: string, type: 'file' | 'directory') {
    if (this.isLockedMode) {
      // 🔒 锁定模式：走特权创建流程
      console.log(`[FileService] 特权创建: ${targetPath}`)
      await securityManager.privilegedCreate(targetPath, type)
    } else {
      // 🔓 普通模式：直接创建
      console.log(`[FileService] 普通创建: ${targetPath}`)
      if (type === 'directory') {
        await fs.ensureDir(targetPath)
      } else {
        await fs.ensureFile(targetPath)
      }
    }
    return true
  }
}

export const fileService = new FileService()