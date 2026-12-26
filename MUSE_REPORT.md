# Muse 修改报告
## v40.9 第一批：双人同步与数据安全
- 基线：main f457f17 / muse-review 8ae4beb（v40.8）
- 修改文件：index.html、MUSE_REPORT.md
- 方案：roomGen+roomCtx冻结room/me，syncCall/pull/push/syncAttempt/doSave/poll每阶段ctxValid校验，旧响应抛stale丢弃不改state不推新房；切房先cacheSave旧房、清saveTimer、重置saving/polling/版本、清导入粘贴AI临时态。同房切身份不增gen，正常同步不误丢。
- AI/导入/草稿：aiCtx冻结room/gen，aiClaim/aiFail校验，aiCall用冻结room；粘贴整理冻结owner/room/gen，预览确认校验；文件导入冻结room/gen，importPreview绑定room；草稿键v2含room，延迟保存写回发起房间隔离键。
- URL：urlRoom与已存room不同不自动进入、不沿用身份，obMe为空必须重选，确认后joinRoom。
- 打卡：打卡前复查>=2项；取消任务至<2自动取消done/confirmed；确认伙伴前校验已打卡；补卡确认复查1-3天且未打卡，正常打卡不降级。
- 关页/后台：pagehide/visibility hidden先cacheSave再doSave；缓存失败提示；online监听去重。整包1.5MB超keepalive上限，未用keepalive直推以免覆盖伙伴并发数据，靠本机缓存下次打开markDirty续传。
- 测试：JS语法通过；静态守卫断言；模拟A在途切B旧ctx丢弃、B正常通过、打卡取消模型通过。未真机验证iPhone关页时序。
- 未解决/需后端：整包无CAS并发覆盖、身份凭证、服务端版本条件写需改Edge/DB，未擅自修改。
- 双人数据：未改数据结构/合并规则，保留独立数据。

## v40.10 补查
- 草稿: v1不能被v2直接读;新增安全迁移,仅当前房间=本机原房间且身份一致时迁,不删v1不跨房,作文翻译恢复走draftLoad验证
- 导入: 文本/文件预览冻结room/roomGen/me,确认校验三项,过期提示重新生成
- 测试: 语法通过,守卫grep通过;未真机验证

## v40.11 草稿迁移安全补查
- 评估:v1键 duo:draft:v1:person:kind:id 无房间信息;duo:room仅证明当前保存房间,不能证明创建房间;无其他可靠归属证据
- 修复:移除自动迁移,draftLoad只读v2;v1保留不删不覆盖待人工;已迁v2不受影响;新草稿逻辑不变
- 测试:语法通过,源码确认无v1读取迁移;未真机验证;未合并未部署
# Muse 修改报告
## v40.12 第二批单词错词修复(基线 muse-review v40.11)
1. 错词音节: wrongFocusHtml wordHeadHtml(wcur,!!wrongPicked),答后上面单词分隔,复用映射。
2. 删错词: 记录wasCurrent/beforeLen,调整wrongTotal,删当前重置判分状态,下一词不误伤。
3. 导入队列: 新增preserveQueue(),导入/粘贴/词包/手动添加后保留原队列与queueDone,只追加新到期/新词。
4. 空字段补齐: importWords已有词补空meaning/phonetic/example,不覆盖非空,不改box/due。
5. 重复计数: wrongList已按normWrongKey去重;删词同步wrongTotal,队列/统计一致,不删用户数据。
测试(模拟): 删首/中/尾/连续删、空非空补齐、队列保留、JS语法通过。真机未验证。
未合并main,未部署。

## v40.13 v40.12复核补查
1. 重复计数: normWrongKey去重(wrongList)与addWrong同词合并为已有机制,经本次验证,非本次新增。统计基于去重后wrongList(p).length/wrongDueList,非原始state.wrong条目数(首页/仪表盘/统计页核查)。v40.12实际新增仅删词同步wrongTotal。
2. preserveQueue隔离: 原无条件按vocabView追加,只导伙伴也会动当前队列。改为preserveQueue(targets),目标不含vocabView直接返回;词包/预览/粘贴传targetsFor(importTarget),手动添加传[vocabView]。只伙伴不变,本人/两人保留追加,无新增add为空队列不变。
3. 报告历史: 恢复v40.9-11,追加v40.12与本节;以后追加不覆盖。
测试(模拟): 语法通过,preserveQueue目标判断模型;真机未验证。未合并未部署。

## v40.14 第三批AI草稿语音
新增:1草稿直存/清空取消在途自动保存定时器,旧内容不复活(已有:v2房间隔离/v1不迁移) 2speak/speakSeq启动先停单词音频+cancel合成,单实例 3暂停时句已结束则继续走下一句,不重读上一句(speakSeq/speakOne) 4批改四处加draftStillSame内容版本校验,切题/改内容旧结果不覆盖(已有:aiClaim冻结owner/room/gen)
测试(模拟):语法通过,守卫源码核查;真机语音时序未验证。未合并未部署。

## v40.15 补修
- 恢复 preserveQueue(targets) 目标隔离:粘贴/词包/预览确认传 targetsFor(importTarget),手动添加传 [vocabView],点词/课程/每日新词传实际目标;只导入伙伴不改本人队列,无新增不改进度。
- AI批改即时编辑版本号 draftEditVer:输入/草稿persist立即 bump(不等400ms),四入口(预设作文/预设翻译/自由作文/自由翻译)冻结版本+内容,返回校验版本与上下文;草稿不存在仅在版本未变时才通过。
- 清空/批改成功 draftClearIf 先取消待保存定时器(即使无已存草稿),draftSave 清空亦取消;版本校验保证不误删后写内容。保留 v1 不迁移规则。
- 测试(模拟):语法通过;只伙伴队列不变/两人追加/无新增不变;批改中编辑(<400ms)版本失效;清空后等>400ms不复活。真机未验证。

## v40.16 无新增不改队列
- 所有导入入口(粘贴/词包/每日新词单加与整批/预览确认/手动添加/课程单词/点词加入)仅 added>0 时 preserveQueue(targets)
- added=0 时 queue/queueDone/queueTotal 完全不变;added>0 按 targets 隔离
- 模拟:grep确认8处调用均带added>0守卫,JS语法通过;真机未验证

## 三批最终合并前检查
- main与muse-review index.html差异0行,均为v40.16,三批最终修复已齐全在两分支
- 复核:房间异步隔离roomGen、打卡补卡、错词音节、删错词队列、导入目标隔离无新增不变、草稿编辑版本、连播暂停批改保护,关键符号计数两分支一致,无回退删除重复冲突
- JS语法通过,data-act绑定310处
- 结论:可安全合并(实际已一致);真机未验证;未合并未部署未改main

## v40.17 错词专注页去滚动条与小字
- 隐藏滚动条,删三档说明小字

## v40.18 专注页固定不滚动

## v40.19 专注页锁定整页不滚动

## v40.20 专注界面全屏固定
- vf fixed inset:0 100dvh,顶部底部flex固定,中间内部滚动
- render专注时清minHeight并scrollTo(0,0),不继承旧scrollY
- 模拟375x667/390x844/393x852布局计算,真机未验证

## v40.22 同步速度优化
- 防抖700→300ms,轮询45→10s(间隔15→10s),后台切前台立即pollRemote(0),online立即同步保留
- 保留pull-merge-push-pull/版本/并发/roomGen/缓存重试;语法通过,模拟检查,真机未验证
