# 🀄 成语卡片

轻量级桌面小组件，帮助记忆高频成语和实词。类似英语单词卡片，支持浏览、翻转、测试三种模式。

![Tauri v2](https://img.shields.io/badge/Tauri-v2-blue) ![License](https://img.shields.io/badge/license-MIT-green)

## ✨ 功能

| 模式             | 说明                                         |
| ---------------- | -------------------------------------------- |
| 📖**浏览** | 按组浏览所有成语/实词，点击查看详情          |
| 🃏**卡片** | 正面显示成语，点击翻转查看释义+例句+感情色彩 |
| 🧪**测试** | 4选1测试：有真题用真题，无真题自动生成干扰项 |

- 📊 学习进度自动记录（今日已学/已测/正确率）
- 🌗 支持明暗主题（跟随系统）
- 📌 系统托盘：最小化到右下角，点击弹出
- 🖱️ 窗口可拖拽、置顶、缩放

## 📦 数据

- **高频成语**: 66 组, 688 个词条
- **高频实词**: 11 组, 117 个词条
- 每个词条包含：释义、例句、感情色彩（部分）、真题（部分）

## 🚀 快速开始

### 环境要求

- [Node.js](https://nodejs.org/) >= 18
- [Rust](https://rustup.rs/) (stable)
- Windows 10/11（WebView2 运行时）

### 安装 & 运行

```bash
# 安装依赖
npm install

# 解析 docx → JSON（首次运行或数据更新时）
npm run parse

# 开发模式（带热重载）
npm run dev

# 构建生产版本
npm run build
```

### 仅浏览器预览（不需要 Rust）

```bash
npm run preview
# 打开 http://localhost:3456/src/index.html
```

> 浏览器模式下数据从本地文件加载，进度存储在 localStorage。

## 📁 项目结构

```
chengyu-card/
├── scripts/
│   └── parse-docx.js       # docx → JSON 解析器
├── data/
│   ├── idioms.json          # 成语数据
│   └── words.json           # 实词数据
├── src/                     # 前端
│   ├── index.html
│   ├── style.css
│   ├── app.js               # 主控制器
│   ├── data.js              # 数据加载 + 进度管理
│   ├── browse.js            # 浏览模式
│   ├── card.js              # 卡片模式
│   └── quiz.js              # 测试模式
├── src-tauri/               # Tauri 后端
│   ├── src/main.rs          # 系统托盘 + 文件 I/O
│   ├── tauri.conf.json
│   └── Cargo.toml
└── package.json
```

## 🎨 自定义

### 更新数据

将新的 docx 文件放到指定位置，修改 `scripts/parse-docx.js` 中的路径，然后运行：

```bash
npm run parse
```

### 调整窗口大小

编辑 `src-tauri/tauri.conf.json` 中的 `windows` 配置：

```json
{
  "width": 400,
  "height": 560
}
```

## 🛠️ 技术栈

- **前端**: Vanilla HTML/CSS/JS（零框架依赖）
- **后端**: Tauri v2 (Rust)
- **数据**: JSON（从 docx 自动解析）
- **持久化**: localStorage + Rust 文件 I/O

## 📝 License

MIT
