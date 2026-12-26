#!/usr/bin/env node
/* ===========================================================
   build-dist.js —— 打包可部署的静态站点到 dist/
   负责人：组长（部署）

   本游戏零构建，根目录 index.html 就是成品；这里只把运行必需的
   index.html + styles/ + src/ 复制到 dist/，供手动上传或 Netlify 构建使用。

   用法：
     node scripts/build-dist.js             # 输出到 dist/
     node scripts/build-dist.js --out xxx   # 输出到指定目录

   说明：跨平台（Windows / Linux 构建镜像都能跑），零第三方依赖。
   scripts/build-dist.ps1 是它的 Windows 包装。
   =========================================================== */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

/* 运行所需的最小集合：缺任何一个都直接报错，不产出半成品 */
const REQUIRED = [
  'index.html',
  'styles/main.css',
  'styles/game.css',
  'src/main.js'
];

/* 需要复制到 dist 的顶层条目 */
const ITEMS = ['index.html', 'styles', 'src'];

function outDirFromArgv() {
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) return path.resolve(ROOT, argv[i + 1]);
    if (argv[i].startsWith('--out=')) return path.resolve(ROOT, argv[i].slice(6));
  }
  return path.join(ROOT, 'dist');
}

const outDir = outDirFromArgv();

/* 1. 安全校验：绝不把产物目录解析成仓库根或它的父目录 */
if (outDir === ROOT || ROOT.startsWith(outDir + path.sep)) {
  console.error('输出目录解析异常，已中止：' + outDir);
  process.exit(1);
}

console.log('打包目录：' + outDir);

/* 2. 清空旧产物（只删产物目录内部） */
if (fs.existsSync(outDir)) {
  for (const name of fs.readdirSync(outDir)) {
    fs.rmSync(path.join(outDir, name), { recursive: true, force: true });
  }
  console.log('  已清空旧 dist');
} else {
  fs.mkdirSync(outDir, { recursive: true });
}

/* 3. 校验必需文件 */
const missing = REQUIRED.filter((f) => !fs.existsSync(path.join(ROOT, f)));
if (missing.length) {
  console.error('缺少必需文件，无法打包：\n  ' + missing.join('\n  '));
  process.exit(1);
}

/* 4. 复制 */
for (const item of ITEMS) {
  fs.cpSync(path.join(ROOT, item), path.join(outDir, item), { recursive: true });
}

/* 5. 统计 */
function walk(dir) {
  let count = 0;
  let size = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = walk(p);
      count += sub.count;
      size += sub.size;
    } else {
      count += 1;
      size += fs.statSync(p).size;
    }
  }
  return { count, size };
}

const { count, size } = walk(outDir);

console.log('');
console.log('打包完成');
console.log('  文件数：' + count);
console.log('  总大小：' + (size / 1024).toFixed(1) + ' KB');
console.log('');
console.log('部署方式：');
console.log('  · 自动：推送到 Gitee master 后镜像到 GitHub，Netlify 自动构建发布（见 docs/部署与自动发布.md）');
console.log('  · 手动兜底：把整个 dist 文件夹拖进 https://app.netlify.com/drop');
