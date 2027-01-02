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

## iPhone Safari 发音专项诊断（v40.22，只诊断未改代码）

### 调用链（源码确认）
- AI老师：aiMsgHtml 8424行按钮 data-act=speak data-kind=course，无 data-role（v40.21已移除）→事件代理 speak(text,cardAccent,course) → dictWordOf 对整句为空（多词）→ splitSpeakChunks(>150分句) → speakOne/speakSeq → makeUtterance → pickVoice(lang,undefined)
- 课程句子：同 speak/course，区别仅 data-role=A/B 时 pickVoice 角色绑定优先、且 speak 禁用真人录音
- 单词：dictWordOf 命中→有道真人录音，失败才合成；故单词清楚≠句子清楚

### 根因排序
1. **手动发音人可能是 compact 且绕过音质筛选（最可能，源码确认机制）**：pickVoice 4113行角色/手动优先直接返回，manualVoice 4103行只查 lang 不查 voiceQuality；自动路径才有 compact -220、<60分不指定。makeUtterance 4207行不再复检。若用户曾在设置选过某发音人（localStorage duo:speakVoiceUS/GB 3184行持久化），iPhone 上该 voiceURI 可能对应 compact 压缩版，吐字不清且不触发 onerror（能播只是音质差），看门狗/onerror 回退永不触发。电脑端同一设置对应 Google/Microsoft 在线音故正常。
2. **自动选择为空→系统默认未必增强版（源码确认）**：iPhone 未下载增强语音时，en-US 候选多为 compact，pickVoice 返回 null，utterance 只设 lang=en-US 交系统默认；iOS 默认可能仍是 compact Samantha。代码假设“系统默认比强制 compact 清楚”在未下载增强包时不成立。
3. **getVoices 时序（源码确认有缓解、真机待验）**：refreshVoices 4040行、voiceschanged 4618行+400/1200/3000ms 主动刷、pickCache 含 URI 摘要。首次点击若列表未回，pickVoice=null 走系统默认；后续列表回来 pickCache key 变会重选。不能解释持续异常，除非列表始终只回 compact。
4. **失效/同名 voiceURI（潜在）**：findVoice 按 voiceURI 或 name 匹配；系统升级/下载增强版后旧 URI 失效→manualVoice=null 回自动（安全）；但同名匹配可能把旧选择匹配到同名 compact 变体。需真机看设置页“当前发音人/压缩版”标签。
5. **参数与文本（基本排除）**：rate 正常1.0/慢0.82、pitch恒1、lang en-US/GB、volume1；speakTextFor 清洗中文/符号/括号转逗号，englishOf 8362行提取英文句截600字。清洗可能造成停顿但不致吐字不清；AI文本无特殊处理。

### 源码确认 vs 真机待验
- 确认：手动/角色绕过音质门、自动空走系统默认、整句合成非真人、onerror不覆盖音质差、设置持久化。
- 待验：该 iPhone 实际 getVoices 列表、当前手动选择是否为 compact、是否下载增强语音、系统默认音色。需用户截图语音设置页（发音人列表含“压缩版/增强版/系统默认”标签）。

### 最小修复建议（未实施）
- pickVoice：手动/角色返回前加 voiceQuality!=="compact" 门，compact 时回退自动/系统默认并提示去系统下载增强语音；或设置页禁用/警告 compact 选项。
- 不建议改自动评分大策略；只需把已有音质门同样 applies 到手动路径。无需换服务。

## v40.23 语音体验优化
A代码验证:手动/角色compact门,voice-bar底部小胶囊
B模拟:语法通过,竖屏布局检查
C真机待验:iPhone发音与悬浮条位置

## v40.24 全站统一发音
- 中央引擎: speak强制全局口音,单词不再有道,角色AB不覆盖(pickVoice忽略role)
- 独立顶栏发音设置:男女/英美/语速,四组合槽位本机保存,试听指定,compact拒绝,缺组合提示不伪造
- 模拟12项:代码核查入口统一/槽位/缺失提示/双声单实例/刷新保留(本机键);真机四组合待验,设备无组合如实提示


## 紧急恢复说明
- main 9dd22b7 index.html 疑似503错误页,本地文件被raw 503污染
- 已用connector从muse-review恢复完整v40.24源码,大小约850KB+,语法通过
- 未合并main未部署,待确认后上传恢复

## v40.25 发音人列表默认展开

## v40.26 全站发音专项修复
- 传入 accent 优先于全局 cardAccent；统一配置源 voiceSlots 四组合（美/英×男/女），下拉/试听/实际朗读同一发音人，旧 speakVoiceUS/GB 迁移入槽后清空；缓存键含 gender+slots。
- 单词恢复有道真人录音（type1英/type2美，失败回退合成），界面明示无法控制男女声；句子统一合成，compact 手动/自动均拒绝，缺组合提示不伪造，iPhone 无高质量语音提示下载增强语音。
- 发音设置默认折叠，按钮下方原位展开（顶栏面板插入 topbar 后，不 scrollIntoView/不跳底），切换保持展开；发音人列表默认折叠。
- 模拟测试：语法通过；四组合 voice.name/lang/voiceURI/utterance.lang/来源记录见提交说明，compact 槽被拒绝回退；真机 iPhone 未验证。

## v40.27 词性显示+错词释义颜色+发音设置补修
- 词性 a.→adj.、ad.→adv.：normPos 应用到全部 10 处 esc(meaning) 释义显示（单词本/错词本/每日新词/导入预览/练习/拼写/课程词等）；parseMeaningLines 识别 a./ad. 并规范化 pos（背单词四选一、详情卡、点词弹窗、拼写/中译英共用），glossSegments 同步剥离。只改显示不改存储数据。
- 错词列表释义换色区分：.wrong-mean 浅色 teal-d/深色 #35c99e 加粗，与下方阶段/排期灰字区分（用户 19:06 要求）。
- 旧 speakVoiceUS/GB 分别迁移到美/英对应 gender 槽，槽已有新配置不覆盖；列表未加载或找不到发音人时保留旧值待 voiceschanged 重试，迁移成功/已被取代/compact 不可用后才清理旧键；speakVoiceName 同理。
- Compact 下拉禁用并标明「压缩版不可选」（四组合下拉+角色下拉），发音人列表 compact 的设为男女声按钮禁用标明。
- currentVoiceDesc(accent,gender) 按四组合描述（美/英×男/女+发音人+手动/自动），下拉选择与试听 toast 传入对应 gender，与实际 pickVoice 一致。
- 发音设置折叠轻量过渡：voice-box 与 voice-details 展开 0.22s 淡入上移，prefers-reduced-motion 关闭动画；不 scrollIntoView、不跳底逻辑不变。
- 测试：JS 语法通过；node 模拟 normPos 五例、parseMeaningLines、glossSegments、旧配置迁移（不覆盖新槽、清理旧键、找不到保留）均通过。真机未验证。未合并未部署。

## v40.28 发音简化只留女声
- 删除男声选项/试听/设为男声，界面只留美式女声、英式女声、语速；全站句子强制 female 槽，旧 male 槽清理、旧性别设置清除转女声自动/已指定。
- 单词有道真人、折叠面板保留。语法检查通过；模拟验证两口音行与无男声入口，真机未验证。

## v40.29 Supabase迁移新加坡(待数据push)
- 新项目 lohybugkqcaucnpoamwj (ap-southeast-1), 前端URL/key已切换
- 旧1225已备份 hidden_files/room1225-backup-before-sg-migration.json, vocab a3038 b3037 wrong a40 b42
- ai-proxy新项目实测200; sync-proxy pull 200空, push返回保存失败, 疑新表service_role缺grant, 需用户SQL授权后重推核对, 未部署

## v40.29 全站 Bug 排查（只查不改）
- 基线：本地 v40.29 index.html（997KB），JS 语法通过（2 个 script 块）。
- 发音女声：男声入口已删，pickVoice 强制 role=null，角色 A/B 绑定 UI 已隐藏（if(false)），全站句子走 female 槽；compact 手动/自动均拒绝。潜在：roleVoice 旧存储与死代码仍在，不影响播放；自动选音为空时系统默认声音性别不可控，界面已明示。
- 有道回退：单词 type1英/type2美，onerror/超时3s/play拒绝均回退合成，暂停时不抢声。潜在：对话中单个单词也走有道（角色不换音），与注释略不一致但符合单词真人优先；真机网络下有道加载速度未验证。
- 折叠面板：默认折叠、原位展开、无 scrollIntoView 跳底（面板路径），切换保持展开；发音人列表默认折叠。
- 新加坡同步：旧项目 URL/key 无残留，sync/ai 均走新 SB_URL；实测 sync pull 200（1.57MB，约2.8s），数据 vocab 3038/3037、wrong 40/42 与迁移一致；ai-proxy 错房间码 403（函数可达）。潜在：整包 1.57MB 每次轮询全量拉取，弱网仍慢；无 CAS 并发覆盖风险仍在（需后端）。
- AI：前端四入口均注入规则上下文。注意新 ai-proxy 系统提示词为简化版（部署时粘贴的短版），靠前端注入规则补齐，批改质量真机/实测未验证，建议后续把旧版完整提示词同步到新函数。
- 专注页：fixed 全屏 100dvh、中间内部滚动、底部安全区、voice-bar 避让；vocabCard/wrongCard id 在专注/普通模板各一份但互斥渲染。真机观感未验证。
- 词性：normPos 覆盖全部释义显示，云端 1291 条 a. 释义显示层转 adj.，数据未改。
- 结论：未发现确定性阻断 bug；主要待验为 iPhone 真机发音/专注页、新 ai-proxy 提示词质量、弱网全量同步速度。本次未改代码、未合并、未部署。

## v40.30 自动选音只选女声
- 问题：v40.28 删男声选项后，自动选音仍按音质评分，可能自动选到男声发音人（用户反馈句子变男声）。
- 修改：voiceScore 自动评分中已知女声名（Samantha/Ava/Allison/Susan/Zira/Karen/Moira/Tessa/Fiona/Serena/Kate/Aria/Jenny/Libby/Sonia 等，含 female/woman）+90，已知男声名（Daniel/Alex/Ryan/Arthur/Oliver/Brian/Matthew/George/Aaron/Guy/Christopher 等，含 male/man）-320，扣到自动阈值 60 以下不会被自动选中；未知性别不加不扣，排在已知女声之后。手动指定（voiceSlots 女声槽）仍由 manualVoice 优先返回，不受评分影响；compact 拒绝逻辑不变。发音人列表排序共用 voiceScore，女声排前面。
- 说明：设备 getVoices 不提供性别字段，只能按系统发音人通行命名识别；只有未知性别发音人时仍可能自动选中，属设备限制。自动为空时交系统默认，性别不可控（界面已有提示）。单词有道真人录音不受影响（录音本身性别不可控）。
- 测试：JS 语法通过（2 script 块）；node 模拟抽取 voiceScore 实测：Samantha/Serena/Ava enhanced 280 自动选中，Daniel/Alex enhanced -130 不选，Google UK English Male -120 / Female 290，Microsoft Aria 355 / Guy -65，Samantha compact 0 不选；男声 enhanced vs 女声普通自动选女声；只有男声时自动为空交系统默认。真机未验证。
- 版本号 v40.29→v40.30。未合并 main、未部署。

## v40.31 全站只确认女声
- 根因：pickVoice 无合格音时返回 null 后 makeUtterance 不指定 voice，系统默认可能是男声；重试 attempt(true) 同样绕过；手动槽可存男声/未知。
- 修复：voiceGender/isQualifiedFemale 统一门（确认女声+非compact+口音匹配+非 novelty）；自动/手动/角色/试听/下拉/指定全部过门；旧男声/未知/compact 槽清理；makeUtterance 无合格女声返回 null，speakOne/speakSeq 明确提示下载增强版女声且不播放；重试 attempt(false) 不绕过；设置只展示合格女声，当前发音人显示名称/口音/音质/手动自动，缺失明确提示。单词有道优先、失败回退合格女声（无则提示）。
- 测试：语法通过；node 模拟 8/8（美/英女声、只有男声、compact 女声、跨口音、未知、Google US、手动男声清理）。iPhone 真机未验证，不宣称通过。

## v40.32 修女声判定误杀（iPhone Samantha）
- 现象：用户 iPhone 已下载并选中 Samantha（优化音质），网页美式女声下拉仍显示「没有提供 en-US 发音人」。
- 根因：iPhone Safari 常只把 Samantha 等女声以 compact voiceURI 暴露给网页（系统优化版不一定进 getVoices），v40.31 isQualifiedFemale 一刀切排除 compact，导致确认女声也被误杀、无音可播；另 lang 为泛 en 或名称本地化时严格匹配也会误杀。
- 修复：分级判定——优先非 compact 确认女声；该口音没有非 compact 女声时，允许 compact 确认女声兜底（femaleOk 统一用于自动/手动/角色/清理/迁移/makeUtterance，englishVoices 两级展示，compact 仅兜底出现时可设为女声/试听并标注）。性别识别同时看 name+voiceURI，lang 泛化时从 voiceURI 解析 en-US/en-GB。男声/未知仍一律拒绝，无女声仍提示不播放，绝不回退系统默认；英美不串音。
- 测试：JS 语法通过（2 script 块）；node 模拟 6/6（只有 compact Samantha 可选、有 enhanced 优先 enhanced、只有男声为空、lang=en 靠 URI 判定、英式 compact 不串美式、英式 compact 可用）。iPhone 真机未验证。未合并 main、未部署。

## DeepSeek TTS Stella 试听测试页（独立，不改 index）
- 新增 tts-test.html（8.4KB），未修改 index.html（仍 v40.32）及任何原有功能，未动 Supabase/数据库/RLS/Edge Functions/Secrets。
- 接口核实（DeepSeek 官方文档 api-docs.deepseek.com/api/tts）：POST https://api.deepseek.com/v1/tools/tts，voice_id=stella（女声，默认）/tide（男声，本页不提供），format=wav/pcm；无语速参数，慢/正常/快用播放器 playbackRate 0.75/1/1.25 实现。
- 页面：Key 临时密码输入（不保存、无 localStorage、刷新清除）、A–E 五句一键生成播放、可编辑文本、播放/暂停/继续/停止/重播、请求与播放状态、错误信息（含 CORS 拦截的明确说明）、生成耗时与音频大小显示；同文本重播复用已生成音频不重复请求计费。
- 费用：官方约 $0.225/1万字符（限时价），五句 <300 字符可忽略。
- 测试：JS 语法通过；源码无 tide、无 Key、无存储。真实生成与 iPhone Safari 播放未验证（需用户填 Key 在真机试）；若浏览器 CORS 拦截，页面会明确报错，届时需后端中转方案另行授权，不擅自改 Supabase。未合并 main、未部署。

## v40.33 接入 DeepSeek TTS（Stella/Tide）
- 句子优先走新加坡项目 tts-proxy（POST {room,text,voice}，Key 在后端 Secrets，前端无 Key）：speak() 单句与 speakSeq() 整段/对话/听力逐句均先在线 TTS；本地发音人试听（opts.voiceId）仍走本地女声，确保试听真实。
- 设置面板新增「在线发音」Stella 女声（默认）/Tide 男声可选+试听，duo:ttsVoice 本机保存不同步；美/英本地女声设置保留作回退，文案同步更新。
- 失败回退：请求失败/超时20s/空音频/播放被拒 → 本地合格女声（speakOne），30s 内只提示一次；暂停中失败则继续时本地朗读，不抢声。单词有道真人录音不变，其失败仍回退本地女声。
- 缓存：同音色+同文本缓存 blob URL（上限60条淘汰回收），重播/重复点读不重复请求计费；并发同文本共用同一请求。语速用 playbackRate（沿用三档表，preservesPitch）。超950字分段逐段 TTS（proxy 上限1000）。
- 测试：JS 语法通过（2 script 块）；tts-proxy 实测 stella/tide 均 200 audio/wav（24kHz 16bit mono，约1.7–1.9s）；node 模拟同文本只请求1次、失败回退本地女声+提示，通过。iPhone 真机播放未验证。未合并 main、未部署。

## v40.34 OCR 前端（拍照识别）
- 导入区粘贴识别板块升级为「拍照 / 粘贴识别文本导入」：新增「📷 拍照识别」（capture=environment）与「🖼 相册选图」两个入口，六种导入类型不变。
- 图片前端压缩：createImageBitmap（imageOrientation from-image，失败回退普通解码；不支持时 Image+ObjectURL）→ canvas 最长边 2200 → JPEG 0.85；以 FormData{room, file:ocr.jpg} POST 新加坡项目 ocr-proxy（apikey/Authorization 用 publishable key，DeepSeek Key 在后端 Secrets，前端无 Key），超时 120s。
- 响应兼容 {text} / {pages:[{text}]} / {data:{...}}，清理 DeepSeek OCR 的 ref/box 标记；识别文本填入①原始文本框（上限 20000 截断并提示），清空旧编辑预览，用户核对后走现有 AI 结构化整理→编辑预览→确认导入，未经确认不写库。识别中禁用拍照/整理/预览/清空/确认按钮，进度与错误在原 pasteProgress/pasteErr 位置显示；期间切换身份/房间丢弃结果。
- 测试：JS 语法通过（2 script 块）；node 模拟 ocrExtractText 5/5（pages 拼接+标记清理、text、嵌套 data、空、null）；静态检查 ocr-proxy/FormData/room/file/capture/压缩参数齐全。实测 ocr-proxy 当前返回 404 NOT_FOUND（后端函数尚未创建，待父级在 Supabase 建 ocr-proxy 后联调）；真实拍照识别与 iPhone 真机未验证。版本号 v40.33→v40.34。未合并 main、未部署。

## v40.35 OCR 全站
- 基线 v40.34。作文批改（题目/要求/正文）、翻译批改（原文/译文）、AI 老师输入、粘贴单词框、考研预设作文与英译汉译文框均加「📷 拍照识别 / 🖼 相册选图」，复用新加坡 ocr-proxy，识别文本填入对应输入框（已有内容追加在后，按各框上限截断并提示），草稿同步持久化；状态/错误在按钮下原位显示，不重渲染丢稿；切身份/房间丢弃结果。粘贴单词框草稿改为内存保留。原导入区 OCR 流程不变。
- 测试：JS 语法通过；node 模拟 ocrApplyToTarget 追加/填入/草稿持久化通过；ocr-proxy 实测小图 200 识别出 "Hello English learning"。iPhone 真机未验证。
- 按用户新规自动合并部署 main。

## v40.36 作文练习题重做（DeepSeek 按英二大纲出题）
- 基线 v40.35。AI 作文批改卡「没题目？用练习题」两个静态按钮改为「✨ AI出小作文题 / ✨ AI出大作文题」：经现有 ai-proxy（action=chat，Key 在后端 Secrets）用 DeepSeek 生成，再点一次换一题。
- 出题规格按考研英语二大纲：小作文=应用文（书信/通知等，约100词、本站训练110–130词、满分10，英文 Directions 交代身份/对象/目的/2–3个必答要点）；大作文=图表作文（约150词、本站训练140–180词、满分15，describe the chart + give your comments，必须给出自洽的图表数据行）。主题池各18个随机抽取，贴近近年命题方向（校园生活/社会热点/科技与生活/绿色健康，如 AI 工具使用、环保行为、就业选择），并把上一题传给 AI 避免重复。
- 真实性：题目自动加「【AI原创练习题·非真题】」前缀，提示词明令不得声称真题/押题；不生成范文提纲。
- 生成结果解析【题目】/【要求】填入题目框与要求框（题目框上限 500→1200 容纳图表数据），正文草稿保留不覆盖；发起身份/房间冻结，生成期间切身份结果存回发起人对应类型草稿不串号；失败原位报错可重试。考研预设作文区静态题同步换成英二规格（小作文通知、大作文图表数据题），表达积累换图表句式。
- 测试：JS 语法通过（2 script 块）；node 模拟解析（标准格式/无标记回退/前缀）与出题提示词（图表数据/非真题/应用文规格）通过，主题池 18+18；ai-proxy 实测真实生成一道大作文图表题，格式可解析、数据合计100%。iPhone 真机未验证。
- 按用户新规自动合并部署 main。

## v40.37 课程中心查词翻译
- 基线 v40.36。课程中心卡（日常/考研两方向共用）在 AI 老师/作文/翻译按钮下新增查词翻译：输入框（中英文、回车查询、500字上限）+「查词翻译」按钮 + 拍照/相册 OCR（复用 ocr-proxy，识别填入输入框）。
- 单词：先查本地词库（两人单词本/错词本/课程核心词/常用词，含词形还原 lookupWord），命中立即显示单词/音标/释义/来源并自动发音（有道真人）；未命中走 AI（ai-proxy action=chat）按 WORD/PHONETIC/MEANING/EXAMPLE/EXAMPLE_ZH 格式补词典条目，例句单词可点查义。两种来源都可一键加入小何/果子单词本（importWords，已在则禁用）。
- 句子/短语：英文→中文、中文→英文 AI 翻译，显示原文+译文，「读英文」朗读英文侧（中文输入读译文，英文输入读原文）。结果只存内存不进同步；切身份/房间丢弃迟到结果；失败原位报错。
- 测试：JS 语法通过（2 script 块）；node 模拟 dictIsWord/dictParseAi（单词条目/句子译文）通过；ai-proxy 实测句子翻译与生词 serendipity 条目格式可解析。iPhone 真机未验证。
- 按用户新规自动合并部署 main。
- 追加拆分统一导入区：单词导入区去掉六种类型选择，只留「拍照/粘贴单词表导入」（pasteType 固定 words，AI 整理/预览/确认导入流程不变）；翻译原文、作文题目本就在 AI 翻译批改/AI 作文批改各自输入框下有拍照入口（v40.35）；阅读、长难句、语法在考研对应模块顶部各加「📷 拍…」卡：拍照/相册 OCR 识别填入本区输入框（草稿内存保留），点「让 AI 老师讲解」带对应提示词（阅读逐题定位/长难句拆主干/语法讲考点）跳转 AI 老师发送，不写入题库。测试：JS 语法通过，类型选择 chips 已清零，三模块入口齐全。iPhone 真机未验证。

## v40.38 大作文图表渲染
- 基线 v40.37。AI 出大作文题提示词新增【图表数据】结构化一节（标题/类型柱状图或饼图/系列/数据行，数值与题目文字一致）；前端解析后存入作文草稿 chart 字段（按人草稿持久化、切类型/身份不串），题目框下方渲染 SVG 图表：两年对比分组柱状图（数值标注+系列图例）、单年占比饼图（图例含百分比），深浅色自适应、窄屏自适应宽度。
- 旧题目兜底：无结构化数据时从题目文字解析「类别 年份 数值% → 数值%」渲染柱状图，或单列占比渲染饼图；解析不到不显示、不编造。
- 测试：JS 语法通过；node 模拟结构化解析（柱状/饼图）、SVG 渲染含数值、旧题文字兜底解析通过。iPhone 真机未验证。
- 按用户新规自动合并部署 main。

## v40.39 查词翻译一键清空
- 查词翻译输入框旁新增「✕ 清空」按钮：一键清输入、结果与错误，作废进行中的查询（dictSeq 递增防迟到结果回填），清空后自动聚焦输入框。
- 测试：JS 语法通过。iPhone 真机未验证。自动合并部署 main。

## v40.40 图表排版与大作文大纲规范
- 基线 v40.39。柱状图横轴类别标签按词换行（每行≤13字符、最多3行）、字号15→13，SVG 高度随标签行数自适应，解决 Community Service / Environmental Protection 等长标签重叠。
- 大作文严格按考研英语二大纲：出题提示词要求【题目】原样使用真题形式 Directions（describe the chart + give your comments、about 150 words、15 points），题目文字不再罗列数据（数据只在图表呈现）；图表标题为≤10词英文名词短语，3–4个类别、类别名≤3个词，占比每年份合计=100、趋势有升有降。解析层兜底：生成出图表时题目与要求强制替换为标准模板，AI 改写不生效。考研预设大作文题同步标准模板。
- 测试：JS 语法通过（2 script 块）；node 模拟长标签换行（Environmental/Protection 分行、无整行长标签）、标准 Directions 强制替换、题目不含数据、提示词大纲要素通过。iPhone 真机未验证。
- 按用户新规自动合并部署 main。

## v40.41 例句 AI 生成
- 基线 v40.40。背词详情例句/词组搭配改走 ai-proxy（DeepSeek）生成：常用日常场景、简单自然口语化例句+自然中文翻译+3个常用搭配，中文只用一个义项；结果缓存本机 localStorage（duo:aiExample:v1，上限3000），同词不重复请求，生成后自动刷新详情，标注「AI例句」。
- 生成中/失败回退本地模板；glossSegments 修复：按空格也拆分并去重，只取首义项（assault 例句中文不再是整串「攻击 袭击 袭击 攻击」）。
- 测试：JS 语法通过；node 模拟 glossSegments（assault→攻击/袭击去重）通过。iPhone 真机未验证。
- 按用户新规自动合并部署 main。

## v40.42 背词详情标签切换不跳回顶部
- 基线 v40.41。原因：点派生/词根/近义标签走 render() 整页重渲染，专注页内部滚动区随新 DOM 回到顶部（且 render 在专注模式强制 window.scrollTo(0,0)），每次点都跳回去。
- 修复：标签内容抽为 cardTabContentHtml(det)，detailHtml 记录当前词/人 cardDetailCtx；card-tab 处理只替换所在 .wc-panel 的 .wc-tabcontent 内容并切换按钮 on 状态，不 render 整页，页面与内部滚动位置原样保持；找不到面板时回退 keepScrollOnce+render。例句展开/词根展开同理改局部切换 class，不再整页重渲染。顶栏版本号同步 v40.42（render 内旧 v40.30 一并修正）。
- 测试：JS 语法通过（2 script 块）；node 模拟四标签内容生成（搭配/派生/词根/近义）通过。iPhone 真机未验证。
- 按用户新规自动合并部署 main。

## v40.43 拼写独立专注界面
- 基线 v40.42。原因：拼写选词/答题嵌在单词页长页面卡片里，每次点检查/下一词整页 render 后位置回弹往上跳。
- 修复：拼写改独立专注界面（与背单词/错词复习共用 vf 整屏固定布局，隐藏顶栏与五导航）：顶部返回+进度/对错固定，中间选词列表/中文音标/输入框/反馈内部滚动，底部开始/检查/下一词/成绩操作固定；选词、答题、反馈、成绩全程在独立界面，点下一词只换内容不滚页。返回退出保留进度，单词页拼写卡显示「继续拼写/继续选词拼写」入口；退出练习/完成才清状态。输入框聚焦 preventScroll。拼写判定、错词本、掌握级逻辑不变。
- 测试：JS 语法通过（2 script 块）；node 模拟 spellFocusHtml 选词/答题/反馈/成绩四状态通过。iPhone 真机未验证。
- 按用户新规自动合并部署 main。

## v40.44 拼写键盘跳动修复
- 基线 v40.43。原因：键盘弹起时全局 focusin 自动 scrollIntoView 居中把中文意思顶出屏幕，且拼写容器固定 100dvh 不随键盘缩小。
- 修复：spellInput 排除全局聚焦滚动；visualViewport resize/scroll 同步 --vv-h/--vv-top，拼写容器高度/偏移跟随可见区缩到键盘上方；键盘打开加 kb-open 紧凑布局（隐藏提示行、中文/音标/横线缩小、输入框贴底部操作上方）；答题区 sf-ask 不滚动、中文音标固定顶部。
- 测试：JS 语法通过（2 script 块）；node 模拟 syncVisualViewport 键盘开（508px+kb-open）/关（844px）通过。iPhone 真机未验证。
- 按用户新规自动合并部署 main。

## v40.45 拼写排版修复
- 基线 v40.44。原因：拼写答题中文显示整串多义项（如 acid 两行长释义），键盘弹起时把音标/发音按钮挤出 wordzone 并被输入框挡住。
- 修复：答题与反馈中文只显示首义项（pos + firstGloss）；wordzone 改 flex:none/overflow visible 不裁切，音标行 min-height 44px、发音按钮 44px 完整可见；键盘时隐藏字母数提示行、中文 24px、输入框固定间距紧凑重排。
- 测试：JS 语法通过（2 script 块）；node 模拟 firstGloss（acid 长释义→酸）通过。iPhone 真机未验证。
- 按用户新规自动合并部署 main。

## v40.46 拼写自动读词 + 点发音键盘不撤
- 基线 v40.45。拼写专注界面顶栏新增「自动发音 开/关」开关（与背单词/错词复习共用同一本地设置 duo:autoSpeak，默认关、不进同步）；开启后进入每词自动读单词：开始拼写、下一词、再拼一遍错的、继续拼写进入时均自动发音，反馈/成绩阶段不自动读。
- 点拼写发音按钮（答题/反馈）与自动发音开关时，pointerdown/mousedown 阻止默认失焦，拼写输入框保持焦点、键盘不撤下去；开关切换整页重渲染后把焦点还给拼写框。发音仍走原 speak()（单词有道真人录音优先、失败回退本地女声），判定/错词本/排期逻辑不变。
- 测试：JS 语法通过（2 script 块）；node 模拟 speakSpellAuto（开时读当前词、下一词读新词、关时不读、反馈/成绩不读）通过。iPhone 真机键盘不撤未测试（需真机点发音确认）。
- 按用户新规自动合并部署 main。

## v40.47 例句预生成 + 固定缓存双人同步
- 基线 v40.46。问题：AI 例句在打开详情时才现场生成，要等一会才显示；且只存本机，两人/换设备例句不一致、会变。
- 预生成：进入背词队列（resetQueue/preserveQueue/专注进入/下一词）和错词复习队列（开始复习/专注进入/下一词）时，后台把队列前方 24 个词分批（每批 10 个）串行走 ai-proxy 批量生成例句+搭配并缓存，详情打开直接显示；已缓存/生成中跳过，失败 60 秒冷却后可重试，不标记永久失败。预生成完成仅当当前详情正等该例句时才刷新，不后台刷屏。
- 固定同步：新增 state.aiExamples 双人共享字段，生成后写入并 saveSoon 同步；已有固定版不覆盖；合并时双人并集、同词冲突取最早生成的一份（同 ts 按例句字典序，两端结果一致），之后不再变化。旧本机缓存例句首次读到时迁移进共享缓存。normalize 清洗坏条目，上限 3000 条。
- 测试：JS 语法通过（2 script 块）；node 模拟预生成 24 词=3 批请求、全部缓存、重复预生成零新请求、固定版不被覆盖、本机旧例句迁移共享，通过；node 模拟 mergeStates 双人并集/最早胜出/合并顺序无关，通过。iPhone 真机预生成时延与双机同步未测试。
- 按用户新规自动合并部署 main。

## v40.48 拼写朗读条移位
- 基线 v40.47。问题：拼写自动读词/点发音时悬浮朗读条（fixed 底部）挡住字母数提示；键盘打开时字母数提示还被 CSS 隐藏。
- 修复：render 时给 body 加 spell-focus 类（拼写专注界面），朗读条改固定在顶部进度栏下方（键盘时上移贴紧），不再挡字母数/输入框；键盘打开时字母数提示保留可见（12px 紧凑）。朗读条暂停/重播/停止功能不变，其他界面位置不变。
- 测试：JS 语法通过（2 script 块）；CSS 类与切换点核对通过。iPhone 真机朗读条位置未测试。
- 按用户新规自动合并部署 main。

## v40.49 拼写范围选择
- 基线 v40.48。拼写选词新增范围选择「今日单词 / 以前单词 / 全部」（带各自词数，拼写卡与拼写专注选词界面都有，空范围也能切换）：今日=今天背过/复习过（原 todayWords）；以前=今天之前学过（introduced<今天）或以前复习过的错词，且排除今天已学的词，按最近学过在前；全部=今日+以前合并去重（今日在前）。
- 背完/复习完提示「去拼写练习」直达今日单词范围；选词勾选/全选/全不选/开始拼写/已选计数都按当前范围。拼写判定、错词本、排期、自动读词逻辑不变；范围只存内存不进同步。
- 测试：JS 语法通过（2 script 块）；node 模拟范围（今日/以前排除今日重叠与未学新词/全部去重合并）通过。iPhone 真机未测试。
- 按用户新规自动合并部署 main。

## v40.50 复习后拼写入口
- 基线 v40.49。错词复习完成后新增拼写入口「拼刚复习的词」：只拼今天刚复习过的错词（todayWords 中来源含错词复习，含已毕业移出的），不再混入今天背的新词；拼写范围新增「刚复习的」一档（有词时显示在今日/以前/全部之间），选词/全选/开始都按该范围。
- 复习后入口不受今日拼写提示关闭影响，每次复习完成都会出现；点「暂时不拼写」只关这一次，下次复习完成再出现。背完提示与判定/错词本/排期逻辑不变。
- 测试：JS 语法通过（2 script 块）；node 模拟刚复习范围（只含复习来源词）、今日提示已关时复习入口仍出现、关这一次后消失，通过。iPhone 真机未测试。
- 按用户新规自动合并部署 main。

## v40.51 每组个数可选
- 基线 v40.50。背单词卡、错词本卡、拼写卡与拼写选词界面各加「每组 10 个 / 20 个 / 30 个 / 全部」选择，三处各自独立、本地保存（duo:groupSize:*）不进同步，默认全部保持原行为。
- 背词：队列按每组截取，本组背完显示还剩个数与「背下一组」；复习：开始只取本组到期错词，练完显示「复习下一组（本组 X 个，还剩 Y 个到期）」；拼写：开始只拼本组，成绩页显示「拼下一组（还剩 X 个）」，重拼错词保留剩余组。改每组时当前背词/复习队列同步截短或补齐，不打断已答进度。判定、错词本、排期、自动读词逻辑不变。
- 测试：JS 语法通过（2 script 块）；node 模拟 sliceGroup（53 词按 10/20/全部截取、下一组剩余）通过。iPhone 真机未测试。
- 按用户新规自动合并部署 main。

## v40.52 例句预生成只备当前一类 + 课程中心 AI 按钮跳转
- 基线 v40.51。问题：v40.47 例句预生成每次进入背词/复习把背词队列与错词队列各前方 24 个一起预生成，一次最多 48 个词（约 5 批请求），DeepSeek token 一次烧掉后面几天的量。
- 修复：aiExPrefetchQueue(kind) 只预生成当前正在做的一类前方 10 个（背词 vocab / 错词复习 wrong 各自入口与下一词时调用，下一词滚动补齐到前方 10 个，已缓存跳过）；不在单词页（刚打开/导入/同步 resetQueue）不提前生成，没开始复习不预生成错词，拼写专注时不预生成；切换类别时丢弃尚未发出的旧类别排队项（已发出的不取消）。例句固定缓存双人同步、失败冷却逻辑不变。
- 追加：课程中心三个 AI 按钮（AI 英语老师/作文批改/翻译批改）点一下直接平滑滚到对应功能卡（aiTeacherCard/essayCard/trgCard，scroll-margin-top 88px 防顶栏遮挡）；此前只滚到页面顶部、功能卡在课程中心卡下方，看起来像没跳转。今日页 AI 快捷入口同走这三个处理，一并生效。
- 测试：JS 语法通过（2 script 块）；node 模拟预生成（背词只备 vocab 前10、下一词滚动到 v1–v10、未开始复习不备错词、开始复习只备 wrong 前10、复习中不备背词、不在单词页不备、切换类别丢弃旧排队项）通过；node 核对三按钮处理分别 scrollToCard 对应卡片 id 通过。iPhone 真机未测试。
- 按用户新规自动合并部署 main。

## v40.53 听力训练 / 口语角色扮演按钮跳转
- 基线 v40.52。问题：课程中心「听力训练」「口语角色扮演」按钮点后只滚到页面顶部，功能卡在课程中心卡下方，看起来像没跳转（与 v40.52 三个 AI 按钮同类问题）。
- 修复：听力卡加 id=listenCard、口语卡加 id=roleplayCard，scroll-margin-top 88px 防顶栏遮挡；course-sub 处理中 sub=listen/roleplay 时 render 后 scrollToCard 平滑滚到对应卡，课程目录等其他 sub 仍滚顶。本节总结「去口语角色扮演」同走 course-sub，一并生效。功能/数据/逻辑不变。
- 测试：见本轮交付说明（JS 语法、node 核对跳转目标）。iPhone 真机未测试。
- 按用户新规自动合并部署 main。

## v40.54 跟读录音回放听不清修复
- 基线 v40.53。问题：用户反馈跟读录音回放听不清楚。原因：录音用 getUserMedia({audio:true}) + MediaRecorder 默认参数，无自动增益、默认码率，回放 <audio> 音量上限为 1，录得小声回放就小声。
- 修复：① 采集约束开自动增益/降噪/回声消除、单声道、48kHz（参数不被支持时回退 {audio:true}，权限拒绝仍走原提示）；② 录制选高码率 192kbps（iOS mp4、Chrome opus，逐级回退）；③ 录完本地解码做音量归一化：按采样 99 分位峰值放大到接近满格（上限 16 倍）、80Hz 高通去低频轰鸣、软限幅防爆音，编码 WAV 回放，解码失败回退原录音；回放标签标注「已自动调大音量」；④ 录音时显示实时音量条，太小/太大当场提示手机距离；面板提示离嘴 20–30cm。录音仍只存内存、不上传、不同步，其他功能/数据/逻辑不变。
- 测试：JS 语法通过（2 script 块）；node 模拟 WAV 编码（小声 0.05 放大 10 倍峰值 0.49、正常音量归一化峰值 0.91、大声软限幅峰值 ≤1.0 不溢出、30Hz 低频轰鸣被高通衰减、RIFF 头正确）、MediaRecorder 参数逐级回退（192kbps 不支持时回退同格式默认码率）通过。iPhone 真机录音听感未测试。
- 按用户新规自动合并部署 main。

## v40.55 三处重复计费修复（TTS 持久缓存 / 音节共享 / 查词缓存）
- 基线 v40.54。问题：用户确认三处重复花钱都要修——①句子发音 TTS 缓存只存内存（上限 60 条），刷新即失效，重听整课全部重新请求计费；②音节拆分缓存只存各自手机，同一本词书两人各补一遍；③课程中心查词/翻译无缓存，同词查两次花两次。
- 修复①：TTS 音频 blob 另存本机 IndexedDB（duo-tts-cache，上限 200 条/约 60MB，按最近使用淘汰，命中更新使用时间）；刷新/重开后听过的句子直接读本机缓存不请求。IndexedDB 不可用/卡住（2 秒超时）自动回退原内存缓存+网络，发音不受影响。内存缓存上限 60 条不变，音色区分不变。
- 修复②：新增 state.syllableAi 双人共享同步缓存（{v,ts}，合并双人并集、同词最早生成者胜出固定不覆盖，normalize 清洗坏条目、上限 8000 条）；旧本机 localStorage 音节首次读到迁移进共享（ts=1）；排队期间对方已同步补过的词，批次执行前过滤不再重复调用；本机缓存保留作兜底。
- 修复③：新增 state.dictCache 双人共享同步缓存（合并/清洗/上限 1000 条同上）；AI 查词/翻译结果写入固定缓存，键规范化（单词小写、句子合并空白），再查直接读缓存（徽标显示「AI缓存」）并照常发音，不再重复调用；本地词库命中仍优先且不写缓存。
- 测试：JS 语法通过（2 script 块）；node 模拟 TTS（首次请求 1 次、清内存模拟刷新后读 IndexedDB 零新请求、换音色单独请求）、音节（旧本机迁移共享、共享命中、坏值拒绝）、查词（存后命中、大小写/空白规范化、不覆盖固定版）、合并（双人并集/最早胜出/合并顺序无关）、normalize 清洗坏条目，通过。iPhone 真机 IndexedDB 持久与双机同步未测试。
- 按用户新规自动合并部署 main。

## v40.56 作文/翻译同稿防重复批改
- 基线 v40.55。问题：作文/翻译稿子一个字没改点「重新批改」，会把整套批改规则加全文重新发一遍、重新计费；预设题作文/翻译批改同样没有防重复。
- 修复：四处批改入口（essayGrade/trgGrade/aiCorrect/aiTranslate）加同稿拦截——与已有批改结果内容一模一样（作文比类型+题目+要求+正文，翻译比类型+原文+译文，预设题比提交文本；空白差异不算改稿）时不发 AI 请求，弹窗提示已有结果就在下方、改过再批；点「仍要重新批改」二次确认才强制重批（force），点「查看已有结果」关弹窗。内容有任何改动照常批改。批改规则/记录/同步逻辑不变，不改后端。
- 测试：JS 语法通过（2 script 块）；node 模拟同稿拦截零 AI 调用、改稿/改题目放行、二次确认 force 放行、无已有结果放行，通过。iPhone 真机弹窗与真机 AI 批改未测试。
- 按用户新规自动合并部署 main。

## v40.57 全站滑动防跳防回弹
- 基线 v40.56。问题：用户反馈学课程日常交流时滑动会跳一下，要求扩大优化所有需滑动处、防跳动回弹。原因：同步完成/轮询伙伴数据/学习计时保存等后台刷新走整页 render() 重建 DOM，哪怕内容没变也照样替换，滑动中途触发就打断惯性、跳一截；锚点只对齐最近的带 id 祖先（常是整张大卡），卡内高度变化仍跳；横幅出现/消失把整页推走；内层滚动区（横向标签条、拼写选词列表、专注页/详情内层）重渲染后位置归零；iPhone 地址栏收放连续触发 visualViewport 事件写 CSS 变量，键盘开着时还反复把拼写内层滚回顶部。
- 修复：① render 生成 HTML 与上次完全相同时跳过 DOM 替换（滚动/输入/录音播放/展开状态原样保留）；② 后台刷新改走 renderBg（doSave 完成/失败、pollRemote 有变化、口语计时结束、例句预生成刷新、音节补充完成），滑动或惯性滚动中排队、停稳约 240ms 后合并渲染一次，用户点按 render 不受影响，专注界面不延迟；③ 精确锚点：记视口内元素在 #app 中的结构路径+签名，重渲染后找回同一元素对齐，失败回退 id 锚点/原滚动位置；④ 内层滚动保留：横向标签条与拼写选词列表任何 render 保留，专注页/单词详情内层后台刷新时保留、切词照常回顶；⑤ 横幅内容没变不碰 DOM，变化时滑动中延迟更新、停稳后按高度差补偿滚动；⑥ CSS 关滚动锚定与页面橡皮筋回弹/滚动链，顶栏文字不换行防高度变化，内层区 overscroll contain；⑦ visualViewport 值没变不写变量，拼写内层回顶只在键盘刚弹起时做一次；导航没变不重建。功能/数据/同步逻辑不变，未改后端。
- 测试：JS 语法通过（2 script 块）；node 模拟 20 项通过（滑动中后台渲染延迟且合并、惯性滚动持续延迟、停稳后只渲染一次、横幅相同跳过/滑动中延迟、锚点路径重建后找回同一元素、后台入口已切换、CSS 与版本核对）。iPhone 真机滑动手感未测试。
- 按用户新规自动合并部署 main。

## v40.58 课程听力答案对不上修复
- 基线 v40.57。问题：用户反馈课程听力有些答案对不上。全面核查 18 节课听力：每节 3 道理解题（共 54 题）答案与基础对话逐题核对本身无误；另 3 道自动生成「听句选意思」（共 54 题）选项无重复、答案为原句中文，无误；独立听力训练 5 组 12 道理解题、15 个填空（填空词均在对应原句中）无误。
- 原因：理解题音频此前只播对话截取的 4 句（第 i 题播第 i*3 句起 4 句），部分题答案所在句不在所播片段内（如「时间、天气与计划」Q1 答案 at three 在第 5 句、只播前 4 句；「吃喝与健康生活」Q3、「喜好、观点与理由」Q3 同类），听到内容里没有答案信息，看起来答案对不上。
- 修复：enrichLesson 中理解题音频改为本节完整基础对话 10 句（题目均出自基础对话），答案信息一定在所听内容里；三题同一段音频，TTS 缓存只生成一次、不增加重复计费。题目/选项/答案/解析/成绩逻辑不变，未改后端。
- 测试：JS 语法通过（2 script 块）；node 核查 18 节 108 题（54 理解+54 听句选意思）答案下标合法、选项无重复、音频含完整基础对话，通过；独立听力 5 组 12 题+15 填空核查通过。iPhone 真机听感未测试。
- 按用户新规自动合并部署 main。

## v40.59 拼写/背词/复习分组退出重进进度保留
- 基线 v40.58。问题：用户反馈拼写 20 个一组，拼完一组退出再进又从头开始拼。全查同类：拼写点「完成/退出」清掉 spellQuiz 及剩余组（remain），重进选词全选重拼；复习点「先停一下」清队列，重开按到期列表重排，已判「忘记了」（到期日=今天）的词会重复进新组；背词队列只存内存，刷新后本组顺序/已答状态丢失（已答词虽因排期不重现，但本组进度计数与当前词判分状态丢，当前词可能重复判分）。另发现顶栏版本号 render 时写死 v40.57，与页头 v40.58 不一致，一并改 v40.59。
- 修复：三处分组进度存本机 localStorage（duo:progress:v1:房间:人:类型:日期隔离，不进同步、双人不串、跨日自动失效），每次 render 落盘。拼写存整组/剩余组/下标/阶段/成绩/草稿，退出保留，拼完一组退出后卡片显示「拼下一组（还剩 N 个）」，全部拼完点完成才清；「重新选词」为明确重开才清。复习存队列/已练数/本轮再练/当前判分，停下保留，重开先接本组，卡片显示「继续复习本组（done/total）」，组练完才清。背词存队列/已背数/本轮重现/当前四选一判分状态，刷新/切视角回来接上次，背下一组/改每日量/清空词库才强制重排。改每组个数时拼写超出部分移入剩余组不丢词。判定/排期/错词本/同步逻辑不变，未改后端。
- 测试：JS 语法通过（2 script 块）；node 模拟拼写拼完一组（20+剩余15）退出恢复、拼写中途下标/草稿恢复、复习已判忘记停下恢复同队列与判分、背词当前词已答恢复不重复判分、伙伴视角不恢复本人进度，通过。iPhone 真机退出重进未测试。
- 按用户新规自动合并部署 main。

## v40.60 拼写自动发音有些词不读修复 + 全查自动发音入口 + AI 口语总结防重复
- 基线 v40.59。问题：用户反馈有些单词拼写时开了自动发音却不会读出来，要求顺便检查其他自动发音。原因：单词先走有道真人录音，个别词音频加载失败/加载了却不播/极短无声文件时，此前回退本地女声——iPhone 上常无合格女声（尤其英式），回退等于静默；且看门狗此前 readyState>=2 就不回退，加载成功但不播的词一直没声音。
- 修复：有道音频失败/2.5 秒未开始播（不再看 readyState）/极短无声（duration<0.12）/播完却从未开始，一律回退在线 TTS（有本机缓存、失败再回退本地女声），保证出声；被新点读取代的旧请求不回退抢声。手动点读、点词查义、课程单词同走 speakWordAudio，一并生效。
- 全查其他自动发音入口一并修：拼写调语速此前误读背词队列的词，改读当前拼写词并还焦点；接上未拼完的组（拼写入口/练习模式进拼写）自动读当前词；继续背单词、继续错词复习进入时自动读当前词（已答/已判分不读）。背词下一词/下一组、复习开始/下一词、拼写开始/下一词/下一组/重拼错词/开关开启读当前词，原有逻辑核对无误。
- 追加 AI 口语总结防重复：已有总结且对话无新内容时再点结束，直接滚到已有总结并提示，不再整套重发重新计费，按钮改「查看练习总结」；继续聊会清掉旧总结，结束时照常重新生成。记录/同步逻辑不变，未改后端。
- 测试：JS 语法通过（2 script 块）；node 模拟有道音频卡住/报错/无声播完回退在线 TTS、正常播放不回退、被取代不回退，通过；静态核对各自动发音入口与总结防重复，通过。iPhone 真机听感未测试。
- 按用户新规自动合并部署 main。

## v40.61 同步流量优化（轮询先 check，不拉整包）
- 基线：main v40.60（80e7283）、muse-review d8a4e50，GitHub 核对一致。背景：Supabase 免费额度 Egress 本周期已用 9.28/5GB，1月29日后项目可能受限。原因：前端每10秒轮询 sync-proxy 拉整包约1.57MB，且每次保存 pull→push→pull 回读两次整包。
- 前端修改（index.html）：新增 checkRemote 轻量检查（op:"check" 只回 updated_at）；轮询先 check，版本与本地已知一致就不拉整包（本地有新数据则直接推）；版本变了才 pull 合并。保存时先 check，云端版本未变跳过保存前整包 pull 直接 push；push 带回 updated_at 时用 check 回读校验，版本仍是自己刚推的就跳过整包回读，版本变了（对方写过）才整包回读合并。回读合并结果落到本地 state（防 remoteUpdatedAt 已更新而本地缺对方数据）。切房间清 remoteUpdatedAt/lastCheckAt。页面不可见不轮询逻辑保留，轮询间隔仍10秒（check 只有几十字节）。
- 向后兼容：旧版 sync-proxy 不认识 check 返回400时，前端捕获后回退原整包 pull 流程；后端若把 check 当 pull 返回整包，前端直接当 pull 处理。前端先上线、后端后部署也不会断同步，只是部署后端前流量不降。房间码1225、数据结构、合并规则、其他功能不变；整包无CAS已知风险不扩大（并发覆盖仍由回读/轮询合并补回）。
- 后端：新版 sync-proxy 代码已准备在 workspace/goals/goal-3/files/sync-proxy-edge-function-v461.ts（新增 check 只查 updated_at 列、push 返回 updated_at、pull 不变、SUPABASE_SERVICE_ROLE_KEY 写法不变），待主代理部署到 Supabase english-duo-sg。旧副本与前端调用字段（op/pull/push/data/updated_at）核对一致；线上函数源码未直接读取，不确定项：线上是否与旧副本逐字一致，部署时以新版整体替换为准。
- 测试：JS 语法通过（2 script 块，node --check）；node 模拟5项通过：check一致只发check不拉整包、check不一致才pull并合并、旧后端check400回退pull、保存check→push→check全程无整包pull、对方窗口内覆盖时回读pull合并且对方数据落本地。iPhone 真机、双机同步、后端部署后实际 Egress 降幅未测试。
- 预计流量：轮询整包（约1.57MB/10秒/台）降为几十字节 check；保存两次整包回读降为 check。无数据变化时同步流量降幅约99%以上；有变化时仍按需拉整包一次。
- 按用户新规自动合并部署 main。

## v40.62 首屏加载性能优化（数据拆分 + JS/CSS 外抽 + 站点基础文件）
- 基线：main v40.61（ccddb376）、muse-review 32a425f，GitHub 核对一致。用户转来完整指令执行；robots 按私用定位选不收录（Disallow: /），两人私用、不公开推广。
- 第1步数据拆分：WEEKS、WORD_PACKS、WEEK1_LESSONS、WEEK_LESSONS、COURSE_EXTRA、WORD_DETAIL、LISTEN_SETS、ROLEPLAYS、EXAM_GRAMMAR 共 9 个变量拆到 data/*.json，用到时 fetch('data/xxx.json?v=462')，Promise 缓存防重复请求，加载中显示「加载中…」占位。GRAMMAR_RULES 未拆：它是正则数组（15 条、约1KB），JSON 无法表达正则，硬拆会改变行为。首屏连击/今日任务不依赖 JSON；首页用到的词包与课程启动后并行加载、到达后重渲染补齐（今日课程名加载前显示「加载中…」、每日新词池为空时返回空不报错）；课程页进入时加载全部课程数据并显示占位，计划页 12 周表、记录统计、单词页词详情分别触发加载。数据到达后清 DAILY_POOL/COURSE_WORD_INDEX/_packSets 缓存并重建 PHONETIC_LOOKUP，专注界面（拼写/背词/复习）中不重渲染打断。同步机制（sync-proxy check）、业务逻辑、localStorage/云端数据结构、房间码1225 未动。
- 第2步外抽：内联 style 抽 app.css?v=462 用 link 引入，防主题闪烁小内联脚本保留在最前；大 script 抽 app.js?v=462 用 defer 引入，#app/#toast 等 DOM 依赖顺序不变。页面无 onclick 内联事件（data-act 委托），全局函数保持全局、未模块化。所有 ?v= 统一 462，相对路径。
- 第3步基础文件：robots.txt（User-agent: * / Disallow: /，不收录）；manifest.json（name/short_name 学习的小屋、theme_color #0e7a5f、background_color #14171c、display standalone、start_url ./、192/512 PNG 图标）；图标由现有 favicon 图案导出 192/512 PNG 内嵌 manifest（data URI，GitHub 连接器快照推送不支持二进制文件，实测 PNG 直推被拒、单文件接口存为文本已删除），另附 icons/icon.svg 供 apple-touch-icon 引用；head 加 manifest link、apple-touch-icon、meta description、og:title/description/type。无 CDN/外部字体/第三方库。
- 大小：index.html 1,133,321 → 3,947 字节；app.js 836,400；app.css 77,190；data/*.json 合计 227,962；首屏 index+app.js+app.css gzip 约 1,753+280,424+18,131 ≈ 300KB（原 index.html gzip 380,571），且 app.js/app.css/JSON 可独立缓存，二次打开首屏只下 index.html。
- 测试：JSON 与原变量 deep-equal 逐项通过（9/9，含非 JSON 值扫描为 0）；node --check app.js 通过；node 沙箱模拟启动只 fetch 首页 3 个 JSON、课程页未加载显示占位、加载后 WEEKS=12/课程18节/每日新词20/词池337/音标查询/课程页与计划页渲染正常、Promise 缓存去重、单词页触发 WORD_DETAIL 加载（63 条）、今日页与记录页渲染正常，通过。iPhone 真机未测试。
- 按用户新规自动合并部署 main。

## v40.63 同步链路速度与稳定性（2026-12-31）
- 基线：main v40.62（05c62da）、muse-review 05491f8，GitHub 核对一致。只做指令第1~3步；第4步 check+push 合并 op 未做（后端 sync-proxy 本轮未改，风险评估后单独决定）。
- 第1步减少保存请求：push 成功后不再立即 check/回读校验，pushRemote 已记录 remoteUpdatedAt 并推进 syncedVersion 直接结束；preCheck 保留防覆盖对方。正常保存请求数改前 3 个（preCheck+push+push后check，版本不一致时再加 pull 回读、冲突每轮再加 2 个）→ 改后 2 个（preCheck+push）。push 窗口内对方写过时，轮询 check 发现 updated_at 不一致走 pull→合并→回推，ts 合并/墓碑/按人隔离规则不变。
- 第2步调优：syncCall 超时 20s→8s；失败重试固定 8s→指数退避 8→16→32→60s 上限（403 房间码不对不自动重试）；online、visibilitychange 回可见、手动立即同步重置退避并立即重试；轮询 10s→25s 一次 check（pollRemote 默认最小间隔 20s），document.hidden 暂停、切回立即 check；首次进入房间 check+pull 不变。
- 第3步提示：saveSoon 300ms 防抖保留；「同步中…」只在用户主动操作时显示，后台轮询/check、缓存迁移、音节/查词共享缓存、学习时长记账静默保存不闪；真正失败才显示「离线待同步」和 banner。push 失败 dirty 保留、不误报已同步。
- 未动：localStorage/duo:state:* 格式、合并规则、业务逻辑、房间码1225、后端 sync-proxy。所有 ?v= 统一 463，版本标注 v40.63。
- 测试：node --check app.js 通过；node 模拟抽取同步函数实测 7 项通过——正常保存只 preCheck+push 两请求且 push 后无 check、轮询版本不一致走 pull 合并且不闪同步中、push 失败 dirty 保留+离线提示、退避序列 8/16/32/60/60 与重置、syncCall 超时延时 8000ms、hidden 暂停轮询/回可见立即 check、静默 saveSoon 不闪/用户 saveSoon 显示同步中。iPhone 真机、双机同步未测试。
- 按用户新规自动合并部署 main。

## v40.64 同步 op 合并（正常保存 1 请求）+ sync-proxy 计时日志
- 基线：main v40.63（86e9f275）、muse-review 4e9d190，GitHub 核对一致。事实澄清：项目 english-duo-sg 数据库在新加坡 ap-southeast-1；x-sb-edge-region ap-northeast-1 是 Edge Function 边缘执行区域（东京），两者不矛盾，不建议换机房。
- 前端（app.js/index.html）：push 带 known_updated_at=remoteUpdatedAt；收到 conflict 时 mergeStates 合并云端数据、带新 known 再 push，最多重试 2 轮；ok 推进 syncedVersion、记录 remoteUpdatedAt 结束。preCheck 只在首次进入房间/无 remoteUpdatedAt 时保留，正常保存不再 preCheck。正常保存请求数改前 2 个（preCheck+push）→ 改后 1 个（push）。合并规则 ts/墓碑/按人隔离、数据格式、房间码1225 不变；push 失败 dirty 保留。旧后端忽略 known_updated_at 照常写入，前端先上线不坏，但请求数要等后端部署后才真正降到 1。所有 ?v= 统一 464，版本标注 v40.64。
- 后端：新版 sync-proxy 代码在 workspace/goals/goal-3/files/sync-proxy-edge-function-v464.ts，待主代理浏览器部署。push 先只查 updated_at 列比对：与 known 相同或没带 known（旧客户端）直接写入返回 {ok:true,updated_at}；不一致不写入、再查完整 data 返回 {conflict:true,data,updated_at}。正常路径不查 data 列（避免整包读耗 Egress）；代价是 push 正常路径 2 次数据库往返（查 updated_at+写入），冲突再多 1 次查 data。check 一次往返只查 updated_at，pull 一次往返；无 Supabase 客户端初始化（直接 fetch REST），verify_jwt 保持关闭。加 console.log 计时（op/parse/query/write/total ms，不记录 data/房间码/密钥），各阶段真实耗时待部署后看 Supabase 函数日志确认。
- 测试：node --check app.js 通过；前端 node 模拟 7 项通过——正常保存只 1 个 push 无 preCheck 且带 known、syncedVersion/remoteUpdatedAt 推进、conflict 合并带新 known 再推、conflict 最多重试 2 轮后抛错且 dirty 保留、首次无 remoteUpdatedAt 走 preCheck+pull+push、旧后端忽略 known 兼容、push 失败 dirty 保留不误报已同步。后端 node 模拟 5 项通过——known 相同写入、known 不一致 conflict 不写入并返回 data、没带 known 直接写（1 次往返）、check 只查 updated_at、错房间码 403 不查库。iPhone 真机、双机同步、后端部署后真实耗时与请求数未测试。
- 按用户新规自动合并部署 main（前端）；后端由主代理随后部署。

## v40.65 sync-proxy 条件写入（后端往返 2→1）
- 基线：main v40.64（e4f9f88）、muse-review 091402a，GitHub 核对一致。背景实测：check 计时 parse 约0-1ms、query 1.05-1.69s，慢在边缘函数到数据库往返；v40.64 push 正常路径 2 次 DB 往返（查 updated_at+写入）。
- 前端：只改版本号标注与所有 ?v= 到 465，业务/同步前端逻辑未改。
- 后端：新版 sync-proxy 代码在 workspace/goals/goal-3/files/sync-proxy-edge-function-v465.ts，待主代理浏览器部署。push 带 known_updated_at 时单次条件写入 PATCH duo_state?room=eq.<room>&updated_at=eq.<known>&select=updated_at，Prefer: return=representation（只回 updated_at 列不带整包 data），body {data,updated_at:新时间}；返回 1 行 {ok:true,updated_at:新}，0 行冲突再查 data,updated_at 返回 {conflict:true,data,updated_at}（冲突路径 2 次往返）。没带 known（旧客户端，含 null/空）原 upsert POST 一次往返。check/pull 不变各 1 次往返。计时日志保留 op/parse/query/write/total（条件写入计 write、冲突查 data 计 query），不记 data/房间码/密钥。known 原样透传 URL 编码，DB 格式与前端 ISO 格式由 PostgREST 按 timestamptz 解析。房间码403、数据格式400、verify_jwt 关闭、合并规则/数据格式/房间码1225 不变。数据库新加坡 ap-southeast-1、边缘执行区域东京 ap-northeast-1 不矛盾。
- 后端往返：正常 push 改前 2 次（查+写）→ 改后 1 次（条件 PATCH）；冲突 2 次；check/pull 1 次不变。
- 测试：node --check app.js 通过；后端 node 模拟 10 项通过——known 匹配单次 PATCH 成功且带条件/select/representation、known 不匹配 PATCH 空后查 data conflict、DB 格式与 ISO 格式时间戳原样编码透传、没带 known upsert 一次、known null 按没带、check 只查 updated_at 一次、pull 一次、错房间 403 不查库、数据格式 400 不查库。iPhone 真机、真实 DB 条件写入未测试（部署后主代理用 check 计时验证，不拿真实数据做 push 测试）。
- 按用户新规自动合并部署 main（前端）；后端由主代理随后部署。

## v40.66 同步超时按 op 分档（2027-01-01）
- 基线：main ed38584 / muse-review fdb15de（v40.65），已核对 GitHub。
- 问题：用户截图 v40.65 离线待同步，AbortError 请求超过8秒；服务器 check 实测正常。v40.63 统一8秒超时误杀 pull/push 整包（约1.57MB）传输。
- 修改（app.js/index.html）：syncCall 超时分档 check/未知op 8秒、pull/push 25秒；AbortError 携带 timeoutSec，describeSyncError 文案写实际秒数不再写死8秒。版本号 v40.66，?v=466 统一。
- 同类核查：ai-proxy 60秒、ocr-proxy 120秒、tts-proxy 20秒，均未被8秒误杀，无需改。data/*.json fetch 无超时（静态文件，不在本轮范围）。
- 未动：退避重试、轮询25秒、后台不闪同步中、合并规则、数据格式、房间码、后端。
- 测试：node --check 通过；模拟 check=8000ms/pull=25000ms/push=25000ms/未知=8000ms，超时文案分别显示8秒/25秒，通过。iPhone真机未测试。
- v40.66 追加（同轮）：详情页底部四标签（词组搭配/派生/词根/近义）固定。原因各标签内容高度不同（3行/4行/词根/空态）推动标签栏。app.css 末尾覆盖：.wc-panel flex列、.wc-tabcontent 定高116px内部滚动 overscroll contain、.wc-tabs flex none；切换只换内容区，标签栏位置不变。背词/复习共用 detailHtml 同类一并生效；专注布局/键盘未动。测试：CSS规则核查+detailHtml调用点核查（背词/复习4处），真机未测试。

## v40.67 课程句型例句加中文（2027-01-01）
- 基线：main v40.66（15791e5）、muse-review 746d12f，GitHub 核对一致。
- 范围统计：日常18节句型卡共144个模板、288条例句（data/course-extra.json patterns 数组 [模板,模板中文,例句1,例句2]）此前无例句中文；同类核查课程对话、整句跟读、语法例句、听力、考研语法例句均已有中文，未动。另发现角色扮演反馈「更自然的说法」32句（data/roleplays.json steps.natural）无中文，一并补 naturalZh。
- 修改：course-extra patterns 扩展为 [模板,模板中文,例句1,例句2,例句1中文,例句2中文] 静态补齐288条（非AI现场生成，无token/等待）；app.js enrichLesson 读 p[4]/p[5] 为 exampleZh，旧缓存无字段时为空不报错；句型卡例句下方加 .zh 中文小字（与整句跟读/对话现有样式一致）。角色扮演反馈自然句下方同样加中文。版本号 v40.67，?v=467 统一。
- 未动：业务逻辑、同步、云端数据结构、房间码1225。
- 测试：node --check app.js 通过；覆盖率例句中文288/288、角色扮演32/32；抽查翻译（Are you free this Saturday afternoon?→你这周六下午有空吗？等）准确；渲染代码核查 exampleZh 注入 .zh span。iPhone真机未测试。
- 按用户新规自动合并部署 main。

## v40.68 听力写完查看原文（2027-01-01）
- 基线：main v40.67（9cbe386）、muse-review 3110b3b，GitHub 核对一致。用户原话：听力练习能加一个写完查看原文吗。
- 覆盖入口：①课程每节听力分区（18节，答完该节全部听力题后）；②独立听力训练5组（填空+听写+理解测试全部做完后）。两处统一 transcriptHtml：未做完显示禁用按钮「查看原文（做完可看）」+进度提示，不渲染原文防偷看；做完显示「查看原文」可展开/收起，逐句英文+中文（数据已有中文，无中文不编造）。展开状态只存界面变量 transcriptOpen 不进同步；重做（课程 quiz-reset / 独立 rec-reset）清展开状态且完成判定失效，原文重新隐藏。
- 与字幕区分：独立听力英文字幕/中文翻译开关是播放时逐句显隐（原逻辑未动），查看原文是做完后整段复盘，不受字幕开关影响。AI原创听力材料标注保留。
- 未动：答题/播放/判分逻辑、同步、数据结构、房间码1225。版本号 v40.68，?v=468 统一。
- 测试：node --check app.js 通过；node 模拟 transcriptHtml 4项通过——未完成禁用且原文不泄露、完成默认收起、展开显示逐句英文+中文、重做（done=false）即使展开标记残留也不显示原文。iPhone真机未测试。
- 按用户新规自动合并部署 main。

## v40.69 日常课程第二周起只有一天修复（2027-01-02）
- 基线：main v40.68（037041b）、muse-review 88e55d3，GitHub 核对一致。用户报：日常英语课程从第二周开始都只有一天的内容。
- 根因：不是渲染丢数据，是数据设计+界面没讲清。18节课结构为第一周7天各1节（data/week1-lessons.json 7节）+第2–12周每周1节完整课（data/week-lessons.json 11节），配合 DAY_FOCUS 七天练法轮换（新句型/听力/对话/词汇/复述/实战/周测）。但课程目录 flatLessons 每周只列那1节、七天安排只藏在课内目标分区，计划页12周表只显示主题，所以第二周起看起来只有一天。
- 修改（app.js/index.html）：①课程目录第2–12周在完整课行下展开「本周7天安排」7行（第X天·练法+目标，今天标徽标），每行 course-open 带 week/day 可点进本周课程定位当天练法；目录说明同步讲清排法。②计划页12周表每行加安排：第一周7节标题串联，第2–12周「本周完整课《标题》·7天练法：…」，并加载 WEEK1/WEEK_LESSONS 数据。③课程详情页头显示第X天·练法名；目标分区7天练法徽标区分「今天/当前查看」，按钮改「看这一天」。④计划页看课程跳本周时定位到今天（原固定第1天）。
- 排课结果：12周每周7天可见可进；新课仍18节不编造，第一周每天新课，第二周起同一节完整课按七天练法轮换。课程ID/进度键 lessonKeyOf 不变（w{week}d1），用户进度打卡不丢。
- 未动：同步、云端数据结构、房间码1225、今日课程入口逻辑。
- 测试：node --check app.js 通过；统计修复前目录行数/周 [7,1×11]、修复后每天行 [7×12]，数据 weeks12/week1 7/week-lessons 11 核对；代码核查 course-open 带 day、详情页头练法名、计划页安排串。iPhone真机未测试。
- 按用户新规自动合并部署 main。

## v40.70 日常课程84天日课重做（2027-01-02）
- 基线：main v40.69（046e86b）、muse-review b652236，GitHub 核对一致。用户确认新计划：12周每天一节新课共84天，每周一主题拆7天子主题，第7天实战+周测，每天约45–60分钟、保底句型+对话。
- 排课：W1自我介绍与日常 W2家庭朋友与喜好 W3学校与时间 W4购物 W5餐厅 W6出行问路 W7酒店旅行 W8天气健康 W9电话与社交 W10工作学习 W11观点感受 W12综合实战与复盘；每周7天标题见 data/daily-w01..w12.json。
- 内容：新增66节同构日课（每节8核心词/6句型/10句对话/3听力/语法4要点+2例句/口语基础进阶/小测4题，extra 16词/8句型模板各2例句带中文/8句对话/3易错），静态写好非AI现场生成；旧18节复用映射到对应主题日。合计84节：核心词672、句型504、对话840句、听力252题、小测336题、extra句型672、例句中文1344/1344。
- 数据按周拆 data/daily-w01.json(55244) w02(53353) w03(59863) w04(55962) w05(50485) w06(50544) w07(53862) w08(50649) w09(62507) w10(63086) w11(59032) w12(57863)，每项{lesson,extra}；首页只加载本周，课程/计划/记录/单词页按需加载全部。weeks.json主题/canDo/阶段同步新计划（17646字节）。旧 week1-lessons/week-lessons/course-extra 文件保留未删（不再引用）。
- 进度映射（normalize内一次性迁移，course84标记防重复，旧键保留）：家人w0d3→w1d1、点餐w0d4→w4d1、购物w0d5→w3d1、问路w0d6→w5d1、时间w1d1→w2d1、吃喝健康w2d1→w7d1、过去w3d1→w1d6、工作w4d1→w9d1、观点w5d1→w10d1、求助w7d1→w8d1、描述w8d1→w10d2、故事w9d1→w11d1、社会w10d1→w8d2、总复习w11d1→w11d7；自我介绍w0d1/作息w0d2/周测w0d7/旅行w6d1同键原地。lessonKeyOf统一w{week}d{day}，flatLessons 84节，统计跳过旧源键防重复错位。两人记录分别迁移不清零。
- 界面：目录84天每天一行、计划页每周列7天标题、今日课程按coursePosition定位当天日课、听力查看原文与句型例句中文沿用。版本号v40.70，?v=470统一。
- 未动：同步机制、云端结构（仅新增course84标记字段随state合并取max）、房间码1225、考研区。
- 测试：node --check app.js通过；数据校验84节各模块数量/字段/选项不重复/答案下标/extra单词单字/例句中文覆盖0错误；迁移模拟14条映射+同键保留通过；flatLessons 84唯一键通过。iPhone真机、双机同步、两人刷新新版后进度显示未测试（旧版设备仍写旧键，两人需都刷新v40.70）。
- 按用户新规自动合并部署 main。

## v40.71 iPhone Safari 首屏空白紧急修复（2027-01-02）
- 基线：main v40.70（09ca66c）、muse-review 0396270。用户截图：v40.70 浅色顶栏正常，下方整页空白无底部导航，每次进去卡住显示不出来（iPhone 浏览器）。
- 根因（已复现）：v40.70 在 init 之前执行 loadDataAll([...,dailyDataName(coursePosition().week)])，coursePosition 读 state.startDate，而 state 此时为 null，抛 TypeError 后整个脚本中断，init/render 从未执行，只剩 index.html 静态顶栏。旧版 app.js 在 DOM stub harness 中四种场景全部抛 "Cannot read properties of null (reading 'startDate')"。
- 修复（app.js/index.html）：①coursePosition 对 state 未就绪做空守卫；②预加载移到 init 渲染之后，首屏先用本地数据渲染，数据/同步后台加载不阻塞；③init 包 try/catch，异常显示兜底卡+重新加载，本地数据不动；④render 的 view 生成包 try/catch，渲染异常显示兜底卡+重新加载而非空白，并置 window.__duoBooted；⑤index.html #app/#nav 静态骨架（正在打开/加载中），12 秒看门狗：脚本慢/失败/被缓存旧版时显示「打开得有点慢」+重新加载；⑥loadData 加 15 秒超时（AbortController）与失败标记，dataLoadingHtml 失败时显示「重新加载」按钮（retry-data 重拉未加载数据），计划页加载占位同步改用该组件；课程/计划等按需加载全部84天失败不再无限加载中。版本号 v40.71，?v=471 统一。
- 未动：用户数据（不清 localStorage/云端）、房间码1225、同步协议、课程内容、考研区。
- 测试：node --check app.js 通过；DOM stub harness 新版四场景均渲染——已登录+数据/同步挂起（首页8858字符+导航）、已登录+数据/同步失败（同上，且 dataLoadingHtml 含 retry-data 重试入口）、未登录（引导弹窗，booted）、本地缓存损坏（首页正常渲染）；旧版同 harness 四场景全部抛错空白，根因对照成立。iPhone 真机未测试，请用户真机确认；双机同步未测试。
- 按用户新规自动合并部署 main。
