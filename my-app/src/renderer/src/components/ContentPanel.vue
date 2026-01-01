<template>
  <div class="panel-content">

    <h3>我是面板: {{ props.params.params.title }}</h3>
    
    <div class="test-area" v-if="false">
      <p>Pinia Count: <strong>{{ store.count }}</strong></p>
      <p>Input Sync: <input v-model="store.text" /></p>
      
      <button @click="store.increment()">+1 (测试同步)</button>
    </div>

    <div>
      <LockEditor1></LockEditor1>
    </div>
  </div>
</template>

<script setup lang="ts">
import { IDockviewPanelProps } from 'dockview-vue'
import { useCounterStore } from '@renderer/store'

let props = defineProps<{ params: IDockviewPanelProps }>()

// 获取 Store (所有窗口共享同一个 Store 逻辑)
const store = useCounterStore()
</script>

<style scoped>
.panel-content {
  height: 100%;
  background-color: #1e1e1e;
  color: white;
  padding: 20px;
  border: 1px solid #333;
}
.test-area {
  margin-top: 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
input { padding: 5px; color: black; }
button { padding: 8px 16px; cursor: pointer; background: #4caf50; border: none; color: white;}
</style>