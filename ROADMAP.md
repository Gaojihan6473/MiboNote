# Mibo Note 版本路线与进度

> **2026-12-14 更新** · 最新公开预发布版 [v0.2.8](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.8) · 当前观察 **v0.2.8** · 下一目标 **v0.2.9**

当前优先验收桌面交互，观察草稿沉降后能否可靠找回。版本计划、任务进度和发布状态统一在这里维护。需求见 [PRD](mibo_prd.md)，实现约束见 [TRD](mibo_trd.md)，取舍原则见 [产品哲学](mibo_philosophy.md)。

## 产品演进

| 系列 | 用户能完成的工作 | 状态 |
| :--- | :--- | :--- |
| v0.1.x · 瞬时捕获 | 留下念头和现场，继续手头的事 | 已交付 |
| v0.2.x · 留存与复用 | 在桌面端找回、补充、选取和带走材料 | 开发中 |
| v0.3.x · 开放与连接 | 授权本机助手或脚本按需读取材料 | 已规划 |
| v0.4.x · 智能增强 | 忘记原词时找回材料，比较或折叠多条记录 | 待验证 |

参考[语义化版本的初始开发阶段](https://semver.org/lang/zh-CN/)，QB 采用自己的 `v0.y.z` 约定。引入独立调用入口或改变主要工作方式时递增次版本 `y`，修订号 `z` 归零。同一工作流内的增量交付、兼容增强与修复递增 `z`。观察期不单独占用版本号。

## 当前迭代

### v0.2.8 · 桌面交互打磨与响应提速

**工作区实现** · 勾选只表示已有对应代码。验收与发布分开记录。

- [x] 2026-12-14 修复[双击右 Alt 首次提示](src/shared/useFirstHint.ts)在鼠标移离右缘后未经点击就永久消失的问题：对 `capture` 提示启用显式确认模式，仅在点击气泡或实际执行双击右 `Alt`（`beacon:hotkey-capture`）时才持久化关闭，同时将[气泡垂直保活半高](src-tauri/src/os/edge_probe.rs)从 18px 放宽至 28px。
- [x] 2026-12-14 全面切换包名与运行标识为 **Mibo Note**（`productName: Mibo Note`、`identifier: com.mibo.note`、`mibo-note.exe`、`mibo-note.db`、`Mibo Note` 凭据服务、`MiboNote-YYYY-Www.md` 周度导出与 `mibo.hint.*`），并新增首次启动[旧库 WAL 无损合并迁移与凭据兼容回写](src-tauri/src/lib.rs)。
- [x] 2026-12-14 [开场字标配色](src/styles/global.css)最终按应用主题固定为墨黑和纯白，不采样屏幕。通过 `pnpm tsc --noEmit`、`pnpm build:desktop`、`pnpm test:smoke --screenshots=<目录> --dark-splash --dock-only` 和 `pnpm test:smoke --screenshots=<目录> --light-splash`（首次右 Alt 选区超时，同一构建完整重跑通过）。两主题均逐字检查颜色并用透明截图复核黑白底。
- [x] 2026-12-14 [开场字标与投影](src/windows/SplashWindow.tsx)统一字重、收拢字距，投影随字标淡出和卡片缩小。两套主题的透明截图均已合成到纯黑和纯白底检查。
- [x] 2026-12-14 完成九项[界面文案](mibo_prd.md)调整，覆盖记录框、首次引导、搜索、AI 线索、废纸篓、未分组卡片、使用统计和外部 AI 快捷键。保留草稿栏「14 天未动自然沉降至抽屉」，卡片标记改为「自动移入」。
- [x] 2026-12-13 优化[捕获窗呼出延迟](src-tauri/src/lib.rs)：将 [GDI 原始帧抓取](src-tauri/src/os/context/screenshot.rs) 与 [L1 选区采集](src-tauri/src/os/context/l1_selection.rs)并行执行，耗时的 JPEG 压缩与浏览器地址栏 URL 探测后置到弹窗之后异步完成（附 generation 防串台与按需即时编码），跳过光标不在目标窗口时的无效 `ElementFromPoint`，并将[无选区剪贴板兜底超时](src-tauri/src/os/context/clipboard_probe.rs)从 100ms 收紧至 55ms。
- [x] 2026-12-13 修复[系统托盘图标](src-tauri/src/lib.rs)左键单击同时弹出菜单并打开主面板的问题（补充 `.show_menu_on_left_click(false)`，改为左键仅打开/聚焦主面板、右键仅弹托盘菜单）。
- [x] 2026-12-13 [右缘停靠耳片分层克制动效](src/windows/EdgeWindow.tsx)（常驻零扫光与书签微敛、200ms 干脆展开与书签轻探、移去左钮退暗让焦、按下轻压、捕获落签轻扫光）。

**交付验收** · 按 [开发门禁](AGENTS.md) 和 [TRD 第 5 节](mibo_trd.md) 核对同一交付提交。

- [x] 前端类型检查与 Rust 格式、静态检查、单元测试通过（`pnpm tsc --noEmit`、`cargo fmt --check`、`cargo clippy -D warnings`、`cargo test` 52 通过 / 1 项讯飞实连忽略，含旧库 WAL 合并迁移单测）
- [x] 更新桌面 Release（`mibo-note.exe` `0.2.8`，SHA-256 `CD9F3DAC2833F1FFF7EACEC0A489FA4EA85F617C04698B208DE7C96117E4CE9E`）与桌面快捷方式
- [x] 构建 Windows 安装包 `Mibo.Note_0.2.8_x64-setup.exe`（本地产物 `Mibo Note_0.2.8_x64-setup.exe`，SHA-256 `97166625C536AD55AB30D8BC256FF5AA939312DF017421BE8B2C8843897C8584`），核验包内 `mibo-note.exe` 版本 `0.2.8` / 产品名 `Mibo Note`（SHA-256 `B79D6A3524A32D000AB027EBD799424D64C449F05F85B0D6F00B52EC83636D56`，与 Release 仅差 3 字节 NSIS 打包标记）并通过完整真机冒烟
- [x] 核对远端提交 `4a6442d`、公开发布页 [v0.2.8](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.8)、匿名下载 SHA-256（`97166625c536ad55ab30d8bc256ff5aa939312df017421be8b2c8843897c8584`）与 [README](README.md) 下载入口

**产品观察** · 按 [PRD §4.2](mibo_prd.md#desktop-validation) 单独跟踪。起始日期与样本待记录，公开发布不代表观察完成。

- [ ] 第 1–7 天记录捕获、焦点恢复与回顾中的打断
- [ ] 第 15–21 天找回满 14 天未动的普通及星标草稿，核对现场与批注
- [ ] 总结失败路径和下一步调整。无合格样本时延长观察

## 后续迭代

### v0.2.9 · 上下文交付

用户选好几条记录，QB 把原话和现场一起交给下一项工作。全程无需 AI，材料可直接核对。见 [PRD §4.3](mibo_prd.md#material-handoff) 和 [TRD §6.1](mibo_trd.md#read-model)。

- [ ] 复用工作台与跨分组搜索，多选记录并批量复制原话或上下文
- [ ] 预览分享范围，连同选区、来源和实际截图交付材料，列明缺失项
- [ ] 在 Rust 层统一按标识读取和组合材料，验证桌面端与后续 CLI 可复用同一份数据

本轮不扩展导出模板、AI 汇总模式或材料编辑器。整库备份单独评估。

### v0.3.0 · 只读 CLI

目标是让外部任务减少手动搬运，仍可追溯原始证据。见 [PRD §4.4](mibo_prd.md#external-read) 和 [TRD §6.2](mibo_trd.md#cli-contract)。

- [ ] 复用桌面端的材料读取与组合能力，增加受控检索、现场授权和撤销
- [ ] 验证结果契约、越界拒绝和零写入
- [ ] 对照手动路径，比较首次配置及重复任务的总耗时、搬运次数和误引

### v0.4.0 · 智能增强候选

尚未立项。根据真实失败样本选择最小实验，按 [PRD §4.5](mibo_prd.md#retrieval-experiments) 和 [TRD §6.3](mibo_trd.md#retrieval-options) 决定保留或回退。以下候选不承诺随同一版本交付。

## 候选功能与启动条件

| 候选 | 何时值得做 | 暂缓原因 |
| :--- | :--- | :--- |
| 整库备份与恢复 | 需要换机、迁移或灾后恢复时独立立项 | 需校验完整快照、记录关系及附件，单次交付仅覆盖所选材料 |
| MCP 适配 | 目标客户端只支持 MCP，或反复配置命令影响效率 | 先验证共用只读能力，避免同时维护两个入口 |
| 混合检索 | 忘记原词且时间、来源仍无法找回 | 需验证召回收益及常驻资源成本 |
| 重复折叠与观点演进 | 同题旧版本持续挤掉独立证据 | 相似内容可能包含反例 |
| 自动聚合与归组 | 手工整理持续占用时间 | 错分可能增加检查负担 |
| 外部成果回存 | 用户反复手动保存外部结论 | 需独立写入授权和来源设计 |

## 关键决策

| 决策 | 理由 |
| :--- | :--- |
| 捕获后默认退场，不内置多轮聊天 | 保护当前任务，阻塞问题可交给外部 AI |
| 先打通材料转场，再评估自动整理 | 先验证能否用上，避免新增维护义务 |
| 本机助手先试 CLI | 直接复用命令和脚本，待出现客户端需求再评估 MCP |
| 聚合保留原始证据 | 新结论不自动取代旧观点，用户可核对变化过程 |

## 历史版本

| 版本 | 主要交付 |
| :--- | :--- |
| [v0.2.8](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.8) | 全面切换 Mibo Note 包名/标识与老数据自动迁移、捕获窗呼出提速、托盘修复、耳片动效与字标文案精修 |
| [v0.2.7](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.7) | Mibo Note 品牌与启动动效、工作台检索/阅读与首次提示 |
| [v0.2.6](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.6) | 抽屉与标签优化 |
| [v0.2.5](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.5) | 抽屉工作台 |
| [更早版本](https://github.com/Gaojihan6473/MiboNote/releases) | 瞬时捕获、异步整理与桌面预览迭代 |

更新时注明日期与可核对的验收结果或发布链接。发布后将版本摘要移入历史，未完成观察继续保留。只记录脱敏结论，不粘贴个人记录、截图或凭据。
