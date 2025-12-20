/**
 * 紧急解锁脚本
 * 用途：当 Electron 应用崩溃导致文件夹被锁死（拒绝访问）时，
 * 运行此脚本强制恢复文件夹权限。
 * 
 * 用法：
 * 1. node reset-lock.js "D:/Project/MyLockedFolder"
 * 2. 或者直接运行 node reset-lock.js 然后按提示输入路径
 */

const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const readline = require('readline');

// 判断操作系统
const isWindows = process.platform === 'win32';

// 创建交互接口
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

// 执行解锁的核心函数
function unlockDirectory(targetPath) {
  // 1. 处理路径格式
  const absolutePath = path.resolve(targetPath.trim());
  
  if (!fs.existsSync(absolutePath)) {
    console.error(`\n❌ 错误：找不到路径 "${absolutePath}"`);
    process.exit(1);
  }

  console.log(`\n🛡️  正在尝试解锁: ${absolutePath}`);
  console.log(`💻 操作系统: ${isWindows ? 'Windows' : 'macOS/Linux'}`);

  let cmd = '';

  if (isWindows) {
    // Windows 解锁命令
    // /remove:d Everyone: 移除“拒绝 Everyone”的规则
    // /T: 递归子文件夹
    // /C: 即使出错继续执行
    // /Q: 静默模式
    cmd = `icacls "${absolutePath}" /remove:d Everyone /T /C /Q`;
  } else {
    // macOS/Linux 解锁命令
    // u+w: 给当前用户增加写权限
    cmd = `chmod -R u+w "${absolutePath}"`;
  }

  console.log(`⚙️  执行命令: ${cmd}`);

  exec(cmd, (error, stdout, stderr) => {
    if (error) {
      console.error(`\n❌ 解锁失败!`);
      console.error(`原因: ${error.message}`);
      console.error(`提示: 如果文件夹在系统保护目录，请尝试以【管理员身份】运行此脚本。`);
    } else {
      console.log(`\n✅ 解锁成功!`);
      console.log(`📁 你现在应该可以正常删除或修改 "${absolutePath}" 了。`);
    }
    process.exit(0);
  });
}

// 主流程
const args = process.argv.slice(2);

if (args.length > 0) {
  // 如果命令行带了参数：node reset-lock.js ./test
  unlockDirectory(args[0]);
} else {
  // 如果没带参数，询问用户
  rl.question('请输入被锁定的文件夹路径: ', (answer) => {
    if (!answer) {
      console.log('未输入路径，退出。');
      process.exit(0);
    }
    unlockDirectory(answer);
    rl.close();
  });
}