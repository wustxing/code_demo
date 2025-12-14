// src/store/index.ts
import { createPinia, defineStore } from 'pinia'
import { createElectronSharePlugin } from 'pinia-plugin-electron-share' // 引入你的包

const pinia = createPinia()

// 1. 注册你的插件
pinia.use(createElectronSharePlugin())

export default pinia

// 2. 定义一个测试用的 Store
export const useCounterStore = defineStore('counter', {
  state: () => ({
    count: 0,
    text: 'Hello World'
  }),
  actions: {
    increment() {
      this.count++
    }
  },
  // 3. ⚠️ 开启多窗口同步
  share: true
})