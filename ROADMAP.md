# Mibo Note 版本路线与进度

> **2026-12-18 更新** · 最新公开预发布版 [v0.3.0](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.3.0) · 当前观察 **v0.3.0（只读 CLI 实测对比与日常自用观察）** · 下一目标 **v0.4.0（待观察后立项）**

当前优先验收桌面交互与本机只读 CLI，观察草稿沉降后能否可靠找回及外部读取是否省力。版本计划、任务进度和发布状态统一在这里维护。需求见 [PRD](mibo_prd.md)，实现约束见 [TRD](mibo_trd.md)，取舍原则见 [产品哲学](mibo_philosophy.md)。

## 产品演进

| 系列 | 用户能完成的工作 | 状态 |
| :--- | :--- | :--- |
| v0.1.x · 瞬时捕获 | 留下念头和现场，继续手头的事 | 已交付 |
| v0.2.x · 留存与复用 | 在桌面端找回、补充、选取和带走材料 | 已交付（持续观察） |
| v0.3.x · 开放与连接 | 授权本机助手或脚本按需读取材料 | 已交付（持续观察） |
| v0.4.x · 智能增强 | 忘记原词时找回材料，比较或折叠多条记录 | 待验证 |

参考[语义化版本的初始开发阶段](https://semver.org/lang/zh-CN/)，Mibo Note 采用自己的 `v0.y.z` 约定。引入独立调用入口或改变主要工作方式时递增次版本 `y`，修订号 `z` 归零。同一工作流内的增量交付、兼容增强与修复递增 `z`。观察期不单独占用版本号。

## 当前迭代

### v0.3.0 · 只读 CLI

目标是让外部任务减少手动搬运，仍可追溯原始证据。见 [PRD §4.4](mibo_prd.md#external-read) 和 [TRD §6.2](mibo_trd.md#cli-contract)。

**工作区实现** · 勾选只表示已有对应代码。验收与发布分开记录。

- [x] 2026-12-18 复用共享只读组装能力新增独立只读命令行 `mibo.exe`（`src-tauri/src/bin/mibo.rs`、`src-tauri/src/external_read.rs`）：以 `SQLITE_OPEN_READ_ONLY` + `PRAGMA query_only = ON` 打开本地库，提供 `status`、`search`、`get`、`context`、`--stdin`、版本化 JSON / Markdown 输出与稳定退出码（`0 / 2 / 3 / 4 / 5`），严格排除废纸篓；AI 线索默认关闭，开启后独立返回且支持 `--no-ai-clues` 单次排除，图片路径经 `attachments/` 归属与规范路径校验防穿越
- [x] 2026-12-18 在桌面端设置浮层新增「外部读取」面板（默认关闭）：支持按抽屉/草稿勾选授权范围、按「想法与批注 / 摘录与来源 / 截图 / AI 线索」控制共享字段、一键将内置 `mibo.exe` 添加/移出当前用户 Windows `PATH` 并一键复制 AI 引导说明，配置存入现有 `settings` JSON（零 Schema 迁移、零新增外部依赖）
- [x] 2026-12-18 新增设置页首次 5 步稳态导览（`src/windows/review/SettingsTourOverlay.tsx`、`SettingsTabView.tsx`）：首次打开设置自动触发，柔暗遮罩同步抠亮右侧目标区与左侧对应菜单，底中固定精简横卡配极简双主题插图与直白短文案（覆盖提醒时间、AI 与语音、笔记导出、外部读取 CLI、快捷键），「上一页 / 下一页」坐标恒定不跳动，`Esc` 优先关闭导览并持久化记住；左栏「设置」标题右侧提供无框导览图标随时重看
- [x] 2026-12-18 新增安全回归矩阵测试（`src-tauri/tests/mibo_cli.rs`）与真机冒烟用例（`scripts/smoke-desktop.mjs`），覆盖未授权拒绝、跨范围 ID/废纸篓拒绝、附件越界拦截、撤销即失效、中文路径、`--stdin`、WAL 并发桌面写入、空库/旧版库不兼容、零写入核验及设置页 5 步导览固定按钮坐标与 `Esc` 层级回归

**交付验收** · 按 [开发门禁](AGENTS.md) 和 [TRD 第 5 节](mibo_trd.md) 核对同一交付提交 `bc859a0`。

- [x] 前端类型检查与 Rust 格式、静态检查、单元与 CLI 集成测试通过（`pnpm tsc --noEmit`、`cargo fmt --all --check`、`cargo clippy --all-targets -- -D warnings`、`cargo test` 59 通过 / 1 项讯飞实连忽略）
- [x] 更新桌面 Release（`mibo-note.exe` `0.3.0`，SHA-256 `F6663BE2023CC364D2AE1A974EC10BBCC28D0FFC2F4E5D88ACEA49CCE658B824`；同目录只读 CLI `mibo.exe` `0.3.0`，SHA-256 `D4EFDD55EF2EBD3E23258464E8CABE01D578501AD92A245EB1E50D067B50BB23`）
- [x] 构建 Windows 安装包 `Mibo.Note_0.3.0_x64-setup.exe`（本地产物 `Mibo Note_0.3.0_x64-setup.exe`，SHA-256 `0FA07017A18EEF7AF63148D1E52C2AA1CEC1B40F3D5B9E66864BBBD745DFAEA4`），核验包内 `mibo-note.exe` 版本 `0.3.0` / 产品名 `Mibo Note`（SHA-256 `850358395AEC8717489A8AAFC997C03F43B66015F1B626113EC3975846FDB00F`，与 Release 仅差 3 字节 NSIS 打包标记）、内置 `mibo.exe` 版本 `0.3.0`（SHA-256 与 Release 一致），并经提取版 `mibo-note.exe` 通过完整真机冒烟 `pnpm test:smoke`
- [x] 核对远端交付提交 `bc859a0`、标签 `v0.3.0`、公开发布页 [v0.3.0](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.3.0)（HTTP 200）、匿名下载 SHA-256（`0fa07017a18eef7af63148d1e52c2aa1cec1b40f3d5b9e66864bbbd745dfaea4`）与 [README](README.md) 下载入口
- [ ] 对照手动路径，比较首次配置及重复任务的总耗时、搬运次数和误引

**产品观察** · 按 [PRD §4.2](mibo_prd.md#desktop-validation) 单独跟踪。起始日期与样本待记录，公开发布不代表观察完成。

- [ ] 第 1–7 天记录捕获、焦点恢复、多应用切换、真实云端限流/磁盘异常与回顾中的打断
- [ ] 第 15–21 天找回满 14 天未动的普通及星标草稿，核对现场与批注
- [ ] 总结失败路径和下一步调整。无合格样本时延长观察

## 后续迭代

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
| [v0.3.0](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.3.0) | 本机只读命令行 `mibo.exe`、设置浮层「外部读取」范围/字段授权与一键配置用户 `PATH`、设置页首次 5 步稳态导览及安全回归矩阵 |
| [v0.2.9](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.9) | 跨分组纸页多选与底部实体纸夹托盘、事务化批量整理与撤销、统一按序批量复制（排除 AI 线索）及全流程体验修复 |
| [v0.2.8](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.8) | 全面切换 Mibo Note 包名/标识与老数据自动迁移、捕获窗呼出提速、托盘修复、耳片动效与字标文案精修 |
| [v0.2.7](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.7) | Mibo Note 品牌与启动动效、工作台检索/阅读与首次提示 |
| [v0.2.6](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.6) | 抽屉与标签优化 |
| [v0.2.5](https://github.com/Gaojihan6473/MiboNote/releases/tag/v0.2.5) | 抽屉工作台 |
| [更早版本](https://github.com/Gaojihan6473/MiboNote/releases) | 瞬时捕获、异步整理与桌面预览迭代 |

更新时注明日期与可核对的验收结果或发布链接。发布后将版本摘要移入历史，未完成观察继续保留。只记录脱敏结论，不粘贴个人记录、截图或凭据。
