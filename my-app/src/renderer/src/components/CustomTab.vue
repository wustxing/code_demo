<template>
    <div class="custom-tab" draggable="true" @dragstart="onDragStart" @dragend="onDragEnd">
        <span class="tab-title">{{ params.params.title }}</span>
        <!-- 调用 API 关闭当前面板 -->
        <button class="close-btn" @click.stop="api.close()">×</button>
    </div>
</template>

<script setup lang="ts">
import { IDockviewPanelHeaderProps } from 'dockview-vue'
import { computed, onMounted } from 'vue';
import { sendToChild } from '@renderer/utils/window-sync' // 引入工具
// 接收 Dockview 传递的参数
let props = defineProps<{ params: IDockviewPanelHeaderProps }>()

let params = computed(() => props.params)
let api = computed(() => props.params.api)

const onDragStart = (e: DragEvent) => {
    // 必须设置，否则 dragend 的 screenX/Y 可能不准确
    if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move'
        // 1. 塞入自定义数据，标记这是一个 "app-panel"
        const data = {
            panelId: props.params.api.id,
            title: props.params.api.title
        }
        console.log('🚀 开始拖拽：传送数据===', data)
        e.dataTransfer.setData('application/json1', JSON.stringify(data))

        // 同时也保留这个，兼容某些特殊情况
        e.dataTransfer.setData('text/plain', 'dockview-tab')
    }
}
const onDragEnd = async (e: DragEvent) => {
    // 1. 调用主进程 API 询问：我现在鼠标在外面吗？
    const isOutside = await window.api.checkCursorOutside()

    // 2. 主进程说：是的，你在所有窗口外面
    if (isOutside) {
        console.log('🌍 主进程确认：鼠标在窗口外，执行弹出！')
        performPopout()
    } else {
        console.log('🏠 鼠标在某个窗口内（可能是当前窗口，也可能是其他窗口），不执行弹出。')
    }
}

const performPopout = async () => {
    const panelId = api.value.id
    const title = params.value.params.title
    // const dndChannel = new BroadcastChannel('dockview-popout-channel')
    // 1. 准备数据
    const transferData = {
        panelId,
        title,
        extraData: { a: 1, b: '2' }
    }
    console.log('🚀 准备弹出：传送数据===', transferData)

    // 2. 通过 BroadcastChannel 发送数据
    // dndChannel.postMessage({
    //     type: 'POP_OUT_DATA',
    //     data: transferData
    // })
    // A. 从当前 Dockview 中移除该面板
    // 注意：这里我们手动管理数据，所以要先移除，再在新窗口加回来
    //   api.value.removePanel(panelId);
    api.value.close();
    // B. 打开新窗口
    // 我们通过 URL Hash 或 Query 传递要打开的面板信息
    // 这里的 'popout=true' 是个标记，'panelId' 告诉新窗口要显示什么
    const url = `?popout=true&panelId=${panelId}&title=${encodeURIComponent(title as string)}`

    window.open(url, '_blank')


    // 4. 【关键】调用封装好的发送方法
    // 不用管什么 addEventListener，一行代码搞定
    try {
        await sendToChild('dockview-popout', panelId, transferData)
        console.log('✅ 数据发送成功！')
    } catch (err) {
        console.error('❌ 发送失败 (可能是窗口被拦截或关闭了):', err)
    }
}


onMounted(() => {
    console.log('CustomTab mounted with params:', props.params.params.title);
});
</script>

<style scoped>
.custom-tab {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 8px;
    height: 100%;
    color: #ccc;
    cursor: grab;
    /* 鼠标手势 */
    user-select: none;
}

.custom-tab:active {
    cursor: grabbing;
}

.close-btn {
    background: none;
    border: none;
    color: #999;
    cursor: pointer;
    font-size: 16px;
    padding: 0 4px;
}

.close-btn:hover {
    color: white;
    background-color: #d32f2f;
    border-radius: 4px;
}
</style>