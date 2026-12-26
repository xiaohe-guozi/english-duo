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
