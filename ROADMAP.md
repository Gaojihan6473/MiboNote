# Mibo Note 版本路线与进度

> **2026-12-13 更新** · 最新公开预发布版 [v0.2.7](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.7) · 当前观察 **v0.2.7** · 下一目标 **v0.2.8**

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

### v0.2.7 · 桌面交互与自用验证

**工作区实现** · 勾选只表示已有对应代码。验收与发布分开记录。

- [x] 2026-12-13 [Mibo Note 品牌与启动动效](docs/mibo-note/README.md)已在本地实现 A「嵌合」、2300ms 开场、原位品牌替换与保存落签。见 [SplashWindow](src/windows/SplashWindow.tsx) 和 [ICO 反解](docs/mibo-note/verification/ico.png)。未发布。

- [x] [星标、视角筛选](src/windows/review/RecordsTabView.tsx)与[详情快捷键](src/windows/review/DrawerDetailModal.tsx)
- [x] [多词搜索、相关性排序与命中高亮](src/windows/review/helpers.ts)
- [x] [卡片快速复制原话与选区](src/windows/review/RecordsTabView.tsx)
- [x] [Markdown 实时预览](src/windows/review/markdownLivePreview.ts)与[只读模式](src/windows/review/MarkdownNoteEditor.tsx)
- [x] [工作台纸卡](src/windows/review/RecordsTabView.tsx)调整摘录、批注、来源与时间的字号及[明暗主题文字颜色](src/styles/tokens.css)。12 月 13 日将纯文字及带图摘录调为 12px，颜色介于批注与来源之间，批注保持 12.5px。
- [x] [五项首次提示](src/shared/useFirstHint.ts)覆盖双击右 Alt、Alt+S、叠卡建组、方向键翻页与 S 标星。首次展示后在本地记忆，详情提示独立收起。
- [x] 2026-12-12 [右 Alt 胶囊与主面板按钮互斥切换](src/windows/EdgeWindow.tsx)。类型检查、桌面 Release 构建和[真机冒烟](scripts/smoke-desktop.mjs)通过，覆盖 10px 间距、收缩中间帧及按钮接替。独立预览验证减少动效、再次点击与重放。

**交付验收** · 按 [开发门禁](AGENTS.md) 和 [TRD 第 5 节](mibo_trd.md) 核对同一交付提交。

2026-12-13 任务栏与托盘改为透明底「嵌合」，桌面快捷方式保留暖纸底。[尺寸对照](docs/mibo-note/verification/shell-sizes.png)从上到下为旧版、浅色新版和深色新版。已从运行中的 Windows 主窗口读取 [ICON_BIG](docs/mibo-note/verification/taskbar-native.png)，64px 透明图标。托盘与主窗口共用图源，托盘弹层和深色系统切换留待观察。Rust fmt、Clippy、单测（50 通过，1 项原有忽略）、桌面构建及完整真机冒烟通过。当前本地 Release SHA-256 为 `10BDD03C6B73937A4AA378153BF8723CCE731D3A5422C617BBBA28B49102D46E`。未发布。

2026-12-13 Mibo Note 首轮本地验证。桌面快捷方式已重建为 Mibo Note，使用 v5 图标并通知桌面刷新，已核对 [Windows Shell 读取的快捷方式图标](docs/mibo-note/verification/desktop-shortcut.png)，沿用 Release 目标与文件版本 0.2.6，SHA-256 为 `0A45843EAD7B00559A63AF6A79A4483B523630444B805A81797234384B1A8EC9`。类型、fmt、Clippy 通过，Rust 50 项通过、原有凭据测试 1 项忽略。桌面构建、完整冒烟和启动中捕获专测通过，覆盖记录切换与草稿、保存落签、取消、重复反馈和首次提示。Windows 125% 下普通及待阅耳片展开与收起逐帧检查左内距分别固定为 6、12px。静默、待阅、悬停三态合成及鼠标穿透均有通过记录，悬停一次采到两窗可见标志短暂重叠，底色一致，原用例复测通过，继续观察。见[桌面与图标验收图](docs/mibo-note/verification/README.md)。深浅主题、100/125/150% 缩放、68% 锚点、减少动效及隐藏分支用构建产物模拟，跨屏实机待观察。未推送或发布。

2026-12-12 五项首次提示通过工作区验证。`pnpm tsc --noEmit`、Rust fmt 与 Clippy 通过，`cargo test` 50 项通过，1 项需真实讯飞凭据的测试按原配置忽略。`pnpm build:desktop` 后 [Release 冒烟](scripts/smoke-desktop.mjs) 通过，覆盖胶囊间距、单击关闭、截图提示不重复、建组提示及详情独立关闭。另用隔离 Edge 配置验证编辑时隐藏提示、翻页与标星独立消失、重启浏览器后五项均不重复。尚未发布。

2026-12-12 工作区纸卡样式验证通过。明暗主题实测原话、摘录与批注、来源与时间分别为 14px、12.5px、11.5px。`pnpm tsc --noEmit`、`pnpm build:desktop` 和 `pnpm test:smoke` 均通过。以下交付提交验收仍待完成。

- [x] 前端类型检查与 Rust 格式、静态检查、单元测试通过（`pnpm tsc --noEmit`、`cargo fmt --check`、`cargo clippy -D warnings`、`cargo test` 50 通过 / 1 项讯飞实连忽略）
- [x] 更新桌面 Release（`0.2.7`，SHA-256 `529703190C09A12E0E0CA5A15E949072C1C087491DBF972E993330210EF55709`），真机冒烟覆盖连续切换、点回、草稿归属及工作台交互
- [x] 构建 Windows 安装包 `QueryBeacon_0.2.7_x64-setup.exe`（SHA-256 `C65A635E6423BFB2AA80E1E9FEEA6658744640D0E97F9BA3F68D9BAB934FC292`），核验包内 EXE 版本 `0.2.7`（SHA-256 `466634774E8A7F03755A7DA0AA80940561900D19EC1D271266E219FA02FDCB9C`，与 Release 仅差 3 字节 NSIS 打包标记）并通过真机冒烟
- [x] 核对远端提交 `5a80941`、公开发布页 [v0.2.7](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.7)、匿名下载 SHA-256（`c65a635e6423bfb2aa80e1e9feea6658744640d0e97f9ba3f68d9bab934fc292`）与 [README](README.md) 下载入口，仓库已更名为 `Gaojihan6473/MiboNote`

**产品观察** · 按 [PRD §4.2](mibo_prd.md#desktop-validation) 单独跟踪。起始日期与样本待记录，公开发布不代表观察完成。

- [ ] 第 1–7 天记录捕获、焦点恢复与回顾中的打断
- [ ] 第 15–21 天找回满 14 天未动的普通及星标草稿，核对现场与批注
- [ ] 总结失败路径和下一步调整。无合格样本时延长观察

## 后续迭代

### v0.2.8 · 上下文交付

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
| [v0.2.7](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.7) | Mibo Note 品牌与启动动效、工作台检索/阅读与首次提示 |
| [v0.2.6](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.6) | 抽屉与标签优化 |
| [v0.2.5](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.5) | 抽屉工作台 |
| [更早版本](https://github.com/Gaojihan6473/MiboNote/releases) | 瞬时捕获、异步整理与桌面预览迭代 |

更新时注明日期与可核对的验收结果或发布链接。发布后将版本摘要移入历史，未完成观察继续保留。只记录脱敏结论，不粘贴个人记录、截图或凭据。
