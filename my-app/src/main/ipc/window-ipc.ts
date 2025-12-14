// src/main/ipc/window-ipc.ts
import { ipcMain, screen, BrowserWindow } from 'electron'

/**
 * 注册窗口相关的 IPC 监听
 */
export function setupWindowIPC() {
    // IPC test
    ipcMain.on('ping', () => console.log('pong'))
    // 移除旧的监听器 (防止热重载时重复注册导致报错)
    ipcMain.removeHandler('check-cursor-outside-window')

    ipcMain.handle('check-cursor-outside-window', (event) => {

        console.log('check-cursor-outside-window')
        // 1. 获取鼠标绝对坐标
        const point = screen.getCursorScreenPoint()

        // 2. 获取所有窗口
        const allWindows = BrowserWindow.getAllWindows()

        // 3. 判断是否在任意窗口内
        const isInsideAnyWindow = allWindows.some(win => {
            // 忽略最小化或不可见的窗口
            if (win.isMinimized() || !win.isVisible()) return false

            const bounds = win.getBounds()
            return (
                point.x >= bounds.x &&
                point.x <= bounds.x + bounds.width &&
                point.y >= bounds.y &&
                point.y <= bounds.y + bounds.height
            )
        })

        // 返回 true 表示在所有窗口之外 (可以 Popout)
        return !isInsideAnyWindow
    })

    // 示例：前端请求最大化当前窗口
    ipcMain.on('window-maximize', (event) => {
        // 技巧：通过 event.sender 找到触发事件的那个具体窗口
        // 这样你就不用传递 mainWindow 了，谁调用的就操作谁，完美支持多窗口
        const win = BrowserWindow.fromWebContents(event.sender)
        if (win) {
            if (win.isMaximized()) {
                win.unmaximize()
            } else {
                win.maximize()
            }
        }
    })

     // ✅ 新增：激活（置顶/聚焦）发送请求的那个窗口
  ipcMain.handle('activate-current-window', (event) => {
    // 找到触发事件的窗口
     console.log('activate-current-window id:')
    const win = BrowserWindow.fromWebContents(event.sender)
    console.log('activate-current-window id:', win?.id)
    if (win) {
      // 如果最小化了，先还原
      if (win.isMinimized()) win.restore()
      // 聚焦窗口 (Windows/Mac/Linux 通用)
      win.show()
      win.focus()
      return true
    }
    return false
  })

    // 你可以在这里继续添加其他窗口相关的 IPC
    // ipcMain.on('window-minimize', ...)
    // ipcMain.handle('window-get-id', ...)
}