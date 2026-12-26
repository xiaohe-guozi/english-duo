# Muse 修改报告

## 单词页错词本快捷入口
- 修改基线版本: v40.6
- 基线 commit SHA: b1431d3c8f3957a7dd170d8e111253f3a77c5057(main);分支 muse-review
- 修改的文件: index.html、MUSE_REPORT.md
- 修改内容: practiceCardHtml()「单词练习」说明下、练习模式上方新增全宽 chip 按钮「↓ 错词复习 · 今日待复习 X 个」,X=wrongDueList(p).length,今日为0也保留
- 修改原因: 单词练习区直达错词本
- 复用的现有逻辑: data-act="vocab-jump" data-target="wrongCard" 既有事件处理与 scroll-margin 样式,未新增滚动逻辑
- 是否改变原有功能/数据结构/学习逻辑: 否。不移动错词本,不改背词/复习/排期/统计/同步/数据结构
- 测试项目及结果: 源码核查按钮插入位置与 wrongDueList 调用;既有 vocab-jump 处理器存在;JS 语法检查
- 尚未验证的问题: iPhone 真机点击滚动观感待用户确认;未合并 main,未部署
