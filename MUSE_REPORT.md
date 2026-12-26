# Muse 修改报告
## v40.12 第二批单词错词修复(基线 muse-review v40.11)
1. 错词音节: wrongFocusHtml wordHeadHtml(wcur,!!wrongPicked),答后上面单词分隔,复用映射。
2. 删错词: 记录wasCurrent/beforeLen,调整wrongTotal,删当前重置判分状态,下一词不误伤。
3. 导入队列: 新增preserveQueue(),导入/粘贴/词包/手动添加后保留原队列与queueDone,只追加新到期/新词。
4. 空字段补齐: importWords已有词补空meaning/phonetic/example,不覆盖非空,不改box/due。
5. 重复计数: wrongList已按normWrongKey去重;删词同步wrongTotal,队列/统计一致,不删用户数据。
测试(模拟): 删首/中/尾/连续删、空非空补齐、队列保留、JS语法通过。真机未验证。
未合并main,未部署。
