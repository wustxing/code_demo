// src/main.ts
import { createApp } from 'vue'
import App from './App.vue'
import pinia from './store'
import 'dockview-vue/dist/styles/dockview.css' // ⚠️ 引入 Dockview 样式
// import { markRaw } from 'vue'
import ContentPanel from './components/ContentPanel.vue'
import CustomTab from './components/CustomTab.vue'
import Editor from './components/Editor.vue'
import LockEditor from './components/LockEditor.vue'
import LockEditor1 from './components/LockEditor1.vue'
// 1. 注册内容组件
// const components = {
//   // 名字 'default' 对应 addPanel 里的 component
//   default: markRaw(ContentPanel)
// }

// // 2. 注册 Tab 组件
// const tabComponents = {
//   // 名字 'myTab' 对应 addPanel 里的 tabComponent
//   myTab: markRaw(CustomTab)
// }
const app = createApp(App)

app.component('ContentPanel', ContentPanel)
app.component('CustomTab', CustomTab)
app.component('Editor', Editor)
app.component('LockEditor', LockEditor)
app.component('LockEditor1', LockEditor1)

app.use(pinia)
app.mount('#app')