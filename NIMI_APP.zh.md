# Komga 漫画与电子书服务器

本地优先的漫画、日漫、图像小说与电子书媒体服务器，内置原版 Komga Kotlin/Spring Boot 引擎、SQLite 数据库、Apache Lucene 全文索引与 Vue WebUI，并在桌面窗口内按需提供 Nimi AI 阅读伴侣与跨应用书库集成能力。

## 你现在可以做什么

- **运行原版 Komga 本地服务器**：首次启动后创建本地管理员账号，添加包含 `.cbz`、`.cbr`、`.pdf` 或 `.epub` 文件的本地目录，由 Komga 自动扫描、计算哈希、提取 `ComicInfo.xml`/EPUB 元数据、生成封面缩略图并写入 SQLite 与 Lucene 索引。
- **浏览、整理与阅读**：使用完整原版 Komga Vue WebUI，包括系列与单册视图、合集（Collections）、有序阅读列表（Read Lists）、元数据编辑、实时 SSE 扫描进度、Web 阅读器（单页、双页跨页、条漫长图、RTL/LTR 阅读方向）及 Readium EPUB 阅读器。
- **按需使用 Nimi AI 阅读伴侣（`Alt+K`）**：随时打开悬浮的 **Reading Companion** 抽屉，基于本地 Komga SQLite 实时书库与阅读进度获得辅助：
  - **防剧透前情回顾**：严格截止到当前已读卷册与页码进行回顾，自动隐藏未读后续卷册内容。
  - **阅读顺序指南**：结合当前书库卷册、单篇与阅读列表给出实用阅读顺序建议。
  - **元数据与标签助手**：基于现有系列与单册信息，草拟规范的题材分类、标签、阅读方向与无剧透简介。
- **提供跨应用书库集成（`io.github.nimiplatform.komga.library.v1`）**：在 Nimi Home 集成管理中授权后，其他本地 Nimi 应用可只读查询你的 Komga 实时系列列表（`library.list_series`）与阅读进度（`library.get_progress`）。

## 配置与登录

- **本地 Komga 初始化**：首次启动时按界面指引创建本地管理员账号（仅保存在本地 `komga-data/database.sqlite`），随后即可添加本地漫画与电子书文件夹。
- **Java 21 运行环境**：内嵌原版 Komga Spring Boot JAR 需要本机 Java 21（或更高版本）运行环境，自动检测 `KOMGA_JAVA_BIN`、`JAVA_HOME`、系统 `PATH` 或系统标准 Java 安装目录；若未检测到 Java 21，窗口会显示安装指引（例如安装 Eclipse Temurin 21 后重新打开应用）。
- **Nimi PC 连接**：无需登录 Nimi 即可运行 Komga、扫描书库、编辑元数据或阅读书籍。仅在你主动调用 **Reading Companion**（`companion` 文本槽位）或授权跨应用集成调用时才按需连接 Nimi PC；模型选择在 Nimi Center 管理，跨应用权限在 Nimi Home Integrations 管理。

## 数据与存储

- Komga 仅监听本地回环地址（`127.0.0.1`）随机端口，并将全部服务端数据保存在 Electron `userData/komga-data/` 目录内：
  - `database.sqlite`、`tasks.sqlite` 与 `sessions.sqlite`（书库、系列、单册、封面缩略图、阅读进度、后台任务以及本地账号与会话）
  - `lucene/`（全文搜索索引）、`fonts/` 与 `logs/komga.log`
- 本地 Komga 存储属于 Nimi 宿主配置下的本机存储，不按 Nimi 账号隔离。
- 漫画与电子书文件保留在你添加的本地文件夹中，不会上传至发布者云端，不包含遥测或第三方账号依赖。
- 调用阅读伴侣时，仅将所选系列截止到当前阅读进度的精简元数据与提示词发送给你选定的 Nimi Runtime 文本模型。

## 限制与帮助

- 启动内嵌 Komga Spring Boot 服务需要本机具备 Java 21 运行环境。
- 服务仅绑定 `127.0.0.1` 临时端口，面向本机桌面阅读而非局域网/公网 OPDS 发布。
- AI 生成的前情回顾、阅读顺序与元数据标签建议均为辅助草稿，请在写入 Komga 元数据前自行核对。
- 基于 MIT 协议的 [Komga](https://github.com/gotson/komga) 项目（Gauthier Roebroeck 及贡献者）适配。Nimi 适配问题请反馈至 [nimiplatform/komga](https://github.com/nimiplatform/komga/issues)。
