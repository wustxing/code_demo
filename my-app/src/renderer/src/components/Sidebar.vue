<!-- 假设这是你的 Sidebar.vue 或者某个业务组件 -->
<template>
  <button @click="openSettings">打开设置 (唯一)</button>
</template>

<script setup lang="ts">
import { findAndActivateTab } from '../utils/tab-manager'

// 假设你能获取到 dockAPI (通过 Provide/Inject 或者 Store)
// 如果是在 App.vue 内部直接调用就更简单了
// const props = defineProps<{ dockAPI: any }>({
//   dockAPI: null
// })

// const props = withDefaults(defineProps<{ capi: any }>(),{
//   capi: null
// });


type EmitsData = {
    id: string;
    component: string;
    tabComponent: string;
    params: {
        title: string;
    };
    title: string;
}

const emits = defineEmits<{ 
   (e: 'openSettings', data: EmitsData): void;
}>()
const openSettings = async () => {
  const tabId = 'settings_panel'
  const tabTitle = '设置中心'

  // 1. ✨ 核心步骤：先问一圈
  const exists = await findAndActivateTab(tabId)

  if (exists) {
    console.log('✅ Tab 已存在于某个窗口，已自动激活，无需创建。')
    return // 直接结束
  }

  // 2. 如果没找到，就在当前窗口创建
  console.log('✨ Tab 不存在，正在当前窗口创建...')
  // props.dockAPI.value?.addPanel({
  // props.capi.value.component.addPanel({
  //   id: tabId,
  //   component: 'ContentPanel', // 替换为你的组件名
  //   tabComponent: 'CustomTab',
  //   params: { title: tabTitle },
  //   title: tabTitle
  // })
  let obj = {
    id: tabId,
    component: 'ContentPanel', // 替换为你的组件名
    tabComponent: 'CustomTab',
    params: { title: tabTitle },
    title: tabTitle
  }
  emits('openSettings',obj)
}
</script>