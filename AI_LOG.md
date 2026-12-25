# AI_LOG —— AI 使用记录

> 课程要求：如实记录开发过程中使用 AI 工具的情况。
> 使用原则：AI 用于辅助生成代码、排查问题与撰写文档，所有生成内容均经本人审阅、在本地实际运行验证后才采用。

## 一、使用工具

| 时间 | 工具 / 模型 | 用途 |
| --- | --- | --- |
| 2026-12 | WorkBuddy（GLM） | 代码生成、界面美化、文档撰写、问题排查 |
| 2026-12 | GitHub + Git 凭据管理 | 仓库创建 / 改名 / 推送（AI 辅助执行命令） |

## 二、使用记录

| # | 日期 | 阶段 | 需求 / 提问内容 | AI 产出 | 验证方式与结果 |
| --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-23 | 前端与功能升级 v2 | 提出需求：前端全面美化 + 增加新功能（可多选方向），选定「前端美化 + 新功能」 | 重写 `app.css`（渐变主题、毛玻璃顶栏、头像气泡、亮/暗双主题）；升级 `chat.jsp` / `chat.js`（历史会话栏、快捷提问、表情插入、消息时间戳、点赞点踩、Web Audio 提示音） | `mvn compile` 编译通过；静态预览页核对样式；提交 `d8ddd0e` |
| 2 | 2026-12-23 | 后端配套接口 | 由 v2 功能派生：点赞点踩需要持久化，历史会话栏需要接口 | `schema.sql` 新增 `message_feedback` 表；`ChatDao` 增加 `saveFeedback` / `feedbackByUser`；`ChatApiServlet` 增加 `GET /api/chat/sessions`、`POST /api/chat/feedback`；`ChatPageServlet` 支持 `/chat?sessionId=`（含越权校验）；`ChatStreamServlet` 的 SSE `done` 事件携带 AI 回复消息 id | 编译通过；沿用项目原有的 `CREATE TABLE IF NOT EXISTS` 自动建表机制，老库免迁移 |
| 3 | 2026-12-23 | 仓库管理 | 新建 GitHub 仓库并推送代码；后按课程规范 `javaee-cd-年份-学号-姓名拼音` 将仓库由 `agent-kefu-v2` 改名为 `javaee-cd-2026-24110741047-zhangbinyu`，同步更新本地 remote 与 README 链接 | 执行 API 改名与 git 推送 | `git log origin/main` 确认提交完整推送成功 |
| 4 | 2026-12-24 | 课程文档 | 按课程必备文件要求撰写《需求文档》《架构与数据库文档》与本 AI_LOG | 三份 Markdown 文档，内容基于仓库真实代码结构整理 | 与源码逐项对照（表名、类名、接口路径均取自实际文件）；通过 `curl` 调用 GitHub Contents API 核对三个文件已入库且结构完整；`grep "待补"` 全仓扫描确认无遗留占位 |
| 5 | 2026-12-25 | 按审查清单复核修订 | 对照审查反馈逐项核实：确认 schema.sql 已含 `chat_session.status` 字段与 `tool_call_log` 表、两份文档结尾完整（审查 AI 因读取截断误判）；落实合理增强项 | 架构文档新增 Mermaid ER 图、索引设计思路说明、FR-1~FR-6 功能点→数据库实现对照表；README 演示脚本补充账号说明；提交信息改用「模块: 动作描述」规范格式 | `grep -n "status\|tool_call_log" schema.sql`、`tail` 核对文档结尾、`git log` 核对提交格式 |

## 三、AI 参与度说明

- **架构与核心设计**：Agent 编排链路（记忆 → 工具 → RAG → 生成）、表结构、权限模型由本人确定，AI 按既定结构实现与完善。
- **代码层面**：v2 界面样式与新增交互接口主要由 AI 生成初稿，本人负责需求定义、结果验收与代码合并。
- **文档层面**：《需求文档》《架构与数据库文档》由 AI 依据源码整理成稿，本人核对后采用。
- 所有 AI 生成代码均经过本地编译与部署验证，未直接采用未经验证的输出。
