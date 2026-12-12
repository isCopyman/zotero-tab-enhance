# Tab Enhance for Zotero

[![zotero target version](https://img.shields.io/badge/Zotero-7-green?style=flat-square&logo=zotero&logoColor=CC2936)](https://www.zotero.org)
[![Using Zotero Plugin Template](https://img.shields.io/badge/Using-Zotero%20Plugin%20Template-blue?style=flat-square&logo=github)](https://github.com/windingwind/zotero-plugin-template)
![Downloads latest release](https://img.shields.io/github/downloads/isCopyman/zotero-tab-enhance/latest/total?color=yellow)

简体中文 | [English](doc/README_en.md)

> 本项目基于 [Rphone/zotero-tab-enhance](https://github.com/Rphone/zotero-tab-enhance)（v0.5.1）独立继续开发，沿用 AGPL-3.0 许可证。感谢原作者。

Tab Enhance 是一个 Zotero 插件，为 Zotero 的标签页添加同步的横向/竖向分组、多选和管理功能。

## 主要功能

### 横向与竖向标签同步分组

- **同一套分组**：原生横向标签栏与垂直侧边栏共享分组名称、颜色、成员和折叠状态，在任一视图中的操作会同步到另一视图
- **横向分组标签**：在 Zotero 原生标签栏显示 Edge 风格的分组标签和颜色边框，支持折叠、重命名、换色、拖入分组和解散分组
- **跨视图多选**：按 `Ctrl`（macOS 为 `Cmd`）点击可不连续多选，按 `Shift` 点击可范围多选；选择状态会同时显示在横向与竖向标签栏
- **一致的批量操作**：一个标签最多属于一个分组。右键任一已选标签后，关闭、重载、复制引用、定位文件以及所有“移动/移除”分组操作都会作用于当前选中的全部标签
- **明确的新建操作**：侧边栏顶部的 `+` 只新增一个空分组；空分组会一直保留，直到用户主动解散，也可以作为拖放目标
- **自动定位当前标签**：从横向栏切换标签后，侧边栏会展开其所在分组、滚动到对应行并短暂高亮，同时不会抢走键盘焦点
- **不限制标签数量**：插件没有设置标签数量上限；实际可打开数量取决于 Zotero 和设备可用资源，并针对大量标签的分组查找与渲染做了索引优化

### 水平标签页的右键菜单增强：

- **在文件系统中显示**: 右键点击文档标签页，可以快速在文件系统中定位当前文档(避免从Zotero item 再到 文件系统 的两步跳转)
- **重新载入标签页**：右键点击文档标签页，可以重新载入标签页(方便同步外部编辑器对文档的修改)
- **快速引用**：右键点击文档标签页，可以快速引用标签页对应的文章(引用格式遵循Zotero的用户设置)

### 侧边栏

- **垂直标签页**：在侧边栏显示标签页，方便在多个标签页之间切换
- **标签页分组**：用统一的“移动”操作改变标签归属；横向标签栏和侧边栏右键菜单采用相同的分组逻辑
- **标签页搜索**：提供标签页搜索功能，快速定位需要的标签页

## 安装

1. 从[Releases页面](https://github.com/isCopyman/zotero-tab-enhance/releases)下载最新的`.xpi`文件
2. 在Zotero中，选择`工具 -> 插件 -> ⚙️ -> Install Plugin From File`，然后选择下载的XPI文件

> **重要：**整合版已经包含 `Zotero Tab Groups` 的横向分组功能。安装前请卸载独立版 **Zotero Tab Groups**（插件 ID：`tabgroups@shourovj.github.io`），否则两个插件会同时修改原生标签栏。0.6.1 起若检测到独立版仍在运行，整合版会自动停止接管横向标签栏，以避免闪烁和标签消失。

## 兼容性

- 需要 Zotero 7.0 或更高版本
- 已在 Zotero 7–9 的插件兼容范围内构建，并在 Zotero 9 中完成运行时测试

## 功能

### 标签页侧边栏

为zotero添加一个侧边栏，自动同步原生标签页的状态，提供标签页分组、搜索等功能。
标签关闭不会将其从侧边栏移除，而是会将其状态标记为已关闭，方便管理和恢复标签页。

#### 功能截图

![sidebar](assets/sidebar.gif)

### 标签页分组与管理

为侧边栏中的标签页提供分组功能，可以将相关的标签页放在同一组中，方便管理和切换。
分组支持展开和收起，可以根据需要调整界面布局。
注意:分组保持在侧边栏中置顶。

#### 功能截图

![group](assets/group.gif)

### 标签页跳转资源管理器

1. 打开一个PDF或其他文档在Zotero中
2. 右键点击该文档的标签页
3. 选择"在文件管理器中显示"选项

   #### 功能截图

![show_in_filesystem](assets/show_in_filesystem.gif)

### 标签重载

1. 打开一个PDF或其他文档在Zotero中
2. 右键点击该文档的标签页
3. 选择"重新加载标签页"选项

   #### 功能截图

   ![reload1](assets/reload_1.gif)

### 获取引用

1. 打开一个PDF或其他文档在Zotero中
2. 右键点击该文档的标签页
3. 选择"复制引用到剪切板"选项
4. 引用格式遵循 ` 编辑-> 设置 -> 导出` 的配置

   #### 功能截图

   ![copy_ref](assets/copy_ref.gif)

## 参与开发

如果你对这个项目感兴趣，并且想要参与开发，欢迎提交PR, 本项目已经包含AGENTS.md文件，为AI编码代理提供了简单的开发指南和项目结构说明，便于快速上手开发。

## 感谢与反馈

感谢[Zotero-plugin-template](https://github.com/windingwind/zotero-plugin-template)项目提供的插件开发模板，极大地简化了插件的开发流程。

感谢[Ethereal Style](https://github.com/MuiseDestiny/zotero-style),[bilibili](https://www.bilibili.com/video/BV1rwcBzbEVG/) 讲解和展示的的侧边栏实现思路，有能力的同学可以开通pro会员支持一下该作者。

Microsoft Edge 的标签页分组功能为插件的标签页分组功能提供了很好的样式设计参考。

横向分组界面的实现基于 [zotero-tab-groups](https://github.com/shourovj/zotero-tab-groups) 的 AGPL-3.0-or-later 代码改造，并接入了本插件共享的分组与多选状态。

本人非经验丰富的JS/TS和Zotero开发者，因此插件难免会碰到潜在的bug。代码在AI的帮助下编写和优化，但仍可能存在问题。如果你在使用过程中遇到任何问题，或者有任何建议和改进意见，欢迎随时提出[Issues](https://github.com/isCopyman/zotero-tab-enhance/issues)。

## 许可

该项目基于[AGPLv3](https://www.gnu.org/licenses/agpl-3.0.html)许可发布。
