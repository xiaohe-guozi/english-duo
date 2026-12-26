# 项目开发规则

1. 每次修改前先读取 GitHub 最新 main 分支,确认代码基线。
2. 修改代码优先使用独立分支 muse-review,不直接覆盖 main。
3. 每次修改完成后,将完整修改报告保存到项目根目录 MUSE_REPORT.md。
4. 报告必须包括:修改基线版本和 commit SHA、修改的文件、每项修改的具体内容、修改原因、是否改变原有功能/数据结构/学习逻辑、测试项目及结果、尚未验证的问题。
5. 提交代码后提供分支名称、commit SHA 和 GitHub 链接。
6. 不自动合并到 main,不自动部署。
7. 不得擅自修改数据库、RLS、Edge Function、Supabase Secrets。
8. 保留现有双人学习机制、课程结构和独立学习数据。

ChatGPT 通过 GitHub 检查代码和报告,负责独立审查。
