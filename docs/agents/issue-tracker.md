# Issue tracker: Local Markdown

本仓库的需求规格与开发任务使用本地 Markdown 跟踪，不向 GitHub 或 GitLab 创建事项。

## 目录约定

- 每个功能一个目录：`.scratch/<feature-slug>/`。
- 需求规格：`.scratch/<feature-slug>/spec.md`。
- 开发任务：`.scratch/<feature-slug>/issues/<NN>-<slug>.md`，从 01 编号，每项任务单独成文。
- 规格和任务顶部用 `Status:` 记录分诊状态，名称见 `triage-labels.md`。
- 讨论与验收记录在文件末尾 `## Comments` 下追加，不删除历史记录。
- 执行进度与分诊状态分开记录，不用 `ready-for-agent` 表示实现已完成。

## 技能操作映射

- “发布到问题跟踪器”：在上述目录中创建对应 Markdown 文件。
- “读取任务”：读取用户指定路径或功能目录中的编号任务。
- “应用标签”：更新顶部 `Status:` 行。

## 协作

历史任务书继续保留在工作区 `.workbuddy/tasks/`，新技能生成的规格和任务采用本约定。相同事项应互相引用，避免重复派单。
主会话统一验收、合并和发布；开发子会话使用独立 git worktree，不擅自提交或发布。
