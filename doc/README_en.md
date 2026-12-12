# Tab Enhance for Zotero

[![zotero target version](https://img.shields.io/badge/Zotero-7-green?style=flat-square&logo=zotero&logoColor=CC2936)](https://www.zotero.org)
[![Using Zotero Plugin Template](https://img.shields.io/badge/Using-Zotero%20Plugin%20Template-blue?style=flat-square&logo=github)](https://github.com/windingwind/zotero-plugin-template)
![Downloads latest release](https://img.shields.io/github/downloads/isCopyman/zotero-tab-enhance/latest/total?color=yellow)

[简体中文](../readme.md) | English

> This project is an independent continuation of [Rphone/zotero-tab-enhance](https://github.com/Rphone/zotero-tab-enhance) (from v0.5.1), licensed under AGPL-3.0 like the original. Thanks to the original author.

Tab Enhance adds synchronized horizontal and vertical tab grouping, multi-selection, and tab-management features to Zotero.

## Main Features

### Synchronized Horizontal and Vertical Groups

- **One shared group model**: the native horizontal strip and vertical sidebar share group names, colors, members, and collapse state; changes in either view immediately appear in the other.
- **Horizontal group chips**: Edge-style group labels and colored frames appear in Zotero's native tab strip, with collapse, rename, recolor, drag-to-group, and dissolve actions.
- **Cross-view multi-selection**: use `Ctrl` (`Cmd` on macOS) for non-contiguous selection and `Shift` for range selection. The selection is shown in both tab views.
- **Consistent batch commands**: a tab belongs to at most one group. After right-clicking a selected tab, close, reload, copy reference, show in file manager, and every group move/remove command apply to all selected tabs.
- **Explicit group creation**: the sidebar `+` creates an empty group. Empty groups persist until explicitly dissolved and remain available as drop targets.
- **Follow the active tab**: after switching tabs in the horizontal strip, the sidebar expands its group, scrolls the matching row into view, and briefly highlights it without stealing keyboard focus.
- **No artificial tab limit**: the add-on imposes no maximum tab count. Practical capacity depends on Zotero and available device resources, while group lookup and rendering use indexed passes for large tab sets.

### Enhanced context menu for horizontal tabs

- **Show in Filesystem**: Right-click a document tab to quickly locate the current document in the file system, avoiding the extra jump from the Zotero item to the file manager.
- **Reload Tab**: Right-click a document tab to reload it, which is useful when you want to reflect changes made by an external editor.
- **Copy Citation**: Right-click a document tab to copy the citation of the corresponding paper. The citation format follows the user's Zotero settings.

### Sidebar

- **Vertical Tabs**: Show tabs in a sidebar for easier switching across many open tabs.
- **Tab Grouping**: Change tab ownership through one consistent Move operation. Horizontal and sidebar context menus use the same grouping rules.
- **Tab Search**: Search tabs quickly from the sidebar.

## Installation

1. Download the latest `.xpi` file from the [Releases page](https://github.com/isCopyman/zotero-tab-enhance/releases)
2. In Zotero, choose `Tools -> Add-ons -> ⚙️ -> Install Add-on From File`, then select the downloaded XPI file

> **Important:** this integrated build already contains the horizontal grouping functionality from `Zotero Tab Groups`. Uninstall the standalone **Zotero Tab Groups** add-on (ID: `tabgroups@shourovj.github.io`) before installing it. Since 0.6.1, the integrated horizontal layer detaches itself when the standalone add-on is detected, preventing flicker and disappearing tabs.

## Compatibility

- Requires Zotero 7.0 or later
- Built for the Zotero 7–9 compatibility range and runtime-tested with Zotero 9

## Features

### Tab Sidebar

Adds a sidebar to Zotero that automatically synchronizes with native tabs and provides grouping, search, and related management features.  
Closing a tab does not remove it from the sidebar. Instead, it is marked as closed, making it easier to manage and restore later.

#### Screenshot

![sidebar](../assets/sidebar.gif)

### Tab Grouping and Management

Provides grouping for tabs in the sidebar, so related tabs can be placed into the same group for easier management and switching.  
Groups support both expand and collapse states, allowing users to adjust the interface as needed.  
Note: groups stay pinned at the top of the sidebar.

#### Screenshot

![group](../assets/group.gif)

### Show in File Manager

1. Open a PDF or other document in Zotero
2. Right-click the document tab
3. Choose `Show in File Manager`

#### Screenshot

![show_in_filesystem](../assets/show_in_filesystem.gif)

### Reload Tab

1. Open a PDF or other document in Zotero
2. Right-click the document tab
3. Choose `Reload Tab`

#### Screenshot

![reload1](../assets/reload_1.gif)

### Copy Citation

1. Open a PDF or other document in Zotero
2. Right-click the document tab
3. Choose `Copy Citation to Clipboard`
4. The citation format follows the configuration in `Edit -> Preferences -> Export`

#### Screenshot

![copy_ref](../assets/copy_ref.gif)

## Contributing

If you are interested in this project and want to contribute, pull requests are welcome. This project includes an `AGENTS.md` file with a simple development guide and project structure notes for AI coding agents, making it easier to get started with development.

## Acknowledgements and Feedback

Thanks to [Zotero-plugin-template](https://github.com/windingwind/zotero-plugin-template) for providing the plugin development template, which greatly simplified the development workflow.

Thanks to [Ethereal Style](https://github.com/MuiseDestiny/zotero-style) and this [bilibili video](https://www.bilibili.com/video/BV1rwcBzbEVG/) for demonstrating and explaining the sidebar implementation ideas. If you find that project useful, consider supporting the author via their Pro membership.

Microsoft Edge tab grouping also provided useful visual design inspiration for the grouping feature in this plugin.

The horizontal group UI adapts AGPL-3.0-or-later code from [zotero-tab-groups](https://github.com/shourovj/zotero-tab-groups) and connects it to this add-on's shared grouping and selection state.

I am not an experienced JS/TS or Zotero developer, so the plugin may still contain bugs. The code was written and refined with AI assistance, but issues may still exist. If you encounter any problems or have suggestions for improvement, feel free to open an [Issue](https://github.com/isCopyman/zotero-tab-enhance/issues).

## License

This project is released under the [AGPLv3](https://www.gnu.org/licenses/agpl-3.0.html) license.
