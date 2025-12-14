// src/utils/tab-manager.ts

const TAB_CHANNEL_NAME = 'dockview-tab-manager'

interface TabMessage {
  type: 'CHECK_TAB_EXIST' | 'TAB_FOUND'
  tabId: string
}

/**
 * 尝试查找并激活已存在的 Tab
 * @param tabId 要查找的 Tab ID
 * @returns Promise<boolean> true 表示找到了并已激活，false 表示没找到
 */
export function findAndActivateTab(tabId: string): Promise<boolean> {
  return new Promise((resolve) => {
    const channel = new BroadcastChannel(TAB_CHANNEL_NAME)
    let isFound = false
    
    // 1. 监听回复
    const handler = (event: MessageEvent<TabMessage>) => {
      if (event.data.type === 'TAB_FOUND' && event.data.tabId === tabId) {
        isFound = true
        cleanup()
        resolve(true) // 找到了！
      }
    }

    const cleanup = () => {
      channel.removeEventListener('message', handler)
      channel.close()
    }

    channel.addEventListener('message', handler)

    // 2. 发出询问广播
    // "嘿！大家注意，有人有点名要找 [tabId]，有的请吱一声并跳出来！"
    channel.postMessage({
      type: 'CHECK_TAB_EXIST',
      tabId
    })

    // 3. 设置超时
    // 如果 200ms 内没人回复，就认为不存在
    setTimeout(() => {
      if (!isFound) {
        cleanup()
        resolve(false) // 没找到
      }
    }, 200)
  })
}

/**
 * 【在 App.vue 初始化时调用】
 * 注册监听器：响应别人的查询
 * @param dockAPI Dockview 的 API 实例
 */
export function registerTabManager(dockAPI: any) {
  const channel = new BroadcastChannel(TAB_CHANNEL_NAME)

  channel.onmessage = async (event: MessageEvent<TabMessage>) => {
    if (event.data.type === 'CHECK_TAB_EXIST') {
      const targetId = event.data.tabId
      
      // 1. 检查我这个窗口有没有这个 Tab
      const panel = dockAPI.getPanel(targetId)

      if (panel) {
        console.log(`🙋‍♂️ 我这里有 Tab [${targetId}]，正在激活...`)

        // 2. 告诉发起者：我找到了！
        channel.postMessage({
          type: 'TAB_FOUND',
          tabId: targetId
        })

        // 3. 激活 Dockview 里的 Tab (让它显示出来)
        panel.api.setActive()

        // 4. 调用主进程：把自己这个窗口置顶
        // 假设你在 preload 里暴露了 activateWindow
        if (window.api && (window.api as any).activateCurrentWindow) {
           await (window.api as any).activateCurrentWindow()
        } else {
            console.log(`🙋‍♂️ 我这里有 Tab [${targetId}]，但没有找到主进程的 activateWindow 方法，无法置顶...`)
           // 兼容写法，如果 preload 没配好，用 window.focus 试试 (有时候会被浏览器拦截)
           window.focus() 
        }
      }
    }
  }

  // 返回清理函数
  return () => channel.close()
}