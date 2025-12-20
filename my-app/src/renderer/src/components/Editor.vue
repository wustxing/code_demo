<template>
  <div class="ide-container">
    <!-- 1. 顶部工具栏 -->
    <header class="toolbar">
      <div class="toolbar-left">
        <button class="btn primary" @click="handleOpenProject" :disabled="isProjectLocked">
          📂 打开工程 (并锁定)
        </button>
        <button class="btn danger" @click="handleCloseProject" :disabled="!isProjectLocked">
          🔒 关闭工程 (释放锁)
        </button>
      </div>
      <div class="toolbar-right">
        <span v-if="isProjectLocked" class="status-badge locked">
          🛡️ 独占模式已开启
        </span>
        <span v-else class="status-badge unlocked">
          🔓 未锁定
        </span>
      </div>
    </header>

    <!-- 2. 主体区域 -->
    <main class="main-area">
      <!-- 左侧：简易文件列表 -->
      <aside class="sidebar">
        <div class="sidebar-header">文件列表</div>
        <div v-if="!projectPath" class="empty-tip">请先打开工程</div>
        <ul v-else class="file-list">
          <li 
            v-for="file in files" 
            :key="file.path"
            class="file-item"
            :class="{ active: currentFile?.path === file.path }"
            @click="handleSelectFile(file)"
          >
            <span class="icon">{{ file.isDirectory ? '📁' : '📄' }}</span>
            {{ file.name }}
          </li>
        </ul>
      </aside>

      <!-- 右侧：编辑器 -->
      <section class="editor-pane">
        <div v-if="!currentFile" class="empty-editor">
          <div class="welcome-text">
            <h3>Ready to Code</h3>
            <p>打开工程后，文件将被本应用独占锁定。</p>
            <p>外部资源管理器将无法重命名或删除文件。</p>
          </div>
        </div>
        <div v-else class="editor-wrapper">
          <div class="tab-bar">
            <span class="tab active">
              {{ currentFile.name }}
              <span v-if="isDirty" class="dirty-dot">●</span>
            </span>
          </div>
          <textarea
            class="code-area"
            v-model="fileContent"
            @keydown.ctrl.s.prevent="handleSave"
            @keydown.meta.s.prevent="handleSave"
            @input="isDirty = true"
            placeholder="在此输入代码..."
          ></textarea>
        </div>
      </section>
    </main>

    <!-- 3. 底部日志栏 -->
    <footer class="status-bar">
      <div class="log-entry" v-for="(log, i) in logs" :key="i">
        [{{ log.time }}] {{ log.msg }}
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { ref, onBeforeUnmount } from 'vue'

// === 状态定义 ===
const projectPath = ref('')
const isProjectLocked = ref(false)
const files = ref<any[]>([])
const currentFile = ref<any>(null)
const fileContent = ref('')
const isDirty = ref(false)
const logs = ref<{time: string, msg: string}[]>([])

// === 辅助：添加日志 ===
const addLog = (msg: string) => {
  const time = new Date().toLocaleTimeString()
  logs.value.unshift({ time, msg }) // 最新日志在最前
  if (logs.value.length > 5) logs.value.pop()
}

const handleOpenProject = async () => {
  try {
    // 调用后端弹窗选择，并等待锁定完成
    // 这是一个异步过程，如果文件很多，可能会花几百毫秒
    const path = await window.lockAPI.selectAndOpenProject()
    
    if (path) {
      projectPath.value = path
      isProjectLocked.value = true
      addLog(`工程已打开: ${path}`)
      addLog(`✅ 已过滤 node_modules, .git 等目录`)
      
      // 这里你需要调用你的文件树组件去读取目录
      // files.value = await window.fileExplorerAPI.readDir(path) 
    } else {
      addLog('用户取消了选择')
    }
  } catch (e) {
    addLog(`打开失败: ${e}`)
  }
}

// === 2. 关闭工程 (释放锁) ===
const handleCloseProject = async () => {
  try {
    await window.lockAPI.closeProject()
    isProjectLocked.value = false
    projectPath.value = ''
    files.value = []
    currentFile.value = null
    fileContent.value = ''
    addLog('工程已关闭，文件锁已释放')
  } catch (e) {
    addLog(`关闭失败: ${e}`)
  }
}

// === 3. 选择文件 ===
const handleSelectFile = async (file: any) => {
  if (file.isDirectory) return // 简化 Demo 不展开文件夹
  
  try {
    // 这里的读取可以使用普通的 fs.readFile，因为我们的锁 (r+) 通常允许读取
    // 如果你的 fsAPI 还没写，这里 Mock 一下内容
    currentFile.value = file
    // fileContent.value = await window.fsAPI.readFile(file.path)
    fileContent.value = `// 这是 ${file.name} 的内容\n// 它是被锁定的，你无法在资源管理器删除它。\n// 但你可以点击 Ctrl+S 在这里修改它。`
    isDirty.value = false
    addLog(`已打开文件: ${file.name}`)
  } catch (e) {
    addLog(`读取文件失败: ${e}`)
  }
}

// === 4. 保存文件 (特权写入) ===
const handleSave = async () => {
  if (!currentFile.value) return
  
  addLog(`正在通过特权通道保存 ${currentFile.value.name}...`)
  
  try {
    // ✨ 核心：调用 lockAPI.writeFile 而不是 fs.writeFile
    // 这利用了后端持有的 fd 进行复用写入
    await window.lockAPI.writeFile(currentFile.value.path, fileContent.value)
    
    isDirty.value = false
    addLog(`✅ 保存成功！(即使文件被锁)`)
  } catch (e) {
    addLog(`❌ 保存失败: ${e}`)
    alert('保存失败，请检查控制台')
  }
}

// === 生命周期 ===
// 确保组件销毁（比如刷新页面）时释放锁，防止僵尸锁
onBeforeUnmount(() => {
  if (isProjectLocked.value) {
    window.lockAPI.closeProject()
  }
})
</script>

<style scoped>
/* VS Code 风格深色主题 */
.ide-container {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background-color: #1e1e1e;
  color: #cccccc;
  font-family: 'Segoe UI', sans-serif;
}

/* 1. 工具栏 */
.toolbar {
  height: 40px;
  background-color: #252526;
  border-bottom: 1px solid #111;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
}
.btn {
  padding: 6px 12px;
  border: none;
  border-radius: 2px;
  cursor: pointer;
  font-size: 12px;
  margin-right: 8px;
  color: white;
}
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
.btn.primary { background-color: #0e639c; }
.btn.primary:hover:not(:disabled) { background-color: #1177bb; }
.btn.danger { background-color: #881111; }

.status-badge {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 4px;
}
.locked { background-color: #4caf50; color: #111; font-weight: bold; }
.unlocked { background-color: #444; color: #aaa; }

/* 2. 主区域 */
.main-area {
  flex: 1;
  display: flex;
  overflow: hidden;
}

/* 左侧栏 */
.sidebar {
  width: 250px;
  background-color: #252526;
  border-right: 1px solid #111;
  display: flex;
  flex-direction: column;
}
.sidebar-header {
  padding: 10px 16px;
  font-size: 11px;
  font-weight: bold;
  text-transform: uppercase;
  color: #bbb;
}
.file-list {
  list-style: none;
  padding: 0;
  margin: 0;
  overflow-y: auto;
}
.file-item {
  padding: 4px 16px;
  cursor: pointer;
  display: flex;
  align-items: center;
  font-size: 13px;
}
.file-item:hover { background-color: #2a2d2e; }
.file-item.active { background-color: #37373d; color: white; }
.icon { margin-right: 6px; }

/* 编辑器区域 */
.editor-pane {
  flex: 1;
  background-color: #1e1e1e;
  display: flex;
  flex-direction: column;
}
.empty-editor {
  flex: 1;
  display: flex;
  justify-content: center;
  align-items: center;
  color: #555;
}
.editor-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.tab-bar {
  background-color: #2d2d2d;
  height: 35px;
  display: flex;
  align-items: center;
}
.tab {
  background-color: #1e1e1e;
  height: 100%;
  padding: 0 16px;
  display: flex;
  align-items: center;
  color: #fff;
  border-top: 1px solid #007fd4;
  font-size: 13px;
}
.dirty-dot {
  margin-left: 6px;
  font-size: 12px;
  color: white;
}
.code-area {
  flex: 1;
  background-color: #1e1e1e;
  color: #d4d4d4;
  border: none;
  resize: none;
  padding: 16px;
  font-family: 'Consolas', 'Courier New', monospace;
  font-size: 14px;
  outline: none;
  line-height: 1.5;
}

/* 3. 底部日志 */
.status-bar {
  height: 22px;
  background-color: #007fd4;
  color: white;
  display: flex;
  align-items: center;
  padding: 0 10px;
  font-size: 12px;
  overflow: hidden;
}
.log-entry { margin-right: 15px; }
</style>