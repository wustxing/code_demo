<template>
  <div class="app-container" @dragover.prevent @drop="onDrop">

    <Sidebar  @openSettings="onOpenSettings" />

    <DockviewVue class="dockview-wrapper" :onReady="onReady" />
    <!-- :components="components"
      :tabComponents="tabComponents" -->

  </div>
</template>

<script setup lang="ts">
import { DockviewVue, DockviewReadyEvent, IDockviewPanelProps } from 'dockview-vue'
import { computed, onMounted, onUnmounted,ref } from 'vue'
import Sidebar from './components/Sidebar.vue'
import { receiveFromParent } from '@renderer/utils/window-sync' // 引入工具
import { registerTabManager } from './utils/tab-manager' // 引入刚才写的工具


// === 3. 处理 Dockview API 和 频道监听 ===
let dockAPI = ref<any>(null) // 保存 API 引用
let capi = computed(() => dockAPI.value)

let cleanupTabManager: Function | null = null

function onOpenSettings(data: any) {
  console.log('打开设置',data)
  dockAPI.value?.addPanel(data)
}
// 3. 初始化布局
const onReady = async (event: DockviewReadyEvent) => {
  dockAPI.value = event.api
  const api = event.api
  console.log('👋 Dockview is ready:', api)
  //  api.onDidRemovePanel(() => {
  //   if (api.totalNumPanels === 0 && window.opener) {
  //     window.close()
  //   }
  // })
// 一旦 dockview 准备好，我就开始监听 "有没有人找 Tab"
  cleanupTabManager = registerTabManager(api)

  // === 2. 解析 URL 参数，判断是否是弹出窗口 ===
  const urlParams = new URLSearchParams(window.location.search)
  const isPopout = urlParams.get('popout') === 'true'
  const targetPanelId = urlParams.get('panelId')
  const targetTitle = urlParams.get('title')

  if (isPopout && targetPanelId) {
    // === 情况 A: 我是弹出窗口 ===
    // 只添加被拖出来的那个面板

     // 1. 【关键】调用封装好的接收方法
      // 这里支持泛型，会有代码提示
      const data = await receiveFromParent<any>('dockview-popout', targetPanelId)
        console.log('👶 收到父窗口投喂:', data)
    api.addPanel({
      id: targetPanelId, // 保持 ID 一致，利于 Pinia 状态对应
      component: 'ContentPanel',
      tabComponent: 'CustomTab',
      params: { title: targetTitle || 'New Window' },
      title: targetTitle || 'New Window'
    })
  } else {
    // === 情况 B: 我是主窗口 (没有 popout 参数) ===
    // 只有主窗口才初始化默认布局，防止无限递归
    // api.addPanel({
    //   id: 'panel_1',
    //   component: 'ContentPanel',
    //   tabComponent: 'CustomTab',
    //   params: { title: '窗口 1' },
    //   title: '窗口 1'
    // })

    // api.addPanel({
    //   id: 'panel_2',
    //   component: 'ContentPanel',
    //   tabComponent: 'CustomTab',
    //   params: { title: '窗口 2' },
    //   title: '窗口 2',
    //   position: { referencePanel: 'panel_1', direction: 'right' }
    // })

    for (let i = 0; i <= 2; i++) {
      let obj = {
        id: 'panel_' + i,
        component: 'ContentPanel',
        tabComponent: 'CustomTab',
        params: { title: '窗口 ' + i },
        title: '窗口 ' + i
      }
      api.addPanel(obj)
    }
  }

}

// === 1. 定义通讯频道 (用于通知旧窗口关闭面板) ===
const dndChannel = new BroadcastChannel('dockview-dnd-sync')
// === 2. 监听“拖回来”的 Drop 事件 ===
const onDrop = (e: DragEvent) => {
  const transferData = e.dataTransfer?.getData('application/json1')
  console.log('Drop 事件收到数据:', transferData)
  if (transferData) {
    try {
      const { panelId, title } = JSON.parse(transferData)

      // 检查：如果这个面板已经在当前窗口里了（防止自己拖给自己），就不处理
      // 这里我们需要拿到 dockview 的 api 实例，我们可以把它存个全局变量或者 ref
      if (dockAPI.value && !dockAPI.value.getPanel(panelId)) {

        console.log('📥 接收到来自其他窗口的面板:', title)

        // A. 在当前窗口添加面板
        dockAPI.value.addPanel({
          id: panelId,
          component: 'ContentPanel',
          tabComponent: 'CustomTab',
          params: { title },
          title: title
        })

        // B. 广播通知：告诉来源窗口“我已经接收了这个面板，你可以删除了”
        dndChannel.postMessage({
          type: 'PANEL_MOVED',
          panelId: panelId
        })
      }
    } catch (err) {
      // 忽略非 JSON 数据（可能是用户拖拽了其他无关的东西）
    }
  }
}

// === 4. 监听广播 (我是来源窗口时的逻辑) ===
dndChannel.onmessage = (event) => {
  const { type, panelId } = event.data

  if (type === 'PANEL_MOVED' && dockAPI.value) {
    // 检查我这里有没有这个面板
    const panel = dockAPI.value.getPanel(panelId)
    if (panel) {
      console.log('📤 面板已被移动到其他窗口，正在从当前窗口移除:', panelId)
      // 关闭面板 (这会触发 onDidRemovePanel，如果窗口空了会自动关闭)
      panel.api.close()
    }
  }
}
// const dpc = new BroadcastChannel('dockview-popout-channel')
// let hasReceivedDatac = false;

onMounted(() => {
  
  // dpc.onmessage = (event) => {
    
  //   if (event.data.type === 'POP_OUT_DATA') {
  //     const { panelId, title, extraData } = event.data.data
  //     console.log('🔗 接收到来自主窗口的弹出数据:', panelId, title, extraData)
  //     // 添加面板，使用 extraData
  //     dockAPI.addPanel({
  //       id: panelId,
  //       component: 'ContentPanel',
  //       tabComponent: 'CustomTab',
  //       params: { title, extraData },
  //       title: title,
  //     });

  //     hasReceivedDatac = true;
  //   }
  // }
})
onUnmounted(() => {
  // dpc.close()
  dndChannel.close()
  // 销毁时清理监听
  if (cleanupTabManager) cleanupTabManager()
})

</script>

<style>
html,
body,
#app {
  height: 100%;
  margin: 0;
  padding: 0;
  overflow: hidden;
}

.app-container {
  height: 100vh;
  width: 100vw;
  background-color: #1e1e1e;
}

.dockview-wrapper {
  width: 100%;
  height: 100%;
}

/* 强制 Dockview 使用暗色主题 */
.dockview-theme-abyss {
  --dv-active-sash-color: #007fd4;
}
</style>