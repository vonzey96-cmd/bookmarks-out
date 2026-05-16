# Bookmark Out

<p align="center">
  一个更适合重度收藏用户的 Chrome 新标签页书签管理工具。  
  <br/>
  A Chrome New Tab bookmark manager for people with way too many bookmarks.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Chrome-Extension-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white"/>
  <img src="https://img.shields.io/badge/Manifest-V3-orange?style=for-the-badge"/>
  <img src="https://img.shields.io/badge/Vanilla-JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black"/>
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge"/>
</p>

---

# 中文介绍

## 📌 项目简介

**Bookmark Out** 是一款 Chrome 新标签页替换扩展，帮助你更高效地管理和浏览 Chrome 书签。

灵感来源于一个非常真实的痛点：

> 收藏的网站越来越多，  
> 真正想找的时候，却根本翻不到。

对于剪辑师、设计师、开发者、AI 工具重度用户来说，Chrome 书签往往会变成一个“赛博杂物间”。

所以做了这个工具。

它会在你打开新标签页时，直接把所有书签以更清晰、更直观的方式展示出来。

---

## ✨ 功能列表

### 🏠 新标签页接管
替换 Chrome 默认新标签页。

打开浏览器的新标签页时，直接进入 Bookmark Out。

---

### 📂 分类展示
按书签文件夹自动分组展示。

支持：

- 网格布局
- 列表布局
- 分类折叠
- 分类展开

---

### 🏷 分类系统
支持自定义分类标签：

- 拖拽归类
- 分类排序
- 分类重命名

让书签真正变得可管理。

---

### 🔍 搜索功能
实时搜索：

- 书签名称
- URL 地址

搜索结果会自动展开对应分类。

支持快捷键：

- `Ctrl + F`
- `Cmd + F`

快速聚焦搜索框。

---

### ♻️ 重复书签检测
一键查找重复收藏的书签。

适合长期收藏后：

> “这个网站我是不是已经收藏过了？”

---

### 📦 Stack（叠放）功能
支持拖拽暂存书签。

最多支持：

- 10 个临时书签

适合：

- 临时收集素材
- 临时项目整理
- 灵感暂存

---

### ✏️ 编辑 / 删除
直接编辑：

- 书签名称
- URL 地址

支持快速删除。

无需进入 Chrome 原生书签管理器。

---

### 📈 点击统计
根据点击频率自动排序。

常用网站会更容易被找到。

---

## 🖼 项目截图

### 首页界面

```md
![Home Screenshot](./screenshots/home.png)
```

### 分类管理

```md
![Category Screenshot](./screenshots/category.png)
```

### 重复检测

```md
![Duplicate Screenshot](./screenshots/duplicate.png)
```

---

## 🛠 技术栈

- Manifest V3
- Chrome Bookmarks API
- Chrome Storage API（sync）
- 原生 HTML / CSS / JavaScript
- 无外部依赖

---

## 📦 安装方式

### 1. 下载项目

点击绿色 `Code` → `Download ZIP`

或者：

```bash
git clone https://github.com/vonzey96-cmd/bookmarks-out.git
```

---

### 2. 打开 Chrome 扩展页面

地址栏输入：

```txt
chrome://extensions
```

---

### 3. 开启开发者模式

打开右上角：

✅ Developer Mode（开发者模式）

---

### 4. 加载扩展

点击：

```txt
加载已解压的扩展
```

选择解压后的项目文件夹。

---

### 5. 开始使用

打开一个新的标签页即可。

---

## 📁 项目结构

```txt
bookmarks-out/
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── screenshots/
├── manifest.json
├── index.html
├── style.css
├── script.js
└── README.md
```

---

## 🌏 界面语言

目前仅支持：

- 中文

---

## 👤 作者

**vonzey96-cmd**

GitHub：

👉 https://github.com/vonzey96-cmd

项目仓库：

👉 https://github.com/vonzey96-cmd/bookmarks-out

---

---

# English

## 📌 Introduction

**Bookmark Out** is a Chrome New Tab replacement extension designed to help you manage and browse your bookmarks more efficiently.

The idea came from a simple problem:

> After saving hundreds of bookmarks,  
> finding anything becomes painful.

For editors, designers, developers, and AI tool power users, Chrome bookmarks often become a chaotic storage room.

Bookmark Out transforms your New Tab page into a clean visual bookmark workspace.

---

## ✨ Features

### 🏠 Replace Chrome New Tab
Automatically replaces the default Chrome new tab page.

Open a new tab and instantly access your bookmarks.

---

### 📂 Folder-based Bookmark Layout
Bookmarks are grouped by folders automatically.

Supports:

- Grid layout
- List layout
- Collapse / Expand categories

---

### 🏷 Category System
Custom category management:

- Drag & drop sorting
- Rename categories
- Reorder categories

---

### 🔍 Real-time Search
Search by:

- Bookmark title
- URL

Matching categories expand automatically.

Keyboard shortcuts:

- `Ctrl + F`
- `Cmd + F`

---

### ♻️ Duplicate Bookmark Detection
Quickly detect duplicate bookmarks with one click.

Perfect for people who constantly save the same site twice.

---

### 📦 Stack Feature
Temporary bookmark stack area.

Supports up to:

- 10 bookmarks

Useful for:

- Temporary inspiration collection
- Project resources
- Workflow staging

---

### ✏️ Edit / Delete
Directly edit:

- Bookmark title
- URL

Or remove bookmarks instantly.

---

### 📈 Click Statistics
Bookmarks can be sorted by click frequency.

Frequently used sites become easier to access.

---

## 🖼 Screenshots

### Home

```md
![Home Screenshot](./screenshots/home.png)
```

### Categories

```md
![Category Screenshot](./screenshots/category.png)
```

### Duplicate Detection

```md
![Duplicate Screenshot](./screenshots/duplicate.png)
```

---

## 🛠 Tech Stack

- Manifest V3
- Chrome Bookmarks API
- Chrome Storage API (sync)
- Vanilla HTML / CSS / JavaScript
- No external dependencies

---

## 📦 Installation

### 1. Download Project

Click:

```txt
Code → Download ZIP
```

Or clone:

```bash
git clone https://github.com/vonzey96-cmd/bookmarks-out.git
```

---

### 2. Open Extensions Page

```txt
chrome://extensions
```

---

### 3. Enable Developer Mode

Turn on:

✅ Developer Mode

---

### 4. Load Extension

Click:

```txt
Load unpacked
```

Select the extracted project folder.

---

### 5. Done

Open a new tab and Bookmark Out will appear automatically.

---

## 📁 Structure

```txt
bookmarks-out/
├── icons/
├── screenshots/
├── manifest.json
├── index.html
├── style.css
├── script.js
└── README.md
```

---

## 🌏 Language

Currently supports:

- Chinese

---

## 👤 Author

**vonzey96-cmd**

GitHub:

👉 https://github.com/vonzey96-cmd

Repository:

👉 https://github.com/vonzey96-cmd/bookmarks-out
