"use strict";

/* v40.62 首屏性能：大块课程/词库数据拆到 data/*.json，用到时才 fetch，Promise 缓存防重复请求。
   首屏（连击/今日任务）不依赖这些 JSON；首页用到的词包与课程在启动后并行加载、到达后重渲染补齐，
   课程/听力/角色扮演/考研语法/记录统计进入时加载并显示 loading 占位。 */
var DATA_FILES={WEEKS:"weeks",WORD_PACKS:"word-packs",WORD_DETAIL:"word-detail",LISTEN_SETS:"listen-sets",ROLEPLAYS:"roleplays",EXAM_GRAMMAR:"exam-grammar"};
/* v40.70 84天日课按周拆文件，用到哪周加载哪周，保首屏 */
for(var _dw=1;_dw<=12;_dw++)DATA_FILES["DAILY_W"+(_dw<10?"0":"")+_dw]="daily-w"+(_dw<10?"0":"")+_dw;
function dailyDataName(week){ return "DAILY_W"+(week+1<10?"0":"")+(week+1); }
function allDailyDataNames(){ var a=[]; for(var i=0;i<12;i++)a.push(dailyDataName(i)); return a; }
var _dataPromises={},_dataLoaded={},_dataFailed={};
function dataReady(){ for(var i=0;i<arguments.length;i++) if(!_dataLoaded[arguments[i]]) return false; return true; }
function loadData(name){
  if(_dataLoaded[name])return Promise.resolve(true);
  if(_dataPromises[name])return _dataPromises[name];
  delete _dataFailed[name];
  var _ctrl=(typeof AbortController!=="undefined")?new AbortController():null;
  var _timer=_ctrl?setTimeout(function(){try{_ctrl.abort();}catch(e){}},15000):null;
  _dataPromises[name]=fetch("data/"+DATA_FILES[name]+".json?v=471",_ctrl?{signal:_ctrl.signal}:undefined).then(function(r){ if(_timer)clearTimeout(_timer);
    if(!r.ok)throw new Error("HTTP "+r.status); return r.json();
  }).then(function(d){
    if(name==="WEEKS")WEEKS=d; else if(name==="WORD_PACKS")WORD_PACKS=d;
    else if(name.indexOf("DAILY_W")===0){ DAILY_LESSONS[parseInt(name.slice(7),10)-1]=d; try{enrichCache={};}catch(e){} }
    else if(name==="WORD_DETAIL")WORD_DETAIL=d;
    else if(name==="LISTEN_SETS")LISTEN_SETS=d; else if(name==="ROLEPLAYS")ROLEPLAYS=d;
    else if(name==="EXAM_GRAMMAR")EXAM_GRAMMAR=d;
    _dataLoaded[name]=true;
    try{ DAILY_POOL=null; COURSE_WORD_INDEX=null; _packSets=null;
      PHONETIC_LOOKUP=Object.assign({},EXTRA_PHONETICS,Object.fromEntries(WORD_PACKS.flatMap(function(p){return p.words.map(function(x){return [x.word.toLowerCase(),x.phonetic];});})));
    }catch(e){}
    try{ if(state&&room&&me&&typeof render==="function"&&!spellFocusActive&&!vocabFocusActive&&!wrongFocusActive)render(); }catch(e){}
    return true;
  }).catch(function(e){ if(_timer)clearTimeout(_timer); delete _dataPromises[name]; _dataFailed[name]=true;
    try{toast("课程数据加载失败，检查网络后点重试");}catch(_){}
    try{ if(state&&room&&me&&typeof render==="function")render(); }catch(_){}
    return false; });
  return _dataPromises[name];
}
function loadDataAll(names){ names.forEach(loadData); }
function dataLoadingHtml(){
  /* v40.71 数据失败不再无限“加载中”：显示重试入口 */
  var failed=Object.keys(_dataFailed).filter(function(k){return _dataFailed[k]&&!_dataLoaded[k];});
  if(failed.length)return '<div class="card"><p class="muted" style="text-align:center;padding:18px 0 10px">课程数据没加载出来，检查网络后再试。</p><p style="text-align:center;padding-bottom:18px"><button class="btn" data-act="retry-data">重新加载</button></p></div>';
  return '<div class="card"><p class="muted" style="text-align:center;padding:24px 0">加载中…</p></div>';
}
function retryFailedData(){ Object.keys(DATA_FILES).forEach(function(k){ if(!_dataLoaded[k])loadData(k); }); }

// 12 周课程表：听说优先，从日常交流走向雅思衔接。
// A = 考研英语二约50分（会做题、听说弱）；B = 高中英语五六十分（基础更弱）。

/* 共同课程每日任务（统一任务 ID，两人同一份、分别勾选，双方都勾才算共同完成）共 60 分钟 */
const DAILY_TASKS = [
  { key: "vocab", label: "单词学习与复习", minutes: 15, how: "先清今日到期错词，再背今日新词；错词优先，不一味加新词。" },
  { key: "grammar", label: "语法和句型", minutes: 10, how: "看今日课程语法 + 核心句型，例句逐句跟读到顺口。" },
  { key: "listen", label: "听力", minutes: 15, how: "先盲听抓大意，再逐句听写关键词，最后看文本跟读。" },
  { key: "speaking", label: "口语", minutes: 10, how: "双人对话分角色读一遍，再交换角色；卡住用简单词绕过去。" },
  { key: "reading", label: "阅读 / 考研专项", minutes: 5, how: "读一小段并圈生词，或做一组考研专项题，错题进错词本。" },
  { key: "duo", label: "双人互测与复盘", minutes: 5, how: "互相抽查 3 个词 + 2 个句型，说一句今天最卡的地方。" },
];

// 第一周七天预置主题
const WEEK1_DAYS = [
  { title: "自我介绍", goal: "能用5句话介绍自己：名字、来自哪里、做什么、爱好、为什么学英语。", focus: "Hi, I'm… / I'm from… / I work as… / In my free time, I…" },
  { title: "日常作息", goal: "能说清自己一天的安排：几点起床、上班/上课、晚上做什么。", focus: "I usually get up at… / After that, I… / In the evening, I…" },
  { title: "家人与喜好", goal: "能介绍家人，并说清喜欢/不喜欢什么、为什么。", focus: "There are … people in my family. / I really like… because…" },
  { title: "点餐", goal: "能在餐厅/咖啡店点单、问推荐、结账。", focus: "Can I have…? / What do you recommend? / The bill, please." },
  { title: "购物", goal: "能问价格、尺码、试穿、砍价和付款。", focus: "How much is this? / Do you have a smaller size? / I'll take it." },
  { title: "问路与出行", goal: "能问路、听懂方向、打车和坐地铁。", focus: "Excuse me, how can I get to…? / Turn left / Go straight." },
  { title: "周测与复盘", goal: "两人互考本周句型，做一次5分钟自由对话，写周复盘。", focus: "把前6天的话题各聊1分钟；记录最卡的地方，下周重点补。" },
];

const DAY_FOCUS = [
  { title: "新句型日", goal: "学本周核心句型，逐句跟读到顺口。" },
  { title: "听力日", goal: "精听本周对话：盲听→听写关键词→跟读。" },
  { title: "对话日", goal: "和伙伴用本周主题聊满10分钟，轮流提问。" },
  { title: "词汇日", goal: "整理本周生词进单词本，复习到期词。" },
  { title: "复述日", goal: "不看文本，用自己的话复述本周对话内容。" },
  { title: "实战日", goal: "模拟真实场景：把本周主题演一遍，录下来回听。" },
  { title: "周测与复盘", goal: "互考句型+5分钟自由对话，写本周复盘。" },
];

const W = (w) => w;
let WEEKS = []; /* v40.62 数据拆到 data/weeks.json 按需加载 */

const PHASES = [
  { title: "第一阶段 · 打地基（第1–4周）", desc: "目标：敢开口。寒暄、作息、点餐、问路、讲过去的事。每天45分钟，听说占70%。这个阶段不追求语法完美，追求「说得出口、听得懂大意」。" },
  { title: "第二阶段 · 能聊起来（第5–8周）", desc: "目标：聊得下去。工作学习、观点理由、旅行、求助建议。开始用 because / for example 把句子连起来，每次双人对话延长到15分钟。" },
  { title: "第三阶段 · 说得更丰富（第9–12周）", desc: "目标：说得有内容。描述人物、讲故事、聊社会话题，自然衔接雅思口语Part 1–3的答题结构。A 同学开始雅思听力Section 1精听。" },
  { title: "12周之后 · 雅思衔接", desc: "日常交流过关后：A 同学转入雅思备考（听力精听+口语话题库+阅读限时+写作框架，每周一套真题）；B 同学继续巩固日常交流3个月，词汇量到3000+后再决定是否考雅思。两人仍可共用打卡与对话时间互相监督。" },
];

const RULES = [
  "双人连击：两个人同一天都打卡，连续天数 +1。每周有 1 次双人免断卡：某天只有一人打卡时自动抵一次、连击不断，今日页能看到本周用没用；一周缺卡两次，连击清零。",
  "最低配与补卡：再忙也勾「单词 + 听力」两项打卡。漏打卡 3 天内可补卡保住记录，但补卡不恢复已断的连击。",
  "互相确认与复盘：打卡后等伙伴点「确认」，没被确认不算数，确认前可抽查读一句今日句型。每周日各写周复盘、做一次周测对话，固定时段一起学。",
];

// 内置单词本：只保留「单词 + 英式音标 + 中文意思」，和背单词软件一样。
// 两本都加量并提高难度：日常交流进阶 90 个、六级·雅思核心 154 个。
// example 字段仅为兼容旧数据保留，界面不再展示例句。

const w = (word, phonetic, meaning) =>
  ({ word, phonetic, meaning, example: "" });

let WORD_PACKS = []; /* v40.62 数据拆到 data/word-packs.json 按需加载 */

// 旧词包/旧导入里没有音标的词，显示时按这张表补上（新导入的词音标单独存库，不走这里）
const EXTRA_PHONETICS = {
  "by the way": "/baɪ ðə weɪ/", "in my opinion": "/ɪn maɪ əˈpɪnjən/",
  "for example": "/fər ɪɡˈzɑːmpəl/", "at least": "/ət liːst/",
  "a lot of": "/ə lɒt ɒv/", "kind of": "/kaɪnd ɒv/", "used to": "/ˈjuːst tuː/",
  "be good at": "/bi ɡʊd æt/", "look forward to": "/lʊk ˈfɔːwəd tuː/",
  "get used to": "/ɡet ˈjuːst tuː/", usually: "/ˈjuːʒuəli/",
  actually: "/ˈæktʃuəli/", probably: "/ˈprɒbəbli/", instead: "/ɪnˈsted/",
  almost: "/ˈɔːlməʊst/", already: "/ɔːlˈredi/", decide: "/dɪˈsaɪd/",
  improve: "/ɪmˈpruːv/", menu: "/ˈmenjuː/", spicy: "/ˈspaɪsi/",
  delicious: "/dɪˈlɪʃəs/", bill: "/bɪl/", "take away": "/teɪk əˈweɪ/",
  expensive: "/ɪkˈspensɪv/", cheap: "/tʃiːp/", size: "/saɪz/",
  "pay by card": "/peɪ baɪ kɑːd/", station: "/ˈsteɪʃn/", ticket: "/ˈtɪkɪt/",
  book: "/bʊk/", "check in": "/tʃek ɪn/", nearby: "/ˌnɪəˈbaɪ/",
  crowded: "/ˈkraʊdɪd/", direction: "/daɪˈrekʃn/", "get lost": "/ɡet lɒst/",
  prepare: "/prɪˈpeə/", practice: "/ˈpræktɪs/", challenge: "/ˈtʃælɪndʒ/",
  reason: "/ˈriːzn/", result: "/rɪˈzʌlt/", agree: "/əˈɡriː/",
  believe: "/bɪˈliːv/", remember: "/rɪˈmembə/", forget: "/fəˈɡet/",
  happen: "/ˈhæpən/", healthy: "/ˈhelθi/", environment: "/ɪnˈvaɪrənmənt/",
  technology: "/tekˈnɒlədʒi/", education: "/ˌedʒuˈkeɪʃn/", future: "/ˈfjuːtʃə/",
  increase: "/ɪnˈkriːs/", decrease: "/dɪˈkriːs/", provide: "/prəˈvaɪd/",
  available: "/əˈveɪləbəl/", effect: "/ɪˈfekt/", influence: "/ˈɪnfluəns/",
  develop: "/dɪˈveləp/", government: "/ˈɡʌvənmənt/", population: "/ˌpɒpjuˈleɪʃn/",
  average: "/ˈævərɪdʒ/", research: "/rɪˈsɜːtʃ/", support: "/səˈpɔːt/",
  issue: "/ˈɪʃuː/", achieve: "/əˈtʃiːv/", avoid: "/əˈvɔɪd/",
  borrow: "/ˈbɒrəʊ/", choose: "/tʃuːz/", enough: "/ɪˈnʌf/",
  comfortable: "/ˈkʌmftəbəl/", careful: "/ˈkeəfəl/", polite: "/pəˈlaɪt/",
  invite: "/ɪnˈvaɪt/", season: "/ˈsiːzn/", "wake up": "/weɪk ʌp/",
  hungry: "/ˈhʌŋɡri/", fresh: "/freʃ/", salty: "/ˈsɔːlti/",
  "wait a moment": "/weɪt ə ˈməʊmənt/", "hurry up": "/ˈhʌri ʌp/",
  corner: "/ˈkɔːnə/", bridge: "/brɪdʒ/", quiet: "/ˈkwaɪət/",
  tired: "/ˈtaɪəd/", visit: "/ˈvɪzɪt/", advantage: "/ədˈvɑːntɪdʒ/",
  compare: "/kəmˈpeə/", consider: "/kənˈsɪdə/", culture: "/ˈkʌltʃə/",
  tradition: "/trəˈdɪʃn/", local: "/ˈləʊkəl/", communicate: "/kəˈmjuːnɪkeɪt/",
  "public transport": "/ˈpʌblɪk ˈtrænspɔːt/", foreign: "/ˈfɒrən/",
  modern: "/ˈmɒdn/", embarrassed: "/ɪmˈbærəst/",
};

let PHONETIC_LOOKUP = {
  ...EXTRA_PHONETICS,
  ...Object.fromEntries(
    WORD_PACKS.flatMap((p) => p.words.map((x) => [x.word.toLowerCase(), x.phonetic])),
  ),
};

function phoneticOf(word, stored) {
  if(typeof stored==="string"&&stored)return stored;
  if(typeof word!=="string")return "";
  return PHONETIC_LOOKUP[word.trim().toLowerCase()] || "";
}

// 扩充课程：每一节都是完整一课的量——核心词（音标+中文）、核心句型、
// 完整双人对话（可点读）、听力理解、语法点、双人口语任务（基础/进阶）、课后小测。
// v40.70 起 12 周每天一节新课，共 84 天。
// 难度：日常交流为主、逐步进阶；基础版对应高中五六十分，进阶版对应考研英语二约50分。




const L = (r) => ({
  title: r.title, goal: r.goal,
  words: r.words.map(([word, phonetic, meaning]) => ({ word, phonetic, meaning })),
  patterns: r.patterns.map(([en, zh]) => ({ en, zh })),
  dialogue: r.dialogue.map(([who, en, zh]) => ({ who, en, zh })),
  listeningTip: r.listeningTip,
  listening: r.listening.map(([q, options, answer, explain]) => ({ q, options, answer, explain })),
  grammarTitle: r.grammarTitle, grammarPoints: r.grammarPoints,
  grammarExamples: r.grammarExamples.map(([en, zh]) => ({ en, zh })),
  speakingBasic: r.speakingBasic, speakingAdvanced: r.speakingAdvanced,
  quiz: r.quiz.map(([q, options, answer, explain]) => ({ q, options, answer, explain })),
});

/* v40.70 84天日课：12周×7天，每天一节完整新课（第7天实战+周测）。
   数据按周拆 data/daily-w01..w12.json，每项 {lesson,extra} 同构对齐原18节量。 */
let DAILY_LESSONS = [[],[],[],[],[],[],[],[],[],[],[],[]];
var PLACEHOLDER_LESSON={title:"加载中…",goal:"课程数据加载中…",words:[],patterns:[],dialogue:[],listeningTip:"",listening:[],grammarTitle:"",grammarPoints:[],grammarExamples:[],speakingBasic:"",speakingAdvanced:"",quiz:[]};
function dailyEntry(weekIdx,dayInWeek){
  var wk=DAILY_LESSONS[Math.min(11,Math.max(0,weekIdx))]||[];
  return wk[Math.min(6,Math.max(0,dayInWeek-1))]||null;
}
function getLesson(weekIdx, dayInWeek) {
  var e=dailyEntry(weekIdx,dayInWeek);
  return e?e.lesson:PLACEHOLDER_LESSON;
}
function allDailyLessons(){
  var out=[];
  DAILY_LESSONS.forEach(function(wk){ (wk||[]).forEach(function(e){ if(e&&e.lesson)out.push(e.lesson); }); });
  return out;
}
function allDailyExtras(){
  var out=[];
  DAILY_LESSONS.forEach(function(wk){ (wk||[]).forEach(function(e){ if(e&&e.extra)out.push(e.extra); }); });
  return out;
}

/* ===== 学习的小屋：Supabase 双人同步 ===== */
var SB_URL = "https://lohybugkqcaucnpoamwj.supabase.co";
var SB_KEY = "sb_publishable_0Wn4jFDDIq1rjBUUoj62ZQ_TMQAJl1s";
var NAMES = { a: "小何", b: "果子" };
var INTERVALS = [1, 3, 7, 14, 30, 60];
/* 错词本艾宾浩斯间隔：stage 0 = 新错词（当天可练），标「认识」后依次隔 1→2→4→7→15→30 天，
   进入 stage 6 后是隔 30 天到期那一关，再标「认识」即毕业移出错词本 */
var WRONG_INTERVALS = [1, 2, 4, 7, 15, 30];

function normPos(t){return String(t||"").replace(/(^|[\s；;])ad\.(?=\s|[\u4e00-\u9fff]|$)/g,"$1adv.").replace(/(^|[\s；;])a\.(?=\s|[\u4e00-\u9fff]|$)/g,"$1adj.");}function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function $(id){return document.getElementById(id);}
function todayStr(){try{return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}catch(e){var d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}}
function addDays(ds,n){var p=ds.split("-");var d=new Date(Date.UTC(+p[0],+p[1]-1,+p[2]+n));return d.toISOString().slice(0,10);}
function diffDays(a,b){return Math.round((Date.parse(a+"T12:00:00Z")-Date.parse(b+"T12:00:00Z"))/86400000);}
function dateStrOfTs(ts){if(!ts)return todayStr();try{return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(ts));}catch(e){var d=new Date(ts);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}}
function fmtDateShort(ds){return ds?(+ds.slice(5,7))+"月"+(+ds.slice(8,10))+"日":"";}
function mondayOf(ds){var d=new Date(ds+"T12:00:00Z");var dow=(d.getUTCDay()+6)%7;return addDays(ds,-dow);}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
function toast(msg){var t=$("toast");t.innerHTML='<div class="toast">'+esc(msg)+"</div>";clearTimeout(t._h);t._h=setTimeout(function(){t.innerHTML="";},2600);}
function scrollTopNow(){ var appEl=$("app"); if(appEl)appEl.style.minHeight="";
  try{window.scrollTo(0,0);}catch(e){} if(document.documentElement)document.documentElement.scrollTop=0; if(document.body)document.body.scrollTop=0; }
/* v40.52 课程中心三个 AI 按钮：点一下直接滚到对应功能卡（功能卡在课程中心卡下方，
   只滚顶会看起来没跳转） */
function scrollToCard(id){ setTimeout(function(){ var el=$(id);
  if(el)try{el.scrollIntoView({behavior:"smooth",block:"start"});}catch(e){} },60); }
/* 不再自动滚动到卡片：点按钮保持当前滚动位置，详情展开/切词时卡片位置稳定，只在进入新页面时滚顶 */

/* 本地存储在部分内嵌浏览器（Muse / 微信）里会抛错，必须兜底，否则点「进入」会静默中断 */
var memStore = {};
function storeGet(k){ try{ return localStorage.getItem(k); }catch(e){ return memStore[k]||null; } }
function storeSet(k,v){ memStore[k]=v; try{ localStorage.setItem(k,v); return true; }catch(e){ return false; } }
/* v38.1 作文/翻译草稿：只存本机 localStorage 独立键，不进云端同步状态，
   避免与合并/墓碑机制互相影响；按 人+类型+题目 分键，两人不串、不同题不覆盖。
   草稿是未提交内容，本机恢复即可；已提交内容走原有 aiRecords/examRecords 云同步。 */
var draftTimers={}, draftFailNoted={}, draftEditVer={};
function draftVerKey(person,kind,id,forRoom){return draftKey(person,kind,id,forRoom);}
function draftBump(person,kind,id,forRoom){if(id==="__last")return;var k=draftVerKey(person,kind,id,forRoom);draftEditVer[k]=(draftEditVer[k]||0)+1;}
function draftVerOf(person,kind,id,forRoom){return draftEditVer[draftVerKey(person,kind,id,forRoom)]||0;}
function draftKey(person,kind,id,forRoom){ return "duo:draft:v2:"+encodeURIComponent(forRoom||room||"")+":"+person+":"+kind+":"+id; }
function draftSave(person,kind,id,data,forRoom){
  if(person!=="a"&&person!=="b")return false;
  var k=draftKey(person,kind,id,forRoom);
  clearTimeout(draftTimers[k]); delete draftTimers[k]; /* 清空/直存取消在途自动保存,旧内容不复活 */
  var empty=!data||Object.keys(data).every(function(f){return !String(data[f]||"").trim();});
  if(empty)draftBump(person,kind,id,forRoom);
  try{
    if(empty)localStorage.removeItem(k);
    else localStorage.setItem(k,JSON.stringify({data:data,ts:Date.now()}));
    memStore[k]=empty?null:JSON.stringify({data:data,ts:Date.now()});
    return true;
  }catch(e){
    if(!draftFailNoted[k]){ draftFailNoted[k]=1;
      try{toast("⚠️ 草稿没能保存到本机（浏览器存储不可用或已满），刷新可能丢失，请先复制备份");}catch(_){} }
    return false;
  }
}
function draftSaveSoon(person,kind,id,data){
  draftBump(person,kind,id,room);
  var forRoom=room, k=draftKey(person,kind,id,forRoom), snap=JSON.parse(JSON.stringify(data||{}));
  clearTimeout(draftTimers[k]);
  /* 冻结发起房间：切房后只写回旧房间的隔离键，绝不写进新房间 */
  draftTimers[k]=setTimeout(function(){ draftSave(person,kind,id,snap,forRoom); },400);
}
function draftLoad(person,kind,id){
  if(person!=="a"&&person!=="b")return null;
  try{ var raw=localStorage.getItem(draftKey(person,kind,id));
    if(!raw){
      /* v1键无房间信息,duo:room只能证明当前保存房间,不能证明草稿创建房间,无可靠归属证据:不迁移,保留v1不删不覆盖,待人工处理 */
      return null;
    }
    var o=JSON.parse(raw);
    return (o&&o.data&&typeof o.data==="object")?o.data:null;
  }catch(e){ return null; }
}
function draftClearIf(person,kind,id,submitted){
  var k=draftKey(person,kind,id); clearTimeout(draftTimers[k]); delete draftTimers[k];
  var cur=draftLoad(person,kind,id); if(!cur)return;
  var same=Object.keys(submitted||{}).every(function(f){
    return String(cur[f]||"").trim()===String(submitted[f]||"").trim(); });
  if(same)draftSave(person,kind,id,null);
}
var me = storeGet("duo:me") || "";
var room = storeGet("duo:room") || "";
var urlRoom = "";
try{ urlRoom = new URLSearchParams(location.search).get("room") || ""; }catch(e){}
var urlRoomMismatch=!!(urlRoom && urlRoom !== room); /* URL新房间不沿用旧身份自动进入，必须重新选身份确认 */
var tab = "today";
var homeMsgOpen = false; /* v38.7 首页留言默认收起（仅界面状态，不进同步数据） */
var courseVoiceOpen = false; var listenVoiceOpen = false; var voicePanelOpen={}; /* v39.7 听力页语音设置默认折叠（仅界面状态） */ var wcExOpen=false, wcRootOpen=false, wcOpenFor=""; /* v39.2 单词卡例句/词根展开（仅界面状态）；v39.3 展开状态跟随当前单词，切词默认收起 */ /* v39.0 单节课详情页语音设置默认折叠（仅界面状态，不进同步数据；切分区/重渲染保持，刷新恢复默认折叠） */
var state = null;
var syncStatus = "未连接", syncWarn = false, lastSyncAt = "", remoteUpdatedAt = "", dirty = false, saving = false, saveTimer = null;
/* v37.1 保存版本管理：localVersion 每次本地修改 +1；syncedVersion 只在某次推送
   成功、且该推送实际包含的版本确定后才推进。dirty 恒等于 localVersion>syncedVersion
   （进入房间时先记一笔待同步，因为本机缓存可能含上次没传上去的修改）。 */
var localVersion = 0, syncedVersion = 0, saveQueued = false;
var roomGen=0, savingGen=-1, pollingGen=-1;
function roomCtx(){ return {gen:roomGen,room:room,me:me}; }
function ctxValid(c){ return !!c&&c.gen===roomGen&&c.room===room; }
function staleCtxError(){ var e=new Error("stale room context"); e.staleCtx=true; return e; }
function markDirty(){ localVersion++; dirty = localVersion > syncedVersion; }
var lastSyncError = "";
function describeSyncError(e){
  if(!e) return "未知错误";
  if(e.name==="AbortError") return "AbortError：请求超过 "+(e.timeoutSec||8)+" 秒没响应（网络太慢或被拦截）";
  if(e.status===403) return "HTTP 403：房间码不对，同步中转拒绝了请求";
  if(e.status) return "HTTP "+e.status+"：同步中转返回了错误";
  if(e.name==="TypeError") return "TypeError: "+(e.message||"Failed to fetch")+"（浏览器没能连上 supabase.co：可能是页面安全策略/跨域拦截，或当前网络直连不上这个域名）";
  return (e.name?e.name+": ":"")+(e.message||String(e));
}
function noteSyncError(e){ lastSyncError=describeSyncError(e); }
var vocabView = null; /* person key being viewed */
var importTarget = "me";
var queue = [], queueTotal = 0, queueDone = 0, cardFlipped = false, requeued = {};
var courseWeek = null, courseDay = 1, hideZh = false;
var courseMode = "list", courseSection = "goal", courseFilter = "all", hideMean = false, roleSwap = false, listened = {};
var hiddenEn = {}; /* 课程核心词逐词隐藏英文：key=课次:单词，只存内存、不进同步数据 */
var timerState = { remain: 600, endTs: 0, running: false, iv: null };
var recState = { lineIdx: 0, recording: false, recorder: null, chunks: [], stream: null,
  url: "", forText: "", forIdx: -1, error: "", stopTimer: null, boosted: false,
  levelCtx: null, levelRaf: 0, levelSrc: null }; /* 跟读录音只存内存，不上传、不同步 */
/* v40.54 跟读录音清晰度：此前 getUserMedia({audio:true}) + MediaRecorder 默认参数，
   无自动增益、默认码率，回放 <audio> 音量上限 1，录得小声就听不清。现改为：
   ① 采集开自动增益/降噪/回声消除、单声道、48kHz（不支持自动回退默认）；
   ② 录制选高码率 192kbps（iOS 用 mp4、Chrome 用 opus）；
   ③ 录完本地解码做音量归一化（按 99 分位峰值放大到接近满格、上限 16 倍、
      80Hz 高通去低频轰鸣、软限幅防爆音）再编码 WAV 回放，失败回退原录音；
   ④ 录音时显示实时音量条，太小/太大当场提示距离。录音仍只存内存不上传。 */
function recMakeRecorder(stream){
  var mimes=["audio/webm;codecs=opus","audio/mp4","audio/webm","audio/ogg;codecs=opus"], i, mt="";
  if(typeof MediaRecorder!=="undefined"&&MediaRecorder.isTypeSupported){
    for(i=0;i<mimes.length;i++){ try{ if(MediaRecorder.isTypeSupported(mimes[i])){ mt=mimes[i]; break; } }catch(e){} }
  }
  var tries=mt?[{mimeType:mt,audioBitsPerSecond:192000},{mimeType:mt},{audioBitsPerSecond:192000},{}]
              :[{audioBitsPerSecond:192000},{}];
  for(i=0;i<tries.length;i++){ try{ return new MediaRecorder(stream,tries[i]); }catch(e2){} }
  return new MediaRecorder(stream);
}
function recEncodeWav(buffer,gain){
  var chs=buffer.numberOfChannels, len=buffer.length, sr=buffer.sampleRate, i, c;
  var data=[]; for(c=0;c<chs;c++)data.push(buffer.getChannelData(c));
  var bytes=44+len*2, ab=new ArrayBuffer(bytes), v=new DataView(ab);
  function wstr(off,str){ for(var j=0;j<str.length;j++)v.setUint8(off+j,str.charCodeAt(j)); }
  wstr(0,"RIFF"); v.setUint32(4,bytes-8,true); wstr(8,"WAVE"); wstr(12,"fmt ");
  v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true);
  v.setUint32(24,sr,true); v.setUint32(28,sr*2,true); v.setUint16(32,2,true); v.setUint16(34,16,true);
  wstr(36,"data"); v.setUint32(40,len*2,true);
  var hpA=1/(1+2*Math.PI*80/sr), hpY=0, hpX=0; /* 一阶 80Hz 高通 */
  for(i=0;i<len;i++){
    var x=0; for(c=0;c<chs;c++)x+=data[c][i]; x/=chs;
    hpY=hpA*(hpY+x-hpX); hpX=x; x=hpY*gain;
    var ax=Math.abs(x);
    if(ax>0.98)x=(x<0?-1:1)*(0.98+0.019*Math.tanh((ax-0.98)/0.02)); /* 软限幅 */
    v.setInt16(44+i*2,Math.max(-32768,Math.min(32767,Math.round(x*32767))),true);
  }
  return new Blob([ab],{type:"audio/wav"});
}
function recNormalizeBlob(blob,cb){
  var AC=window.AudioContext||window.webkitAudioContext;
  if(!AC||!blob||!blob.size){ cb(blob,false); return; }
  function decode(ab){
    var ctx; try{ ctx=new AC(); }catch(e){ cb(blob,false); return; }
    var done=false;
    function fail(){ if(done)return; done=true; try{ctx.close();}catch(e){} cb(blob,false); }
    try{
      var p=ctx.decodeAudioData(ab,function(buffer){
        if(done)return; done=true;
        try{
          var chs=buffer.numberOfChannels, len=buffer.length, stride=Math.max(1,Math.floor(len/200000));
          var vals=[], i, c;
          for(c=0;c<chs;c++){ var d=buffer.getChannelData(c);
            for(i=0;i<len;i+=stride)vals.push(Math.abs(d[i])); }
          vals.sort(function(a,b){return a-b;});
          var p99=vals.length?vals[Math.min(vals.length-1,Math.floor(vals.length*0.99))]:0;
          var gain=p99>0.001?Math.min(16,Math.max(0.5,0.92/p99)):1;
          var out=recEncodeWav(buffer,gain);
          try{ctx.close();}catch(e){}
          cb(out,gain>1.3);
        }catch(e2){ try{ctx.close();}catch(e3){} cb(blob,false); }
      },fail);
      if(p&&p.catch)p.catch(fail);
    }catch(e4){ fail(); }
  }
  if(blob.arrayBuffer){ blob.arrayBuffer().then(decode,function(){cb(blob,false);}); }
  else{ var fr=new FileReader();
    fr.onload=function(){ decode(fr.result); };
    fr.onerror=function(){ cb(blob,false); };
    fr.readAsArrayBuffer(blob); }
}
function recStartLevel(stream){
  recStopLevel();
  var AC=window.AudioContext||window.webkitAudioContext; if(!AC)return;
  try{
    var ctx=new AC(); if(ctx.resume)ctx.resume();
    var src=ctx.createMediaStreamSource(stream), an=ctx.createAnalyser();
    an.fftSize=512; src.connect(an);
    recState.levelCtx=ctx; recState.levelSrc=src;
    var buf=new Float32Array(an.fftSize), started=Date.now(), recentMax=0, lastHint="";
    function tick(){
      if(!recState.recording)return;
      var rms=0, i;
      if(an.getFloatTimeDomainData){ an.getFloatTimeDomainData(buf);
        for(i=0;i<buf.length;i++)rms+=buf[i]*buf[i]; rms=Math.sqrt(rms/buf.length); }
      recentMax=Math.max(recentMax*0.97,rms);
      var bar=document.getElementById("recLevelBar");
      if(bar)bar.style.width=Math.min(100,Math.round(recentMax*320))+"%";
      var hint=document.getElementById("recLevelHint");
      if(hint&&Date.now()-started>1200){
        var t=recentMax<0.02?"声音有点小，手机靠近一点（20–30cm）"
             :recentMax>0.45?"声音有点大，稍微拿远一点":"音量刚好，继续读";
        if(t!==lastHint||hint.textContent!==t){ lastHint=t; hint.textContent=t; }
      }
      recState.levelRaf=requestAnimationFrame(tick);
    }
    tick();
  }catch(e){}
}
function recStopLevel(){
  if(recState.levelRaf){ cancelAnimationFrame(recState.levelRaf); recState.levelRaf=0; }
  if(recState.levelSrc){ try{recState.levelSrc.disconnect();}catch(e){} recState.levelSrc=null; }
  if(recState.levelCtx){ try{recState.levelCtx.close();}catch(e){} recState.levelCtx=null; }
}
var quizAns = {};
var reviewView = null;
var dataView = null;
var recSection = "overview"; /* v37.2 记录页当前板块，只存内存 */ /* 我的数据仪表盘当前看谁，只存内存 */
var importPreview = null, importPreviewRoom="", importPreviewGen=-1, importPreviewMe="";
/* v40.8 粘贴识别文本导入一期：原文/整理稿只存内存（各上限 20000 字符），
   不进 localStorage、不同步；未经用户点确认绝不写库。 */
var pasteType="words", pasteRaw="", pasteEdited="", pasteReady=false, pasteRawAtPreview="",
    pasteBusy=false, pasteProgress="", pasteErr="", pasteWarn="", pasteOwner="", pasteOwnerRoom="";
var ocrBusy=false; /* v40.34 拍照 OCR 识别中，只存内存 */
var importTextDraft=""; /* v40.35 粘贴单词框草稿只存内存，OCR/重渲染不丢 */
var advanceLockUntil=0;
var wrongQueue=[], wrongFlipped=false, wrongRequeued={}, wrongTotal=0, wrongDone=0, quizWrongCounted={};
var wrongPage=1; /* 错词本列表当前页，只存内存、不进同步数据；切换视角回第 1 页 */
var wrongListMode="due"; /* 错词列表看「今日到期」还是「全部错词」，只存内存 */
var cardTab="col"; /* 背单词卡底部标签：col 词组搭配 / der 派生 / root 词根 / syn 近义 */
var vocabQuiz={id:null,owner:null,options:[],picked:null,requeuePending:false};
var vocabFocusExited=false,vocabFocusActive=false,wrongFocusActive=false; /* v40.4 错词复习专注界面开关（点开始复习进入、返回退出保留进度） */ /* v40.3 专注背词：进入单词页有队列自动进入，返回退出；切走标签后重置 */ /* 背单词四选一：picked=null 未选，数字=选项下标，"answer"=看答案；选完先进详情，点下一词才切 */
var vocabQuizRound=0;
var keepScrollOnce=false; /* v40.2 背单词答题/切词时精确保持页面滚动位置，界面不跳 */
var wrongPicked=null,wrongGradeMsg="",wrongMasteredPending=false,wrongRequeuePending=false; /* 复习：选认识/模糊/忘记了后先进详情，点下一词才切；毕业移除/本轮再练在切词时落实 */
var cardAccent=storeGet("duo:speakAccent")==="gb"?"gb":"us"; /* 全站发音口音：us 美式（默认）/ gb 英式，本地保存、刷新保留，不进同步数据 */
var speakVoiceName=storeGet("duo:speakVoiceName")||""; /* 旧版单发音人选择，仅用于迁移到下面的美/英分开设置 */
var speakVoiceUS=storeGet("duo:speakVoiceUS")||""; /* 美式发音人（voiceURI），空=自动选择，本地保存、刷新保留 */
var speakVoiceGB=storeGet("duo:speakVoiceGB")||""; /* 英式发音人（voiceURI），空=自动选择，本地保存、刷新保留 */
var speakGender="female";try{storeRemove("duo:speakGender")}catch(e){}var voiceSlots={};try{voiceSlots=JSON.parse(storeGet("duo:voiceSlots")||"{}")}catch(e){voiceSlots={}} try{delete voiceSlots["us-male"];delete voiceSlots["gb-male"];storeSet("duo:voiceSlots",JSON.stringify(voiceSlots))}catch(e){} function slotKey(){return cardAccent+"-female"} var roleVoiceA=""; /* 角色 A 发音人（对话 A / 角色扮演中你），空=跟随当前口音设置 */
var roleVoiceB=""; /* 角色 B 发音人（对话 B / 角色扮演对方），空=跟随当前口音设置 */
var autoSpeak=storeGet("duo:autoSpeak")==="1"; /* 自动发音开关：背单词/错词复习/拼写共用，本地保存、默认关，不进同步数据 */
var autoSpeakReady=false; /* 本次打开页面后须先有用户点击（开开关/切词/开始复习）才自动朗读，避开浏览器自动播放限制 */
var ttsVoice=storeGet("duo:ttsVoice")==="tide"?"tide":"stella"; /* v40.33 DeepSeek TTS 音色：stella 女声（默认）/ tide 男声，本地保存、不进同步 */
var speakRateMode=["slow","fast"].indexOf(storeGet("duo:speakRate2"))>=0?storeGet("duo:speakRate2"):"normal"; /* 发音语速三档 slow慢/normal正常（默认，合成 0.9）/fast快：换新键让旧版存的「慢」不再沿用，默认回到正常档；本地保存、不进同步数据 */
/* 不再提供「女声/男声」开关：设备不提供发音人性别信息，按名字猜性别经常猜错或
   匹配不到（正是旧版男女声没效果的原因）。改由用户在语音设置里直接选这台设备
   实际有的发音人并逐个试听确认，选哪个就用哪个。 */
var wrongHelpOpen=storeGet("duo:wrongHelp")!=="0"; /* 复习说明卡默认展开，收起后本地记住 */
var spellOpen=false, spellSel={}, spellQuiz=null, spellLastFinished="", spellFocusActive=false, spellScope="today", spellReviewDismissed=false; /* v40.49 拼写范围 today/past/all，v40.50 加 review=刚复习的词 */ /* v40.43 拼写独立专注界面开关 */ /* 独立拼写练习（完全可选）：选词/测验状态只存内存，不进同步数据 */
var WRONG_PAGE_SIZE=20;
/* v40.51 每组个数：背词/复习/拼写各自可选 10/20/30/全部(0)，本地保存不进同步，默认全部保持原行为 */
function loadGroupSize(k){ var n=+storeGet("duo:groupSize:"+k); return [10,20,30].indexOf(n)>=0?n:0; }
var groupSizes={vocab:loadGroupSize("vocab"),wrong:loadGroupSize("wrong"),spell:loadGroupSize("spell")};
function sliceGroup(list,kind){ var n=groupSizes[kind]; return n?list.slice(0,n):list.slice(); }
function groupSizeHtml(kind){
  return '<div class="row" style="margin-top:10px;flex-wrap:wrap"><span class="muted small">每组</span><span class="chips" style="margin:0">'+
    [10,20,30,0].map(function(n){
      return '<button class="chip'+(groupSizes[kind]===n?" on":"")+'" data-act="group-size" data-kind="'+kind+'" data-n="'+n+'" aria-pressed="'+(groupSizes[kind]===n)+'">'+(n?n+" 个":"全部")+"</button>";
    }).join("")+"</span></div>";
}

/* v40.59 分组进度保留：背词/复习/拼写进度存本机（房间+人+日期隔离，不进同步）。
   此前拼写拼完一组点「完成」就清掉剩余组，重进选词从头拼；复习点「先停一下」
   后重开会把已判「忘记了」（到期日=今天）的词重新排进新组；背词刷新后本组
   顺序/已答状态也丢。现退出/刷新/切视角后重进都接上次进度，组练完才清。 */
function progKey(kind,owner){ return "duo:progress:v1:"+encodeURIComponent(room||"")+":"+(owner||me)+":"+kind+":"+todayStr(); }
function progSave(kind,owner,data){
  if(!room||(owner!=="a"&&owner!=="b"))return;
  var k=progKey(kind,owner);
  try{
    if(data){ storeSet(k,JSON.stringify(data)); }
    else { delete memStore[k]; try{localStorage.removeItem(k);}catch(e){} }
  }catch(e){}
}
function progLoad(kind,owner){
  if(!room||(owner!=="a"&&owner!=="b"))return null;
  try{ var o=JSON.parse(storeGet(progKey(kind,owner))||"null"); return (o&&typeof o==="object")?o:null; }catch(e){ return null; }
}
function saveVocabProgress(){
  if(!state||vocabView!==me||!queue.length)return;
  progSave("vocab",me,{queue:queue.slice(),queueTotal:queueTotal,queueDone:queueDone,requeued:requeued,quiz:vocabQuiz});
}
function saveWrongProgress(){
  if(!state||vocabView!==me||!wrongQueue.length)return;
  progSave("wrong",me,{queue:wrongQueue.slice(),total:wrongTotal,done:wrongDone,requeued:wrongRequeued,
    picked:wrongPicked,msg:wrongGradeMsg,masteredPending:wrongMasteredPending,requeuePending:wrongRequeuePending});
}
function saveSpellProgress(){
  if(!spellQuiz||spellQuiz.owner!==me)return;
  progSave("spell",me,{scope:spellScope,quiz:spellQuiz});
}
function saveAllProgress(){ saveVocabProgress(); saveWrongProgress(); saveSpellProgress(); }
function restoreVocabProgress(){
  if(!state||vocabView!==me)return false;
  var sv=progLoad("vocab",me);
  if(!sv||!Array.isArray(sv.queue)||!sv.queue.length)return false;
  var q=sv.queue.filter(function(id){ return !!wordById(me,id); });
  if(!q.length){ progSave("vocab",me,null); return false; }
  queue=q; queueDone=Math.max(0,sv.queueDone|0);
  queueTotal=Math.max(queueDone+queue.length,sv.queueTotal|0);
  requeued=(sv.requeued&&typeof sv.requeued==="object")?sv.requeued:{};
  vocabQuiz=(sv.quiz&&sv.quiz.id===queue[0])?sv.quiz:{id:null,owner:null,options:[],picked:null,requeuePending:false};
  cardFlipped=false;
  return true;
}
function restoreWrongProgress(){
  if(!state||vocabView!==me||wrongQueue.length)return false;
  var sv=progLoad("wrong",me);
  if(!sv||!Array.isArray(sv.queue)||!sv.queue.length)return false;
  var q=sv.queue.filter(function(id){ var w=state.wrong[me]&&state.wrong[me][id]; return !!(w&&isPracticeWord(w.word)); });
  if(!q.length){ progSave("wrong",me,null); return false; }
  wrongQueue=q; wrongDone=Math.max(0,sv.done|0);
  wrongTotal=Math.max(wrongDone+wrongQueue.length,sv.total|0);
  wrongRequeued=(sv.requeued&&typeof sv.requeued==="object")?sv.requeued:{};
  wrongPicked=sv.picked||null; wrongGradeMsg=sv.msg||"";
  wrongMasteredPending=!!sv.masteredPending; wrongRequeuePending=!!sv.requeuePending;
  wrongFlipped=!!wrongPicked;
  return true;
}
function restoreSpellProgress(){
  if(spellQuiz||!state)return false;
  var sv=progLoad("spell",me);
  if(!sv||!sv.quiz||sv.quiz.owner!==me||!Array.isArray(sv.quiz.list)||!sv.quiz.list.length)return false;
  spellQuiz=sv.quiz;
  if(!Array.isArray(spellQuiz.remain))spellQuiz.remain=[];
  if(!Array.isArray(spellQuiz.results))spellQuiz.results=[];
  if(["today","review","past","all"].indexOf(sv.scope)>=0)spellScope=sv.scope;
  return true;
}
var listLimit = 20; /* v39.9 单词本默认显示 20 个，显示更多每次 +20 */
var dailyOpen=false, importOpen=false; /* v39.9 每日新词/导入辅助区默认折叠（界面状态，不进同步） */
var vocabSearch = ""; /* 单词本搜索，只存内存 */
var vocabCat="all"; /* 单词本分类筛选，只存内存 */
var practice=null; /* 中译英/听音辨词/语境填空练习，只存内存、只练自己的 */
var dailyDate = null; /* 每日新词当前查看的日期，null = 今天；只看一天，不全部列出 */

function defaultState(){
  return { v:1, startDate:"", startTs:0,
    settings:{ dailyNew:{a:10,b:10} }, settingsTs:{a:0,b:0},
    checkins:{}, messages:[], vocab:{a:[],b:[]}, vocabDeleted:{},
    achievements:[], achDeleted:{}, reviews:{}, wrong:{a:{},b:{}}, wrongDeleted:{}, course:{}, course84:0, wordPushes:[],
    studyTime:{a:{},b:{}}, mastery:{a:{},b:{}}, examRecords:{a:{},b:{}}, listenRecords:{a:{},b:{}}, speakRecords:{a:{},b:{}}, aiRecords:{a:{},b:{}} , aiDeleted:{}, recDeleted:{}, aiExamples:{}, syllableAi:{}, dictCache:{} }; /* mastery=五级掌握档案（按人隔离）；学习时长（分钟，按日期）：v22 起页面活跃时累加，之前没记录、从 0 起 */
}
/* v38.6 预设种子 ts=0：种子只是「从未设置过」时的默认值，永远不压过云端
   已修改的奖励（ts>0）或删除墓碑（ts>0）。新设备/清缓存时本地新生成的种子
   不再把改过的奖励打回默认、也不复活已删预设。achievements 与 achDeleted
   都为空才播种，区分「从未设置」与「主动删光」（删光会留下墓碑）。 */
var PRESET_SEEDS=[
  {id:"preset-7",days:7,reward:"一起吃一顿好吃的"},
  {id:"preset-30",days:30,reward:"周末一起去看一场电影"},
  {id:"preset-100",days:100,reward:"安排一次短途旅行"}
];
function isPresetSeed(a){
  if(!a)return false;
  for(var i=0;i<PRESET_SEEDS.length;i++){ var sd=PRESET_SEEDS[i];
    if(a.id===sd.id)return a.days===sd.days&&a.reward===sd.reward; }
  return false;
}
function seedPresets(s){
  if(!s.achievements.length && !Object.keys(s.achDeleted).length){
    s.achievements = PRESET_SEEDS.map(function(sd){
      return {id:sd.id,days:sd.days,reward:sd.reward,ts:0};
    });
  }
}
/* v38.6 共同设置初始化：只在 pull 已确认云端状态后调用（doSave 内）。
   startDate 为空 = 从未设置过，才填今天且 startTs=0，自动默认值永远不压过
   云端/对方显式保存的日期（ts>0）；云端已有日期时 merge 已取云端，这里不动。 */
function initSharedDefaults(){
  if(!state.startDate){ state.startDate=todayStr(); state.startTs=0; }
  seedPresets(state);
}
/* 单词文本有效性：word 必须是真字符串。历史坏数据里出现过 word=false/true/null/空，
   直接渲染会把「false」小字印到复习卡上、音标发音行消失，phoneticOf(false) 还会抛错。
   字符串 "false"/"true" 本身是正常英文单词（假的/真的），保留；"null"/"undefined"/"nan" 不是单词，按坏数据处理。 */
function isWordText(v){
  if(typeof v!=="string")return false;
  var s=v.trim().toLowerCase();
  return !!s&&s!=="null"&&s!=="undefined"&&s!=="nan";
}
function isValidWordEntry(w){ return !!w&&typeof w==="object"&&isWordText(w.word); }
/* 从 id 恢复单词：id 形如 "a:alliance"，word 坏了但 id 还在时把词救回来，不丢正常数据；
   恢复出的若是 false/true/null 等坏值则放弃（返回 ""，该条目随后被过滤）。 */
function wordFromId(id){
  if(typeof id!=="string")return "";
  var i=id.indexOf(":");
  if(i<0)return "";
  var w=id.slice(i+1).trim(), lw=w.toLowerCase();
  if(!isWordText(w)||lw==="false"||lw==="true")return "";
  return w;
}
/* 修一条单词/错词记录：word 无效先试着从 id 恢复，恢复不了返回 null（过滤掉）；
   phonetic/meaning 不是字符串的一律清成空串，免得把 false 印到界面上。 */
function repairWordEntry(w,idHint){
  if(!w||typeof w!=="object")return null;
  if(!isWordText(w.word)){
    var rec=wordFromId(w.id)||wordFromId(idHint);
    if(!rec)return null;
    w.word=rec;
  }else w.word=w.word.trim();
  if(typeof w.phonetic!=="string")w.phonetic="";
  if(typeof w.meaning!=="string")w.meaning="";
  ["due","introduced","notBefore","addedDate","dueDate"].forEach(function(f){
    if(w[f]!==undefined&&!(typeof w[f]==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(w[f])))w[f]="";
  });
  ["box","count","knownStreak","added","ts","lastWrong","lastReview"].forEach(function(f){
    if(w[f]!==undefined&&!(typeof w[f]==="number"&&isFinite(w[f])))w[f]=0;
  });
  return w;
}
/* 错词同词聚合：同一个词可能以不同 id/词性后缀存了多条（accommodation、accommodation n.），
   按清洗后的词形合并成一条，释义去重拼接，排期取最早到期、阶段取最低（最该练的那份）。 */
function cleanWrongWord(w){
  return String(w||"").trim()
    .replace(/^[\s"“”‘’'([{<《]+/,"").replace(/[\s"“”‘’')\]}>》]+$/,"")
    .replace(/\s+(?:n|v|vt|vi|adj|adv|prep|pron|conj|num|art|int|aux)\.$/i,"")
    .replace(/[。；;，,、.!?！？:：]+$/,"").trim();
}
function normWrongKey(w){ return cleanWrongWord(w).toLowerCase().replace(/[’]/g,"'").replace(/\s+/g," "); }
/* v38.5 错词本只收可独立练习的单词：单个英文词（可含连字符/撇号，如 well-known、don't）。
   短语、整句、长文本、带数字或中文的文本一律不入册；答错该题的成绩照常记录，
   只是不生成练不了的错词条目。存量污染条目保留在数据里，wrongList 过滤不展示/
   不练习/不计数，不批量删除历史。 */
function isPracticeWord(w){
  var t=cleanWrongWord(w);
  return t.length>=1&&t.length<=30&&/^[A-Za-z][A-Za-z'’-]*$/.test(t)&&isWordText(t);
}
function mergeMeaningText(a,b){
  var seen={}, parts=[];
  [a,b].forEach(function(m){
    String(m||"").split(/[；;]/).forEach(function(part){
      var t=part.trim(); if(!t)return;
      var k=t.toLowerCase(); if(seen[k])return; seen[k]=1; parts.push(t);
    });
  });
  return parts.join("；");
}

/* v37.4 AI 记录删除墓碑：aiDeleted["a:chat"|"b:essay:<id>"...]=删除时间戳。
   删除只删 aiRecords 键时，合并会把另一端旧记录当新数据并回来（复活）；
   墓碑参与合并后，删除状态能同步到所有设备。冲突规则确定且与合并顺序无关：
   墓碑时间 >= 记录 ts → 已删除（同时间戳删除优先）；记录 ts 严格大于墓碑
   → 删除之后重新创建的记录，保留（如清空对话后重新发送）。
   v38.4 墓碑上限由 300 提高到 1000 条（两人合计）：每条约 40 字节 JSON，
   1000 条约 40KB，对整包同步体积影响可控；两人日常删除量远达不到，
   长期离线设备回来时旧记录复活的窗口随之大幅缩小。超限仍只淘汰最旧的：
   只有自那次删除起从未同步、且其间又发生上千次删除的设备，才可能让
   极旧记录复活，这是体积与一致性的取舍，无法在纯 JSON 同步里彻底消除。 */
var AI_DELETED_MAX=1000;
function pruneTombMap(map,max){
  var keys=Object.keys(map||{});
  if(keys.length<=max)return map;
  keys.sort(function(x,y){return (map[y]||0)-(map[x]||0);});
  var out={}; keys.slice(0,max).forEach(function(k){out[k]=map[k];});
  return out;
}
function pruneAiDeleted(map){ return pruneTombMap(map,AI_DELETED_MAX); }
/* v38.4 通用记录墓碑 recDeleted["<人>:<字段>:<键>"]=删除时间戳，覆盖此前
   只删键、无墓碑的数据：examRecords/listenRecords/speakRecords（重做这组、
   口语镜像）、course 课程小测答案（字段 course，键为 "<课程键>:<答案键>"）、
   reviews 周复盘（键为周一日期）。规则与 aiDeleted 一致：墓碑 >= 记录 ts
   → 已删除不复活；记录 ts 严格大于墓碑 → 删除后新建，保留。
   上限 2000 条（重做一组可一次产生多条），约 80KB 以内。 */
var REC_DELETED_MAX=2000;
function recTombKey(person,field,key){ return person+":"+field+":"+key; }
function writeRecTomb(person,field,key,recTs){
  if(!state.recDeleted||typeof state.recDeleted!=="object")state.recDeleted={};
  var tk=recTombKey(person,field,key);
  state.recDeleted[tk]=Math.max(Date.now(),(recTs||0)+1,(state.recDeleted[tk]||0)+1);
  state.recDeleted=pruneTombMap(state.recDeleted,REC_DELETED_MAX);
  return state.recDeleted[tk];
}
/* 数据层删除一条自己的练习记录：先写墓碑再删键，删除状态随同步传播 */
function recDelete(field,key){
  if(!state[field]||!state[field][me])return false;
  var rec=state[field][me][key];
  writeRecTomb(me,field,key,rec&&rec.ts);
  delete state[field][me][key];
  return true;
}
function aiDeleteRecord(key){
  /* 只删当前用户自己的 AI 记录（与 v37.3 所有者原则一致），写墓碑后删键。
     墓碑时间保证严格大于被删记录 ts，同毫秒删除也能压过旧记录。 */
  if(!key)return false;
  if(!state.aiRecords)state.aiRecords={a:{},b:{}};
  if(!state.aiRecords[me])state.aiRecords[me]={};
  if(!state.aiDeleted||typeof state.aiDeleted!=="object")state.aiDeleted={};
  var tombKey=me+":"+key, rec=state.aiRecords[me][key];
  state.aiDeleted[tombKey]=Math.max(Date.now(),(rec&&rec.ts||0)+1,(state.aiDeleted[tombKey]||0)+1);
  state.aiDeleted=pruneAiDeleted(state.aiDeleted);
  delete state.aiRecords[me][key];
  /* v38.4 口语场景删除同步清掉 speakRecords 的 AI 镜像（此前镜像残留，
     伙伴侧仍显示已练、场景 chip 仍打勾，旧设备合并还会写回）。
     镜像里保留的本地规则版练习不是 AI 记录的一部分，转换成纯本地记录保留，
     其 ts 抬到墓碑之后，合并时压过旧镜像且不被墓碑误删。 */
  if(key.indexOf("speak:")===0&&state.speakRecords&&state.speakRecords[me]){
    var scenId=key.slice(6), mirror=state.speakRecords[me][scenId];
    if(mirror&&mirror.ai){
      var mtomb=writeRecTomb(me,"speakRecords",scenId,mirror.ts);
      var localId=mirror.localPracticeId||"", localTs=mirror.localTs||0;
      var hasLocal=!!localId||(Array.isArray(mirror.log)&&mirror.log.some(function(m){return m&&m.who==="me";}));
      if(hasLocal){
        state.speakRecords[me][scenId]={log:mirror.log,issues:mirror.issues,
          practiceId:localId||undefined,localPracticeId:localId||undefined,
          localTs:localTs||undefined,practiceTs:localTs||undefined,ts:mtomb+1};
      }else delete state.speakRecords[me][scenId];
    }
  }
  return true;
}
function normalize(s){
  var d = defaultState(); if(!s || typeof s!=="object") return d;
  for(var k in d){ if(s[k]===undefined) s[k]=d[k]; }
  if(!s.vocab||typeof s.vocab!=="object")s.vocab={a:[],b:[]};
  if(!Array.isArray(s.vocab.a))s.vocab.a=[]; if(!Array.isArray(s.vocab.b))s.vocab.b=[];
  if(!s.settings||typeof s.settings!=="object")s.settings={dailyNew:{a:10,b:10}};
  if(!s.settings.dailyNew||typeof s.settings.dailyNew!=="object")s.settings.dailyNew={a:10,b:10};
  if(!s.wrong||typeof s.wrong!=="object"||Array.isArray(s.wrong))s.wrong={a:{},b:{}};
  if(!s.wrong.a||typeof s.wrong.a!=="object"||Array.isArray(s.wrong.a))s.wrong.a={};
  if(!s.wrong.b||typeof s.wrong.b!=="object"||Array.isArray(s.wrong.b))s.wrong.b={};
  /* 词库/错词本清洗：word 为 false/true/null/空的坏条目先从 id 恢复，恢复不了过滤掉，
     正常数据一条不动；计数、队列、列表都只看清洗后的数据，互相一致。
     旧错词没有 stage/dueDate 的，按 knownStreak 与 lastWrong 推算补齐（见 migrateWrong）。 */
  ["a","b"].forEach(function(p){
    var seenId={}, cleanVocab=[];
    (Array.isArray(s.vocab[p])?s.vocab[p]:[]).forEach(function(w){
      w=repairWordEntry(w); if(!w)return;
      if(!isWordText(w.id))w.id=p+":"+w.word.toLowerCase();
      var prev=seenId[w.id];
      if(prev){ if((w.ts||0)>=(prev.ts||0))cleanVocab[cleanVocab.indexOf(prev)]=w,seenId[w.id]=w; return; }
      seenId[w.id]=w; cleanVocab.push(w);
    });
    s.vocab[p]=cleanVocab;
    if(!s.wrongDeleted||typeof s.wrongDeleted!=="object"||Array.isArray(s.wrongDeleted))s.wrongDeleted={};
    var cleanWrong={};
    for(var wid in s.wrong[p]){
      var ww=repairWordEntry(s.wrong[p][wid],wid);
      if(!ww)continue;
      ww.word=cleanWrongWord(ww.word)||ww.word;
      var canonId=p+":"+normWrongKey(ww.word);
      ww=migrateWrong(ww);
      var prevW=cleanWrong[canonId];
      if(prevW){
        prevW.count=(prevW.count||0)+(ww.count||0);
        prevW.lastWrong=Math.max(prevW.lastWrong||0,ww.lastWrong||0);
        prevW.lastReview=Math.max(prevW.lastReview||0,ww.lastReview||0);
        prevW.stage=Math.min(prevW.stage||0,ww.stage||0);
        prevW.knownStreak=Math.min(prevW.knownStreak||0,ww.knownStreak||0);
        if(ww.dueDate&&(!prevW.dueDate||ww.dueDate<prevW.dueDate))prevW.dueDate=ww.dueDate;
        prevW.meaning=mergeMeaningText(prevW.meaning,ww.meaning);
        if(!prevW.phonetic&&ww.phonetic)prevW.phonetic=ww.phonetic;
        prevW.ts=Math.max(prevW.ts||0,ww.ts||0);
      }else{
        ww.id=canonId;
        cleanWrong[canonId]=ww;
      }
      if(wid!==canonId){
        var tombKey=p+":"+wid;
        s.wrongDeleted[tombKey]=Math.max(s.wrongDeleted[tombKey]||0,ww.ts||0,1);
      }
    }
    s.wrong[p]=cleanWrong;
  });
  if(!s.course||typeof s.course!=="object"||Array.isArray(s.course))s.course={};
  /* 其余集合一并清洗：同步/旧版本写坏的条目（null、类型不对）在此截断，
     免得某一页渲染抛错整页卡死；正常数据一条不动。 */
  function isDateStr(v){ return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v); }
  if(!isDateStr(s.startDate))s.startDate="";
  if(!(typeof s.startTs==="number"&&isFinite(s.startTs)))s.startTs=0;
  ["a","b"].forEach(function(p){
    var n=+s.settings.dailyNew[p];
    s.settings.dailyNew[p]=(isFinite(n)&&n>=1&&n<=200)?Math.round(n):10;
    if(!s.settingsTs||typeof s.settingsTs!=="object")s.settingsTs={a:0,b:0};
    if(!(typeof s.settingsTs[p]==="number"&&isFinite(s.settingsTs[p])))s.settingsTs[p]=0;
  });
  if(!s.checkins||typeof s.checkins!=="object"||Array.isArray(s.checkins))s.checkins={};
  Object.keys(s.checkins).forEach(function(date){
    if(!isDateStr(date)){ delete s.checkins[date]; return; }
    var day=s.checkins[date];
    if(!day||typeof day!=="object"){ delete s.checkins[date]; return; }
    ["a","b"].forEach(function(p){
      var c=day[p]; if(!c)return;
      if(typeof c!=="object"){ delete day[p]; return; }
      if(!c.tasks||typeof c.tasks!=="object"||Array.isArray(c.tasks))c.tasks={};
      Object.keys(c.tasks).forEach(function(k){ c.tasks[k]=!!c.tasks[k]; });
      /* v37.1 每任务独立更新时间 taskTs；旧数据没有此字段时保留为空对象，
         合并时按 0 处理（见 mergeCheckin），不改动旧 tasks 本身。 */
      if(!c.taskTs||typeof c.taskTs!=="object"||Array.isArray(c.taskTs))c.taskTs={};
      Object.keys(c.taskTs).forEach(function(k){
        var tv=c.taskTs[k];
        if(!(typeof tv==="number"&&isFinite(tv)&&tv>0))delete c.taskTs[k];
      });
      c.done=!!c.done; c.makeup=!!c.makeup; c.confirmed=!!c.confirmed;
      /* v38.4 done/makeup/confirmed 各自的最后操作时间；旧数据没有时为 0，
         合并时按历史记录处理（见 mergeCheckin），不改动旧值本身 */
      ["doneTs","makeupTs","confirmedTs"].forEach(function(f){
        if(!(typeof c[f]==="number"&&isFinite(c[f])&&c[f]>0))delete c[f];
      });
      if(!(typeof c.ts==="number"&&isFinite(c.ts)))c.ts=0;
    });
  });
  s.messages=(Array.isArray(s.messages)?s.messages:[]).filter(function(m){
    return m&&typeof m==="object"&&m.id&&(m.from==="a"||m.from==="b")&&typeof m.text==="string";
  }).map(function(m){
    if(!(typeof m.ts==="number"&&isFinite(m.ts)))m.ts=0;
    return m;
  });
  s.wordPushes=(Array.isArray(s.wordPushes)?s.wordPushes:[]).filter(function(m){
    return m&&typeof m==="object"&&m.id&&(m.from==="a"||m.from==="b")&&(m.to==="a"||m.to==="b")&&m.from!==m.to;
  }).map(function(m){
    m.words=(Array.isArray(m.words)?m.words:[]).filter(function(w){return typeof w==="string"&&w.trim();}).slice(0,200);
    m.count=(typeof m.count==="number"&&isFinite(m.count)&&m.count>0)?Math.round(m.count):m.words.length;
    if(["sent","received","digested"].indexOf(m.status)<0)m.status="sent";
    if(!(typeof m.ts==="number"&&isFinite(m.ts)))m.ts=0;
    if(!(typeof m.statusTs==="number"&&isFinite(m.statusTs)))m.statusTs=m.ts;
    return m;
  }).sort(function(x,y){return (x.ts||0)-(y.ts||0);}).slice(-60);
  s.achievements=(Array.isArray(s.achievements)?s.achievements:[]).filter(function(a){
    return a&&typeof a==="object"&&a.id&&isFinite(+a.days)&&+a.days>=1;
  }).map(function(a){
    a.days=Math.round(+a.days);
    if(typeof a.reward!=="string")a.reward="";
    if(!(typeof a.ts==="number"&&isFinite(a.ts)))a.ts=0;
    return a;
  });
  if(!s.reviews||typeof s.reviews!=="object"||Array.isArray(s.reviews))s.reviews={};
  Object.keys(s.reviews).forEach(function(wk){
    var wkObj=s.reviews[wk];
    if(!wkObj||typeof wkObj!=="object"){ delete s.reviews[wk]; return; }
    ["a","b"].forEach(function(p){
      var r=wkObj[p]; if(!r)return;
      if(typeof r!=="object"){ delete wkObj[p]; return; }
      ["good","stuck","next"].forEach(function(f){ if(typeof r[f]!=="string")r[f]=""; });
      if(!(typeof r.ts==="number"&&isFinite(r.ts)))r.ts=0;
    });
  });
  ["vocabDeleted","achDeleted","wrongDeleted"].forEach(function(f){
    if(!s[f]||typeof s[f]!=="object"||Array.isArray(s[f]))s[f]={};
  });
  Object.keys(s.course).forEach(function(ck){
    var cObj=s.course[ck];
    if(!cObj||typeof cObj!=="object"){ delete s.course[ck]; return; }
    ["a","b"].forEach(function(p){
      var cp=cObj[p]; if(!cp)return;
      if(typeof cp!=="object"){ delete cObj[p]; return; }
      if(!cp.checks||typeof cp.checks!=="object"||Array.isArray(cp.checks))cp.checks={};
      if(!cp.answers||typeof cp.answers!=="object"||Array.isArray(cp.answers))cp.answers={};
      Object.keys(cp.answers).forEach(function(ak){
        var av=cp.answers[ak];
        if(!av||typeof av!=="object"||!isFinite(+av.v))delete cp.answers[ak];
      });
    });
  });
  if(!s.studyTime||typeof s.studyTime!=="object"||Array.isArray(s.studyTime))s.studyTime={a:{},b:{}};
  ["a","b"].forEach(function(p){
    if(!s.studyTime[p]||typeof s.studyTime[p]!=="object"||Array.isArray(s.studyTime[p]))s.studyTime[p]={};
    Object.keys(s.studyTime[p]).forEach(function(date){
      var m=+s.studyTime[p][date];
      if(!isDateStr(date)||!isFinite(m)||m<=0)delete s.studyTime[p][date];
      else s.studyTime[p][date]=Math.min(1440,Math.round(m));
    });
  });
  if(!s.mastery||typeof s.mastery!=="object"||Array.isArray(s.mastery))s.mastery={a:{},b:{}};
  ["a","b"].forEach(function(p){
    if(!s.mastery[p]||typeof s.mastery[p]!=="object"||Array.isArray(s.mastery[p]))s.mastery[p]={};
    Object.keys(s.mastery[p]).forEach(function(k){
      var m=s.mastery[p][k];
      if(!m||typeof m!=="object"||!isFinite(+m.level)){ delete s.mastery[p][k]; return; }
      m.level=Math.max(0,Math.min(4,Math.round(+m.level)));
      if(!(typeof m.ts==="number"&&isFinite(m.ts)))m.ts=0;
      if(typeof m.word!=="string")m.word=k;
    });
  });
  ["examRecords","listenRecords","speakRecords","aiRecords"].forEach(function(f){
    if(!s[f]||typeof s[f]!=="object"||Array.isArray(s[f]))s[f]={a:{},b:{}};
    ["a","b"].forEach(function(p){
      if(!s[f][p]||typeof s[f][p]!=="object"||Array.isArray(s[f][p]))s[f][p]={};
      Object.keys(s[f][p]).forEach(function(k){
        var r=s[f][p][k];
        if(!r||typeof r!=="object"){ delete s[f][p][k]; return; }
        if(!(typeof r.ts==="number"&&isFinite(r.ts)))r.ts=0;
        if(typeof r.text==="string")r.text=r.text.slice(0,f==="aiRecords"?6000:4000);
        if(typeof r.report==="string")r.report=r.report.slice(0,f==="aiRecords"?12000:4000);
        if(Array.isArray(r.log))r.log=r.log.slice(0,f==="aiRecords"?60:20);
        /* v38.3 正式练习稳定 ID/结构化分数：坏值清掉，统计时再派生/解析，历史记录本身保留 */
        ["practiceId","localPracticeId","savedId"].forEach(function(k){
          if(r[k]!==undefined&&(typeof r[k]!=="string"||r[k].length>160))delete r[k];
        });
        ["practiceTs","localTs","summaryTs"].forEach(function(k){
          if(r[k]!==undefined&&!(typeof r[k]==="number"&&isFinite(r[k])&&r[k]>0))delete r[k];
        });
        if(r.score&&typeof r.score==="object"){
          var sg=+r.score.got,sf=+r.score.full;
          if(isFinite(sg)&&isFinite(sf)&&sf>0&&sg>=0&&sg<=sf)r.score={got:sg,full:sf,pct:Math.round(sg/sf*100)};
          else delete r.score;
        }
        if(f==="aiRecords"&&Array.isArray(r.log))r.log=r.log.filter(function(m){
          return m&&typeof m.content==="string"&&(m.role==="user"||m.role==="assistant");
        }).map(function(m){ return {role:m.role,content:m.content.slice(0,6000),hidden:!!m.hidden,ts:(typeof m.ts==="number"&&isFinite(m.ts))?m.ts:0}; });
      });
    });
  });
  /* v40.47 AI 例句固定缓存（双人共享同步）：清洗坏条目，上限 3000 条按 ts 旧的先淘汰 */
  if(!s.aiExamples||typeof s.aiExamples!=="object"||Array.isArray(s.aiExamples))s.aiExamples={};
  Object.keys(s.aiExamples).forEach(function(k){
    var e=s.aiExamples[k];
    if(!e||typeof e!=="object"||typeof e.en!=="string"||!e.en||typeof e.zh!=="string"||!e.zh){ delete s.aiExamples[k]; return; }
    e.en=e.en.slice(0,200); e.zh=e.zh.slice(0,200);
    e.col=(Array.isArray(e.col)?e.col:[]).filter(function(c){return Array.isArray(c)&&c[0]&&c[1];}).slice(0,3)
      .map(function(c){return [String(c[0]).slice(0,60),String(c[1]).slice(0,40)];});
    if(!(typeof e.ts==="number"&&isFinite(e.ts)&&e.ts>0))e.ts=0;
  });
  var exKeys=Object.keys(s.aiExamples);
  if(exKeys.length>3000){
    exKeys.sort(function(x,y){return (s.aiExamples[y].ts||0)-(s.aiExamples[x].ts||0)||(x<y?-1:1);});
    exKeys.slice(3000).forEach(function(k){delete s.aiExamples[k];});
  }
  /* v40.55 音节拆分双人共享缓存：清洗坏条目，上限 8000 条按 ts 旧的先淘汰 */
  if(!s.syllableAi||typeof s.syllableAi!=="object"||Array.isArray(s.syllableAi))s.syllableAi={};
  Object.keys(s.syllableAi).forEach(function(k){
    var e=s.syllableAi[k];
    if(!/^[a-z]{3,}$/.test(k)||!e||typeof e!=="object"||typeof e.v!=="string"){ delete s.syllableAi[k]; return; }
    if(e.v!=="-"){ var segs=e.v.split("·");
      if(segs.length<2||segs.join("")!==k||segs.some(function(x){return !/^[a-z]+$/.test(x)||!/[aeiouy]/.test(x);})){ delete s.syllableAi[k]; return; } }
    if(!(typeof e.ts==="number"&&isFinite(e.ts)&&e.ts>0))e.ts=0;
  });
  var sylKeys=Object.keys(s.syllableAi);
  if(sylKeys.length>8000){
    sylKeys.sort(function(x,y){return (s.syllableAi[y].ts||0)-(s.syllableAi[x].ts||0)||(x<y?-1:1);});
    sylKeys.slice(8000).forEach(function(k){delete s.syllableAi[k];});
  }
  /* v40.55 查词/翻译双人共享缓存：清洗坏条目，上限 1000 条按 ts 旧的先淘汰 */
  if(!s.dictCache||typeof s.dictCache!=="object"||Array.isArray(s.dictCache))s.dictCache={};
  Object.keys(s.dictCache).forEach(function(k){
    var e=s.dictCache[k];
    if(!k||k.length>520||!e||typeof e!=="object"){ delete s.dictCache[k]; return; }
    ["word","phonetic","meaning","example","exampleZh","trans","source"].forEach(function(f){
      e[f]=typeof e[f]==="string"?e[f].slice(0,f==="example"||f==="trans"?600:200):""; });
    if(!e.meaning&&!e.trans){ delete s.dictCache[k]; return; }
    if(!(typeof e.ts==="number"&&isFinite(e.ts)&&e.ts>0))e.ts=0;
  });
  var dictKeys=Object.keys(s.dictCache);
  if(dictKeys.length>1000){
    dictKeys.sort(function(x,y){return (s.dictCache[y].ts||0)-(s.dictCache[x].ts||0)||(x<y?-1:1);});
    dictKeys.slice(1000).forEach(function(k){delete s.dictCache[k];});
  }
  /* v37.4 清洗 AI 删除墓碑，并去掉已被墓碑覆盖的记录（本地缓存/旧版本
     数据里两者并存时，刷新也不复活）。无墓碑的历史记录原样保留。 */
  if(!s.aiDeleted||typeof s.aiDeleted!=="object"||Array.isArray(s.aiDeleted))s.aiDeleted={};
  Object.keys(s.aiDeleted).forEach(function(k){
    var tv=s.aiDeleted[k];
    if(!/^[ab]:/.test(k)||!(typeof tv==="number"&&isFinite(tv)&&tv>0))delete s.aiDeleted[k];
  });
  s.aiDeleted=pruneAiDeleted(s.aiDeleted);
  ["a","b"].forEach(function(p){
    Object.keys(s.aiRecords[p]).forEach(function(k){
      var tomb=s.aiDeleted[p+":"+k];
      if(tomb&&tomb>=(s.aiRecords[p][k].ts||0))delete s.aiRecords[p][k];
    });
  });
  /* v38.4 清洗通用记录墓碑，并去掉已被墓碑覆盖的记录（本地缓存/旧版本
     数据两者并存时刷新也不复活）。无墓碑的历史记录原样保留。 */
  if(!s.recDeleted||typeof s.recDeleted!=="object"||Array.isArray(s.recDeleted))s.recDeleted={};
  Object.keys(s.recDeleted).forEach(function(k){
    var tv=s.recDeleted[k];
    if(!/^[ab]:(examRecords|listenRecords|speakRecords|course|reviews):/.test(k)||!(typeof tv==="number"&&isFinite(tv)&&tv>0))delete s.recDeleted[k];
  });
  s.recDeleted=pruneTombMap(s.recDeleted,REC_DELETED_MAX);
  ["examRecords","listenRecords","speakRecords"].forEach(function(f){
    ["a","b"].forEach(function(p){
      Object.keys(s[f][p]).forEach(function(k){
        var tomb=s.recDeleted[recTombKey(p,f,k)];
        if(tomb&&tomb>=(s[f][p][k].ts||0))delete s[f][p][k];
      });
    });
  });
  Object.keys(s.course).forEach(function(ck){
    ["a","b"].forEach(function(p){
      var cp=s.course[ck]&&s.course[ck][p]; if(!cp)return;
      Object.keys(cp.answers||{}).forEach(function(ak){
        var tomb=s.recDeleted[recTombKey(p,"course",ck+":"+ak)];
        if(tomb&&tomb>=(cp.answers[ak].ts||0))delete cp.answers[ak];
      });
    });
  });
  Object.keys(s.reviews).forEach(function(wk){
    ["a","b"].forEach(function(p){
      var r=s.reviews[wk]&&s.reviews[wk][p]; if(!r)return;
      var tomb=s.recDeleted[recTombKey(p,"reviews",wk)];
      if(tomb&&tomb>=(r.ts||0))delete s.reviews[wk][p];
    });
  });
  /* v40.70 旧18节进度迁移到84天日课：旧键快照映射到复用课新位置，只迁一次
     （course84 标记），旧键保留不删；同键复用课（w0d1/w0d2/w0d7/w6d1）原地不动。
     映射：家人w0d3→w1d1 点餐w0d4→w4d1 购物w0d5→w3d1 问路w0d6→w5d1
     时间w1d1→w2d1 吃喝健康w2d1→w7d1 过去w3d1→w1d6 工作w4d1→w9d1
     观点w5d1→w10d1 求助w7d1→w8d1 描述w8d1→w10d2 故事w9d1→w11d1
     社会w10d1→w8d2 总复习w11d1→w11d7 */
  if(!s.course84){
    var _oldCourse={};
    try{ _oldCourse=JSON.parse(JSON.stringify(s.course||{})); }catch(e){}
    [["w0d3","w1d1"],["w0d4","w4d1"],["w0d5","w3d1"],["w0d6","w5d1"],
     ["w1d1","w2d1"],["w2d1","w7d1"],["w3d1","w1d6"],["w4d1","w9d1"],
     ["w5d1","w10d1"],["w7d1","w8d1"],["w8d1","w10d2"],["w9d1","w11d1"],
     ["w10d1","w8d2"],["w11d1","w11d7"]].forEach(function(pair){
      if(_oldCourse[pair[0]])s.course[pair[1]]=_oldCourse[pair[0]];
    });
    s.course84=1;
  }
  return s;
}
var cacheFailNoted=false;
function cacheSave(forRoom,snapshot){ try{ var ok=storeSet("duo:state:"+(forRoom||room), JSON.stringify(snapshot||state)); if(ok===false&&!cacheFailNoted){cacheFailNoted=true; try{toast("⚠️ 本机缓存保存失败，关页前请等同步完成");}catch(_){}} }catch(e){} }
function cacheLoad(forRoom){ try{ var raw=storeGet("duo:state:"+(forRoom||room)); if(raw) return normalize(JSON.parse(raw)); }catch(e){} return null; }

/* ---------- merge (two people editing at once) ---------- */
function mergeCheckin(x,y){
  if(!x) return y; if(!y) return x;
  /* v37.1 任务按各自 taskTs 的最后操作时间合并，true/false 都能同步，
     取消勾选不会被另一端旧 true 覆盖。旧数据无 taskTs 时时间按 0：
     两边都是旧数据则同为 0、取 true（保留历史完成记录，与旧行为一致）；
     只要任一端用新版操作过（taskTs>0），就以那次操作为准。
     同一时间戳冲突时固定取 true：与合并顺序无关，两台设备结果一致，
     不会来回翻转。false 明确写回 tasks，不删键。 */
  var tasks={}, taskTs={}, keys={}, k;
  [x,y].forEach(function(c){
    for(k in (c.tasks||{})) keys[k]=1;
    for(k in (c.taskTs||{})) keys[k]=1;
  });
  for(k in keys){
    var xt=(x.taskTs&&x.taskTs[k])||0, yt=(y.taskTs&&y.taskTs[k])||0;
    var xv=!!(x.tasks&&x.tasks[k]), yv=!!(y.tasks&&y.tasks[k]);
    tasks[k] = xt>yt ? xv : yt>xt ? yv : (xv||yv);
    var mt=Math.max(xt,yt);
    if(mt>0) taskTs[k]=mt;
  }
  /* v38.4 done/confirmed 按各自最后操作时间合并（与 taskTs 同机制）：
     一端取消（false + 新时间戳）能压过另一端旧 true；两边都是旧数据
     （时间戳为 0）时取 OR 保留历史完成记录；同时间戳冲突固定取 true，
     与合并顺序无关。makeup 跟随 done 胜出的一端，避免取消后残留补卡标记。 */
  function lastOp(xv,xt,yv,yt){ return xt>yt?!!xv:yt>xt?!!yv:!!(xv||yv); }
  var xdt=x.doneTs||0, ydt=y.doneTs||0;
  var out={ tasks:tasks, taskTs:taskTs,
    done:lastOp(x.done,xdt,y.done,ydt),
    makeup:xdt>ydt?!!x.makeup:ydt>xdt?!!y.makeup:((x.makeup&&y.makeup)||(!!x.makeup&&!y.done)||(!!y.makeup&&!x.done)),
    confirmed:lastOp(x.confirmed,x.confirmedTs||0,y.confirmed,y.confirmedTs||0),
    ts:Math.max(x.ts||0,y.ts||0) };
  if(Math.max(xdt,ydt)>0)out.doneTs=Math.max(xdt,ydt);
  if(Math.max(x.makeupTs||0,y.makeupTs||0)>0)out.makeupTs=Math.max(x.makeupTs||0,y.makeupTs||0);
  if(Math.max(x.confirmedTs||0,y.confirmedTs||0)>0)out.confirmedTs=Math.max(x.confirmedTs||0,y.confirmedTs||0);
  return out;
}
function mergeStates(remote, local){
  var r=normalize(remote), l=normalize(local), out=defaultState(), d, p, i, id;
  /* v38.6 开始日期只在有日期的一侧里按 startTs 取胜，同 ts 取云端；
     本地自动默认值 startTs=0，不覆盖云端显式设置。 */
  var startSrc = !l.startDate?r:!r.startDate?l:((l.startTs||0)>(r.startTs||0)?l:r);
  out.startDate=startSrc.startDate||""; out.startTs=startSrc.startDate?(startSrc.startTs||0):0;
  ["a","b"].forEach(function(p){
    var src=(l.settingsTs[p]||0)>(r.settingsTs[p]||0)?l:r;
    out.settings.dailyNew[p]=src.settings.dailyNew[p]||10;
    out.settingsTs[p]=Math.max(r.settingsTs[p]||0,l.settingsTs[p]||0);
  });
  var dates={}; for(d in r.checkins)dates[d]=1; for(d in l.checkins)dates[d]=1;
  for(d in dates){ out.checkins[d]={};
    ["a","b"].forEach(function(p){ var m=mergeCheckin(r.checkins[d]&&r.checkins[d][p], l.checkins[d]&&l.checkins[d][p]); if(m)out.checkins[d][p]=m; });
  }
  var msgMap={}; r.messages.concat(l.messages).forEach(function(m){ if(m&&m.id)msgMap[m.id]=m; });
  out.messages=Object.keys(msgMap).map(function(k){return msgMap[k];}).sort(function(x,y){return (x.ts||0)-(y.ts||0);}).slice(-200);
  var pushMap={}; (r.wordPushes||[]).concat(l.wordPushes||[]).forEach(function(m){
    if(!m||!m.id)return;
    var cur=pushMap[m.id];
    if(!cur){ pushMap[m.id]=m; return; }
    var newer=(m.statusTs||m.ts||0)>=(cur.statusTs||cur.ts||0)?m:cur, older=newer===m?cur:m;
    var seenW={}, mergedWords=[];
    (older.words||[]).concat(newer.words||[]).forEach(function(w){ var k=w.toLowerCase(); if(!seenW[k]){seenW[k]=1;mergedWords.push(w);} });
    pushMap[m.id]=Object.assign({},older,newer,{words:mergedWords.slice(0,200),
      count:Math.max(older.count||0,newer.count||0,mergedWords.length),ts:Math.min(older.ts||newer.ts,newer.ts||older.ts)});
  });
  out.wordPushes=Object.keys(pushMap).map(function(k){return pushMap[k];}).sort(function(x,y){return (x.ts||0)-(y.ts||0);}).slice(-60);
  /* v38.4 墓碑合并取较大时间（此前 Object.assign 让本地旧墓碑覆盖远程新墓碑，
     已删单词/错词/成就可能被旧设备写回复活；与 aiDeleted 的 max 规则统一） */
  function mergeTombMax(a,b){ var o={}; [a||{},b||{}].forEach(function(src){ for(var tk in src)o[tk]=Math.max(o[tk]||0,src[tk]||0); }); return o; }
  out.vocabDeleted=mergeTombMax(r.vocabDeleted,l.vocabDeleted);
  ["a","b"].forEach(function(p){
    var map={};
    r.vocab[p].concat(l.vocab[p]).forEach(function(w){ if(!w||!w.id)return; if(!map[w.id]||(w.ts||0)>=(map[w.id].ts||0))map[w.id]=w; });
    out.vocab[p]=Object.keys(map).map(function(k){return map[k];}).filter(function(w){ return !(out.vocabDeleted[w.id] && out.vocabDeleted[w.id]>=(w.ts||0)); });
  });
  out.achDeleted=mergeTombMax(r.achDeleted,l.achDeleted);
  var achMap={}; r.achievements.concat(l.achievements).forEach(function(a){ if(!a||!a.id)return;
    var cur=achMap[a.id];
    /* v38.6 未改动的预设种子不压过已修改版本（旧版种子 ts=生成时间，
       新设备旧缓存也救得回来）；其余同 id 按 ts 大者胜。 */
    if(!cur||(isPresetSeed(cur)&&!isPresetSeed(a))||(isPresetSeed(cur)===isPresetSeed(a)&&(a.ts||0)>=(cur.ts||0)))achMap[a.id]=a; });
  out.achievements=Object.keys(achMap).map(function(k){return achMap[k];})
    .filter(function(a){ return !(out.achDeleted[a.id] && (out.achDeleted[a.id]>=(a.ts||0)||isPresetSeed(a))); })
    .sort(function(x,y){return x.days-y.days;});
  out.wrongDeleted=mergeTombMax(r.wrongDeleted,l.wrongDeleted);
  ["a","b"].forEach(function(p){
    var map={};
    [r.wrong[p],l.wrong[p]].forEach(function(src){ for(var id in src){ var w=src[id]; if(!w)continue;
      if(!map[id]) map[id]=Object.assign({},w);
      else { var m=map[id], newer=(w.ts||0)>=(m.ts||0)?w:m, older=newer===w?m:w;
        /* 复习状态（stage/dueDate/knownStreak/lastReview）以时间戳最新的一份为准；
           count/lastWrong 取较大值，避免一端答错次数被另一端旧数据盖掉。
           最新一份若是旧版页面写的（没有 stage/dueDate），先删掉旧排期再按它的
           knownStreak/lastWrong 重新推算，免得新旧排期混在一起 */
        var merged=Object.assign({},older,newer,{id:id,
          count:Math.max(m.count||0,w.count||0),lastWrong:Math.max(m.lastWrong||0,w.lastWrong||0),
          ts:Math.max(m.ts||0,w.ts||0)});
        if(newer.stage===undefined)delete merged.stage;
        if(newer.dueDate===undefined)delete merged.dueDate;
        if(newer.lastReview===undefined)delete merged.lastReview;
        map[id]=migrateWrong(merged); }
    }});
    out.wrong[p]={};
    for(var id2 in map){ if(!(out.wrongDeleted[p+":"+id2] && out.wrongDeleted[p+":"+id2]>=(map[id2].ts||0))) out.wrong[p][id2]=map[id2]; }
  });
  out.recDeleted=pruneTombMap(mergeTombMax(r.recDeleted,l.recDeleted),REC_DELETED_MAX);
  out.course84=Math.max(r.course84||0,l.course84||0);
  out.course={};
  var ckeys={}; for(d in (r.course||{}))ckeys[d]=1; for(d in (l.course||{}))ckeys[d]=1;
  for(d in ckeys){ out.course[d]={};
    ["a","b"].forEach(function(p){
      var x=(r.course[d]&&r.course[d][p])||null, y=(l.course[d]&&l.course[d][p])||null;
      if(!x&&!y)return;
      var checks={}, answers={}, k2;
      [x,y].forEach(function(src){ if(!src)return;
        for(k2 in (src.checks||{})){ var v=src.checks[k2]; if(checks[k2]===undefined||Math.abs(v)>Math.abs(checks[k2]))checks[k2]=v; }
        for(k2 in (src.answers||{})){ var a2=src.answers[k2];
          var ctomb=out.recDeleted[recTombKey(p,"course",d+":"+k2)];
          if(ctomb&&ctomb>=(a2.ts||0))continue; /* v38.4 重做清空的答案不被旧设备写回 */
          if(!answers[k2]||(a2.ts||0)>=(answers[k2].ts||0))answers[k2]=a2; }
      });
      out.course[d][p]={checks:checks,answers:answers,ts:Math.max(x?x.ts||0:0,y?y.ts||0:0)};
    });
  }
  out.mastery={a:{},b:{}};
  ["a","b"].forEach(function(p){
    var mk={}; for(d in r.mastery[p])mk[d]=1; for(d in l.mastery[p])mk[d]=1;
    for(d in mk){ var x=r.mastery[p][d], y=l.mastery[p][d];
      out.mastery[p][d]=!x?y:!y?x:((y.ts||0)>=(x.ts||0)?y:x); }
  });
  out.studyTime={a:{},b:{}};
  ["a","b"].forEach(function(p){
    var sd={}; for(d in r.studyTime[p])sd[d]=1; for(d in l.studyTime[p])sd[d]=1;
    for(d in sd)out.studyTime[p][d]=Math.max(r.studyTime[p][d]||0,l.studyTime[p][d]||0);
  });
  ["examRecords","listenRecords","speakRecords"].forEach(function(f){
    out[f]={a:{},b:{}};
    ["a","b"].forEach(function(p){
      var rk={}; for(d in (r[f]&&r[f][p]||{}))rk[d]=1; for(d in (l[f]&&l[f][p]||{}))rk[d]=1;
      for(d in rk){ var x=r[f][p][d], y=l[f][p][d];
        var m2=!x?y:!y?x:((y.ts||0)>=(x.ts||0)?y:x);
        var rtomb=out.recDeleted[recTombKey(p,f,d)];
        if(!(rtomb&&rtomb>=(m2.ts||0)))out[f][p][d]=m2; }
    });
  });
  /* v37.4 AI 记录合并：先合并墓碑（同键取较大时间），再按 ts 合并记录，
     最后墓碑 >= 记录 ts 的一律不保留——删除优先于删除前的旧记录，
     旧设备写回也不能复活；删除后新建（ts 更大）的记录正常保留。 */
  out.aiDeleted={};
  [r.aiDeleted||{},l.aiDeleted||{}].forEach(function(src){
    for(var tk in src)out.aiDeleted[tk]=Math.max(out.aiDeleted[tk]||0,src[tk]||0);
  });
  out.aiDeleted=pruneAiDeleted(out.aiDeleted);
  out.aiRecords={a:{},b:{}};
  ["a","b"].forEach(function(p){
    var ak={}; for(d in (r.aiRecords&&r.aiRecords[p]||{}))ak[d]=1; for(d in (l.aiRecords&&l.aiRecords[p]||{}))ak[d]=1;
    for(d in ak){ var x=r.aiRecords[p][d], y=l.aiRecords[p][d];
      var m=!x?y:!y?x:((y.ts||0)>=(x.ts||0)?y:x);
      var tomb=out.aiDeleted[p+":"+d];
      if(!(tomb&&tomb>=(m.ts||0)))out.aiRecords[p][d]=m; }
  });
  /* v40.47 AI 例句合并：双人并集；同词冲突取最早生成的一份固定下来（ts 小者胜，
     同 ts 按英文例句字典序，保证两端合并结果一致），之后不再变化。 */
  out.aiExamples={};
  [r.aiExamples||{},l.aiExamples||{}].forEach(function(src){
    for(var ek in src){ var ev=src[ek], cur=out.aiExamples[ek];
      if(!cur){ out.aiExamples[ek]=ev; continue; }
      var evTs=ev.ts||0, curTs=cur.ts||0;
      if(evTs&&(!curTs||evTs<curTs||(evTs===curTs&&String(ev.en)<String(cur.en))))out.aiExamples[ek]=ev;
    }
  });
  /* v40.55 音节/查词缓存合并：双人并集；同键冲突取最早生成的一份固定下来
     （ts 小者胜，同 ts 按内容字典序，保证两端合并结果一致），之后不再变化。 */
  [["syllableAi",function(v){return String(v.v||"");}],
   ["dictCache",function(v){return JSON.stringify([v.word||"",v.meaning||"",v.trans||""]);}]].forEach(function(spec){
    var field=spec[0], tie=spec[1]; out[field]={};
    [r[field]||{},l[field]||{}].forEach(function(src){
      for(var ck in src){ var cv=src[ck], cur=out[field][ck];
        if(!cur){ out[field][ck]=cv; continue; }
        var cvTs=cv.ts||0, curTs=cur.ts||0;
        if(cvTs&&(!curTs||cvTs<curTs||(cvTs===curTs&&tie(cv)<tie(cur))))out[field][ck]=cv;
      }
    });
  });
  var weeks={}; for(d in r.reviews)weeks[d]=1; for(d in l.reviews)weeks[d]=1;
  for(d in weeks){ out.reviews[d]={};
    ["a","b"].forEach(function(p){
      var x=r.reviews[d]&&r.reviews[d][p], y=l.reviews[d]&&l.reviews[d][p];
      var m=!x?y:!y?x:((y.ts||0)>=(x.ts||0)?y:x);
      var wtomb=out.recDeleted[recTombKey(p,"reviews",d)];
      if(m&&!(wtomb&&wtomb>=(m.ts||0)))out.reviews[d][p]=m;
    });
  }
  return out;
}

/* ---------- 同步中转 sync-proxy（v31 安全版引入，v32 未改） ----------
   前端不再直连数据库表：所有读写和轮询都 POST 到 Edge Function sync-proxy，
   由它校验房间码后在后端读写数据。房间码和使用方式不变，合并逻辑、离线兜底、
   同步状态提示不变。pull 返回 {data, updated_at}；push 传 {room,op:"push",data}。 */
var syncPolling=false, lastPullAt=0, lastCheckAt=0; /* v40.62 lastCheckAt: 上次轻量 check 时间 */
/* v40.63 同步链路调优：失败重试指数退避 8→16→32→60s 上限；online/回可见/手动同步重置。
   syncUserPending 标记本次保存由用户主动操作触发，只有这类才显示「同步中…」，
   后台轮询/check/缓存迁移/学习时长等静默保存不闪提示。 */
var syncRetryDelay=8000, syncUserPending=false;
function resetSyncBackoff(){ syncRetryDelay=8000; }
function scheduleSyncRetry(){
  var d=syncRetryDelay;
  syncRetryDelay=Math.min(60000,syncRetryDelay*2);
  clearTimeout(saveTimer); saveTimer=setTimeout(function(){ doSave(); },d);
  return d;
}
function syncCall(op,data,ctx,extra){
  ctx=ctx||roomCtx();
  var payload={room:ctx.room,op:op};
  if(op==="push"){ payload.data=data; if(extra&&extra.known_updated_at)payload.known_updated_at=extra.known_updated_at; }
  var ctl=(typeof AbortController!=="undefined")?new AbortController():null;
  /* v40.67 超时按 op 分档：check 轻量保持 8 秒快速失败走退避；pull/push 传整包
     约1.57MB，用户网络下 8 秒容易误杀，放宽到 25 秒。未知 op 按轻量 8 秒。 */
  var timeoutMs=(op==="pull"||op==="push")?25000:8000;
  var timer=ctl?setTimeout(function(){ try{ ctl.abort(); }catch(e){} },timeoutMs):null;
  return fetch(SB_URL+"/functions/v1/sync-proxy",{
      method:"POST",
      headers:{apikey:SB_KEY,Authorization:"Bearer "+SB_KEY,"Content-Type":"application/json"},
      body:JSON.stringify(payload),
      signal:ctl?ctl.signal:undefined
    }).then(function(res){
      return res.json().catch(function(){ return null; }).then(function(body){
        if(timer)clearTimeout(timer);
        if(!res.ok){
          var e=new Error((body&&body.error)||("http "+res.status));
          e.status=res.status;
          if(res.status===403&&ctxValid(ctx))setSync("房间码不对",true);
          throw e;
        }
        return body||{};
      });
    }).catch(function(e){ if(timer)clearTimeout(timer); if(e&&e.name==="AbortError")e.timeoutSec=timeoutMs/1000; throw e; });
}
function setSync(txt,warn){
  syncStatus=txt; syncWarn=!!warn;
  $("syncState").textContent=txt;
  $("syncBox").className="sync"+(warn?" warn":"");
  $("syncRoom").textContent=room?("房间 "+room+(warn?" · 点此重试":"")):"";
  renderBanner();
}
/* v40.57 滑动防跳：记录用户是否正在滑动/惯性滚动。后台刷新（同步完成、轮询到伙伴数据、
   例句预生成、音节补充、计时结束）走 renderBg——滑动中先排队，等停稳再渲染，
   不在滑动中途整页替换 DOM、不用 scrollTo 打断惯性。用户点按触发的 render 不受影响。 */
var lastScrollAt=0,touchScrolling=false,bgRenderPending=false,bgRenderTimer=0,preserveInnerOnce=false;
function userScrolling(){ return touchScrolling||(Date.now()-lastScrollAt<220); }
function scheduleBgFlush(){ if(bgRenderPending&&!bgRenderTimer)bgRenderTimer=setTimeout(flushBgRender,240); }
function flushBgRender(){
  bgRenderTimer=0;
  if(!bgRenderPending)return;
  if(userScrolling()){ scheduleBgFlush(); return; }
  bgRenderPending=false; preserveInnerOnce=true; render();
}
function renderBg(){
  if(document.body&&document.body.classList.contains("vocab-focus")){ render(); return; }
  if(userScrolling()){ bgRenderPending=true; scheduleBgFlush(); return; }
  preserveInnerOnce=true; render();
}
try{
  window.addEventListener("scroll",function(){ lastScrollAt=Date.now(); scheduleBgFlush(); },{passive:true});
  document.addEventListener("touchstart",function(){ touchScrolling=true; },{passive:true});
  document.addEventListener("touchend",function(){ touchScrolling=false; lastScrollAt=Date.now(); scheduleBgFlush(); },{passive:true});
  document.addEventListener("touchcancel",function(){ touchScrolling=false; lastScrollAt=Date.now(); scheduleBgFlush(); },{passive:true});
  window.addEventListener("wheel",function(){ lastScrollAt=Date.now(); scheduleBgFlush(); },{passive:true});
}catch(e){}
var lastBannerHtml=null,bannerTimer=0;
function renderBanner(){
  var b=$("banner"); if(!b)return;
  var html="";
  if(syncStatus==="房间码不对"){
    html='<div class="banner"><b>同步被拒绝：房间码不对。</b>你的数据先存在本机，不会丢。请确认和伙伴用的是同一个约定房间码，改对后重新进入即可同步；如果房间码没输错，点重新同步再试一次。<br><button class="btn sm" style="margin-top:10px" data-act="switch-identity">重新输房间码</button> <button class="btn sm line" style="margin-top:10px" data-act="sync-now">重新同步</button></div>';
  } else if(syncStatus==="离线待同步"){
    html='<div class="banner"><b>已进入房间，可以先学。</b>但云端同步没连上，伙伴暂时看不到你的打卡和单词；你的数据先存在本机，不会丢。'+
      (lastSyncError?'<br><span class="small">失败原因：'+esc(lastSyncError)+'</span>':"")+
      '<br>换个网络（比如关掉/打开代理、切 Wi-Fi 和流量）或稍等一会儿，点这里重试；还不行就把上面这行失败原因截图发给小何：<br><button class="btn sm" style="margin-top:10px" data-act="sync-now">重新同步</button></div>';
  }
  if(html===lastBannerHtml)return; /* 内容没变不碰 DOM，免得每次同步都引起重排 */
  if(userScrolling()){ /* 滑动中横幅出现/消失会把整页推走一截：等停稳再更新 */
    if(!bannerTimer)bannerTimer=setTimeout(function(){ bannerTimer=0; renderBanner(); },260);
    return;
  }
  var prevH=b.offsetHeight,y=window.scrollY||0;
  b.innerHTML=html; lastBannerHtml=html;
  var dh=b.offsetHeight-prevH;
  if(dh&&y>4)window.scrollTo(0,y+dh); /* 横幅高度变化时补偿滚动，视口内容不动 */
}
/* v38.6 稳定序列化比较：判断合并结果与云端内容是否一致。
   合并结果 != 云端 = 本地有云端没有的数据（自己未上传，或被对方整包覆盖抹掉），
   必须回推且不能显示已同步。 */
function canonStr(v){
  if(v===null||typeof v!=="object")return JSON.stringify(v);
  if(Array.isArray(v))return "["+v.map(canonStr).join(",")+"]";
  return "{"+Object.keys(v).sort().map(function(k){return JSON.stringify(k)+":"+canonStr(v[k]);}).join(",")+"}";
}
function cloneJson(v){ return JSON.parse(JSON.stringify(v)); }
function mergedDiffersFromRemote(remote){
  var merged=mergeStates(cloneJson(remote),cloneJson(state));
  return {merged:merged,differs:canonStr(merged)!==canonStr(normalize(cloneJson(remote)))};
}
function pullRemote(ctx){
  ctx=ctx||roomCtx();
  return syncCall("pull",null,ctx).then(function(body){
    if(!ctxValid(ctx))throw staleCtxError();
    lastPullAt=Date.now(); lastCheckAt=lastPullAt;
    remoteUpdatedAt=body.updated_at||"";
    var d=body.data;
    /* 中转在无数据时返回 {data:{},updated_at:null}，按「云端还没有数据」处理 */
    if(d&&typeof d==="object"&&!Array.isArray(d)&&Object.keys(d).length)return d;
    return null;
  });
}
/* v40.62 轻量 check：只问云端 updated_at，不拉整包（整包约1.5MB，每10秒轮询是
   Supabase Egress 超限主因）。新版 sync-proxy 对 op:"check" 只返回 {updated_at}；
   旧版后端不认识 check 会返回400，调用方捕获后回退原 pull 流程，同步不断。 */
function checkRemote(ctx){
  ctx=ctx||roomCtx();
  return syncCall("check",null,ctx).then(function(body){
    if(!ctxValid(ctx))throw staleCtxError();
    lastCheckAt=Date.now();
    return body||{};
  });
}
function remoteFromBody(body){
  var d=body&&body.data;
  if(d&&typeof d==="object"&&!Array.isArray(d)&&Object.keys(d).length)return d;
  return null;
}
function pushRemote(ctx,round){
  ctx=ctx||roomCtx(); round=round||0;
  if(!ctxValid(ctx))return Promise.reject(staleCtxError());
  /* v40.65 op 合并：push 带 known_updated_at（本地已知的云端版本），后端先比对
     云端 updated_at：一致直接写、不一致返回 {conflict:true,data,updated_at} 不写入。
     正常保存因此只有 1 个 push 请求（不再 preCheck）。冲突时 mergeStates 合并
     云端数据后带新 known 再 push，最多重试 2 轮。旧后端忽略 known_updated_at
     照常写入、返回 ok，前端行为不变（请求数要等后端部署后才真正降到 1）。
     v37.1：记下调用瞬间 localVersion 为本次实际上传版本，成功后才推进
     syncedVersion，保存期间的新修改版本更高、不会被误报已同步。 */
  var uploadVersion=localVersion;
  var known=remoteUpdatedAt||"";
  return syncCall("push",state,ctx,known?{known_updated_at:known}:null).then(function(body){
    if(!ctxValid(ctx))throw staleCtxError();
    if(body&&body.conflict){
      if(round>=2)throw new Error("同步冲突，请稍后再试");
      var remote=remoteFromBody(body);
      if(remote) state=mergeStates(remote,state);
      initSharedDefaults();
      remoteUpdatedAt=body.updated_at||"";
      cacheSave();
      return pushRemote(ctx,round+1);
    }
    if(uploadVersion>syncedVersion)syncedVersion=uploadVersion;
    dirty=localVersion>syncedVersion;
    var ua=(body&&body.updated_at)||"";
    if(ua){ remoteUpdatedAt=ua; lastCheckAt=Date.now(); }
    return {version:uploadVersion,updated_at:ua};
  });
}
function markSynced(){
  /* 还有未上传的本地修改时绝不显示已同步 */
  if(localVersion>syncedVersion){
    dirty=true;
    if(syncUserPending&&syncStatus!=="房间码不对") setSync("同步中…",false);
    return;
  }
  dirty=false; saveQueued=false; lastSyncError=""; resetSyncBackoff(); var d=new Date();
  lastSyncAt=String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");
  setSync("已同步 "+lastSyncAt,false);
}
function saveSoon(quiet){
  cacheSave(); markDirty();
  if(!quiet){ syncUserPending=true; if(syncStatus!=="房间码不对") setSync("同步中…",false); }
  clearTimeout(saveTimer); saveTimer=setTimeout(function(){ doSave(); },300);
}
/* v38.6 保存合并规则沿用 mergeStates 逐数据项规则（时间戳最后操作胜、
   删除墓碑优先、两人数据按人分开）；v40.65 起正常保存 1 个 push 完成，
   冲突由后端返回云端数据、前端合并再推，轮询 check 继续兜底。 */
function syncAttempt(attempt,ctx){
  ctx=ctx||roomCtx();
  /* v40.65 正常保存只走 1 个 push（带 known_updated_at，后端比对版本，冲突返回
     云端数据前端合并再推）。preCheck 只在首次进入房间、尚无 remoteUpdatedAt
     时做（先确认云端状态再初始化共同设置/合并）；已有已知版本时不再 preCheck。 */
  if(remoteUpdatedAt){
    initSharedDefaults();
    if(!ctxValid(ctx))return Promise.reject(staleCtxError());
    return pushRemote(ctx).then(function(){
      if(!ctxValid(ctx))throw staleCtxError();
      return true;
    });
  }
  var preCheck=checkRemote(ctx).then(function(body){
    if(!ctxValid(ctx))throw staleCtxError();
    if(body&&"data" in body){ /* 后端把 check 当 pull 返回整包：直接当 pull 用 */
      lastPullAt=Date.now(); remoteUpdatedAt=body.updated_at||"";
      return remoteFromBody(body);
    }
    if(body&&body.updated_at&&remoteUpdatedAt&&body.updated_at===remoteUpdatedAt)return null;
    return pullRemote(ctx);
  }).catch(function(e){
    if((e&&e.staleCtx)||(e&&e.status===403)||!ctxValid(ctx))throw e;
    return pullRemote(ctx); /* 旧后端 check 报错：回退原整包 pull，同步不断 */
  });
  return preCheck.then(function(remote){
    if(!ctxValid(ctx))throw staleCtxError();
    if(remote) state=mergeStates(remote,state);
    initSharedDefaults(); /* pull 已确认云端后才初始化缺失的共同设置 */
    if(!ctxValid(ctx))throw staleCtxError();
    return pushRemote(ctx);
  }).then(function(pushRes){
    if(!ctxValid(ctx))throw staleCtxError();
    return true;
  });
}
function doSave(ctx){
  ctx=ctx||roomCtx();
  if(!room||!state||!ctxValid(ctx)) return Promise.resolve(false);
  if(saving){ saveQueued=true; return Promise.resolve(false); } /* 保存进行中：记队列，结束后由下面续传，不并发推送 */
  if(syncPolling){ saveQueued=true; clearTimeout(saveTimer); saveTimer=setTimeout(function(){ doSave(); },900); return Promise.resolve(false); }
  saving=true; savingGen=ctx.gen; saveQueued=false;
  var showSync=syncUserPending; syncUserPending=false;
  if(showSync&&syncStatus!=="房间码不对") setSync("同步中…",false);
  return syncAttempt(0,ctx).then(function(ok){
    if(!ctxValid(ctx))return false;
    saving=false; cacheSave();
    if(ok&&localVersion<=syncedVersion&&!saveQueued){
      clearTimeout(saveTimer); markSynced(); renderBg(); return true;
    }
    if(ok){
      /* 保存期间又有新修改/排队请求：不报已同步，立即续传最新数据 */
      dirty=true; if(showSync)setSync("同步中…",false); renderBg(); return doSave();
    }
    /* 未解决：保持待同步，指数退避重试，不显示已同步 */
    if(localVersion<=syncedVersion)markDirty();
    dirty=true; setSync("离线待同步",true); renderBg();
    scheduleSyncRetry();
    return false;
  }).catch(function(e){
    if((e&&e.staleCtx)||!ctxValid(ctx))return false; /* 旧房间响应丢弃，不碰新房间状态 */
    /* 失败保留本地数据与待同步标记，不回滚；退避重试，online/手动/回可见立即重试 */
    saving=false;
    if(localVersion<=syncedVersion)markDirty(); /* 确保恢复网络后一定续传 */
    dirty=true; noteSyncError(e); cacheSave();
    if(e&&e.status===403) renderBanner(); else setSync("离线待同步",true);
    renderBg();
    if(!(e&&e.status===403))scheduleSyncRetry(); /* 房间码不对不自动重试，等用户改码/手动同步 */
    return false;
  });
}
/* 轮询也走中转 pull（全量数据），所以节流：默认距上次拉取至少 45 秒才再拉，
   切回页面时至少间隔 15 秒；页面隐藏时不拉。手动「立即同步」不受节流影响。 */
function applyPolledRemote(remote,ctx){
  if(!remote){
    /* 云端为空但本地有数据/待同步：推上去（doSave 内会初始化缺失设置） */
    if(dirty||localVersion>syncedVersion){ doSave(); return; }
    if(syncWarn&&syncStatus!=="房间码不对")markSynced();
    return;
  }
  var chk=mergedDiffersFromRemote(remote);
  var before=canonStr(state);
  state=chk.merged; cacheSave();
  var changed=canonStr(state)!==before;
  if(chk.differs||dirty||localVersion>syncedVersion){
    /* v38.6 本地有云端没有的数据（未上传或被整包覆盖）：回推补齐，
       回推确认前不显示已同步 */
    if(changed)renderBg();
    doSave();
    return;
  }
  if(changed)renderBg();
  if(syncWarn||syncStatus!=="房间码不对")markSynced();
}
function pollRemote(minGap){
  var ctx=roomCtx();
  if(!room||!state||saving||syncPolling) return;
  if(typeof document!=="undefined"&&document.hidden) return;
  var gap=(typeof minGap==="number")?minGap:20000;
  if(Date.now()-lastCheckAt<gap){ if(dirty)doSave(); return; }
  syncPolling=true; pollingGen=ctx.gen;
  /* v40.62 轮询先轻量 check（只回 updated_at，几十字节）：版本没变就不拉整包；
     变了才 pull 合并。旧后端不支持 check（400）或返回整包时回退原 pull 流程。 */
  checkRemote(ctx).then(function(body){
    if(!ctxValid(ctx))return null;
    if(body&&"data" in body){
      lastPullAt=Date.now(); remoteUpdatedAt=body.updated_at||"";
      return remoteFromBody(body);
    }
    if(body&&body.updated_at&&remoteUpdatedAt&&body.updated_at===remoteUpdatedAt){
      syncPolling=false;
      if(dirty||localVersion>syncedVersion)doSave(); /* 云端没变、本地有新数据：直接推，不拉整包 */
      else if(syncWarn&&syncStatus!=="房间码不对")markSynced();
      return undefined; /* 版本一致：本轮结束，不拉整包 */
    }
    return pullRemote(ctx);
  }).catch(function(e){
    if((e&&e.staleCtx)||(e&&e.status===403)||!ctxValid(ctx))throw e;
    return pullRemote(ctx); /* 旧后端 check 报错：回退整包 pull */
  }).then(function(remote){
    if(remote===undefined||!ctxValid(ctx))return;
    syncPolling=false;
    applyPolledRemote(remote,ctx);
  }).catch(function(e){
    if((e&&e.staleCtx)||!ctxValid(ctx))return;
    syncPolling=false; noteSyncError(e);
    if(e&&e.status===403) renderBanner(); else setSync("离线待同步",true);
  });
}
function joinRoom(newRoom,newMe){
  var roomChanged=newRoom!==room;
  if(roomChanged&&state&&room)cacheSave(room,state); /* 切房前落盘旧房间 */
  clearTimeout(saveTimer);
  if(roomChanged){ roomGen++; saving=false; syncPolling=false; saveQueued=false; localVersion=0; syncedVersion=0; dirty=false; lastPullAt=0; lastCheckAt=0; remoteUpdatedAt=""; resetSyncBackoff(); syncUserPending=false; importPreview=null; pasteBusy=false; pasteReady=false; pasteOwner=""; pasteOwnerRoom=""; if(typeof aiBusy!=="undefined")aiBusy={}; }
  room=newRoom; me=newMe; urlRoom=newRoom; urlRoomMismatch=false;
  /* v37.5 切换身份时清掉上一身份的 AI 错误/重试载荷/草稿，
     避免新身份点到旧身份的重试、把旧内容存进自己名下；
     在途请求不受影响，返回时按其冻结的发起身份归属。 */
  aiErr={}; aiSpeakRetryKind={}; essayLastPayload=null; trgLastPayload=null;
  aiDraftChat=""; aiDraftSpeak="";
  storeSet("duo:room",room); storeSet("duo:me",me);
  vocabView=me; reviewView=me; dataView=me; importTarget="me"; wrongPage=1; wrongListMode="due";
  var cached=cacheLoad();
  state=cached||defaultState();
  /* v38.6 pull 之前不预填开始日期/预设种子：新设备本地默认值不能覆盖云端。
     有缓存时记待同步（可能含上次未传修改）；无缓存等 doSave pull 后再初始化。 */
  if(cached)markDirty();
  /* 先本地进入（不被云端拉取堵在门口），渲染成功再关弹窗；同步在后台进行 */
  render(); closeModal(); resetQueue(); setSync("同步中…",false);
  toast("已进入房间 "+room+"，正在和云端同步…");
  var joinCtx=roomCtx();
  doSave(joinCtx).then(function(ok){
    if(!ctxValid(joinCtx))return;
    resetQueue(); render();
    if(ok)toast("已进入房间 "+room+"，和伙伴输同一个房间码就能同步");
    else toast(syncStatus==="房间码不对"?"已进入房间，但房间码不对、同步被拒绝，看页面上方提示":"已进入房间（本机模式），同步没连上，点页面上方「重新同步」");
  });
}

/* ---------- speech：统一语音管理（v29） ----------
   全站只有一个发音入口 speak()/speakSeq()，单词、例句、日常课程、考研句子、
   听力、口语角色扮演都经这里，共享同一份设置（口音/语速/美英发音人/角色绑定，本地保存）：
   - 单个单词：有道词典真人录音（英/美两版），失败自动回退语音合成；
   - 句子：浏览器 SpeechSynthesis 合成（不是真人录音，音质取决于设备发音人）。
   播放新内容自动停上一条、绝不重叠；底部悬浮条统一暂停/继续/重播/停止；
   切页/切后台自动停；角色扮演用队列等上一句读完再读下一句；失败有明确提示。 */
var cachedVoices=[];
function refreshVoices(){
  try{ var vs=speechSynthesis.getVoices(); if(vs&&vs.length)cachedVoices=vs; }catch(e){}
  return cachedVoices;
}
function accentLang(accent){ return (accent||cardAccent)==="us"?"en-US":"en-GB"; }
function setSpeakAccent(a){ cardAccent=a==="gb"?"gb":"us"; storeSet("duo:speakAccent",cardAccent); pickCache.key=""; stopWordAudio(); try{if(speechSynthesis.speaking||speechSynthesis.pending)speechSynthesis.cancel();}catch(e){} } /* v40.4 切口音先停旧音频/合成音，防旧口音残响；新音频 URL 带 type 参数、缓存按 URL 区分不会串 */
function voiceQuality(v){
  /* v39.7 iOS 音质等级主要在 voiceURI（如 com.apple.voice.compact/enhanced.en-US.Samantha），
     名称通常只有人名；质量判断以 URI 为准，名称为辅 */
  var u=((v&&v.voiceURI)||"").toLowerCase(), n=((v&&v.name)||"").toLowerCase();
  if(/compact/.test(u)||/compact/.test(n))return "compact";
  if(/premium|enhanced/.test(u))return "enhanced";
  if(/premium|enhanced|natural|neural/.test(n))return "enhanced";
  return "";
}
/* v40.31 只确认女声：设备无性别字段，按系统发音人通行命名识别；
   未知性别一律不算确认女声，自动/手动/试听/回退都不得使用，更不得交系统默认（可能是男声） */
var FEMALE_VOICE_RE=/\b(samantha|ava|allison|susan|zira|karen|moira|tessa|fiona|serena|kate|aria|jenny|libby|sonia|martha|veena|joanna|emma|amy|hazel|catherine|nicky|noelle|zoe|matilda|emily|stephanie|joelle|salli|kendra|kimberly|ivy|nicole|michelle|ana|maisie|female|woman)\b|google uk english female|google us english/;
var MALE_VOICE_RE=/\b(daniel|alex|ryan|arthur|oliver|rishi|brian|matthew|george|aaron|gordon|evan|james|nathan|david|fred|eddy|reed|rocko|guy|christopher|eric|roger|steffan|thomas|andrew|justin|joey|russell|geraint|william|male|man)\b|google uk english male/;
function voiceGender(v){ var n=(((v&&v.name)||"")+" "+((v&&v.voiceURI)||"")).toLowerCase().replace(/[-_.]/g," "); if(FEMALE_VOICE_RE.test(n))return "female"; if(MALE_VOICE_RE.test(n))return "male"; return ""; }
/* v40.32 iPhone Safari 常只把 Samantha 等女声以 compact URI 暴露给网页，即使系统已下载优化音质；
   v40.31 一刀切排除 compact 导致下拉显示无 en-US 发音人。改为分级：优先非 compact 女声，
   该口音没有非 compact 女声时才允许 compact 女声兜底（仍是确认女声，绝不用男声/系统默认）。 */
function isQualifiedFemale(v,lang,allowCompact){
  if(!v||voiceGender(v)!=="female")return false;
  if(voiceQuality(v)==="compact"&&!allowCompact)return false;
  if(/eloquence|espeak|festival|albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|junior|organ|princess|ralph|trinoids|whisper|zarvox|kathy|grandma|grandpa|sandy|shelley/.test((v.name||"").toLowerCase()))return false;
  if(lang&&voiceLangNorm(v)!==String(lang).replace(/_/g,"-").toLowerCase())return false;
  return true;
}
function hasNonCompactFemale(lang){ return refreshVoices().some(function(v){return isQualifiedFemale(v,lang,false);}); }
function femaleOk(v,lang){ return isQualifiedFemale(v,lang,!hasNonCompactFemale(lang)); }
function noFemaleToast(accent){
  toast("这台设备没有可确认的"+(accent==="gb"?"英式":"美式")+"女声，已停止播放（不会用男声代替）。请在系统设置里下载/启用增强版英语女声后重试");
}
function voiceScore(v,lang){
  var vl=(v.lang||"").replace(/_/g,"-").toLowerCase();
  if(vl.indexOf("en")!==0)return -1000; /* 只用英语发音人，绝不误调中文发音人读英文 */
  var s=vl===lang.toLowerCase()?120:0;
  var n=(v.name||"").toLowerCase();
  if(/google/.test(n))s+=60;
  else if(/microsoft/.test(n))s+=55;
  var q=voiceQuality(v);
  if(q==="enhanced")s+=60; /* 增强/高级版：URI 标记为准 */
  if(/siri/.test(n))s+=40;
  /* 人名只作弱参考（降权）：同名可能是 compact 也可能是 enhanced，不能靠名字猜质量 */
  if(/samantha|daniel|serena|kate|alex|aria|jenny|libby|sonia|ryan|karen|tessa|fiona|arthur|martha|oliver|moira|veena|rishi|joanna|emma|amy|brian|matthew|george|hazel|susan|catherine|ava|allison|nicky|aaron|gordon|evan|noelle|zoe|matilda|james|emily|stephanie|joelle|nathan/.test(n))s+=10;
  if(v.localService===false)s+=20; /* 在线高质量音色（Google 等）通常比本机压缩音清楚 */
  if(q==="compact")s-=220; /* 压缩版低码率：自动选音不强制指定，交给系统默认（见 pickVoice） */
  if(/eloquence|espeak|festival/.test(n))s-=140;
  if(/albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|junior|organ|princess|ralph|trinoids|whisper|zarvox|\bfred\b|kathy|eddy|\bflo\b|grandma|grandpa|\breed\b|rocko|sandy|shelley/.test(n))s-=160;
  if(/david/.test(n))s-=10; /* 旧版微软音色偏闷 */
  /* v40.31 自动选音只选女声：已知女声名大加分、已知男声名大扣分（扣到自动阈值 60 以下，
     不会被自动选中，宁可交系统默认也不自动选男声）；未知性别不加不扣，排在已知女声之后。
     手动指定走 manualVoice 优先返回，不受此评分影响。设备不提供性别字段，
     只能按系统发音人的通行命名识别（Samantha/Ava 等为各系统女声，Daniel/Alex 等为男声） */
  if(voiceGender(v)==="female")s+=90;
  if(voiceGender(v)==="male")s-=320;
  /* v39.7 取消 default 惩罚：系统默认英语音是系统调校过的，不应被推开 */
  return s;
}
/* 发音人一律以设备 getVoices() 实际返回的列表为准，不写死名单、不按名字猜性别
   （设备不提供性别信息）。选择结果按 voiceURI 保存，刷新后恢复。 */
function voiceId(v){ return v?(v.voiceURI||v.name):""; }
function voiceLangNorm(v){ var l=((v&&v.lang)||"").replace(/_/g,"-").toLowerCase(); if(l==="en-us"||l==="en-gb")return l; var m=/en[-_](us|gb)\b/i.exec((v&&v.voiceURI)||""); if(m)return "en-"+m[1].toLowerCase(); return l; }
function findVoice(id){
  if(!id)return null;
  var vs=cachedVoices.length?cachedVoices:refreshVoices();
  for(var i=0;i<vs.length;i++)
    if(voiceId(vs[i])===id||vs[i].name===id)return vs[i];
  return null;
}
/* 旧版只存了一个发音人：列表加载后按它的语言迁到美式/英式对应槽位，不丢用户选择 */
function cleanVoiceSlots(){
  if(!cachedVoices.length)refreshVoices();
  if(!cachedVoices.length)return;
  var changed=false;
  ["us","gb"].forEach(function(acc){
    var id=voiceSlots[acc+"-female"]; if(!id)return;
    var v=findVoice(id);
    if(v&&!femaleOk(v,accentLang(acc))){ delete voiceSlots[acc+"-female"]; changed=true; }
  });
  Object.keys(voiceSlots).forEach(function(k){ if(!/-female$/.test(k)){delete voiceSlots[k];changed=true;} });
  if(changed){storeSet("duo:voiceSlots",JSON.stringify(voiceSlots)); pickCache.key="";}
}
function migrateLegacyVoice(){
  cleanVoiceSlots();
  /* v40.29 旧配置分别迁移：speakVoiceUS→美式槽、speakVoiceGB→英式槽、speakVoiceName 按其语言入槽；
     槽位已有新配置不覆盖；发音人列表未加载/找不到时保留旧值等 voiceschanged 再迁，
     迁移成功（或已被新配置取代/音质不可用）后才清理对应旧键 */
  if(!speakVoiceUS&&!speakVoiceGB&&!speakVoiceName)return;
  if(!cachedVoices.length)refreshVoices();
  if(!cachedVoices.length)return;
  var changed=false;
  function mig(id,acc){
    if(!id)return id;
    var v=findVoice(id);
    if(!v)return id;
    var vl=voiceLangNorm(v), want=acc==="gb"?"en-gb":"en-us";
    if(vl===want&&femaleOk(v,want)&&!voiceSlots[acc+"-female"]){
      voiceSlots[acc+"-female"]=voiceId(v); changed=true;
    }
    return "";
  }
  var us=mig(speakVoiceUS,"us"); if(us!==speakVoiceUS){speakVoiceUS=us;storeSet("duo:speakVoiceUS",us);}
  var gb=mig(speakVoiceGB,"gb"); if(gb!==speakVoiceGB){speakVoiceGB=gb;storeSet("duo:speakVoiceGB",gb);}
  if(speakVoiceName){
    var nv=findVoice(speakVoiceName);
    if(nv){
      var nvl=voiceLangNorm(nv), nacc=nvl==="en-gb"?"gb":nvl==="en-us"?"us":"";
      if(nacc&&femaleOk(nv,accentLang(nacc))&&!voiceSlots[nacc+"-female"]){
        voiceSlots[nacc+"-female"]=voiceId(nv); changed=true;
      }
      speakVoiceName=""; storeSet("duo:speakVoiceName","");
    }
  }
  if(changed){storeSet("duo:voiceSlots",JSON.stringify(voiceSlots)); pickCache.key="";}
}
function englishVoices(accent){
  var lang=accent?accentLang(accent):accentLang();
  function tier(allowCompact){ return refreshVoices().filter(function(v){
      var vl=voiceLangNorm(v);
      return (vl==="en-us"||vl==="en-gb")&&(!accent||vl===lang.toLowerCase())&&isQualifiedFemale(v,vl,allowCompact);
    }).sort(function(a,b){ return voiceScore(b,lang)-voiceScore(a,lang); }); }
  var strict=tier(false);
  if(accent)return strict.length?strict:tier(true);
  /* 无口音参数（列表总览）：某口音只有 compact 女声时也展示，避免误报没有 */
  var out=strict.slice();
  ["en-us","en-gb"].forEach(function(l){ if(!strict.some(function(v){return voiceLangNorm(v)===l;})) out=out.concat(tier(true).filter(function(v){return voiceLangNorm(v)===l;})); });
  return out.sort(function(a,b){ return voiceScore(b,lang)-voiceScore(a,lang); });
}
function manualVoice(lang,gender){
  var acc=lang.toLowerCase()==="en-gb"?"gb":"us"; var id=voiceSlots[acc+"-female"]||"";
  var v=findVoice(id);
  return femaleOk(v,lang)?v:null;
}
function roleVoiceId(role){ return role==="A"?roleVoiceA:role==="B"?roleVoiceB:""; }
/* 选音：角色绑定优先，其次该口音手动选择，都没有才自动挑最清楚的
   （基础分>=60 才算清晰，compact 等低质音不凑数）。结果缓存，
   同一设置下发音人保持稳定、不跳来跳去。 */
var pickCache={key:"",voice:null};
function pickVoice(lang,role,gender){ role=null;
  /* 缓存键含发音人 URI 构成摘要：列表长度不变但构成变化（如下载增强版替换压缩版）时重新选音 */
  var uriSig=cachedVoices.map(function(v){return voiceId(v);}).join(",");
  var key=lang+"|female|"+JSON.stringify(voiceSlots)+"|"+uriSig;
  if(pickCache.key===key)return pickCache.voice;
  refreshVoices();
  var picked=null;
  if(role){
    var rv=findVoice(roleVoiceId(role));
    /* v40.4 角色绑定也必须与当前口音一致：美式时绑定的英式发音人不再跨口音顶替，
       否则 makeUtterance 的 lang 会被带成 en-GB，美式设置听起来却是英音 */
    if(femaleOk(rv,lang))picked=rv;
  }
  if(!picked)picked=manualVoice(lang,gender);
  if(!picked){
    var vs=cachedVoices, best=null, bestScore=-1000, wantLang=String(lang||"").replace(/_/g,"-").toLowerCase();
    for(var i=0;i<vs.length;i++){
      /* v39.8 自动选音严格限定当前口音（美式 en-US / 英式 en-GB）：
         另一口音即使是 enhanced 也不跨口音自动选择；当前口音无可用音时
         picked 保持 null，交给 utterance.lang 对应的系统默认声音。
         手动选择/角色绑定在上面已优先，不受此限制影响 */
      if(voiceLangNorm(vs[i])!==wantLang||!femaleOk(vs[i],lang))continue;
      var sc=voiceScore(vs[i],lang);
      if(sc>bestScore){ bestScore=sc; best=vs[i]; }
    }
    /* 只用高质量音色：最高分不到 60、或最高分者仍是 compact 压缩版，都不指定音色，
       让系统按 lang 选它自己的默认音，通常比强制指定压缩音清楚。
       手动选择/角色绑定在上面已优先返回，不受此限制影响 */
    picked=(best&&femaleOk(best,lang))?best:null; /* 无合格女声返回 null，调用方提示，绝不交系统默认 */
  }
  pickCache={key:key,voice:picked};
  return picked;
}
function voiceSame(a,b){ return voiceId(a)===voiceId(b); }
/* v39.7 角色 B 不再变调（原 0.9 在 iOS 上发闷、机械）：音调恒为 1.0 保持自然，
   A/B 区分靠绑定不同发音人；同音色时靠对话上下文区分，不靠变调假装另一个人 */
function rolePitch(role,lang){ return 1; }
function speakRateLabel(mode){ return mode==="fast"?"稍快":mode==="normal"?"正常":"慢速"; }
/* 语速三档（慢速/正常/稍快）：v39.7 正常档回到系统原生 1.0（原 0.92/听力 0.95 变速损自然度）；
   慢速保留 0.82/听力 0.85 给跟读，稍快不变。全部共用同一设置 */
function speakRateFor(text,kind){
  var table=kind==="listen"?[0.85,1.0,1.08]:[0.82,1.0,1.05];
  return table[speakRateMode==="fast"?2:speakRateMode==="normal"?1:0];
}
/* 朗读前清洗（所有入口共用）：模板占位符（+ 地点 / ___ / sb. / sth.）、中文、斜杠、
   省略号、括号、引号都会让英文合成语音跳过整句或直接不出声，朗读前一律换成能读的英文；
   显示文本不变。占位符换成自然的填充词，整句读起来是完整句子。 */
var SPEAK_FILLERS=[["名词/动词-ing","something"],["动词-ing","doing something"],["性格形容词","friendly"],
  ["被强调的部分","this"],["时间/地点","tomorrow"],["名词","something"],["动词","do it"],["形容词","good"],
  ["地点","this place"],["职业","a teacher"],["考试","an exam"],["原因","I love it"],["性格","kind"],
  ["食物","this"],["东西","this"],["配料","onions"],["尺码","a bigger size"],["颜色","another color"],
  ["条件","it rains"],["频率","every day"],["方面","English"],["事情","this"],["行业","this field"],
  ["房间","a room"],["话题","English"],["中文","this"],["数字","five"],["时间","seven"],["人","my friend"],
  ["场合","this"],["票","a ticket"],["词","this"]];
function speakTextFor(text,kind){
  var t=String(text||"").trim();
  if(!t)return "";
  t=t.replace(/[‘’]/g,"'").replace(/[“”"]/g,"")
     .replace(/\bMr\./g,"Mr").replace(/\bMrs\./g,"Mrs").replace(/\bMs\./g,"Ms").replace(/\bDr\./g,"Dr")
     .replace(/\be\.g\./gi,"for example").replace(/\bi\.e\./gi,"that is")
     .replace(/\bsb\./gi,"somebody").replace(/\bsth\./gi,"something")
     .replace(/\bsb\b/gi,"somebody").replace(/\bsth\b/gi,"something")
     .replace(/\s*&\s*/g," and ")
     /* v39.7 金额/百分比展开成词，不再被符号清洗删掉（价格、百分比是听力高频信息） */
     /* v39.8 金额支持千位分隔符（$1,200 / £1,500.50 / ¥10,000）：朗读前去掉逗号，
        页面显示文字不变；小数与百分比处理保留 */
     .replace(/(\$|£|¥)\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)/g,function(m,sym,num){
       return num.replace(/,/g,"")+" "+(sym==="$"?"dollars":sym==="£"?"pounds":"yuan");
     })
     .replace(/(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*%/g,function(m,num){
       return num.replace(/,/g,"")+" percent";
     })
     .replace(/%/g," percent ").replace(/\$/g," dollars ");
  SPEAK_FILLERS.forEach(function(f){ t=t.split(f[0]).join(f[1]); });
  t=t.replace(/_{2,}/g,", ")
     .replace(/\.\.\./g,"…").replace(/…/g,". ")
     .replace(/\s*[—–]\s*/g,", ")
     .replace(/\b(is|are)\/(is|are)\b/g,"$1")
     .replace(/\s*\/\s*/g,", ")
     .replace(/[一-鿿㐀-䶿]+/g," ")
     .replace(/[()]/g,", ") /* 括号转逗号保留停顿，不直接删 */
     .replace(/[+*#>✓✗•·|\\^~`@#&=<>[\]{}]/g," ")
     .replace(/\s+/g," ")
     .replace(/\s+([,.!?;:])/g,"$1")
     .replace(/([.!?])(\s*[.!?])+/g,"$1")
     .replace(/,\s*([.!?])/g,"$1")
     .replace(/^[,.;:\s]+/,"").replace(/[,;:\s]+$/,"")
     .trim();
  if(!/[A-Za-z]/.test(t))return "";
  if(kind==="course"||kind==="listen"||/\s/.test(t)){
    if(!/[.!?]$/.test(t))t+=".";
  }
  return t;
}
function makeUtterance(text,lang,kind,noVoice,opts){
  opts=opts||{};
  var u=new SpeechSynthesisUtterance(speakTextFor(text,kind));
  u.lang=lang; u.rate=speakRateFor(text,kind); u.volume=1;
  u.pitch=opts.role?rolePitch(opts.role,lang):1;
  /* v40.31 noVoice 参数保留兼容但不再绕过女声限制：重试也必须用合格女声 */
  var v=opts.voiceId?findVoice(opts.voiceId):pickVoice(lang,opts.role,opts.gender);
  if(!femaleOk(v,lang))return null;
  u.voice=v; u.lang=String(v.lang).replace(/_/g,"-"); u.pitch=1;
  return u;
}
/* ---------- 统一播放状态：悬浮控制条（暂停/继续/重播/停止）+ 队列 ---------- */
var speakSeqId=0;
var voiceUI={busy:false,paused:false,label:"",last:null,queue:[],resumeFn:null,token:0};
function voiceBarEl(){
  var bar=document.getElementById("voiceBar");
  if(bar)return bar;
  bar=document.createElement("div"); bar.id="voiceBar"; bar.className="voice-bar"; bar.style.display="none";
  bar.innerHTML='<span class="voice-bar-label" id="voiceBarLabel"></span>'+
    '<button data-vact="pause" id="voiceBarPause" aria-label="暂停或继续朗读">⏸ 暂停</button>'+
    '<button data-vact="replay" aria-label="重新播放">↻ 重播</button>'+
    '<button data-vact="stop" aria-label="停止朗读">⏹ 停止</button>';
  document.body.appendChild(bar);
  bar.addEventListener("click",function(e){
    var b=e.target.closest?e.target.closest("[data-vact]"):null; if(!b)return;
    var a=b.getAttribute("data-vact");
    if(a==="pause")togglePauseSpeak();
    else if(a==="stop")stopSpeak();
    else if(a==="replay")replaySpeak();
  });
  return bar;
}
function voiceBarSync(){
  var bar=voiceBarEl();
  if(!voiceUI.busy){ bar.style.display="none"; return; }
  bar.style.display="flex";
  var lb=document.getElementById("voiceBarLabel"), pb=document.getElementById("voiceBarPause");
  if(lb)lb.textContent=(voiceUI.paused?"⏸ 已暂停 · ":"🔊 正在朗读 · ")+voiceUI.label;
  if(pb)pb.textContent=voiceUI.paused?"▶ 继续":"⏸ 暂停";
  var lpb=document.getElementById("lsPauseBtn");
  if(lpb)lpb.textContent=(voiceUI.busy&&voiceUI.paused)?"▶ 继续":"⏸ 暂停";
}
function voiceBegin(token,label,last){
  voiceUI.busy=true; voiceUI.paused=false; voiceUI.token=token; voiceUI.label=label||"";
  if(last)voiceUI.last=last;
  voiceBarSync();
}
function voiceDone(token){
  if(token!==speakSeqId)return;
  voiceUI.busy=false; voiceUI.paused=false; voiceUI.resumeFn=null;
  try{ if(typeof lsState!=="undefined"){ lsState.playing=false; lsState.paused=false; } }catch(e){}
  voiceBarSync();
  var next=voiceUI.queue.shift(), rest=voiceUI.queue.slice();
  if(next){ speak(next.text,next.accent,next.kind,{role:next.role,voiceId:next.voiceId}); voiceUI.queue=rest.concat(voiceUI.queue); }
}
function voiceFailToast(){
  toast("发音没播出来：检查手机静音/音量，或在语音设置里换个发音人再试");
}
/* 暂停不依赖 speechSynthesis.pause()（iOS Safari 上经常暂停后恢复不了）：
   暂停=停掉当前句并记住位置，继续=从当前句开头重读，听力逐句/整段都适用；
   单词真人录音则真暂停、真继续。 */
function togglePauseSpeak(){
  if(!voiceUI.busy)return;
  if(voiceUI.paused){
    voiceUI.paused=false; voiceBarSync();
    try{ if(typeof lsState!=="undefined")lsState.paused=false; }catch(e){}
    var fn=voiceUI.resumeFn; voiceUI.resumeFn=null;
    if(fn)fn();
  }else{
    voiceUI.paused=true; voiceBarSync();
    try{ if(typeof lsState!=="undefined")lsState.paused=true; }catch(e){}
    if(wordAudio&&!wordAudio.paused){ try{wordAudio.pause();}catch(e){} }
    else{ try{speechSynthesis.cancel();}catch(e){} }
  }
}
function replaySpeak(){
  var last=voiceUI.last; if(!last)return;
  voiceUI.queue=[];
  if(last.type==="seq")speakSeq(last.list.slice(),0,undefined,last.accent,last.kind,null,false,{role:last.role,voiceId:last.voiceId});
  else speak(last.text,last.accent,last.kind,{role:last.role,voiceId:last.voiceId});
}
function stopSpeak(){
  speakSeqId++; voiceUI.queue=[]; voiceUI.busy=false; voiceUI.paused=false; voiceUI.resumeFn=null;
  stopWordAudio();
  try{speechSynthesis.cancel();}catch(e){}
  try{ if(typeof lsState!=="undefined"){ lsState.playing=false; lsState.paused=false; } }catch(e){}
  voiceBarSync();
}
/* 发声必须同步发生在点击手势里：iOS Safari 对 setTimeout 后才 speak 的调用常常静默丢弃，
   这正是「有些句子点读没声音」的主因之一。所以不再等 voices 加载（列表没回来就先用
   lang 让系统选默认音，后台继续刷新），cancel 后也不延迟、立刻 speak；
   万一仍被吞（Chrome cancel 后吞句/选中的音色不可用），看门狗没真正开始
   就用不指定音色的纯净 utterance 重试一次，再不行明确提示。 */
function speakNow(u){
  try{
    if(speechSynthesis.speaking||speechSynthesis.pending)speechSynthesis.cancel();
  }catch(e){}
  speechSynthesis.speak(u);
}
function speakOne(text,lang,kind,token,onDone,opts){
  var started=false, retried=false, finished=false;
  function finish(ok){
    if(finished||token!==speakSeqId)return; finished=true;
    if(!ok)voiceFailToast();
    if(onDone)onDone(); else voiceDone(token);
  }
  function attempt(noVoice){
    started=false;
    refreshVoices(); pickCache.key="";
    var u=makeUtterance(text,lang,kind,false,opts);
    if(!u){ noFemaleToast(lang.toLowerCase()==="en-gb"?"gb":"us"); finish(true); return; }
    u.onstart=function(){ started=true; };
    u.onend=function(){ if(!voiceUI.paused)finish(true); else voiceUI.resumeFn=function(){ finish(true); }; };
    u.onerror=function(ev){
      var err=ev&&ev.error;
      if(err==="interrupted"||err==="canceled")return; /* 被新点读/停止/暂停打断，正常 */
      if(token!==speakSeqId||voiceUI.paused)return;
      if(!retried){ retried=true; try{ attempt(false); }catch(e){ finish(false); } }
      else finish(false);
    };
    voiceUI.resumeFn=function(){ if(token===speakSeqId)attempt(false); };
    speakNow(u);
    setTimeout(function(){
      if(token!==speakSeqId||started||finished||voiceUI.paused)return;
      try{ if(speechSynthesis.speaking||speechSynthesis.pending){ started=true; return; } }catch(e){}
      if(!retried){ retried=true; try{ attempt(false); }catch(e){ finish(false); } }
      else finish(false);
    },900);
  }
  attempt(false);
}
/* 单词真人发音：单个单词优先播有道词典真人录音（type=1 英音 / type=2 美音），
   比合成音清楚自然；加载失败、超时没开始播，自动回退语音合成，不会没声音。
   短语和句子仍走合成。手动发音人/角色绑定只对合成音生效，真人录音不换发音人。
   自动发音、点词查义、课程单词都经 speak() 走这里。 */
var wordAudio=null;
function dictWordOf(text){
  var t=String(text||"").trim().replace(/^[^A-Za-z]+|[^A-Za-z]+$/g,"");
  return /^[A-Za-z][A-Za-z'-]*$/.test(t)?t.toLowerCase():"";
}
function dictAudioUrl(word,accent){
  return "https://dict.youdao.com/dictvoice?audio="+encodeURIComponent(word)+"&type="+((accent||cardAccent)==="us"?2:1);
}
function stopWordAudio(){
  if(wordAudio){ try{wordAudio.pause();}catch(e){} wordAudio=null; }
}
function speakWordAudio(word,accent,kind,token){
  var done=false, started=false;
  function fallback(){
    if(done||token!==speakSeqId||voiceUI.paused)return; /* 已被新的点读取代/已暂停，不回退抢声 */
    done=true; stopWordAudio();
    if(Date.now()-(speakWordAudio._toastAt||0)>30000){ speakWordAudio._toastAt=Date.now();
      toast("真人音频没播出来，已切换在线发音"); }
    /* v40.60 此前回退本地女声：iPhone 上常无合格女声（尤其英式），回退等于静默，
       表现为有些词自动发音不读。改先走在线 TTS（有缓存、失败再回退本地女声），保证出声 */
    try{ speakTTS(word,accent,kind,token,null); }catch(e){ voiceDone(token); }
  }
  try{
    stopWordAudio();
    try{ if(speechSynthesis.speaking||speechSynthesis.pending)speechSynthesis.cancel(); }catch(e){}
    var a=new Audio(dictAudioUrl(word,accent));
    wordAudio=a;
    a.playbackRate=speakRateMode==="slow"?0.85:speakRateMode==="fast"?1.1:1;
    try{ a.preservesPitch=true; }catch(e){}
    a.onplaying=function(){ started=true; };
    a.onloadedmetadata=function(){ if(isFinite(a.duration)&&a.duration>0&&a.duration<0.12)fallback(); }; /* v40.60 极短/空音频视为无声文件，回退 */
    a.onended=function(){ if(!started){ fallback(); return; } done=true; if(wordAudio===a)wordAudio=null; voiceDone(token); };
    a.onerror=fallback;
    voiceUI.resumeFn=function(){ if(token===speakSeqId){ var p=a.play(); if(p&&p.catch)p.catch(fallback); } };
    var p=a.play();
    if(p&&p.catch)p.catch(fallback);
    setTimeout(function(){ if(!started&&!voiceUI.paused)fallback(); },2500); /* v40.60 此前 readyState>=2 就不回退：加载了却不播/无声的词会一直静默 */
  }catch(e){ fallback(); }
}

/* v40.33 DeepSeek TTS：句子优先走 tts-proxy（Stella 女声/Tide 男声，Key 在后端 Secrets），
   失败回退本地合格女声；单词仍有道真人录音（speakWordAudio 不变，其失败回退本地女声）。
   同文本+同音色缓存 blob URL，重播/重复点读不重复请求计费；语速用 playbackRate。
   v40.55：音频 blob 另存本机 IndexedDB 持久缓存（上限 200 条/约 60MB，按最近使用淘汰），
   刷新/重开页面后听过的句子直接读本机缓存，不再重复请求计费；IndexedDB 不可用时
   自动回退原来的内存缓存（上限 60 条），发音功能不受影响。 */
var ttsCache={}, ttsCacheKeys=[], ttsDbPromise=null;
function ttsDb(){
  if(ttsDbPromise)return ttsDbPromise;
  ttsDbPromise=new Promise(function(resolve){
    try{
      if(typeof indexedDB==="undefined"||!indexedDB){ resolve(null); return; }
      var req=indexedDB.open("duo-tts-cache",1);
      req.onupgradeneeded=function(){ try{ req.result.createObjectStore("tts",{keyPath:"key"}); }catch(e){} };
      req.onsuccess=function(){ resolve(req.result); };
      req.onerror=function(){ resolve(null); };
      req.onblocked=function(){ resolve(null); };
    }catch(e){ resolve(null); }
  });
  return ttsDbPromise;
}
function ttsDbReq(mode,fn){
  return ttsDb().then(function(db){
    if(!db)return null;
    return new Promise(function(resolve){
      try{
        var tx=db.transaction("tts",mode), req=fn(tx.objectStore("tts"));
        if(!req){ resolve(null); return; }
        req.onsuccess=function(){ resolve(req.result); };
        req.onerror=function(){ resolve(null); };
        tx.onabort=function(){ resolve(null); };
      }catch(e){ resolve(null); }
    });
  }).catch(function(){ return null; });
}
function ttsPersistGet(key){
  var get=ttsDbReq("readonly",function(store){ return store.get(key); }).then(function(rec){
    if(rec&&rec.blob&&rec.blob.size>=100){
      ttsDbReq("readwrite",function(store){ return store.put({key:key,blob:rec.blob,ts:Date.now()}); }); /* 更新最近使用时间 */
      return rec.blob;
    }
    return null;
  });
  /* IndexedDB 卡住时不等它，超时就走网络，免得发音一直没声音 */
  return Promise.race([get,new Promise(function(res){ setTimeout(function(){res(null);},2000); })]);
}
function ttsPersistPrune(){
  return ttsDbReq("readonly",function(store){ return store.getAll(); }).then(function(all){
    if(!all||!all.length)return;
    all.sort(function(x,y){ return (y.ts||0)-(x.ts||0); });
    var bytes=0, drop=[];
    all.forEach(function(rec,i){
      bytes+=(rec.blob&&rec.blob.size)||0;
      if(i>=200||bytes>60*1024*1024)drop.push(rec.key);
    });
    if(drop.length)ttsDbReq("readwrite",function(store){
      drop.forEach(function(k){ try{store.delete(k);}catch(e){} }); return null; });
  });
}
function ttsPersistPut(key,blob){
  ttsDbReq("readwrite",function(store){ return store.put({key:key,blob:blob,ts:Date.now()}); })
    .then(function(){ ttsPersistPrune(); });
}
function ttsMemPut(key,url){
  ttsCache[key]=Promise.resolve(url);
  if(ttsCacheKeys.indexOf(key)<0)ttsCacheKeys.push(key);
  if(ttsCacheKeys.length>60){ var old=ttsCacheKeys.shift(); var op=ttsCache[old]; delete ttsCache[old];
    if(op&&op.then)op.then(function(u){try{URL.revokeObjectURL(u);}catch(e){}}); }
}
function ttsFetchUrl(text){
  var key=ttsVoice+"|"+text;
  if(ttsCache[key])return ttsCache[key];
  var pr=ttsPersistGet(key).then(function(cachedBlob){
    if(cachedBlob){ var hitUrl=URL.createObjectURL(cachedBlob); ttsMemPut(key,hitUrl); return hitUrl; }
    var ctl=(typeof AbortController!=="undefined")?new AbortController():null;
    var timer=ctl?setTimeout(function(){try{ctl.abort();}catch(e){}},20000):null;
    return fetch(SB_URL+"/functions/v1/tts-proxy",{
      method:"POST",
      headers:{apikey:SB_KEY,Authorization:"Bearer "+SB_KEY,"Content-Type":"application/json"},
      body:JSON.stringify({room:room,text:text,voice:ttsVoice}),
      signal:ctl?ctl.signal:undefined
    }).then(function(res){
      if(timer)clearTimeout(timer);
      if(!res.ok)throw new Error("tts http "+res.status);
      return res.blob();
    }).then(function(blob){
      if(!blob||blob.size<100)throw new Error("tts empty");
      var url=URL.createObjectURL(blob);
      ttsMemPut(key,url);
      ttsPersistPut(key,blob); /* 存本机持久缓存，刷新后重听不重复计费 */
      return url;
    }).catch(function(e){ if(timer)clearTimeout(timer); throw e; });
  }).catch(function(e){ delete ttsCache[key]; throw e; });
  ttsCache[key]=pr;
  return pr;
}
function speakTTS(text,accent,kind,token,onDone){
  var clean=speakTextFor(text,kind);
  if(!clean){ if(onDone)onDone(); else voiceDone(token); return; }
  if(clean.length>950){ /* tts-proxy 上限 1000 字：超长分段逐段 TTS */
    var parts=splitSpeakChunks(clean,kind), idx=0;
    (function step(){ if(token!==speakSeqId)return;
      if(idx>=parts.length){ if(onDone)onDone(); else voiceDone(token); return; }
      speakTTS(parts[idx++],accent,kind,token,step); })();
    return;
  }
  var done=false;
  function fallback(){
    if(done||token!==speakSeqId)return; done=true; stopWordAudio();
    if(voiceUI.paused){ voiceUI.resumeFn=function(){ if(token===speakSeqId)speakOne(clean,accentLang(accent),kind,token,onDone); }; return; }
    if(Date.now()-(speakTTS._toastAt||0)>30000){ speakTTS._toastAt=Date.now();
      toast("在线发音失败，已切换本地女声"); }
    try{ speakOne(clean,accentLang(accent),kind,token,onDone); }
    catch(e){ if(onDone)onDone(); else voiceDone(token); }
  }
  ttsFetchUrl(clean).then(function(url){
    if(done||token!==speakSeqId)return;
    try{ if(speechSynthesis.speaking||speechSynthesis.pending)speechSynthesis.cancel(); }catch(e){}
    stopWordAudio();
    var a=new Audio(url); wordAudio=a;
    a.playbackRate=speakRateFor(clean,kind);
    try{ a.preservesPitch=true; }catch(e){}
    a.onended=function(){ if(done)return; done=true; if(wordAudio===a)wordAudio=null;
      if(onDone)onDone(); else voiceDone(token); };
    a.onerror=fallback;
    voiceUI.resumeFn=function(){ if(token!==speakSeqId||done)return;
      var p=a.play(); if(p&&p.catch)p.catch(function(){ if(!voiceUI.paused)fallback(); }); };
    if(voiceUI.paused)return; /* 暂停中不自动播，继续时 resumeFn 播放 */
    var p=a.play();
    if(p&&p.catch)p.catch(function(){ if(!voiceUI.paused&&token===speakSeqId)fallback(); });
  }).catch(fallback);
}
/* 长文本分句：整段塞给合成器在部分机型会被截断/不出声。按句拆、相邻短句合并到
   约 150 字符以内（不切得支离破碎）；单句超长（考研长难句）再按逗号/分号等
   从句边界拆，句间留停顿。单词不走这里，保持清晰、无多余停顿。 */
function splitSpeakChunks(text,kind){
  var clean=speakTextFor(text,kind);
  if(!clean)return [];
  if(clean.length<=150)return [clean];
  var sents=clean.match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[clean], pieces=[];
  sents.forEach(function(s){
    s=s.trim(); if(!s)return;
    if(s.length<=150){ pieces.push(s); return; }
    var clauses=s.match(/[^,;:]+[,;:]+|[^,;:]+$/g)||[s], cur="";
    clauses.forEach(function(c){
      c=c.trim(); if(!c)return;
      if(cur&&(cur+" "+c).length>150){ pieces.push(cur); cur=c; }
      else cur=cur?cur+" "+c:c;
    });
    if(cur)pieces.push(cur);
  });
  var out=[], cur2="";
  pieces.forEach(function(p){
    if(cur2&&(cur2+" "+p).length>150){ out.push(cur2); cur2=p; }
    else cur2=cur2?cur2+" "+p:p;
  });
  if(cur2)out.push(cur2);
  return out;
}
function speak(text,accent,kind,opts){
  if(!text||!String(text).trim())return;
  accent=(accent==="us"||accent==="gb")?accent:cardAccent; kind=kind||"course";
  if(opts&&opts.queue&&voiceUI.busy){ voiceUI.queue.push({text:text,accent:accent,kind:kind,role:opts.role,voiceId:opts.voiceId}); return; }
  voiceUI.queue=[]; stopWordAudio(); try{if(speechSynthesis.speaking||speechSynthesis.pending)speechSynthesis.cancel();}catch(e){}
  /* 指定了角色/试听发音人时走合成音（真人单词录音没法换发音人）；其余单词仍是真人录音 */
  var dw=(!opts||!opts.voiceId)?dictWordOf(text):""; /* v40.26 单词有道真人 */
  var token=++speakSeqId;
  voiceBegin(token,String(text).trim().slice(0,42),{type:"one",text:text,accent:accent,kind:kind,role:opts&&opts.role,voiceId:opts&&opts.voiceId});
  if(dw){ speakWordAudio(dw,accent,kind,token); return; }
  stopWordAudio();
  var chunks=splitSpeakChunks(text,kind);
  if(!chunks.length){ voiceDone(token); toast("这句没有可朗读的英文"); return; }
  try{
    refreshVoices();
    if(opts&&opts.voiceId){ /* 本地发音人试听：必须听本地女声，不走在线 TTS */
      if(chunks.length===1)speakOne(chunks[0],accentLang(accent),kind,token,null,opts);
      else speakSeq(chunks,0,token,accent,kind,null,true,opts);
    }else if(chunks.length===1)speakTTS(chunks[0],accent,kind,token,null);
    else speakSeq(chunks,0,token,accent,kind,null,true,opts);
  }catch(e){ voiceDone(token); toast("这个浏览器不支持语音合成，换 Safari / Chrome 打开再听"); }
}
function speakSeq(list,i,seqId,accent,kind,onDone,internal,opts){
  if(i===0&&seqId===undefined){
    seqId=++speakSeqId; voiceUI.queue=[]; stopWordAudio(); try{if(speechSynthesis.speaking||speechSynthesis.pending)speechSynthesis.cancel();}catch(e){}
    voiceBegin(seqId,"整段朗读（"+list.length+" 句）",{type:"seq",list:list.slice(),accent:accent||cardAccent,kind:kind||"course",role:opts&&opts.role,voiceId:opts&&opts.voiceId});
  }
  if(seqId!==speakSeqId)return;
  accent=accent||cardAccent; kind=kind||"course";
  if(i>=list.length){ if(onDone)onDone(); else voiceDone(seqId); return; }
  var lang=accentLang(accent);
  try{
    refreshVoices();
    var item=list[i], itemText=typeof item==="string"?item:item.text;
    var itemRole=(item&&item.role)||(opts&&opts.role);
    var text=speakTextFor(itemText,kind);
    if(!text){ speakSeq(list,i+1,seqId,accent,kind,onDone,internal,opts); return; }
    var advanced=false, started=false, retried=false, ended=false;
    function next(){
      if(advanced)return; advanced=true;
      if(i>=list.length-1){ if(onDone)onDone(); else voiceDone(seqId); return; } /* 最后一句读完立刻收尾，不多停 */
      var pauseMs=/[,;:]$/.test(text)?260:(kind==="listen"?550:420); /* 句间合理停顿，换人说话不黏连 */
      setTimeout(function(){
        if(seqId!==speakSeqId)return;
        if(voiceUI.paused){ voiceUI.resumeFn=function(){ speakSeq(list,i+1,seqId,accent,kind,onDone,internal,opts); }; return; }
        speakSeq(list,i+1,seqId,accent,kind,onDone,internal,opts);
      },pauseMs);
    }
    function attempt(noVoice){
      if(!(opts&&opts.voiceId)){ /* v40.33 句子优先在线 TTS，失败在 speakTTS 内回退本地女声再 next */
        voiceUI.resumeFn=function(){ if(seqId===speakSeqId&&!ended)attempt(false); };
        speakTTS(text,accent,kind,seqId,function(){ ended=true;
          if(seqId===speakSeqId&&!voiceUI.paused)next();
          else if(seqId===speakSeqId)voiceUI.resumeFn=function(){ if(seqId===speakSeqId)next(); }; });
        return;
      }
      started=false; advanced=false;
      refreshVoices(); pickCache.key="";
      var u=makeUtterance(text,lang,kind,false,{role:itemRole,voiceId:opts&&opts.voiceId,gender:opts&&opts.gender});
      if(!u){ if(!speakSeq._toasted){speakSeq._toasted=true; noFemaleToast(accent);} next(); return; }
      u.onstart=function(){ started=true; };
      u.onend=function(){ ended=true; if(seqId===speakSeqId&&!voiceUI.paused)next(); else if(seqId===speakSeqId)voiceUI.resumeFn=function(){ if(seqId===speakSeqId)next(); }; };
      u.onerror=function(ev){
        var err=ev&&ev.error;
        if(err==="interrupted"||err==="canceled")return;
        if(seqId!==speakSeqId||voiceUI.paused)return;
        if(!retried){ retried=true; try{ attempt(false); }catch(e){ next(); } }
        else{ if(!speakSeq._toasted){ speakSeq._toasted=true; voiceFailToast(); } next(); } /* 单句实在播不了就跳下一句，不卡死整段 */
      };
      voiceUI.resumeFn=function(){ if(seqId!==speakSeqId)return; if(ended)next(); else attempt(false); };
      if(i===0&&!noVoice&&!internal)speakNow(u);
      else if(i===0&&!noVoice){ try{ if(speechSynthesis.speaking||speechSynthesis.pending)speechSynthesis.cancel(); }catch(e){} speechSynthesis.speak(u); }
      else speechSynthesis.speak(u);
      setTimeout(function(){
        if(seqId!==speakSeqId||advanced||started||voiceUI.paused)return;
        try{ if(speechSynthesis.speaking||speechSynthesis.pending){ started=true; return; } }catch(e){}
        if(!retried){ retried=true; try{ attempt(false); }catch(e){ next(); } }
        else if(!advanced){ if(!speakSeq._toasted){ speakSeq._toasted=true; voiceFailToast(); } next(); }
      },900);
    }
    if(i===0)speakSeq._toasted=false;
    attempt(false);
  }catch(e){ if(onDone)onDone(); else voiceDone(seqId); }
}
/* ---------- 语音设置面板（课程/听力/口语/考研共用同一份设置） ----------
   发音人列表动态读取这台设备实际支持的英语发音人（getVoices），不写死名单；
   美式/英式分别选，角色 A/B 分别绑定，每个发音人可单独试听确认。
   设备不提供性别信息，所以不标注男女声——选哪个发音人就用哪个，试听为准。 */
function voiceTag(v){
  var parts=[String(v.lang||"").replace(/_/g,"-")];
  parts.push(v.localService===false?"在线发音人":v.localService===true?"本地发音人":"已可用");
  var q=voiceQuality(v); if(q==="enhanced")parts.push("增强版"); else if(q==="compact")parts.push("压缩版");
  if(v.default)parts.push("系统默认");
  return parts.join(" · ");
}
function voiceBadges(v){
  var id=voiceId(v), h="";
  [["us","female","美式女声"],["gb","female","英式女声"]].forEach(function(o){if(id&&id===voiceSlots[o[0]+"-"+o[1]])h+='<span class="voice-badge">'+o[2]+'</span>';});
  return h;
}
function voiceListHtml(){
  var vs=englishVoices();
  if(!vs.length)return '<p class="muted small" style="margin:6px 0 0">没有可确认的女声（已排除男声和未知性别）。请在系统设置里下载/启用英语女声后回来；在此之前句子不会用男声代替播放。</p>';
  return vs.map(function(v){
    return '<div class="voice-item"><span class="grow"><span class="vname">'+esc(v.name)+"</span>"+voiceBadges(v)+
      '<br><span class="vmeta">'+esc(voiceTag(v))+"</span></span>"+
      '<button class="btn sm ghost" data-act="voice-preview" data-voice="'+esc(voiceId(v))+'">▶ 试听</button>'+('<button class="btn sm ghost" data-act="voice-assign" data-gender="female" data-voice="'+esc(voiceId(v))+'">设为女声</button>')+'</div>';
  }).join("");
}
function voiceOptionsHtml(accent,gender){
  var vs=englishVoices(accent), selId=voiceSlots[accent+"-female"]||"";
  var h='<option value=""'+(!selId?" selected":"")+'>自动选择（推荐，挑最清楚的）</option>';
  if(!vs.length)h+='<option value="" disabled>这台设备没有提供 '+(accent==="gb"?"en-GB":"en-US")+' 发音人（列表加载中或系统未安装）</option>';
  vs.forEach(function(v){
    var compact=voiceQuality(v)==="compact";
    h+='<option value="'+esc(voiceId(v))+'"'+(selId===voiceId(v)||selId===v.name?" selected":"")+'>'+esc(v.name)+"（"+esc(voiceTag(v))+(compact?" · 压缩版（无优化版时兜底）":"")+"）</option>";
  });
  return h;
}
function roleOptionsHtml(role){
  var selId=roleVoiceId(role);
  var h='<option value=""'+(!selId?" selected":"")+'>跟随当前口音发音人</option>';
  englishVoices().forEach(function(v){
    var compact=voiceQuality(v)==="compact";
    h+='<option value="'+esc(voiceId(v))+'"'+(selId===voiceId(v)||selId===v.name?" selected":"")+'>'+esc(v.name)+"（"+esc(voiceTag(v))+(compact?" · 压缩版（无优化版时兜底）":"")+"）</option>";
  });
  return h;
}
function currentVoiceDesc(accent,gender){
  var acc=accent||cardAccent, g="female", lang=accentLang(acc), v=null;
  var combo=(acc==="gb"?"英式":"美式")+"女声";
  try{ v=pickVoice(lang,null,g); }catch(e){}
  if(v)return combo+" · "+v.name+"（"+String(v.lang||"").replace(/_/g,"-")+" · "+(voiceQuality(v)==="enhanced"?"增强版":"标准版")+(manualVoice(lang,g)?" · 手动选择":" · 自动选择")+"）";
  return combo+" · 无合格女声（请在系统设置下载/启用增强版英语女声，不会用男声代替）";
}
function roleVoiceDesc(role){
  var v=null;
  try{ v=pickVoice(accentLang(),role); }catch(e){}
  return v?v.name+"（"+String(v.lang||"").replace(/_/g,"-")+"）":"无合格女声";
}
function voiceAvailNoteHtml(){
  var us=englishVoices("us"), gb=englishVoices("gb"), miss=[];
  if(!us.length)miss.push("美式女声"); if(!gb.length)miss.push("英式女声");
  if(miss.length)return '<div class="voice-warn">这台设备缺少可确认的'+miss.join("和")+'（男声、未知性别已排除）。请在苹果系统设置里下载/启用英语女声；缺少的口音不会用男声或系统默认代替播放。</div>';
  return "";
}
function roleNoteHtml(){
  if(!englishVoices().length)return "";
  if(voiceSame(pickVoice(accentLang(),"A"),pickVoice(accentLang(),"B")))
    return '<p class="muted small" style="margin:8px 0 0">A、B 使用同一发音人时声音可能难以区分，建议在上面给 A、B 分别绑定不同发音人。</p>';
  return '<p class="muted small" style="margin:8px 0 0">角色 A 与 B 已绑定不同发音人，对话连播和角色扮演会各用各的声音。</p>';
}
function refreshVoiceSlot(){var slot=document.getElementById("voicePanelSlot");if(slot&&slot.innerHTML)slot.innerHTML='<div class="card" style="margin:8px 0">'+voiceSettingsHtml("panel")+"</div>";}
function voiceSettingsHtml(where){
  var accentBtns=[["us","美式英语"],["gb","英式英语"]].map(function(o){
    var on=cardAccent===o[0];
    return '<button class="chip auto-speak sel-chip'+(on?" on":"")+'" data-act="speak-accent-set" data-accent="'+o[0]+'" aria-pressed="'+on+'">'+o[1]+"</button>";
  }).join("");
  var rateBtns=["slow","normal","fast"].map(function(m){
    var on=speakRateMode===m;
    return '<button class="chip auto-speak sel-chip'+(on?" on":"")+'" data-act="speak-rate-set" data-rate="'+m+'" aria-pressed="'+on+'" aria-label="发音语速'+speakRateLabel(m)+(on?"，当前生效":"")+'">'+speakRateLabel(m)+"</button>";
  }).join("");
  var accentRows=[["us","female","美式女声"],["gb","female","英式女声"]].map(function(o){
    return '<div class="voice-row"><span class="vlabel">'+o[2]+'</span>'+
      '<select class="voice-sel" data-accent="'+o[0]+'" data-gender="'+o[1]+'" aria-label="选择'+o[2]+'发音人">'+voiceOptionsHtml(o[0],o[1])+"</select>"+
      '<button class="btn sm ghost" data-act="voice-test" data-accent="'+o[0]+'" data-gender="'+o[1]+'" aria-label="试听'+o[2]+'">▶ 试听</button></div>';
  }).join("");
  var roleRows="";
  if(false){
    var labels=where==="roleplay"?[["A","你 · 角色 A"],["B","对方 · 角色 B"]]:[["A","对话角色 A"],["B","对话角色 B"]];
    roleRows=labels.map(function(o){
      return '<div class="voice-row"><span class="vlabel">'+o[1]+'</span>'+
        '<select class="role-voice-sel" data-role="'+o[0]+'" aria-label="给'+o[1]+'绑定发音人">'+roleOptionsHtml(o[0])+"</select>"+
        '<button class="btn sm ghost" data-act="voice-test-role" data-role="'+o[0]+'" aria-label="试听'+o[1]+'的发音人">▶ 试听</button></div>';
    }).join("")+'<div class="role-voice-note">'+roleNoteHtml()+"</div>";
  }
  var ttsBtns=[["stella","Stella 女声"],["tide","Tide 男声"]].map(function(o){
    var on=ttsVoice===o[0];
    return '<button class="chip auto-speak sel-chip'+(on?" on":"")+'" data-act="tts-voice-set" data-voice="'+o[0]+'" aria-pressed="'+on+'">'+o[1]+"</button>";
  }).join("");
  var genderBtns=""; var slotId=voiceSlots[slotKey()]||""; var missing=slotId&&!findVoice(slotId)?'<div class="voice-warn">当前设备缺少已绑定的'+(cardAccent==="us"?"美式":"英式")+"女声"+'发音人，请在下方重新指定；不会假装切换。</div>':(!slotId?'<div class="voice-warn">尚未指定'+(cardAccent==="us"?"美式":"英式")+"女声"+'发音人，当前用自动选择；试听后可指定。</div>':""); var panel='<div class="voice-box"><div class="row"><span class="muted small" style="font-weight:700">发音设置（全站统一）</span>'+genderBtns+accentBtns+rateBtns+"</div>"+missing+'<div class="voice-row"><span class="vlabel">在线发音</span>'+ttsBtns+'<button class="btn sm ghost" data-act="tts-test" aria-label="试听在线发音">▶ 试听</button></div>'+accentRows+'<p class="muted small">句子优先 DeepSeek 在线发音（Stella 女声/Tide 男声），失败自动回退下方本地女声；单个单词用有道真人录音（英/美分别对应，无法控制男女声，失败回退本地女声）。</p>'+
    
    '<div class="voice-avail-note">'+voiceAvailNoteHtml()+"</div>"+
    '<details class="voice-details"><summary>合格女声发音人（<span class="voice-count">'+englishVoices().length+'</span> 个）· 点开逐个试听</summary>'+
    '<div class="voice-list">'+voiceListHtml()+"</div></details>"+
    '<p class="muted small" style="margin:8px 0 0">本地回退发音人：<span class="voice-current">'+esc(currentVoiceDesc())+'</span>。句子全站统一；单词真人录音。男女声由你试听指定，不猜性别。本机保存不同步。</p></div>';
  /* v39.0 详情页、v39.7 听力页语音设置默认折叠（各自界面状态），口语/考研页保持展开。
     折叠时不渲染面板控件，设置本身仍在原变量与本机存储里，展开时按当前值重新生成全部控件，
     保存方式与全站共用机制不变，不新增重复入口 */
  if(where==="panel")return panel;
  var voiceOpen=!!voicePanelOpen[where];
  var summary="🔊 发音设置 · "+(cardAccent==="gb"?"英式英语":"美式英语")+" · "+speakRateLabel(speakRateMode)+"语速 · "+(voiceOpen?"收起":"展开");
  return '<button class="voice-toggle" data-act="voice-toggle" data-where="'+where+'" aria-expanded="'+(voiceOpen?"true":"false")+'" aria-label="'+summary+'">'+summary+"</button>"+(voiceOpen?panel:"");
}
function autoSpeakBtn(where){
  var accentBtns=[["us","美音"],["gb","英音"]].map(function(o){
    var on=cardAccent===o[0];
    return '<button class="chip auto-speak sel-chip'+(on?" on":"")+'" data-act="speak-accent-set" data-accent="'+o[0]+'" aria-pressed="'+on+'" aria-label="'+o[1]+'发音'+(on?"，当前生效":"")+'">'+o[1]+"</button>";
  }).join("");
  return '<button class="chip auto-speak'+(autoSpeak?" on":"")+'" data-act="auto-speak" data-where="'+where+'" aria-pressed="'+autoSpeak+'" aria-label="自动发音开关（'+(where==="wrong"?"错词复习":where==="spell"?"拼写练习":"背单词")+'），当前'+(autoSpeak?"开":"关")+'，开启后切到新单词自动朗读">'+SPK+' 自动发音 '+(autoSpeak?"开":"关")+"</button>"+
    accentBtns+
    '<button class="chip auto-speak" data-act="speak-rate" data-where="'+where+'" aria-label="发音语速，当前'+speakRateLabel(speakRateMode)+'，点按在慢速、正常、稍快之间切换">语速 '+speakRateLabel(speakRateMode)+"</button>"+
    '';
}
/* 只从点击处理里调用（切词/开始复习/开开关），不在 render 里调用，避免同步刷新重复朗读 */
function speakAuto(word){ if(autoSpeak&&autoSpeakReady&&isWordText(word))speak(word.trim(),cardAccent); }
/* 发音人列表异步加载（尤其 iPhone Safari）：回来后只刷新下拉框，不整页重渲染打断输入 */
try{
  refreshVoices(); migrateLegacyVoice();
  var onVoicesChanged=function(){
    refreshVoices(); migrateLegacyVoice(); pickCache.key="";
    var i, els;
    els=document.querySelectorAll(".voice-sel");
    for(i=0;i<els.length;i++)els[i].innerHTML=voiceOptionsHtml(els[i].getAttribute("data-accent")||"us","female");
    els=document.querySelectorAll(".role-voice-sel");
    for(i=0;i<els.length;i++)els[i].innerHTML=roleOptionsHtml(els[i].getAttribute("data-role")||"A");
    els=document.querySelectorAll(".voice-list");
    for(i=0;i<els.length;i++)els[i].innerHTML=voiceListHtml();
    els=document.querySelectorAll(".voice-count");
    for(i=0;i<els.length;i++)els[i].textContent=englishVoices().length;
    els=document.querySelectorAll(".voice-avail-note");
    for(i=0;i<els.length;i++)els[i].innerHTML=voiceAvailNoteHtml();
    els=document.querySelectorAll(".role-voice-note");
    for(i=0;i<els.length;i++)els[i].innerHTML=roleNoteHtml();
    els=document.querySelectorAll(".voice-current");
    for(i=0;i<els.length;i++)els[i].textContent=currentVoiceDesc();
  };
  if(speechSynthesis.addEventListener)speechSynthesis.addEventListener("voiceschanged",onVoicesChanged);
  else speechSynthesis.onvoiceschanged=onVoicesChanged;
  /* iPhone Safari 列表常异步回来且不一定触发事件：再主动刷几次，只更新设置面板、不整页重渲染 */
  [400,1200,3000].forEach(function(ms){ setTimeout(onVoicesChanged,ms); });
}catch(e){}

/* ---------- speaking timer ---------- */
function timerRemain(){
  if(timerState.running)return Math.max(0,Math.round((timerState.endTs-Date.now())/1000));
  return timerState.remain;
}
function fmtTimer(sec){
  sec=Math.max(0,sec||0);
  return String(Math.floor(sec/60)).padStart(2,"0")+":"+String(sec%60).padStart(2,"0");
}
function timerStop(){ timerState.running=false; if(timerState.iv){clearInterval(timerState.iv);timerState.iv=null;} }
function timerTick(){
  var el=$("speakTimer"), remain=timerRemain();
  if(el)el.textContent=fmtTimer(remain);
  if(remain<=0&&timerState.running){ timerStop(); timerState.remain=0; toast("⏰ 时间到！这一轮口语完成，交换角色或休息一下"); renderBg(); }
}
function timerStart(sec){
  timerStop(); timerState.remain=sec; timerState.endTs=Date.now()+sec*1000; timerState.running=true;
  timerState.iv=setInterval(timerTick,500);
}

/* ---------- domain helpers ---------- */
function partner(){ return me==="a"?"b":"a"; }
function checkinOf(date,p){ return (state.checkins[date]&&state.checkins[date][p])||null; }
function ensureCheckin(date,p){
  if(!state.checkins[date])state.checkins[date]={};
  if(!state.checkins[date][p])state.checkins[date][p]={tasks:{},taskTs:{},done:false,makeup:false,confirmed:false,ts:Date.now()};
  return state.checkins[date][p];
}
function jointDone(date){
  var a=checkinOf(date,"a"), b=checkinOf(date,"b");
  return !!(a&&b&&a.done&&b.done&&!a.makeup&&!b.makeup);
}
function oneDoneOnly(date){
  var a=checkinOf(date,"a"), b=checkinOf(date,"b");
  var ad=!!(a&&a.done&&!a.makeup), bd=!!(b&&b.done&&!b.makeup);
  return ad!==bd;
}
/* 双人免断卡：每周 1 次。某天（今天之前）只有一人打卡、且前一天连击还活着时，
   自动抵一次保住连击；同一周第二次单人缺卡不再抵，连击断。由打卡记录推导，不另存状态，
   两台设备算出来一致。今天还没过完，不提前消耗。 */
function graceDays(){
  var dates=Object.keys(state.checkins).sort(), out={};
  if(!dates.length)return out;
  var end=addDays(todayStr(),-1), d=dates[0], usedWeek={}, prevCounted=false, guard=0;
  while(d<=end&&guard++<3650){
    if(jointDone(d)){ prevCounted=true; }
    else if(prevCounted&&oneDoneOnly(d)&&!usedWeek[mondayOf(d)]){
      usedWeek[mondayOf(d)]=d; out[d]=true; prevCounted=true;
    }else{ prevCounted=false; }
    d=addDays(d,1);
  }
  return out;
}
function streakDay(date,grace){ return jointDone(date)||!!(grace||graceDays())[date]; }
function graceStatusThisWeek(){
  var monday=mondayOf(todayStr()), grace=graceDays(), used=null;
  Object.keys(grace).forEach(function(d){ if(mondayOf(d)===monday)used=d; });
  return {used:used,monday:monday};
}
function currentStreak(){
  var grace=graceDays(), t=todayStr(), start=jointDone(t)?t:addDays(t,-1), n=0, d=start;
  while(streakDay(d,grace)){ n++; d=addDays(d,-1); if(n>3650)break; }
  return n;
}
function bestStreak(){
  var grace=graceDays();
  var dates=Object.keys(state.checkins).concat(Object.keys(grace))
    .filter(function(d,i,arr){return arr.indexOf(d)===i;})
    .filter(function(d){return streakDay(d,grace);}).sort();
  var best=0,run=0,prev="";
  dates.forEach(function(d){ run=(prev&&diffDays(d,prev)===1)?run+1:1; if(run>best)best=run; prev=d; });
  return Math.max(best,currentStreak());
}
function coursePosition(){
  var start=(state&&state.startDate)||todayStr(); /* v40.71 state 未初始化时不抛错（曾致首屏空白） */
  var diff=Math.max(0,diffDays(todayStr(),start));
  var week=Math.min(11,Math.floor(diff/7)), day=(diff%7)+1;
  return {week:week,day:day,diff:diff};
}
function vocabOf(p){ return (state.vocab[p]||[]).filter(isValidWordEntry); }
function introducedToday(p){ var t=todayStr(); return vocabOf(p).filter(function(w){return w.introduced===t;}).length; }
function buildQueue(p){
  var t=todayStr();
  var reviews=vocabOf(p).filter(function(w){return w.introduced&&w.due&&w.due<=t;})
    .sort(function(x,y){return x.due<y.due?-1:1;});
  var quota=Math.max(0,(state.settings.dailyNew[p]||10)-introducedToday(p));
  var fresh=vocabOf(p).filter(function(w){return !w.introduced&&(!w.notBefore||w.notBefore<=t);})
    .sort(function(x,y){return (x.added||0)-(y.added||0)||x.word.localeCompare(y.word);})
    .slice(0,quota);
  return reviews.concat(fresh);
}
function resetQueue(force){
  if(force)progSave("vocab",me,null);
  else if(restoreVocabProgress()){ if(typeof aiExPrefetchQueue==="function")aiExPrefetchQueue("vocab"); return; }
  queue=sliceGroup(buildQueue(vocabView).map(function(w){return w.id;}),"vocab");
  queueTotal=queue.length; queueDone=0; cardFlipped=false; requeued={};
  vocabQuiz={id:null,owner:null,options:[],picked:null,requeuePending:false}; vocabQuizRound++;
  if(typeof aiExPrefetchQueue==="function")aiExPrefetchQueue("vocab"); /* v40.52 只预生成当前背词队列前方10个 */
}
function preserveQueue(targets){
  if(targets&&targets.indexOf(vocabView)<0)return;
  var seen={}; queue.forEach(function(id){seen[id]=1;});
  var add=buildQueue(vocabView).map(function(w){return w.id;}).filter(function(id){return !seen[id];});
  if(groupSizes.vocab)add=add.slice(0,Math.max(0,groupSizes.vocab-queue.length));
  queue=queue.concat(add); queueTotal=queueDone+queue.length;
  if(typeof aiExPrefetchQueue==="function")aiExPrefetchQueue("vocab");
}
function wordById(p,id){ return vocabOf(p).filter(function(w){return w.id===id;})[0]||null; }
/* 旧错词迁移：没有 stage/dueDate 的，按 knownStreak（旧版连续认识次数）与 lastWrong/ts 推算。
   knownStreak=0 → 起点阶段，到期日 = 最近答错那天（当天或已逾期，进今日队列）；
   knownStreak=1 → 已过 1 天间隔那关（stage 1），到期日 = 上次复习日 + 1 天。已有排期的不动。 */
function migrateWrong(w){
  if(!w||typeof w!=="object")return w;
  var stage=(typeof w.stage==="number"&&isFinite(w.stage))?Math.max(0,Math.min(6,Math.round(w.stage))):null;
  var due=(typeof w.dueDate==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(w.dueDate))?w.dueDate:"";
  if(stage===null)stage=Math.max(0,Math.min(6,w.knownStreak||0));
  if(!due)due=stage>0?addDays(dateStrOfTs(w.ts||w.lastWrong),WRONG_INTERVALS[stage-1])
                     :dateStrOfTs(w.lastWrong||w.ts);
  w.stage=stage; w.dueDate=due;
  if(typeof w.knownStreak!=="number")w.knownStreak=stage;
  return w;
}
function wrongList(p){
  /* v38.5 存量兼容：短语/整句等不可练条目过滤（数据保留不删）；同词多条
     （大小写/标点/词性后缀差异）只展示一条，优先规范 id，其次最早到期/最低阶段。 */
  var byKey={};
  Object.keys(state.wrong[p]||{}).forEach(function(k){
    var w=state.wrong[p][k];
    if(!w||typeof w!=="object")return;
    if(!w.id)w.id=k;
    if(!isPracticeWord(w.word))return;
    migrateWrong(w);
    var key=normWrongKey(w.word), cur=byKey[key];
    if(!cur){ byKey[key]=w; return; }
    var canon=p+":"+key;
    var better=(w.id===canon&&cur.id!==canon)||
      ((w.id===canon)===(cur.id===canon)&&
       (w.dueDate<cur.dueDate||(w.dueDate===cur.dueDate&&(w.stage||0)<(cur.stage||0))));
    if(better)byKey[key]=w;
  });
  return Object.keys(byKey).map(function(k){return byKey[k];})
    .sort(function(x,y){return x.dueDate<y.dueDate?-1:x.dueDate>y.dueDate?1:((y.count||0)-(x.count||0))||((y.lastWrong||0)-(x.lastWrong||0));});
}
/* 今日队列：只含到期/逾期词，逾期越久（dueDate 越早）越靠前；没到期的不进 */
function wrongDueList(p){ var t=todayStr(); return wrongList(p).filter(function(w){return w.dueDate<=t;}); }
function wrongStageLabel(w){ var s=(w&&w.stage)||0;
  if(s<=0)return "起点阶段"; if(s>=6)return "第 6 阶段（30 天关）"; return "第 "+s+" 阶段"; }
function wrongDueLabel(w,t){ var d=diffDays(w.dueDate,t||todayStr());
  if(d<0)return "已逾期 "+(-d)+" 天"; if(d===0)return "今天到期";
  if(d===1)return "明天到期"; return fmtDateShort(w.dueDate)+"到期（还有 "+d+" 天）"; }
/* 错词复习判分并排期。known：进下一阶段，间隔 1→2→4→7→15→30 天，stage 6 再认识则毕业；
   fuzzy：保持当前阶段，明天再练；unknown：重置到起点、错次 +1，明天再练。 */
function wrongGapFor(w,p){
  var gap=WRONG_INTERVALS[Math.min(5,(w&&w.stage)||0)];
  var lv=p?masteryOf(p,w):2;
  if(lv>=4)gap=Math.min(30,gap*2); else if(lv>=3)gap=Math.min(30,Math.ceil(gap*1.5));
  else if(lv<=1)gap=Math.max(1,Math.ceil(gap/2));
  return gap;
}
function applyWrongGrade(w,g,t,p){
  migrateWrong(w);
  var now=Date.now();
  if(g==="known"){
    if(w.stage>=6){ w.lastReview=now; w.ts=now;
      return {mastered:true,msg:"🎉 "+w.word+" 已掌握，移出错词本"}; }
    var gap=wrongGapFor(w,p);
    w.stage+=1; w.knownStreak=w.stage; w.dueDate=addDays(t,gap); w.lastReview=now; w.ts=now;
    return {mastered:false,msg:"✓ "+w.word+" 认识，隔 "+gap+" 天，"+fmtDateShort(w.dueDate)+"再练"};
  }
  if(g==="fuzzy"){
    w.knownStreak=w.stage; w.dueDate=addDays(t,1); w.lastReview=now; w.ts=now;
    return {mastered:false,msg:"◐ "+w.word+" 模糊，保持"+wrongStageLabel(w)+"，明天再练"};
  }
  w.stage=0; w.knownStreak=0; w.count=(w.count||0)+1; w.lastWrong=now;
  w.dueDate=t; w.lastReview=now; w.ts=now;
  return {mastered:false,msg:"↩ "+w.word+" 回到起点，今天稍后再练一次"};
}
function addWrong(p,w){
  if(!w||!isPracticeWord(w.word))return false;
  if(!state.wrong[p])state.wrong[p]={};
  var word=cleanWrongWord(w.word), id=p+":"+normWrongKey(word);
  var cur=state.wrong[p][id], now=Date.now();
  /* 同词旧条目（不同 id/大小写/标点）并入规范条目：释义合并、错次取最大后 +1，
     旧条目删除并写墓碑随同步传播，不会合并复活；不批量清理未再答错的存量。 */
  var dupMeaning="", dupCount=0, dupPhonetic="";
  Object.keys(state.wrong[p]).forEach(function(k){
    if(k===id)return;
    var o=state.wrong[p][k];
    if(o&&isPracticeWord(o.word)&&normWrongKey(o.word)===normWrongKey(word)){
      dupMeaning=mergeMeaningText(dupMeaning,o.meaning||"");
      dupCount=Math.max(dupCount,o.count||0);
      if(o.phonetic&&!dupPhonetic)dupPhonetic=o.phonetic;
      delete state.wrong[p][k];
      if(!state.wrongDeleted)state.wrongDeleted={};
      state.wrongDeleted[p+":"+k]=Math.max(now,(o.ts||0)+1,(state.wrongDeleted[p+":"+k]||0)+1);
    }
  });
  if(cur){ cur.word=word; cur.count=Math.max(cur.count||0,dupCount)+1; cur.lastWrong=now; cur.knownStreak=0;
    cur.stage=0; cur.dueDate=todayStr(); cur.ts=now;
    var ph=w.phonetic||dupPhonetic; if(ph&&!cur.phonetic)cur.phonetic=ph;
    var mg=mergeMeaningText(dupMeaning,w.meaning||""); if(mg)cur.meaning=mergeMeaningText(cur.meaning,mg); }
  else { var wts=Math.max(now,((state.wrongDeleted&&state.wrongDeleted[p+":"+id])||0)+1);
    state.wrong[p][id]={id:id,word:word,phonetic:w.phonetic||dupPhonetic||phoneticOf(word,""),
    meaning:mergeMeaningText(dupMeaning,w.meaning||""),
    count:dupCount+1,lastWrong:wts,knownStreak:0,stage:0,dueDate:todayStr(),ts:wts}; }
  return true;
}
function removeWrong(p,id){
  /* v37.3 A1：所有者校验在数据层，伙伴错词只读；非本人直接调用也拒绝，
     不删记录、不写墓碑，云端同步不会带走伙伴数据的删除 */
  if(p!==me)return false;
  if(!state.wrong[p]||!state.wrong[p][id])return false;
  var wrec=state.wrong[p][id], now=Date.now();
  if(!state.wrongDeleted)state.wrongDeleted={};
  Object.keys(state.wrong[p]).forEach(function(k){
    var o=state.wrong[p][k];
    if(k===id||(o&&isPracticeWord(o.word)&&isPracticeWord(wrec.word)&&
       normWrongKey(o.word)===normWrongKey(wrec.word))){
      delete state.wrong[p][k];
      state.wrongDeleted[p+":"+k]=Math.max(now,((o&&o.ts)||0)+1,(state.wrongDeleted[p+":"+k]||0)+1);
    }
  });
  return true;
}
/* ---------- 五级掌握状态（按人独立档案 state.mastery[p]，答题自动升降） ----------
   0 陌生 / 1 模糊 / 2 熟悉 / 3 掌握 / 4 长期掌握。旧数据没有档案时按
   单词本 box、错词阶段推导，不删词、不改原排期。 */
var MASTERY_LABELS=["陌生","模糊","熟悉","掌握","长期掌握"];
function masteryOf(p,w){
  if(!w)return 0;
  var m=state.mastery&&state.mastery[p]&&state.mastery[p][normWrongKey(w.word)];
  if(m&&isFinite(+m.level))return Math.max(0,Math.min(4,Math.round(+m.level)));
  var wrong=state.wrong[p]&&state.wrong[p][p+":"+normWrongKey(w.word)];
  if(wrong){ migrateWrong(wrong); return wrong.stage>=5?3:wrong.stage>=3?2:wrong.stage>=1?1:0; }
  if(!w.introduced)return 0;
  return (w.box||0)>=4?4:(w.box||0)>=3?3:(w.box||0)>=2?2:1;
}
function recordMastery(p,w,result){
  if(!w||!isPracticeWord(w.word))return 0; /* 短语/整句不进掌握档案 */
  if(!state.mastery)state.mastery={a:{},b:{}};
  if(!state.mastery[p])state.mastery[p]={};
  var cur=masteryOf(p,w), next=cur;
  if(result==="right")next=Math.min(4,cur+1);
  else if(result==="fuzzy")next=cur>1?cur-1:1;
  else next=Math.max(0,cur-1);
  state.mastery[p][normWrongKey(w.word)]={level:next,ts:Date.now(),word:w.word.trim()};
  var entry=vocabOf(p).filter(function(x){return normWrongKey(x.word)===normWrongKey(w.word);})[0];
  if(entry)entry.mastery=next;
  return next;
}
function masteryBadge(p,w){
  var lv=masteryOf(p,w);
  return '<span class="mastery m'+lv+'">'+MASTERY_LABELS[lv]+'</span>';
}
/* 单词分类（可多属）：已掌握=掌握级≥3；易错=在错词本或错次≥2；
   日常基础/考研核心/雅思进阶按词库来源推导：内置日常包→日常，六级雅思包与
   导入的大词书按词长分考研/雅思（长词偏雅思进阶），果子的日常词书→日常。 */
var _packSets=null;
function packSets(){
  if(_packSets)return _packSets;
  var daily={},cet={};
  WORD_PACKS.forEach(function(pack){
    var target=pack.id==="daily-advanced"?daily:cet;
    pack.words.forEach(function(w){ target[w.word.trim().toLowerCase()]=1; });
  });
  _packSets={daily:daily,cet:cet}; return _packSets;
}
function wordCats(p,w){
  var cats=[], k=w.word.trim().toLowerCase(), sets=packSets();
  if(masteryOf(p,w)>=3)cats.push("mastered");
  var wrong=state.wrong[p]&&state.wrong[p][p+":"+normWrongKey(w.word)];
  if(wrong&&(wrong.count||1)>=1)cats.push("wrong");
  if(sets.daily[k]||p==="b")cats.push("daily");
  else if(sets.cet[k]||p==="a")cats.push(w.word.replace(/[^A-Za-z]/g,"").length>=8?"ielts":"kaoyan");
  return cats;
}
var VOCAB_CATS=[["all","全部"],["daily","日常基础"],["kaoyan","考研核心"],["ielts","雅思进阶"],["wrong","易错"],["mastered","已掌握"]];
function dueReviewCount(p){
  var t=todayStr(), seen={};
  wrongDueList(p).forEach(function(w){ seen[normWrongKey(w.word)]=1; });
  vocabOf(p).forEach(function(w){ if(w.introduced&&w.due&&w.due<=t)seen[normWrongKey(w.word)]=1; });
  return Object.keys(seen).length;
}
function guardOwn(p){
  if(p===me)return true;
  toast("现在看的是 "+NAMES[p]+" 的档案，只能查看，不能改对方的记录；要练切回「我的单词」");
  return false;
}
/* ---------- 练习模式：中译英 / 听音辨词 / 语境填空（英译中=背单词卡，拼写=拼写练习） ----------
   选题优先今日到期错词，其次到期单词、已学词、新词；每轮 10 个，只练自己的，
   答错进错词本并降掌握级，答对升掌握级。 */
var PRACTICE_MODES=[["en2zh","英译中"],["zh2en","中译英"],["listen","听音辨词"],["spell","单词拼写"],["cloze","语境填空"]];
function practicePool(p){
  var t=todayStr(), seen={}, out=[];
  function push(w){ if(!isValidWordEntry(w)||!w.meaning)return;
    var k=normWrongKey(w.word); if(seen[k]||/\s/.test(w.word.trim()))return;
    seen[k]=1; out.push({word:w.word.trim(),phonetic:w.phonetic||phoneticOf(w.word,""),meaning:w.meaning}); }
  wrongDueList(p).forEach(push);
  vocabOf(p).filter(function(w){return w.introduced&&w.due&&w.due<=t;}).forEach(push);
  vocabOf(p).filter(function(w){return !!w.introduced;}).forEach(push);
  vocabOf(p).forEach(push);
  return out;
}
function practiceOptions(p,cur,mode){
  var seen={}, seenM={}, opts=[cur];
  seen[cur.word.toLowerCase()]=1; seenM[cur.meaning.replace(/\s+/g,"")]=1;
  var cands=practicePool(p).concat(dailyPool());
  cands.sort(function(x,y){return hashStr(cur.word+"|"+mode+"|"+x.word)-hashStr(cur.word+"|"+mode+"|"+y.word);});
  for(var i=0;i<cands.length&&opts.length<4;i++){
    var c=cands[i]; if(!isValidWordEntry(c)||!c.meaning||/\s/.test(c.word.trim()))continue;
    var k=c.word.trim().toLowerCase(), mk=String(c.meaning).replace(/\s+/g,"");
    if(seen[k]||seenM[mk])continue;
    seen[k]=1; seenM[mk]=1;
    opts.push({word:c.word.trim(),phonetic:c.phonetic||"",meaning:c.meaning});
  }
  return opts.sort(function(x,y){return hashStr(mode+"|opt|"+cur.word+"|"+x.word)-hashStr(mode+"|opt|"+cur.word+"|"+y.word);});
}
function startPractice(mode){
  if(!guardOwn(vocabView))return;
  var pool=practicePool(me);
  if(pool.length<4){ toast("单词本里可练的词太少，先导入词包或背几个新词"); return; }
  var list=pool.slice(0,10).map(function(w){
    return {word:w.word,phonetic:w.phonetic,meaning:w.meaning,options:practiceOptions(me,w,mode),scored:false};
  });
  practice={owner:me,mode:mode,list:list,idx:0,picked:null,right:0};
  render();
  if(mode==="listen")speak(list[0].word,cardAccent);
}
function practiceCardHtml(p){
  var h='<div class="card" id="practiceCard"><h2>单词练习 · '+NAMES[p]+'</h2>'+
    '<p class="muted small">优先练今日到期错词，答错进错词本，答对升一级。</p>'+
    '<button class="chip" data-act="vocab-jump" data-target="wrongCard" style="display:block;width:100%;margin:8px 0;text-align:center">↓ 错词复习 · 今日待复习 '+wrongDueList(p).length+' 个</button>'+
    '<div class="practice-grid">'+PRACTICE_MODES.map(function(m){
      var on=(practice&&practice.mode===m[0])||(m[0]==="spell"&&spellOpen);
      return '<button data-act="practice-mode" data-mode="'+m[0]+'" class="'+(on?"on":"")+'">'+m[1]+'</button>';
    }).join("")+"</div>";
  if(practice&&practice.owner===p){
    if(practice.idx>=practice.list.length){
      h+='<p style="text-align:center;padding:16px 0 4px;font-size:17px"><b>本轮完成：对 '+practice.right+' / '+practice.list.length+'</b></p>'+
        '<p class="muted" style="text-align:center">答错的已进错词本并安排短间隔复习。</p>'+
        '<div class="row" style="margin-top:10px"><button class="btn grow" data-act="practice-mode" data-mode="'+practice.mode+'">再练一轮</button>'+
        '<button class="btn line" data-act="practice-close">关闭</button></div>';
    }else{
      var item=practice.list[practice.idx], answered=practice.picked!==null;
      h+='<div class="wc-progress" style="margin-top:14px"><span>'+PRACTICE_MODES.filter(function(m){return m[0]===practice.mode;})[0][1]+
        ' <b>'+(practice.idx+1)+' / '+practice.list.length+'</b></span><span>对 '+practice.right+'</span></div>';
      if(practice.mode==="zh2en"){
        h+='<p class="muted small">看中文意思，选出英文单词</p>'+
           parseMeaningLines(item.meaning).slice(0,3).map(function(l){
             return '<div class="spell-mean">'+(l.pos?'<span class="pos">'+esc(l.pos)+'</span>':"")+esc(l.text)+"</div>";
           }).join("");
      }else if(practice.mode==="listen"){
        h+='<p class="muted small">听发音，选出你听到的单词（可重复播放）</p>'+
           '<div style="text-align:center;margin:16px 0"><button class="btn" data-act="speak" data-text="'+esc(item.word)+'" data-accent="'+cardAccent+'">▶ 播放发音</button></div>';
      }else{
        var ex=exampleFor(item);
        var cloze=esc(ex.en).replace(new RegExp(wordFormRe(item.word).source,"i"),'<span class="blank">____</span>');
        h+='<p class="muted small">选出最适合填入空格的单词</p><div class="cloze-en">'+cloze+'</div>'+
           '<p class="muted">'+esc(ex.zh)+'</p>';
      }
      h+='<div class="quiz-opts" style="margin-top:14px">'+item.options.map(function(o,i){
        var correct=o.word.toLowerCase()===item.word.toLowerCase();
        var cls=!answered?"":correct?" right":(practice.picked===i?" wrongpick":" dim");
        return '<button class="quiz-opt'+cls+'" data-act="practice-pick" data-i="'+i+'" '+(answered?"disabled":"")+'>'+
          '<span class="txt">'+esc(o.word)+(answered&&correct?" ✓":answered&&practice.picked===i?" ✕":"")+'</span>'+
          (answered?'<span class="pos">'+esc(o.phonetic||"")+" "+esc(normPos(o.meaning))+'</span>':"")+"</button>";
      }).join("")+"</div>";
      if(answered){
        var ok=item.options[practice.picked].word.toLowerCase()===item.word.toLowerCase();
        h+='<p class="result-line '+(ok?"ok":"bad")+'">'+(ok?"✓ 答对了，掌握级 +1":"✕ 答错了，正确是 "+esc(item.word)+"，已进错词本")+
          " · 当前 "+MASTERY_LABELS[masteryOf(p,item)]+'</p>'+
          '<div class="row" style="margin-top:10px"><button class="btn grow" data-act="practice-next">'+
          (practice.idx+1<practice.list.length?"下一题":"看成绩")+'</button>'+
          '<button class="btn line" data-act="practice-close">退出</button></div>';
      }else{
        h+='<button class="btn sm line" style="width:100%;margin-top:10px" data-act="practice-close">退出练习</button>';
      }
    }
  }
  return h+"</div>";
}
/* ---------- 独立拼写练习（完全可选，不强制每词拼） ----------
   今天学过的词 = 本地记录（背/复习时记下，毕业移出的错词也算）+ 现有数据推导
   （更新前已学的、另一台设备学的：单词本今天判过分的、错词本今天复习过的），按词去重。 */
function spellNorm(s){ return String(s||"").trim().toLowerCase().replace(/[’‘]/g,"'").replace(/'/g,"").replace(/-/g," ").replace(/\s+/g," "); }
function todayLogKey(p){ return "duo:todayLog:"+room+":"+p+":"+todayStr(); }
function logTodayWord(p,w,src){
  if(!w||!isPracticeWord(w.word))return;
  var key=todayLogKey(p), list=[];
  try{ list=JSON.parse(storeGet(key)||"[]"); if(!Array.isArray(list))list=[]; }catch(e){ list=[]; }
  var k=w.word.trim().toLowerCase(), found=null;
  list.forEach(function(x){ if(x&&x.word&&x.word.trim().toLowerCase()===k)found=x; });
  if(found){ if(!found.srcs)found.srcs=[]; if(found.srcs.indexOf(src)<0)found.srcs.push(src);
    if(!found.meaning&&w.meaning)found.meaning=w.meaning;
    if(!found.phonetic&&w.phonetic)found.phonetic=w.phonetic; found.ts=Date.now(); }
  else list.push({word:w.word.trim(),phonetic:w.phonetic||"",meaning:w.meaning||"",srcs:[src],ts:Date.now()});
  storeSet(key,JSON.stringify(list.slice(-300)));
}
function todayWords(p){
  var t=todayStr(), dayStart=Date.parse(t+"T00:00:00Z")-8*3600*1000, dayEnd=dayStart+24*3600*1000;
  var map={}, out=[];
  function put(word,phonetic,meaning,src,ts){
    if(!isWordText(word))return;
    var k=word.trim().toLowerCase(), cur=map[k];
    if(!cur){ cur=map[k]={word:word.trim(),phonetic:phonetic||"",meaning:meaning||"",srcs:[],ts:ts||0}; out.push(cur); }
    if(src&&cur.srcs.indexOf(src)<0)cur.srcs.push(src);
    if(!cur.phonetic&&phonetic)cur.phonetic=phonetic;
    if(!cur.meaning&&meaning)cur.meaning=meaning;
    if(ts&&(!cur.ts||ts<cur.ts))cur.ts=ts;
  }
  vocabOf(p).forEach(function(w){
    if(w.introduced&&w.introduced<=t&&w.ts>=dayStart&&w.ts<dayEnd)put(w.word,w.phonetic,w.meaning,"背单词",w.ts);
  });
  Object.keys(state.wrong[p]||{}).forEach(function(id){
    var w=state.wrong[p][id];
    if(w&&isPracticeWord(w.word)&&w.lastReview>=dayStart&&w.lastReview<dayEnd)put(cleanWrongWord(w.word),w.phonetic,w.meaning,"错词复习",w.lastReview);
  });
  try{
    var log=JSON.parse(storeGet(todayLogKey(p))||"[]");
    if(Array.isArray(log))log.forEach(function(x){
      if(x&&isWordText(x.word))(x.srcs&&x.srcs.length?x.srcs:["今天学过"]).forEach(function(s){ put(x.word,x.phonetic,x.meaning,s,x.ts); });
    });
  }catch(e){}
  out.forEach(function(x){
    if(!x.phonetic)x.phonetic=phoneticOf(x.word,"");
    if(!x.phonetic||!x.meaning){
      try{
        var hit=commonDict()[x.word.toLowerCase()]||courseWordIndex()[x.word.toLowerCase()];
        if(hit){ if(!x.phonetic&&hit.phonetic)x.phonetic=hit.phonetic; if(!x.meaning&&hit.meaning)x.meaning=hit.meaning; }
      }catch(e){}
    }
  });
  out.sort(function(a,b){ return (a.ts||0)-(b.ts||0)||a.word.localeCompare(b.word); });
  return out;
}
/* v40.49 拼写范围：今日=今天背过/复习过；以前=今天之前学过且今天没学的；全部=两者合并去重 */
function pastWords(p){
  var t=todayStr(), todaySet={}, map={}, out=[];
  todayWords(p).forEach(function(w){ todaySet[w.word.toLowerCase()]=1; });
  function put(word,phonetic,meaning,src,ts){
    if(!isWordText(word))return;
    var k=word.trim().toLowerCase(); if(todaySet[k])return;
    var cur=map[k];
    if(!cur){ cur=map[k]={word:word.trim(),phonetic:phonetic||"",meaning:meaning||"",srcs:[],ts:ts||0}; out.push(cur); }
    if(src&&cur.srcs.indexOf(src)<0)cur.srcs.push(src);
    if(!cur.phonetic&&phonetic)cur.phonetic=phonetic;
    if(!cur.meaning&&meaning)cur.meaning=meaning;
    if(ts&&ts>(cur.ts||0))cur.ts=ts;
  }
  vocabOf(p).forEach(function(w){
    if(w.introduced&&w.introduced<t)put(w.word,w.phonetic,w.meaning,"以前学过",w.ts||Date.parse(w.introduced+"T12:00:00"));
  });
  Object.keys(state.wrong[p]||{}).forEach(function(id){
    var w=state.wrong[p][id], dayStart=Date.parse(t+"T00:00:00Z")-8*3600*1000;
    if(w&&isPracticeWord(w.word)&&w.lastReview&&w.lastReview<dayStart)put(cleanWrongWord(w.word),w.phonetic,w.meaning,"以前复习过",w.lastReview);
  });
  out.forEach(function(x){ if(!x.phonetic)x.phonetic=phoneticOf(x.word,""); });
  out.sort(function(a,b){ return (b.ts||0)-(a.ts||0)||a.word.localeCompare(b.word); });
  return out;
}
function reviewWords(p){ return todayWords(p).filter(function(w){ return w.srcs&&w.srcs.indexOf("错词复习")>=0; }); }
function spellWords(p){
  if(spellScope==="review")return reviewWords(p);
  if(spellScope==="past")return pastWords(p);
  if(spellScope==="all")return todayWords(p).concat(pastWords(p));
  return todayWords(p);
}
function spellScopeHtml(p){
  var todayN=todayWords(p).length, pastN=pastWords(p).length, reviewN=reviewWords(p).length;
  var opts=[["today","今日单词",todayN]];
  if(reviewN||spellScope==="review")opts.push(["review","刚复习的",reviewN]);
  opts.push(["past","以前单词",pastN],["all","全部",todayN+pastN]);
  return '<div class="chips" style="margin:4px 0 10px" role="group" aria-label="拼写范围">'+opts.map(function(o){
    return '<button class="chip'+(spellScope===o[0]?" on":"")+'" data-act="spell-scope" data-scope="'+o[0]+'" aria-pressed="'+(spellScope===o[0])+'">'+o[1]+" "+o[2]+"</button>";
  }).join("")+"</div>";
}
function spellDismissed(p){ return storeGet("duo:spellDismiss:"+room+":"+p+":"+todayStr())==="1"; }
function spellDismiss(p){ storeSet("duo:spellDismiss:"+room+":"+p+":"+todayStr(),"1"); }
/* 背完/复习完的选择提示：去拼写 / 暂时不拼写。选了任一个今天就不再提示，入口卡仍可随时进 */
function spellPromptHtml(p,kind){
  if(spellOpen)return "";
  if(spellLastFinished&&spellLastFinished!==kind)return "";
  if(kind==="wrong"){
    /* v40.50 复习后拼写入口：只拼刚复习的词，不受今日拼写提示关闭影响；点暂时不拼写只关这一次 */
    if(spellReviewDismissed)return "";
    var rn=reviewWords(p).length;
    if(!rn)return "";
    return '<div class="spell-prompt"><p>刚复习了 '+rn+' 个词，要不要拼一遍巩固？拼对才算真记住。</p>'+
      '<div class="row"><button class="btn" data-act="spell-go-review">拼刚复习的词</button>'+
      '<button class="btn line" data-act="spell-skip">暂时不拼写</button></div></div>';
  }
  if(spellDismissed(p))return "";
  var n=todayWords(p).length;
  if(!n)return "";
  return '<div class="spell-prompt"><p>今天学过的 '+n+' 个词，要不要拼一遍巩固？拼对才算真记住。</p>'+
    '<div class="row"><button class="btn" data-act="spell-go">去拼写练习</button>'+
    '<button class="btn line" data-act="spell-skip">暂时不拼写</button></div></div>';
}
function reviewHelpHtml(){
  var h='<div class="review-help"><button class="review-help-head" data-act="wrong-help" aria-expanded="'+wrongHelpOpen+'">复习是怎么算的？点「认识」就直接过了吗？<span class="chev">'+(wrongHelpOpen?"收起 ▴":"展开 ▾")+'</span></button>';
  if(wrongHelpOpen){
    h+='<ul>'+
      '<li>点<b>「认识」</b>：这次算过，但不是从此不管了。这个词会隔 <b>1→2→4→7→15→30 天</b>再出现考你，30 天那次还认识，才算真记住、移出错词本。</li>'+
      '<li>点<b>「模糊」</b>：想起来了但不熟。阶段不变，明天再练，这一轮还会再出现一次。</li>'+
      '<li>点<b>「忘记了」</b>：回到起点，今天稍后再练（短间隔优先），这一轮还会再出现一次巩固。掌握级越高，认识后的间隔拉得越长；掌握级低，间隔自动缩短。</li>'+
      '<li>点完先看详情确认：发现其实没记住，详情页有红色的<b>「忘记了」</b>可以改判，不会直接放你过去。</li>'+
      '<li>想练拼写：用单词页上面的<b>「拼写练习」</b>，把今天学过的词拼一遍，拼错会进错词本。</li></ul>';
  }
  return h+"</div>";
}
function spellCardHtml(p){
  if(p===me)restoreSpellProgress();
  var words=spellWords(p), h='<div class="card spell-card" id="spellCard">';
  h+='<div class="spell-head"><div class="spell-badge" aria-hidden="true">Aa</div><div class="grow"><h2>拼写练习</h2>'+
     '<p class="muted small">可选，不强制。背完当天可直接拼今日单词，也可拼以前的：看中文和音标拼英文，拼错进错词本。</p></div></div>';
  if(spellQuiz&&spellQuiz.owner===p){
    var spellRemainN=(spellQuiz.remain||[]).length;
    h+='<div class="row" style="margin-top:12px"><span class="badge amber">'+(spellQuiz.phase==="done"?"这一组拼完了":"拼写进行中 "+(spellQuiz.idx+1)+" / "+spellQuiz.list.length)+(spellRemainN?" · 还剩 "+spellRemainN+" 个":"")+'</span>'+
       (spellQuiz.phase==="done"&&spellRemainN
         ?'<button class="btn" data-act="spell-next-group">▶ 拼下一组（还剩 '+spellRemainN+' 个）</button>'
         :'<button class="btn" data-act="spell-focus-enter">▶ 继续拼写</button>')+'</div>';
  }else if(spellOpen&&p===me){
    h+=spellScopeHtml(p)+groupSizeHtml("spell")+'<div class="row" style="margin-top:12px"><span class="badge amber">可拼 '+words.length+' 个词</span>'+
       '<button class="btn" data-act="spell-focus-enter">▶ 继续选词拼写</button></div>';
  }else if(spellOpen){
    if(!words.length){
      h+=spellScopeHtml(p)+'<p class="muted" style="margin-top:10px">这个范围还没有可拼的词。换个范围，或先背单词/复习错词。</p>'+
         '<button class="btn line" style="margin-top:8px" data-act="spell-close">收起</button>';
    }else{
      var selCount=words.filter(function(w){ return spellSel[w.word.toLowerCase()]!==false; }).length;
      h+=spellScopeHtml(p)+'<p style="margin:12px 0 0"><b>勾选要拼的词</b> <span class="muted small">已选 <span id="spellSelCount">'+selCount+'</span> / '+words.length+' 个</span></p>'+
         '<div class="row" style="margin-top:8px"><button class="btn sm ghost" data-act="spell-all">一键全选</button>'+
         '<button class="btn sm line" data-act="spell-none">全不选</button></div>'+
         '<div class="spell-list">'+words.map(function(w){
           var k=w.word.toLowerCase();
           return '<label class="spell-row"><input type="checkbox" class="spell-check" data-word="'+esc(k)+'"'+(spellSel[k]!==false?" checked":"")+' aria-label="勾选 '+esc(w.word)+'">'+
             '<span class="grow"><span class="w">'+esc(w.word)+'</span> <span class="p">'+esc(w.phonetic||"")+'</span>'+
             '<div class="m">'+esc(normPos(w.meaning||"（未填中文意思）"))+'</div></span>'+
             w.srcs.map(function(s){ return '<span class="spell-src">'+esc(s)+'</span>'; }).join("")+'</label>';
         }).join("")+'</div>'+
         '<div class="row" style="margin-top:12px"><button class="btn grow" id="spellStartBtn" data-act="spell-start"'+(selCount?"":" disabled")+'>开始拼写（本组 '+Math.min(selCount,groupSizes.spell||selCount)+' 个）</button>'+
         '<button class="btn line" data-act="spell-close">收起</button></div>'+
         '<p class="muted small" style="margin-top:8px">顺序会打乱，英文遮住，只看中文和音标拼。大小写不敏感，中途随时可退出。</p>';
    }
  }else{
    h+=spellScopeHtml(p)+groupSizeHtml("spell")+'<div class="row" style="margin-top:12px"><span class="badge'+(words.length?" amber":"")+'">可拼 '+words.length+' 个词</span>'+
       (words.length?'<button class="btn" data-act="spell-open">选词开始拼写</button>'
                    :'<span class="muted small">这个范围还没有词，换个范围试试</span>')+'</div>';
  }
  return h+"</div>";
}
function spellQuizHtml(){
  var q=spellQuiz, h='<div class="spell-quiz">';
  if(q.phase==="done"){
    var right=q.results.filter(function(r){ return r.ok; }).length, wrong=q.results.filter(function(r){ return !r.ok; });
    h+='<p class="muted small" style="text-align:center">拼写练习成绩</p>'+
       '<div class="spell-score">对 '+right+' 个 · 错 '+wrong.length+' 个</div>'+
       '<p class="muted" style="text-align:center">'+(wrong.length?"拼错的已经进错词本了，记得按排期复习。":"🎉 全对，拼写很扎实！")+'</p>';
    if(wrong.length){
      h+='<div class="spell-list" style="max-height:none">'+wrong.map(function(r){
        return '<div class="spell-row"><span class="grow"><span class="w">'+esc(r.word)+'</span> <span class="p">'+esc(r.phonetic||"")+'</span>'+
          '<div class="m">'+esc(normPos(r.meaning||""))+(r.input?' · 你写的是 '+esc(r.input):" · 没拼出来")+'</div></span></div>';
      }).join("")+'</div>';
    }
    h+='<div class="row" style="margin-top:12px">'+
       (wrong.length?'<button class="btn grow" data-act="spell-retry-wrong">再拼一遍错的（'+wrong.length+' 个）</button>':"")+
       '<button class="btn '+(wrong.length?"line":"grow")+'" data-act="spell-reselect">重新选词</button>'+
       '<button class="btn line" data-act="spell-close">完成</button></div>';
    return h+"</div>";
  }
  var item=q.list[q.idx];
  h+='<div class="wc-progress"><span>拼写练习 <b>'+(q.idx+1)+' / '+q.list.length+'</b></span><span>对 '+q.results.filter(function(r){return r.ok;}).length+' · 错 '+q.results.filter(function(r){return !r.ok;}).length+'</span></div>';
  if(q.phase==="ask"){
    var lines=parseMeaningLines(item.meaning);
    var blanks=item.word.split("").map(function(c){ return /[A-Za-z]/.test(c)?"_":c===" "?"&nbsp;&nbsp;":esc(c); }).join(" ");
    var letterCount=item.word.replace(/[^A-Za-z]/g,"").length;
    h+='<p class="muted small">看中文和音标，拼出英文（大小写不敏感）</p>'+
       (lines.length?lines.slice(0,1).map(function(l){ return '<div class="spell-mean">'+(l.pos?'<span class="pos">'+esc(l.pos)+'</span>':"")+esc(firstGloss(item.meaning))+'</div>'; }).join("")
                    :'<div class="spell-mean">（没填中文意思，听发音拼）</div>')+
       '<div class="spell-phon">'+(item.phonetic?'<span>'+esc(item.phonetic)+'</span>':"")+
       '<button class="wc-speak" data-act="speak" data-text="'+esc(item.word)+'" data-accent="'+cardAccent+'" data-keep-focus="1" aria-label="听发音（键盘不收起）">'+SPK+'</button></div>'+
       '<div class="spell-blanks" aria-hidden="true">'+blanks+'</div>'+
       '<p class="muted small">共 '+letterCount+' 个字母</p>'+
       '<input id="spellInput" value="'+esc(q.draft||"")+'" placeholder="输入英文拼写" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-label="输入英文拼写">'+
       '<div class="row" style="margin-top:12px"><button class="btn grow" data-act="spell-check">检查</button>'+
       '<button class="btn line" data-act="spell-giveup">不会拼，看答案</button></div>'+
       '<button class="btn sm line" style="width:100%;margin-top:8px" data-act="spell-exit">退出练习</button>';
  }else{
    var last=q.results[q.results.length-1];
    h+='<p class="result-line '+(last.ok?"ok":"bad")+'" style="margin-top:4px">'+(last.ok?"✓ 拼对了！":last.gaveUp?"没关系，记住这个拼写":"✕ 拼错了")+'</p>'+
       '<div class="spell-word-big">'+esc(item.word)+'</div>'+
       '<div class="spell-phon">'+(item.phonetic?'<span>'+esc(item.phonetic)+'</span>':"")+
       '<button class="wc-speak" data-act="speak" data-text="'+esc(item.word)+'" data-accent="'+cardAccent+'" data-keep-focus="1" aria-label="听发音（键盘不收起）">'+SPK+'</button>'+
       '<span style="font-size:15px">'+esc(firstGloss(item.meaning))+'</span></div>'+
       (last.ok?"":'<p class="muted" style="margin-top:8px">'+(last.input?'你写的是 <b>'+esc(last.input)+'</b>。':"")+'正确拼写是 <b>'+esc(item.word)+'</b>，已进错词本，记得复习。</p>')+
       '<div class="row" style="margin-top:12px"><button class="btn grow" data-act="spell-next">'+(q.idx+1<q.list.length?"下一词":"看成绩")+'</button>'+
       '<button class="btn line" data-act="spell-exit">退出练习</button></div>';
  }
  return h+"</div>";
}

/* v40.43 拼写独立专注界面：整屏固定（顶部返回+进度、中间内部滚动、底部操作固定），
   选词/答题/反馈/成绩全程不回单词页长页面，点检查/下一词只换内容不跳。返回退出保留进度。 */
function spellFocusHtml(p){
  var words=spellWords(p), q=spellQuiz;
  var head, body="", foot="";
  if(q&&q.owner===p){
    var done=q.phase==="done", right=q.results.filter(function(r){return r.ok;}).length, wrong=q.results.filter(function(r){return !r.ok;});
    head='<button class="vf-back" data-act="spell-focus-exit" aria-label="退出拼写专注界面，回到单词页（进度保留）">‹</button>'+
      '<div class="vf-prog"><span class="vf-count">'+(done?q.list.length:q.idx+1)+" / "+q.list.length+'</span> <span class="muted small">拼写练习 · '+NAMES[p]+" · 对 "+right+" · 错 "+wrong.length+"</span>"+
      '<div class="bar"><i style="width:'+Math.round((done?q.list.length:q.idx)/q.list.length*100)+'%"></i></div></div>'+autoSpeakBtn("spell");
    if(done){
      body='<p class="muted small" style="text-align:center;margin-top:18px">拼写练习成绩</p>'+
        '<div class="spell-score">对 '+right+' 个 · 错 '+wrong.length+' 个</div>'+
        '<p class="muted" style="text-align:center">'+(wrong.length?"拼错的已经进错词本了，记得按排期复习。":"🎉 全对，拼写很扎实！")+'</p>';
      if(wrong.length)body+='<div class="spell-list">'+wrong.map(function(r){
        return '<div class="spell-row"><span class="grow"><span class="w">'+esc(r.word)+'</span> <span class="p">'+esc(r.phonetic||"")+'</span>'+
          '<div class="m">'+esc(normPos(r.meaning||""))+(r.input?' · 你写的是 '+esc(r.input):" · 没拼出来")+'</div></span></div>';
      }).join("")+'</div>';
      var spellRemain=(q.remain||[]).length;
      foot=(spellRemain?'<button class="btn" style="width:100%;min-height:52px;margin-bottom:8px" data-act="spell-next-group">▶ 拼下一组（还剩 '+spellRemain+' 个）</button>':"")+
        '<div class="sf-footrow '+(wrong.length?"":"single")+'">'+
        (wrong.length?'<button class="lineb" data-act="spell-reselect">重新选词</button><button class="next" data-act="spell-retry-wrong">再拼一遍错的（'+wrong.length+'）</button>'
                     :'<button class="next" data-act="spell-close">完成</button>')+'</div>'+
        (wrong.length?'<button class="btn sm line" style="width:100%;margin-top:8px" data-act="spell-close">完成</button>':"");
    }else{
      var item=q.list[q.idx];
      if(q.phase==="ask"){
        var lines=parseMeaningLines(item.meaning);
        var blanks=item.word.split("").map(function(c){ return /[A-Za-z]/.test(c)?"_":c===" "?"&nbsp;&nbsp;":esc(c); }).join(" ");
        var letterCount=item.word.replace(/[^A-Za-z]/g,"").length;
        body='<div class="vf-wordzone"><p class="muted small">看中文和音标，拼出英文（大小写不敏感）</p>'+
          (lines.length?lines.slice(0,1).map(function(l){ return '<div class="spell-mean">'+(l.pos?'<span class="pos">'+esc(l.pos)+'</span>':"")+esc(firstGloss(item.meaning))+'</div>'; }).join("")
                       :'<div class="spell-mean">（没填中文意思，听发音拼）</div>')+
          '<div class="spell-phon">'+(item.phonetic?'<span>'+esc(item.phonetic)+'</span>':"")+
          '<button class="wc-speak" data-act="speak" data-text="'+esc(item.word)+'" data-accent="'+cardAccent+'" data-keep-focus="1" aria-label="听发音（键盘不收起）">'+SPK+'</button></div>'+
          '<div class="spell-blanks" aria-hidden="true">'+blanks+'</div>'+
          '<p class="muted small">共 '+letterCount+' 个字母</p></div>'+
          '<input id="spellInput" value="'+esc(q.draft||"")+'" placeholder="输入英文拼写" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-label="输入英文拼写">';
        foot='<div class="sf-footrow"><button class="lineb" data-act="spell-giveup">不会拼，看答案</button>'+
             '<button class="next" data-act="spell-check">检查</button></div>';
      }else{
        var last=q.results[q.results.length-1];
        body='<div class="vf-wordzone"><p class="result-line '+(last.ok?"ok":"bad")+'">'+(last.ok?"✓ 拼对了！":last.gaveUp?"没关系，记住这个拼写":"✕ 拼错了")+'</p>'+
          '<div class="spell-word-big">'+esc(item.word)+'</div>'+
          '<div class="spell-phon">'+(item.phonetic?'<span>'+esc(item.phonetic)+'</span>':"")+
          '<button class="wc-speak" data-act="speak" data-text="'+esc(item.word)+'" data-accent="'+cardAccent+'" data-keep-focus="1" aria-label="听发音（键盘不收起）">'+SPK+'</button>'+
          '<span style="font-size:15px">'+esc(firstGloss(item.meaning))+'</span></div>'+
          (last.ok?"":'<p class="muted" style="margin-top:10px;text-align:center">'+(last.input?'你写的是 <b>'+esc(last.input)+'</b>。':"")+'正确拼写是 <b>'+esc(item.word)+'</b>，已进错词本，记得复习。</p>')+'</div>';
        foot='<div class="sf-footrow"><button class="lineb" data-act="spell-exit">退出练习</button>'+
             '<button class="next" data-act="spell-next">'+(q.idx+1<q.list.length?"下一词":"看成绩")+'</button></div>';
      }
    }
  }else{
    var selCount=words.filter(function(w){ return spellSel[w.word.toLowerCase()]!==false; }).length;
    head='<button class="vf-back" data-act="spell-focus-exit" aria-label="退出拼写专注界面，回到单词页">‹</button>'+
      '<div class="vf-prog"><span class="vf-count">拼写练习</span> <span class="muted small">已选 <span id="spellSelCount">'+selCount+'</span> / '+words.length+' 个</span>'+
      '<div class="bar"><i style="width:'+(words.length?Math.round(selCount/words.length*100):0)+'%"></i></div></div>'+autoSpeakBtn("spell");
    if(!words.length){
      body=spellScopeHtml(p)+'<p class="muted" style="text-align:center;margin-top:32px">这个范围还没有可拼的词。<br>换个范围，或先背单词/复习错词。</p>';
      foot='<div class="sf-footrow single"><button class="next" data-act="spell-close">返回单词页</button></div>';
    }else{
      body=spellScopeHtml(p)+groupSizeHtml("spell")+'<div class="row" style="margin:4px 0 10px"><button class="btn sm ghost" data-act="spell-all">一键全选</button>'+
        '<button class="btn sm line" data-act="spell-none">全不选</button>'+
        '<span class="muted small">顺序打乱，只看中文和音标拼</span></div>'+
        '<div class="spell-list">'+words.map(function(w){
          var k=w.word.toLowerCase();
          return '<label class="spell-row"><input type="checkbox" class="spell-check" data-word="'+esc(k)+'"'+(spellSel[k]!==false?" checked":"")+' aria-label="勾选 '+esc(w.word)+'">'+
            '<span class="grow"><span class="w">'+esc(w.word)+'</span> <span class="p">'+esc(w.phonetic||"")+'</span>'+
            '<div class="m">'+esc(normPos(w.meaning||"（未填中文意思）"))+'</div></span>'+
            w.srcs.map(function(x){ return '<span class="spell-src">'+esc(x)+'</span>'; }).join("")+'</label>';
        }).join("")+'</div>';
      foot='<div class="sf-footrow"><button class="lineb" data-act="spell-close">收起</button>'+
           '<button class="next" id="spellStartBtn" data-act="spell-start"'+(selCount?"":" disabled")+'>开始拼写（'+selCount+' 个）</button></div>';
    }
  }
  return '<div class="vf" id="spellCard"><div class="vf-head">'+head+'</div>'+
    '<div class="vf-body sf-body'+(q&&q.owner===p&&q.phase==="ask"?" sf-ask":"")+'">'+body+'</div>'+
    '<div class="vf-foot">'+foot+'</div></div>';
}
function focusSpellInput(){
  var el=$("spellInput");
  if(el){ try{ el.focus({preventScroll:true}); el.setSelectionRange(el.value.length,el.value.length); }catch(e){ try{el.focus();}catch(e2){} } }
}
/* v40.46 拼写自动读词：进入每词（开始/下一词/重拼错词/继续）时若开关开则自动发音；
   只从点击处理里调用，开关与背单词/错词复习共用同一本地设置 */
function speakSpellAuto(){ if(spellQuiz&&spellQuiz.phase==="ask"&&spellQuiz.list[spellQuiz.idx]){ autoSpeakReady=true; speakAuto(spellQuiz.list[spellQuiz.idx].word); } }
function updateSpellSelCount(){
  var words=spellWords(vocabView), n=words.filter(function(w){ return spellSel[w.word.toLowerCase()]!==false; }).length;
  var c=$("spellSelCount"); if(c)c.textContent=n;
  var b=$("spellStartBtn"); if(b){ b.disabled=!n; b.textContent="开始拼写（本组 "+Math.min(n,groupSizes.spell||n)+" 个）"; }
}


/* ---------- 背单词详情卡：常用词内置详情（例句/搭配/派生/词根/近义） ----------
   没收录的词走下面的规则生成：例句先找课程对话原句，找不到用通用句式并标注；
   搭配/派生/词根/近义用规则 + 单词本/词包里同词根、同中文释义的词拼，拼不出显示「暂无」。 */
let WORD_DETAIL = {}; /* v40.62 数据拆到 data/word-detail.json 按需加载 */

/* 释义按词性分行：「adj. 有耐心的；n. 病人」→ 两行；「v. 推荐；建议」→ 一行 v. 推荐，建议 */
function parseMeaningLines(meaning){
  var raw=String(meaning||"").trim();
  if(!raw)return [{pos:"",text:"（未填中文意思）"}];
  var lines=[], posRe=/^((?:(?:vt|vi|adv|adj|ad|a|v|n|prep|conj|pron|num|art|int|aux)\.\s*)+)(.*)$/;
  raw.split(/[；;]/).forEach(function(seg){
    seg=seg.trim(); if(!seg)return;
    var m=seg.match(posRe);
    if(m)lines.push({pos:normPos(m[1].trim()),text:m[2].trim()});
    else if(lines.length)lines[lines.length-1].text+="，"+seg;
    else lines.push({pos:"",text:seg});
  });
  return lines.length?lines:[{pos:"",text:raw}];
}
function glossSegments(meaning){
  var seen={}, out=[];
  String(meaning||"").replace(/(?:vt|vi|adv|adj|ad|a|v|n|prep|conj|pron|num|art|int|aux)\.\s*/g," ")
    .split(/[；;，,、/\s]+/).forEach(function(x){
      x=x.replace(/[（(].*?[）)]/g,"").trim();
      if(x&&!seen[x]){seen[x]=1;out.push(x);}
    });
  return out;
}
function firstGloss(meaning){ var g=glossSegments(meaning); return g.length?g[0]:"这个词"; }
function primaryPos(meaning){ var l=parseMeaningLines(meaning); return l.length?l[0].pos.replace(/\.$/,""):""; }
function escapeRe(s){ return String(s).replace(/[.*+?^${}()|[\]\\]/g,"\\$&"); }
/* 目标词的常见词形（原形/三单/过去/进行），例句查找与加粗共用 */
function wordForms(word){
  var w=String(word||"").trim().toLowerCase(), forms=[w];
  if(/^[a-z]+$/.test(w)){
    forms.push(w+"s",w+"es",w+"d",w+"ed",w+"ing");
    if(/e$/.test(w))forms.push(w.slice(0,-1)+"ing");
    if(/[^aeiou]y$/.test(w))forms.push(w.slice(0,-1)+"ies",w.slice(0,-1)+"ied");
    if(/ie$/.test(w))forms.push(w.slice(0,-2)+"ying");
  }
  return forms;
}
function wordFormRe(word){
  var forms=wordForms(word).sort(function(a,b){return b.length-a.length;}).map(escapeRe);
  return new RegExp("\\b("+forms.join("|")+")\\b","i");
}
function highlightWord(en,word){
  var safe=esc(en), re=new RegExp(wordFormRe(word).source,"gi");
  return safe.replace(re,"<b>$1</b>");
}
/* 例句：内置库 → 课程对话/句型/语法例句原句 → 通用句式（标注 generic） */
function exampleFor(w){
  var key=w.word.trim().toLowerCase(), hit=WORD_DETAIL[key];
  if(hit&&hit.ex)return {en:hit.ex[0],zh:hit.ex[1],generic:false};
  var re=wordFormRe(w.word), found=null;
  allDailyLessons().forEach(function(les){
    if(found)return;
    var lines=les.dialogue.map(function(d){return [d.en,d.zh];})
      .concat(les.patterns.map(function(p){return [p.en,p.zh];}))
      .concat(les.grammarExamples.map(function(p){return [p.en,p.zh];}));
    for(var i=0;i<lines.length;i++){ if(re.test(lines[i][0])){ found={en:lines[i][0],zh:lines[i][1],generic:false}; break; } }
  });
  if(found)return found;
  var pos=primaryPos(w.meaning), gloss=firstGloss(w.meaning), word=w.word.trim();
  if(!/^[A-Za-z][A-Za-z'-]*$/.test(word))
    return {en:"I want to remember the phrase \""+word+"\".",zh:"我想记住「"+word+"」这个短语（"+gloss+"）。",generic:true};
  if(pos==="v"||pos==="vt"||pos==="vi")
    return {en:"I need to "+word+" it step by step.",zh:"我需要一步步地"+gloss+"。",generic:true};
  if(pos==="adj")
    return {en:"It feels very "+word+" to me.",zh:"我觉得它很"+gloss.replace(/的$/,"")+"。",generic:true};
  if(pos==="adv")
    return {en:"She did it "+word+".",zh:"她"+gloss.replace(/地$/,"")+"地做了这件事。",generic:true};
  if(pos==="n")
    return {en:"This "+word+" means a lot to me.",zh:"这个"+gloss+"对我很重要。",generic:true};
  return {en:"I want to remember the word \""+word+"\".",zh:"我想记住「"+word+"」这个词（"+gloss+"）。",generic:true};
}
function collocationsFor(w){
  var hit=WORD_DETAIL[w.word.trim().toLowerCase()];
  if(hit&&hit.col)return hit.col;
  var pos=primaryPos(w.meaning), gloss=firstGloss(w.meaning), word=w.word.trim();
  if(!/^[A-Za-z][A-Za-z'-]*$/.test(word))return [];
  if(pos==="v"||pos==="vt"||pos==="vi")
    return [["need to "+word,"需要"+gloss],["try to "+word,"试图"+gloss],["want to "+word,"想要"+gloss]];
  if(pos==="adj"){
    var g=gloss.replace(/的$/,"");
    return [["very "+word,"很"+g],["so "+word,"如此"+g],["really "+word,"真的很"+g]];
  }
  if(pos==="n"){
    var art=/^[aeiou]/i.test(word)?"an ":"a ";
    return [[art+word,"一个"+gloss],["this "+word,"这个"+gloss],["my "+word,"我的"+gloss]];
  }
  return [];
}
/* 派生：内置库 → 单词本/词包/课程词里同词干的真实词 → 安全的后缀规则 */
function derivativesFor(w,p){
  var hit=WORD_DETAIL[w.word.trim().toLowerCase()];
  if(hit&&hit.der)return hit.der;
  var word=w.word.trim().toLowerCase(), out=[], seen={};
  seen[word]=1;
  function push(en,pos,zh){ var k=en.toLowerCase(); if(seen[k]||out.length>=5)return; seen[k]=1; out.push([en,pos,zh]); }
  if(/^[a-z]+$/.test(word)&&word.length>=4){
    var stems=[word];
    if(/e$/.test(word))stems.push(word.slice(0,-1));
    if(/[^aeiou]y$/.test(word))stems.push(word.slice(0,-1)+"i");
    if(/te$/.test(word))stems.push(word.slice(0,-2)+"t");
    var pool=dailyPool().concat(vocabOf(p));
    pool.forEach(function(c){
      if(out.length>=5||!c||!c.word)return;
      var cw=c.word.trim().toLowerCase();
      if(seen[cw]||!/^[a-z]+$/.test(cw)||cw.length>word.length+7)return;
      var match=stems.some(function(st){return st.length>=4&&cw.indexOf(st)===0;});
      if(match)push(c.word,primaryPos(c.meaning)?primaryPos(c.meaning)+".":"",firstGloss(c.meaning));
    });
  }
  if(!out.length&&/^[a-z]+$/.test(word)){
    var pos=primaryPos(w.meaning), gloss=firstGloss(w.meaning);
    if(pos==="adj"){
      var adv=/[^aeiou]y$/.test(word)?word.slice(0,-1)+"ily"
        :/[^aeiou]le$/.test(word)?word.slice(0,-1)+"y"
        :/ic$/.test(word)?word+"ally":word+"ly";
      push(adv,"adv.",gloss.replace(/的$/,"")+"地");
      if(/[^aeiou]y$/.test(word))push(word.slice(0,-1)+"iness","n.",gloss.replace(/的$/,""));
      else if(/(ful|less|ous)$/.test(word))push(word+"ness","n.",gloss.replace(/的$/,""));
    }else if(pos==="v"||pos==="vt"||pos==="vi"){
      var ing=/ie$/.test(word)?word.slice(0,-2)+"ying"
        :/[^aeiou]e$/.test(word)?word.slice(0,-1)+"ing":word+"ing";
      var past=/e$/.test(word)?word+"d"
        :/[^aeiou]y$/.test(word)?word.slice(0,-1)+"ied":word+"ed";
      push(ing,"v-ing",gloss+"（进行/动名词）");
      push(past,"v-ed",gloss+"（过去式）");
    }
  }
  return out;
}
var ROOT_PREFIXES=[["un","不、否定"],["dis","不、相反"],["mis","错误地"],["re","再、向回"],["pre","在…之前"],["post","在…之后"],["over","过度、在上"],["under","在下、低于"],["out","超出"],["anti","反对、防"],["auto","自己、自动"],["inter","在…之间"],["trans","穿过、转变"],["super","超级、在上"],["sub","在…之下"],["non","非、不"],["multi","多"],["tele","远距离"],["photo","光"],["bio","生命"],["geo","地球"],["therm","热"],["chron","时间"],["phon","声音"],["graph","写、画"],["micro","微小"],["macro","宏观、大"],["mini","小"],["co","共同"],["bi","二"],["tri","三"],["pro","向前、支持"],["de","向下、去除"],["ex","向外"]];
var ROOT_STEMS=[["spect","看"],["struct","建造"],["press","压"],["script","写"],["scrib","写"],["gress","走、步"],["tract","拉"],["dict","说"],["port","搬运"],["form","形状、形成"],["miss","送"],["grad","步、级"],["vent","来"],["fact","做"],["phon","声音"],["graph","写、画"],["therm","热"],["chron","时间"],["path","感受"],["mort","死"],["aqua","水"],["terr","土地"],["dent","牙"],["corp","身体"],["rupt","破"],["flex","弯"],["ject","投、扔"],["lect","选、读"],["sens","感觉"],["sent","感觉"],["tain","握住"],["vers","转"],["vert","转"],["duce","引导"],["duct","引导"],["pend","悬挂"],["clus","关"],["clud","关"],["quer","问、求"],["quis","问、求"],["rect","直、正"],["sequ","跟随"],["spir","呼吸"],["stit","站立"],["tact","触摸"],["tang","触摸"],["temp","时间"],["tend","伸展"],["tens","伸展"],["audi","听"],["visu","看"],["gene","产生"],["viva","活"],["capit","头"],["meter","测量"],["scope","看"],["logy","学问"],["phobia","恐惧"],["cide","切、杀"],["vor","吃"],["scrib","写"],["puls","推"],["curr","跑"],["curs","跑"],["jur","法"],["leg","法、读"],["liber","自由"],["loc","地方"],["magn","大"],["manu","手"],["mar","海"],["med","中间、治疗"],["memor","记忆"],["migr","移动"],["mort","死"],["nov","新"],["omni","全"],["oper","工作"],["pater","父"],["mater","母"],["ped","脚"],["pel","推"],["pend","悬挂"],["pet","寻求"],["phil","爱"],["polis","城市"],["popul","人民"],["prim","第一"],["psych","心灵"],["pugn","打"],["purg","净化"],["put","想、放"],["radic","根"],["reg","统治、直"],["rid","笑"],["rog","问"],["rot","轮、转"],["rur","乡村"],["sal","盐"],["san","健康"],["sci","知道"],["sect","切"],["sed","坐"],["sen","老"],["serv","服务、保存"],["sign","标记"],["simil","相似"],["solv","松开、解决"],["solu","松开"],["somn","睡眠"],["son","声音"],["soph","智慧"],["spec","看"],["sper","希望"],["stat","站"],["stell","星"],["sum","取"],["tac","沉默"],["tail","切"],["tect","盖"],["tele","远"],["tempor","时间"],["ten","握"],["term","界限、期限"],["terr","土地、吓"],["test","证明"],["text","编织、文"],["theo","神"],["therm","热"],["tim","怕"],["tort","扭"],["tox","毒"],["tract","拉"],["trib","给予、部落"],["turb","搅乱"],["umbr","影"],["urb","城市"],["vac","空"],["vad","走"],["vag","漫游"],["val","强、价值"],["van","空"],["vari","变化"],["ven","来"],["ver","真"],["verb","词"],["vers","转"],["vest","衣"],["via","路"],["vict","征服"],["vid","看"],["vig","活力"],["vil","卑贱"],["vin","酒"],["vir","男、力"],["vis","看"],["vit","生命"],["viv","活"],["voc","声音、叫"],["vol","意愿、飞"],["vor","吃"],["vulg","人群"]];
var ROOT_SUFFIXES=[["tion","名词后缀（动作/状态）"],["sion","名词后缀（动作/状态）"],["ness","名词后缀（性质）"],["ment","名词后缀（动作/结果）"],["ship","名词后缀（状态/关系）"],["hood","名词后缀（状态/时期）"],["ity","名词后缀（性质）"],["ism","名词后缀（主义/行为）"],["ist","名词后缀（…的人）"],["ful","形容词后缀（充满）"],["less","形容词后缀（没有）"],["able","形容词后缀（能够…的）"],["ible","形容词后缀（能够…的）"],["ous","形容词后缀（多…的）"],["ive","形容词后缀（有…倾向的）"],["ical","形容词后缀"],["ence","名词后缀（状态）"],["ance","名词后缀（状态）"],["age","名词后缀"],["dom","名词后缀（状态/领域）"],["ward","向…方向"],["wise","以…方式"],["ify","动词后缀（使变成）"],["ize","动词后缀（使变成）"],["ise","动词后缀（使变成）"],["ate","动词/形容词后缀"],["ent","形容词/名词后缀"],["ant","形容词/名词后缀"],["ly","副词后缀"],["er","名词后缀（…的人/物）"],["or","名词后缀（…的人/物）"],["al","形容词后缀"],["ic","形容词后缀"],["y","形容词后缀（多…的）"]];
function rootFor(w){
  var hit=WORD_DETAIL[w.word.trim().toLowerCase()];
  if(hit&&hit.root)return hit.root;
  var word=w.word.trim().toLowerCase();
  if(!/^[a-z]+$/.test(word)||word.length<5)return "";
  var parts=[], rest=word;
  var preHit=null;
  ROOT_PREFIXES.forEach(function(pre){
    if(rest.indexOf(pre[0])===0&&rest.length-pre[0].length>=4&&(!preHit||pre[0].length>preHit[0].length))preHit=pre;
  });
  if(preHit){ parts.push(preHit[0]+"-（"+preHit[1]+"）"); rest=rest.slice(preHit[0].length); }
  var stemHit=null;
  ROOT_STEMS.forEach(function(st){
    if(st[0].length<4)return;
    if(rest.indexOf(st[0])>=0&&(!stemHit||st[0].length>stemHit[0].length))stemHit=st;
  });
  if(stemHit)parts.push(stemHit[0]+"（"+stemHit[1]+"）");
  var sufHit=null;
  ROOT_SUFFIXES.forEach(function(suf){
    if(word.length-suf[0].length>=3&&word.slice(-suf[0].length)===suf[0]&&(!stemHit||suf[0]!==stemHit[0])&&(!sufHit||suf[0].length>sufHit[0].length))sufHit=suf;
  });
  if(sufHit)parts.push("-"+sufHit[0]+"（"+sufHit[1]+"）");
  /* 只保留可信的拆解：有词根命中，或强前缀，或强后缀；弱前缀/弱后缀单独出现容易拆错（如 really、family），宁可暂无 */
  var strongPre={"un":1,"dis":1,"mis":1,"pre":1,"post":1,"over":1,"under":1,"anti":1,"auto":1,"inter":1,"trans":1,"super":1,"multi":1,"tele":1,"photo":1,"bio":1,"geo":1,"therm":1,"chron":1,"phon":1,"graph":1,"micro":1,"macro":1,"non":1,"sub":1,"out":1};
  var strongSuf={"tion":1,"sion":1,"ness":1,"ment":1,"ship":1,"hood":1,"ity":1,"ism":1,"ful":1,"less":1,"able":1,"ible":1,"ous":1,"ive":1,"ence":1,"ance":1,"dom":1,"ify":1,"ize":1,"ise":1,"ward":1,"wise":1};
  var prePart=parts.length&&parts[0].indexOf("-（")>0?parts[0]:null;
  var sufPart=parts.length&&parts[parts.length-1].indexOf("-")===0?parts[parts.length-1]:null;
  if(!stemHit){
    var preName=prePart?prePart.split("-")[0]:"";
    var sufName=sufPart?sufPart.slice(1).split("（")[0]:"";
    if(strongPre[preName])parts=[prePart].concat(sufPart?[sufPart]:[]);
    else if(strongSuf[sufName])parts=[sufPart];
    else return "";
  }
  if(!parts.length)return "";
  return word+" = "+parts.join(" + ")+"。拆开记，比死记字母顺序容易。";
}
/* 近义：内置库 → 单词本/词包/课程词里中文释义完全相同的词 */
function synonymsFor(w,p){
  var hit=WORD_DETAIL[w.word.trim().toLowerCase()];
  if(hit&&hit.syn)return hit.syn;
  var mine=glossSegments(w.meaning), word=w.word.trim().toLowerCase();
  var stop={"东西":1,"事情":1,"情况":1,"方式":1,"方面":1,"部分":1,"样子":1,"感觉":1,"时候":1,"地方":1};
  mine=mine.filter(function(g){return !stop[g];});
  if(!mine.length)return [];
  var out=[], seen={}; seen[word]=1;
  var pool=dailyPool().concat(vocabOf(p));
  /* 反向查内置库：别的词把当前词列为近义时，那个词也是当前词的近义 */
  Object.keys(WORD_DETAIL).forEach(function(k){
    if(out.length>=6||seen[k])return;
    var entry=WORD_DETAIL[k];
    if(entry.syn&&entry.syn.some(function(sy){return sy[0].toLowerCase()===word;})){
      var found=pool.filter(function(c){return c.word&&c.word.trim().toLowerCase()===k;})[0];
      seen[k]=1; out.push([k,found?found.meaning:""]);
    }
  });
  pool.forEach(function(c){
    if(out.length>=6||!c||!c.word)return;
    var cw=c.word.trim().toLowerCase();
    if(seen[cw]||!/^[a-z][a-z' -]*$/.test(cw))return;
    var theirs=glossSegments(c.meaning);
    var share=mine.some(function(g){return theirs.indexOf(g)>=0;});
    if(share){ seen[cw]=1; out.push([c.word,c.meaning||""]); }
  });
  return out;
}
/* v40.41 例句/搭配 AI 生成：走 ai-proxy，失败回退本地模板（只取首义项）。
   v40.47：生成后写入 state.aiExamples 双人同步固定缓存（最早生成者胜出、不再覆盖），
   本机缓存仅作兜底/旧数据迁移；进入背词/复习时只后台预生成当前一类前方10个例句，下一词滚动补齐。 */
var AIEX_KEY="duo:aiExample:v1", aiExCache=null, aiExPending={}, aiExFailed={};
var aiExPrefetchQ=[], aiExQueued={}, aiExPrefetching=false, aiExCooldown={};
function aiExLoad(){ if(aiExCache)return aiExCache; aiExCache={};
  try{var r=storeGet(AIEX_KEY); if(r){var o=JSON.parse(r); if(o&&typeof o==="object")aiExCache=o;}}catch(e){} return aiExCache; }
function aiExSave(){ var c=aiExLoad(),k=Object.keys(c);
  if(k.length>3000)k.slice(0,k.length-3000).forEach(function(x){delete c[x];});
  storeSet(AIEX_KEY,JSON.stringify(c)); }
function aiExKey(w){ return w.word.trim().toLowerCase()+"|"+firstGloss(w.meaning); }
function aiExShared(){ if(!state||typeof state!=="object")return null;
  if(!state.aiExamples||typeof state.aiExamples!=="object"||Array.isArray(state.aiExamples))state.aiExamples={};
  return state.aiExamples; }
function aiExGet(w){ var k=aiExKey(w), shared=aiExShared();
  if(shared&&shared[k])return shared[k];
  var local=aiExLoad()[k]||null;
  if(local&&shared){ /* 旧本机例句迁移进双人同步缓存，固定下来 */
    shared[k]={en:local.en,zh:local.zh,col:local.col||[],ts:local.ts||Date.now()};
    if(room)saveSoon(true);
    return shared[k];
  }
  return local; }
function aiExStore(k,val){
  var shared=aiExShared();
  if(shared&&shared[k]){ aiExLoad()[k]=shared[k]; aiExSave(); return shared[k]; } /* 已有固定版不覆盖 */
  var entry={en:val.en,zh:val.zh,col:val.col||[],ts:Date.now()};
  if(shared)shared[k]=entry;
  aiExLoad()[k]=entry; aiExSave();
  if(room)saveSoon();
  return entry;
}
function aiExClean(o,w){
  if(!o||!o.en||!o.zh||!wordFormRe(w.word).test(String(o.en)))return null;
  var col=Array.isArray(o.col)?o.col.filter(function(c){return Array.isArray(c)&&c[0]&&c[1];}).slice(0,3)
    .map(function(c){return [String(c[0]).slice(0,60),String(c[1]).slice(0,40)];}):[];
  return {en:String(o.en).slice(0,200),zh:String(o.zh).slice(0,200),col:col};
}
function aiExMaybeRender(batchKeys){
  /* 预生成完成时仅当当前详情正等这批例句才刷新，避免后台刷屏打断操作 */
  try{
    if(tab!=="vocab")return;
    var cur=null, showing=false;
    if(wrongPicked&&wrongQueue.length){ cur=state.wrong[vocabView][wrongQueue[0]]; showing=true; }
    else if(vocabQuiz&&vocabQuiz.picked!==null&&queue.length){ cur=wordById(vocabView,queue[0]); showing=true; }
    if(showing&&cur&&batchKeys.indexOf(aiExKey(cur))>=0){ keepScrollOnce=true; renderBg(); }
  }catch(e){}
}
function aiExFetch(w){
  var k=aiExKey(w);
  if(!room||aiExPending[k]||aiExFailed[k]||aiExGet(w))return;
  if(!/^[A-Za-z][A-Za-z' -]*$/.test(w.word.trim()))return;
  aiExPending[k]=1;
  var prompt="你是英语词典例句作者。为单词 \""+w.word.trim()+"\"（释义："+String(w.meaning||"").slice(0,120)+"）写内容。只输出JSON，不要解释："+
    "{\"en\":\"一句自然英文例句，必须包含该词的正确词形，必须是常用日常场景（生活/学校/工作/出行等），简单自然、口语化，10词以内，不要生僻语境\",\"zh\":\"例句的自然中文翻译\","+
    "\"col\":[[\"常用搭配英文\",\"中文\"],[\"搭配2\",\"中文\"],[\"搭配3\",\"中文\"]]}。"+
    "中文只用最贴合的一个义项，不要罗列多个释义。";
  aiCall("chat",[{role:"user",content:prompt}]).then(function(reply){
    var m=String(reply).match(/\{[\s\S]*\}/); if(!m)throw new Error("parse");
    var clean=aiExClean(JSON.parse(m[0]),w); if(!clean)throw new Error("bad");
    aiExStore(k,clean); delete aiExPending[k]; aiExMaybeRender([k]);
  }).catch(function(){ delete aiExPending[k]; aiExFailed[k]=1; });
}
/* v40.47 批量预生成：队列前方词分批（每批 10 个）串行请求，缓存后详情直接显示。
   已缓存/生成中/冷却中的跳过；失败不标记永久失败，60 秒后可再试。 */
function aiExPrefetch(words,kind){
  if(!room||!words||!words.length)return;
  words.forEach(function(w){
    if(!w||!isValidWordEntry(w)||!/^[A-Za-z][A-Za-z' -]*$/.test(w.word.trim()))return;
    var k=aiExKey(w);
    if(aiExGet(w)||aiExPending[k]||aiExQueued[k])return;
    if(aiExCooldown[k]&&Date.now()-aiExCooldown[k]<60000)return;
    aiExQueued[k]=1; aiExPrefetchQ.push({word:w.word,meaning:w.meaning||"",key:k,kind:kind||""});
  });
  aiExPrefetchRun();
}
function aiExPrefetchRun(){
  if(aiExPrefetching||!aiExPrefetchQ.length)return;
  aiExPrefetching=true;
  var batch=aiExPrefetchQ.splice(0,10), batchKeys=[];
  batch.forEach(function(it){ delete aiExQueued[it.key]; aiExPending[it.key]=1; batchKeys.push(it.key); });
  var list=batch.map(function(it,i){ return (i+1)+". "+it.word.trim()+"（释义："+String(it.meaning||"").slice(0,80)+"）"; }).join("\n");
  var prompt="你是英语词典例句作者。为下面每个单词各写一句例句和3个常用搭配。只输出JSON数组，不要解释，顺序与单词一致：\n"+list+
    "\n格式：[{\"word\":\"单词原样\",\"en\":\"一句自然英文例句，必须包含该词的正确词形，常用日常场景（生活/学校/工作/出行等），简单自然、口语化，10词以内\",\"zh\":\"例句的自然中文翻译\",\"col\":[[\"常用搭配英文\",\"中文\"],[\"搭配2\",\"中文\"],[\"搭配3\",\"中文\"]]}]。"+
    "中文只用最贴合的一个义项，不要罗列多个释义。";
  aiCall("chat",[{role:"user",content:prompt}]).then(function(reply){
    var m=String(reply).match(/\[[\s\S]*\]/); if(!m)throw new Error("parse");
    var arr=JSON.parse(m[0]); if(!Array.isArray(arr))throw new Error("bad");
    var byWord={};
    arr.forEach(function(o){ if(o&&o.word)byWord[String(o.word).trim().toLowerCase()]=o; });
    batch.forEach(function(it){
      var o=byWord[it.word.trim().toLowerCase()];
      var clean=o?aiExClean(o,it):null;
      if(clean)aiExStore(it.key,clean); else aiExCooldown[it.key]=Date.now();
      delete aiExPending[it.key];
    });
    aiExMaybeRender(batchKeys);
  }).catch(function(){
    batch.forEach(function(it){ delete aiExPending[it.key]; aiExCooldown[it.key]=Date.now(); });
  }).then(function(){
    aiExPrefetching=false;
    if(aiExPrefetchQ.length)setTimeout(aiExPrefetchRun,400);
  });
}
function aiExPrefetchQueue(kind){
  /* v40.52 只预生成当前正在做的一类（背词或错词复习）前方 10 个，
     下一词时再滚动补齐到前方 10 个；另一类不提前生成，省 token。
     切换类别时丢弃尚未发出的旧类别排队项（已发出的请求不取消）。 */
  try{
    if(kind!=="vocab"&&kind!=="wrong")kind=wrongFocusActive?"wrong":(tab==="vocab"&&!vocabFocusExited&&!spellFocusActive)?"vocab":null;
    if(!kind)return;
    if(kind==="vocab"&&(tab!=="vocab"||wrongFocusActive||spellFocusActive))return; /* 不在单词页（如刚打开/导入同步）不提前生成 */
    if(kind==="wrong"&&(!wrongFocusActive||spellFocusActive))return; /* 没开始复习不提前生成 */
    aiExPrefetchQ=aiExPrefetchQ.filter(function(it){
      if(it.kind&&it.kind!==kind){ delete aiExQueued[it.key]; return false; }
      return true;
    });
    if(kind==="vocab"){
      if(queue&&queue.length)aiExPrefetch(queue.slice(0,10).map(function(id){return wordById(vocabView,id);}),"vocab");
    }else if(wrongQueue&&wrongQueue.length&&state&&state.wrong[vocabView]){
      aiExPrefetch(wrongQueue.slice(0,10).map(function(id){return state.wrong[vocabView][id];}),"wrong");
    }
  }catch(e){}
}
function wordDetail(w,p){
  var ai=aiExGet(w);
  if(!ai)aiExFetch(w);
  return { lines:parseMeaningLines(w.meaning),
    example:ai?{en:ai.en,zh:ai.zh,generic:false,ai:true}:exampleFor(w),
    col:(ai&&ai.col&&ai.col.length)?ai.col:collocationsFor(w),
    der:derivativesFor(w,p), root:rootFor(w), syn:synonymsFor(w,p) };
}
/* 背单词四选一：1 个正确释义 + 3 个干扰项。干扰项优先从本人单词本抽同词性的词，
   不够再从内置词池补；排除同词、同释义、与正确释义有相同中文词段的（免得近义也算对）。
   顺序按单词+轮次确定性打乱，同一张卡重渲染不跳位。 */
function ensureVocabQuiz(cur,p){
  if(vocabQuiz.id===cur.id&&vocabQuiz.owner===p&&vocabQuiz.options.length)return vocabQuiz;
  var correctMeaning=cur.meaning||"（未填中文意思）";
  var myGloss=glossSegments(correctMeaning), myPos=primaryPos(correctMeaning);
  var seen={}, seenMeaning={};
  seen[cur.word.trim().toLowerCase()]=1;
  seenMeaning[correctMeaning.replace(/\s+/g,"")]=1;
  var samePos=[], otherPos=[];
  vocabOf(p).concat(dailyPool()).forEach(function(c){
    if(!isValidWordEntry(c)||typeof c.meaning!=="string"||!c.meaning)return;
    var k=c.word.trim().toLowerCase(), mk=String(c.meaning).replace(/\s+/g,"");
    if(seen[k]||seenMeaning[mk])return;
    var theirs=glossSegments(c.meaning);
    if(myGloss.some(function(g){return theirs.indexOf(g)>=0;}))return;
    seen[k]=1; seenMeaning[mk]=1;
    (myPos&&primaryPos(c.meaning)===myPos?samePos:otherPos).push(c.meaning);
  });
  function shuffled(arr,seed){
    return arr.map(function(m,i){return {m:m,h:hashStr(seed+"|"+m+"|"+i)};})
      .sort(function(a,b){return a.h-b.h;}).map(function(x){return x.m;});
  }
  var seed=cur.id+"#"+vocabQuizRound;
  var distractors=shuffled(samePos,seed+"s").concat(shuffled(otherPos,seed+"o")).slice(0,3);
  var options=distractors.map(function(m){return {meaning:m,correct:false};});
  options.push({meaning:correctMeaning,correct:true});
  options=options.map(function(o,i){return {o:o,h:hashStr(seed+"|opt|"+o.meaning+"|"+i)};})
    .sort(function(a,b){return a.h-b.h;}).map(function(x){return x.o;});
  vocabQuiz={id:cur.id,owner:p,options:options,picked:null,requeuePending:false,scored:false,detailShown:false};
  return vocabQuiz;
}
/* v40.5 音节拆分映射（v40.0 引入，本版大幅扩充至 10446 条）：离线生成，覆盖站内单词本/课程/考研及常用高频词多音节词的分隔位置（word:pos,pos）。
   扩充来源：Moby Hyphenator II（公共领域）断字点为候选，CMUdict 音节数严格校验（所有读音音节数一致且与断字段数相等才入表），
   候选词表为 Google 常用词表与 wordfreq 高频词表；校验不一致宁可不入表，导入后由 AI 补拆分或回退原词。
   扩充来源：Hunspell en_US 断字词典（pyphen）拆分点，以 CMUdict 音节数交叉校验，
   校验不一致的常见词按标准词典音节划分人工校正；无法可靠拆分的词不入表、回退原词。
   来源：Moby Hyphenator II（Grady Ward，公共领域，Project Gutenberg #3204）拆分点，
   以 CMUdict（BSD 式许可）音节数交叉校验；不一致处用标准词典音节划分人工校正，
   无法可靠拆分的词不入表、回退原词。单音节词不入表、不显示分隔点。
   位置为累计字符下标（如 comfortable:3,7,8 → com·fort·a·ble）。 */
var SYLLABLE_POS_TEXT=
  "aaron:3;abandon:1,4;abandoned:1,4;abandonment:1,4,7;abbey:2;abbot:2;abbott:2;abby:2;abdomen:2,4;abdominal:2,5,6;abduction:2,5;abel:1;aberdeen:2,4;abide:1;abiding:1,4;abigail:2,3;ability:1,4,5;able:1;abnormal:2,5;aboard:1;abolish:1,4;abolition:2,3,5;aboriginal:2,3,6,7;abortion:1,4;about:1;above:1;abraham:1,4;abroad:1;abrupt:2;abruptly:2,6;absence:2;absent:2;absolute:2,4;absolutely:2,4,8;absorb:2;absorbed:2;absorbing:2,6;absorption:2,6;abstract:2;abstraction:2,7;absurd:2;abundance:1,4;abundant:1,4;abuse:1;abused:1;abusing:1,4;abusive:1,3;abyss:1;academia:2,3,6,7;academic:2,3,6;academy:1,4,5;accelerate:2,5,7;accelerated:2,5,7,9;accelerating:2,5,7,9;acceleration:2,5,7,8;accelerator:2,5,7,8;accent:2;accept:2;acceptable:2,6,7;acceptance:2,6;accepted:2,6;access:2;accessibility:2,5,7,10,11;accessible:2,5,7;accession:2,5;accessory:2,5,7;accident:2,4;accidental:2,4,7;accidentally:2,4,7,10;acclaim:"+
  "2;accommodate:2,5,7;accommodation:2,5,7,9;accompanied:2,5,7;accompany:2,5,7;accompanying:2,5,7,9;accomplish:2,5;accomplished:2,5;accomplishment:2,5,10;accord:2;accordance:2,6;according:2,6;accordingly:2,6,9;account:2;accountability:2,7,8,11,12;accountable:2,7,8;accountant:2,7;accounting:2,7;accreditation:2,6,7,9;accumulate:2,4,6;accumulated:2,4,6,9;accumulation:2,4,6,8;accuracy:2,4,6;accurate:2,4;accurately:2,4,8;accusation:2,4,6;accuse:2;accused:2;accusing:2,5;accustomed:2,5;achieve:1;achieved:1;achievement:1,7;achieving:1,6;achilles:1,5;aching:3;acid:2;acidic:1,4;acknowledge:2,7;acknowledged:2,7;acknowledgement:2,7,11;acknowledging:2,7,10;acne:2;acoustic:1,5;acquaintance:2,8;acquainted:2,8;acquire:2;acquisition:2,5,7;acquitted:2,6;acre:1;acrobat:2,4;acronym:2,4;across:1;acrylic:1,5;acting:3;action:2;activate:2,4;activated:2,4,7;activation:2,4,6;active:2;actively:2,6;activist:2,5;activi"+
  "ty:2,5,6;actor:2;actress:2;actually:2,4,6;acute:1;ada:1;adam:2;adams:2;adapt:1;adaptation:2,4,6;adapter:1,5;adaptive:1,4;adaptor:1,4;addict:2;addicted:2,6;addiction:2,5;addictive:2,5;addison:2,4;addition:2,4;additive:2,4;address:2;addressing:2,7;adelaide:2,3;adele:1;adept:2;adequate:2,3;adequately:2,3,8;adhere:2;adherence:2,5;adhesive:2,4;adjacent:2,4;adjective:2,5;adjoining:2,6;adjunct:2;adjust:2;adjustable:2,6,7;adjustment:2,6;adler:2;admin:2;administer:2,5,7;administration:2,5,7,10;administrative:2,5,7,10;administrator:2,5,7,10;admiral:2,4;admiralty:2,4,7;admiration:2,4,6;admire:2;admiring:2,5;admission:2,5;admit:2;admitted:2,5;admittedly:2,5,8;admitting:2,5;adobe:1,3;adolescence:2,3,6;adolescent:2,3,6;adolf:2;adopt:1;adopted:1,5;adoption:1,4;adorable:1,4,5;adore:1;adored:1;adrenaline:1,5,6;adrian:1,4;adult:1;adultery:1,4,7;adulthood:1,5;advance:2;advanced:2;advancement:2,7;advances:2"+
  ",6;advancing:2,6;advantage:2,5;advantageous:2,5,7;advent:2;adventure:2,5;adventurous:2,5,8;adversary:2,5,8;adverse:2;adversity:2,5,7;advert:2;advertise:2,5;advertised:2,5;advertisement:2,5,9;advertiser:2,5,8;advertising:2,5,8;advice:2;advise:2;advised:2;adviser:2,5;advisor:2,4;advisory:2,4,6;advocacy:2,4,6;advocate:2,4;advocated:2,4,7;advocating:2,4,7;aerial:3,4;aero:3;aerospace:3,4;aesthetic:3,7;aesthetics:3,7;afar:1;affair:2;affairs:2;affect:2;affected:2,6;affecting:2,6;affection:2,5;affectionate:2,5,9;affidavit:2,4,6;affiliate:2,5,6;affiliated:2,5,6,8;affiliation:2,5,6,7;affinity:2,5,6;affirmative:2,6,7;affluent:2,5;afford:2;affordable:2,6,7;afghan:2;afghanistan:2,6,7;afloat:1;aforementioned:1,5,8;afraid:1;africa:2,4;african:2,4;afro:2;after:2;afterlife:2,5;aftermath:2,5;afternoon:2,5;afterward:2,5;afterwards:2,5;again:1;against:1;agency:1,4;agenda:1,4;agent:1;aggregate:2,5;aggression"+
  ":2,6;aggressive:2,6;aggressively:2,6,10;agile:2;agility:1,4,5;aging:2;agitated:2,3,6;agnes:2;ago:1;agony:2,3;agree:1;agreed:1;agreeing:1,5;agreement:1,5;agricultural:2,4,7,10;agriculture:2,4,7;aha:1;ahead:1;airborne:3;airbus:3;aircraft:3;airfield:3;airing:3;airline:3;airlines:3;airplane:3;airport:3;ajax:1;akbar:2;akin:1;akron:2;ala:1;alabama:2,3,6;alan:2;alarm:1;alas:1;alaska:1,4;alba:2;albania:2,4,6;albany:2,4;albeit:2,4;albert:2;alberta:2,5;alberto:2,5;albion:2,4;album:2;albuquerque:2,4,8;alcohol:2,4;alcoholic:2,4,7;alec:2;alert:1;alex:2;alexa:1,4;alexander:2,4,6;alexandra:2,4,6;alexandria:2,4,6,9;alexis:1,4;alfred:2;algae:2;algebra:2,4;algeria:2,4,6;ali:1;alias:1,3;alice:2;alicia:1,3;align:1;alignment:1,5;alike:1;alison:2,3;alive:1;allah:2;allan:2;allegation:2,4,6;alleged:2;allegedly:2,5,7;allegiance:2,4;alleging:2,5;allen:2;allergic:2,5;allergy:2,5;alleviate:2,4,6;alley:2;alliance:2,"+
  "4;allied:2;allies:2;alligator:2,4,6;allison:2,4;allocate:2,4;allocated:2,4,7;allocation:2,4,6;allow:2;allowance:2,5;allowed:2;alloy:2;ally:2;alma:2;almighty:2,7;almond:2;almost:2;alone:1;along:1;alongside:1,5;alonso:1,4;aloud:1;alpha:2;alphabet:2,5;alphabetical:2,5,8,9;alpine:2;already:2,6;alright:2;also:2;altar:2;alter:2;alteration:2,5,6;alternate:2,5;alternating:2,5,8;alternative:2,5,7;alternatively:2,5,7,11;although:2;altitude:2,4;alto:2;altogether:2,4,8;aluminum:1,3,5;alvin:2;always:2;amanda:1,4;amateur:2,3;amazed:1;amazing:1,4;amazingly:1,4,7;amazon:2,3;ambassador:2,5,7;amber:2;ambient:2,4;ambiguity:2,4,6,7;ambiguous:2,5,6;ambition:2,4;ambitious:2,4;ambrose:2;ambulance:2,4;ambush:2;amelia:1,4;amen:1;amend:1;amendment:1,5;amends:1;america:1,4,5;american:1,4,5;ami:1;amid:1;amidst:1;amino:1,3;amir:1;ammo:2;ammonia:2,4;ammunition:2,4,6;amnesia:2,4;amnesty:2,5;among:1;amongst:1;amos:1;am"+
  "ount:1;ample:2;amplified:2,5;amplifier:2,5,7;amsterdam:2,6;amused:1;amusement:1,5;amusing:1,4;amy:1;ana:2;anaheim:2,3;anal:1;analog:2,3;analogous:1,4,5;analogy:1,4,5;analyse:2,3;analysis:1,4,5;analyst:2,3;analytic:2,3,6;analytical:2,3,6,7;analytics:2,3,6;analyze:2,3;analyzed:2,3;analyzing:2,3,6;anarchist:2,4;anarchy:2,4;anatomy:1,4,5;ancestor:2,5;ancestral:2,5;ancestry:2,5;anchor:2;ancient:2;anderson:2,5;andorra:2,5;andre:2;andrea:2,5;andreas:2,5;andrew:2;andrews:2;android:2;andy:2;anesthesia:2,4,7;angel:2;angela:2,4;angelina:2,4,6;angelo:2,4;anger:2;angie:2;angle:2;angles:2;anglican:2,5;anglo:2;angola:2,4;angrily:2,5;angry:2;anguish:2;angular:2,4;angus:2;animal:2,3;animated:2,3,6;animation:2,3,5;anita:1,3;ankara:2,4;ankle:2;anna:2;annals:2;annex:2;annexation:2,5,6;annie:2;anniversary:2,4,7,9;annotated:2,4,7;annotation:2,4,6;announce:2;announced:2;announcement:2,8;announcer:2,7;announcin"+
  "g:2,7;annoy:2;annoyance:2,5;annoyed:2;annoying:2,5;annual:2,4;annually:2,4,6;annuity:2,4,5;anomaly:1,4,5;anon:1;anonymity:2,3,6,7;anonymous:1,4,5;anonymously:1,4,5,9;another:2,5;answer:2;antagonist:2,5,6;antarctic:3,6;antarctica:3,6,8;ante:2;antenna:2,5;anterior:2,4,6;anthem:2;anthology:2,6,7;anthony:2,5;anthropology:2,6,9,10;anti:2;antibiotic:2,4,6,8;antibodies:2,4,7;antibody:2,4,7;anticipate:2,5,6;anticipated:2,5,6,9;anticipating:2,5,6,9;anticipation:2,5,6,8;antics:2;antigua:2,4;antique:2;antiquity:2,5,7;antitrust:2,4;antivirus:2,4,6;antoine:2;anton:2;antony:2,4;anxiety:3,4,5;anxious:3;any:2;anybody:2,3,6;anyhow:2,3;anymore:2,3;anyone:2,3;anything:2,3;anytime:2,3;anyway:2,3;anyways:2,3;anywhere:2,3;apart:1;apartheid:1,5;apartment:1,5;aperture:2,4;apex:1;apocalypse:1,4,5;apocalyptic:1,4,5,8;apollo:1,4;apologise:1,4,5;apologize:1,4,5;apologized:1,4,5;apologizing:1,4,5,8;apology:1,4,5;apo"+
  "stle:1,4;appalling:2,6;apparatus:2,4,7;apparel:2,5;apparent:2,5;apparently:2,5,8;appeal:2;appealing:2,6;appear:2;appearance:2,6;appellate:2,5;appendix:2,5;appetite:2,4;appetizing:2,4,7;applaud:2;applause:2;apple:2;apples:2;appliance:2,5;applicable:2,5,7;applicant:2,5;application:2,5,7;applied:2;apply:2;applying:2,5;appoint:2;appointed:2,7;appointment:2,7;appraisal:2,7;appreciate:2,5,7;appreciated:2,5,7,9;appreciation:2,5,7,8;apprentice:2,6;apprenticeship:2,6,10;approach:2;appropriate:2,5,8;appropriately:2,5,8,11;appropriation:2,5,8,9;approval:2,6;approve:2;approved:2;approving:2,6;approximate:2,6,7;approximately:2,6,7,11;approximation:2,6,7,9;april:1;apron:1;aqua:2;aquarium:1,5,6;aquatic:1,5;arab:2;arabia:1,3,5;arabian:1,3,5;arabic:2,3;arbitrary:2,4,8;arbitration:2,4,7;arbor:2;arcade:2;archaeological:2,6,7,10,11;archaeology:2,6,8,9;archaic:2,5;archbishop:4,8;archer:4;arches:4;archie:2;ar"+
  "chipelago:2,5,8,9;architect:2,5;architectural:2,5,8,11;architecture:2,5,8;archive:2;archives:2;arctic:3;area:2,3;arena:1,3;argentina:2,5,7;argentine:2,5;argue:2;argued:2;arguing:2,4;argument:2,4;ari:1;aria:1,3;arid:2;ariel:2,3;arise:1;aristotle:2,4,7;arithmetic:1,5,7;arizona:2,3,5;arkansas:2,5;arlington:2,6;armenia:2,4,6;armenian:2,4,6;armor:2;armored:2;armour:2;armstrong:3;army:2;arnold:2;aromatic:2,3,6;arose:1;around:1;aroused:1;arrange:2;arranged:2;arrangement:2,7;arranging:2,6;array:2;arrest:2;arresting:2,6;arrival:2,5;arrive:2;arrived:2;arriving:2,5;arrogance:2,4;arrogant:2,4;arrow:2;arrows:2;arsenal:2,4;arson:2;arteries:2,5;artery:2,5;arthritis:2,6;arthur:2;article:2,4;articulate:2,5,6;articulated:2,5,6,9;artifact:2,4;artificial:2,4,6;artificially:2,4,6,10;artillery:2,5,8;artist:3;artistic:2,5;artwork:3;aruba:1,3;asa:1;asbestos:2,5;ascending:2,6;ascension:2,5;ascent:2;ascertain:2,5"+
  ";ashamed:1;ashes:3;ashley:3;ashore:1;ashton:3;asia:1;asian:1;aside:1;asleep:1;aspect:2;aspen:2;asphalt:2;aspiration:2,4,6;aspire:2;aspiring:2,5;assad:2;assam:2;assassin:2,5;assassinated:2,5,7,10;assassination:2,5,7,9;assault:2;assemble:2,5;assembled:2,5;assembly:2,5;assert:2;asserted:2,6;assertion:2,5;asses:2;assess:2;assessment:2,6;asset:2;assets:2;assign:2;assignment:2,6;assist:2;assistance:2,5;assistant:2,5;associate:2,4,6;associated:2,4,6,8;association:2,4,6,7;assume:2;assumed:2;assuming:2,5;assumption:2,6;assurance:2,5;assure:2;assured:2;asteroid:2,5;asthma:4;aston:2;astonishing:2,5,8;astounding:2,7;astrology:2,6,7;astronaut:2,5;astronauts:2,5;astronomical:2,5,8,9;astronomy:2,6,7;asylum:1,3;ata:1;atheist:1,4;athens:3;athlete:3;athletic:3,6;athletics:3,6;atkins:2;atkinson:2,5;atlanta:2,5;atlantic:2,5;atlantis:2,5;atlas:2;atmosphere:2,5;atmospheric:2,5,9;atom:2;atomic:1,4;atop:1;attac"+
  "h:2;attached:2;attachment:2,6;attack:2;attacker:2,6;attain:2;attempt:2;attend:2;attendance:2,6;attendant:2,6;attending:2,6;attention:2,5;attentive:2,5;attic:2;attitude:2,4;attorney:2,5;attract:2;attraction:2,6;attractive:2,6;attributable:2,6,8,9;attribute:2,6;attributed:2,6,8;attribution:2,5,7;aubrey:2;auburn:2;auckland:4;auction:3;audi:2;audible:2,4;audience:2,4;audio:2,4;audit:2;audition:2,4;auditor:2,4;auditorium:2,4,6,8;audrey:2;augmented:3,7;august:2;augusta:2,5;augustine:2,5;augustus:2,5;auntie:4;aura:2;aurora:2,4;auschwitz:5;aussie:3;austen:3;austerity:3,6,7;austin:3;australia:3,7;australian:3,7;austria:3,6;austrian:3,6;authentic:2,6;authentication:2,6,8,10;authenticity:2,6,9,10;author:2;authoritarian:2,6,7,10,11;authoritative:2,6,7,9;authority:2,6,7;authorization:2,6,7,9;authorize:2,6;authorized:2,6;authors:2;autistic:2,5;auto:2;autobiography:2,4,6,8,10;autograph:2,4;automated:2,"+
  "4,7;automatic:2,4,7;automation:2,4,6;automobile:2,4,6;automotive:2,4,6;autonomous:2,5,6;autonomy:2,5,6;autopsy:2,5;autumn:2;ava:1;avail:1;availability:1,5,6,9,10;available:1,5,6;avalanche:2,3;avatar:2,3;ave:1;avenue:2,3;average:2,4;avery:1,4;aviation:1,3,4;avid:2;avocado:2,3,5;avoid:1;avoidable:1,5,6;avoidance:1,5;avon:1;await:1;awake:1;awaken:1,4;awakening:1,4,6;award:1;aware:1;awareness:1,5;away:1;awesome:3;awful:2;awhile:1;awkward:3;axes:2;axis:2;axle:2;azerbaijan:2,4,7;azure:2;baba:2;baby:2;babylon:3,4;backbone:4;backdrop:4;background:4;backing:4;backlash:4;backpack:4;backstage:4;backup:4;backward:4;backwards:4;backyard:4;bacon:2;bacteria:3,5,7;bacterial:3,5,7;baden:2;badger:4;badly:3;baggage:3;baghdad:4;bahamas:2,4;bahrain:3;bailey:3;baker:3;bakery:3,5;baking:3;balance:3;balanced:3;balancing:3,6;balcony:3,5;baldwin:4;bali:2;ballad:3;ballet:3;ballistic:3,6;balloon:3;ballot:3;ballpark"+
  ":4;ballroom:4;baltic:3;baltimore:3,5;bamboo:3;banana:2,5;bananas:2,4;bandit:3;bandits:3;bandwidth:4;bangalore:3,5;bangkok:4;bangladesh:4,6;banker:4;banking:4;bankrupt:4;bankruptcy:4,8;banner:3;banning:3;banquet:3;banter:3;baptist:3;baptized:3;barbados:3,5;barbecue:3,5;barber:3;barca:3;barcelona:3,5,8;barefoot:4;barely:4;bargain:3;barker:4;barking:4;barkley:4;barley:3;barlow:3;barnett:3;barney:3;baron:3;baroness:3,5;baroque:2;barracks:3;barrage:3;barrel:3;barren:3;barrett:3;barrier:3,5;barring:3;barrister:3,6;barrow:3;barry:3;bartender:3,7;bartlett:4;barton:3;basal:2;baseball:4;basel:2;baseline:4;basement:4;bases:3;basic:3;basically:2,4,7;basil:3;basin:2;basis:2;basket:3;basketball:3,6;bastard:3;bastion:3;bathing:4;bathroom:4;bathtub:4;batman:3;baton:2;battalion:3,6;batter:3;batteries:3,6;battery:3,6;batting:3;battle:3;battlefield:3,6;bauer:3;baxter:3;bazaar:2;beacon:3;bearded:5;bearer:4;"+
  "bearing:4;bearings:4;beaten:4;beating:4;beatles:4;beaumont:4;beautiful:4,6;beauty:4;beaver:3;became:2;because:2;becker:4;beckett:4;becky:4;become:2;becoming:2,5;bedding:3;bedford:3;bedroom:3;bedside:3;bedtime:3;beethoven:3,6;beetle:3;before:2;beforehand:2,6;began:2;begin:3;beginner:2,5;beginning:2,5;begun:2;behalf:2;behave:2;behaved:2;behavior:2,5;behavioral:2,5,8;behaviour:2,5;behind:2;behold:2;beijing:3;being:2;beirut:3;belfast:3;belgian:3;belgium:3;belgrade:3;belief:2;believable:2,6,7;believe:2;believed:2;believer:2,6;belize:2;bella:3;bellamy:3,5;belly:3;belmont:3;belong:2;belonging:2,6;belongings:2,6;below:2;benchmark:5;bender:4;bending:4;beneath:2;benedict:3,4;beneficial:3,4,6;beneficiaries:3,4,6,8,10;benefit:3,4;benefited:3,4,7;benevolent:2,5,6;bengal:3;benign:2;benjamin:3,5;bennett:3;benny:3;benson:3;bentley:4;benton:3;bergen:3;berkeley:5;berkshire:4;berlin:3;bermuda:3,5;bernard:3"+
  ";bernie:3;bernstein:4;berry:3;beside:2;besides:2;besieged:2;beta:2;bethany:4,5;bethesda:2,6;bethlehem:4,6;betray:2;betrayal:2,6;betsy:3;better:3;betting:3;betty:3;between:2;beverage:3,5;beverly:3,5;beware:2;beyond:2;bhutan:3;bias:2;biased:2;bible:2;biblical:3,5;bibliographic:3,5,6,11;bibliography:3,5,7,9;bicycle:2,4;bidder:3;bidding:3;bigger:3;biggest:3;bigotry:3,5;biking:3;bikini:2,4;bilateral:2,5,7;bilingual:2,5;billboard:4;billie:3;billing:4;billion:3;billionaire:3,7;billy:3;binary:2,4;binder:4;binding:4;bingo:3;biochemistry:2,3,7,9;biographical:2,3,8,9;biography:2,4,6;biological:2,3,6,7;biologist:2,4,5;biology:2,4,5;biomass:2,3;biomedical:2,3,6,7;biopsy:2,4;biotechnology:2,3,7,10,11;bipartisan:2,5,7;bipolar:2,4;birmingham:3,7;birthday:5;birthplace:5;biscuit:3;bisexual:2,5,6;bishop:4;biting:3;bitten:3;bitter:3;bitterly:3,6;bitterness:3,6;bizarre:2;blackberry:5,8;blackburn:5;blackjack:"+
  "5;blackmail:5;blackout:5;blackpool:5;blackwell:5;bladder:4;blaming:4;blanket:4;blasphemy:4,7;blasted:5;blasting:5;blatant:3;blazing:4;bleeding:5;blended:5;blender:5;blending:5;blessing:5;blindly:5;blindness:5;blinking:5;blizzard:4;bloated:5;blockade:5;blockbuster:5,9;blocking:5;blooded:5;bloodshed:5;bloody:5;blooming:5;blossom:4;blowing:4;blueberry:4,7;blueprint:4;boarding:5;boating:4;bobby:3;bodied:3;bodies:3;bodily:3,4;body:3;bodyguard:3,4;bogus:2;bohemian:2,4,6;boiler:4;boiling:4;boise:3;bolivia:2,5,6;bolster:3;bolton:3;bombardment:3,7;bombay:3;bomber:4;bondage:4;bonded:4;bonnet:3;bonnie:3;bonus:2;bonuses:2,5;boogie:4;booking:4;booklet:4;bookmark:4;bookstore:4;boolean:4,5;booster:5;booty:3;bordeaux:3;border:3;borderline:3,6;boredom:4;boring:3;boris:2;borough:3;borrow:3;borrowing:3,6;bosnia:3,5;boston:3;botanical:2,5,6;botany:3,4;bother:4;botswana:3,6;bottle:3;bottom:3;bottoms:3;boulde"+
  "r:4;bouncing:5;bounded:5;bounty:4;bouquet:3;bourbon:4;bourgeois:4;boutique:3;bowel:3;bowen:3;bowie:3;bowler:4;bowling:4;bowman:3;boxer:3;boxers:3;boxing:3;boycott:3;boyfriend:3;bracelet:5;bracelets:5;braces:4;bracket:5;bradford:4;bradley:4;brady:3;bragging:4;braking:4;brandon:4;brandy:4;bravery:4,6;bravo:3;brazil:3;brazilian:3,6;breakdown:5;breaker:5;breakfast:5;breaking:5;breakout:5;breakthrough:5;breakup:5;breathing:6;breathtaking:6,9;breeder:5;breeding:5;brenda:4;brennan:4;brethren:5;brewer:4;brewery:4,6;brewing:4;brian:3;bribery:4,6;bridal:4;bridges:5;bridget:5;briefing:5;briefly:5;brigade:3;brigadier:4,5;brightly:6;brightness:6;brighton:6;brilliance:4;brilliant:4;brilliantly:4,9;bringing:5;brisbane:4;bristol:4;britain:4;british:4;brittany:4,6;broadband:5;broadcast:5;broadcaster:5,9;broadcasting:5,9;broaden:5;broadly:5;broadway:5;brochure:3;broken:3;broker:3;brooklyn:5;brother:5;brot"+
  "herhood:5,7;browning:5;browser:5;browsing:5;brunei:3;brunette:3;bruno:3;brunswick:5;brussels:4;brutal:3;brutality:3,6,7;brutally:3,6;bryan:3;bryant:3;bubba:3;bubble:3;buchanan:2,6;bucket:4;buckingham:4,7;buckle:4;buckley:4;budapest:2,4;buddha:3;buddhist:3;buddy:3;budget:3;buffalo:3,5;buffer:4;buffet:3;buggy:3;builder:5;building:5;buildup:5;bulgaria:3,6,7;bulgarian:3,6,7;bulky:4;bulldog:4;bullet:3;bulletin:3,5;bullied:3;bullock:4;bullpen:4;bullshit:4;bully:3;bullying:3,5;bumper:4;bundle:3;bungalow:3,5;bunker:4;bunny:3;burden:3;bureau:2;bureaucracy:2,7,9;bureaucratic:2,6,10;burger:4;burgess:3;burglar:3;burglary:3,6;burgundy:3,6;burial:3,4;buried:3;burlington:3,7;burma:3;burner:4;burnett:3;burning:4;burnley:4;bursting:5;burton:3;bury:3;burying:3,4;buses:3;busiest:3,4;business:4;businessman:4,8;businesswoman:4,8,11;buster:4;busy:3;butcher:5;butler:3;butter:3;butterflies:3,6;butterfly:3,6;but"+
  "ton:3;buttons:3;buyer:3;buying:3;buzzer:4;bypass:2;byron:2;byzantine:3,5;cabbage:3;cabin:3;cable:2;cactus:3;cadet:2;cadillac:3,5;caesar:3;cafeteria:3,4,6,8;caffeine:3;cairo:3;caitlin:4;calais:3;calcium:3,5;calculate:3,5;calculated:3,5,8;calculating:3,5,8;calculation:3,5,7;calculator:3,5,7;calculus:3,5;calcutta:3,6;caldwell:4;caleb:2;calendar:3,5;calgary:3,5;cali:2;caliber:3,4;calibration:3,4,7;calif:2;california:3,4,7;caller:4;calling:4;calmly:4;calorie:3,4;calvin:3;cambodia:3,5,7;cambridge:3;camden:3;camel:3;cameo:3,4;cameraman:3,5,6;cameron:3,5;cameroon:3,4;camille:2;camouflage:3,5;campaign:3;campbell:4;campus:3;campuses:3,6;canada:3,4;canadian:2,4,6;canal:2;canary:2,5;canberra:3,6;cancel:3;canceled:3;cancellation:3,6,8;cancelled:3;cancer:3;candid:3;candidacy:3,5,7;candidate:3,5;candle:3;candy:3;canine:2;cannabis:3,5;canning:3;cannon:3;cannot:3;canoe:2;canon:3;canonical:2,5,6;canopy:3,"+
  "4;canterbury:3,6,9;canton:3;canvas:3;canyon:3;capability:2,4,7,8;capable:2,4;capacity:2,5,6;capita:3,4;capital:3,4;capitalist:3,4,7;capitalize:3,4,7;capitol:3,4;capsule:3;captain:3;caption:3;captive:3;captivity:3,6,7;capture:3;captured:3;capturing:3,6;cara:3;caracas:2,4;caramel:3,4;caravan:3,4;carbon:3;cardboard:4;cardiac:3,5;cardiff:3;cardinal:3,5;cardiovascular:3,5,6,9,11;career:2;careful:4;carefully:4,7;careless:4;caretaker:4,7;carey:3;cargo:3;caribbean:3,5,7;caring:3;carla:3;carlisle:3;carlo:3;carlos:3;carlson:4;carlton:4;carmen:3;carnage:3;carnegie:3,5;carnival:3,5;carol:3;carolina:3,4,6;caroline:3,4;carpenter:3,6;carpet:3;carriage:3;carrie:3;carried:3;carrier:3,5;carroll:3;carrot:3;carry:3;carrying:3,5;carson:3;cartel:3;carter:4;cartoon:3;cartridge:3;carver:4;carving:4;cary:3;casa:2;cascade:3;casey:2;cashier:4;casing:3;casino:2,4;cassette:3;cassie:3;casting:4;castle:3;castro:3;cata"+
  "lan:3,4;catalog:3,4;catalogue:3,4;catalyst:3,4;catastrophe:2,5,8;catastrophic:3,4,10;catcher:5;catching:5;catchy:5;categorized:3,4,6;category:3,4,6;cater:2;catering:2,5;caterpillar:3,5,8;catfish:3;cathedral:2,5;cathy:4;cattle:3;caucasian:3,5;caucasus:3,5;caucus:3;causal:4;causing:4;caution:3;cautious:3;cautiously:3,8;cavalry:3,5;cavity:3,4;cayman:3;cecil:3;cedar:2;ceiling:4;celebrate:3,4;celebrated:3,4,8;celebrating:3,4,8;celebration:3,4,7;celebrity:2,5,7;celery:3,5;celestial:2,5;cellar:3;cello:3;cellular:3,5;celsius:3,5;celtic:4;cement:2;cemetery:3,4,7;censor:3;censorship:3,6;census:3;centenary:3,5,8;centennial:3,6,8;center:3;centered:3;central:3;centralized:3,7;centrally:3,7;centre:3;century:3,5;ceramic:2,5;ceramics:2,5;cereal:2,4;cerebral:3,4;ceremonial:3,4,6,8;ceremony:3,4,6;certain:3;certainly:3,7;certainty:3,7;certificate:3,6,7;certification:3,5,7,9;certified:3,5;cervical:3,5;chair"+
  "man:5;challenge:4;challenged:4;challenger:4,8;challenging:4,8;chamber:4;chamberlain:4,7;chambers:4;champagne:4;champion:4,6;championship:4,6,8;chandler:4;chanel:3;changer:5;changing:5;channel:4;chaos:3;chaotic:3,5;chapel:4;chaplain:4;chapman:4;chapter:4;character:4,6;characteristic:4,6,9,11;characterization:4,6,9,10,12;characterize:4,6,9;characterized:4,6,9;charcoal:4;charger:5;charging:5;chariot:4,5;charisma:3,6;charismatic:4,6,9;charitable:4,5,7;charity:4,5;charlie:4;charlotte:4;charming:5;charter:4;chasing:4;chassis:4;chateau:3;chatter:4;chatting:4;chavez:3;checkout:5;checkpoint:5;cheddar:4;cheeky:5;cheerful:5;cheerleader:5,9;cheesy:5;chelsea:4;chemical:4,5;chemist:4;chemistry:4,6;chemotherapy:4,5,9,10;cheney:3;chengdu:5;cherish:4;cherokee:4,5;cherry:4;cheryl:4;chesapeake:4,5;cheshire:5;chester:4;chestnut:5;chevy:4;chicago:3,5;chicken:5;chiefly:5;childbirth:5;childhood:5;childish:5;ch"+
  "ildren:4;chile:4;chili:4;chilly:4;chimney:4;china:3;chinatown:3,5;chinese:4;chloe:4;chloride:4;chlorine:4;choking:4;cholera:4,6;cholesterol:3,6,9;chopper:4;chopping:4;choreography:3,5,7,9;chorus:3;chosen:3;christian:5;christianity:5,7,9,10;christie:5;christina:5,7;christine:5;christmas:6;christopher:5,7;christy:5;chromosome:4,6;chronic:5;chronicle:5,6;chronicles:5,6;chronological:5,6,9,10;chrysler:5;chubby:4;chuckle:5;chunky:5;churchill:6;cider:2;cigar:2;cigarette:3,4;cincinnati:3,6,9;cinderella:3,6,8;cindy:3;cinema:3,4;cinematic:3,4,7;cinnamon:3,5;circa:3;circle:3;circuit:3;circular:3,5;circulated:3,5,8;circulating:3,5,8;circulation:3,5,7;circumstance:3,6;circus:3;cisco:3;citadel:3,4;citation:2,4;cited:3;cities:3;citing:3;citizen:3,4;citizenship:3,4,7;citrus:3;city:3;civic:3;civil:3;civilian:2,5;civilization:3,4,6,8;civilized:3,4;clapping:4;clara:4;clarence:4;clarification:4,5,7,9;clari"+
  "fied:4,5;clarify:4,5;clarity:4,5;classes:4;classic:4;classical:4,6;classics:4;classification:4,6,8,10;classified:4,6;classify:4,6;classmate:5;classroom:5;classy:5;claudia:4,6;clayton:4;cleaner:5;cleaning:5;cleansing:6;cleanup:5;clearance:5;clearer:5;clearing:5;clearly:5;cleavage:5;clement:4;clergy:4;cleric:4;clerical:4,5;cleveland:5;clever:4;client:3;clifford:4;clifton:4;climate:3;climax:3;climbing:5;clinging:5;clinic:4;clinical:4,5;clinton:4;clippers:4;closely:5;closer:4;closest:4;closet:4;closing:4;closure:3;clothing:5;cloudy:5;clover:3;clubhouse:4;clueless:4;clumsy:4;cluster:4;coalition:2,3,5;coastal:5;coaster:5;coastline:5;coated:4;coating:4;cobalt:2;cobra:2;coca:2;cocaine:2;cockpit:4;cocktail:4;cocky:4;coco:2;cocoa:2;coconut:2,4;coded:3;coding:3;cody:2;coefficient:2,4,6;coffee:3;coffin:3;cognition:3,5;cognitive:3,5;cohen:2;coherent:2,5;cohesive:2,4;cohort:2;coincide:2,4;coincided:2,"+
  "4,7;coincidence:2,4,6;cola:2;colbert:3;coleman:4;colin:3;collaborate:3,6,7;collaborated:3,6,7,10;collaborating:3,6,7,10;collaboration:3,6,7,9;collage:3;collapse:3;collapsed:3;collapsing:3,7;collar:3;collateral:3,6,8;colleague:3;collect:3;collected:3,7;collectible:3,7,8;collection:3,6;collective:3,6;collectively:3,6,10;collector:3,6;colleen:3;college:3;collegiate:3,5;collide:3;collier:3;collins:3;collision:3,5;collusion:3,5;cologne:2;colombia:2,5,7;colon:2;colonel:4;colonial:2,4,6;colonies:3,4;colonization:3,4,6,8;colony:3,4;color:3;colorado:3,4,7;colored:3;colorful:3,5;coloring:3,5;colors:3;colossal:2,5;colour:3;columbia:2,5,7;columbus:2,5;column:3;columnist:3,6;coma:2;combat:3;combination:3,5,7;combinations:3,5,7;combine:3;combined:3;combining:3,6;combo:3;combustion:3,6;comeback:4;comedian:2,4,6;comedic:2,4;comedy:3,4;comet:3;comfort:3;comfortable:3,7,8;comfortably:3,7,8;comfy:3;comic:3"+
  ";coming:3;command:3;commander:3,7;commanding:3,7;commando:3,6;commemorate:3,6,7;commemoration:3,6,7,9;commence:3;commenced:3;commencement:3,8;comment:3;commentary:3,6,9;commentator:3,6,8;commerce:3;commercial:3,6;commercially:3,6,10;commission:3,6;commissioner:3,6,10;commit:3;commitment:3,6;committed:3,6;committee:3,6;committing:3,6;commodity:3,6,7;commodore:3,5;common:3;commonly:3,6;commonplace:3,6;commons:3;commonwealth:3,6;communal:3,5;commune:3;communicate:3,5,7;communicated:3,5,7,10;communicating:3,5,7,10;communication:3,5,7,9;communion:3,6;communist:3,6;community:3,5,7;commute:3;commuter:3,6;commuting:3,6;compact:3;companion:3,6;company:3,5;comparative:3,6,7;comparatively:3,6,7,11;compare:3;compared:3;comparing:3,6;comparison:3,6,7;compartment:3,7;compass:3;compassion:3,6;compassionate:3,6,10;compatibility:3,6,7,10,11;compatible:3,6,7;compelled:3;compelling:3,6;compensate:3,6;compe"+
  "nsated:3,6,9;compensation:3,6,8;compete:3;competed:3,6;competence:3,5;competent:3,5;competing:3,6;competition:3,5,7;competitive:3,6,7;competitiveness:3,6,7,11;competitor:3,6,7;compilation:3,5,7;compile:3;compiled:3;compiler:3,6;compiling:3,6;complain:3;complaint:3;complement:3,6;complete:3;completed:3,7;completely:3,8;completing:3,7;completion:3,6;complex:3;complexion:3,7;complexity:3,7,8;compliance:3,6;compliant:3,6;complicated:3,6,9;complication:3,6,8;compliment:3,6;complimentary:3,6,9,11;comply:3;component:3,5;compose:3;composed:3;composer:3,6;composing:3,6;composite:3,6;composition:3,5,7;compound:3;comprehend:3,6;comprehension:3,6,9;comprehensive:3,6,9;compressed:3;compression:3,7;compressor:3,7;comprise:3;comprised:3;comprising:3,7;compromise:3,6;compromised:3,6;compromising:3,6,9;compton:4;compulsive:3,6;compulsory:3,6,8;computation:3,5,7;computational:3,5,7,11;compute:3;computed:3"+
  ",6;computer:3,6;computing:3,6;comrade:3;conceal:3;concede:3;conceded:3,6;conceive:3;conceived:3;concentrate:3,6;concentrated:3,6,10;concentrating:3,6,10;concentration:3,6,9;concept:3;conception:3,6;conceptual:3,6,8;concern:3;concerned:3;concerning:3,7;concert:3;concession:3,6;concise:3;conclude:3;concluded:3,7;concluding:3,7;conclusion:3,6;conclusive:3,6;concord:3;concrete:3;concurrent:3,6;concussion:3,6;condemn:3;condemnation:3,6,8;condensed:3;condition:3,5;conditional:3,5,9;conditioned:3,5;conditioner:3,5,9;conditioning:3,5,9;condom:3;conduct:3;conductor:3,6;confederate:3,6,8;confederation:3,6,8,9;conferred:3;confess:3;confession:3,6;confidence:3,5;confident:3,5;confidential:3,5,8;confidentiality:3,5,8,10,12,13;confidently:3,5,9;configuration:3,6,7,9;configure:3,6;confined:3;confinement:3,7;confirm:3;confirmation:3,6,8;confirmed:3;confiscated:3,6,9;conflict:3;conform:3;confront:3;confr"+
  "ontation:3,7,9;confuse:3;confused:3;confusing:3,6;confusion:3,5;congenital:3,6,7;congestion:3,6;conglomerate:3,7,9;congo:3;congrats:3;congratulate:3,7,8;congratulations:3,7,8,10;congregation:3,6,8;congress:3;congressional:3,7,11;congressman:3,8;conjecture:3,6;conjunction:3,7;connect:3;connected:3,7;connecticut:3,7,8;connection:3,6;connectivity:3,6,9,10;connector:3,6;connie:3;connor:3;conquer:3;conquest:3;conrad:3;conscience:3;conscious:3;consciously:3,9;consciousness:3,9;consecutive:3,6,7;consensus:3,6;consent:3;consequence:3,5;consequences:3,5,10;consequently:3,5,10;conservative:3,7,8;conserve:3;consider:3,6;considerable:3,6,8,9;considerably:3,6,8,9;considerate:3,6,8;consideration:3,6,8,9;considered:3,6;considering:3,6,8;consist:3;consistency:3,7,9;consistent:3,7;consistently:3,7,10;consolation:3,5,7;console:3;consolidate:3,6,7;consolidated:3,6,7,10;consolidation:3,6,7,9;conspicuous:3,7"+
  ",8;conspiracy:3,7,8;constable:3,6;constance:3;constant:3;constantine:3,7;constantinople:3,7,9,11;constantly:3,8;constellation:3,7,9;constituency:3,7,8,10;constituent:3,7,8;constitute:3,6;constituted:3,6,9;constitution:3,6,8;constitutional:3,6,8,12;constrained:3;constraint:3;construct:3;construction:3,8;constructive:3,8;construed:3;consul:3;consular:3,5;consulate:3,5;consult:3;consultant:3,7;consultation:3,6,8;consulting:3,7;consume:3;consumed:3;consumer:3,6;consuming:3,6;consumption:3,7;contact:3;contagious:3,5;contain:3;contained:3;container:3,7;containment:3,7;contaminated:3,6,7,10;contamination:3,6,7,9;contemplate:3,6;contemplating:3,6,10;contemporaries:3,6,8,11;contemporary:3,6,8,11;contempt:3;contend:3;content:3;contention:3,6;contentious:3,6;contest:3;contestant:3,7;context:3;continent:3,5;continental:3,5,8;contingency:3,6,9;contingent:3,6;continual:3,6,7;continuation:3,6,7,8;conti"+
  "nue:3,6;continued:3,6;continuing:3,6,7;continuity:3,5,7,8;continuous:3,6,7;continuously:3,6,7,10;continuum:3,6,7;contour:3;contra:3;contract:3;contracted:3,8;contraction:3,7;contractor:3,7;contractual:3,7,9;contradict:3,6;contradiction:3,6,9;contradictory:3,6,9,11;contrary:3,6;contrast:3;contribute:3,7;contributed:3,6,9;contributing:3,6,9;contribution:3,6,8;contributor:3,7,8;control:3;controlled:3;controller:3,7;controlling:3,7;controversial:3,6,9;controversy:3,6,9;convened:3;convenience:3,6;convenient:3,6;conveniently:3,6,10;convent:3;convention:3,6;conventional:3,6,10;convergence:3,6;conversation:3,6,8;converse:3;conversely:3,8;conversion:3,6;convert:3;converted:3,7;converter:3,7;convertible:3,7,8;convey:3;convict:3;conviction:3,6;convince:3;convinced:3;convincing:3,7;convoy:3;conway:3;cookbook:4;cooker:4;cookie:4;cookies:4;cooking:4;cooler:4;cooper:4;cooperating:2,4,6,8;cooperative:2,"+
  "4,6,7;coordinate:2,4,6;coordinated:2,4,6,9;coordinates:2,4,6;coordinating:2,4,6,9;coordination:2,4,6,8;coordinator:2,4,6,8;copenhagen:2,5,7;copied:3;copies:3;coping:3;copper:3;copy:3;copying:3,4;copyright:3,4;copyrighted:3,4,9;coral:3;cordless:4;corey:3;corinthians:2,5,8;cornell:3;corner:3;cornerstone:3,6;cornish:3;cornwall:4;corona:2,4;coronary:3,4,7;coronation:3,4,6;coroner:3,4;corporation:3,5,7;corpus:3;correct:3;correction:3,6;correctional:3,6,10;corrective:3,6;correctly:3,7;correctness:3,7;correlated:3,5,8;correlation:3,5,7;correspond:3,5;correspondence:3,5,10;correspondent:3,5,10;corridor:3,5;corrosion:3,5;corrupt:3;corruption:3,6;cortex:3;corvette:3;cosmetic:3,6;cosmic:3;cosmopolitan:3,5,8,9;cosmos:3;costa:3;costello:3,6;costing:4;costly:4;costume:3;cosy:2;cottage:3;cotton:3;cougar:3;council:4;counsel:4;counselor:4,6;countdown:5;counter:5;counterfeit:4,7;counterpart:4,7;countess:4"+
  ";countless:5;country:4;countryside:4,7;county:4;couple:3;coupling:4;coupon:3;courage:4;courageous:3,5;courier:4,5;courses:5;courtesy:4,6;courthouse:5;courtney:5;courtroom:5;courtyard:5;cousin:4;couture:3;covenant:3,4;coventry:3,5;cover:3;covered:3;covers:2;covert:3;coward:3;cowardly:3,6;cowboy:3;cozy:2;crackdown:5;cracker:5;crackers:5;cracking:5;cradle:3;crashing:5;crater:4;craving:4;crawford:4;crazy:3;creamy:5;create:3;created:3,5;creating:3,5;creation:3,4;creative:3,4;creativity:3,4,7,8;creator:3,4;creature:4;credibility:4,5,8,9;credible:4,5;credit:4;credits:4;creeping:5;creepy:5;crescent:4;cricket:5;crimea:3,5;criminal:4,5;crimson:4;crises:3;crisis:3;crispy:5;criteria:3,5,7;criterion:3,5,7;critic:4;critical:4,5;criticism:4,5;criticize:4,5;criticized:4,5;criticizing:4,5,8;critique:3;croatia:3,4;croatian:3,4;crocodile:4,5;cromwell:4;crooked:5;crosby:4;crossing:5;crossover:5,6;crossroads"+
  ":5;crowded:5;crowley:4;crucial:3;cruiser:5;cruising:5;crumble:4;crusade:3;crushing:5;crying:3;crystal:4;cuba:2;cubic:2;cucumber:2,5;cuddle:3;cuisine:3;culinary:3,4,7;cullen:3;culprit:3;cultivate:3,5;cultivated:3,5,8;cultivating:3,5,8;cultivation:3,5,7;cultural:3,6;culturally:3,6,8;culture:3;cultured:3;cumberland:3,6;cummings:3;cumulative:2,4,6;cunning:3;cupboard:3;cupcake:3;curator:2,4;curfew:3;curiosity:2,4,6,7;curious:2,4;curling:4;curly:4;currency:3,6;currently:3,7;curriculum:3,6,7;curry:3;cursing:4;cursor:3;curtain:3;curtains:3;curtis:3;cushion:4;custody:3,5;custom:3;customary:3,6,8;customer:3,6;customize:3,6;customs:3;cutest:3;cutie:3;cutler:3;cutter:3;cutting:3;cycle:2;cyclone:2;cylinder:3,5;cylindrical:2,5,8;cynical:3,4;cynthia:3,6;cyprus:2;cyril:3;cyrus:2;czechoslovakia:5,6,9,11,13;daddy:3;dagger:3;daily:3;dairy:4;daisy:3;dakota:2,4;dallas:3;dalton:3;daly:2;damage:3;damaged:3;dam"+
  "ages:3,5;damaging:3,5;damascus:2,5;dammit:3;damon:2;dana:2;dancer:4;dancing:4;danger:3;dangerous:3,6;dangerously:3,6,9;dani:3;daniel:3;daniels:3;danish:3;danny:3;dante:3;darcy:3;daredevil:4,7;daring:3;darkness:4;darling:3;darwin:3;daryl:3;dashboard:4;data:2;dated:3;dating:3;daughter:5;davenport:3,5;davey:3;david:2;davidson:2,5;davies:2;davis:2;dawson:3;daylight:3;daytime:3;dayton:3;deacon:3;deadliest:4,6;deadline:4;deadly:4;dealer:4;dealership:4,6;dealing:4;dealings:4;dearly:4;debate:2;debated:2,5;debating:2,5;debbie:3;debit:3;debra:3;debris:2;debug:2;debut:2;decade:3;decay:2;deceased:2;deceive:2;deceived:2;december:2,5;decency:2,5;decent:2;decentralized:2,5,9;deception:2,5;deceptive:2,5;decide:2;decided:2,5;decidedly:2,5,7;deciding:2,5;decimal:3,4;decision:2,4;decisive:2,4;decker:4;declaration:3,5,7;declare:2;declared:2;declaring:2,6;decline:2;declined:2;declining:2,6;decor:2;decorate:3"+
  ",4;decorated:3,4,7;decorating:3,4,7;decoration:3,4,6;decrease:2;decreasing:2,7;decree:2;dedicate:3,4;dedicated:3,4,7;dedication:3,4,6;deductible:2,6,7;deduction:2,5;deeply:4;defamation:3,4,6;default:2;defeat:2;defect:2;defective:2,5;defence:2;defend:2;defendant:2,6;defender:2,6;defense:2;defensive:2,5;deferred:2;defiance:2,4;deficiency:2,4,8;deficient:2,4;deficit:3,4;define:2;defined:2;defining:2,5;definite:3,4;definitely:3,4,8;definition:3,4,6;definitive:2,5,6;defy:2;degenerate:2,5,7;degradation:3,5,7;degraded:2,6;degrading:2,6;degree:2;dehydration:2,4,7;deity:2,3;delaware:3,4;delay:2;delegate:3,4;delegation:3,4,6;delete:2;deleted:2,5;deleting:2,5;delhi:3;deli:3;delicate:3,4;delicious:2,4;delight:2;delighted:2,7;delightful:2,7;deliver:2,5;delivery:2,5,7;della:3;delta:3;delusion:2,4;delusional:2,4,8;deluxe:2;demand:2;demanding:2,6;demise:2;demo:3;democracy:2,5,7;democrat:3,4;democratic:3"+
  ",4,8;demographic:2,4,9;demolition:3,4,6;demon:2;demonic:2,5;demonstrate:3,5;demonstrated:3,5,10;demonstrating:3,5,10;demonstration:3,5,9;demos:3;denial:2,4;denied:2;denim:3;denis:3;denise:2;denmark:3;dennis:3;denny:3;denomination:2,5,6,8;denote:2;denounced:2;densely:5;density:3,5;dental:3;dentist:3;dentistry:3,7;denver:3;deny:2;denying:2,4;depart:2;departed:2,6;department:2,6;departmental:2,6,9;departure:2,5;depend:2;dependence:2,6;dependency:2,6,8;dependent:2,6;depends:2;depict:2;depiction:2,5;depleted:2,6;deploy:2;deployment:2,6;deportation:2,5,7;deposit:2,5;deposition:3,4,6;depot:2;depreciation:2,5,7,8;depressed:2;depression:2,6;depressive:2,6;deprivation:3,5,7;deprived:2;deputy:3,4;derby:3;derbyshire:3,5;derek:3;derivative:2,5,6;derive:2;derived:2;derrick:3;descend:2;descendant:2,7;descent:2;describe:2;described:2;describing:2,7;description:2,7;descriptive:2,7;desert:3;deserted:2,6;d"+
  "eserve:2;deserved:2;deserving:2,6;design:2;designate:3,5;designated:3,5,8;designation:3,5,7;designed:2;designer:2,6;designing:2,6;desmond:3;despair:3;desperation:3,6,7;despicable:3,6,7;despise:3;despite:2;dessert:3;destination:3,5,7;destined:3;destiny:3,5;destroy:2;destroyer:2,7;destruction:2,7;destructive:2,7;detached:2;detachment:2,6;detail:2;detailed:2;detect:2;detection:2,5;detective:2,5;detector:2,5;detention:2,5;deter:2;deteriorated:2,4,6,7,10;deterioration:2,4,6,7,9;determination:2,5,7,9;determine:2,5;determined:2,5;determining:2,5,8;deterrent:2,5;detrimental:3,5,8;detroit:2;deutschland:7;devastated:3,5,8;devastating:3,5,8;devastation:3,5,7;develop:2,5;developed:2,5;developer:2,5,7;developing:2,5,7;development:2,5,7;developmental:2,5,7,10;deviant:2,4;deviation:2,4,5;device:2;devil:3;devised:2;devoid:2;devon:3;devote:2;devoted:2,5;devotion:2,4;devout:2;dewey:3;dexter:3;dia:2;diabet"+
  "es:2,3,5;diabetic:2,3,6;diagnose:2,4;diagnosed:2,4;diagnosis:2,4,6;diagnostic:2,4,7;diagonal:2,4,5;diagram:2,3;dialect:2,3;dialog:2,3;dialogue:2,3;diameter:2,4,5;diamond:3;diana:2,4;diane:2;diaper:3;diarrhea:2,4,7;diaspora:2,4,6;diaz:2;dickens:4;dickinson:4,6;dickson:4;dictate:3;dictator:3,5;dictatorship:3,5,8;dictionaries:3,7,9;dictionary:3,7,9;diesel:3;diet:2;dietary:2,3,6;differ:3;difference:3,6;different:3,6;differential:3,6,8;differentiate:3,6,8,10;differentiated:3,6,8,10,12;differentiation:3,6,8,10,11;difficult:3,5;difficulty:3,5,8;diffusion:3,5;digest:2;digestion:2,5;digestive:2,5;digging:3;digit:3;digital:3,5;digitally:3,5,7;dignity:3,5;dildo:3;dilemma:2,5;diligence:3,4;dillon:3;diluted:2,5;dimension:2,5;dimensional:2,5,9;diminish:2,5;diminished:2,5;diner:3;dining:3;dinner:3;dinosaur:2,4;diocese:2,3;dion:2;dioxide:2,4;diploma:2,5;diplomacy:2,5,7;diplomat:3,5;diplomatic:3,5,8;dipp"+
  "ing:3;direct:2;directed:2,6;direction:2,5;directional:2,5,9;directions:2,5;directive:2,5;directly:2,6;director:2,5;directorate:2,5,7;directory:2,5,7;dirty:4;disability:3,4,7,8;disable:3,4;disabled:3,4;disadvantage:3,5,9;disadvantaged:3,5,8;disagree:3,4;disagreed:3,4;disagreement:3,4,8;disappear:3,5;disappearance:3,5,9;disappoint:3,5;disappointed:3,5,10;disappointing:3,5,10;disappointment:3,5,10;disaster:3,5;disastrous:3,5;disbelief:3,5;discard:3;discharge:3;disciple:3,5;disciplinary:3,5,8,11;discipline:3,5;disciplined:3,5;disclaimer:3,8;disclose:3;disclosed:3;disclosure:3,6;disco:3;discomfort:3,6;disconnect:3,6;disconnected:3,6,10;discontent:3,6;discontinued:3,6,9;discord:3;discount:3;discourage:3,7;discouraged:3,7;discourse:3;discover:3,6;discoveries:3,6,8;discredit:3,7;discreet:3;discrepancy:3,7,9;discrete:3;discretion:3,6;discriminate:3,7,8;discrimination:3,7,8,10;discriminatory:3,7,8"+
  ",10,12;discuss:3;discussion:3,6;disdain:3;disease:3;disgrace:3;disgraceful:3,8;disguise:3;disguised:3;disgust:3;disgusting:3,7;dishonest:3,6;dishwasher:4,8;dislike:3;disliked:3;dismiss:3;dismissal:3,7;disney:3;disneyland:3,6;disorder:3,5;disparity:3,6,7;dispatch:3;disperse:3;dispersed:3;displaced:3;displacement:3,8;display:3;displayed:3;disposable:3,6,7;disposal:3,6;dispose:3;disposed:3;disposition:3,5,7;disproportionate:3,6,9,13;disproportionately:3,6,9,13,16;dispute:3;disputed:3,6;disqualified:3,7,8;disregard:3,5;disrespect:3,5;disrespectful:3,5,10;disrupt:3;disruption:3,6;disruptive:3,6;dissatisfaction:3,6,8,11;dissatisfied:3,6,8;dissent:3;dissertation:3,6,8;dissolution:3,5,7;dissolve:3;dissolved:3;distance:3;distant:3;distinct:3;distinction:3,7;distinctive:3,7;distinctly:3,8;distinguish:3,6;distinguished:3,6;distinguishing:3,6,11;distorted:3,7;distortion:3,6;distract:3;distracted:3,8"+
  ";distraction:3,7;distress:3;distressed:3;distribute:3,7;distributed:3,7,9;distributing:3,7,9;distribution:3,6,8;distributor:3,7,8;district:3;distrust:3;disturb:3;disturbance:3,7;disturbed:3;disturbing:3,7;ditto:3;diva:2;diver:3;divergent:2,5;divers:2;diverse:2;diversified:2,5,7;diversion:2,5;diversity:2,5,7;divert:2;divide:2;divided:2,5;dividend:3,4;dividing:2,5;divine:2;diving:3;divinity:2,5,6;division:2,4;divisive:2,4;divorce:2;divorced:2;dixie:3;dixon:3;dizzy:3;dj:1;doctor:3;doctoral:3,6;doctorate:3,6;document:3,4;documentary:3,4,7,9;documentation:3,4,7,9;dodging:4;doggy:3;doing:2;dollar:3;dolly:3;dolphin:3;domain:2;domestic:2,5;dominance:3,4;dominant:3,4;dominate:3,4;dominated:3,4,7;dominating:3,4,7;domination:3,4,6;dominic:3,4;dominican:2,5,6;dominion:2,5;donald:3;donate:2;donated:2,5;donating:2,5;donation:2,4;donkey:3;donna:3;donnie:3;donor:2;donut:2;doodle:3;doorstep:4;doorway:4;d"+
  "ora:2;doris:2;dormant:3;dorsal:3;dorset:3;dortmund:4;dosage:3;dotted:3;double:3;doubles:3;doubtful:5;douglas:4;dover:2;downfall:4;downhill:4;downing:4;downright:4;downstairs:4;downstream:4;downtown:4;downward:4;dozen:3;dozens:3;dracula:4,5;dragging:4;dragon:4;drainage:5;drama:3;dramatic:3,6;draper:4;drastic:4;drawback:4;drawing:4;dreadful:5;dreaming:5;dresser:5;dressing:5;drilling:5;drinking:5;dripping:4;driven:4;driver:4;driveway:5;driving:4;dropping:4;drummer:4;drunken:5;dryer:3;drying:3;dubai:2;dubious:2,4;dublin:3;duchess:4;dudley:3;duel:2;duet:2;duffy:3;duly:2;dummy:3;duncan:3;dundee:3;dungeon:3;dunno:3;duo:2;duplicate:2,5;durability:2,4,7,8;durable:2,4;durant:2;duration:2,4;durham:3;during:3;dustin:3;dusty:4;duty:2;dwelling:5;dyer:2;dying:2;dylan:3;dynamic:2,5;dynamics:2,5;dynamite:2,4;dynasty:3,5;dysfunction:3,7;eager:2;eagerly:2,5;eagle:2;earlier:3,5;earliest:3,5;early:3;earnest:"+
  "3;earning:4;earnings:4;earthly:5;earthquake:5;easier:3,4;easiest:3,4;easily:3,4;easter:4;eastern:4;easton:3;easy:3;eaten:3;eater:3;eating:3;eaton:2;ebony:2,4;eccentric:2,5;ecclesiastical:2,5,7,9,11;echo:3;echoed:3;echoes:3;echoing:3,4;eclectic:2,5;eclipse:1;ecological:2,3,6,7;ecology:1,4,5;economic:1,3,6;economical:1,3,6,7;economics:1,3,6;economist:1,4,5;economy:1,4,5;ecosystem:2,3,6;ecstasy:2,5;ecstatic:2,6;ecuador:2,4;eddie:2;eddy:2;eden:1;edgar:2;edgy:3;edible:2,3;edison:2,3;edit:2;edith:1;edition:1,3;editor:2,3;editorial:2,3,5,7;edmonton:2,5;edmund:2;edna:2;eduardo:1,5;educate:2,3;educated:2,3,6;educating:2,3,6;education:2,3,5;educational:2,3,5,9;educator:2,3,5;edward:2;edwards:2;edwin:2;eerie:2;effect:2;effective:2,5;effectively:2,5,9;effectiveness:2,5,9;effects:2;efficacy:2,4,6;efficiency:2,4,8;efficient:2,4;efficiently:2,4,9;effort:2;ego:1;egypt:1;egyptian:1,4;eighteen:5;eighteent"+
  "h:5;eighty:5;eileen:2;einstein:3;eisenhower:2,5,8;either:2;elaine:1;elastic:1,4;elbow:2;elder:3;elderly:3,5;eldest:3;eleanor:2,4;elect:1;election:1,4;elective:1,4;electoral:1,4,7;electric:1,4;electrical:1,4,7;electricity:1,4,8,9;electro:1,4;electrode:1,4;electromagnetic:1,4,7,10,13;electron:1,4;electronic:1,4,8;electronics:1,4,8;elegance:2,3;elegant:2,3;element:2,3;elemental:2,3,7;elena:2,3;elephant:2,3;elevate:2,3;elevated:2,3,6;elevation:2,3,5;elevator:2,3,5;eleven:1,4;eleventh:1,4;eli:1;eligibility:2,3,5,8,9;eligible:2,3,5;elijah:1,3;eliminate:1,4,5;eliminated:1,4,5,8;eliminating:1,4,5,8;elimination:1,4,5,7;eliot:2,3;elite:1;eliza:1,3;elizabeth:1,4,5;ella:2;ellen:2;elliot:2,4;elliott:2,4;ellis:2;ellison:2,4;elongated:1,4,7;elsa:2;elsewhere:4;elton:2;elusive:1,3;elvis:2;embargo:2,5;embark:2;embarrass:2,5;embarrassed:2,5;embarrassing:2,5,9;embarrassment:2,5,9;embassy:2,5;embedded:2,5;em"+
  "blem:2;embodied:2,5;embodiment:2,5,6;embrace:2;embraced:2;embracing:2,6;embryo:2,5;emerge:1;emerged:1;emergence:1,4;emergency:1,4,7;emerging:1,5;emerson:2,4;emery:2,4;emily:2,3;eminent:2,3;emission:1,4;emitted:1,4;emma:2;emmanuel:2,5,6;emmy:2;emotion:1,3;emotional:1,3,7;empathy:2,4;emperor:2,5;emphasis:2,5;emphasize:2,5;emphasized:2,5;emphasizing:2,5,8;empirical:2,5,6;employ:2;employee:2,6;employer:2,6;employment:2,6;empower:2,5;empowerment:2,5,7;empress:2;emptied:3;empty:3;emulate:2,3;enable:2,3;enact:2;enamel:1,4;enclosed:2;enclosure:2,5;encoded:2,5;encoding:2,5;encore:2;encounter:2,6;encourage:2,6;encouraged:2,6;encouragement:2,6,9;encouraging:2,6,8;encryption:2,6;encyclopedia:2,4,7,9,11;endeavor:2,6;endemic:2,5;ending:3;endless:3;endlessly:3,7;endorse:2;endorsed:2;endorsement:2,7;endowment:2,5;endurance:2,5;endure:2;endured:2;enduring:2,5;enemy:2,3;energetic:2,4,7;energy:2,4;enforce:"+
  "2;enforced:2;enforcement:2,7;enforcing:2,6;engage:2;engaged:2;engagement:2,6;engaging:2,5;engine:2;engineer:2,4;engineering:2,4,8;england:3;english:3;englishman:3,7;engraved:2;engraving:2,6;enhance:2;enhanced:2;enhancement:2,7;enhancing:2,6;enjoy:2;enjoyable:2,5,6;enjoyment:2,5;enlarge:2;enlarged:2;enlargement:2,7;enlightenment:2,7,9;enlist:2;enormous:1,4;enormously:1,4,8;enough:1;enquiry:2,6;enraged:2;enrich:2;enrichment:2,6;enrique:2,4;enroll:2;enrolled:2;enrollment:2,6;ensemble:2,5;enslaved:2;ensued:2;ensuing:2,4;ensure:2;ensured:2;ensuring:2,5;enter:2;enterprise:2,5;entertain:2,5;entertainer:2,5,9;entertaining:2,5,9;entertainment:2,5,9;enthusiast:2,5,7;enthusiastic:2,5,7,9;entitlement:2,4,7;entity:2,4;entrance:2;entrepreneur:2,5,8;entrepreneurial:2,5,8,12,13;entrepreneurship:2,5,8,12;entry:2;envelope:2,4;environment:2,4,7;environmental:2,4,7,10;environmentally:2,4,7,10,13;envoy:2;env"+
  "y:2;enzyme:2;eos:1;epic:2;epidemic:2,3,6;epidemiology:2,3,5,7,9,10;epilepsy:2,3,6;episcopal:1,4,6;episode:2,3;epstein:2;equal:1;equality:1,5,6;equally:1,5;equation:1,4;equilibrium:1,4,7,9;equip:1;equipment:1,5;equipped:1;equitable:2,4,6;equity:2,4;equivalent:1,5,6;era:1;eradicate:1,4,5;erase:1;erased:1;erect:1;erection:1,4;eric:2;erica:2,3;ericsson:2,5;erie:1;erik:2;erin:2;ernest:2;ernie:2;eroded:1,4;erosion:1,3;erotic:1,4;erotica:1,4,5;erratic:2,5;error:2;eruption:1,4;escalate:2,4;escalated:2,4,7;escalation:2,4,6;escape:2;escaped:2;escaping:2,5;escort:2;especially:2,4,8;espionage:2,4,5;espresso:2,6;essay:2;essence:2;essential:2,5;essentially:2,5,9;essex:2;establish:2,5;establishment:2,5,9;estate:2;esteem:2;esther:2;estimate:2,4;estimated:2,4,7;estimating:2,4,7;estimation:2,4,6;estonia:2,4,6;estrogen:2,5;eternal:1,4;eternity:1,4,6;ethan:1;ethanol:3,4;ethel:3;ether:1;ethic:3;ethical:3,4;e"+
  "thics:3;ethiopia:1,4,5,7;ethiopian:1,4,5,7;ethnic:3;ethnicity:3,6,7;ethos:1;etiquette:2,3;eugene:2;eureka:2,4;europa:2,4;europe:2;european:2,4,6;eva:1;evacuate:1,4,5;evacuated:1,4,5,7;evacuation:1,4,5,6;evade:1;evaluate:1,4,5;evaluated:1,4,5,7;evaluating:1,4,5,7;evaluation:1,4,5,6;evan:2;evanescence:2,3,6;evangelical:1,4,7,8;evans:2;evasion:1,3;even:1;evening:3;evenings:3;evenly:1,4;event:1;eventual:1,4,6;eventually:1,4,6,8;ever:2;evergreen:2,4;everlasting:2,4,8;every:2;everybody:3,5,8;everyday:3,5;everyone:3,5;everything:3,5;everywhere:3,5;eviction:1,4;evidence:2,3;evidenced:2,3;evident:2,3;evidently:2,3,7;evil:1;evolution:2,3,5;evolutionary:2,3,5,9,11;evolve:1;evolved:1;evolving:1,5;exact:2;exactly:2,5;exaggerated:2,4,7,9;exaggeration:2,4,7,8;exam:2;examination:2,4,5,7;examine:2,4;examined:2,4;examiner:2,4,6;examining:2,4,6;example:2,4;excavation:2,4,6;exceed:2;exceeding:2,6;exceedingl"+
  "y:2,6,9;excel:2;excellence:2,5;excellent:2,5;except:2;exception:2,5;exceptional:2,5,9;excerpt:2;excess:2;excessive:2,5;excessively:2,5,9;exchange:2;exchanged:2;exchanging:2,7;excite:2;excited:2,5;excitement:2,6;exciting:2,5;exclude:2;excluded:2,6;excluding:2,6;exclusion:2,5;exclusive:2,5;exclusively:2,5,9;excursion:2,5;excuse:2;execute:2,3;executed:2,3,6;executing:2,3,6;execution:2,3,5;executive:2,4,5;exemplary:2,4,7;exempt:2;exemption:2,5;exercise:2,4;exercised:2,4;exercising:2,4,7;exert:2;exeter:2,3;exhaust:2;exhausted:2,7;exhausting:2,7;exhaustion:2,6;exhaustive:2,6;exhibit:2,5;exhibition:2,4,6;exile:2;exiled:2;exist:2;existence:2,5;existent:2,5;existential:2,4,7;exit:2;exodus:2,3;exotic:2,4;expand:2;expanded:2,6;expansion:2,5;expansive:2,5;expect:2;expectancy:2,6,8;expectation:2,5,7;expecting:2,6;expedition:2,4,6;expelled:2;expenditure:2,6,7;expense:2;expensive:2,5;experience:2,4,6;e"+
  "xperienced:2,4,6;experiencing:2,4,6,9;experiment:2,5,6;experimental:2,5,6,9;experimentation:2,5,6,9,11;expert:2;expertise:2,6;expiration:2,4,6;expire:2;expired:2;explain:2;explanation:2,5,7;explanatory:2,6,7,9;explicit:2,6;explicitly:2,6,8;explode:2;exploded:2,6;exploding:2,6;exploit:2;exploitation:2,6,8;exploration:2,5,7;explore:2;explored:2;explorer:2,6;exploring:2,6;explosion:2,5;explosive:2,5;expo:2;exponential:2,4,7;exponentially:2,4,7,11;export:2;exporter:2,6;expose:2;exposed:2;exposing:2,5;exposition:2,4,6;exposure:2,4;express:2;expression:2,6;expressive:2,6;expressly:2,7;expulsion:2,5;exquisite:2,6;extend:2;extended:2,6;extension:2,5;extensive:2,5;extensively:2,5,9;extent:2;exterior:2,4,6;external:2,5;externally:2,5,8;extinct:2;extinction:2,6;extortion:2,5;extra:2;extract:2;extraction:2,6;extraordinarily:2,7,9,12,13;extravagant:2,6,7;extreme:2;extremely:2,7;extremist:2,6;eyebrow:"+
  "3;eyewitness:3,6;ezra:2;fabric:3;fabricated:3,5,8;fabrication:3,5,7;fabulous:3,4;facade:2;facial:2;facilitate:2,5,6;facilitated:2,5,6,9;facilitating:2,5,6,9;facility:2,5,6;facing:3;faction:3;factor:3;factory:3,5;factual:3,5;faculty:3,5;faded:3;fading:3;faggot:3;failing:4;failure:4;fairfax:4;fairfield:4;fairies:4;fairly:4;fairness:4;fairy:4;faithful:5;faking:3;falcon:3;fallen:4;falling:4;fallon:3;fallout:4;falsely:5;familiar:2,5;familiarity:2,5,6,8,9;family:3,4;famine:3;famous:2;famously:2,6;fancy:3;fanny:3;fantastic:3,6;fantasy:3,5;farewell:4;fargo:3;farmer:4;farmhouse:4;farming:4;farmland:4;farrell:3;farther:3;fascinated:3,5,8;fascinating:3,5,8;fascination:3,5,7;fascist:3;fashion:4;fashionable:4,7,8;fatal:2;fatally:2,5;father:2;fatigue:2;fatty:3;faulkner:5;faulty:5;fauna:3;favor:2;favored:2;favors:2;favour:2;favourite:2,6;favours:2;fearful:4;fearless:4;feasibility:3,5,8,9;feasible:3,5;f"+
  "eather:5;feathers:5;feature:3;featured:3;featuring:3,6;february:3,5,7;federation:3,5,6;feedback:4;feeder:4;feeding:4;feeling:4;felicity:2,5,6;felix:2;fellow:3;fellowship:3,6;felony:3,4;female:2;feminine:3,4;feminist:3,4;fencing:4;fender:4;feral:2;ferdinand:3,5;ferguson:3,5;fermentation:3,6,8;fernando:3,6;ferrari:3,5;ferris:3;ferry:3;fertile:3;fertility:3,6,7;fertilizer:3,5,8;festival:3,5;festive:3;fetal:2;fetish:3;fetus:2;feudal:3;fever:2;fewer:3;fiance:2,4;fiasco:2,4;fiat:2;fiber:2;fibre:2;fiction:3;fictional:3,7;fiddle:3;fidelity:2,5,6;fielding:5;fiercely:6;fiesta:2,4;fifteen:3;fifteenth:3;fifty:3;fighter:5;fighting:5;figure:3;figured:3;figuring:3,5;fiji:2;filename:4;filing:3;filipino:3,4,6;filler:4;filling:4;filming:4;filmmaker:4,7;filter:3;filthy:5;filtration:3,6;final:2;finale:2,4;finalist:2,5;finalized:2,4;finally:2,5;finals:2;finance:2;financed:2;financial:2,5;financially:2,5,9;fi"+
  "nancing:2,6;finder:4;finding:4;finely:4;finer:3;finest:3;finger:3;fingerprint:3,6;finish:3;finished:3;finite:2;finland:3;finnish:4;fiona:2,3;fireworks:4;firmly:4;firmware:4;firstly:5;fiscal:3;fischer:5;fisher:4;fisheries:4,6;fisherman:4,6;fishes:4;fishing:4;fitness:3;fitted:3;fitting:3;fitzgerald:4,7;fixing:3;fixture:3;flagship:4;flaming:4;flanders:4;flashback:5;flashing:5;flashlight:5;flavor:3;flavour:3;flawless:4;fleeing:4;fleeting:5;fleming:4;fletcher:6;flexibility:4,5,8,9;flexible:4,5;flipping:4;floating:5;flooded:5;flooring:5;floppy:4;flora:3;floral:3;florence:4;flores:3;florida:4,5;florist:3;flourish:5;flourishing:5,8;flower:4;flowering:4,6;flowing:4;fluency:3,5;fluent:3;fluffy:5;fluid:3;flushing:5;flyer:3;flying:3;focal:2;focus:2;focused:2;focuses:2,5;focusing:2,5;fodder:3;folder:4;foley:2;folklore:4;follow:3;follower:3,6;following:3,6;folly:3;foolish:4;footage:4;football:4;footed"+
  ":4;footing:4;footprint:4;footwear:4;forbid:3;forbidden:3,6;forces:4;forcibly:3,5;forcing:4;forecast:4;forecasting:4,8;foreclosure:4,7;forefront:4;forehead:4;foreign:3;foreigner:3,7;foreman:4;foremost:4;forensic:2,5;foreseeable:4,7,8;forest:3;forestry:3,6;forever:3,5;forfeit:3;forget:3;forgetting:3,6;forging:4;forgive:3;forgiven:3,6;forgiveness:3,7;forgiving:3,6;forgot:3;forgotten:3,6;formal:3;formally:3,6;format:3;formation:3,5;formatting:3,6;former:4;formerly:3,6;formidable:3,5,7;formula:3,5;formulated:3,5,8;formulation:3,5,7;forrest:3;forster:3;forthcoming:5,8;fortified:3,5;fortnight:4;fortress:3;fortunate:3,5;fortunately:3,5,9;fortune:3;forty:3;forum:2;forums:2;forward:3;forwarding:3,7;forwards:3;fossil:3;foster:3;founder:5;foundry:5;fountain:4;fourteen:4;fourteenth:4;fowler:4;foxes:3;fraction:4;fracture:4;fractured:4;fragile:4;fragment:4;fragmented:4,8;fragrance:3;framework:5;framing"+
  ":4;frances:4;francesca:4,7;francesco:4,7;franchise:4;francis:4;francisco:4,7;franco:4;francois:4;frankenstein:5,7;frankfurt:5;frankie:5;franklin:5;frankly:5;frantic:4;fraser:3;fraternity:3,6,8;fraudulent:5,6;freaky:5;freddie:4;freddy:4;freedom:4;freeing:4;freelance:4;freely:4;freeman:4;freestyle:4;freeway:4;freezer:5;freezing:5;frenchman:6;frenzy:4;frequency:3,7;frequent:3;frequently:3,8;freshly:5;freshman:5;freshwater:5,7;fresno:4;friction:4;friday:3;fridays:3;friedrich:4;friendly:6;friendship:6;frightened:6;frontal:5;frontier:4;frozen:3;fruitful:5;frustrated:4,8;frustrating:4,8;frustration:4,7;frying:3;fucker:4;fueled:2;fugitive:2,4;fuji:2;fulfil:3;fulfill:3;fulfilled:3;fulfilling:3,6;fulfillment:3,7;fuller:4;fully:3;fulton:3;fumble:3;function:4;functional:4,8;fundamental:3,5,8;fundamentally:3,5,8,11;funeral:2,5;fungal:3;fungi:3;fungus:3;funky:4;funnel:3;funnier:3,5;funniest:3,5;funny:"+
  "3;furious:2,4;furnace:3;furnishings:3,7;furniture:3,5;furry:3;further:3;furthermore:3,7;fury:2;fusion:2;futile:2;future:2;futures:2;futuristic:2,5,7;fuzzy:4;gabriel:2,5;gabrielle:2,5;gadget:4;gaga:2;gala:2;galactic:2,5;galaxy:3,5;galleries:3,6;gallery:3,6;gallon:3;galloway:3,5;gamble:3;gamer:3;gaming:3;gamma:3;gandhi:3;gangster:4;garage:3;garbage:3;garden:3;gardener:3,6;gardner:4;gareth:3;garfield:3;garland:3;garlic:3;garment:3;garner:3;garrett:3;garrison:3,5;garry:3;gary:3;gases:3;gasoline:3,4;gastric:3;gateway:4;gather:4;gathering:4,6;gavin:3;gaza:2;gazette:2;gearing:4;gemini:3,4;gemma:3;gender:3;genealogy:2,4,6,7;genera:3,5;generate:3,5;generated:3,5,7;generating:3,5,7;generation:3,5,6;generator:3,5,6;generic:2,5;generosity:3,5,7,8;generous:3,5;generously:3,5,8;genesis:3,4;genetic:2,5;genetics:2,5;geneva:2,4;genie:2;genital:3,4;genius:3;genocide:3,4;genome:2;genre:3;gentle:3;gentleman"+
  ":3,6;gently:3;genuine:3,4;genuinely:3,4,7;genus:2;geoffrey:4;geographic:2,3,8;geographical:2,3,8,9;geography:2,4,6;geological:2,3,6,7;geology:2,4,5;geometric:2,3,6;geometry:2,4,5;georgetown:6;georgia:4;georgian:4;gerald:3;gerard:2;german:3;germany:3,5;gerry:3;gesture:3;getaway:3,4;getting:3;getty:3;ghana:3;ghetto:4;giant:2;gibraltar:2,6;gibson:3;gideon:3,4;gifted:4;gigantic:2,5;giggle:3;gilbert:3;gilded:4;gillian:3,5;gimme:3;gina:2;ginger:3;giraffe:2;girlfriend:4;giveaway:4,5;given:3;giving:3;glacial:3;gladly:4;glamorous:4,6;glaring:4;glasgow:4;glasses:5;glitter:4;global:4;globally:4,6;gloomy:5;gloria:3,5;glorious:3,5;glory:3;glossary:4,6;glossy:5;gloucester:7;glover:4;glowing:4;glucose:3;gluten:3;goa:2;goalie:4;goalkeeper:4,8;goblin:3;goddamn:3;goddard:3;goddess:3;godfather:3,5;godfrey:3;going:2;goldberg:4;golden:4;golfer:4;gonna:3;goodbye:4;goodies:4;goodman:4;goodness:4;goodwill:4;goo"+
  "fy:4;gordon:3;gorgeous:3;gorilla:2,5;gospel:3;gossip:3;gotham:4;gothic:4;gotta:3;gotten:3;gourmet:4;govern:3;governance:3,6;government:3,6;governmental:3,6,9;governor:3,5;grabbing:4;graceful:5;gracious:3;graded:4;gradient:3,5;grading:4;gradual:4,5;gradually:4,5,7;graduate:4,5;graduated:4,5,7;graduating:4,5,7;graduation:4,5,6;grammar:4;grammatical:4,7,8;grandchildren:5,9;granddaughter:5,10;grandfather:5,7;grandma:5;grandmother:5,9;grandpa:5;grandparents:5,8;grandson:5;granite:4;granny:4;graphic:5;graphical:5,6;graphics:5;graphite:5;grateful:5;gratis:4;gratitude:4,5;gravel:4;graveyard:5;gravitational:4,5,7,11;gravity:4,5;gravy:3;grayson:4;grazing:4;greasy:5;greater:5;greatest:5;greatly:5;greatness:5;greedy:5;greenhouse:5;greenland:5;greensboro:6,8;greenwich:5;greenwood:5;greeting:5;gregory:4,5;grenada:3,5;grenade:3;grieving:5;griffin:4;griffith:4;grinder:5;grinding:5;gripping:4;gritty:4;gr"+
  "oceries:3;grossly:5;grouping:5;growing:4;grumpy:5;guarantee:4,6;guaranteed:4,6;guarded:5;guardian:5,6;guatemala:3,5,7;guerrilla:4,7;guidance:4;guidebook:5;guided:4;guiding:4;guilty:5;guinea:4;guinness:4;guitar:3;guitarist:3,6;gujarat:2,4;gunman:3;gunner:3;gunshot:3;guru:2;gutted:3;gutter:3;guyana:3,5;gymnastics:3,6;gypsy:3;habit:3;habitat:3,4;hacker:4;hacking:4;haircut:4;hairstyle:4;hairy:4;haiti:3;haitian:3;halfway:4;halifax:3,4;hallelujah:3,5,7;hallmark:4;halloween:3,6;hallway:4;halo:2;hamburg:3;hamburger:3,7;hamilton:3,5;hamlet:3;hammer:3;hammered:3;hammond:3;hampton:4;hamster:3;hancock:3;handbag:4;handbook:4;handed:4;handful:4;handgun:4;handicap:4,5;handicapped:4,5;handle:3;handled:3;handmade:4;handshake:4;handsome:4;handwriting:4,8;handwritten:4,8;handy:4;hangar:4;hanging:4;hangover:4,5;hanna:3;hannah:3;hannibal:3,5;hanoi:2;hanover:3,4;hansen:3;hanson:3;happen:3;happier:3,5;happiest"+
  ":3,5;happily:3,5;happiness:3,5;happy:3;harassed:3;harassment:3,6;harbor:3;harbour:3;hardcore:4;hardcover:4,7;harden:4;hardened:4;harding:3;hardly:4;hardship:4;hardware:4;hardwood:4;hardy:3;harlem:3;harley:3;harmful:4;harmless:4;harmonic:3,6;harmony:3,5;harness:3;harold:3;harper:4;harriet:3,5;harris:3;harrison:3,5;harry:3;hartford:4;hartley:4;harvard:3;harvest:3;harvesting:3,7;harvey:3;hassan:3;hassle:3;hastily:4,5;hastings:4;hasty:4;hated:3;hateful:4;hathaway:4,5;hating:3;hatred:2;haunted:5;haunting:5;havana:2,5;haven:3;having:3;havoc:3;hawaii:2,5;hawaiian:2,5;hawkins:3;hayden:3;hayley:3;hayward:3;hazard:3;hazardous:3,6;hazel:2;headache:4;headed:4;header:4;heading:4;headline:4;headphone:4;headphones:4;headquarters:4,8;headset:4;healer:4;healing:4;healthcare:6;healthier:6,7;healthy:6;hearing:4;heartbeat:5;heartbreak:5;heartbreaking:5,10;heartbroken:5,8;hearted:5;heartfelt:5;heartless:5;he"+
  "arty:5;heated:4;heater:4;heather:5;heaven:4;heavenly:4,6;heavier:4,5;heaviest:4,5;heavily:4,5;heavy:4;heavyweight:4,5;hebrew:2;hectic:3;hector:3;hefty:4;heinrich:4;helen:3;helena:3,4;helicopter:3,4,7;helium:2,4;hello:3;helmet:3;helper:4;helpful:4;helping:4;helpless:4;helsinki:3,6;hemingway:3,6;hemisphere:3,4;henderson:3,6;hendrix:3;henri:3;henry:3;hepatitis:3,4,6;herald:3;herbal:4;herbert:3;hercules:3,5;hereby:4;hereditary:2,5,6,9;herein:4;heresy:3,4;heritage:3,5;herman:3;hermes:3;hermione:3,5,6;hero:2;heroic:2,4;heroin:3,4;heroine:3,4;herpes:3;herrera:3,5;herring:3;herself:3;hesitant:3,4;hesitate:3,4;hesitation:3,4,6;heterosexual:3,5,6,9,10;hewitt:3;hewlett:3;hiatus:2,3;hidden:3;hideous:3,4;hiding:3;highland:4;highlands:4;highlight:4;highlighted:4,9;highlighting:4,9;highly:4;highness:4;highway:4;hiking:3;hilarious:2,5,6;hilary:3,4;hillary:3,5;hillside:4;hilton:3;himself:3;hinder:4;hindi"+
  ":3;hindsight:4;hindu:3;hindus:3;hippie:3;hipster:3;hiring:3;hispanic:3,6;historian:3,5,7;historic:3,6;historical:3,6,7;hitler:3;hitter:3;hitting:3;hobart:2;hobby:3;hockey:4;hodges:4;hoffman:4;hogan:2;holden:4;holder:4;holding:4;holiday:3,4;holiness:2,4;holistic:2,5;holland:3;hollow:3;holly:3;hollywood:3,5;holocaust:3,4;holy:2;homage:3;homecoming:4,7;homeland:4;homeless:4;homelessness:4,8;homemade:4;homer:3;homestead:4;hometown:4;homework:4;homicide:3,4;homo:2;homosexual:2,4,7,8;homosexuality:2,4,7,8,10,11;honda:3;honduras:3,5;honest:3;honestly:3,6;honesty:3,5;honey:3;honeymoon:3,5;honolulu:3,4,6;honor:3;honorable:3,5,6;honorary:3,5,7;honors:3;hooker:4;hooper:4;hoover:3;hopeful:4;hopefully:4,7;hopeless:4;hoping:3;hopkins:3;hopper:3;hopping:3;horace:3;horizon:2,4;horizontal:3,4,7;horizontally:3,4,7,10;hormonal:3,5;hormone:3;horny:4;horrendous:3,6;horrible:3,5;horribly:3,5;horrific:3,6;horr"+
  "ified:3,5;horrifying:3,5,7;horror:3;horrors:3;horseback:5;horsepower:5,8;horses:4;hospice:3;hospital:3,5;hospitality:3,5,8,9;hospitalized:3,5,8;hostage:3;hostel:3;hostess:4;hostile:3;hostility:3,6,7;hotel:2;hotline:3;hotter:3;hottest:3;houghton:5;hourly:4;household:5;housekeeper:5,9;houses:4;housewares:5;housewife:5;housing:4;houston:4;howard:3;howell:3;however:3,5;hubbard:3;hubby:3;hubert:2;hudson:3;hugely:4;hugging:3;hugo:2;human:2;humane:2;humanitarian:2,5,6,9,10;humanity:2,5,6;humble:3;humid:2;humidity:2,5,6;humiliated:2,5,6,8;humiliating:2,5,6,8;humiliation:2,5,6,7;humility:2,5,6;humor:2;humorous:2,5;humour:2;humphrey:5;hundred:3;hungarian:3,6,7;hungary:3,5;hunger:3;hungry:3;hunted:4;hunter:4;hunting:4;huntington:3,7;hurdle:3;hurley:4;hurricane:3,5;hurry:3;hurtful:4;hurting:4;husband:3;husky:4;hussein:3;hustle:3;hutchinson:5,7;hybrid:2;hyderabad:2,5,6;hydra:2;hydraulic:2,6;hydro:2;h"+
  "ydrogen:2,5;hygiene:2;hypertension:2,5,8;hypocrisy:2,5,7;hypocrite:3,4;hypocritical:3,4,8,9;hypothesis:2,6,7;hypothetical:2,4,8,9;hysteria:3,5,7;hysterical:3,6,7;ian:1;iceberg:3;iceland:3;icing:2;icon:1;iconic:1,4;icons:1;icy:1;ida:1;idaho:1,3;idea:1,3;identical:1,4,6;identifiable:1,4,6,8,9;identification:1,4,6,8,10;identified:1,4,6;identifier:1,4,6,8;identify:1,4,6;identifying:1,4,6,8;identity:1,4,6;ideological:1,3,4,7,8;ideology:1,3,5,6;idiot:2,3;idiotic:2,3,5;idle:1;idol:1;ignite:2;ignition:2,4;ignorance:2,4;ignorant:2,4;ignore:2;ignored:2;ignoring:2,5;igor:1;illegal:2,4;illegally:2,4,7;illegitimate:2,4,7,8;illicit:2,5;illinois:2,4;illiterate:2,5,7;illness:3;illuminate:2,4,6;illuminated:2,4,6,9;illumination:2,4,6,8;illusion:2,4;illustrate:2,5;illustrated:2,5,9;illustrating:2,5,9;illustration:2,5,8;illustrator:2,5,8;illustrious:2,5,8;image:2;imagery:2,5;imaginary:2,4,5,8;imagination:1,"+
  "4,5,7;imaginative:2,4,5,7;imagine:2,4;imagined:2,4;imaging:2,4;imagining:2,4,6;imam:1;imbalance:2,5;imitate:2,3;imitation:2,3,5;immaculate:2,5,6;immature:2,4;immediate:2,4,6;immediately:2,4,6,9;immense:2;immensely:2,7;immersed:2;immersion:2,5;immigrant:2,4;immigration:2,4,7;imminent:2,4;immoral:2,5;immortal:2,5;immortality:2,5,8,9;immune:2;immunity:2,4,6;immunology:2,4,7,8;impact:2;impacted:2,6;impairment:2,6;impartial:2,5;impatient:2,4;impeachment:2,7;impending:2,6;imperative:2,5,6;imperfect:2,5;imperial:2,4,6;implant:2;implement:2,5;implementation:2,5,8,10;implicated:2,5,8;implication:2,5,7;implicit:2,6;implied:2;imply:2;implying:2,5;import:2;importance:2,5;important:2,5;importantly:2,5,9;impose:2;imposed:2;imposing:2,5;impossible:2,5,7;impress:2;impression:2,6;impressive:2,6;imprint:2;imprisonment:2,6,8;improbable:2,6,7;improper:2,6;improperly:2,6,8;improve:2;improved:2;improvement:2,"+
  "7;improving:2,6;improvised:2,5;impulse:2;inability:2,3,6,7;inaccessible:2,4,7,9;inaccurate:2,4,6;inactive:2,4;inadequate:2,4,5;inadvertently:2,4,8,11;inappropriate:2,4,7,10;inaugural:2,4,6;inaugurated:2,4,6,9;inauguration:2,4,6,8;incapable:2,4,6;incarcerated:2,5,8,10;incarceration:2,5,8,9;incarnation:2,5,7;incentive:2,5;inception:2,5;incest:2;incidence:2,4;incident:2,4;incidental:2,4,7;inclination:2,5,7;inclined:2;include:2;included:2,6;including:2,6;inclusion:2,5;inclusive:2,5;income:2;incoming:2,5;incompatible:2,5,8,9;incompetence:2,5,7;incompetent:2,5,7;incomplete:2,5;inconsistent:2,5,9;inconvenience:2,5,8;inconvenient:2,5,8;incorporate:2,5,7;incorporated:2,5,7,10;incorporating:2,5,7,10;incorporation:2,5,7,9;incorrect:2,5;incorrectly:2,5,9;increase:2;increased:2;increasing:2,7;increasingly:2,7,10;incredible:2,6,7;incredibly:2,6,7;incremental:2,5,8;incumbent:2,5;incur:2;incurred:2;inde"+
  "ed:2;indefinite:2,5,6;indefinitely:2,5,6,10;independence:2,4,8;independent:2,4,8;independently:2,4,8,11;index:2;indexes:2,5;india:2,4;indian:2,4;indiana:2,4,6;indianapolis:2,4,6,8,9;indicate:2,4;indicated:2,4,7;indicating:2,4,7;indication:2,4,6;indicative:2,5,6;indicator:2,4,6;indices:2,4;indictment:2,6;indies:2;indigenous:2,5,6;indigo:2,4;indirect:2,4;indirectly:2,4,8;indispensable:2,5,8,10;individual:2,4,7,8;indonesia:2,4,6;indonesian:2,4,6;indoor:2;indoors:2;induce:2;induced:2;inducing:2,5;induction:2,5;indulge:2;industrial:2,5,8;industry:2,5;indy:2;ineffective:2,4,7;inefficient:2,4,6;ineligible:2,4,5,7;inequality:2,3,7,8;inevitable:2,4,5,7;inevitably:2,4,5,7;inexpensive:2,4,7;inexperienced:2,4,6,8;infamous:2,4;infancy:2,5;infant:2;infantry:2,5;infect:2;infection:2,5;infectious:2,5;inferior:2,4,6;inferno:2,5;infinite:2,4;infinitely:2,4,8;infinity:2,5,6;infirmary:2,5,7;inflammation:2,6"+
  ",8;inflammatory:2,6,8,10;inflated:2,6;inflation:2,5;inflict:2;influence:2,5;influenced:2,5;influencing:2,5,8;influential:2,5,7;influenza:2,5,7;influx:2;info:2;inform:2;informal:2,5;informant:2,6;information:2,5,7;informational:2,5,7,11;informative:2,6,7;informed:2;infrared:2,5;infrastructure:2,5,10;infringement:2,8;infused:2;infusion:2,4;ingenious:2,5;ingram:2;ingredient:2,5,7;inhabit:2,5;inhabited:2,5,7;inherent:2,5;inherently:2,5,8;inherit:2,5;inheritance:2,5,7;inherited:2,5,7;inhibit:2,5;inhibition:2,4,6;inhibitor:2,5,6;initial:2,3;initially:2,3,7;initiate:2,3,5;initiated:2,3,5,7;initiating:2,3,5,7;initiation:2,3,5,6;inject:2;injection:2,5;injunction:2,6;injured:2;injuries:2,4;injuring:2,5;injury:2,4;injustice:2,5;inland:2;inlet:2;inline:2;inmate:2;innate:2;inner:2;inning:2;innings:2;innocence:2,4;innocent:2,4;innovation:2,4,6;innovative:2,4,6;input:2;inquire:2;inquiry:2,6;inquisition"+
  ":2,5,7;insane:2;insanity:2,5,6;inscribed:2;inscription:2,7;insect:2;insecure:2,4;insecurity:2,4,6,8;insensitive:2,5,7;insert:2;inserted:2,6;insertion:2,5;inside:2;insider:2,5;insight:2;insightful:2,7;insignificant:2,5,8,9;insist:2;insistence:2,6;insomnia:2,5,7;inspect:2;inspection:2,6;inspector:2,6;inspiration:2,5,7;inspirational:2,5,7,11;inspire:2;instability:2,5,8,9;install:2;installation:2,6,8;installed:2;installing:2,6;installment:2,7;instance:2;instant:2;instantly:2,7;instead:2;instinct:2;institute:2,5;instituted:2,5,8;institutes:2,5;institution:2,5,7;institutional:2,5,7,11;instruct:2;instruction:2,7;instructional:2,7,11;instructions:2,7;instructor:2,7;instrument:2,6;instrumental:2,6,9;instrumentation:2,6,9,11;insufficient:2,5,7;insulated:2,4,7;insulation:2,4,6;insulin:2,4;insult:2;insulting:2,6;insure:2;insured:2;insurer:2,5;insurgency:2,5,8;intact:2;intake:2;integer:2,4;integral:2"+
  ",4;integrate:2,4;integrated:2,4,8;integrating:2,4,8;integration:2,4,7;integrity:2,5,7;intellect:2,5;intellectual:2,5,8,10;intelligence:2,5,7;intelligent:2,5,7;intend:2;intended:2,6;intense:2;intensely:2,7;intensified:2,5,7;intensity:2,5,7;intensive:2,5;intent:2;intention:2,5;intentional:2,5,9;intentionally:2,5,9,11;inter:2;interact:2,5;interaction:2,5,7;interactive:2,5,7;intercept:2,5;interception:2,5,8;interchange:2,5;intercourse:2,5;interdisciplinary:2,5,8,10,13,16;interested:2,5,8;interesting:2,5,8;interestingly:2,5,8,11;interface:2,5;interfere:2,5;interference:2,5,8;interfering:2,5,8;interior:2,4,6;intermediate:2,5,7,9;intermittent:2,5,8;intern:2;internal:2,5;internally:2,5,8;international:2,5,7,11;internet:2,5;internship:2,6;interpersonal:2,5,8,11;interpret:2,5;interpretation:2,5,8,10;interpreter:2,5,9;interracial:2,5,7;interrogation:2,5,7,9;interrupt:2,5;interrupted:2,5,9;interrupt"+
  "ion:2,5,8;intersection:2,5,8;interstate:2,5;interstellar:2,5,9;interval:2,5;intervene:2,5;intervened:2,5;intervening:2,5,8;intervention:2,5,8;interview:2,5;interviewer:2,5,9;intestinal:2,5,7;intimacy:2,4,6;intimate:2,4;intimidate:2,5,6;intimidated:2,5,6,9;intimidating:2,5,6,9;intimidation:2,5,6,8;into:2;intolerance:2,5,7;intoxicated:2,5,6,9;intricate:2,5;intrigue:2;intrigued:2;intriguing:2,5;intrinsic:2,6;intro:2;introduce:2,5;introduced:2,5;introducing:2,5,8;introduction:2,5,8;introductory:2,5,8,10;intruder:2,6;intrusion:2,5;intrusive:2,5;intuition:2,4,5;intuitive:2,4,5;invade:2;invaded:2,5;invading:2,5;invalid:2,5;invariably:2,5,6,7;invasion:2,4;invasive:2,4;invent:2;invention:2,5;inventor:2,5;inventory:2,5,7;inverness:2,5;inverse:2;invest:2;investigate:2,5,7;investigated:2,5,7,10;investigating:2,5,7,10;investigation:2,5,7,9;investigative:2,5,7,9;investigator:2,5,7,9;investment:2,6;inv"+
  "estor:2,5;invincible:2,5,7;invisible:2,5,6;invitation:2,4,6;invite:2;invited:2,5;inviting:2,5;invoice:2;invoke:2;invoked:2;involuntary:2,5,7,10;involve:2;involved:2;involvement:2,7;involving:2,6;inward:2;io:1;ion:1;ios:1;iowa:1,2;iran:1;iranian:1,3,5;iraq:1;iraqi:1,3;iris:1;irish:1;iron:1;ironic:1,4;irons:1;irony:1,4;irrational:2,4,8;irregular:2,5,6;irrelevant:2,5,6;irresistible:2,4,8,9;irrespective:2,4,8;irresponsible:2,4,8,10;irrigation:2,4,6;irritated:2,4,7;irritating:2,4,7;irritation:2,4,6;irvine:2;irving:2;irwin:2;isaac:1;isabel:2,3;isabella:2,3,6;isabelle:2,3;isaiah:1,4;isis:1;islam:2;islamabad:2,5,6;islamic:2,5;island:2;isolate:1,3;isolated:1,3,6;isolation:1,3,5;israeli:2,5;issuance:2,4;issue:2;issued:2;issuing:2,4;istanbul:2,5;italian:1,4;italic:1,4;italy:2,3;itching:4;itchy:4;item:1;iteration:2,4,5;itinerary:1,4,6,8;itself:2;ivan:1;ivy:1;jackass:4;jacket:4;jackie:4;jackpot:4;jac"+
  "kson:4;jacksonville:4,7;jacob:2;jaguar:3;jakarta:2,5;jamaica:2,5;jamaican:2,5;jamie:2;jamming:3;janet:2;janice:3;january:3,4,6;japan:2;japanese:3,4;jared:3;jasmine:3;jason:2;jasper:3;java:2;jealous:4;jealousy:4,7;jefferson:3,6;jeffrey:3;jelly:3;jenkins:3;jenner:3;jennifer:3,5;jennings:3;jenny:3;jensen:3;jeopardy:4,7;jeremiah:3,4,6;jeremy:3,4;jericho:3,4;jerome:2;jerry:3;jersey:3;jerusalem:2,4,6;jesse:3;jessica:3,5;jessie:3;jesus:2;jewish:3;jihad:2;jimmy:3;joanna:2,4;joanne:2;joaquin:3;jockey:4;joel:2;joey:2;jogging:3;johann:2;johannesburg:2,5,8;johnny:4;johnson:4;johnston:4;jointly:5;joker:3;joking:3;jolly:3;jonah:2;jonas:2;jonathan:3,4;jordan:3;jorge:3;joseph:2;josephine:2,4;joshua:4,5;journal:4;journalist:4,7;journalistic:4,7,9;journey:4;joyful:3;joyous:3;jubilee:2,4;judah:2;judas:2;judgement:5;judges:4;judging:4;judgment:4;judicial:2,4;judiciary:2,4,6,8;judith:2;judy:2;juicy:4;julia:3"+
  ";julie:2;juliet:2,4;julius:3;july:2;jumbo:3;jumper:4;junction:4;jungle:3;junior:3;junta:3;jupiter:2,4;jurassic:2,5;jurisdiction:2,5,8;jury:2;justice:3;justification:3,5,7,9;justified:3,5;justify:3,5;justifying:3,5,7;justin:3;juvenile:2,4;kabul:2;kaiser:3;kangaroo:3,5;kansas:3;kaplan:3;kappa:3;karachi:2,4;karate:2,4;karen:2;karma:3;kashmir:4;kathleen:4;kathryn:4;kathy:4;katrina:2,5;keeper:4;keeping:4;keller:3;kelly:4;kelvin:3;kendall:3;kennedy:3,5;kenneth:3;kenny:3;keno:2;kensington:3,7;kentucky:3,7;kenya:3;kenyan:3;kerala:3,4;kernel:3;kerry:3;ketchup:5;kettle:3;kevin:3;keyboard:3;keynote:3;keystone:3;keyword:3;kicker:4;kickoff:4;kidding:3;kidnap:3;kidnapped:3;kidnapping:3,6;kidney:3;kiev:2;killer:4;killing:4;kimberly:3,6;kinase:2;kindergarten:3,6,9;kindle:3;kindly:4;kindness:4;kinetic:2,5;kingdom:4;kingston:5;kinky:4;kirby:3;kitchen:5;kitten:3;kitty:3;kiwi:2;kneeling:5;knitting:4;knockou"+
  "t:5;knowing:4;knowingly:4,7;knowledge:5;knowledgeable:5,9,10;knoxville:4;kobe:2;kodak:2;kramer:3;kremlin:4;krishna:5;kruger:3;kudos:2;kurdish:4;kuwait:2;kylie:2;kyoto:3;label:2;labeled:2;labelled:2;labor:2;labour:2;labrador:3,5;labyrinth:3,4;lacking:4;lacrosse:2;ladder:3;laden:3;ladies:2;lady:2;lafayette:2,4;lagoon:2;lagos:2;lahore:2;lama:2;lamar:2;lambda:4;lambert:3;lana:3;lancashire:3,5;lancaster:3,6;landed:4;landing:4;landlord:4;landmark:4;landscape:4;landslide:4;langley:4;language:3;lantern:3;largely:5;larger:4;largest:4;larry:3;laser:2;lasting:4;lastly:4;lately:4;latency:2,5;later:3;lateral:3,5;latest:3;latex:2;latin:3;latina:2,4;latino:2,4;latitude:3,4;latter:3;lattice:3;latvia:3,5;laughing:5;laughter:5;launcher:6;laundry:4;laura:3;laurel:3;laurence:3;laurent:3;laurie:3;lava:2;lavender:3,5;lavish:3;lawful:3;lawrence:3;lawson:3;lawsuit:3;lawyer:3;layer:3;laying:3;layout:3;lazy:2;lea"+
  "der:4;leadership:4,6;leading:4;leafy:4;leah:2;leaning:4;learner:5;learning:5;leasing:4;leather:5;leaving:4;lebanese:3,4;lebanon:3,4;lecture:3;lecturer:3,6;ledger:4;leftist:4;leftover:4,5;legacy:3,4;legal:2;legality:2,5,6;legalization:2,5,6,8;legally:2,5;legend:3;legendary:3,6,8;legion:2;legislation:3,5,7;legislative:3,5,7;legislature:3,5,7;legit:2;legitimacy:2,5,6,8;legitimate:2,5,6;legitimately:2,5,6,10;leicester:6;leisure:3;lemon:3;lemonade:3,5;lena:2;lender:4;lending:4;lengthy:6;lenin:3;lennon:3;lenny:3;lenses:4;leo:2;leon:2;leonard:4;leopard:4;leroy:2;lesbian:3,5;leslie:3;lessen:4;lesser:4;lesson:3;lester:3;lethal:2;letter:3;letters:3;letting:3;lettuce:3;leukemia:3,5,7;level:3;lever:3;levi:2;levin:3;levine:2;levy:3;lewis:3;lexington:3,6;liabilities:2,3,6,7;liability:2,3,6,7;liable:2,3;liam:2;liar:2;libel:2;liberal:3,5;liberated:3,5,7;liberation:3,5,6;liberia:2,4,6;libertarian:3,5,8,9"+
  ";liberty:3,5;librarian:2,6,7;libraries:2,6;library:2,6;libya:3,4;libyan:3,4;licence:2;license:2;licensed:2;licensing:2,6;licking:4;liechtenstein:5,8;lieutenant:4,7;lifelong:4;lifestyle:4;lifetime:4;ligament:3,4;lighten:5;lighter:5;lighthouse:5;lighting:5;lightly:5;lightning:5;lightweight:5;likelihood:4,6;likely:4;likeness:4;likewise:4;liking:3;lilly:3;lily:3;lima:2;limbo:3;limestone:4;limit:3;limitation:3,4,6;limited:3,5;limiting:3,5;lincoln:3;lincolnshire:3,7;linda:3;lindsay:4;lindsey:4;linear:3,4;linebacker:4,8;linen:3;liner:3;lineup:4;linger:3;lingerie:3,5;linguistic:3,7;linguistics:3,7;lining:3;lion:2;lionel:2,3;lions:2;lipid:2;lipstick:3;liquid:3;liquidity:2,6,7;liquor:3;lisa:2;lisbon:3;listed:4;listen:3;listing:4;liter:2;literacy:3,5,6;literal:3,5;literary:3,5,7;literature:3,5,6;lithium:4,5;lithuania:4,5,6,8;litigation:3,4,6;litter:3;little:3;livelihood:4,6;lively:4;liver:3;liverpo"+
  "ol:3,5;livestock:4;living:3;livingston:3,6;lizard:3;lizzie:3;loaded:4;loading:4;lobby:3;lobbying:3,5;lobster:3;local:2;locale:2;locality:2,5,6;localized:2,5;locally:2,5;locate:2;locating:2,5;location:2,4;locator:2,4;locker:4;locomotive:2,4,6;lodging:4;lofty:4;logan:2;logging:3;logic:3;logical:3,4;logistics:2,5;logo:3;logos:3;lois:2;lola:2;london:3;loneliness:4,6;lonely:4;longer:4;longevity:3,6,7;longing:4;longitude:3,5;longitudinal:3,5,7,9;longtime:4;lookout:4;looming:4;loosely:5;loosen:4;lordship:4;lorenzo:2,5;lorraine:3;loser:3;losing:3;lotion:2;lottery:3,6;lotus:2;loudly:4;louie:3;louis:3;louisa:3,4;louise:3;louisiana:3,4,6,8;louisville:3,5;lousy:4;lovely:4;lover:3;loving:3;lowell:3;lower:3;lowering:3,5;lowry:3;loyal:3;loyalty:3,5;luca:2;lucas:2;lucia:2;lucifer:2,4;luckily:4,5;lucky:4;lucrative:3,5;lucy:2;ludicrous:2,4;ludwig:3;luggage:3;luis:2;lulu:2;lumber:3;luna:2;lunar:2;lunatic:2"+
  ",4;luncheon:5;lunchtime:5;luther:2;lutheran:2,6;luxembourg:3,5;luxurious:3,4,6;luxury:3,4;lydia:3,4;lying:2;lyon:2;lyons:2;lyric:3;lyrical:3,4;macbeth:3;macdonald:3,6;macedonia:3,4,6,8;machine:2;macintosh:3,5;mackay:3;mackenzie:3,6;macmillan:3,6;macro:3;madagascar:3,4,7;madam:3;madame:3;madden:3;madeleine:3,4;madison:3,4;madness:3;madonna:2,5;madras:3;madrid:2;mafia:2,4;magazine:3,4;maggie:3;magic:3;magical:3,4;magician:2,4;magistrate:3,5;magnesium:3,5,7;magnet:3;magnetic:3,6;magnificent:3,6,7;magnitude:3,5;magnum:3;maharashtra:2,4,8;mahogany:2,5,6;maiden:4;mailbox:4;mailman:4;mainland:4;mainly:4;mainstream:4;maintain:4;majestic:2,5;majesty:3,5;major:2;majority:2,5,6;maker:3;makeup:4;making:3;malaria:2,5,6;malawi:2,4;malay:2;malaysia:2,5;malcolm:3;maldives:3;malfunction:3,7;mali:2;malice:3;malicious:2,4;malignant:2,5;malone:2;malpractice:3,7;malta:3;mama:2;mambo:3;mamma:3;mammal:3;mammot"+
  "h:3;mana:3;manage:3;manageable:3,6,7;managed:3;management:3,6;manager:3,5;managerial:3,4,6,8;managing:3,5;manchester:3,7;mandarin:3,5;mandate:3;mandated:3,6;mandatory:3,5,7;maneuver:2,5;mango:3;manhattan:3,6;mania:2,4;manic:3;manifest:3,4;manifestation:3,4,7,9;manifesto:3,4,7;manifold:3,4;manipulate:2,5,6;manipulated:2,5,6,9;manipulating:2,5,6,9;manitoba:3,4,6;mankind:3;manly:3;manner:3;manners:3;manning:3;manny:3;manor:3;manpower:3,6;mansfield:4;mansion:3;manslaughter:3,9;manson:3;mantle:3;mantra:3;manu:3;manual:3,4;manually:3,4,6;manufacture:3,4,7;manufactured:3,4,7;manufacturer:3,4,7,10;manufacturing:3,4,7,10;manuscript:3,4;many:3;maple:2;mapping:3;mara:2;marathon:3,4;marble:3;marcel:3;marches:5;marco:3;marcos:3;marcus:3;margarita:3,5,7;margin:3;marginal:3,6;maria:2,4;marian:3,4;marianne:3,4;marie:2;marijuana:2,4,7;marilyn:3,4;marin:3;marina:2,4;marine:2;marion:3,4;marital:3,4;maritim"+
  "e:3,4;markedly:4,6;marker:4;market:3;marketing:3,6;marketplace:3,6;marking:4;marley:3;maroon:2;marquis:3;marriage:3;married:3;marrow:3;marry:3;marrying:3,5;marshal:3;marshall:3;marta:3;martha:3;martial:3;martian:3;martin:3;martyr:3;marvel:3;marvellous:3,6;marvelous:3,6;marvin:3;marxist:4;mary:3;maryland:3,4;mascara:3,6;mascot:3;masculine:3,5;masculinity:3,5,8,9;mason:2;masonry:2,5;massachusetts:3,5,8;massacre:3,5;massage:3;masses:4;massive:3;massively:3,7;master:3;mastermind:3,6;masterpiece:3,6;mastery:3,6;masturbation:3,6,8;matchmaking:5,8;mater:2;material:2,4,6;materially:2,4,6,8;materials:2,4,6;maternal:2,5;maternity:2,5,7;mathematical:4,5,8,9;mathematics:4,5,8;mating:3;matrix:2;matter:3;matthew:3;matthews:3;mattress:3;mature:2;maturity:2,5,6;maui:3;maureen:3;maurice:3;maxim:3;maximize:3,5;maximum:3,4;maxwell:3;maya:2;maybe:3;mayer:3;mayhem:3;mayo:3;mayor:3;mazda:3;mcbride:2;mccarthy:"+
  "2,5;mccartney:2,6;mccoy:2;mcdonald:2,5;mcgraw:2;mcgregor:2,6;mckenna:2,5;mckenzie:2,5;mcqueen:2;meadow:4;meaning:4;meaningful:4,7;meaningless:4,7;meantime:4;meanwhile:4;measles:3;measurable:4,6,7;measure:4;measured:4;measurement:4,7;measures:4;measuring:4,6;mecca:3;mechanic:2,6;mechanical:2,6,7;mechanics:2,6;mechanism:4,5;medal:3;media:2,4;median:2,4;mediated:2,4,6;mediation:2,4,5;mediator:2,4,5;medic:3;medicaid:3,4;medical:3,4;medicare:3,4;medication:3,4,6;medicinal:2,5,6;medicine:3,4;medina:2,4;mediocre:2,4,5;meditation:3,4,6;mediterranean:3,4,7,9,11;medium:2,4;meeting:4;melancholy:3,5,9;melanie:3,4;melbourne:3;melissa:2,5;mellow:3;melody:3,4;melon:3;melvin:3;member:3;membership:3,6;membrane:3;memo:3;memoir:3;memoirs:3;memorable:3,4,6;memorandum:3,4,7;memorial:2,4,6;memorize:3,4;memory:3,4;memphis:3;menace:3;mental:3;mentality:3,6,7;mentally:3,6;mention:3;mentor:3;menu:3;meow:2;mercede"+
  "s:3,5;mercer:3;merchandise:3,7;merchant:3;mercury:3,5;mercy:3;meredith:3,4;merely:4;merger:4;merging:4;meridian:2,5,6;merit:3;merits:3;merlin:3;mermaid:3;merry:3;mesa:2;message:3;messenger:3,6;messiah:3,5;messy:4;meta:3;metabolic:3,4,7;metal:3;metallic:2,5;metaphor:3,4;meteor:2,4;meteorological:2,4,6,7,10,11;meter:2;methane:4;method:4;methodist:4,6;methodology:4,6,8,9;metre:2;metric:3;metrics:3;metro:3;metropolis:2,6,7;metropolitan:3,5,8,9;mexican:3,4;mexico:3,4;meyer:3;mia:2;miami:2,4;michael:2;michel:2;michigan:4,5;mickey:4;microbial:2,5,7;microphone:2,5;microscope:2,5;microscopic:2,5,9;microwave:2,5;midday:3;middle:3;middlesex:3,6;middleton:3,6;midi:3;midland:3;midlands:3;midnight:3;midterm:3;midtown:3;midway:3;midwest:3;mighty:5;migraine:2;migrant:2;migrate:2;migrated:2,6;migration:2,5;miguel:2;milan:2;mildly:4;mileage:4;milestone:4;militant:3,4;military:3,4,7;militia:2,4;milky:4;mil"+
  "lennial:3,6,8;millennium:3,6,8;miller:4;milling:4;million:3;millionaire:3,7;milo:2;milton:3;milwaukee:3,6;mimi:3;mimic:3;mina:3;minded:4;mindful:4;miner:3;mini:3;minimal:3,4;minimize:3,4;minimum:3,4;mining:3;minister:3,5;ministerial:3,5,7,9;ministry:3,5;minneapolis:3,5,7,8;minnesota:3,5,7;minnie:3;minor:2;minority:2,5,6;minus:2;minute:3;minutes:3;miracle:3,4;miraculous:2,5,6;mirage:2;miranda:2,5;miriam:3,4;mirror:3;miscarriage:3,6;miscellaneous:3,6,8,10;mischief:3;misconduct:3,6;misdemeanor:3,5,9;misery:3,5;misfortune:3,6;misguided:3,7;misleading:3,7;misplaced:3;misses:4;missile:3;missing:3;mission:3;missionaries:3,7,9;missionary:3,7,9;mississippi:3,6,9;missouri:3,7;mistake:3;mistaken:3,6;mistakenly:3,6,8;mister:3;mistress:3;misty:4;misunderstanding:3,5,8,13;misunderstood:3,5,8;misuse:3;mitchell:5;mitigate:3,4;mitigation:3,4,6;mixer:3;mixing:3;mixture:3;mobile:2;mobility:2,5,6;mockery:4,"+
  "6;model:3;modeled:3;modelling:3,5;modem:2;moderate:3,5;moderately:3,5,8;moderation:3,5,6;moderator:3,5,6;modern:3;modernization:3,6,7,9;modernize:3,6;modest:3;modification:3,4,6,8;modified:3,4;modify:3,4;modifying:3,4,6;modular:3,4;modulation:3,4,6;module:3;mohammed:2,5;moisture:4;molecular:2,5,6;molecule:3,4;molly:3;molten:3;moment:2;momentum:2,5;mommy:3;mona:2;monaco:3,4;monarch:3;monarchy:3,5;monastery:3,5,8;monday:3;mondays:3;monetary:3,4,7;money:3;monica:3,4;monitor:3,4;monkey:3;mono:3;monopoly:2,5,6;monroe:3;monsieur:3;monsoon:3;monster:3;monstrous:3;montage:3;montana:3,6;monte:3;monterey:3,5;monthly:5;montreal:4,6;monty:3;monument:3,4;monumental:3,4,7;moody:4;moonlight:4;moral:3;morale:2;morality:2,5,6;moreover:4,5;morgan:3;mormon:3;morning:4;mornings:4;moroccan:2,5;morocco:2,5;moron:3;morphine:3;morphology:3,7,8;morris:3;morrison:3,5;morrow:3;mortal:3;mortality:3,6,7;mortar:3;mor"+
  "tgage:4;morton:3;mosaic:2,4;moscow:3;moses:2;mosquito:3,6;mostly:4;motel:2;mother:4;motherfucker:4,6,10;motherhood:4,6;motif:2;motion:2;motivate:2,4;motivated:2,4,7;motivating:2,4,7;motivation:2,4,6;motivational:2,4,6,10;motive:2;motor:2;motorcycle:2,5,7;motto:3;mountain:4;mountainous:4,8;mountains:4;mounted:5;mounting:5;mourning:5;movement:4;movie:3;moving:3;mozambique:2,5;mozart:2;muddy:3;muffin:3;muhammad:2,5;muller:4;multimedia:3,5,7,9;multinational:3,5,7,11;multiple:3,5;multiply:3,5;multitude:3,5;mummy:3;mundane:3;munich:2;municipal:2,5,6;municipality:2,5,6,9,10;munitions:2,4;mural:2;murder:3;murderer:3,6;murderous:3,6;murdoch:3;murphy:3;murray:3;muscle:3;muscular:3,5;museum:2,4;mushroom:4;music:2;musical:2,4;musician:2,4;muslim:3;mustache:3;mustang:3;mustard:3;muster:3;mutant:2;mutation:2,4;muted:3;mutual:2,4;mutually:2,4,6;muzzle:3;myriad:3,4;myrtle:3;myself:2;mysteries:3,6;myster"+
  "ious:3,5,7;mystery:3,6;mystic:3;mystical:3,5;mythical:4,5;mythology:2,6,7;nairobi:3,5;naive:2;naked:2;namely:4;namibia:2,5,6;naming:3;nana:2;nancy:3;nanny:3;naomi:2,3;napa:3;naples:2;napoli:2,4;narrated:3,6;narration:3,5;narrative:3,5;narrator:3,5;narrow:3;narrowly:3,6;nasal:2;nashville:4;nassau:3;nasty:3;natal:2;natalie:3,4;nathan:2;nathaniel:2,6;nation:2;nationality:2,6,8,9;nationwide:2,6;native:2;nature:2;naughty:5;nausea:3,5;nautical:3,5;naval:2;navigate:3,4;navigating:3,4,7;navigation:3,4,6;navigator:3,4,6;navy:2;nazi:2;nearby:4;nearly:4;neatly:4;nebraska:2,6;necessarily:3,5,8,9;necessary:3,5,8;necessity:2,5,7;necklace:4;needle:3;needles:3;needless:4;needy:4;negative:3,4;negatively:3,4,8;negativity:3,4,7,8;neglect:2;negligence:3,5;negligent:3,5;negligible:3,5,7;negotiate:2,4,6;negotiation:2,4,6,7;negro:3;neighbor:5;neighborhood:5,8;neighbour:5;neighbourhood:5,9;neighbouring:5,9;neit"+
  "her:3;nelson:3;nemesis:3,4;neon:2;nepal:2;nephew:4;neptune:3;nero:2;nervous:4;nested:4;netherlands:4,6;network:3;neural:3;neutral:3;neutrality:3,7,8;neutron:3;nevada:2,5;never:3;nevertheless:3,5,8;neville:3;newark:3;newborn:3;newcastle:3,6;newcomer:3,6;newfoundland:3,8;newly:3;newman:3;newport:3;newsletter:4,7;newspaper:4,6;newton:3;nexus:3;nicaragua:3,4,6;nicely:4;nicer:3;nicest:3;nicholson:4,6;nickel:4;nickname:4;nicknamed:4;nicky:4;nicola:2,4;nicolas:2,4;nicole:2;nicotine:3,4;nielsen:4;nigel:2;niger:2;nigeria:2,4,6;nigger:3;nightclub:5;nightingale:5,7;nightlife:5;nightly:5;nightmare:5;nike:2;nikon:2;nina:2;nineteen:4;nineteenth:4;ninety:4;nipple:3;nirvana:3,5;nissan:3;nitrogen:2,5;nixon:3;noah:2;nobel:2;nobility:2,5,6;noble:2;nobody:2,5;nodded:3;noel:2;noisy:4;nolan:2;nominal:3,4;nominate:3,4;nominated:3,4,7;nomination:3,4,6;nominee:3,4;nonetheless:4,7;nonprofit:3,7;nonsense:3;nonstop"+
  ":3;noodle:3;nora:2;nordic:3;norfolk:3;norma:3;normal:3;norman:3;normandy:3,6;norris:3;northampton:5,8;northeast:5;northeastern:5,9;northern:5;northwest:5;northwestern:5,9;norton:3;norway:3;norwegian:3,5;norwich:3;nostalgia:3,6;nostalgic:3,6;notable:2,4;notably:2,4;notation:2,4;notebook:4;noted:3;noteworthy:4,7;nothing:4;notice:2;noticeable:2,6,7;noticed:2;noticing:2,5;notification:2,4,6,8;notified:2,4;notify:2,4;noting:3;notion:2;notions:2;notorious:2,4,6;notoriously:2,4,6,9;nottingham:3,7;notwithstanding:3,7,12;nova:2;novel:3;novelist:3,5;novels:3;novelty:3,5;november:2,5;novice:3;nowadays:3,4;nowhere:2;nuclear:2,5;nucleus:2,5;nudist:3;nudity:2,4;nuisance:3;number:3;numbers:3;numeric:2,5;numerical:2,5,6;numerous:2,5;nurture:3;nutrient:2,5;nutrition:2,5;nutshell:3;nylon:2;oakland:3;oasis:1,2;oatmeal:3;obedience:1,3,5;obese:1;obesity:1,4,5;obey:1;obituaries:1,4,5,7;obituary:1,4,5,7;object"+
  ":2;objection:2,5;objective:2,5;obligation:2,4,6;obligatory:2,5,6,8;obliged:1;oblivion:2,5,6;oblivious:2,5,6;obnoxious:2,5;obscene:2;obscure:2;observation:2,5,7;observatory:2,6,7,9;observe:2;observed:2;observer:2,6;observing:2,6;obsession:2,5;obsessive:2,5;obsolete:2,4;obstacle:2,5;obstruction:2,7;obtain:2;obvious:2,4;obviously:2,4,7;occasion:2,4;occasional:2,4,8;occasionally:2,4,8,10;occasions:2,4;occult:2;occupancy:2,4,7;occupation:2,4,6;occupational:2,4,6,10;occupy:2,4;occur:2;occurred:2;occurrence:2,5;occurring:2,5;ocean:1;oceanic:1,3,5;october:2,4;octopus:2,4;oddly:3;odor:1;odyssey:2,4;offend:2;offender:2,6;offense:2;offensive:2,5;offer:2;office:2;officer:2,5;official:2,4;officially:2,4,8;offset:3;offshore:3;offspring:3;often:2;oily:3;okay:1;oklahoma:2,4,6;older:3;oldest:3;olga:2;olive:2;oliver:2,3;olives:2;olivia:1,4,5;olivier:1,4,5;ollie:2;olympian:1,4,6;olympic:1,4;olympus:1,4;oma"+
  "ha:1,3;oman:1;omar:1;omega:1,3;ominous:2,3;omission:1,4;omitted:1,4;oncology:2,5,6;oneself:3;ongoing:2,4;onion:2;onions:2;online:2;only:2;onset:2;onstage:2;ontario:2,5,6;onto:2;onward:2;onwards:2;opaque:1;open:1;opener:1,4;opening:1,4;operate:2,4;operation:2,4,5;operational:2,4,5,9;operative:2,4,5;operator:2,4,5;opinion:1,4;opium:1,3;opponent:2,4;opportunity:2,5,7,9;oppose:2;opposite:2,4;opposition:2,4,6;oppression:2,6;oppressive:2,6;optic:2;optical:2,4;optics:2;optimal:2,4;optimistic:2,4,7;optimization:2,4,6,8;optimize:2,4;optimized:2,4;optimum:2,4;option:2;optional:2,6;oracle:2,3;oral:1;orange:2;orbit:2;orbital:2,5;orchard:2;orchestra:2,6;orchid:2;ordeal:2;order:2;orderly:2,5;ordinance:2,4;ordinary:2,4,7;ordination:2,4,6;ordnance:3;oregon:2,3;organ:2;organic:2,5;organisation:2,5,6,8;organise:2,5;organization:2,5,6,8;organizational:2,5,6,8,12;organize:2,5;organized:2,5;organizer:2,5,7;o"+
  "rganizing:2,5,7;orient:1,3;oriental:1,3,5;orientation:1,3,5,7;origin:2,3;original:1,4,5;originality:1,4,5,8,9;originate:1,4,5;originated:1,4,5,8;originating:1,4,5,8;orion:1,3;orlando:2,5;ornament:2,4;ornamental:2,4,7;orphan:2;orphanage:2,6;orthodox:2,5;osaka:1,3;osborne:2;oscar:2;oslo:2;ostensibly:2,5,7;oswald:2;other:3;otherwise:3,5;otis:1;ottawa:2,4;otter:2;otto:2;ottoman:2,4;ourselves:3;outbreak:3;outcome:3;outdated:3,6;outdoor:3;outdoors:3;outer:3;outfit:3;outgoing:3,5;outing:3;outlaw:3;outlet:3;outline:3;outlined:3;outlining:3,6;outlook:3;outpatient:3,5;outpost:3;output:3;outrage:3;outraged:3;outrageous:3,5;outreach:3;outright:3;outset:3;outside:3;outsider:3,6;outskirts:3;outspoken:3,6;outstanding:3,8;outward:3;oval:1;ovarian:1,4,5;ovation:1,3;oven:2;over:1;overall:1,4;overboard:1,4;overcome:1,4;overcoming:1,4,7;overdose:1,4;overdue:1,4;overflow:1,4;overhaul:1,4;overhead:1,4;overhea"+
  "rd:1,4;overlap:1,4;overlapping:1,4,7;overload:1,4;overlook:1,4;overly:1,4;overnight:1,4;overrated:1,4,7;override:1,4;overrun:1,4;overseas:1,4;oversee:1,4;overseeing:1,4,7;oversight:1,4;oversized:1,4;oversleep:1,4;overt:1;overtake:1,4;overthrow:1,4;overtime:1,4;overview:1,4;overweight:1,4;overwhelming:1,4,9;overwhelmingly:1,4,9,12;owen:2;owens:2;owing:2;owner:3;ownership:3,5;oxford:2;oxidation:2,3,5;oxide:2;oxygen:2,3;oyster:3;ozone:1;pablo:2;pacific:2,5;pacing:3;package:4;packaged:4;packaging:4,6;packet:4;packing:4;paddle:3;paddy:3;pagan:2;pageant:3;painful:4;painfully:4,7;painted:5;painter:5;painting:5;paisley:4;pajamas:2,5;pakistan:2,4;palace:3;palate:3;palestine:3,5;palestinian:3,5,8,9;palette:3;palmer:4;pamela:3,4;pamphlet:3;panama:3,4;pancake:3;pancreatic:3,6,8;panda:3;pandemic:3,6;pandora:3,5;panel:3;panic:3;panorama:3,4,7;panther:3;panties:4;papa:2;papal:2;paper:2;paperback:2,5;pa"+
  "perwork:2,5;papua:3,4;para:2;parachute:3,4;parade:2;paradigm:3,4;paradise:3,4;paradox:3,4;paragraph:3,4;paraguay:3,4;parallel:3,5;paralysis:2,5,6;parameter:2,5,6;paramount:3,4;paranoia:3,4,7;paranoid:3,4;paranormal:3,4,7;parasite:3,4;parcel:3;pardon:3;parent:3;parental:2,5;parenthood:3,6;paris:3;parish:3;parity:3,4;parker:3;parking:4;parkway:4;parliament:3,6;parliamentary:3,6,9,11;parlor:3;parody:3,4;parole:2;parrot:3;parry:3;parsons:3;parted:4;partial:3;participant:3,6,7;participate:3,6,7;participated:3,6,7,10;participating:3,6,7,10;participation:3,6,7,9;particle:3,5;particular:3,6,7;particularly:3,6,7,10;parting:4;partisan:3,5;partition:3,5;partly:4;partner:4;partners:4;partnership:4,7;party:3;partying:3,5;pasadena:3,4,6;pascal:3;passage:3;passenger:3,6;passing:4;passion:3;passionate:3,7;passionately:3,7,10;passive:3;passport:4;password:4;pasta:3;pastor:3;pastoral:3,5;pastry:3;pasture:"+
  "3;patent:3;paterson:3,5;pathetic:2,6;pathological:4,5,8,9;pathology:2,6,7;pathway:4;patience:2;patient:2;patiently:2,7;patio:2,4;patriarch:2,5;patricia:2,5;patrick:3;patriot:2,5;patriotic:2,5,7;patrol:2;patron:2;patronage:3,6;pattern:3;patterson:3,6;patton:3;patty:3;paula:3;pauline:4;pavement:4;pavilion:2,5;paving:3;payable:3,4;paycheck:3;payday:3;paying:3;payload:3;payment:3;payroll:3;peabody:3,6;peaceful:5;peacefully:5,8;peacock:3;peanut:3;peanuts:3;pearson:4;peasant:4;pebble:3;peculiar:2,4;pedal:3;pedestal:3,5;pedestrian:2,5,8;pediatric:2,4,6;pediatrics:2,4,6;pedigree:3,4;pedro:2;peeing:3;peggy:3;pelvic:3;penal:2;penalty:3,5;pencil:3;pendant:3;pending:4;penelope:2,5,6;penetrate:3,4;penetrating:3,4,8;penetration:3,4,7;penguin:3;peninsula:3,5,7;penis:2;pennies:3;penny:3;pension:3;pentagon:3,5;penthouse:4;people:3;pepper:3;peptide:3;perceive:3;percent:3;percentage:3,7;perception:3,6;perc"+
  "ussion:3,6;percy:3;perennial:3,5,7;perfect:3;perfection:3,6;perfectly:3,7;perform:3;performance:3,6;performer:3,7;performing:3,7;perfume:3;perhaps:3;peril:3;perimeter:2,5,6;period:2,4;periodic:3,4,6;periphery:2,6,8;perish:3;perished:3;perjury:3,6;perkins:3;permanent:3,5;permanently:3,5,9;permission:3,6;permit:3;perpendicular:3,6,9,10;perpetrator:3,5,8;perpetual:3,6,7;perry:3;persecuted:3,5,8;persecution:3,5,7;perseverance:3,5,8;persia:3;persian:3;persist:3;persistence:3,6;persistent:3,7;person:3;persona:3,5;personal:3,6;personality:3,6,8,9;personnel:3,6;perspective:3,7;persuade:3;persuasion:3,6;persuasive:3,6;pertinent:3,5;peru:2;pervasive:3,5;pervert:3;peter:2;peters:2;petersburg:2,6;peterson:2,5;petite:2;petition:2,4;petrol:3;petroleum:2,5,7;petty:3;peyton:3;phantom:4;pharaoh:4;pharmaceutical:4,6,9,11;pharmacist:4,6;pharmacology:4,6,9,10;pharmacy:4,6;phenomena:3,6,7;phenomenal:3,6,7;ph"+
  "enomenon:3,6,7;philadelphia:4,5,8,11;philanthropy:3,6,10;philip:4;philippines:4,6;philips:4;phillip:4;phillips:4;philly:4;philosopher:3,6,7;philosophical:4,5,9,10;philosophy:3,6,7;phoebe:4;phoenix:4;phony:3;phosphate:4;photo:3;photograph:3,5;photographer:3,6,8;photographic:3,5,10;photography:3,6,8;photon:3;phyllis:4;physical:4,5;physician:3,5;physicist:4,5;physics:4;physiological:4,5,6,9,10;physiology:4,5,7,8;physique:3;pianist:2,4;picasso:2,5;pickle:4;picky:4;picnic:3;picture:3;pictured:3;picturesque:3,6;piercing:5;pigeon:2;piggy:3;pigment:3;pilgrim:3;pilgrimage:3,7;pilgrims:3;piling:3;pillar:3;pillow:3;pilot:2;pineapple:4,6;pinky:4;pinnacle:3,5;pinpoint:3;pioneer:2,3;pious:2;pipeline:4;piper:3;piping:3;piracy:2,4;pirate:2;pissing:4;pistol:3;piston:3;pitcher:5;pitching:5;pittsburgh:5;pity:3;pivot:3;pivotal:3,5;pixel:3;pizza:3;placebo:3,5;placement:5;placing:4;plainly:5;plaintiff:5;plane"+
  "t:4;planetary:4,5,8;planning:4;plantation:4,6;plasma:4;plaster:4;plastic:4;plastics:4;plateau:4;plated:4;platform:4;plato:3;platoon:3;plausible:4,6;playback:4;playbook:4;playboy:4;player:4;playful:4;playground:4;playwright:4;plaza:3;pleaded:5;pleading:5;pleasant:5;pleasing:5;pleasure:5;plentiful:4,6;plenty:4;plumber:5;plumbing:5;plural:3;plurality:3,6,7;pluto:3;plymouth:4;plywood:3;pneumonia:4,6;pocket:4;podium:2,4;poem:2;poet:2;poetic:2,4;poetry:2,4;pointed:5;pointer:5;pointers:5;pointing:5;pointless:5;poison:3;poisoning:3,6;poisonous:3,6;poker:3;poking:3;poland:2;polar:2;polarized:2,5;police:2;policeman:2,6;policy:3,4;polish:3;polished:3;polite:2;politely:2,6;political:2,5,6;politician:3,4,6;politics:3,4;pollen:3;polluted:3,6;pollution:3,5;polo:2;poly:3;polyester:3,4,6;polymer:3,4;polyphonic:3,4,8;ponder:3;pontiac:3,5;pony:2;poorly:4;popcorn:3;poppy:3;populace:3,4;popular:3,4;popularit"+
  "y:3,4,7,8;population:3,4,6;populist:3,4;populous:3,4;pornography:3,6,8;porous:2;portable:4,5;portal:3;porter:3;portfolio:4,6,8;portion:3;portland:4;portrait:3;portray:3;portrayal:3,7;portsmouth:5;portugal:3,5;portuguese:3,5;posing:3;position:2,4;positive:3,4;positively:3,4,8;possess:3;possessed:3;possession:3,6;possibility:3,5,8,9;possible:3,5;possibly:3,5;postage:4;postal:4;postcard:4;poster:4;posting:4;postpone:4;postponed:4;posture:3;potassium:2,5,7;potato:2,4;potent:2;potential:2,5;potion:2;potomac:2,4;potter:3;pottery:3,6;poultry:4;poverty:3,5;powder:3;powell:3;power:3;powered:3;powerful:3,5;powerhouse:3,5;powerless:3,5;practical:4,6;practice:4;practiced:4;practicing:4,7;practise:4;practised:4;pradesh:3;pragmatic:4,7;prairie:4;praising:5;preacher:6;precaution:3,6;preceded:3,6;precedence:4,5;precedent:4,5;preceding:3,6;precinct:3;precious:3;precipitation:3,6,7,9;precise:3;precisely:3"+
  ",7;precision:3,5;precursor:3,6;predator:4,5;predatory:4,5,7;predecessor:4,5,8;predict:3;predictable:3,7,8;prediction:3,6;preface:4;prefer:3;preferred:3;preferring:3,6;prefix:3;pregnancy:4,7;pregnant:4;prehistoric:3,6,9;prejudice:4,5;preliminary:3,6,7,10;prelude:4;premature:4,5;prematurely:3,5,9;premier:4;premiered:3;premiership:4,7;premise:4;premises:4,6;premium:3,5;preparation:4,5,7;prepare:3;prepared:3;preparedness:3,6,8;preparing:3,6;prerequisite:3,6,8;presbyterian:4,6,9,10;preschool:3;prescott:4;prescribe:3;prescribed:3;prescription:3,8;preseason:3,6;presence:4;present:4;presentation:3,6,8;presently:4,7;presents:4;preservation:4,6,8;preserve:3;preserved:3;preserving:3,7;presidency:4,5,8;pressing:5;pressure:4;pressured:4;prestige:4;prestigious:4,7;preston:4;presumably:3,6,7;presume:3;presumed:3;pretend:3;pretended:3,7;pretoria:3,5,7;prettier:4,6;prettiest:4,6;pretty:4;prevail:3;prevai"+
  "ling:3,7;prevalence:4,5;prevalent:4,5;prevent:3;prevention:3,6;preventive:3,6;preview:3;previous:3,5;priceless:5;pricey:5;pricing:4;priesthood:6;primal:3;primarily:3,6,7;primary:3,5;primer:4;primitive:4,5;princess:4;princeton:6;principal:4,6;principle:4,6;printable:5,6;printer:5;printing:5;prior:3;priority:3,5,6;prison:4;pristine:4;privacy:3,5;private:3;privately:3,7;privy:4;probability:4,5,8,9;probable:4,5;probably:4,5;probation:3,5;problem:4;problematic:4,7,9;procedure:3,5;proceed:3;proceeding:3,7;proceeds:3;process:4;procession:3,6;processor:3,6;proclamation:4,6,8;procurement:3,7;produce:3;produced:3;producer:3,6;producing:3,6;product:4;production:3,6;productive:3,6;productivity:3,6,9,10;profession:3,6;professional:3,6,10;professor:3,6;proficiency:3,5,9;proficient:3,5;profile:3;profiling:3,6;profit:4;profitability:4,6,7,10,11;profitable:4,6,7;profound:3;profoundly:3,8;prognosis:4,6;pr"+
  "ogram:3;programme:3;programmed:3;programmer:3,7;programming:3,7;progress:4;progression:3,7;progressive:3,7;progressively:3,7,11;prohibit:3,6;prohibition:3,5,7;project:4;projection:3,6;projector:3,6;proliferation:3,6,8,9;prolific:3,6;prominence:4,5;prominent:4,5;promise:4;promised:4;promising:4,6;promote:3;promoted:3,6;promoter:3,6;promoting:3,6;promotion:3,5;promotional:3,5,9;promptly:6;pronounce:3;pronounced:3;pronunciation:3,6,8,9;propaganda:4,5,8;propagation:4,5,7;propelled:3;propeller:3,6;proper:4;properly:4,6;property:4,6;prophecy:5,6;prophet:5;prophets:5;proportion:3,6;proportional:3,6,10;proposal:3,6;propose:3;proposed:3;proposing:3,6;proposition:4,5,7;proprietary:3,6,7,10;proprietor:3,6,7;propulsion:3,6;prosecute:4,5;prosecuted:4,5,8;prosecuting:4,5,8;prosecution:4,5,7;prosecutor:4,5,7;prospect:4;prospective:3,7;prosper:4;prosperity:4,7,8;prosperous:4,7;prostate:4;prostitute:4,6;"+
  "prostitution:4,6,8;protagonist:3,6,7;protect:3;protecting:3,7;protection:3,6;protective:3,6;protector:3,6;protein:3;protest:3;protestant:4,6;protocol:3,5;proton:3;prototype:3,5;proudly:5;proven:4;provide:3;provided:3,6;providence:4,5;provider:3,6;providing:3,6;province:4;provincial:3,6;provision:3,5;provisional:3,5,9;provocative:3,6,7;provoke:3;provoked:3;provoking:3,6;prowess:4;proximity:4,6,7;proxy:4;prudent:3;prussia:4;pseudo:4;psyche:3;psychedelic:5,6,9;psychiatric:3,6,8;psychiatrist:3,6,7;psychiatry:3,6,7;psychic:3;psycho:3;psychological:3,6,9,10;psychologist:3,7,8;psychology:3,7,8;psychopath:3,6;psychotic:3,7;puberty:2,5;public:3;publication:3,5,7;publicity:3,6,7;publicly:3,6;publish:3;publisher:3,7;publishing:3,7;pudding:3;pulitzer:2,6;pulmonary:3,5,8;pumping:4;pumpkin:4;punctual:4,6;punctuation:4,6,7;punish:3;punishable:3,6,7;punishment:3,6;punitive:2,4;punjab:3;pupil:2;puppet:3;"+
  "puppy:3;purchase:3;purchaser:3,7;purely:4;purity:2,4;purple:3;purpose:3;purposely:3,7;pursuant:3,5;pursue:3;pursued:3;pursuing:3,5;pursuit:3;pushing:4;pussy:4;putnam:3;putting:3;puzzle:3;pyramid:3,4;python:2;qatar:2;qualification:4,5,7,9;qualified:4,5;qualifier:4,5,7;qualify:4,5;qualifying:4,5,7;qualitative:4,5,7;quality:4,5;quantitative:4,6,8;quantity:4,6;quantum:4;quarantine:4,6;quarrel:4;quarry:4;quarter:4;quarterback:4,7;quarterly:4,7;quarters:4;quartet:4;quebec:3;queensland:6;quentin:4;query:3;question:4;questionable:4,8,9;questioning:4,8;questionnaire:4,8;quicker:5;quickly:5;quiet:3;quieter:3,5;quietly:3,5;quincy:4;quirky:5;quizzes:4;quota:3;quotation:3,5;quoted:4;quoting:4;rabbi:3;rabbit:3;racer:3;races:3;rachel:2;racial:2;racially:2,6;racing:3;racist:3;racket:4;radar:2;radial:2,4;radiation:2,4,5;radiator:2,4,5;radical:3,4;radio:2,4;radioactive:2,4,5,7;radios:2,4;radius:2,4;rafael"+
  ":3,4;raging:3;rahman:3;raider:4;railroad:4;railway:4;rainbow:4;rainfall:4;rainforest:4,7;rainy:4;raising:4;raleigh:2;rally:3;ramon:2;rampage:3;rampant:3;ramsay:3;ramsey:3;randolph:3;random:3;randomly:3,6;randy:4;ranger:4;ranging:4;ranking:4;ransom:3;rapid:3;rapidly:3,5;rapids:3;raping:3;rapist:3;rapper:3;rarely:4;rarity:3,4;raspberry:4,7;rated:3;rather:4;ratified:3,4;rating:3;rationale:2,6;ratios:2,4;rattle:3;raven:3;raymond:3;razor:2;react:2;reaction:2,4;reactive:2,4;reactor:2,4;readable:4,5;reader:4;readily:4,5;readiness:4,5;reading:4;ready:4;real:2;realise:2,4;realised:2,4;realistic:2,4,6;reality:2,4,5;realize:2,4;realized:2,4;realizing:2,4,6;really:2,4;reaper:4;reason:3;reasonable:3,6,7;reasonably:3,6,7;reasoned:3;reasoning:3,6;reassure:2,4;rebate:2;rebecca:2,5;rebel:3;rebellion:2,5;rebellious:2,5;rebirth:2;reborn:2;rebound:2;rebuild:2;rebuilding:2,7;recall:2;recap:2;receipt:2;receiv"+
  "e:2;received:2;receiver:2,6;receiving:2,6;recent:2;recently:2,6;reception:2,5;receptive:2,5;receptor:2,5;recess:2;recession:2,5;recharge:2;recipe:3,4;recipient:2,5,6;reckless:4;reckon:4;reclaim:2;recognise:3,5;recognised:3,5;recognition:3,5,7;recognizable:3,5,8,9;recognize:3,5;recognized:3,5;recognizing:3,5,8;recommend:3,5;recommendation:3,5,8,10;reconcile:3,5;reconnaissance:2,5,9;reconsider:2,5,8;reconstruction:2,5,10;record:3;recorder:2,6;recording:2,6;recourse:2;recover:2,5;recovery:2,5;recreate:3,5;recreation:3,5,6;recreational:3,5,6,10;recruit:2;recruitment:2,7;rectangular:3,6,8;rector:3;recycle:2,4;recycling:2,4;reddish:3;redeem:2;redemption:2,6;redesign:2,4;redevelopment:2,4,7,9;redhead:3;reduce:2;reduced:2;reducing:2,5;reduction:2,5;redundancy:2,5,8;redundant:2,5;reelection:2,3,6;refer:2;referee:3,5;referendum:3,5,7;referral:2,5;referred:2;referring:2,5;refinance:2,4;refine:2;ref"+
  "ined:2;refinery:2,5,7;refining:2,5;reflect:2;reflection:2,6;reflective:2,6;reflex:2;reform:2;reformation:3,5,7;reformed:2;refrain:2;refresh:2;refreshing:2,7;refrigerator:2,6,8,9;refuge:3;refugee:3,4;refund:2;refusal:2,5;refuse:3;refused:2;refusing:2,5;regain:2;regal:2;regard:2;regarding:2,6;regardless:2,6;regeneration:2,5,7,8;regent:2;reggae:3;reggie:3;regime:2;regimen:3,4;regiment:3,4;regina:2,4;region:2;regional:2,6;register:3,5;registered:3,5;registrar:3,5;registration:3,5,8;registry:3,5;regression:2,6;regret:2;regular:3,4;regularly:3,4,7;regulate:3,4;regulated:3,4,7;regulating:3,4,7;regulation:3,4,6;regulator:3,4,6;rehabilitation:2,4,7,8,10;rehearsal:2,7;reindeer:4;reinforce:2,4;reinforcement:2,4,9;reinstated:2,4,8;reject:2;rejection:2,5;rejoice:2;relapse:2;relate:2;related:2,5;relating:2,5;relation:2,4;relations:2,4;relationship:2,4,8;relative:3,4;relativity:3,4,7,8;relax:2;relaxati"+
  "on:2,5,6;relay:2;release:2;released:2;releasing:2,6;relegated:3,4,7;relentless:2,6;relevance:3,4;relevant:3,4;reliable:2,4,5;reliance:2,4;reliant:2,4;relic:3;relied:2;relief:2;relieve:2;relieved:2;religion:2,4;religious:2,4;relish:3;reload:2;relocate:2,4;relocated:2,4,7;relocation:2,4,6;reluctance:2,5;reluctant:2,5;reluctantly:2,5,9;rely:2;relying:2,4;remain:2;remainder:2,6;remains:2;remake:2;remark:2;remarkable:2,6,7;rematch:2;remedy:3,4;remember:2,5;remembrance:2,5;remind:2;reminder:2,6;reminiscent:3,4,7;remnant:3;remorse:2;remote:2;remotely:2,6;removable:2,5,6;removal:2,5;remove:2;removed:2;removing:2,5;renaissance:3,6;renal:2;renamed:2;renault:2;render:4;rendering:3,6;rendezvous:3,6;rendition:3,5;renew:2;renewal:2,5;reno:2;renovated:3,4,7;renovation:3,4,6;renowned:2;rental:4;reopen:2,3;reorganization:2,4,7,8,10;repair:2;repay:2;repayment:2,5;repeal:2;repeat:2;repeated:2,6;repeatedly:"+
  "2,6,8;repent:2;repertoire:3,5;repetition:3,4,6;repetitive:2,5,6;replace:2;replaced:2;replacement:2,7;replacing:2,6;replay:2;replica:3,5;replicate:3,5;replication:3,5,7;reply:2;report:2;reportedly:2,6,8;reporter:2,6;repository:2,5,6,9;repost:2;represent:3,5;representation:3,5,8,10;representative:3,5,9,10;repression:2,6;reprint:2;reproduce:2,5;reproduced:2,5;reproduction:2,5,8;reproductive:2,5,8;republic:2,5;republican:2,5,7;reputable:3,4,6;reputation:3,4,6;request:2;require:2;requirement:2,7;reschedule:2,7;rescue:3;rescued:3;rescuing:3,5;research:2;researcher:2,8;reseller:2,6;resemblance:2,5;resemble:2,5;resent:2;resentment:2,6;reservation:3,5,7;reserve:2;reserved:2;reservoir:3,5;reset:2;reside:2;resided:2,5;residence:3,4;residency:3,4,7;resident:3,4;residential:3,4,7;residing:2,5;residual:2,5,6;residue:3,4;resign:2;resignation:3,5,7;resigned:2;resilient:2,5;resin:3;resist:2;resistance:2,"+
  "6;resistant:2,6;resolution:3,4,6;resolve:2;resolved:2;resolving:2,6;resonance:3,4;resort:2;resource:2;respect:2;respectable:2,7,8;respectful:2,7;respectfully:2,7,10;respecting:2,7;respective:2,6;respectively:2,6,10;respiratory:3,5,7,9;respond:2;respondent:2,7;response:2;responsibility:2,6,8,11,12;responsible:2,6,8;responsive:2,6;restart:2;restaurant:3,6;resting:4;restless:4;restoration:3,5,7;restore:2;restored:2;restoring:2,6;restraint:2;restrict:2;restricted:2,8;restriction:2,7;restrictive:2,7;restructuring:2,7,10;result:2;resumed:2;resurgence:2,5;resurrection:3,5,8;retail:2;retailer:2,6;retain:2;retaliation:2,5,6,7;retard:2;retarded:2,6;retention:2,5;rethink:2;retina:3,4;retreat:2;retribution:3,5,7;retrieval:2,7;retrieve:2;retrieved:2;retro:3;retrospect:3,5;retrospective:3,5,9;return:2;reunion:2,4;reunite:2,3;reunited:2,3,6;reuse:2;reveal:2;revelation:3,4,6;revenge:2;revenue:3,4;revere"+
  "d:2;reversal:2,5;reverse:2;reversible:2,6,7;revert:2;review:2;revise:2;revised:2;revision:2,4;revisit:2,5;revival:2,5;revive:2;revived:2;revoked:2;revolt:2;revolution:3,4,6;revolutionary:3,4,6,10,12;revolver:2,6;revolving:2,6;reward:2;rewarding:2,6;rewrite:2;reynolds:4;rhetoric:4,5;rhetorical:3,6,7;rhino:3;rhythmic:5;ribbon:3;ricardo:2,5;richard:4;richards:4;richardson:4,7;riches:4;richie:4;richmond:4;ricky:4;ridden:3;riddle:3;rider:3;ridicule:3,4;ridiculous:2,5,6;ridiculously:2,5,6,10;riding:3;ridley:3;rifle:2;rigging:3;righteous:5;righteousness:5,9;rightful:5;rightly:5;rigid:3;rigorous:3,5;riley:2;ringing:4;rio:2;riot:2;ripping:3;ripple:3;risen:3;rising:3;risky:4;rita:3;ritual:3,4;rival:2;rivalry:2,5;river:3;rivera:2,4;rivers:3;riverside:3,5;roadway:4;roaring:4;roasting:5;robber:3;robbery:3,6;robbing:3;robbins:3;robert:3;roberto:2,5;robertson:3,6;robin:3;robinson:3,5;robot:2;robust:2;r"+
  "ochester:4,6;rockefeller:4,5,8;rocker:4;rocket:4;rockies:4;rocky:4;rodeo:2,4;rodgers:4;rodney:3;roger:3;rogers:3;roland:2;roller:4;rolling:4;roma:2;roman:2;romance:2;romanian:2,4,6;romans:2;romantic:2,5;romeo:2,4;romero:2,4;romney:3;ronnie:3;rookie:4;roommate:4;roosevelt:3,5;rooster:5;rooted:4;rory:2;rosa:2;rosemary:4,7;rosenberg:2,5;rosie:2;roster:3;rotary:2,4;rotate:2;rotation:2,4;rotor:2;rotten:3;rotting:3;roughly:5;roulette:3;roundabout:5,6;rounded:5;rounder:5;rounding:5;roundup:5;routed:4;router:4;routine:3;routinely:3,7;routing:4;rover:3;rowan:3;royal:3;royale:3;royalty:3,5;rubber:3;rubbing:3;rubbish:3;rubble:3;ruby:2;rudolph:2;rudy:2;rufus:2;rugby:3;rugged:3;ruin:2;ruler:3;ruling:3;rumble:3;rumor:2;rumour:2;runner:3;running:3;runoff:3;runway:3;rupert:2;rural:2;rushing:4;russell:3;russia:3;russian:3;rustic:3;rusty:4;rutherford:4,6;ruthless:4;ryder:2;sabbath:3;sabotage:3,4;sacrament"+
  "o:3,5,8;sacred:2;sacrifice:3,5;saddle:3;sadly:3;sadness:3;safari:2,4;safeguard:4;safely:4;safety:4;saga:2;sahara:2,5;saharan:2,5;sailing:4;sailor:4;salad:3;salary:3,4;salem:2;salesman:5;saline:2;salisbury:5,8;saliva:2,4;sally:3;salmon:4;salon:2;saloon:2;salty:4;salute:2;salvador:3,5;salvage:3;salvation:3,5;samantha:2,5;samba:3;sammy:3;samoa:2,4;sample:3;sampling:3;samson:3;samurai:3,4;sanction:4;sanctuary:4,6,8;sandra:3;sandstone:4;sandwich:4;sandy:4;sanitary:3,4,7;sanitation:3,4,6;sanity:3,4;sanskrit:3;santa:3;santiago:3,5,6;santos:3;sara:3;sarah:3;sarcastic:3,6;sasha:2;saskatchewan:3,8,9;satan:2;satanic:2,5;satellite:3,5;satin:3;satirical:2,5,6;satisfaction:3,5,8;satisfied:3,5;satisfy:3,5;satisfying:3,5,7;saturated:3,4,7;saturation:3,4,6;saturday:3,5;saturdays:3,5;saturn:3;sausage:3;savage:3;savannah:2,5;saver:3;saving:3;savior:3;savvy:3;sawyer:3;saxon:3;saying:3;scaling:4;scandal:4;sc"+
  "andinavian:4,6,8,10;scanner:4;scanning:4;scarcely:6;scarcity:4,6;scarlet:4;scary:4;scatter:4;scattering:4,7;scenario:3,6,7;scenarios:3,6,7;scenery:4,5;scenic:3;schedule:5;schema:4;schizophrenia:5,6,10,12;schneider:6;scholar:5;scholarship:5,7;schooling:6;science:3;scientology:3,5,8,9;scissors:4;sclerosis:4,6;scooter:5;scoring:4;scorpion:4,6;scotia:3;scotland:4;scottish:4;scouting:5;scramble:5;scraping:5;scratches:7;screening:6;screenings:6;screenplay:6;scripture:5;scrutiny:4,6;scuba:3;sculptor:5;sculpture:5;seafood:3;seamless:4;searching:6;seaside:3;season:3;seasonal:3,6;seating:4;seattle:2,4;sebastian:2,5;second:3;secondary:3,6,8;secondly:3,6;secrecy:2,5;secret:2;secretariat:3,5,8,9;secretary:3,5,8;secretly:2,6;section:3;sectional:3,7;sector:3;secular:3,4;secure:2;securely:2,6;security:2,4,6;sedan:2;sediment:3,4;seeing:3;seeker:4;seeking:4;seeming:4;seemingly:4,7;segment:3;segregated:3,5"+
  ",8;segregation:3,5,7;seismic:4;seizing:4;seizure:3;seldom:3;select:2;selection:2,5;selective:2,5;selectively:2,5,9;selfish:4;selfless:4;seller:4;sellers:3;selling:4;semantic:2,5;semantics:2,5;semen:2;semester:2,5;semi:3;semiconductor:3,4,7,10;seminar:3,4;seminary:3,4,7;semitic:2,5;senate:3;senator:3,4;sender:4;sending:4;senegal:3,4;senior:3;sensation:3,5;sensational:3,5,9;senseless:5;sensible:3,5;sensing:4;sensitive:3,5;sensitivity:3,5,8,9;sensor:3;sensory:3,5;sensual:3,5;sentence:3;sentenced:3;sentencing:3,7;sentiment:3,5;sentimental:3,5,9;sentinel:3,5;separate:3,4;separated:3,4,7;separately:3,4,8;separates:3,4;separating:3,4,7;separation:3,4,6;september:3,6;sequel:2;sequence:2;sequential:2,6;serbia:3,5;serbian:3,5;serena:2,4;serenity:2,5,6;sergeant:3;serial:2,4;series:2;serious:2,4;seriously:2,4,7;seriousness:2,4,7;sermon:3;serpent:3;serum:2;servant:4;server:4;service:4;services:3,6;se"+
  "rvicing:4,6;serving:4;sesame:3,4;session:3;sessions:3;setting:3;settle:3;settlement:3,6;setup:3;seven:3;seventeen:3,5;seventeenth:3,5;seventh:3;seventy:3,5;severe:2;severely:2,6;severity:2,5,6;sewage:3;sewer:3;sewing:3;sexist:3;sexual:3,4;sexuality:3,4,6,7;sexy:3;seymour:3;shading:4;shadow:4;shady:4;shaken:4;shakespeare:5;shaking:4;shaky:4;shallow:4;shameful:5;shameless:5;shaming:4;shampoo:4;shanghai:5;shannon:4;shaping:4;shapiro:3,5;shareholder:5,9;sharia:3,5;sharif:3;sharon:4;sharply:5;shaving:4;shedding:4;sheffield:4;sheila:4;shelby:4;shelley:4;shelly:5;shelter:4;shelton:4;shepard:4;shepherd:4;sheridan:4,5;sheriff:4;sherlock:4;sherman:4;sherry:4;sherwood:4;shining:4;shiny:4;shipment:4;shipping:4;shirley:4;shitting:4;shitty:4;shiva:3;shocking:5;shooter:5;shopper:4;shopping:4;shoreline:5;shortage:5;shortcut:5;shorten:5;shortly:5;shotgun:4;shoulder:5;shovel:4;showcase:4;showdown:4;shower"+
  ":4;showers:4;showing:4;shredded:5;shrinking:6;shuffle:4;shutdown:4;shutter:4;shuttle:4;siberia:2,4,6;siberian:2,4,6;sibling:3;sicily:3,4;sickness:4;sided:3;sideline:4;sidelines:4;sidewalk:4;sideways:4;siding:3;sidney:3;siemens:3;sierra:2,4;sighted:5;sightseeing:5,8;sigma:3;signal:3;signaling:3,6;signalling:3,6;signature:3,5;significance:3,6,7;significant:3,6,7;silence:2;silenced:2;silent:2;silently:2,6;silhouette:3,6;silicon:3,4;silicone:3,4;silly:3;silva:3;silver:3;similar:3,4;similarity:3,4,7,8;similarly:3,4,7;simon:2;simple:3;simplicity:3,7,8;simplified:3,6;simplify:3,6;simplistic:3,7;simply:4;simulate:3,4;simulated:3,4,7;simulation:3,4,6;simulator:3,4,6;simultaneous:3,5,7,9;simultaneously:2,5,7,9,12;sinai:2;sincere:3;sincerely:3,7;sincerity:3,6,7;sinclair:3;sinful:3;singapore:3,5;singer:4;singing:4;single:3;singles:3;singular:3,5;sinister:3,5;sinking:4;sinner:3;sipping:3;siren:2;sist"+
  "er:3;sitcom:3;sitting:3;situated:3,4,6;situation:3,4,5;sixteen:3;sixteenth:3;sixty:3;sizable:3,4;skater:4;skating:4;skeleton:4,5;skeptical:4,6;skiing:3;skinner:4;skinny:4;skipper:4;skipping:4;skyline:3;slamming:4;slander:4;slapping:4;slated:4;slater:4;slaughter:6;slavery:4,6;sleeper:5;sleeping:5;sleepy:5;slender:4;sliding:4;slightly:6;slogan:3;sloppy:4;slovak:3;slovakia:3,6,7;slovenia:3,5,7;slowly:4;smashing:5;smelling:5;smelly:5;smiling:4;smoker:4;smoking:4;smoky:4;smoother:6;smoothly:6;snapping:4;snapshot:4;sneakers:5;sneaking:5;sneaky:5;sniper:4;snowy:4;soaring:4;sobbing:3;sober:2;soccer:3;social:2;socialist:2,6;societal:2,4,5;society:2,4,5;socioeconomic:2,4,5,7,8,11;sociology:2,4,6,7;socket:4;soda:2;sodium:2,4;sofa:2;sofia:2,4;softball:4;soften:3;softly:4;software:4;soho:2;solar:2;soldier:3;solemn:3;solicitor:2,5,6;solid:3;solidarity:3,4,7,8;solitary:3,4,7;solitude:3,4;solo:2;solomon"+
  ":3,4;soluble:3,4;solution:2,4;solvent:3;solving:4;soma:2;somali:2,4;somebody:4,7;someday:4;somehow:4;someone:4;somerset:3,5;something:4;sometime:4;sometimes:4;somewhat:4;somewhere:4;sonar:2;songwriter:4,8;sonia:2;sonic:3;sonny:3;sooner:4;soothing:5;sophia:2,5;sophie:2;sophisticated:2,6,8,11;soprano:2,6;sorrow:3;sorry:3;sounding:5;soundtrack:5;southampton:5,8;southeast:5;southeastern:5,9;southern:5;southwest:5;southwestern:5,9;souvenir:3,5;soviet:2,4;soviets:2,4;spacecraft:5;spaceship:5;spacing:4;spacious:3;spaghetti:3,7;spanish:4;spanking:5;spanning:4;sparkle:4;sparrow:4;spartan:4;spatial:3;speaker:5;speaking:5;special:3;specialist:3,7;specialization:3,7,8,10;specialized:3,7;specializing:3,7,9;specialty:3,7;species:3;specific:3,6;specification:4,5,7,9;specified:4,5;specify:4,5;specimen:4,5;spectacle:4,6;spectacular:4,7,8;spectator:4,6;spectral:4;spectroscopy:4,8,10;spectrum:4;speculate:4"+
  ",5;speculated:4,5,8;speculation:4,5,7;speculative:4,5,7;speeding:5;speedy:5;spelling:5;spencer:4;spending:5;spherical:5,6;spicy:4;spider:3;spilling:5;spinach:4;spinal:3;spinner:4;spinning:4;spiral:4;spirit:4;spirited:4,6;spiritual:4,6,7;spirituality:4,6,7,9,10;spitting:4;splendid:5;splitting:5;spoiler:5;spokane:3;spoken:3;spokesman:6;sponsor:4;spontaneous:4,6,8;spontaneously:4,6,8,11;spooky:5;sporadic:3,6;sporting:5;spotlight:4;spotted:4;spotting:4;springer:6;springfield:6;sprinkle:5;spying:3;squadron:5;squeezing:6;squirrel:5;stabbing:4;stability:3,6,7;stabilization:3,5,7,9;stabilize:3,5;stabilized:3,5;stable:3;stacey:3;stadium:3,5;stadiums:3,5;stafford:4;staging:4;stagnant:4;stainless:5;staircase:5;stalin:3;stalker:5;stamford:4;stamina:4,5;standard:5;standardized:5,8;standing:5;standpoint:5;stanford:4;stanley:4;stanton:4;staple:3;staring:4;starring:4;starter:5;starvation:4,6;starving:5;"+
  "stated:4;statement:5;statesman:6;statewide:5;static:4;stating:4;station:3;stationary:3,7,9;stationery:3,7,9;statistic:3,6;statistical:3,6,8;statistics:3,6;statue:4;stature:4;status:3;statute:4;statutory:4,5,7;staying:4;steadily:5,6;steady:5;stealing:5;steamer:5;stefan:3;stella:4;stellar:4;stephanie:5,6;stephen:3;stephens:3;stephenson:3,7;stepping:4;stereotype:4,5,6;sterile:4;sterling:4;steroid:4;steven:3;stevens:3;stevenson:3,6;steward:4;stewart:4;sticker:5;sticking:5;sticky:5;stigma:4;stimulate:4,5;stimulated:4,5,8;stimulating:4,5,8;stimulation:4,5,7;stimuli:4,5;stimulus:4,5;stirling:4;stirring:4;stockholm:5;stocking:5;stockton:5;stolen:4;stomach:4;stomachache:4,7;stony:4;stopping:4;storage:4;storey:3;storing:4;stormy:5;story:3;storytelling:3,5,9;straightforward:8,11;strangely:7;stranger:6;strategic:4,6;strategy:5,6;strawberry:5,8;streaming:6;strengthen:8;stressful:6;stricken:6;strictly"+
  ":6;striker:5;striking:5;stringent:5;stripper:5;stripping:5;stronghold:6;structural:5,8;structure:5;structured:5;struggle:5;stubborn:4;student:3;studied:4;studies:4;studio:3,5;study:4;studying:4,5;stuffing:5;stumble:4;stunning:4;stupid:3;stupidity:3,6,7;sturdy:4;sturgeon:4;styling:4;stylish:4;stylist:4;stylus:3;subconscious:3,6;subdivision:3,5,7;subdued:3;subject:3;subjective:3,6;sublime:3;submarine:3,5;submerged:3;submission:3,6;submit:3;submitted:3,6;submitting:3,6;subordinate:3,5,7;subpoena:3,6;subscribe:3;subscribed:3;subscriber:3,8;subscription:3,8;subsection:3,6;subsequent:3,5;subsequently:3,5,10;subset:3;subsidiaries:3,6,7,9;subsidiary:3,6,7,9;subsidy:3,5;substance:3;substantial:3,7;substantially:3,7,11;substantive:3,7;substitute:3,6;substituted:3,6,9;substitution:3,6,8;substrate:3;subtle:3;suburb:3;suburban:3,5;subway:3;succeed:3;success:3;successful:3,7;successfully:3,7,10;succes"+
  "sion:3,6;successive:3,6;successor:3,6;sucker:4;sucking:4;suction:3;sudan:2;sudanese:2,4;sudden:3;suddenly:3,6;suffer:3;suffice:3;sufficient:3,5;suffolk:3;suffrage:3;sugar:3;suggest:3;suggestion:3,6;suicidal:2,3,6;suicide:2,3;suing:2;suitable:4,5;suitcase:4;suited:4;sulfur:3;sullivan:3,5;sultan:3;summarized:3,5;summary:3,5;summer:3;summit:3;summon:3;summons:3;sunday:3;sundays:3;sunderland:3,6;sunflower:3,7;sunglasses:3,8;sunlight:3;sunni:3;sunny:3;sunrise:3;sunset:3;sunshine:3;super:2;superb:2;superficial:2,5,7;superhero:2,5,7;superintendent:2,5,7,11;superior:2,4,6;superiority:2,4,6,8,9;superman:2,5;supermarket:2,5,8;supernatural:2,5,8,9;superstar:2,5;supervise:2,5;supervised:2,5;supervising:2,5,8;supervision:2,5,7;supervisor:2,5,7;supper:3;supplement:3,6;supplemental:3,6,9;supplied:3;supplier:3,6;supply:3;supplying:3,6;support:3;supporter:3,7;supporting:3,7;supportive:3,7;suppose:3;suppo"+
  "sed:3;supposedly:3,6,8;suppress:3;suppression:3,7;supremacy:2,6,7;supreme:2;surely:4;surface:3;surfaced:3;surfer:4;surfing:4;surgeon:3;surgery:3,6;surgical:3,5;surname:3;surpass:3;surplus:3;surprise:3;surprised:3;surprising:3,7;surprisingly:3,7,10;surrender:3,6;surrey:3;surrogate:3,5;surround:3;surrounding:3,8;surroundings:3,8;surveillance:3,7;survey:3;surveying:3,6;surveyor:3,6;survival:3,6;survive:3;survived:3;surviving:3,6;survivor:3,5;susan:2;susceptible:3,6,8;sushi:2;suspect:3;suspend:3;suspense:3;suspension:3,6;suspicion:3,5;suspicious:3,5;sussex:3;sustain:3;sustainable:3,7,8;sutherland:4,6;sutton:3;suzanne:2;suzuki:2,4;swallow:4;swapping:4;swaziland:3,5;swearing:5;sweater:5;sweating:5;sweaty:5;sweden:3;swedish:4;sweeping:5;sweetheart:5;sweetie:5;sweetness:5;swelling:5;swiftly:5;swimming:4;swinging:5;switzerland:5,7;swollen:4;sydney:3;syllable:3,5;syllabus:3,5;sylvia:3,5;symbol:3;s"+
  "ymbolic:3,6;symmetry:3,5;sympathetic:3,5,9;sympathy:3,5;symphony:3,6;symposium:3,5,7;symptom:4;synagogue:3,4;syndicate:3,5;syndrome:3;synod:3;synonymous:3,5,6;synopsis:3,5;syntax:3;synthesis:3,6;synthetic:3,7;syracuse:3,4;syria:3,4;syrian:3,4;syrup:3;system:3;systematic:3,6,8;systemic:3,6;table:2;tablet:3;taboo:2;tackle:4;taco:2;tactic:3;tactical:3,5;tactics:3;tagging:3;tahoe:2;tailor:3;tailored:3;taipei:3;taiwan:3;taiwanese:3,6;takeaway:4,5;taken:3;takeoff:4;takeover:4,5;taking:3;talbot:3;talent:3;talented:3,6;tally:3;tamil:3;tammy:3;tampa:3;tandem:3;tangible:3,5;tangled:3;tango:3;tanker:4;tanner:3;tanning:3;tanya:3;taper:3;tapping:3;tara:3;target:3;tariff:3;tasmania:3,5,7;tasted:4;tasting:4;tasty:4;tattoo:3;tattooed:3;tatum:2;tavern:3;taxable:3,4;taxation:3,4;taxi:3;taxis:3;taxpayer:3,6;taylor:3;teacher:5;teaching:5;teammate:4;teamwork:4;tearing:4;teaser:4;teasing:4;teaspoon:3;technica"+
  "l:4,6;technician:4,6;technique:4;technology:4,7,8;teddy:3;tedious:2,4;teenage:4;teenager:4,6;tehran:2;telecommunications:3,4,7,9,11,13;telegram:3,4;telegraph:3,4;telephone:3,4;telephony:2,6,7;telescope:3,4;television:3,4,6;teller:4;telling:4;temper:3;temperature:3,6,7;tempered:3;tempest:3;template:3;temple:3;tempo:3;temporal:3,5;temporarily:3,5,8,9;temporary:3,5,8;temptation:4,6;tempting:5;tenant:3;tendency:3,6;tender:3;tendon:3;tennessee:3,6;tennis:3;tenor:3;tension:3;tentative:3,5;tenure:3;tequila:2,5;teresa:2,4;terminal:3,5;terminate:3,5;terminated:3,5,8;termination:3,5,7;terminology:3,5,8,9;terra:3;terrace:3;terrain:3;terrestrial:3,6,9;terrible:3,5;terribly:3,5;terrific:3,6;terrified:3,5;terrifying:3,5,7;territorial:3,5,7,9;territory:3,5,7;terror:3;terrorist:3,6;terry:3;tesla:3;testament:3,5;testified:3,5;testify:3,5;testimony:3,5,7;testosterone:3,6,9;texas:3;textbook:4;textile:3;tex"+
  "tual:3,5;texture:3;thailand:4;thankful:5;thankfully:5,8;thanksgiving:6,9;thatcher:4;theater:3,4;theatre:3,4;theatrical:3,5,7;thematic:3,6;themselves:4;theodore:3,4;theological:3,4,7,8;theology:3,5,6;theoretical:3,4,7,8;therapeutic:4,5,8;therapist:4,5;therapy:4,5;thereafter:5,7;thereby:5;therefore:5;therein:5;thereof:5;theresa:3,5;thermal:4;thesaurus:3,6;thesis:3;theta:3;thickness:5;thinker:5;thinking:5;thinner:4;thirsty:6;thirteen:4;thirteenth:4;thirty:4;thomas:4;thompson:5;thomson:4;thornton:5;thorough:4;thoroughly:4,8;thoughtful:7;thousand:4;threaten:6;threesome:5;threshold:6;thriller:6;thrilling:6;throttle:5;throughout:7;thumbnail:5;thunder:4;thunderstorm:4,7;thursday:5;thyroid:3;tibet:2;tibetan:2,5;ticket:4;ticking:4;tidal:3;tiffany:3,5;tiger:2;tighten:5;tightly:5;timber:3;timeless:4;timely:4;timer:3;timetable:4,6;timing:3;timothy:3,4;tina:2;tinder:3;tiny:2;tipping:3;tiring:3;tissue:"+
  "3;titan:2;titanic:2,5;titanium:2,4,6;title:2;titled:2;tito:2;titus:2;toaster:5;tobacco:2,5;tobago:2,4;tobias:2,4;toby:2;today:2;toddler:3;together:2,6;toilet:3;token:2;toledo:2,4;tolerance:3,5;tolerant:3,5;tolerate:3,5;tomato:2,4;tommy:3;tomorrow:2,5;toni:2;tonic:3;tonight:2;tony:3;toolbox:4;toothache:5;toothbrush:5;toothpaste:5;topic:3;topical:3,4;topless:3;topping:3;torah:2;torment:3;tornado:3,5;toronto:2,5;torpedo:3,5;torrent:3;torso:3;torture:3;tortured:3;tory:2;total:2;totaled:2;totaling:2,5;totally:2,5;tottenham:3,6;touchdown:5;touching:5;toughness:5;tourist:4;tournament:4,6;tower:3;township:4;toxic:3;toxicity:3,5,6;toxin:3;tracing:4;tracker:5;traction:4;tractor:4;tracy:3;trademark:5;trader:4;tradition:3,5;traditional:3,5,9;traditionally:3,5,9,11;traffic:4;trafficking:4,8;trafford:4;tragedy:4,5;tragic:4;trailer:5;trainee:5;trainer:5;training:5;traitor:4;trajectory:3,6,8;transaction"+
  ":5,7;transcript:4;transcription:4,9;transfer:5;transferred:5;transferring:5,8;transform:5;transformation:5,8,10;transformer:5,9;transient:4;transit:5;transition:4,6;transitional:4,6,10;translate:5;translation:5,7;translator:5,7;transmission:5,8;transmit:5;transmitted:5,8;transmitter:5,8;transmitting:5,8;transparency:5,8,10;transparent:5,8;transplant:5;transport:5;transportation:5,8,10;transported:5,9;transsexual:5,8,9;trapping:4;trauma:4;traumatic:4,7;travel:4;traveled:4;travelled:4;traveller:4,6;traverse:4;treacherous:6,8;treadmill:5;treason:4;treasure:5;treasurer:5,7;treasury:5,7;treatise:4;treatment:5;treaty:4;treble:3;tremendous:3,6;tremendously:3,6,10;trenches:6;trendy:5;trenton:4;trevor:4;triangle:3,5;triangular:3,5,7;tribal:4;tribunal:3,5;tribune:4;tribute:4;tricky:5;trigger:4;trillion:4;trilogy:4,5;trinidad:4,5;trinity:4,5;trio:3;triple:3;tripoli:4,5;tripping:4;tristan:4;triumph:"+
  "3;triumphant:3,5;trivia:4,5;trivial:4,5;trojan:3;trolley:4;trooper:5;trophy:3;tropical:4,5;trouble:4;troubleshooting:4,7,12;troublesome:4,7;trousers:4;trucking:5;trudeau:3;truly:3;truman:3;trumpet:4;trustee:4;trusting:5;trustworthy:5,8;truthful:5;tsunami:3,5;tuberculosis:2,5,7,9;tubing:3;tucker:4;tucson:3;tudor:2;tuesday:4;tuesdays:4;tuition:2,3;tulsa:3;tumble:3;tummy:3;tumor:2;tuna:2;tuner:3;tuning:3;tunisia:2,4;tunnel:3;turbine:3;turbo:3;turbulence:3,5;turbulent:3,5;turin:2;turkey:3;turkish:4;turmoil:3;turnaround:4,5;turner:4;turning:4;turnout:4;turnover:4,5;turquoise:3;turtle:3;tutor:2;tutorial:2,4,6;twentieth:4,6;twenty:4;twilight:3;twitter:4;tying:2;tyler:3;typhoon:2;typical:3,4;typing:3;typo:2;tyranny:3,5;tyrant:2;tyrone:2;ubiquitous:1,4,6;uganda:1,4;ugly:2;ukraine:1;ukrainian:1,6,7;ulster:2;ultimate:2,4;ultimately:2,4,8;ultra:2;ultrasound:2,5;umbrella:2,6;una:1;unable:2,3;unaccept"+
  "able:2,4,7,9;unaffected:2,4,8;unanimous:1,4,5;unanimously:1,4,5,9;unarmed:2;unattractive:2,4,8;unauthorized:2,4,8;unavailable:2,3,7,8;unavoidable:2,3,7,8;unaware:2,3;unbearable:2,6,7;unbeaten:2,6;unbelievable:2,4,8,9;unbiased:2,4;unborn:2;uncanny:2,5;uncertain:2,5;uncertainty:2,5,9;unchanged:2;uncle:2;unclear:2;uncomfortable:2,5,9,10;uncommon:2,5;unconditional:2,5,7,11;unconscious:2,5;unconstitutional:2,5,8,10,14;unconventional:2,5,8,12;uncovered:2,5;undefeated:2,4,8;undefined:2,4;undeniable:2,4,6,7;under:2;underage:2,5;undercover:2,5,8;underdog:2,5;underestimate:2,5,7,9;undergo:2,5;undergoing:2,5,7;undergone:2,5;undergraduate:2,5,9,10;underground:2,5;underlying:2,5,7;undermine:2,5;undermined:2,5;undermining:2,5,8;underneath:2,5;understand:2,5;understandable:2,5,10,11;understanding:2,5,10;understatement:2,5,10;understood:2,5;undertake:2,5;undertaking:2,5,8;undertook:2,5;underwater:2,5,7;"+
  "underwear:2,5;underwent:2,5;underwood:2,5;underworld:2,5;undesirable:2,4,7,8;undisclosed:2,5;undo:2;undocumented:2,5,6,10;undone:2;undoubtedly:2,7,9;uneasy:2,5;unemployed:2,4;unemployment:2,4,8;unequal:2,3;unethical:2,5,6;uneven:2,3;unexpected:2,4,8;unexpectedly:2,4,8,10;unfair:2;unfamiliar:2,4,7;unfinished:2,5;unfit:2;unfold:2;unforgettable:2,5,8,10;unfortunate:2,5,7;unfortunately:2,5,7,11;ungrateful:2,7;unhappy:2,5;unhealthy:2,8;unheard:2;uni:1;unicorn:1,3;unidentified:2,3,6,8;unification:1,3,5,7;unified:1,3;uniform:1,3;unilateral:1,3,6,8;union:2;unique:1;unit:1;unite:1;united:1,4;uniting:1,4;unity:1,3;universal:1,3,6;universally:1,3,6,9;universe:1,3;university:1,3,6,8;unjust:2;unknown:2;unlawful:2,5;unleash:2;unless:2;unlike:2;unlikely:2,6;unlimited:2,5,7;unlock:2;unlucky:2,6;unmarried:2,5;unnamed:2;unnatural:2,5,6;unnecessarily:2,5,7,10,11;unnecessary:2,5,7,10;unnoticed:2,4;unofficia"+
  "l:2,4,6;unpaid:2;unpleasant:2,7;unpopular:2,5,6;unprecedented:2,6,7,11;unpredictable:2,5,9,10;unpublished:2,5;unrelated:2,4,7;unreliable:2,4,6,7;unresolved:2,4;unrest:2;unsafe:2;unseen:2;unsigned:2;unspecified:2,6,7;unstable:2,5;unstoppable:2,6,8;unsuccessful:2,5,9;unsure:2;until:2;unto:2;untold:2;untouched:2;untreated:2,7;untrue:2;unused:2;unusual:2,3,5;unwanted:2,6;unwilling:2,6;unwrap:2;upbeat:2;upbringing:2,7;update:2;updated:2,5;updating:2,5;upgrade:2;upgraded:2,6;upgrading:2,6;upheld:2;uphill:2;uphold:2;upon:2;upper:2;upright:2;uprising:2,5;upset:2;upsetting:2,5;upside:2;upstairs:2;upstate:2;upstream:2;upton:2;uptown:2;upward:2;upwards:2;uranium:1,3,5;urban:2;urgency:2,5;urgent:2;urging:3;uri:1;urinary:1,3,6;urine:1;uruguay:1,3;usable:2,3;usage:2;useful:3;usefulness:3,6;useless:3;user:2;usher:3;using:2;usual:1,3;usually:1,3,5;utah:1;uterus:1,4;utility:1,4,5;utilization:1,3,5,7;util"+
  "ize:1,3;utilized:1,3;utilizing:1,3,6;utmost:2;utopia:1,3,5;utter:2;vacancy:2,5;vacant:2;vacation:2,4;vaccinated:3,5,8;vaccination:3,5,7;vaccine:3;vagina:2,4;vaginal:3,4;vaguely:5;valentine:3,5;valerie:2,4;valiant:3;valid:3;validate:3,4;validation:3,4,6;validity:2,5,6;valley:3;valuation:3,4,5;value:3;valued:3;vampire:3;vancouver:3,6;vanessa:2,5;vanguard:3;vanilla:2,5;vanish:3;vanity:3,4;vapor:2;vargas:3;variability:3,4,5,8,9;variable:3,4,5;variance:3,4;variant:3,4;variation:3,4,5;varied:3;variety:2,4,5;various:3,4;varsity:3,5;vary:3;varying:3,4;vascular:3,5;vastly:4;vatican:3,4;vector:3;vega:2;vegan:2;vegetable:3,4,6;vegetarian:3,4,7,8;vegetation:3,4,6;vehicle:2,4;velocity:2,5,6;velvet:3;vendor:3;venetian:2,4;venezuela:3,4,7;vengeance:5;venice:3;venom:3;ventilation:3,5,7;venture:3;venue:3;venus:2;verbal:3;verbally:3,6;verdict:3;verified:3,4;verify:3,4;vermont:3;vernon:3;veronica:2,5,6;ver"+
  "satile:3,5;versatility:3,5,8,9;version:3;versus:3;vertex:3;vertical:3,5;very:3;vessel:3;vested:4;veto:2;via:2;viability:2,3,6,7;viable:2,3;vibrant:2;vibrating:2,6;vibration:2,5;vibrations:2,5;vicar:3;vicinity:2,5,6;vicious:2;vicky:4;victim:3;victor:3;victoria:3,5,7;victorian:3,5,7;victorious:3,5,7;video:3,4;vienna:2,4;vietnam:2,4;vietnamese:2,4,7;viewer:4;viewing:4;viewpoint:4;vigilant:3,4;vigilante:3,4,7;vigorous:3,5;vigorously:3,5,8;viking:2;villa:3;village:3;villain:3;vincent:3;vinegar:3,4;vineyard:4;vintage:3;vinyl:2;viola:2,3;violate:2,3;violated:2,3,6;violating:2,3,6;violence:2,3;violin:2,3;viper:2;viral:2;virgil:3;virgin:3;virginia:3,6;virginity:3,6,7;virtual:3,5;virtue:3;virtues:3;virus:2;viruses:2,5;visa:2;visibility:3,4,7,8;visible:3,4;vision:2;visionary:2,6,8;visit:3;visitation:3,5,6;visitor:3,4;vista:3;visual:3,4;vita:2;vital:2;vitality:2,5,6;vitamin:3,4;viva:2;vivian:3,4;viv"+
  "id:3;vivo:2;vladimir:4,5;vocabulary:2,4,6,8;vocal:2;vocalist:2,5;vocational:2,4,8;vodka:3;volatile:3,4;volatility:3,4,7,8;volcanic:3,6;volcano:3,5;volleyball:3,6;voltage:4;volume:3;voluntarily:3,5,8,9;voluntary:3,5,8;volunteer:3,5;vomit:3;voodoo:3;vortex:3;voted:3;voter:3;voting:3;voucher:5;vowel:3;voyage:3;voyager:3,5;vulgar:3;vulnerable:3,6,7;waffle:3;wager:2;wagner:3;wagon:3;waiter:4;waitress:4;waiver:4;wakefield:4;waking:3;walker:4;walking:4;wallace:3;wallet:3;wallpaper:4,6;wally:3;walnut:3;walter:3;walters:3;walton:3;wanda:3;wander:3;wandering:3,6;wanna:3;wanting:4;warden:4;wardrobe:4;warehouse:4;warehouses:4,8;warfare:3;warmer:4;warner:4;warning:4;warrant:3;warranty:3,6;warren:3;warsaw:3;wartime:3;warwick:3;wary:3;washer:4;washing:4;washington:4,7;wasted:4;wasting:4;water:2;waterfall:2,5;waterfront:2,5;watering:2,5;waterloo:2,5;watermelon:2,5,8;waterproof:2,5;watershed:2,5;watford:"+
  "3;watkins:3;watson:3;wavelength:4;waving:3;weaken:4;weakness:4;wealthy:6;weapon:4;weaponry:4,6;wearing:4;weary:3;weather:5;weaver:4;weber:2;webster:3;wedding:3;wednesday:6;weekday:4;weekend:4;weekends:4;weekly:4;weeping:4;weighted:6;weirdo:5;welcome:3;welfare:3;wellbeing:4,6;wellington:3,7;wellness:4;wembley:3;werewolf:4;werner:3;wesley:3;westbrook:4;western:4;westminster:4,7;weston:3;westward:4;westwood:4;whatever:4,6;whatsoever:4,6,8;wheelchair:5;wheeler:5;whenever:4,6;whereabouts:5,6;whereas:5;whereby:5;wherein:5;wherever:4,6;whether:5;whichever:5,7;whining:4;whipping:4;whiskey:4;whisky:4;whisper:4;whispering:4,7;whistle:4;whitehall:5;whitman:4;whitney:4;whoever:3,5;wholesale:5;wholesome:5;wholly:4;wichita:4,5;wicked:4;wicket:4;widely:4;wider:3;widespread:4;widow:3;wilder:3;wilderness:3,6;wildlife:4;wildly:4;wiley:2;wilhelm:3;wilkins:3;willard:3;william:3;williams:3;williamson:3,7;wil"+
  "lie:3;willing:4;willingly:4,7;willingness:4,7;willis:3;willow:3;willy:3;wilmington:3,7;wilson:3;wimbledon:3,6;winchester:3,7;winding:4;window:3;windshield:4;windsor:4;windy:4;winery:3,5;winger:4;winner:3;winnie:3;winning:3;winnipeg:3,5;winter:3;winters:3;wireless:4;wiring:3;wisconsin:3,6;wisdom:3;wiser:3;witchcraft:5;withdraw:4;withdrawal:4,8;withdrawing:4,8;withdrawn:4;withdrew:4;withheld:4;withholding:4,8;within:4;without:4;withstand:4;witness:3;witty:3;wizard:3;woken:3;wolverine:3,6;woman:3;women:3;wonder:3;wonderful:3,6;wondering:3,6;wonderland:3,6;wooded:4;wooden:4;woodland:4;woodward:4;woody:4;worcester:6;wording:4;worker:4;working:4;workload:4;workout:4;workshop:4;worldly:5;worldwide:5;worried:3;worry:3;worship:3;worthless:5;worthwhile:5;worthy:3;wounded:5;woven:2;wrapping:4;wrestle:4;wretched:6;writer:4;writing:4;writings:4;written:4;wrongful:5;wrongly:5;wyatt:2;wyoming:2,3;xerox"+
  ":3;yahoo:2;yankee:3;yearbook:4;yearly:4;yellow:3;yemen:3;yesterday:3,6;yielding:5;yoga:2;yogurt:2;yorker:4;yorkshire:4;younger:5;yourself:4;youthful:5;yuan:2;yugoslavia:2,4,7,9;yukon:2;zambia:3,5;zealand:3;zebra:3;zelda:3;zero:2;zimbabwe:3,6;zion:2;zionist:2,4;zipper:3;zodiac:2,4;zoe:2;zombie:3;zoning:3;zurich:2";
var SYLLABLE_POS=null;
function syllableSplit(word){
  if(typeof word!=="string")return "";
  var w=word.trim().toLowerCase();
  if(!/^[a-z]+$/.test(w))return "";
  if(!SYLLABLE_POS){
    SYLLABLE_POS={};
    SYLLABLE_POS_TEXT.split(";").forEach(function(e){
      var i=e.indexOf(":"); if(i>0)SYLLABLE_POS[e.slice(0,i)]=e.slice(i+1).split(",").map(Number);
    });
  }
  var pos=SYLLABLE_POS[w];
  if(!pos||!pos.length){ var cached=sylAiCacheGet(w); if(cached)return cached==="-"?"":cached; return syllableFallback(w); }
  var out="",last=0;
  for(var i=0;i<pos.length;i++){ out+=w.slice(last,pos[i])+"·"; last=pos[i]; }
  out+=w.slice(last);
  return out.replace(/·/g,"")===w?out:"";
}
/* 未收录词回退：只用边界明确的常见词缀拆分（-tion/-ness/-ment 等），
   词干至少 3 个字母；拆不了的多音节长词显示原词（不消失、不乱拆），
   单音节/短词返回空（不显示多余分隔点）。 */
function syllableFallback(w){
  var groups=(w.match(/[aeiouy]+/g)||[]).length;
  if(w.length<6||groups<2)return "";
  var suffixes=["tion","sion","cian","ness","ments","ment","fully","ful","less","ously","ous","ity","ies","ing","able","ible","ally"];
  for(var i=0;i<suffixes.length;i++){
    var suf=suffixes[i];
    if(w.length-suf.length>=3&&w.slice(-suf.length)===suf){
      var stem=w.slice(0,w.length-suf.length);
      if(!/[aeiouy]/.test(stem))continue;
      var stemSyl=syllableSplit(stem);
      return (stemSyl||stem)+"·"+suf;
    }
  }
  var prefixes=["un","dis","mis","pre","re","over","under","out"];
  for(var j=0;j<prefixes.length;j++){
    var pre=prefixes[j];
    if(w.length-pre.length>=4&&w.slice(0,pre.length)===pre){
      var rest=w.slice(pre.length), restSyl=syllableSplit(rest);
      if(restSyl)return pre+"·"+restSyl;
    }
  }
  return w;
}
/* v40.4 音节拆分显示组件：背单词与错词复习共用，只在答案揭晓后渲染，
   紧贴大单词下方立即可见（旧版埋在详情区靠下、需下滑才看得到，易被误以为没显示） */
function syllableHtml(w){return "";}

/* v40.5 导入后 AI 补音节拆分：只补映射表与 fallback 都没有可靠拆分的词，
   复用现有 ai-proxy（action=chat），不新建接口、不放 Key、不改后端。
   每批 20 词串行、批间隔 3.2 秒（遵守后端每分钟 20 次限制），不阻塞导入与使用；
   v40.55：结果写入 state.syllableAi 双人共享同步缓存（最早生成者胜出、不再覆盖），
   一台补过的词另一台不再重复调用；本机 localStorage（duo:syllableAi:v1）仅作兜底/旧数据迁移。
   校验：音节数组合并须与原词一致（忽略大小写）、每段含元音字母、可信度>=0.8；
   单音节/无法可靠拆分缓存 "-"（不显示分隔点、不再重复请求）。失败自动重试 2 次，
   仍失败记入失败列表可手动重试，绝不影响导入本身与其他功能。 */
var SYL_AI_KEY="duo:syllableAi:v1", sylAiCache=null;
var sylAiJob={running:false,total:0,done:0,queue:[],failed:[]};
function sylAiCacheLoad(){
  if(sylAiCache)return sylAiCache;
  sylAiCache={};
  try{ var raw=storeGet(SYL_AI_KEY); if(raw){ var o=JSON.parse(raw); if(o&&typeof o==="object")sylAiCache=o; } }catch(e){}
  return sylAiCache;
}
function sylShared(){ if(!state||typeof state!=="object")return null;
  if(!state.syllableAi||typeof state.syllableAi!=="object"||Array.isArray(state.syllableAi))state.syllableAi={};
  return state.syllableAi; }
function sylValidValue(w,v){
  if(v==="-")return true;
  if(typeof v!=="string")return false;
  var segs=v.split("·");
  return segs.length>=2&&segs.join("")===w&&!segs.some(function(x){return !/^[a-z]+$/.test(x)||!/[aeiouy]/.test(x);});
}
function sylAiCacheGet(w){
  var shared=sylShared();
  if(shared&&shared[w]&&sylValidValue(w,shared[w].v))return shared[w].v;
  var c=sylAiCacheLoad();
  if(!Object.prototype.hasOwnProperty.call(c,w))return null;
  var v=c[w];
  if(!sylValidValue(w,v))return null;
  if(shared&&!shared[w]){ /* 旧本机音节迁移进双人同步缓存，固定下来（ts=1 表示早于新生成） */
    shared[w]={v:v,ts:1};
    if(room)saveSoon(true);
  }
  return v;
}
function sylAiCacheSave(){
  var c=sylAiCacheLoad(), keys=Object.keys(c);
  if(keys.length>8000){ keys.slice(0,keys.length-8000).forEach(function(k){ delete c[k]; }); }
  storeSet(SYL_AI_KEY,JSON.stringify(c));
}
function sylAiNeeds(w){
  if(!/^[a-z]{3,}$/.test(w))return false;
  if(sylAiCacheGet(w)!==null)return false;
  var s=syllableSplit(w);
  return !(s&&s.indexOf("·")>=0);
}
function queueSyllableAi(words){
  if(!room||!Array.isArray(words))return;
  var seen={}, fresh=[];
  words.forEach(function(x){
    var w=String((x&&x.word)||x||"").trim().toLowerCase();
    if(!w||seen[w])return; seen[w]=1;
    if(sylAiJob.queue.indexOf(w)>=0)return;
    if(sylAiNeeds(w))fresh.push(w);
  });
  if(!fresh.length)return;
  sylAiJob.queue=sylAiJob.queue.concat(fresh);
  sylAiJob.total+=fresh.length;
  sylAiProgressPaint();
  if(!sylAiJob.running){ sylAiJob.running=true; setTimeout(sylAiRun,0); }
}
function sylAiProgressHtml(){
  if(!sylAiJob.total)return "";
  var txt=sylAiJob.running?("音节拆分补充中 "+sylAiJob.done+"/"+sylAiJob.total+"（后台进行，不影响使用）")
    :("音节拆分已补充 "+(sylAiJob.done-sylAiJob.failed.length)+"/"+sylAiJob.total+(sylAiJob.failed.length?"，"+sylAiJob.failed.length+" 个失败":""));
  var h='<p class="muted small" id="sylAiProgress" style="margin-top:8px">'+esc(txt)+"</p>";
  if(!sylAiJob.running&&sylAiJob.failed.length)
    h+='<button class="btn sm line" data-act="syl-ai-retry">重试失败的音节拆分（'+sylAiJob.failed.length+' 个）</button>';
  return h;
}
function sylAiProgressPaint(){
  var el=document.getElementById("sylAiProgress");
  if(el)el.textContent=sylAiJob.running?("音节拆分补充中 "+sylAiJob.done+"/"+sylAiJob.total+"（后台进行，不影响使用）")
    :("音节拆分已补充 "+(sylAiJob.done-sylAiJob.failed.length)+"/"+sylAiJob.total+(sylAiJob.failed.length?"，"+sylAiJob.failed.length+" 个失败":""));
}
function sylAiValidate(item){
  if(!item||typeof item.word!=="string"||!Array.isArray(item.syllables))return null;
  var w=item.word.trim().toLowerCase();
  if(!/^[a-z]+$/.test(w))return null;
  var segs=item.syllables.map(function(s){ return String(s||"").trim().toLowerCase(); });
  if(!segs.length||segs.join("")!==w)return null;
  if(segs.some(function(s){ return !/^[a-z]+$/.test(s)||!/[aeiouy]/.test(s); }))return null;
  var conf=typeof item.confidence==="number"?item.confidence:0;
  if(segs.length===1)return {word:w,value:"-"};
  if(conf<0.8)return {word:w,value:"-"};
  return {word:w,value:segs.join("·")};
}
function sylAiParse(reply){
  var s=String(reply||"").replace(/```(?:json)?/gi,"").trim();
  var a=s.indexOf("["), b=s.lastIndexOf("]");
  if(a<0||b<=a)return null;
  try{ var arr=JSON.parse(s.slice(a,b+1)); return Array.isArray(arr)?arr:null; }catch(e){ return null; }
}
function sylAiBatch(batch,attempt){
  batch=batch.filter(function(w){ return sylAiCacheGet(w)===null; }); /* 排队期间对方已补的词不再重复调用 */
  if(!batch.length)return Promise.resolve();
  var prompt="你是英语词典音节划分专家。给下列英文单词按标准词典音节划分拆分。\n"+
    "只输出 JSON 数组，不要任何解释。每项格式：{\"word\":\"原词\",\"syllables\":[\"音\",\"节\"],\"confidence\":0到1的小数}。\n"+
    "规则：syllables 拼起来必须与原词完全一致；单音节词 syllables 只放原词本身；"+
    "无法可靠划分时 syllables 只放原词本身且 confidence 给低分，不要强行拆分。\n单词："+batch.join(", ");
  return aiCall("chat",[{role:"user",content:prompt}]).then(function(reply){
    var arr=sylAiParse(reply);
    if(!arr)throw new Error("AI 返回格式无法解析");
    var got={}, cache=sylAiCacheLoad(), shared=sylShared(), now=Date.now();
    arr.forEach(function(item){ var v=sylAiValidate(item); if(v&&batch.indexOf(v.word)>=0)got[v.word]=v.value; });
    batch.forEach(function(w){ var val=Object.prototype.hasOwnProperty.call(got,w)?got[w]:"-";
      cache[w]=val;
      if(shared&&!shared[w])shared[w]={v:val,ts:now}; /* 双人共享固定缓存，已有不覆盖 */ });
    sylAiCacheSave();
    if(room)saveSoon(true);
  }).catch(function(e){
    if(attempt<2)return new Promise(function(res){ setTimeout(res,2000*(attempt+1)); })
      .then(function(){ return sylAiBatch(batch,attempt+1); });
    throw e;
  });
}
function sylAiRun(){
  if(!sylAiJob.queue.length){
    sylAiJob.running=false; sylAiProgressPaint();
    if(tab==="vocab")renderBg();
    if(sylAiJob.total)toast(sylAiJob.failed.length?
      ("音节拆分补充完成，"+sylAiJob.failed.length+" 个失败，可在导入区重试"):
      "音节拆分已补充完成");
    return;
  }
  var batch=sylAiJob.queue.splice(0,20);
  sylAiBatch(batch,0).then(function(){
    sylAiJob.done+=batch.length;
  }).catch(function(){
    sylAiJob.done+=batch.length;
    sylAiJob.failed=sylAiJob.failed.concat(batch);
  }).then(function(){
    sylAiProgressPaint();
    setTimeout(sylAiRun,sylAiJob.queue.length?3200:0);
  });
}
/* 详情区（词性释义+例句+搭配/派生/词根/近义标签）：背单词选完、复习选完共用。
   hideSyl=true 时音节已由 syllableHtml 在大单词下方显示，详情区不再重复 */
var cardDetailCtx=null; /* v40.42 当前详情词/人，供标签局部切换不重渲染整页 */
function cardTabContentHtml(det){
  var h="";
  if(cardTab==="col"){
    h+=det.col.length?det.col.slice(0,3).map(function(c){
      return '<button class="wc-row" data-act="speak" data-text="'+esc(c[0].replace(/\.\.\./g," "))+'" data-accent="'+cardAccent+'"><span class="en">'+tapWords(c[0])+'</span><span class="zh">'+esc(c[1])+'</span><span class="spk">'+SPK+'</span></button>';
    }).join(""):'<p class="wc-empty">暂无常用搭配</p>';
  }else if(cardTab==="der"){
    h+=det.der.length?det.der.slice(0,4).map(function(d){
      return '<button class="wc-row" data-act="speak" data-text="'+esc(d[0])+'" data-accent="'+cardAccent+'"><span class="en">'+tapWords(d[0])+'</span><span class="zh">'+esc(d[1])+" "+esc(d[2])+'</span><span class="spk">'+SPK+'</span></button>';
    }).join(""):'<p class="wc-empty">暂无派生词</p>';
  }else if(cardTab==="root"){
    h+=det.root?'<p class="wc-root'+(wcRootOpen?" open":"")+'">'+esc(det.root)+'</p>'+(det.root.length>90?'<button class="wc-more" data-act="wc-root-toggle" aria-expanded="'+(wcRootOpen?"true":"false")+'">'+(wcRootOpen?"收起":"展开全文")+"</button>":"")+'<p class="wc-note">词根拆解供记忆参考，不必当严格词源。</p>'
               :'<p class="wc-empty">暂无词根拆解</p>';
  }else{
    h+=det.syn.length?det.syn.slice(0,4).map(function(sy){
      return '<button class="wc-row" data-act="speak" data-text="'+esc(sy[0])+'" data-accent="'+cardAccent+'"><span class="en">'+tapWords(sy[0])+'</span><span class="zh">'+esc(sy[1])+'</span><span class="spk">'+SPK+'</span></button>';
    }).join(""):'<p class="wc-empty">暂无近义词</p>';
  }
  return h;
}
function detailHtml(w,p,hideSyl){
  cardDetailCtx={w:w,p:p};
  /* v39.3 展开状态绑定当前单词：换词恢复收起，同词重渲染保留 */
  var wcKey=p+":"+String((w&&w.word)||"").trim().toLowerCase();
  if(wcOpenFor!==wcKey){ wcOpenFor=wcKey; wcExOpen=false; wcRootOpen=false; }
  var det=wordDetail(w,p), h="";
  if(!hideSyl)h+=syllableHtml(w);
  h+='<div class="wc-means">' +det.lines.slice(0,3).map(function(l){
       return '<div class="wc-mean">'+(l.pos?'<span class="pos">'+esc(l.pos)+"</span>":"")+'<span class="wc-gloss">'+esc(l.text)+"</span></div>";
     }).join("")+"</div>"+
    '<div class="wc-example'+(wcExOpen?" open":"")+'"><div class="wc-ex-en">'+tapWords(det.example.en,w.word)+"</div>"+
      '<div class="wc-ex-zh">'+esc(det.example.zh)+"</div>"+
      '<div class="wc-ex-foot">'+(det.example.ai?'<span class="wc-generic">AI例句</span>':(det.example.generic?'<span class="wc-generic">AI生成中…</span>':"<span></span>"))+
      ((det.example.en.length>90||det.example.zh.length>48)?'<button class="wc-more" data-act="wc-ex-toggle" aria-expanded="'+(wcExOpen?"true":"false")+'">'+(wcExOpen?"收起例句":"展开例句")+"</button>":"")+
      '<button class="wc-speak" data-act="speak" data-text="'+esc(det.example.en)+'" data-accent="'+cardAccent+'" aria-label="点读例句">'+SPK+'</button></div></div>'+
    '<div class="wc-panel"><div class="wc-tabcontent">'+cardTabContentHtml(det);
  h+='</div><div class="wc-tabs">'+
     [["col","词组搭配"],["der","派生"],["root","词根"],["syn","近义"]].map(function(tb){
       return '<button data-act="card-tab" data-tab2="'+tb[0]+'" class="'+(cardTab===tb[0]?"on":"")+'">'+tb[1]+"</button>";
     }).join("")+"</div></div>";
  return h;
}
/* 单词卡头部：大单词 + 英/美音切换 + 音标 + 点读（背单词、复习共用） */
function wordHeadHtml(w,split){
  /* 大单词 + 英/美音切换 + 音标 + 点读。word 无效时返回空串，绝不把 false 印到卡上 */
  if(!isValidWordEntry(w))return "";
  var word=w.word.trim();
  var phon=(typeof w.phonetic==="string"&&w.phonetic)||phoneticOf(word,"")||"";
  return '<div class="wc-word">'+esc(split?(syllableSplit(word)||word):word).replace(/·/g,'<span class="syl-dot">·</span>')+"</div>"+
    '<div class="wc-phon"><span class="accent-seg">'+
      '<button data-act="card-accent" data-accent="gb" data-word="'+esc(word)+'" class="'+(cardAccent==="gb"?"on":"")+'" aria-label="英式发音">英音</button>'+
      '<button data-act="card-accent" data-accent="us" data-word="'+esc(word)+'" class="'+(cardAccent==="us"?"on":"")+'" aria-label="美式发音">美音</button></span>'+
      (phon?'<span title="词库音标（英美共用一份，不伪造另一口音音标）" aria-label="音标 '+esc(phon)+'">'+esc(phon)+"</span>":"")+
      '<button class="wc-speak" data-act="speak" data-text="'+esc(word)+'" data-accent="'+cardAccent+'" aria-label="点读单词">'+SPK+'</button></div>';
}

/* ---------- 点词查义：句子里每个英文单词可点，弹出释义小卡并单独发音 ----------
   释义查找顺序：两人单词本/错词本 → 课程核心词（词包+每课核心词）→ 内置常用词词典；
   先查点中的原形，查不到再词形还原（growing→grow、shared→share、children→child 等）。
   整句发音保留：点单词只查词，点句子其他位置/喇叭仍读整句。 */
var COMMON_DICT_TEXT=
  "a|/ə/|art. 一个；一（件）;about|/əˈbaʊt/|prep. 关于；大约;abroad|/əˈbrɔːd/|adv. 到国外；在国外;accessible|/əkˈsesəbəl/|adj. 可到达的；易懂的;achieve|/əˈtʃiːv/|v. 实现；达到;across|/əˈkrɒs/|prep. 穿过；在对面;"+
  "add|/æd/|v. 添加；增加;address|/əˈdres/|n. 地址；v. 演讲；处理;adj|/ˈædʒɪktɪv/|n. 形容词（adj. 的缩写）;advance|/ədˈvɑːns/|n. 前进；预先；v. 推进;adv|/ˈædvɜːb/|n. 副词（adv. 的缩写）;advise|/ədˈvaɪz/|v. 建议；劝告;"+
  "afternoon|/ˌɑːftəˈnuːn/|n. 下午;afterwards|/ˈɑːftəwədz/|adv. 后来；之后;again|/əˈɡen/|adv. 再一次；又;age|/eɪdʒ/|n. 年龄；时代;ago|/əˈɡəʊ/|adv. 以前（多久之前）;air|/eə/|n. 空气；天空;"+
  "airline|/ˈeəlaɪn/|n. 航空公司;airport|/ˈeəpɔːt/|n. 机场;alarm|/əˈlɑːm/|n. 闹钟；警报;all|/ɔːl/|adj. 全部的；pron. 所有;allergy|/ˈælədʒi/|n. 过敏;almost|/ˈɔːlməʊst/|adv. 几乎；差不多;"+
  "along|/əˈlɒŋ/|prep. 沿着；adv. 一起;aloud|/əˈlaʊd/|adv. 出声地；大声地;already|/ɔːlˈredi/|adv. 已经;also|/ˈɔːlsəʊ/|adv. 也；还;always|/ˈɔːlweɪz/|adv. 总是；一直;am|/æm/|v. 是（I am，我是）;"+
  "an|/ən/|art. 一个（元音发音前）;and|/ənd/|conj. 和；并且;annoyance|/əˈnɔɪəns/|n. 烦恼；恼怒;annoying|/əˈnɔɪɪŋ/|adj. 令人讨厌的；烦人的;answer|/ˈɑːnsə/|n. 回答；答案；v. 回答;anxious|/ˈæŋkʃəs/|adj. 焦虑的；渴望的;"+
  "any|/ˈeni/|adj. 任何的；一些;anyone|/ˈeniwʌn/|pron. 任何人；有人;anything|/ˈeniθɪŋ/|pron. 任何事；什么都;anytime|/ˈenitaɪm/|adv. 任何时候;anyway|/ˈeniweɪ/|adv. 无论如何；反正;app|/æp/|n. 手机应用;"+
  "april|/ˈeɪprəl/|n. 四月;are|/ɑː/|v. 是（you/we/they are）;around|/əˈraʊnd/|prep. 在周围；大约;arrive|/əˈraɪv/|v. 到达;artificial|/ˌɑːtɪˈfɪʃəl/|adj. 人造的；人工的;as|/əz/|prep. 作为；conj. 当…时；因为;"+
  "ask|/ɑːsk/|v. 问；请求;assured|/əˈʃʊəd/|adj. 确信的；放心的;at|/ət/|prep. 在（地点或时间）;availability|/əˌveɪləˈbɪləti/|n. 可用性；有空;avoid|/əˈvɔɪd/|v. 避免；避开;avoidable|/əˈvɔɪdəbəl/|adj. 可避免的;"+
  "away|/əˈweɪ/|adv. 离开；远离;b|/biː/|n. 字母 B；备用计划;back|/bæk/|adv. 回来；n. 背部；后面;bad|/bæd/|adj. 坏的；糟糕的;bag|/bæɡ/|n. 包；袋子;bank|/bæŋk/|n. 银行；河岸;"+
  "basketball|/ˈbɑːskɪtbɔːl/|n. 篮球;be|/biː/|v. 是；在；成为;beautiful|/ˈbjuːtɪfəl/|adj. 美丽的;because|/bɪˈkɒz/|conj. 因为;become|/bɪˈkʌm/|v. 变成；成为;bed|/bed/|n. 床;"+
  "been|/biːn/|v. 是；在（be 的过去分词）;before|/bɪˈfɔː/|prep. 在…之前；adv. 以前;behind|/bɪˈhaɪnd/|prep. 在…后面;beijing|/ˌbeɪˈdʒɪŋ/|n. 北京;being|/ˈbiːɪŋ/|n. 存在；生物；v. 是（进行式）;believe|/bɪˈliːv/|v. 相信；认为;"+
  "best|/best/|adj. 最好的；adv. 最好地;better|/ˈbetə/|adj. 更好的；adv. 更好地;big|/bɪɡ/|adj. 大的;bit|/bɪt/|n. 一点；小块;black|/blæk/|adj. 黑色的；n. 黑色;blue|/bluː/|adj. 蓝色的；n. 蓝色;"+
  "board|/bɔːd/|n. 板；董事会；v. 登机；上车;bored|/bɔːd/|adj. 无聊的；厌倦的;boring|/ˈbɔːrɪŋ/|adj. 无聊的；没意思的;boss|/bɒs/|n. 老板；上司;both|/bəʊθ/|adj. 两者都；pron. 双方;bowl|/bəʊl/|n. 碗;"+
  "break|/breɪk/|v. 打破；n. 休息;breakfast|/ˈbrekfəst/|n. 早餐;bring|/brɪŋ/|v. 带来；拿来;brother|/ˈbrʌðə/|n. 兄弟；哥哥；弟弟;build|/bɪld/|v. 建造；建立;bus|/bʌs/|n. 公交车；巴士;"+
  "business|/ˈbɪznəs/|n. 生意；业务；事情;businesswoman|/ˈbɪznəswʊmən/|n. 女商人；女企业家;busy|/ˈbɪzi/|adj. 忙的；繁忙的;button|/ˈbʌtən/|n. 按钮；纽扣;buy|/baɪ/|v. 买;by|/baɪ/|prep. 通过；在…旁边；到…为止;"+
  "call|/kɔːl/|v. 打电话；叫；n. 电话;can|/kən/|aux. 能；可以；会;can't|/kɑːnt/|aux. 不能；不可以;card|/kɑːd/|n. 卡片；银行卡;care|/keə/|v. 在乎；照顾；n. 关心;careful|/ˈkeəfəl/|adj. 小心的；仔细的;"+
  "careless|/ˈkeələs/|adj. 粗心的；不小心的;car|/kɑː/|n. 汽车;case|/keɪs/|n. 情况；案例；箱子;cautious|/ˈkɔːʃəs/|adj. 谨慎的；小心的;central|/ˈsentrəl/|adj. 中央的；中心的;certain|/ˈsɜːtən/|adj. 确定的；某些;"+
  "certainly|/ˈsɜːtənli/|adv. 当然；肯定地;chance|/tʃɑːns/|n. 机会；可能性;change|/tʃeɪndʒ/|v. 改变；换；n. 变化；零钱;chat|/tʃæt/|v. 聊天；n. 聊天;cheap|/tʃiːp/|adj. 便宜的;check|/tʃek/|v. 检查；核对；n. 检查;"+
  "chengdu|/ˌtʃʌŋˈduː/|n. 成都;chicken|/ˈtʃɪkɪn/|n. 鸡；鸡肉;child|/tʃaɪld/|n. 孩子；儿童;chili|/ˈtʃɪli/|n. 辣椒;china|/ˈtʃaɪnə/|n. 中国;choice|/tʃɔɪs/|n. 选择;"+
  "choose|/tʃuːz/|v. 选择；挑选;cinema|/ˈsɪnəmə/|n. 电影院;city|/ˈsɪti/|n. 城市;class|/klɑːs/|n. 课；班级；等级;classic|/ˈklæsɪk/|adj. 经典的；n. 经典作品;clear|/klɪə/|adj. 清楚的；晴朗的；v. 清除;"+
  "clearly|/ˈklɪəli/|adv. 清楚地；显然;close|/kləʊz/|v. 关；关闭；adj. 近的;clothes|/kləʊðz/|n. 衣服;cloudy|/ˈklaʊdi/|adj. 多云的；阴天的;coffee|/ˈkɒfi/|n. 咖啡;collect|/kəˈlekt/|v. 收集；收藏;"+
  "colour|/ˈkʌlə/|n. 颜色;come|/kʌm/|v. 来；来到;comfort|/ˈkʌmfət/|n. 舒适；安慰；v. 安慰;comfortable|/ˈkʌmftəbəl/|adj. 舒服的；舒适的;comfortably|/ˈkʌmftəbli/|adv. 舒服地;common|/ˈkɒmən/|adj. 常见的；共同的;"+
  "company|/ˈkʌmpəni/|n. 公司；陪伴;compare|/kəmˈpeə/|v. 比较；对比;completely|/kəmˈpliːtli/|adv. 完全地；彻底地;consider|/kənˈsɪdə/|v. 考虑；认为;considerable|/kənˈsɪdərəbəl/|adj. 相当大的；可观的;consideration|/kənˌsɪdəˈreɪʃn/|n. 考虑；体贴;"+
  "content|/ˈkɒntent/|n. 内容；adj. 满足的;continue|/kənˈtɪnjuː/|v. 继续;convenience|/kənˈviːniəns/|n. 方便；便利;cook|/kʊk/|v. 做饭；烹饪；n. 厨师;cosy|/ˈkəʊzi/|adj. 舒适温暖的；惬意的;could|/kʊd/|aux. 能；可以（委婉说法）;"+
  "couldn't|/ˈkʊdənt/|aux. 不能；没能;country|/ˈkʌntri/|n. 国家；乡村;couple|/ˈkʌpəl/|n. 一对；夫妻；几个;course|/kɔːs/|n. 课程；当然（of course）;criticism|/ˈkrɪtɪsɪzəm/|n. 批评；评论;cross|/krɒs/|v. 穿过；adj. 生气的;"+
  "cry|/kraɪ/|v. 哭；喊;culture|/ˈkʌltʃə/|n. 文化;cup|/kʌp/|n. 杯子;curiosity|/ˌkjʊəriˈɒsəti/|n. 好奇心;customer|/ˈkʌstəmə/|n. 顾客；客户;cut|/kʌt/|v. 切；剪；削减;"+
  "daily|/ˈdeɪli/|adj. 每日的；adv. 每天;dark|/dɑːk/|adj. 黑暗的；深色的;day|/deɪ/|n. 天；日子；白天;decide|/dɪˈsaɪd/|v. 决定;decrease|/dɪˈkriːs/|v. 减少；降低;definite|/ˈdefɪnət/|adj. 明确的；肯定的;"+
  "delicate|/ˈdelɪkət/|adj. 精致的；脆弱的；微妙的;designer|/dɪˈzaɪnə/|n. 设计师;develop|/dɪˈveləp/|v. 发展；开发；养成;dialogue|/ˈdaɪəlɒɡ/|n. 对话;did|/dɪd/|aux. 做过（do 的过去式）;didn't|/ˈdɪdənt/|aux. 没有（做）;"+
  "difference|/ˈdɪfrəns/|n. 区别；差异;different|/ˈdɪfrənt/|adj. 不同的;difficulty|/ˈdɪfɪkəlti/|n. 困难；难处;dinner|/ˈdɪnə/|n. 晚餐；正餐;disappointing|/ˌdɪsəˈpɔɪntɪŋ/|adj. 令人失望的;disappointment|/ˌdɪsəˈpɔɪntmənt/|n. 失望;"+
  "dish|/dɪʃ/|n. 菜肴；盘子;do|/duː/|v. 做；aux. 疑问或否定助动词;doctor|/ˈdɒktə/|n. 医生；博士;does|/dʌz/|aux. do 的第三人称单数;doesn't|/ˈdʌzənt/|aux. 不（第三人称单数否定）;doing|/ˈduːɪŋ/|v. 做（进行式）；n. 行为;"+
  "don't|/dəʊnt/|aux. 不；不要;done|/dʌn/|adj. 完成的；v. 做完（do 的过去分词）;down|/daʊn/|adv. 向下；prep. 沿着…往下;draw|/drɔː/|v. 画；拉；抽;drink|/drɪŋk/|v. 喝；n. 饮料;drive|/draɪv/|v. 开车；驾驶;"+
  "during|/ˈdjʊərɪŋ/|prep. 在…期间;each|/iːtʃ/|adj. 每个的；pron. 每个;early|/ˈɜːli/|adj. 早的；adv. 早;earnest|/ˈɜːnɪst/|adj. 认真的；诚挚的;easy|/ˈiːzi/|adj. 容易的;eat|/iːt/|v. 吃;"+
  "egg|/eɡ/|n. 鸡蛋;eight|/eɪt/|num. 八;electric|/ɪˈlektrɪk/|adj. 电动的；用电的;eleven|/ɪˈlevən/|num. 十一;else|/els/|adv. 其他；另外;embarrassed|/ɪmˈbærəst/|adj. 尴尬的；难为情的;"+
  "embarrassment|/ɪmˈbærəsmənt/|n. 尴尬；难为情;end|/end/|n. 结尾；v. 结束;english|/ˈɪŋɡlɪʃ/|n. 英语；adj. 英国的；英语的;enjoy|/ɪnˈdʒɔɪ/|v. 享受；喜欢;enough|/ɪˈnʌf/|adj. 足够的；adv. 足够地;environmental|/ɪnˌvaɪrənˈmentəl/|adj. 环境的;"+
  "escape|/ɪˈskeɪp/|v. 逃脱；避开；n. 逃脱;even|/ˈiːvən/|adv. 甚至；adj. 平的；偶数的;evening|/ˈiːvnɪŋ/|n. 晚上；傍晚;eventual|/ɪˈventʃuəl/|adj. 最终的;ever|/ˈevə/|adv. 曾经；究竟;every|/ˈevri/|adj. 每一个的;"+
  "everyone|/ˈevriwʌn/|pron. 每个人;everything|/ˈevriθɪŋ/|pron. 一切；每件事;everywhere|/ˈevriweə/|adv. 到处；处处;exactly|/ɪɡˈzæktli/|adv. 确切地；正是;exam|/ɪɡˈzæm/|n. 考试;example|/ɪɡˈzɑːmpəl/|n. 例子；榜样;"+
  "excuse|/ɪkˈskjuːz/|v. 原谅；n. 借口;exhausting|/ɪɡˈzɔːstɪŋ/|adj. 令人筋疲力尽的;exhaustion|/ɪɡˈzɔːstʃən/|n. 筋疲力尽；耗尽;expect|/ɪkˈspekt/|v. 期望；预料;explain|/ɪkˈspleɪn/|v. 解释；说明;express|/ɪkˈspres/|v. 表达；adj. 特快的;"+
  "face|/feɪs/|n. 脸；面孔；v. 面对;fail|/feɪl/|v. 失败；不及格;fair|/feə/|adj. 公平的；n. 集市；展览会;fall|/fɔːl/|v. 落下；跌倒；n. 秋天（美式）;familiarity|/fəˌmɪliˈærəti/|n. 熟悉;family|/ˈfæməli/|n. 家庭；家人;"+
  "famous|/ˈfeɪməs/|adj. 著名的;far|/fɑː/|adv. 远；adj. 远的;fashionable|/ˈfæʃnəbəl/|adj. 时尚的；时髦的;fast|/fɑːst/|adj. 快的；adv. 快地;father|/ˈfɑːðə/|n. 父亲；爸爸;favourite|/ˈfeɪvərɪt/|adj. 最喜欢的；n. 最爱;"+
  "feel|/fiːl/|v. 感觉；觉得；摸;few|/fjuː/|adj. 很少的；几个;field|/fiːld/|n. 田地；领域；场地;fifteen|/ˌfɪfˈtiːn/|num. 十五;fifty|/ˈfɪfti/|num. 五十;film|/fɪlm/|n. 电影；胶片;"+
  "find|/faɪnd/|v. 找到；发现;fine|/faɪn/|adj. 好的；细的；晴朗的;finish|/ˈfɪnɪʃ/|v. 完成；结束;first|/fɜːst/|num. 第一；adv. 首先;fish|/fɪʃ/|n. 鱼；v. 钓鱼;fit|/fɪt/|v. 适合；合身；adj. 健康的;"+
  "five|/faɪv/|num. 五;fix|/fɪks/|v. 修理；固定；解决;flight|/flaɪt/|n. 航班；飞行;floor|/flɔː/|n. 地板；楼层;follow|/ˈfɒləʊ/|v. 跟随；遵循；听懂;food|/fuːd/|n. 食物;"+
  "foot|/fʊt/|n. 脚；英尺;for|/fə/|prep. 为；给；为了；持续;foreign|/ˈfɒrən/|adj. 外国的；外来的;foreigner|/ˈfɒrənə/|n. 外国人;forget|/fəˈɡet/|v. 忘记;fortunate|/ˈfɔːtʃənət/|adj. 幸运的;"+
  "fortune|/ˈfɔːtʃuːn/|n. 运气；财富;forward|/ˈfɔːwəd/|adv. 向前;found|/faʊnd/|v. 找到（find 的过去式）;four|/fɔː/|num. 四;free|/friː/|adj. 自由的；免费的；有空的;frequency|/ˈfriːkwənsi/|n. 频率；频繁;"+
  "frequent|/ˈfriːkwənt/|adj. 经常的；频繁的;fresh|/freʃ/|adj. 新鲜的；清新的;friday|/ˈfraɪdeɪ/|n. 星期五;friend|/frend/|n. 朋友;friendly|/ˈfrendli/|adj. 友好的;front|/frʌnt/|n. 前面；adj. 前面的;"+
  "fruit|/fruːt/|n. 水果;frustrating|/frʌˈstreɪtɪŋ/|adj. 令人沮丧的;frustration|/frʌˈstreɪʃn/|n. 沮丧；挫败感;full|/fʊl/|adj. 满的；完整的；饱的;fun|/fʌn/|n. 乐趣；adj. 有趣的;funny|/ˈfʌni/|adj. 好笑的；奇怪的;"+
  "generosity|/ˌdʒenəˈrɒsəti/|n. 慷慨；大方;get|/ɡet/|v. 得到；变得；到达;gift|/ɡɪft/|n. 礼物；天赋;ginger|/ˈdʒɪndʒə/|n. 生姜；姜;girl|/ɡɜːl/|n. 女孩;give|/ɡɪv/|v. 给；给予;"+
  "glad|/ɡlæd/|adj. 高兴的；乐意的;glass|/ɡlɑːs/|n. 玻璃；杯子；眼镜;go|/ɡəʊ/|v. 去；走；变得;good|/ɡʊd/|adj. 好的；n. 好处;got|/ɡɒt/|v. 得到（get 的过去式）;gradual|/ˈɡrædʒuəl/|adj. 逐渐的；逐步的;"+
  "graduate|/ˈɡrædʒueɪt/|v. 毕业；n. 毕业生;grandma|/ˈɡrænmɑː/|n. 奶奶；外婆;grandmother|/ˈɡrænmʌðə/|n. 祖母；外祖母;great|/ɡreɪt/|adj. 伟大的；极好的；大的;green|/ɡriːn/|adj. 绿色的；环保的;grow|/ɡrəʊ/|v. 生长；种植；变得;"+
  "guizhou|/ˌɡweɪˈdʒəʊ/|n. 贵州;guozi|/ˈɡwəʊzɪ/|n. 果子（人名）;ha|/hɑː/|int. 哈（笑声或惊讶）;had|/hæd/|v. 有（have 的过去式）;hair|/heə/|n. 头发；毛发;half|/hɑːf/|n. 一半；adj. 一半的;"+
  "hand|/hænd/|n. 手；v. 递给;handy|/ˈhændi/|adj. 方便的；手边的；灵巧的;happy|/ˈhæpi/|adj. 开心的；幸福的;hard|/hɑːd/|adj. 硬的；困难的；adv. 努力地;has|/hæz/|v. 有（have 的第三人称单数）;have|/hæv/|v. 有；吃；喝；aux. 已经;"+
  "he|/hiː/|pron. 他;health|/helθ/|n. 健康;hear|/hɪə/|v. 听见；听说;help|/help/|v. 帮助；n. 帮助;helpful|/ˈhelpfəl/|adj. 有帮助的；乐于助人的;helpless|/ˈhelpləs/|adj. 无助的；无能为力的;"+
  "her|/hə/|pron. 她（宾格）；她的;here|/hɪə/|adv. 这里；在这一点上;here's|/hɪəz/|这是；给你（here is 的缩写）;hero|/ˈhɪərəʊ/|n. 英雄；主人公;hi|/haɪ/|int. 你好；嗨;highly|/ˈhaɪli/|adv. 高度地；非常;"+
  "hike|/haɪk/|v. 徒步旅行；n. 徒步;him|/hɪm/|pron. 他（宾格）;his|/hɪz/|pron. 他的;hold|/həʊld/|v. 拿着；举行；保持;home|/həʊm/|n. 家；adv. 回家；在家;honesty|/ˈɒnəsti/|n. 诚实;"+
  "hope|/həʊp/|v. 希望；n. 希望;hospital|/ˈhɒspɪtəl/|n. 医院;hot|/hɒt/|adj. 热的；辣的；烫的;hotel|/həʊˈtel/|n. 酒店；宾馆;hour|/ˈaʊə/|n. 小时;house|/haʊs/|n. 房子;"+
  "how|/haʊ/|adv. 怎样；多么;huge|/hjuːdʒ/|adj. 巨大的；极大的;hungry|/ˈhʌŋɡri/|adj. 饿的；渴望的;hurry|/ˈhʌri/|v. 赶快；n. 匆忙;i|/aɪ/|pron. 我;i'd|/aɪd/|我会；我愿意（I would 的缩写）;"+
  "i'll|/aɪl/|我将（I will 的缩写）;i'm|/aɪm/|我是（I am 的缩写）;i've|/aɪv/|我已经（I have 的缩写）;id|/ˌaɪˈdiː/|n. 身份证；证件;idea|/aɪˈdɪə/|n. 想法；主意;ielts|/ˈaɪelts/|n. 雅思（考试）;"+
  "if|/ɪf/|conj. 如果；是否;imaginary|/ɪˈmædʒɪnəri/|adj. 想象的；虚构的;immediate|/ɪˈmiːdiət/|adj. 立即的；直接的;important|/ɪmˈpɔːtənt/|adj. 重要的;improvement|/ɪmˈpruːvmənt/|n. 改善；进步;in|/ɪn/|prep. 在…里；在…期间;"+
  "increase|/ɪnˈkriːs/|v. 增加；增长;increasingly|/ɪnˈkriːsɪŋli/|adv. 越来越；日益;independence|/ˌɪndɪˈpendəns/|n. 独立；自主;information|/ˌɪnfəˈmeɪʃn/|n. 信息；资料;ing|/ɪŋ/|后缀：动词的 -ing 形式（进行或动名词）;interested|/ˈɪntrəstɪd/|adj. 感兴趣的;"+
  "interesting|/ˈɪntrəstɪŋ/|adj. 有趣的;internet|/ˈɪntənet/|n. 互联网;into|/ˈɪntuː/|prep. 进入；到…里;introduction|/ˌɪntrəˈdʌkʃn/|n. 介绍；引言；引进;involve|/ɪnˈvɒlv/|v. 涉及；包含；使参与;irritated|/ˈɪrɪteɪtɪd/|adj. 恼怒的；烦躁的;"+
  "is|/ɪz/|v. 是（he/she/it is）;island|/ˈaɪlənd/|n. 岛；岛屿;it|/ɪt/|pron. 它；这件事;it's|/ɪts/|它是（it is 的缩写）;itself|/ɪtˈself/|pron. 它自己；本身;jacket|/ˈdʒækɪt/|n. 夹克；外套;"+
  "job|/dʒɒb/|n. 工作；职业；任务;joke|/dʒəʊk/|n. 笑话；v. 开玩笑;just|/dʒʌst/|adv. 只是；刚刚；正好；adj. 公正的;keep|/kiːp/|v. 保持；保留；继续;key|/kiː/|n. 钥匙；关键；adj. 关键的;kitchen|/ˈkɪtʃɪn/|n. 厨房;"+
  "know|/nəʊ/|v. 知道；认识；了解;known|/nəʊn/|adj. 已知的；著名的；v. 知道（过去分词）;lake|/leɪk/|n. 湖;language|/ˈlæŋɡwɪdʒ/|n. 语言;large|/lɑːdʒ/|adj. 大的；大量的;last|/lɑːst/|adj. 上一个的；最后的；v. 持续;"+
  "late|/leɪt/|adj. 迟的；晚的；adv. 晚;lately|/ˈleɪtli/|adv. 最近；近来;laugh|/lɑːf/|v. 笑；n. 笑声;lazy|/ˈleɪzi/|adj. 懒的；懒散的;learn|/lɜːn/|v. 学习；学会;leave|/liːv/|v. 离开；留下;"+
  "lemon|/ˈlemən/|n. 柠檬;lend|/lend/|v. 借出；借给;less|/les/|adj. 更少的；adv. 更少地;lesson|/ˈlesən/|n. 课；教训;let|/let/|v. 让；允许;let's|/lets/|让我们（let us 的缩写）;"+
  "lie|/laɪ/|v. 躺；撒谎；n. 谎言;life|/laɪf/|n. 生活；生命；人生;light|/laɪt/|n. 光；灯；adj. 轻的；浅色的;like|/laɪk/|v. 喜欢；prep. 像;line|/laɪn/|n. 线；队列；台词；v. 排队;listen|/ˈlɪsən/|v. 听；倾听;"+
  "little|/ˈlɪtəl/|adj. 小的；少的；adv. 一点儿;live|/lɪv/|v. 住；生活；adj. 现场的;long|/lɒŋ/|adj. 长的；adv. 长久地;look|/lʊk/|v. 看；看起来；n. 样子;lose|/luːz/|v. 失去；输；迷路;lost|/lɒst/|adj. 迷路的；丢失的；v. 失去（过去式）;"+
  "lot|/lɒt/|n. 许多（a lot of）；地块;loud|/laʊd/|adj. 大声的；响亮的;love|/lʌv/|v. 爱；非常喜欢；n. 爱;low|/ləʊ/|adj. 低的；矮的;luck|/lʌk/|n. 运气;luckily|/ˈlʌkɪli/|adv. 幸运地;"+
  "lunch|/lʌntʃ/|n. 午餐;made|/meɪd/|v. 做；制作（make 的过去式）;main|/meɪn/|adj. 主要的;make|/meɪk/|v. 做；制作；使;man|/mæn/|n. 男人；人;many|/ˈmeni/|adj. 许多的；pron. 许多;"+
  "map|/mæp/|n. 地图;market|/ˈmɑːkɪt/|n. 市场；集市;matter|/ˈmætə/|n. 事情；问题；v. 重要;may|/meɪ/|aux. 可以；可能；n. 五月;me|/miː/|pron. 我（宾格）;meal|/miːl/|n. 一餐；饭;"+
  "mean|/miːn/|v. 意思是；打算；adj. 刻薄的;meat|/miːt/|n. 肉;medium|/ˈmiːdiəm/|adj. 中等的；n. 媒介;meet|/miːt/|v. 遇见；见面；满足;meeting|/ˈmiːtɪŋ/|n. 会议；见面;mention|/ˈmenʃən/|v. 提到；说起;"+
  "might|/maɪt/|aux. 可能；也许;mild|/maɪld/|adj. 温和的；不辣的；轻微的;milk|/mɪlk/|n. 牛奶;mind|/maɪnd/|n. 头脑；想法；v. 介意;mine|/maɪn/|pron. 我的（东西）;minute|/ˈmɪnɪt/|n. 分钟；一会儿;"+
  "miss|/mɪs/|v. 想念；错过；n. 小姐;mistake|/mɪˈsteɪk/|n. 错误；v. 弄错;modern|/ˈmɒdn/|adj. 现代的；时髦的;modernize|/ˈmɒdənaɪz/|v. 现代化;moment|/ˈməʊmənt/|n. 时刻；片刻;monday|/ˈmʌndeɪ/|n. 星期一;"+
  "money|/ˈmʌni/|n. 钱;month|/mʌnθ/|n. 月；月份;more|/mɔː/|adj. 更多的；adv. 更;morning|/ˈmɔːnɪŋ/|n. 早上；上午;most|/məʊst/|adj. 大多数的；adv. 最;mother|/ˈmʌðə/|n. 母亲；妈妈;"+
  "mountain|/ˈmaʊntən/|n. 山;move|/muːv/|v. 移动；搬家；感动;movie|/ˈmuːvi/|n. 电影;much|/mʌtʃ/|adj. 许多的（不可数）；adv. 很；非常;museum|/mjuˈziːəm/|n. 博物馆;music|/ˈmjuːzɪk/|n. 音乐;"+
  "my|/maɪ/|adj. 我的;myself|/maɪˈself/|pron. 我自己;n|/naʊn/|n. 名词（n. 的缩写）;name|/neɪm/|n. 名字；v. 命名;near|/nɪə/|prep. 在…附近；adj. 近的;necessity|/nəˈsesəti/|n. 必要性；必需品;"+
  "need|/niːd/|v. 需要；n. 需要;neighbour|/ˈneɪbə/|n. 邻居;nerve|/nɜːv/|n. 神经；勇气；紧张;never|/ˈnevə/|adv. 从不；永不;new|/njuː/|adj. 新的;next|/nekst/|adj. 下一个的；adv. 接下来;"+
  "nice|/naɪs/|adj. 好的；友善的；漂亮的;night|/naɪt/|n. 夜晚；晚上;nine|/naɪn/|num. 九;no|/nəʊ/|adv. 不；没有；adj. 没有的;nobody|/ˈnəʊbədi/|pron. 没有人；n. 无名小卒;noise|/nɔɪz/|n. 噪音；声音;"+
  "noisy|/ˈnɔɪzi/|adj. 吵闹的;noodle|/ˈnuːdəl/|n. 面条;noon|/nuːn/|n. 中午；正午;normal|/ˈnɔːməl/|adj. 正常的；普通的;not|/nɒt/|adv. 不；没有;now|/naʊ/|adv. 现在；如今;"+
  "number|/ˈnʌmbə/|n. 数字；号码；数量;o'clock|/əˈklɒk/|adv. …点钟;obvious|/ˈɒbviəs/|adj. 明显的；显然的;october|/ɒkˈtəʊbə/|n. 十月;of|/ɒv/|prep. …的；属于;off|/ɒf/|adv. 离开；关掉；prep. 从…离开;"+
  "offer|/ˈɒfə/|v. 提供；提出；n. 提议;office|/ˈɒfɪs/|n. 办公室;often|/ˈɒfən/|adv. 经常；常常;oh|/əʊ/|int. 哦；哎呀;ok|/ˌəʊˈkeɪ/|adv. 好；可以；adj. 没问题的;old|/əʊld/|adj. 老的；旧的；…岁的;"+
  "on|/ɒn/|prep. 在…上；在（某天）；adv. 继续;once|/wʌns/|adv. 一次；曾经；conj. 一旦;one|/wʌn/|num. 一；pron. 一个（人或物）;onion|/ˈʌnjən/|n. 洋葱;only|/ˈəʊnli/|adv. 只；仅仅；adj. 唯一的;open|/ˈəʊpən/|v. 打开；开业；adj. 开着的;"+
  "or|/ɔː/|conj. 或者；还是;orange|/ˈɒrɪndʒ/|n. 橙子；adj. 橙色的;organise|/ˈɔːɡənaɪz/|v. 组织；安排;other|/ˈʌðə/|adj. 其他的；pron. 另一个;our|/ˈaʊə/|adj. 我们的;ourselves|/ˌaʊəˈselvz/|pron. 我们自己;"+
  "out|/aʊt/|adv. 出去；在外面；prep. 从…出来;outside|/ˌaʊtˈsaɪd/|prep. 在…外面；adv. 在外面;over|/ˈəʊvə/|prep. 在…上方；超过；adv. 结束；过来;overnight|/ˌəʊvəˈnaɪt/|adv. 一夜之间；过夜;overseas|/ˌəʊvəˈsiːz/|adv. 在国外；到海外;own|/əʊn/|adj. 自己的；v. 拥有;"+
  "pack|/pæk/|v. 打包；收拾；n. 包；一包;pale|/peɪl/|adj. 苍白的；淡色的;parent|/ˈpeərənt/|n. 父亲或母亲；家长;park|/pɑːk/|n. 公园；v. 停车;part|/pɑːt/|n. 部分；角色;past|/pɑːst/|prep. 经过；adj. 过去的；n. 过去;"+
  "patience|/ˈpeɪʃəns/|n. 耐心;patiently|/ˈpeɪʃəntli/|adv. 耐心地;pay|/peɪ/|v. 付钱；支付；n. 工资;peaceful|/ˈpiːsfəl/|adj. 平静的；安宁的;peanut|/ˈpiːnʌt/|n. 花生;pedestrian|/pəˈdestriən/|n. 行人;"+
  "people|/ˈpiːpəl/|n. 人们；人;percent|/pəˈsent/|n. 百分之…;perfect|/ˈpɜːfɪkt/|adj. 完美的；完全的;person|/ˈpɜːsən/|n. 人；个人;personal|/ˈpɜːsənəl/|adj. 个人的；私人的;phone|/fəʊn/|n. 电话；手机；v. 打电话;"+
  "photo|/ˈfəʊtəʊ/|n. 照片;photograph|/ˈfəʊtəɡrɑːf/|n. 照片；v. 拍照;photography|/fəˈtɒɡrəfi/|n. 摄影;phrase|/freɪz/|n. 短语；词组;pick|/pɪk/|v. 挑选；捡起；摘;picture|/ˈpɪktʃə/|n. 图片；照片；电影;"+
  "place|/pleɪs/|n. 地方；v. 放置;plan|/plæn/|n. 计划；v. 计划；打算;plane|/pleɪn/|n. 飞机;play|/pleɪ/|v. 玩；演奏；扮演；n. 戏剧;please|/pliːz/|int. 请；v. 使高兴;pleased|/pliːzd/|adj. 高兴的；满意的;"+
  "plus|/plʌs/|prep. 加；加上；n. 优点;popularity|/ˌpɒpjəˈlærəti/|n. 受欢迎；名气;practice|/ˈpræktɪs/|n. 练习；实践；v. 练习;practise|/ˈpræktɪs/|v. 练习（英式拼写）;preparation|/ˌprepəˈreɪʃn/|n. 准备；预备;prepare|/prɪˈpeə/|v. 准备；预备;"+
  "pretty|/ˈprɪti/|adj. 漂亮的；adv. 相当；很;price|/praɪs/|n. 价格;problem|/ˈprɒbləm/|n. 问题；难题;product|/ˈprɒdʌkt/|n. 产品;pronounce|/prəˈnaʊns/|v. 发音；宣布;propose|/prəˈpəʊz/|v. 提议；建议；求婚;"+
  "publicly|/ˈpʌblɪkli/|adv. 公开地;put|/pʊt/|v. 放；放置；表达;question|/ˈkwestʃən/|n. 问题；v. 质疑;quick|/kwɪk/|adj. 快的；迅速的;quickly|/ˈkwɪkli/|adv. 迅速地；很快;quiet|/ˈkwaɪət/|adj. 安静的；平静的;"+
  "quite|/kwaɪt/|adv. 相当；完全;rain|/reɪn/|n. 雨；v. 下雨;rare|/reə/|adj. 罕见的；稀有的;reach|/riːtʃ/|v. 到达；够到；联系上;read|/riːd/|v. 读；阅读;ready|/ˈredi/|adj. 准备好的;"+
  "real|/rɪəl/|adj. 真的；真实的;really|/ˈrɪəli/|adv. 真的；非常;reason|/ˈriːzən/|n. 原因；理由;recent|/ˈriːsnt/|adj. 最近的；近来的;recommendation|/ˌrekəmenˈdeɪʃn/|n. 推荐；建议;reduce|/rɪˈdjuːs/|v. 减少；降低;"+
  "reduction|/rɪˈdʌkʃn/|n. 减少；降低;regard|/rɪˈɡɑːd/|v. 把…看作；n. 尊重；问候;regular|/ˈreɡjələ/|adj. 规律的；定期的；普通的;relax|/rɪˈlæks/|v. 放松；休息;reliant|/rɪˈlaɪənt/|adj. 依赖的;relief|/rɪˈliːf/|n. 宽慰；缓解；救济;"+
  "relieve|/rɪˈliːv/|v. 缓解；解除；使宽慰;remember|/rɪˈmembə/|v. 记得；记住;remind|/rɪˈmaɪnd/|v. 提醒；使想起;rent|/rent/|n. 房租；v. 租；出租;repeat|/rɪˈpiːt/|v. 重复；重说;reply|/rɪˈplaɪ/|v. 回答；回复；n. 回复;"+
  "responsible|/rɪˈspɒnsəbəl/|adj. 负责的；有责任的;rest|/rest/|n. 休息；其余部分；v. 休息;restaurant|/ˈrestrɒnt/|n. 餐馆；饭店;result|/rɪˈzʌlt/|n. 结果;rice|/raɪs/|n. 米饭；大米;right|/raɪt/|adj. 对的；右边的；adv. 马上；正好；n. 权利;"+
  "rise|/raɪz/|v. 上升；升起；n. 上升;road|/rəʊd/|n. 路；道路;room|/ruːm/|n. 房间；空间;run|/rʌn/|v. 跑；运行；经营;sad|/sæd/|adj. 难过的；悲伤的;sadly|/ˈsædli/|adv. 难过地；遗憾地;"+
  "safe|/seɪf/|adj. 安全的;salad|/ˈsæləd/|n. 沙拉;sale|/seɪl/|n. 出售；促销；销售;same|/seɪm/|adj. 相同的；pron. 同样的人或事;saturday|/ˈsætədeɪ/|n. 星期六;satisfaction|/ˌsætɪsˈfækʃn/|n. 满意；满足;"+
  "satisfy|/ˈsætɪsfaɪ/|v. 使满意；满足;satisfying|/ˈsætɪsfaɪɪŋ/|adj. 令人满意的;save|/seɪv/|v. 保存；节省；挽救;saw|/sɔː/|v. 看见（see 的过去式）;say|/seɪ/|v. 说；讲;sb|/ˌsʌmbədi/|pron. 某人（somebody 的缩写）;"+
  "scared|/skeəd/|adj. 害怕的；受惊的;school|/skuːl/|n. 学校;sea|/siː/|n. 海；海洋;seafood|/ˈsiːfuːd/|n. 海鲜;seaside|/ˈsiːsaɪd/|n. 海边；海滨;season|/ˈsiːzən/|n. 季节；时节;"+
  "second|/ˈsekənd/|num. 第二；n. 秒；片刻;secret|/ˈsiːkrət/|n. 秘密；adj. 秘密的;see|/siː/|v. 看见；理解；见面;seemingly|/ˈsiːmɪŋli/|adv. 看似；表面上;seen|/siːn/|v. 看见（see 的过去分词）;self|/self/|n. 自我；自己;"+
  "sensitivity|/ˌsensəˈtɪvəti/|n. 敏感；体贴;separately|/ˈsepərətli/|adv. 分开地；单独地;service|/ˈsɜːvɪs/|n. 服务;set|/set/|v. 设置；摆放；n. 一套；adj. 固定的;seven|/ˈsevən/|num. 七;severe|/sɪˈvɪə/|adj. 严重的；严厉的;"+
  "shall|/ʃæl/|aux. 将；要（提议时用）;share|/ʃeə/|v. 分享；分担；n. 份额;sharp|/ʃɑːp/|adj. 锋利的；敏锐的；adv. 整点地;she|/ʃiː/|pron. 她;she'd|/ʃiːd/|她会；她愿意（she would 的缩写）;she's|/ʃiːz/|她是（she is 的缩写）;"+
  "shirt|/ʃɜːt/|n. 衬衫;shoe|/ʃuː/|n. 鞋子;shop|/ʃɒp/|n. 商店；v. 购物;short|/ʃɔːt/|adj. 短的；矮的;should|/ʃʊd/|aux. 应该;shouldn't|/ˈʃʊdənt/|aux. 不应该;"+
  "show|/ʃəʊ/|v. 给…看；表明；n. 节目；展览;shower|/ˈʃaʊə/|n. 淋浴；阵雨；v. 淋浴;sibling|/ˈsɪblɪŋ/|n. 兄弟姐妹;sick|/sɪk/|adj. 生病的；恶心的;sign|/saɪn/|n. 标志；迹象；v. 签名;silence|/ˈsaɪləns/|n. 沉默；安静;"+
  "simple|/ˈsɪmpəl/|adj. 简单的；朴素的;since|/sɪns/|prep. 自从；conj. 自从；因为;sister|/ˈsɪstə/|n. 姐妹；姐姐；妹妹;sit|/sɪt/|v. 坐;six|/sɪks/|num. 六;skill|/skɪl/|n. 技能；技巧;"+
  "skin|/skɪn/|n. 皮肤；外皮;sleep|/sliːp/|v. 睡觉；n. 睡眠;slept|/slept/|v. 睡觉（sleep 的过去式）;slight|/slaɪt/|adj. 轻微的；微小的;slow|/sləʊ/|adj. 慢的；adv. 慢慢地;slowly|/ˈsləʊli/|adv. 慢慢地；缓慢地;"+
  "small|/smɔːl/|adj. 小的;smile|/smaɪl/|v. 微笑；n. 微笑;smoothly|/ˈsmuːðli/|adv. 顺利地；平稳地;snack|/snæk/|n. 小吃；零食;snow|/snəʊ/|n. 雪；v. 下雪;so|/səʊ/|adv. 如此；非常；conj. 所以;"+
  "social|/ˈsəʊʃəl/|adj. 社交的；社会的;some|/sʌm/|adj. 一些；某个；pron. 一些;someday|/ˈsʌmdeɪ/|adv. 有朝一日；将来某天;something|/ˈsʌmθɪŋ/|pron. 某事；某物;sometime|/ˈsʌmtaɪm/|adv. 在某个时候;sometimes|/ˈsʌmtaɪmz/|adv. 有时；偶尔;"+
  "song|/sɒŋ/|n. 歌曲;soon|/suːn/|adv. 很快；不久;sorry|/ˈsɒri/|adj. 抱歉的；遗憾的;sound|/saʊnd/|n. 声音；v. 听起来；adj. 合理的;soup|/suːp/|n. 汤;south|/saʊθ/|n. 南；南方；adj. 南方的;"+
  "speak|/spiːk/|v. 说话；讲（语言）;special|/ˈspeʃəl/|adj. 特别的；特殊的;speech|/spiːtʃ/|n. 讲话；演讲；口语;speed|/spiːd/|n. 速度；v. 快速移动;spend|/spend/|v. 花费（钱或时间）；度过;split|/splɪt/|v. 分开；分摊；adj. 分开的;"+
  "spoiler|/ˈspɔɪlə/|n. 剧透;spring|/sprɪŋ/|n. 春天；泉水；弹簧;stage|/steɪdʒ/|n. 阶段；舞台;stair|/steə/|n. 楼梯；台阶;stand|/stænd/|v. 站；忍受；n. 摊位;start|/stɑːt/|v. 开始；出发；n. 开始;"+
  "stay|/steɪ/|v. 停留；保持；n. 停留;step|/step/|n. 步；步骤；台阶；v. 踏;sth|/ˈsʌmθɪŋ/|pron. 某事或某物（something 的缩写）;still|/stɪl/|adv. 仍然；还；adj. 静止的;stock|/stɒk/|n. 库存；股票；adj. 常备的;stop|/stɒp/|v. 停止；停下；n. 车站；停止;"+
  "story|/ˈstɔːri/|n. 故事；楼层（美式）;strange|/streɪndʒ/|adj. 奇怪的；陌生的;stranger|/ˈstreɪndʒə/|n. 陌生人;street|/striːt/|n. 街道;strength|/streŋθ/|n. 力量；优势;stress|/stres/|n. 压力；重音；v. 强调;"+
  "struggle|/ˈstrʌɡəl/|v. 挣扎；努力；n. 斗争;student|/ˈstjuːdənt/|n. 学生;study|/ˈstʌdi/|v. 学习；研究；n. 学习；书房;succeed|/səkˈsiːd/|v. 成功；接替;success|/səkˈses/|n. 成功；成功的人或事;successful|/səkˈsesfəl/|adj. 成功的;"+
  "successfully|/səkˈsesfəli/|adv. 成功地;sugar|/ˈʃʊɡə/|n. 糖;suggest|/səˈdʒest/|v. 建议；表明;summer|/ˈsʌmə/|n. 夏天;sunday|/ˈsʌndeɪ/|n. 星期日;sunny|/ˈsʌni/|adj. 晴朗的；阳光充足的;"+
  "sure|/ʃʊə/|adj. 确定的；adv. 当然;surprise|/səˈpraɪz/|n. 惊讶；惊喜；v. 使惊讶;surroundings|/səˈraʊndɪŋz/|n. 环境；周围的事物;sweet|/swiːt/|adj. 甜的；可爱的；n. 糖果;system|/ˈsɪstəm/|n. 系统；体系;table|/ˈteɪbəl/|n. 桌子；表格;"+
  "take|/teɪk/|v. 拿；带；花费；乘坐;talk|/tɔːk/|v. 谈话；n. 谈话；演讲;tall|/tɔːl/|adj. 高的（人或建筑）;tap|/tæp/|v. 轻敲；点按；n. 水龙头;target|/ˈtɑːɡɪt/|n. 目标；靶子;taste|/teɪst/|v. 尝起来；品尝；n. 味道；品味;"+
  "taught|/tɔːt/|v. 教（teach 的过去式）;taxi|/ˈtæksi/|n. 出租车;tea|/tiː/|n. 茶;teacher|/ˈtiːtʃə/|n. 老师;teach|/tiːtʃ/|v. 教；教导;tell|/tel/|v. 告诉；讲述；辨别;"+
  "ten|/ten/|num. 十;tense|/tens/|adj. 紧张的；n. 时态;test|/test/|n. 测试；考试；v. 测试;than|/ðən/|conj. 比（用于比较）;thank|/θæŋk/|v. 感谢;thanks|/θæŋks/|int. 谢谢；n. 感谢;"+
  "that|/ðæt/|pron. 那；那个；conj. 引导从句;that's|/ðæts/|那是（that is 的缩写）;the|/ðə/|art. 这；那（特指）;them|/ðem/|pron. 他们；她们；它们（宾格）;then|/ðen/|adv. 然后；当时；那么;there|/ðeə/|adv. 那里；有（there is/are）;"+
  "these|/ðiːz/|pron. 这些；adj. 这些的;they|/ðeɪ/|pron. 他们；她们；它们;thing|/θɪŋ/|n. 东西；事情;think|/θɪŋk/|v. 想；认为；思考;third|/θɜːd/|num. 第三;thirty|/ˈθɜːti/|num. 三十;"+
  "this|/ðɪs/|pron. 这；这个；adj. 这个的;though|/ðəʊ/|conj. 虽然；尽管；adv. 不过;three|/θriː/|num. 三;throat|/θrəʊt/|n. 喉咙；嗓子;through|/θruː/|prep. 穿过；通过；自始至终;ticket|/ˈtɪkɪt/|n. 票；罚单;"+
  "tight|/taɪt/|adj. 紧的；紧身的；拮据的;time|/taɪm/|n. 时间；次数；时刻;tiring|/ˈtaɪərɪŋ/|adj. 令人疲倦的;to|/tuː/|prep. 到；向；给；不定式标记;today|/təˈdeɪ/|adv. 今天；n. 今天;together|/təˈɡeðə/|adv. 一起；共同;"+
  "tolerant|/ˈtɒlərənt/|adj. 宽容的；容忍的;tomorrow|/təˈmɒrəʊ/|adv. 明天；n. 明天;tonight|/təˈnaɪt/|adv. 今晚；n. 今晚;took|/tʊk/|v. 拿；带（take 的过去式）;topic|/ˈtɒpɪk/|n. 话题；主题;tough|/tʌf/|adj. 困难的；坚韧的；强硬的;"+
  "town|/taʊn/|n. 城镇；市镇;tradition|/trəˈdɪʃn/|n. 传统;traditionally|/trəˈdɪʃənəli/|adv. 传统上；照惯例;train|/treɪn/|n. 火车；v. 训练;travel|/ˈtrævəl/|v. 旅行；n. 旅行;treat|/triːt/|v. 对待；治疗；请客；n. 款待;"+
  "trip|/trɪp/|n. 旅行；出行；v. 绊倒;trouble|/ˈtrʌbəl/|n. 麻烦；困难；v. 使烦恼;true|/truː/|adj. 真的；真实的;trust|/trʌst/|v. 信任；n. 信任;try|/traɪ/|v. 尝试；试一试;turn|/tɜːn/|v. 转动；转弯；变成；n. 轮次;"+
  "twelve|/twelv/|num. 十二;twenty|/ˈtwenti/|num. 二十;twice|/twaɪs/|adv. 两次；两倍;two|/tuː/|num. 二；两个;uncomfortable|/ʌnˈkʌmftəbəl/|adj. 不舒服的；不自在的;under|/ˈʌndə/|prep. 在…下面；少于;"+
  "understanding|/ˌʌndəˈstændɪŋ/|n. 理解；adj. 善解人意的;unfortunate|/ʌnˈfɔːtʃənət/|adj. 不幸的；遗憾的;university|/ˌjuːnɪˈvɜːsəti/|n. 大学;unlike|/ʌnˈlaɪk/|prep. 不像；与…不同;until|/ənˈtɪl/|prep. 直到；conj. 直到…才;up|/ʌp/|adv. 向上；起来；prep. 沿着…向上;"+
  "us|/ʌs/|pron. 我们（宾格）;use|/juːz/|v. 使用；n. 用途;useful|/ˈjuːsfəl/|adj. 有用的;useless|/ˈjuːsləs/|adj. 没用的；无用的;v|/vɜːb/|n. 动词（v. 的缩写）;vegetable|/ˈvedʒtəbəl/|n. 蔬菜;"+
  "very|/ˈveri/|adv. 很；非常；adj. 正是的;village|/ˈvɪlɪdʒ/|n. 村庄；乡村;visit|/ˈvɪzɪt/|v. 拜访；参观；n. 访问;vitamin|/ˈvɪtəmɪn/|n. 维生素;wait|/weɪt/|v. 等；等待;wake|/weɪk/|v. 醒来；唤醒;"+
  "walk|/wɔːk/|v. 走路；散步；n. 散步;want|/wɒnt/|v. 想要；需要;warm|/wɔːm/|adj. 温暖的；热情的；v. 使暖和;was|/wɒz/|v. 是；在（be 的过去式，单数）;waste|/weɪst/|v. 浪费；n. 废物；adj. 废弃的;watch|/wɒtʃ/|v. 看；观看；n. 手表;"+
  "water|/ˈwɔːtə/|n. 水；v. 浇水;way|/weɪ/|n. 方式；路；方面;we|/wiː/|pron. 我们;we'll|/wiːl/|我们将（we will 的缩写）;we're|/wɪə/|我们是（we are 的缩写）;we've|/wiːv/|我们已经（we have 的缩写）;"+
  "weather|/ˈweðə/|n. 天气;week|/wiːk/|n. 周；星期;weekday|/ˈwiːkdeɪ/|n. 工作日；平日;weekend|/ˌwiːkˈend/|n. 周末;weekly|/ˈwiːkli/|adj. 每周的；adv. 每周;welcome|/ˈwelkəm/|int. 欢迎；v. 欢迎；adj. 受欢迎的;"+
  "well|/wel/|adv. 好地；adj. 健康的；int. 嗯；好吧;went|/went/|v. 去（go 的过去式）;were|/wɜː/|v. 是；在（be 的过去式，复数）;wet|/wet/|adj. 湿的；潮湿的;what|/wɒt/|pron. 什么；adj. 什么样的;what's|/wɒts/|是什么（what is 的缩写）;"+
  "when|/wen/|adv. 什么时候；conj. 当…时;whenever|/wenˈevə/|conj. 无论何时；每当;where|/weə/|adv. 哪里；在…的地方;which|/wɪtʃ/|pron. 哪一个；adj. 哪一个的;while|/waɪl/|conj. 当…时；然而；n. 一会儿;who|/huː/|pron. 谁;"+
  "whole|/həʊl/|adj. 整个的；全部的；n. 整体;why|/waɪ/|adv. 为什么;will|/wɪl/|aux. 将；会；愿意;with|/wɪð/|prep. 和…一起；用；带有;within|/wɪˈðɪn/|prep. 在…之内；不超过;without|/wɪˈðaʊt/|prep. 没有；不用;"+
  "woman|/ˈwʊmən/|n. 女人；女子;won't|/wəʊnt/|aux. 将不；不愿意（will not 的缩写）;wonder|/ˈwʌndə/|v. 想知道；好奇；n. 奇迹;word|/wɜːd/|n. 单词；话；消息;work|/wɜːk/|v. 工作；起作用；n. 工作;worried|/ˈwʌrid/|adj. 担心的；忧虑的;"+
  "worse|/wɜːs/|adj. 更糟的；更坏的;worth|/wɜːθ/|adj. 值得的；n. 价值;would|/wʊd/|aux. 会；愿意（委婉说法）;write|/raɪt/|v. 写；写作;wrong|/rɒŋ/|adj. 错误的；不对的；adv. 错误地;year|/jɪə/|n. 年；年份;"+
  "yes|/jes/|adv. 是的；对;yesterday|/ˈjestədeɪ/|adv. 昨天；n. 昨天;yet|/jet/|adv. 还；已经（否定或疑问句）；conj. 然而;you|/juː/|pron. 你；你们;you'll|/juːl/|你将（you will 的缩写）;you're|/jʊə/|你是（you are 的缩写）;"+
  "young|/jʌŋ/|adj. 年轻的;your|/jɔː/|adj. 你的；你们的;yourself|/jɔːˈself/|pron. 你自己;yuan|/juˈɑːn/|n. 元（人民币单位）;after|/ˈɑːftə/|prep. 在…之后；conj. 在…之后;but|/bʌt/|conj. 但是；prep. 除了;"+
  "catch|/kætʃ/|v. 抓住；赶上；听清;charge|/tʃɑːdʒ/|v. 收费；充电；n. 费用；电荷;from|/frɒm/|prep. 从；来自;list|/lɪst/|n. 名单；清单；v. 列出;maybe|/ˈmeɪbi/|adv. 也许；可能;raise|/reɪz/|v. 举起；提高；提出；养育;"+
  "too|/tuː/|adv. 也；太；过于;top|/tɒp/|n. 顶部；adj. 最高的；最好的;wear|/weə/|v. 穿；戴；磨损;economy|/ɪˈkɒnəmi/|n. 经济;millionaire|/ˌmɪljəˈneə/|n. 百万富翁;used|/juːst/|adj. 习惯于（used to）；v. 使用（过去式）;"+
  "going|/ˈɡəʊɪŋ/|v. 去（go 的进行式）；n. 离开;user|/ˈjuːzə/|n. 用户;someone|/ˈsʌmwʌn/|pron. 某人；有人;everybody|/ˈevribɒdi/|pron. 每个人；大家;anybody|/ˈenibɒdi/|pron. 任何人；有人;nothing|/ˈnʌθɪŋ/|pron. 没有什么；n. 无;"+
  "tuesday|/ˈtjuːzdeɪ/|n. 星期二;wednesday|/ˈwenzdeɪ/|n. 星期三;thursday|/ˈθɜːzdeɪ/|n. 星期四;january|/ˈdʒænjuəri/|n. 一月;february|/ˈfebruəri/|n. 二月;march|/mɑːtʃ/|n. 三月；v. 行进;"+
  "june|/dʒuːn/|n. 六月;july|/dʒuˈlaɪ/|n. 七月;august|/ˈɔːɡəst/|n. 八月;september|/sepˈtembə/|n. 九月;november|/nəʊˈvembə/|n. 十一月;december|/dɪˈsembə/|n. 十二月;"+
  "thirteen|/ˌθɜːˈtiːn/|num. 十三;fourteen|/ˌfɔːˈtiːn/|num. 十四;sixteen|/ˌsɪksˈtiːn/|num. 十六;seventeen|/ˌsevnˈtiːn/|num. 十七;eighteen|/ˌeɪˈtiːn/|num. 十八;nineteen|/ˌnaɪnˈtiːn/|num. 十九;"+
  "forty|/ˈfɔːti/|num. 四十;sixty|/ˈsɪksti/|num. 六十;seventy|/ˈsevnti/|num. 七十;eighty|/ˈeɪti/|num. 八十;ninety|/ˈnaɪnti/|num. 九十;hundred|/ˈhʌndrəd/|num. 一百;"+
  "thousand|/ˈθaʊzənd/|num. 一千";
var COMMON_DICT=null;
function commonDict(){
  if(COMMON_DICT)return COMMON_DICT;
  COMMON_DICT={};
  COMMON_DICT_TEXT.split(";").forEach(function(s){
    var p=s.split("|");
    if(p.length>=3)COMMON_DICT[p[0]]={word:p[0],phonetic:p[1],meaning:p[2]};
  });
  return COMMON_DICT;
}
var COURSE_WORD_INDEX=null;
function courseWordIndex(){
  if(COURSE_WORD_INDEX)return COURSE_WORD_INDEX;
  var idx={};
  dailyPool().forEach(function(w){ var k=w.word.trim().toLowerCase();
    if(!idx[k])idx[k]={word:w.word.trim(),phonetic:w.phonetic||"",meaning:w.meaning}; });
  allDailyExtras().forEach(function(x){
    String(x.words||"").split(";").forEach(function(s){ var p=s.split("|");
      if(p.length>=3){ var k=p[0].trim().toLowerCase();
        if(!idx[k])idx[k]={word:p[0].trim(),phonetic:p[1],meaning:p[2]}; } });
  });
  COURSE_WORD_INDEX=idx; return idx;
}
var IRREGULAR_FORMS={ate:"eat",went:"go",gone:"go",came:"come",took:"take",taken:"take",
  saw:"see",seen:"see",said:"say",got:"get",gotten:"get",made:"make",bought:"buy",
  taught:"teach",slept:"sleep",kept:"keep",left:"leave",felt:"feel",found:"find",
  knew:"know",known:"know",grew:"grow",grown:"grow",ran:"run",sat:"sit",spoke:"speak",
  spoken:"speak",wrote:"write",written:"write",children:"child",men:"man",women:"woman",
  better:"good",best:"good",worse:"bad",worst:"bad",caught:"catch",became:"become",
  worn:"wear",brought:"bring",thought:"think",told:"tell",gave:"give",given:"give",
  drank:"drink",drove:"drive",fell:"fall",forgot:"forget",forgotten:"forget",heard:"hear",
  held:"hold",lost:"lose",met:"meet",paid:"pay",rode:"ride",sang:"sing",sold:"sell",
  sent:"send",spent:"spend",stood:"stand",swam:"swim",understood:"understand",
  woke:"wake",won:"win",feet:"foot",teeth:"tooth",lives:"life",wives:"wife",
  knives:"knife",leaves:"leaf"};
function lemmaCandidates(w){
  w=String(w||"").toLowerCase().replace(/’/g,"'");
  var out=[],seen={};
  function push(x){ if(x&&!seen[x]){seen[x]=1;out.push(x);} }
  push(w);
  if(IRREGULAR_FORMS[w])push(IRREGULAR_FORMS[w]);
  if(/'s$/.test(w))push(w.slice(0,-2));
  if(/ies$/.test(w)&&w.length>4)push(w.slice(0,-3)+"y");
  if(/ied$/.test(w)&&w.length>4)push(w.slice(0,-3)+"y");
  if(/ier$/.test(w))push(w.slice(0,-3)+"y");
  if(/iest$/.test(w))push(w.slice(0,-4)+"y");
  if(/ing$/.test(w)&&w.length>=5){ var b=w.slice(0,-3); push(b); push(b+"e");
    if(/(.)\1$/.test(b))push(b.slice(0,-1));
    if(/y$/.test(b))push(b.slice(0,-1)+"ie"); }
  if(/ed$/.test(w)&&w.length>=4){ var b2=w.slice(0,-2); push(b2); push(w.slice(0,-1));
    if(/(.)\1$/.test(b2))push(b2.slice(0,-1)); }
  if(/est$/.test(w)&&w.length>5){ var b3=w.slice(0,-3); push(b3); push(b3+"e");
    if(/(.)\1$/.test(b3))push(b3.slice(0,-1)); }
  if(/er$/.test(w)&&w.length>4){ var b4=w.slice(0,-2); push(b4); push(b4+"e");
    if(/(.)\1$/.test(b4))push(b4.slice(0,-1)); }
  if(/ily$/.test(w))push(w.slice(0,-3)+"y");
  if(/ly$/.test(w)&&w.length>4)push(w.slice(0,-2));
  if(/es$/.test(w)&&w.length>3)push(w.slice(0,-2));
  if(/s$/.test(w)&&!/ss$/.test(w)&&w.length>3)push(w.slice(0,-1));
  return out;
}
function lookupWord(surface){
  var w=String(surface||"").toLowerCase().replace(/’/g,"'");
  var userMap={}, course=courseWordIndex(), dict=commonDict();
  ["a","b"].forEach(function(p){
    vocabOf(p).forEach(function(x){
      var k=x.word.trim().toLowerCase();
      if(!userMap[k]&&x.meaning)userMap[k]={word:x.word.trim(),
        phonetic:x.phonetic||phoneticOf(x.word,""),meaning:x.meaning,source:"单词本"};
    });
    wrongList(p).forEach(function(x){
      var k=x.word.trim().toLowerCase();
      if(!userMap[k]&&x.meaning)userMap[k]={word:x.word.trim(),
        phonetic:x.phonetic||phoneticOf(x.word,""),meaning:x.meaning,source:"错词本"};
    });
  });
  var cands=lemmaCandidates(w);
  for(var i=0;i<cands.length;i++){
    var c=cands[i], hit=userMap[c]||null, source=hit?hit.source:"";
    if(!hit&&course[c]){ hit=course[c]; source="课程核心词"; }
    if(!hit&&dict[c]){ hit=dict[c]; source="常用词"; }
    if(hit&&hit.meaning)return {word:hit.word,phonetic:hit.phonetic||phoneticOf(hit.word,""),
      meaning:hit.meaning,source:source,lemma:c,surface:w};
  }
  return null;
}
/* 把英文句子拆成可点单词（hl 为要加粗的目标词，可空）；标点和中文原样保留 */
function tapWords(text,hl){
  var forms=hl?wordForms(hl):null;
  return String(text==null?"":text).split(/([A-Za-z]+(?:['’][A-Za-z]+)?)/g).map(function(part,i){
    if(i%2===1){
      var norm=part.replace(/’/g,"'");
      var cls="tap-word"+(forms&&forms.indexOf(norm.toLowerCase())>=0?" hl":"");
      return '<span class="'+cls+'" data-tap-word="'+esc(norm)+'" title="点一下查释义">'+esc(part)+"</span>";
    }
    return esc(part);
  }).join("");
}
var wordPop=null; /* 当前释义小卡：{surface,addWord,phonetic,meaning}，只存内存 */
function closeWordPop(){
  wordPop=null;
  var box=$("wordpop"); if(box)box.innerHTML="";
  var on=document.querySelectorAll(".tap-word.on");
  for(var i=0;i<on.length;i++)on[i].classList.remove("on");
}
function openWordPop(span,sentence){
  closeWordPop();
  var surface=span.getAttribute("data-tap-word")||"";
  if(!surface)return;
  span.classList.add("on");
  var hit=lookupWord(surface);
  var display=hit?(hit.lemma===hit.surface?surface:hit.word):surface;
  var phonetic=hit?hit.phonetic:phoneticOf(surface,"");
  var meaning=hit?hit.meaning:"";
  wordPop={surface:surface,addWord:hit?hit.word:surface,phonetic:phonetic,meaning:meaning,sentence:sentence||null};
  var tag=!hit?"暂无释义":(hit.lemma!==hit.surface?surface+" 的原形":hit.source);
  var lines=meaning?parseMeaningLines(meaning).slice(0,3):[{pos:"",text:"暂无释义，先听发音"}];
  function addBtn(p){
    var inBook=vocabOf(p).some(function(x){
      return x.word.trim().toLowerCase()===wordPop.addWord.toLowerCase(); });
    return '<button data-act="wordpop-add" data-target="'+p+'" '+(inBook?"disabled":"")+">"+
      (inBook?"✓ 已在"+NAMES[p]+"本":"＋ 加入"+NAMES[p]+"本")+"</button>";
  }
  $("wordpop").innerHTML='<div class="wordpop" role="dialog" aria-label="'+esc(display)+' 的释义">'+
    '<div class="wp-head"><span class="wp-word">'+esc(display)+"</span>"+
      (phonetic?'<span class="wp-phon">'+esc(phonetic)+"</span>":"")+
      '<button class="wp-icon" data-act="wordpop-speak" aria-label="再读一遍 '+esc(surface)+'">'+SPK+"</button>"+
      '<button class="wp-icon" data-act="wordpop-close" aria-label="关闭释义">×</button></div>'+
    '<span class="wp-tag">'+esc(tag)+"</span>"+
    lines.map(function(l){
      return '<div class="wp-mean">'+(l.pos?'<span class="pos">'+esc(l.pos)+"</span>":"")+esc(l.text)+"</div>";
    }).join("")+
    '<div class="wp-actions">'+
    (wordPop.sentence&&wordPop.sentence.text&&wordPop.sentence.text.trim().toLowerCase()!==surface.toLowerCase()
      ?'<button data-act="wordpop-sentence">🔊 读整句</button>':"")+
    addBtn("a")+addBtn("b")+"</div></div>";
  /* 贴着点中的单词弹出：下方放不下就放上方，左右不超出屏幕 */
  var pop=$("wordpop").firstChild, r=span.getBoundingClientRect();
  var pw=pop.offsetWidth, ph=pop.offsetHeight;
  var left=Math.min(Math.max(10,r.left+r.width/2-pw/2),Math.max(10,window.innerWidth-pw-10));
  var top=r.bottom+8;
  if(top+ph>window.innerHeight-10)top=r.top-ph-8;
  if(top<10)top=10;
  pop.style.left=left+"px"; pop.style.top=top+"px";
  speak(surface,cardAccent); /* 打开自动读一遍，跟随英/美音、语速、发音人设置 */
}
window.addEventListener("scroll",function(){ if(wordPop)closeWordPop(); },{passive:true});
window.addEventListener("resize",function(){ if(wordPop)closeWordPop(); });

/* daily new words: deterministic by date, themed pool, skip already-learned-before-that-day */
var DAILY_POOL=null;
function dailyPool(){
  if(DAILY_POOL)return DAILY_POOL;
  var seen={},pool=[];
  function add(w){ var k=w.word.toLowerCase(); if(!seen[k]){seen[k]=1;pool.push({word:w.word,phonetic:w.phonetic||"",meaning:w.meaning});} }
  WORD_PACKS.forEach(function(pack){ pack.words.forEach(add); });
  allDailyLessons().forEach(function(l){ l.words.forEach(add); });
  DAILY_POOL=pool; return pool;
}
function hashStr(s){ var h=2166136261; for(var i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return Math.abs(h); }
function dailyWordsFor(date){
  var pool=dailyPool(); if(!pool.length)return []; var start=hashStr("duo-daily-"+date)%pool.length, step=37, out=[], seen={};
  var learned={};
  ["a","b"].forEach(function(p){ vocabOf(p).forEach(function(w){ if(w.addedDate&&w.addedDate<date)learned[w.word.toLowerCase()]=1; }); });
  for(var i=0;i<pool.length&&out.length<20;i++){
    var w=pool[(start+i*step)%pool.length], k=w.word.toLowerCase();
    if(seen[k]||learned[k])continue; seen[k]=1; out.push(w);
  }
  return out;
}
function recordWordPush(to,addedWords){
  if(!me||to===me||!addedWords.length)return;
  if(!Array.isArray(state.wordPushes))state.wordPushes=[];
  var t=todayStr(), now=Date.now(), entry=null;
  state.wordPushes.forEach(function(m){
    if(m.from===me&&m.to===to&&m.status==="sent"&&dateStrOfTs(m.ts)===t)entry=m;
  });
  if(!entry){
    entry={id:uid(),from:me,to:to,words:[],count:0,ts:now,status:"sent",statusTs:now};
    state.wordPushes.push(entry);
  }
  var seen={}; entry.words.forEach(function(w){seen[w.toLowerCase()]=1;});
  addedWords.forEach(function(w){ if(!seen[w.toLowerCase()]){seen[w.toLowerCase()]=1;entry.words.push(w);} });
  entry.words=entry.words.slice(0,200);
  entry.count=Math.max(entry.count||0,entry.words.length);
  entry.statusTs=now;
  state.wordPushes=state.wordPushes.slice(-60);
}
function importWords(words,targets,notBefore){
  var added=0,skipped=0,t=todayStr();
  targets.forEach(function(p){
    var addedHere=[];
    var map={}; vocabOf(p).forEach(function(w){ map[w.word.toLowerCase()]=w; });
    words.forEach(function(w){
      if(!isValidWordEntry(w))return;
      var key=w.word.trim().toLowerCase(); if(!key)return;
      var exist=map[key];
      if(exist){ skipped++; var filled=false; if(!exist.phonetic&&w.phonetic){exist.phonetic=w.phonetic;filled=true;} if(!exist.meaning&&w.meaning){exist.meaning=w.meaning;filled=true;} if(!exist.example&&w.example){exist.example=w.example;filled=true;} if(filled)exist.ts=Date.now(); return; }
      var vts=Math.max(Date.now(),((state.vocabDeleted&&state.vocabDeleted[p+":"+key])||0)+1);
      var item={id:p+":"+key,word:w.word.trim(),phonetic:w.phonetic||phoneticOf(w.word,""),meaning:w.meaning||"",
        box:0,due:"",introduced:"",notBefore:notBefore||t,added:vts,addedDate:t,ts:vts};
      state.vocab[p].push(item); map[key]=item; added++; addedHere.push(item.word);
    });
    recordWordPush(p,addedHere);
  });
  try{ queueSyllableAi(words); }catch(e){} /* v40.5 导入后后台补音节拆分，不阻塞导入 */
  return {added:added,skipped:skipped};
}
function parseImportText(text){
  var out=[],seen={};
  String(text||"").split(/\r?\n/).forEach(function(raw){
    var line=raw.trim(); if(!line)return;
    line=line.replace(/^\d+[.、)]\s*/,"");
    var phon="",m=line.match(/\/([^\/]{1,40})\//)||line.match(/\[([^\]]{1,40})\]/);
    if(m){ phon="/"+m[1].trim()+"/"; line=(line.slice(0,m.index)+" "+line.slice(m.index+m[0].length)).trim(); }
    var word="",meaning="";
    /* 先按「单词/词组 + 可选词性 + 中文释义」整行匹配，释义里的；不拆行，
       免得 "false adj. 错误的；假的" 被拆成单词 "false adj. 错误的"，
       "apple n. 苹果"（无音标）也能识别 */
    var sm=line.match(/^([A-Za-z][A-Za-z'’\-]*(?: [A-Za-z][A-Za-z'’\-]*)*?)\s+((?:(?:n|v|vt|vi|adj|adv|prep|pron|conj|num|art|int|aux)\.\s*)?[\u4e00-\u9fff].*)$/);
    if(sm){ word=sm[1].trim(); meaning=sm[2].trim(); }
    else{
      var parts=line.split(/\t|,|，|;|；|\s+[-—–]\s+|\s{2,}/).map(function(s){return s.trim();}).filter(Boolean);
      if(parts.length>=2){ word=parts[0]; meaning=parts.slice(1).join(" "); }
      else if(/^[A-Za-z][A-Za-z'’\- ]*$/.test(line)){ word=line; }
      else return;
    }
    word=word.replace(/\s+/g," ").trim();
    if(!/^[A-Za-z]/.test(word)||word.length>60)return;
    if(/^(word|单词|vocabulary|unit|chapter|lesson)\b/i.test(word)&&!meaning)return;
    var k=word.toLowerCase(); if(seen[k])return; seen[k]=1;
    meaning=meaning.replace(/\s*\/[^\/]*\/\s*$/,"").trim();
    out.push({word:word,phonetic:phon||phoneticOf(word,""),meaning:meaning});
  });
  return out.slice(0,2000);
}
function targetsFor(sel){ return sel==="both"?["a","b"]:sel==="partner"?[partner()]:[me]; }
function targetLabel(sel){ return sel==="both"?"两人":sel==="partner"?NAMES[partner()]:NAMES[me]; }
/* ===== v40.8 粘贴识别文本导入（一期）=====
   流程：粘贴原文 ->（可选）AI 结构化整理 -> 编辑预览 -> 用户确认才导入。
   AI 只分段/分类/提取：提示词禁止改写、补写、纠正拼写；前端用词元多重集校验，
   整理稿出现原文没有的词元（英文词/数字/汉字）即整批拒绝、保留原文；
   缺失词元超过 35% 同样拒绝，超过 5% 给出提醒由用户对照原文核对。
   导入永远使用用户确认的编辑稿，不直接使用 AI 原始返回。 */
var PASTE_TYPES=[["words","单词表"]]; /* v40.37 统一导入区拆分：这里只留单词表，其余类型在各自功能区拍照 */
function pasteTypeLabel(id){ var t=PASTE_TYPES.filter(function(x){return x[0]===id;})[0]; return t?t[1]:"单词表"; }
function pasteTokens(text){
  var m=String(text||"").toLowerCase().match(/[a-z]+(?:['’][a-z]+)?|\d+(?:\.\d+)?|[\u4e00-\u9fff]/g);
  return m||[];
}
function pasteValidate(original,organized){
  var orig=pasteTokens(original), org=pasteTokens(organized), bag={}, added=[];
  orig.forEach(function(t){ bag[t]=(bag[t]||0)+1; });
  org.forEach(function(t){
    if(bag[t]>0)bag[t]--;
    else if(added.indexOf(t)<0)added.push(t);
  });
  var missing=0; Object.keys(bag).forEach(function(k){ missing+=bag[k]; });
  var missingRatio=orig.length?missing/orig.length:0;
  return {ok:added.length===0&&missingRatio<=0.35,added:added.slice(0,8),
    missing:missing,missingRatio:missingRatio,origCount:orig.length,orgCount:org.length};
}
function pasteChunks(text,limit){
  limit=limit||3200;
  var lines=String(text||"").split(/\r?\n/), chunks=[], cur="";
  function pushCur(){ if(cur.trim())chunks.push(cur); cur=""; }
  lines.forEach(function(line){
    while(line.length>limit){ /* 超长单行按句号附近切，找不到就硬切 */
      pushCur();
      var cut=line.lastIndexOf(". ",limit);
      if(cut<limit*0.5)cut=limit; else cut+=1;
      chunks.push(line.slice(0,cut)); line=line.slice(cut);
    }
    if(cur&&cur.length+1+line.length>limit)pushCur();
    cur=cur?cur+"\n"+line:line;
  });
  pushCur();
  return chunks.length?chunks:[""];
}
function pasteParseAi(reply){
  var t=String(reply||"").replace(/```(?:json)?/gi,"").trim();
  var a=t.indexOf("{"), b=t.lastIndexOf("}");
  if(a<0||b<=a)return null;
  try{ var o=JSON.parse(t.slice(a,b+1));
    return (o&&typeof o.text==="string"&&o.text.trim())?o.text:null;
  }catch(e){ return null; }
}
function pastePrompt(type,chunk){
  var guide={
    words:"整理成单词表：一行一个词，保留原文已有的音标、词性、中文意思；原文没有的音标或意思不要补。",
    trans:"整理成翻译原文：按原文段落分段，保留全部英文句子。",
    essay:"整理成作文题目：题目与写作要求分行保留，不要补写要求。",
    reading:"整理成阅读材料：文章按段落分段，题目与 A/B/C/D 选项逐行保留编号。",
    long:"整理成长难句：每句一行，保留原文已有的中文对照（如有）。",
    grammar:"整理成语法题：每题一行，选项逐行保留编号，不要给出答案或解析。"
  }[type]||"按原文结构分段整理。";
  return "你是文本整理工具。下面是用户从纸质资料识图粘贴的文本，请只做分段、分类、提取整理。\n"+
    "严格规则：1) 不得改写、纠正拼写、补写或翻译任何内容；2) 不得添加原文没有的标题、标签、编号、音标、释义；"+
    "3) 原文的每个英文词、数字、汉字都必须原样保留，只允许调整换行、空格和分组顺序；"+
    "4) 只输出 JSON，不要解释，格式 {\"text\":\"整理后的文本\"}。\n整理目标："+guide+"\n【原文】\n"+chunk;
}
function pasteSyncFromDom(){
  var r=$("pasteRaw"), e=$("pasteEdited");
  if(r)pasteRaw=r.value;
  if(e)pasteEdited=e.value;
}
function pasteSetPreview(edited,warn){
  pasteEdited=edited; pasteReady=true; pasteRawAtPreview=pasteRaw;
  pasteOwner=me; pasteOwnerRoom=room; pasteWarn=warn||""; pasteErr="";
}
function pasteOrganize(){
  pasteSyncFromDom();
  var raw=pasteRaw.trim();
  if(!raw){ toast("先粘贴识别文本"); return; }
  if(pasteBusy)return;
  var owner=me, ownerRoom=room, ownerGen=roomGen, type="words", chunks=pasteChunks(raw,3200), out=[], warns=[];
  pasteBusy=true; pasteErr=""; pasteWarn=""; pasteProgress="AI 整理中 0/"+chunks.length; importOpen=true; render();
  function step(i){
    if(i>=chunks.length){
      pasteBusy=false; pasteProgress="";
      if(owner!==me||ownerRoom!==room||ownerGen!==roomGen){ pasteErr="整理期间切换了身份或房间，结果已丢弃，请重新整理"; render(); return; }
      pasteRaw=raw;
      pasteSetPreview(out.join("\n"),warns.join("；"));
      render(); toast("整理完成，请对照原文核对编辑稿，确认后再导入");
      return;
    }
    pasteProgress="AI 整理中 "+i+"/"+chunks.length;
    var pel=$("pasteProgress"); if(pel)pel.textContent=pasteProgress+"（串行处理，避免触发限流）";
    aiCall("chat",[{role:"user",content:pastePrompt(type,chunks[i])}],{room:ownerRoom,gen:ownerGen,me:owner}).then(function(reply){
      if(ownerRoom!==room||ownerGen!==roomGen)throw new Error("整理期间切换了房间，结果已丢弃");
      var text=pasteParseAi(reply);
      if(text===null)throw new Error("AI 返回格式无法解析，原文已保留，可重试或改用「用原文预览」");
      var v=pasteValidate(chunks[i],text);
      if(v.added.length)throw new Error("AI 整理稿出现原文没有的内容（"+v.added.join("、")+"），已拒绝采用，原文保留");
      if(!v.ok)throw new Error("AI 整理稿缺失原文内容过多（约 "+Math.round(v.missingRatio*100)+"%），已拒绝采用，原文保留");
      if(v.missingRatio>0.05)warns.push("第 "+(i+1)+" 段约缺失 "+Math.round(v.missingRatio*100)+"% 词元，请对照原文补齐");
      out.push(text.trim());
      setTimeout(function(){ step(i+1); },i+1<chunks.length?3200:0);
    }).catch(function(e){
      pasteBusy=false; pasteProgress="";
      pasteErr=(e&&e.message)||"AI 整理失败，原文已保留";
      render();
    });
  }
  step(0);
}

/* ===== v40.34 拍照 OCR（DeepSeek，经新加坡 ocr-proxy 中转，Key 在后端 Secrets）=====
   图片先在前端压缩（最长边 2200、JPEG 0.85）再以 FormData{room,file} 发送；
   识别文本只填入①原始文本框，走现有 AI 整理/编辑预览/确认导入流程，未经确认不写库。 */
function ocrCleanText(t){
  return String(t||"")
    .replace(/<\|ref\|>[\s\S]*?<\|\/ref\|>/g,"")
    .replace(/<\|box\|>[\s\S]*?<\|\/box\|>/g,"")
    .replace(/<\|[^>]*\|>/g,"")
    .replace(/\n{3,}/g,"\n\n").trim();
}
function ocrExtractText(data){
  if(!data)return "";
  if(typeof data.text==="string")return ocrCleanText(data.text);
  if(Array.isArray(data.pages))return ocrCleanText(data.pages.map(function(pg){return (pg&&pg.text)||"";}).join("\n"));
  if(data.data)return ocrExtractText(data.data);
  return "";
}
function ocrCompressImage(file){
  return new Promise(function(resolve,reject){
    function draw(src,w,h){
      var scale=Math.min(1,2200/Math.max(w,h));
      var c=document.createElement("canvas");
      c.width=Math.max(1,Math.round(w*scale)); c.height=Math.max(1,Math.round(h*scale));
      c.getContext("2d").drawImage(src,0,0,c.width,c.height);
      if(c.toBlob)c.toBlob(function(b){ b?resolve(b):reject(new Error("图片压缩失败")); },"image/jpeg",0.85);
      else reject(new Error("当前浏览器不支持图片压缩"));
    }
    if(typeof createImageBitmap==="function"){
      createImageBitmap(file,{imageOrientation:"from-image"}).then(function(bmp){ draw(bmp,bmp.width,bmp.height); })
      .catch(function(){ createImageBitmap(file).then(function(bmp){ draw(bmp,bmp.width,bmp.height); }).catch(function(){ reject(new Error("图片读取失败，换一张试试")); }); });
    }else{
      var url=URL.createObjectURL(file), img=new Image();
      img.onload=function(){ draw(img,img.naturalWidth,img.naturalHeight); URL.revokeObjectURL(url); };
      img.onerror=function(){ URL.revokeObjectURL(url); reject(new Error("图片读取失败，换一张试试")); };
      img.src=url;
    }
  });
}
function ocrBtnsHtml(target){
  return '<div class="row" style="margin-top:6px">'+
    '<label class="btn sm ghost" style="cursor:pointer">📷 拍照识别<input type="file" class="hidden ocr-input" data-ocr-target="'+target+'" accept="image/*" capture="environment"></label>'+
    '<label class="btn sm ghost" style="cursor:pointer">🖼 相册选图<input type="file" class="hidden ocr-input" data-ocr-target="'+target+'" accept="image/*"></label></div>'+
    '<p class="muted small ocr-status" data-ocr-status="'+target+'" style="margin:4px 0 0;display:none"></p>';
}
function ocrSetStatus(target,msg,isErr){
  if(!target)return;
  var els=document.querySelectorAll('[data-ocr-status="'+target+'"]');
  for(var i=0;i<els.length;i++){ els[i].textContent=msg||""; els[i].style.display=msg?"":"none";
    els[i].style.color=isErr?"var(--coral,#d95f4b)":""; }
}
function ocrTargetMax(target){
  var el=document.getElementById(target);
  if(el&&el.maxLength>0)return el.maxLength;
  if(target==="essayTopic"||target==="essayReq")return 500;
  if(target==="essayText"||target.indexOf("write-")===0)return 4000;
  return 2000;
}
function ocrTargetCur(target){
  var el=document.getElementById(target);
  if(el)return el.value||"";
  if(target==="essayTopic")return essayDraft.topic||"";
  if(target==="essayReq")return essayDraft.req||"";
  if(target==="essayText")return essayDraft.text||"";
  if(target==="trgSrc")return trgDraft.src||"";
  if(target==="trgDst")return trgDraft.dst||"";
  if(target==="aiChatInput")return aiDraftChat||"";
  if(target==="dictInput")return dictQ||"";
  if(target==="importText")return importTextDraft||"";
  if(target.indexOf("write-")===0)return writeDraft[me+":"+target.slice(6)]||"";
  if(target.indexOf("trans-")===0)return transDraft[me+":"+target.slice(6)]||"";
  if(target.indexOf("examOcr-")===0)return examOcrDraft[target.slice(8)]||"";
  return "";
}
function ocrApplyToTarget(target,text){
  var cur=ocrTargetCur(target), max=target==="importText"?20000:ocrTargetMax(target);
  var next=cur.trim()?cur.replace(/\s+$/,"")+"\n"+text:text;
  var truncated=next.length>max; next=next.slice(0,max);
  if(target==="essayTopic"){ essayDraft.topic=next; essayDraftPersist(); }
  else if(target==="essayReq"){ essayDraft.req=next; essayDraftPersist(); }
  else if(target==="essayText"){ essayDraft.text=next; essayDraftPersist(); }
  else if(target==="trgSrc"){ trgDraft.src=next; trgDraftPersist(); }
  else if(target==="trgDst"){ trgDraft.dst=next; trgDraftPersist(); }
  else if(target==="aiChatInput")aiDraftChat=next;
  else if(target==="dictInput")dictQ=next;
  else if(target==="importText")importTextDraft=next;
  else if(target.indexOf("write-")===0){ var wid=target.slice(6); writeDraft[me+":"+wid]=next; draftSaveSoon(me,"write",wid,{text:next}); }
  else if(target.indexOf("trans-")===0){ var tid=target.slice(6); transDraft[me+":"+tid]=next; draftSaveSoon(me,"trans",tid,{text:next}); }
  else if(target.indexOf("examOcr-")===0)examOcrDraft[target.slice(8)]=next;
  var el=document.getElementById(target);
  if(el){ el.value=next;
    if(target==="essayText"){ var wc=$("essayWordCount"); if(wc)wc.textContent=essayWords(next);
      var wh=$("essayWordHint"); if(wh)wh.textContent=essayWordHint(essayTypeOf(essayType),essayWords(next)); } }
  return truncated;
}
function ocrRecognize(file,target){
  if(!file||ocrBusy||(target?false:pasteBusy))return;
  if(file.type&&file.type.indexOf("image/")!==0){ toast("请选择图片文件"); return; }
  if(!target)pasteSyncFromDom();
  var owner=me, ownerRoom=room, ownerGen=roomGen;
  ocrBusy=true;
  if(target){ ocrSetStatus(target,"图片压缩中…"); }
  else { pasteErr=""; pasteWarn=""; pasteProgress="图片压缩中…"; importOpen=true; render(); }
  ocrCompressImage(file).then(function(blob){
    if(owner!==me||ownerRoom!==room||ownerGen!==roomGen)throw new Error("识别期间切换了身份或房间，结果已丢弃");
    if(target)ocrSetStatus(target,"文字识别中…（约需几秒到几十秒）");
    else { pasteProgress="文字识别中…（约需几秒到几十秒）";
      var pel=$("pasteProgress"); if(pel)pel.textContent=pasteProgress; }
    var fd=new FormData();
    fd.append("room",ownerRoom);
    fd.append("file",blob,"ocr.jpg");
    var ctl=(typeof AbortController!=="undefined")?new AbortController():null;
    var timer=ctl?setTimeout(function(){try{ctl.abort();}catch(e){}},120000):null;
    return fetch(SB_URL+"/functions/v1/ocr-proxy",{
      method:"POST",
      headers:{apikey:SB_KEY,Authorization:"Bearer "+SB_KEY},
      body:fd, signal:ctl?ctl.signal:undefined
    }).then(function(res){
      if(timer)clearTimeout(timer);
      return res.text().then(function(txt){
        var data=null; try{ data=JSON.parse(txt); }catch(e){}
        if(!res.ok)throw new Error((data&&(data.error||data.message))||("识别失败（"+res.status+"），请重试"));
        return data;
      });
    }).catch(function(e){ if(timer)clearTimeout(timer);
      if(e&&e.name==="AbortError")throw new Error("识别超时，请换一张更清晰/更小的图重试");
      throw e; });
  }).then(function(data){
    ocrBusy=false;
    if(owner!==me||ownerRoom!==room||ownerGen!==roomGen){
      if(target){ ocrSetStatus(target,"识别期间切换了身份或房间，结果已丢弃，请重新识别",true); }
      else { pasteProgress=""; pasteErr="识别期间切换了身份或房间，结果已丢弃，请重新识别"; render(); }
      return; }
    var text=ocrExtractText(data);
    if(!text){
      if(target)ocrSetStatus(target,"没识别到文字，换一张更清晰、光线更好的图试试",true);
      else { pasteProgress=""; pasteErr="没识别到文字，换一张更清晰、光线更好的图试试"; render(); }
      return; }
    if(target){
      var cut=ocrApplyToTarget(target,text);
      ocrSetStatus(target,"识别完成，已填入上方输入框（已有内容时追加在后面），核对后再继续"+(cut?"；过长已按输入框上限截断":""));
      toast("识别完成，已填入"+(cut?"（过长已截断）":""));
      return; }
    pasteProgress="";
    var truncated=text.length>20000;
    pasteRaw=text.slice(0,20000); pasteEdited=""; pasteReady=false; pasteRawAtPreview="";
    render();
    toast("识别完成"+(truncated?"（过长已截断）":"")+"，核对原文后点「AI 结构化整理」");
  }).catch(function(e){
    ocrBusy=false;
    var msg=(e&&e.message)||"识别失败，请重试";
    if(target)ocrSetStatus(target,msg,true);
    else { pasteProgress=""; pasteErr=msg; render(); }
  });
}
function pasteHtml(){
  pasteType="words";
  var words=pasteType==="words"&&pasteReady?parseImportText(pasteEdited):[];
  var busy=pasteBusy||ocrBusy;
  var h=''+'<h3 style="margin-top:16px">📋 拍照 / 粘贴单词表导入</h3>'+
    '<p class="muted small">拍单词表或选相册图片直接识别，也可以粘贴文字。识别结果先填入原文框核对，AI 只分段整理、不改写原文；点确认才导入，未经确认不写库。翻译、作文、阅读、长难句、语法请到课程对应功能区拍照。</p>'+
    '<div class="row" style="margin-top:10px">'+
    '<label class="btn sm grow" style="cursor:pointer;text-align:center'+(busy?";opacity:.5;pointer-events:none":"")+'">📷 拍照识别<input type="file" id="ocrCamera" accept="image/*" capture="environment" class="hidden" '+(busy?"disabled":"")+"></label>"+
    '<label class="btn sm line grow" style="cursor:pointer;text-align:center'+(busy?";opacity:.5;pointer-events:none":"")+'">🖼 相册选图<input type="file" id="ocrFile" accept="image/*" class="hidden" '+(busy?"disabled":"")+"></label></div>"+

    '<label class="fl" for="pasteRaw">① 原始粘贴文本（始终保留，可对照）</label>'+
    '<textarea id="pasteRaw" maxlength="20000" placeholder="拍照识别结果会出现在这里，也可以直接粘贴文字…" style="min-height:110px">'+esc(pasteRaw)+"</textarea>"+
    '<div class="row" style="margin-top:10px">'+
    '<button class="btn sm grow" data-act="paste-organize" '+(busy?"disabled":"")+">"+(pasteBusy?"🤖 AI 整理中…":"🤖 AI 结构化整理")+"</button>"+
    '<button class="btn sm line grow" data-act="paste-raw-preview" '+(busy?"disabled":"")+'>用原文预览（不用 AI）</button>'+
    '<button class="btn sm ghost" data-act="paste-clear" '+(busy?"disabled":"")+'>清空</button></div>';
  if(pasteProgress)h+='<p class="muted small" id="pasteProgress" style="margin-top:8px">'+esc(pasteProgress)+"（串行处理，避免触发限流）</p>";
  if(pasteErr)h+='<p class="muted small" style="margin-top:8px;color:var(--coral,#d95f4b)">⚠️ '+esc(pasteErr)+"</p>";
  if(pasteWarn)h+='<p class="muted small" style="margin-top:8px">⚠️ '+esc(pasteWarn)+"</p>";
  h+='<label class="fl" for="pasteEdited">② 编辑预览（导入以这里确认的文本为准）</label>'+
    '<textarea id="pasteEdited" maxlength="20000" placeholder="点「AI 结构化整理」或「用原文预览」后，这里出现可编辑的整理稿…" style="min-height:110px">'+esc(pasteEdited)+"</textarea>";
  if(pasteReady&&pasteType==="words"){
    h+='<p style="margin-top:10px"><b>预览：识别到 '+words.length+" 个单词</b>，将导入给 "+targetLabel(importTarget)+"（已有词自动跳过）</p>"+
      words.slice(0,10).map(function(w){return '<div class="wrow"><div class="grow"><span class="w">'+esc(w.word)+'</span> <span class="p">'+esc(w.phonetic)+'</span><div class="m">'+esc(normPos(w.meaning))+"</div></div></div>";}).join("")+
      (words.length>10?'<p class="muted small">…还有 '+(words.length-10)+" 个</p>":"");
  }
  if(pasteReady){
    var label=pasteType==="words"?("确认导入 "+words.length+" 个给"+targetLabel(importTarget))
      :pasteType==="trans"?"确认填入翻译批改原文"
      :pasteType==="essay"?"确认填入作文批改题目"
      :"复制整理结果（不写入题库）";
    h+='<div class="row" style="margin-top:12px"><button class="btn grow" data-act="paste-confirm" '+(busy||(pasteType==="words"&&!words.length)?"disabled":"")+">"+label+"</button>"+
      (pasteType==="words"||pasteType==="trans"||pasteType==="essay"
        ?'<button class="btn line" data-act="paste-copy">⧉ 复制整理稿</button>':"")+"</div>";
    if(pasteType==="reading"||pasteType==="long"||pasteType==="grammar")
      h+='<p class="muted small" style="margin-top:6px">这类内容目前没有自建题库存储，只提供整理与复制，不会写入题库。</p>';
  }
  return h;
}
function pasteConfirm(){
  pasteSyncFromDom();
  if(!pasteReady||!pasteEdited.trim()){ toast("先生成编辑预览再确认"); return; }
  if((pasteOwner&&pasteOwner!==me)||(pasteOwnerRoom&&pasteOwnerRoom!==room)){ toast("身份或房间已切换，请重新生成预览再导入"); return; }
  if(pasteRaw!==pasteRawAtPreview){ toast("原文已改动，请重新生成预览，避免导入旧稿"); render(); return; }
  var text=pasteEdited.trim();
  if(pasteType==="words"){
    var words=parseImportText(text);
    if(!words.length){ toast("编辑稿里没识别到单词，检查一下格式"); return; }
    var r=importWords(words,targetsFor(importTarget),todayStr());
    pasteReady=false; pasteEdited=""; if(r.added>0)preserveQueue(targetsFor(importTarget)); saveSoon(); render();
    toast("已导入给"+targetLabel(importTarget)+"：新增 "+r.added+" 个"+(r.skipped?"，跳过已有 "+r.skipped+" 个":""));
    return;
  }
  if(pasteType==="trans"){
    trgLoadDraft();
    if(trgDraft.src.trim()&&trgDraft.src.trim()!==text){
      showModal('<h2 style="margin-top:0">翻译批改已有原文草稿</h2><p class="muted">填入会覆盖现有草稿。可以选择追加到现有原文后面，或确认替换。取消则什么都不改。</p>'+
        '<div class="row" style="margin-top:14px"><button class="btn grow" data-act="paste-trans-append">追加到现有原文</button>'+
        '<button class="btn coral grow" data-act="paste-trans-replace">确认替换</button>'+
        '<button class="btn line grow" data-act="modal-close">取消</button></div>');
      return;
    }
    pasteFillTrans("replace"); return;
  }
  if(pasteType==="essay"){
    essayLoadDraft();
    if(essayDraft.topic.trim()&&essayDraft.topic.trim()!==text){
      showModal('<h2 style="margin-top:0">作文批改已有题目草稿</h2><p class="muted">填入会覆盖现有题目。可以选择追加到现有题目后面，或确认替换。取消则什么都不改。</p>'+
        '<div class="row" style="margin-top:14px"><button class="btn grow" data-act="paste-essay-append">追加到现有题目</button>'+
        '<button class="btn coral grow" data-act="paste-essay-replace">确认替换</button>'+
        '<button class="btn line grow" data-act="modal-close">取消</button></div>');
      return;
    }
    pasteFillEssay("replace"); return;
  }
  copyText(text,pasteTypeLabel(pasteType)+"整理结果已复制（未写入题库）");
}
function pasteFillTrans(mode){
  trgLoadDraft();
  var text=pasteEdited.trim();
  var next=mode==="append"&&trgDraft.src.trim()?trgDraft.src.trim()+"\n"+text:text;
  var cut=next.length>2000;
  trgDraftFor=me; trgDraft.src=next.slice(0,2000); trgDraftPersist();
  closeModal(); stopSpeak(); tab="course"; courseSub="trans"; courseMode="list"; render(); scrollTopNow();
  toast(cut?"原文已填入翻译批改（超过 2000 字符已截断，请分段练习）":"原文已填入翻译批改，写完译文点开始批改");
}
function pasteFillEssay(mode){
  essayLoadDraft();
  var text=pasteEdited.trim();
  var next=mode==="append"&&essayDraft.topic.trim()?essayDraft.topic.trim()+"\n"+text:text;
  var cut=next.length>500;
  essayDraftFor=me; essayDraft.topic=next.slice(0,500); essayDraftPersist();
  closeModal(); stopSpeak(); tab="course"; courseSub="essay"; courseMode="list"; render(); scrollTopNow();
  toast(cut?"题目已填入作文批改（超过 500 字符已截断，请精简）":"题目已填入作文批改，写完正文点开始批改");
}

/* ---------- render ---------- */
function svgIcon(paths){return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';}
var SPK='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.4 5.6a9 9 0 0 1 0 12.8"/></svg>';
var STAR='<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M12 3.6l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.3 6.9 19l1.1-5.6-4.2-3.9 5.7-.7z"/></svg>';
var LOCK='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>';
var PENCIL='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 4.5l3 3L8 19l-4 1 1-4z"/></svg>';
var TABS=[["today",svgIcon('<rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M4 10.2h16"/><path d="M8.5 3.5v4"/><path d="M15.5 3.5v4"/><circle cx="12" cy="15.2" r="1.4" fill="currentColor" stroke="none"/>'),"今日"],
["vocab",svgIcon('<path d="M12 6.2C10 4.7 7 4.2 4 4.2v13.6c3 0 6 .5 8 2 2-1.5 5-2 8-2V4.2c-3 0-6 .5-8 2z"/><path d="M12 6.2v13.6"/>'),"单词"],
["course",svgIcon('<path d="M4.5 15.5v-2.7a7.5 7.5 0 0 1 15 0v2.7"/><rect x="3.2" y="14" width="4.2" height="6.4" rx="2.1"/><rect x="16.6" y="14" width="4.2" height="6.4" rx="2.1"/>'),"课程"],
["records",svgIcon('<path d="M5.5 20v-6.5"/><path d="M12 20V5"/><path d="M18.5 20v-9.5"/>'),"记录"],
["plan",svgIcon('<path d="M9 4.2 3.6 6.2v13.6L9 17.8l6 2 5.4-2V4.2L15 6.2z"/><path d="M9 4.2v13.6"/><path d="M15 6.2v13.6"/>'),"计划"]];
var lastNavTab=null;
function renderNav(){
  if(tab===lastNavTab&&$("nav").firstChild)return; /* v40.57 导航没变不重建，免得滑动/点按中途换掉按钮 */
  lastNavTab=tab;
  $("nav").innerHTML=TABS.map(function(t){
    return '<button data-act="tab" data-tab="'+t[0]+'" class="'+(tab===t[0]?"on":"")+'"><span class="ic">'+t[1]+"</span>"+t[2]+"</button>";
  }).join("");
}
var lastRenderHtml=null,lastRenderTab="";
function render(){
  if(state&&room&&me)saveAllProgress(); /* v40.59 每次渲染落盘三处分组进度，退出/刷新不丢 */
  if(!state||!room||!me){ document.body.classList.remove("vocab-study");document.body.classList.remove("vocab-focus");document.body.classList.remove("spell-focus"); renderNav(); $("app").innerHTML=""; lastRenderHtml=null; window.__duoBooted=true; showOnboarding(); return; }
  /* 防回弹：记下当前滚动位置和视口内卡片的位置，重渲染后原样恢复，
     点按钮、详情展开、切词、同步刷新都不跳；只有进入新页面才滚顶 */
  var appEl=$("app"), prevY=window.scrollY||0, prevH=appEl.offsetHeight;
  /* v38.5 同步/后台 render 不打断输入：记住聚焦输入框的内容与选区，渲染后恢复。
     主动点发送时焦点已离开输入框，不会把已发送内容恢复回来。 */
  var focusSnap=null;
  try{
    var ae=document.activeElement;
    if(ae&&ae.id&&appEl.contains(ae)&&/^(INPUT|TEXTAREA)$/.test(ae.tagName)&&
       !/^(checkbox|radio|file|button|submit)$/.test(ae.type||""))
      focusSnap={id:ae.id,value:ae.value,start:ae.selectionStart,end:ae.selectionEnd};
  }catch(e){}
  var anchorId="", anchorTop=0;
  var keepExact=keepScrollOnce; keepScrollOnce=false;
  var preserveInner=preserveInnerOnce; preserveInnerOnce=false;
  /* v40.57 精确锚点：记下视口内元素在 #app 里的结构路径与签名，重渲染后按路径找回同一元素
     对齐位置。旧办法只锚最近的带 id 祖先（常是整张大卡），卡内内容高度变化时视口仍会跳。 */
  var anchorPath=null,anchorSig="",anchorPathTop=0;
  if(prevY>4&&!keepExact){
    try{
      var probeYs=[Math.min(window.innerHeight*0.3,260),Math.min(window.innerHeight*0.5,420),120];
      for(var pi=0;pi<probeYs.length&&!anchorPath;pi++){
        var mid=document.elementFromPoint(window.innerWidth/2,probeYs[pi]);
        if(!mid||!appEl.contains(mid)||mid===appEl)continue;
        var path=[],node=mid;
        while(node&&node!==appEl){
          var par=node.parentNode; if(!par)break;
          path.unshift(Array.prototype.indexOf.call(par.children,node));
          node=par;
        }
        if(node===appEl&&path.length){
          anchorPath=path;
          anchorSig=mid.tagName+"|"+(mid.className&&mid.className.baseVal!==undefined?mid.className.baseVal:(mid.className||""))+"|"+String(mid.textContent||"").slice(0,48);
          anchorPathTop=mid.getBoundingClientRect().top;
        }
        var anchorEl=mid.closest?mid.closest("[id]"):null;
        if(anchorEl&&anchorEl.id&&anchorEl.id!=="app"&&anchorEl.id!=="wordpop"&&anchorEl.id!=="modal"&&appEl.contains(anchorEl)){
          anchorId=anchorEl.id; anchorTop=anchorEl.getBoundingClientRect().top;
        }
      }
    }catch(e){}
  }
  /* v40.57 内层滚动区位置保留：横向标签条/拼写选词列表任何 render 都保留；
     专注页/单词详情内层只在后台刷新时保留（切词时照常回顶） */
  var innerScrolls=[];
  try{
    var innerSels=preserveInner?[".rec-tabs",".spell-list",".vf-body",".wc-body"]:[".rec-tabs",".spell-list"];
    innerSels.forEach(function(sel){
      var els=appEl.querySelectorAll(sel);
      for(var ii=0;ii<els.length;ii++)
        if(els[ii].scrollTop||els[ii].scrollLeft)innerScrolls.push({sel:sel,idx:ii,top:els[ii].scrollTop,left:els[ii].scrollLeft});
    });
  }catch(e){}
  $("topSub").textContent=NAMES[me]+" × "+NAMES[partner()]+" · 房间 "+room+" · v40.71";
  document.body.classList.toggle("vocab-study",tab==="vocab"); /* v40.3 单词页一屏布局作用域，离开即恢复 */
  if(tab!=="vocab"){vocabFocusExited=false;vocabFocusActive=false;wrongFocusActive=false;spellFocusActive=false;document.body.classList.remove("vocab-focus");}
  renderNav(); renderBanner();
  var nextHtml;
  try{
    if(tab==="today")nextHtml=viewToday();
    else if(tab==="vocab")nextHtml=viewVocab();
    else if(tab==="course")nextHtml=viewCourse();
    else if(tab==="records")nextHtml=viewRecords();
    else nextHtml=viewPlan();
  }catch(err){
    /* v40.71 渲染异常兜底：不留空白，本地数据不动，可重试 */
    nextHtml='<div class="card"><h2>页面没显示出来</h2><p class="muted">数据还在本机，没有丢。点下面重新加载试试；还不行就把这页截图发给小何。</p><p style="margin-top:12px"><button class="btn" data-act="reload-page">重新加载</button></p></div>';
  }
  window.__duoBooted=true;
  /* v40.57 内容与上次渲染完全相同时不替换 DOM：同步完成/轮询等后台刷新大多内容没变，
     以前照样整页重建，滑动中途就会跳一下、惯性被打断、内层滚动和展开状态全丢。
     跳过替换后滚动、输入、录音播放、展开的 details 都原样保留。 */
  if(nextHtml===lastRenderHtml&&tab===lastRenderTab&&appEl.firstChild){
    document.body.classList.toggle("vocab-focus",tab==="vocab"&&(vocabFocusActive||wrongFocusActive||spellFocusActive));
    document.body.classList.toggle("spell-focus",tab==="vocab"&&spellFocusActive);
    return;
  }
  lastRenderHtml=nextHtml; lastRenderTab=tab;
  appEl.innerHTML=nextHtml;
  try{
    innerScrolls.forEach(function(rec){
      var els=appEl.querySelectorAll(rec.sel),el=els[rec.idx];
      if(el){ el.scrollTop=rec.top; el.scrollLeft=rec.left; }
    });
  }catch(e){}
  document.body.classList.toggle("vocab-focus",tab==="vocab"&&(vocabFocusActive||wrongFocusActive||spellFocusActive));
  document.body.classList.toggle("spell-focus",tab==="vocab"&&spellFocusActive); /* v40.48 朗读条拼写时移位 */
  /* 内容变矮时先撑住旧高度，避免浏览器把滚动位置钳制回去造成回弹；变高时清掉 */
  if(prevY>4&&appEl.offsetHeight<prevH)appEl.style.minHeight=prevH+"px";
  else if(appEl.offsetHeight>=prevH)appEl.style.minHeight="";
  var anchored=false;
  if(anchorPath){
    try{
      var node2=appEl;
      for(var ai=0;ai<anchorPath.length&&node2;ai++)node2=node2.children[anchorPath[ai]];
      if(node2){
        var sig2=node2.tagName+"|"+(node2.className&&node2.className.baseVal!==undefined?node2.className.baseVal:(node2.className||""))+"|"+String(node2.textContent||"").slice(0,48);
        if(sig2===anchorSig){
          anchored=true;
          var delta2=node2.getBoundingClientRect().top-anchorPathTop;
          if(Math.abs(delta2)>1)window.scrollTo(0,(window.scrollY||0)+delta2);
        }
      }
    }catch(e){}
  }
  if(!anchored&&anchorId){
    var nextAnchor=document.getElementById(anchorId);
    if(nextAnchor){
      anchored=true;
      var delta=nextAnchor.getBoundingClientRect().top-anchorTop;
      if(Math.abs(delta)>1)window.scrollTo(0,(window.scrollY||0)+delta);
    }
  }
  if(!anchored&&prevY>4&&(window.scrollY||0)!==prevY){
    window.scrollTo(0,prevY);
  }
  if(tab==="vocab"&&(vocabFocusActive||wrongFocusActive||spellFocusActive)){appEl.style.minHeight="";window.scrollTo(0,0);}
  else if(keepExact&&(window.scrollY||0)!==prevY)window.scrollTo(0,prevY);
  if(focusSnap){
    try{
      var fe=document.getElementById(focusSnap.id);
      if(fe&&/^(INPUT|TEXTAREA)$/.test(fe.tagName)){
        if(fe.value!==focusSnap.value&&fe.value==="")fe.value=focusSnap.value;
        if(fe.value===focusSnap.value){
          fe.focus({preventScroll:true});
          if(typeof focusSnap.start==="number"&&fe.setSelectionRange)
            fe.setSelectionRange(focusSnap.start,focusSnap.end);
        }
      }
    }catch(e){}
  }
}
function personCard(p,date){
  var c=checkinOf(date,p), done=c&&c.done, tasks=taskCountOf(p,date);
  return '<div class="person '+p+'"><div class="ava">'+NAMES[p][0]+'</div><div class="nm">'+NAMES[p]+(p===me?' <span class="small muted">(我)</span>':"")+"</div>"+
    '<div style="margin-top:6px">'+(done?'<span class="badge">✓ 今日已打卡'+(c.makeup?"（补卡）":"")+"</span>":'<span class="badge no">还没打卡</span>')+"</div>"+
    '<div class="muted small" style="margin-top:6px">完成 '+tasks+" / "+DAILY_TASKS.length+" 项"+(done?(c.confirmed?" · 已被伙伴确认":" · 等伙伴确认"):"")+"</div></div>";
}
function pushReceiptHtml(){
  var pushes=(state.wordPushes||[]).slice().sort(function(x,y){return (y.ts||0)-(x.ts||0);});
  var incoming=pushes.filter(function(m){return m.to===me&&m.status!=="digested";}).slice(0,3);
  var outgoing=pushes.filter(function(m){return m.from===me&&(Date.now()-(m.ts||0))<7*24*3600*1000;}).slice(0,3);
  var h="";
  incoming.forEach(function(m){
    var when=new Date(m.ts).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"});
    h+='<div class="card push-card"><h2>📥 '+NAMES[m.from]+" 刚塞了 "+m.count+" 个词给你</h2>"+
      '<p class="push-words">'+esc(m.words.slice(0,8).join("、"))+(m.count>8?" 等 "+m.count+" 个":"")+" · "+when+" 推的，已进你的单词本</p>"+
      (m.status==="received"
        ?'<p class="muted small">你已点「已收到」，'+NAMES[m.from]+' 能看到。背完点「已消化」回传一下。</p>'+
         '<button class="btn" data-act="push-ack" data-id="'+esc(m.id)+'" data-status="digested">✓ 已消化，背完了</button>'
        :'<div class="row"><button class="btn grow" data-act="push-ack" data-id="'+esc(m.id)+'" data-status="received">已收到</button>'+
         '<button class="btn ghost grow" data-act="push-ack" data-id="'+esc(m.id)+'" data-status="digested">✓ 已消化</button></div>')+
      "</div>";
  });
  if(outgoing.length){
    var statusLabel={sent:"等对方确认",received:"对方已收到",digested:"对方已消化 ✓"};
    h+='<div class="card"><h2>我推给 '+NAMES[partner()]+' 的词</h2>'+
      outgoing.map(function(m){
        return '<div class="wrow"><div class="grow"><b>'+m.count+" 个词</b>"+
          '<div class="m">'+esc(m.words.slice(0,6).join("、"))+(m.count>6?" 等":"")+'</div></div>'+
          '<span class="badge'+(m.status==="digested"?"":m.status==="received"?" amber":" no")+'">'+statusLabel[m.status]+"</span></div>";
      }).join("")+"</div>";
  }
  return h;
}
function taskCountOf(p,date){
  var c=checkinOf(date,p);
  return c?DAILY_TASKS.filter(function(task){return c.tasks&&c.tasks[task.key];}).length:0;
}
function jointTaskCount(date){
  return DAILY_TASKS.filter(function(task){
    var a=checkinOf(date,"a"), b=checkinOf(date,"b");
    return a&&b&&a.tasks&&b.tasks&&a.tasks[task.key]&&b.tasks[task.key];
  }).length;
}
function progressOf(p){
  var vocab=vocabOf(p), learned=vocab.filter(function(w){return !!w.introduced;}).length;
  return {learned:learned,total:vocab.length,pct:vocab.length?Math.round(learned/vocab.length*100):0};
}
/* 本地规则建议：本地规则生成（按错词/待复习/连击/任务进度），不用任何密钥、不联网 */
function aiAdvice(){
  var t=todayStr(), due=dueReviewCount(me), overdue=wrongDueList(me).filter(function(w){return w.dueDate<t;}).length;
  var wrongTotal=wrongList(me).length, myTasks=taskCountOf(me,t), streak=currentStreak();
  var pa=checkinOf(t,partner());
  if(overdue>0)return "你有 "+overdue+" 个逾期错词，先用单词 15 分钟把它们清掉，再学新词，记忆效果最好。";
  if(due>=20)return "今日待复习有 "+due+" 个，今天先复习、不加新词，把到期的清完再说。";
  if(myTasks>=DAILY_TASKS.length)return "今日 6 项全勾完了。最后花 5 分钟和 "+NAMES[partner()]+" 互测 3 个词，巩固今天的成果。";
  if(pa&&pa.done&&!(checkinOf(t,me)&&checkinOf(t,me).done))return NAMES[partner()]+" 已经打卡了，就等你。先勾「单词 + 听力」保底两项，连击别断。";
  if(wrongTotal>=30)return "错词本有 "+wrongTotal+" 个词，今天单词时间多分给错词复习，新词少背几个。";
  if(streak===0)return "连击还没开始：今天先完成保底两项（单词 + 听力）打上卡，明天就顺了。";
  if(due>0)return "今日待复习 "+due+" 个，先复习再学新词；听力 15 分钟别省，这是你们最弱的一环。";
  return "状态不错：按 60 分钟顺序走，单词→语法→听力→口语→阅读→双人互测，一项一项勾。";
}
function homeOverviewHtml(){
  var t=todayStr(), myTasks=taskCountOf(me,t), joint=jointTaskCount(t);
  var mine=progressOf(me), theirs=progressOf(partner());
  var stats=[
    [Math.round(myTasks/DAILY_TASKS.length*100)+"%","今日完成率（"+myTasks+"/"+DAILY_TASKS.length+"）"],
    [currentStreak()+" 天","双人连续打卡"],
    [studyMinutesTotal(me)+" 分钟","我的累计时长"],
    [introducedToday(me)+" 个","今日新增单词"],
    [dueReviewCount(me)+" 个","今日待复习"],
    [mine.pct+"%","我的进度（"+mine.learned+"/"+mine.total+"）"],
    [theirs.pct+"%","朋友进度（"+theirs.learned+"/"+theirs.total+"）"],
    [joint+"/"+DAILY_TASKS.length,"双人共同任务"]
  ];
  return '<div class="card"><h2>今日总览 · 共同课程 60 分钟</h2>'+
    '<div class="home-grid">'+stats.map(function(x){
      return '<div class="home-stat"><div class="n">'+x[0]+'</div><div class="t">'+x[1]+'</div></div>';
    }).join("")+"</div>"+
    '<div class="ai-tip"><b>本地规则建议：</b>'+esc(aiAdvice())+"</div></div>";
}
function viewToday(){
  var t=todayStr(), pos=coursePosition(), lesson=getLesson(pos.week,pos.day);
  var my=checkinOf(t,me), pa=checkinOf(t,partner());
  var myTasks=taskCountOf(me,t);
  var streak=currentStreak();
  var h="";
  var grace=graceStatusThisWeek();
  h+='<div class="hero"><div class="lbl">双人共同连续打卡</div><div class="streak">'+streak+' <span style="font-size:20px">天</span></div>'+
     '<div class="lbl">'+(jointDone(t)?"今天两个人都打卡了，连击 +1，继续保持！":(my&&my.done?"你已打卡，就等 "+NAMES[partner()]+" 了，催一下吧":"两个人同一天都打卡，连击才 +1"))+"</div>"+
     '<div class="grace-note">🛡️ 本周免断卡：'+(grace.used?("已用（"+fmtDateShort(grace.used)+" 只有一人打卡，自动抵了一次，连击没断）")
        :"还没用（某天只有一人打卡时自动抵一次保连击，每周 1 次）")+"</div></div>";
  /* v39.5 今日任务打卡紧跟连续打卡横幅，打开首页先看到打卡入口；
     其后依次今日总览→今日学习重点→今日课程，后续区块顺序不变 */
  h+='<div class="card task-card"><div class="task-head"><h2>今日任务</h2><span class="task-meta">已完成 '+myTasks+" / "+DAILY_TASKS.length+' · 共 60 分钟</span></div>'+
     '<div class="task-progress" role="progressbar" aria-label="我的今日任务进度" aria-valuemin="0" aria-valuemax="'+DAILY_TASKS.length+'" aria-valuenow="'+myTasks+'"><i style="width:'+Math.round(myTasks/DAILY_TASKS.length*100)+'%"></i></div>'+
     '<p class="muted task-note">今日课程提供具体学习内容，六项任务用于记录每日学习情况，完成对应学习后请确认任务状态。各自勾自己的，双方都勾才算共同完成（现在共同完成 '+jointTaskCount(t)+" / "+DAILY_TASKS.length+' 项）；勾完至少 2 项（保底：单词 + 听力）就能打卡，6 项全勾是满分日。</p>';
  DAILY_TASKS.forEach(function(task){
    var on=my&&my.tasks&&my.tasks[task.key];
    var paOn=pa&&pa.tasks&&pa.tasks[task.key];
    h+='<button class="task'+(on?" on":"")+'" data-act="toggle-task" data-key="'+task.key+'"><span class="box">'+(on?"✓":"")+"</span><span class=\"main\"><b>"+task.label+'</b><span class="how">'+esc(task.how)+'</span></span><span class="joint">'+task.minutes+' 分钟<br>'+NAMES[partner()]+" "+(paOn?"✓":"未勾")+(on&&paOn?'<br><span class="done">共同完成 ✓</span>':"")+"</span></button>";
  });
  /* v39.5 双方打卡状态与完成入口整合进同一张任务卡，紧跟六项任务 */
  h+='<div class="checkin-zone"><h3>双方打卡状态</h3><div class="duo">'+personCard("a",t)+personCard("b",t)+"</div>";
  if(my&&my.done){
    h+='<p style="margin:14px 0 0"><span class="badge">✓ 已打卡</span> <span class="muted small">'+(my.confirmed?NAMES[partner()]+" 已确认":"等 "+NAMES[partner()]+" 确认后更稳")+"</span></p>";
  }else{
    h+='<button class="btn" style="width:100%;margin-top:14px" data-act="checkin" '+(myTasks<2?"disabled":"")+">完成今日打卡（已勾 "+myTasks+" / "+DAILY_TASKS.length+"）</button>";
    if(myTasks<2)h+='<p class="muted small" style="text-align:center">先勾至少 2 项（保底：单词 + 听力）</p>';
  }
  h+="</div></div>";
  h+=homeOverviewHtml();
  /* v39.1 今日学习重点只保留待复习（个人进度与任务完成数已在今日总览展示，不重复） */
  var dueN=dueReviewCount(me);
  /* v39.2 待复习数量已在今日总览展示，学习重点只留提醒与入口，不重复数字 */
  h+='<div class="card"><h2>🎯 今日学习重点</h2>'+
     '<p class="muted" style="margin:4px 0 0">'+(dueN>0?'今日有到期复习，先清复习再学新词（数量见上方今日总览）。':'今天没有到期复习，可以直接学新词或进今日课程。')+'</p>'+
     '<button class="btn ghost" style="width:100%;margin-top:10px" data-act="tab" data-tab="vocab">去背单词 / 复习</button></div>';
  /* v38.7 今日课程入口 */
  h+='<div class="card"><h2>今天 · '+t.slice(5).replace("-","月")+"日 · 今日课程</h2>"+
     '<p class="muted">第 '+(pos.week+1)+" 周第 "+pos.day+" 天 · 今日课程「"+esc(lesson?lesson.title:"加载中…")+"」</p>"+
     '<button class="btn" style="width:100%" data-act="course-open" data-w="'+pos.week+'" data-d="'+pos.day+'">进入今日课程（目标/单词/句型/语法/对话/听力/口语/小测/总结/清单）</button></div>';
  /* partner actions + messages */
  h+='<div class="card"><h2>和伙伴互动</h2>';
  if(pa&&pa.done&&!pa.confirmed){
    h+='<p>'+NAMES[partner()]+" 已打卡，等你确认（可以先抽查他/她读一句今日句型）。</p>"+
       '<button class="btn" data-act="confirm-partner">✓ 确认 '+NAMES[partner()]+" 的打卡</button>";
  }else if(!pa||!pa.done){
    h+='<p class="muted">'+NAMES[partner()]+" 今天还没打卡。</p>"+
       '<button class="btn coral" data-act="nudge">催 '+NAMES[partner()]+" 打卡</button>";
  }else{
    h+='<p><span class="badge">✓ 两人打卡都已确认</span></p>';
  }
  h+="</div>";
  h+=pushReceiptHtml();
  /* v38.7 留言默认收起：收起时只显示最近一条 + 查看入口；展开后可发送和看历史，不删任何留言 */
  var msgs=state.messages.slice(-12).reverse();
  h+='<div class="card"><div class="row card-head"><h2 class="grow">💬 留言</h2>'+
     '<button class="btn sm ghost" data-act="msg-toggle" aria-expanded="'+(homeMsgOpen?"true":"false")+'">'+(homeMsgOpen?"收起":"查看留言"+(msgs.length?"（"+state.messages.length+"）":""))+'</button></div>';
  if(!homeMsgOpen){
    if(msgs.length){
      var lm=msgs[0];
      h+='<div class="msg-latest"><span class="who">'+NAMES[lm.from]+(lm.kind==="nudge"?" · 催打卡":"")+"</span> "+esc(lm.text)+
        ' <span class="muted small">'+new Date(lm.ts).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})+"</span></div>";
    }else{
      h+='<p class="muted" style="margin:8px 0 0">还没有留言，点「查看留言」给 '+NAMES[partner()]+' 留一句。</p>';
    }
  }else{
    h+='<label class="fl" for="msgInput">给 '+NAMES[partner()]+" 留言</label>"+
       '<div class="row"><input id="msgInput" class="grow" placeholder="比如：今晚 8 点一起练对话？" maxlength="200"><button class="btn ghost" data-act="send-msg">发送</button></div>';
    if(msgs.length){
      h+='<h3>最近留言</h3>'+msgs.map(function(m){
        return '<div class="msg"><span class="who">'+NAMES[m.from]+(m.kind==="nudge"?" · 催打卡":"")+"</span> "+esc(m.text)+
          ' <span class="muted small">'+new Date(m.ts).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})+"</span></div>";
      }).join("");
    }
  }
  h+="</div>";
  /* 28 days */
  var graceSet=graceDays();
  h+='<div class="card"><h2>最近 28 天</h2><p class="muted">漏打卡 3 天内可点日期补卡（补卡保记录，但不恢复连击）。标「免断」的是免断卡自动抵掉的单人缺卡日。</p><div class="grid28">';
  for(var i=27;i>=0;i--){
    var d=addDays(t,-i), ca=checkinOf(d,"a"), cb=checkinOf(d,"b");
    var canMakeup=i>0&&i<=3&&!(checkinOf(d,me)&&checkinOf(d,me).done);
    h+='<button class="dcell'+(i===0?" today":"")+'" '+(canMakeup?'data-act="makeup" data-date="'+d+'" title="补卡"':"disabled")+"><span>"+(+d.slice(8))+'</span><span class="dots"><span class="dot a'+(ca&&ca.done?" on":"")+'"></span><span class="dot b'+(cb&&cb.done?" on":"")+'"></span></span>'+(graceSet[d]?'<span class="grace-mark">免断</span>':"")+"</button>";
  }
  h+='</div><div class="legend"><span>● <span style="color:var(--teal)">'+NAMES.a+'</span></span><span>● <span style="color:var(--coral)">'+NAMES.b+"</span></span><span>两个点都亮 = 双人打卡成功</span></div></div>";
  /* v38.7 AI 快捷入口移到首页末尾并缩小占用，不比今日课程突出 */
  h+='<div class="card ai-compact"><h2>🤖 AI 快捷入口</h2><p class="muted">不懂直接问 AI 老师；作文、英译汉可交 AI 逐句批改。记录只存你自己那份。</p>'+
     '<div class="row"><button class="btn ghost" data-act="ai-open">问 AI 老师</button>'+
     '<button class="btn ghost" data-act="essay-open">✍️ 作文批改</button>'+
     '<button class="btn ghost" data-act="trg-open">🌐 翻译批改</button></div></div>';
  return h;
}

/* v40.4 错词复习专注界面：与背单词共用 vf 整屏布局（顶部返回+进度+自动发音、
   中间大词/音标/英美切换/揭晓后音节+详情内部滚动、底部三档或改判+下一词固定）。
   只统一界面：三档判定、applyWrongGrade 排期、毕业/降级/本轮再练、
   wrongMasteredPending/wrongRequeuePending 含义全部沿用原逻辑，未改数据结构。 */
function wrongFocusHtml(p,wcur,t){
  var wPractice=!!wrongRequeued[wcur.id];
  var fh='<div class="vf" id="wrongCard"><div class="vf-head">'+
    '<button class="vf-back" data-act="wrong-focus-exit" aria-label="退出错词复习专注界面，回到单词页（本轮进度保留）">‹</button>'+
    '<div class="vf-prog"><span class="vf-count">'+Math.min(wrongDone+1,wrongTotal||1)+" / "+wrongTotal+'</span> <span class="muted small">错词复习 · '+NAMES[p]+'</span>'+
    '<div class="bar"><i style="width:'+(wrongTotal?Math.round(wrongDone/wrongTotal*100):100)+'%"></i></div></div>'+
    autoSpeakBtn("wrong")+'</div>'+
    '<div class="vf-body" data-word="'+esc(wcur.word)+'"><div class="vf-wordzone">'+wordHeadHtml(wcur,!!wrongPicked)+'</div>'+
    '<p class="muted small" style="text-align:center;margin:6px 0 0">'+wrongStageLabel(wcur)+" · "+wrongDueLabel(wcur,t)+(wPractice?" · 本轮再练":"")+'</p>';
  if(!wrongPicked){
    fh+='<div class="blur-bars" aria-hidden="true"><i></i><i></i></div>'+
        '<p class="vf-hint">先在心里回想词义<br>瞬间想起选「认识」，想一会儿才想起选「模糊」，想不起来选「忘记了」</p>'+
        '<p class="muted small" style="text-align:center;margin-top:12px">'+(wPractice?"这是本轮再练，选什么都不会改变刚才的排期，也不会重复计错。"
          :wcur.stage>=6?"认识 → 毕业移出错词本；模糊 → 保持 30 天关，明天再练；忘记了 → 回到起点，今天稍后再练。"
          :"认识 → 隔 "+wrongGapFor(wcur,p)+" 天再练（按掌握级微调）；模糊 → 保持"+wrongStageLabel(wcur)+"，明天再练；忘记了 → 回到起点，今天稍后再练。")+'</p></div>'+
        '<div class="vf-foot"><div class="vf-grades">'+
        '<button class="g-known" data-act="wrong-grade" data-g="known">认识</button>'+
        '<button class="g-fuzzy" data-act="wrong-grade" data-g="fuzzy">模糊</button>'+
        '<button class="g-unknown" data-act="wrong-grade" data-g="unknown">忘记了</button>'+
        '</div></div></div>';
  }else{
    var canRegrade=(wrongPicked==="known"||wrongPicked==="fuzzy");
    fh+=syllableHtml(wcur)+
        '<p class="result-line '+(wrongPicked==="known"?"ok":"bad")+'">'+esc(wrongGradeMsg)+"</p>"+
        detailHtml(wcur,p,true)+
        '<p class="wc-note">已错 '+(wcur.count||1)+' 次 · '+wrongStageLabel(wcur)+
        (wrongMasteredPending?" · 点下一词后移出错词本":" · 下次 "+fmtDateShort(wcur.dueDate)+"（"+wrongDueLabel(wcur,t)+"）")+"</p>"+
        (canRegrade?'<p class="regrade-hint">看完释义发现其实没记住？点红色「忘记了」改判，不会直接放你过去</p>':"")+
        '<p class="muted small" style="text-align:center;margin-top:10px">还剩 '+wrongQueue.length+' 个（含本轮重现）</p></div>'+
        '<div class="vf-foot"><div class="vf-nextrow rev '+(canRegrade?"two":"single")+'">'+
        '<button class="next" data-act="wrong-next">'+(wrongQueue.length>1||wrongRequeuePending?"下一词":"完成今日复习")+'</button>'+
        (canRegrade?'<button class="wrongb" data-act="wrong-regrade">忘记了</button>':"")+
        '</div></div></div>';
  }
  return fh;
}
function viewVocab(){
  loadDataAll(["WORD_DETAIL","WORD_PACKS"].concat(allDailyDataNames()));
  if(!vocabView)vocabView=me;
  var p=vocabView, t=todayStr();
  var h="";
  /* v38.8 顶部快捷定位：只滚动到本页已有区域，不新增页面 */
  h+='<nav class="vocab-jump" aria-label="单词页快捷定位">'+
    [["vocabCard","背单词"],["wrongCard","错词复习"],["dailyCard","每日新词"],["wordbookCard","我的词库"]].map(function(o){
      return '<button class="chip" data-act="vocab-jump" data-target="'+o[0]+'">'+o[1]+"</button>";
    }).join("")+"</nav>";
  h+='<div class="card seg-card"><div class="seg">'+
    ["me","partner"].map(function(sel){
      var person=sel==="me"?me:partner();
      return '<button data-act="vocab-view" data-sel="'+sel+'" class="'+(p===person?"on":"")+'">'+(sel==="me"?"我的单词":"小伙伴的单词")+" · "+NAMES[person]+"（"+vocabOf(person).length+"）</button>";
    }).join("")+"</div>"+
    (p!==me?'<p class="muted small" style="margin:6px 0 0">查看模式：只能看，不能改对方的记录。</p>':"")+"</div>";
  var practiceHtml= practiceCardHtml(p), spellHtml=spellCardHtml(p); /* v40.3 背单词卡优先一屏，练习/拼写移到其后，功能不变 */
  /* 背单词（右图式）：大单词+音标，先回想词义再四选一，想不起来看答案；选完进详情再点下一词 */
  while(queue.length&&!wordById(p,queue[0])){ queue.shift(); if(queueTotal>queueDone)queueTotal--; }
  var curId=queue[0], cur=curId?wordById(p,curId):null;

  /* v40.4 错词复习专注界面优先：点「开始今日错词复习」后整屏呈现，隐藏顶栏与五导航；
     返回退出保留本轮队列与进度，单词页错词卡显示「继续」入口 */
  while(wrongQueue.length&&!(state.wrong[p][wrongQueue[0]]&&isPracticeWord(state.wrong[p][wrongQueue[0]].word))){
    wrongQueue.shift(); if(wrongTotal>wrongDone)wrongTotal--;
  }
  /* v40.43 拼写独立专注界面优先：选词/答题整屏固定，返回退出保留进度 */
  if(spellFocusActive&&p===me&&(spellOpen||spellQuiz)){ vocabFocusActive=false; wrongFocusActive=false; return spellFocusHtml(p); }
  if(spellFocusActive&&p!==me)spellFocusActive=false;
  var wcurF=wrongQueue[0]?state.wrong[p][wrongQueue[0]]:null;
  if(wrongFocusActive&&p===me&&wcurF){ vocabFocusActive=false; migrateWrong(wcurF); return wrongFocusHtml(p,wcurF,t); }
  if(wrongFocusActive&&!wcurF)wrongFocusActive=false;
  /* v40.3 专注背词界面：本人有队列且未主动退出时整屏呈现，隐藏五导航；返回退出恢复 */
  vocabFocusActive=!!(p===me&&cur&&!vocabFocusExited);
  if(vocabFocusActive){
    var fquiz=ensureVocabQuiz(cur,p), fpicked=fquiz.picked, fanswered=fpicked!==null;
    var fpickedRight=fanswered&&(fpicked==="grade-known"||(typeof fpicked==="number"&&fquiz.options[fpicked]&&fquiz.options[fpicked].correct));
    var fcanRegrade=fpickedRight&&!fquiz.regradedWrong;
    var fh='<div class="vf" id="vocabCard"><div class="vf-head">'+
      '<button class="vf-back" data-act="vocab-focus-exit" aria-label="退出专注背词，回到单词页">‹</button>'+
      '<div class="vf-prog"><span class="vf-count">'+Math.min(queueDone+1,queueTotal||1)+" / "+queueTotal+'</span> <span class="muted small">背单词 · '+NAMES[p]+'</span>'+
      '<div class="bar"><i style="width:'+(queueTotal?Math.round(queueDone/queueTotal*100):100)+'%"></i></div></div>'+
      autoSpeakBtn("vocab")+'</div>'+
      '<div class="vf-body" data-word="'+esc(cur.word)+'"><div class="vf-wordzone">'+wordHeadHtml(cur,fanswered)+'</div>';
    /* 背单词（左侧视频）：四选一释义。未答显示四个选项+看答案；
       选完选项标红/标绿并显示音节，底部「继续」（选对为「看答案」）进详情；
       看答案直接进详情。详情底部记错了（可改判时）+下一词。 */
    var fopts='<div class="quiz-opts">'+fquiz.options.map(function(o,i){
          var lines=parseMeaningLines(o.meaning);
          var pos=lines.map(function(l){return l.pos;}).filter(Boolean).join(" ");
          var txt=lines.map(function(l){return l.text;}).join("；");
          var cls=!fanswered?"":o.correct?" right":(fpicked===i?" wrongpick":" dim");
          var mark=!fanswered?"":o.correct?" ✓":(fpicked===i?" ✕":"");
          return '<button class="quiz-opt'+cls+'" data-act="vocab-pick" data-i="'+i+'" '+(fanswered?"disabled":"")+
            ' aria-label="释义选项 '+(i+1)+(fanswered?(o.correct?"，正确":fpicked===i?"，你选的，不正确":""):"")+'">'+
            (pos?'<span class="pos">'+esc(pos)+"</span>":"")+'<span class="txt">'+esc(txt)+mark+"</span></button>";
        }).join("")+"</div>";
    if(!fanswered){
      fh+='<p class="vf-hint">先回想词义再选择，想不起来「看答案」</p>'+fopts+'</div>'+
          '<div class="vf-foot"><div class="vf-nextrow single">'+
          '<button class="next" data-act="vocab-answer">看答案</button>'+
          '</div></div></div>';
    }else{
      fh+=fopts;
      fh+=syllableHtml(cur)+'<p class="result-line '+((fpickedRight&&!fquiz.regradedWrong)?"ok":"bad")+'">'+
         (fquiz.regradedWrong?"↩ 已改判记错，已进错词本"+(fquiz.requeuePending?"，本轮还会再出现一次":"，按艾宾浩斯排期复习")
          :fpicked==="grade-known"?"✓ 认识，间隔拉长"
          :fpicked==="grade-fuzzy"?"◐ 模糊，已进错词本，本轮还会再出现一次"
          :fpicked==="grade-unknown"?"✕ 忘记了，已进错词本，本轮还会再出现一次"
          :fpickedRight?"✓ 选对了"
          :fpicked==="answer"?"已看答案，算记错，已进错词本按艾宾浩斯排期"
          :"✕ 选错了，该词已进错词本")+"</p>"+
         detailHtml(cur,p,true)+
         (fcanRegrade?'<p class="regrade-hint">其实没记住？点红色「记错了」改判，进错词本再练</p>':"")+
         '<p class="muted small" style="text-align:center;margin-top:10px">还剩 '+queue.length+' 个（含本轮重现）</p></div>'+
         '<div class="vf-foot"><div class="vf-nextrow '+(fcanRegrade?"two":"single")+'">'+
         (fcanRegrade?'<button class="wrongb" data-act="vocab-regrade">记错了</button>':"")+
         '<button class="next" data-act="vocab-next">'+(queue.length>1||fquiz.requeuePending?"下一词":"完成今天的单词")+'</button>'+
         '</div></div></div>';
    }
    return fh;
  }
  h+='<div class="card" id="vocabCard"><div class="row card-head"><h2 class="grow">背单词 · '+NAMES[p]+'</h2>'+
     autoSpeakBtn("vocab")+"</div>"+(p===me?groupSizeHtml("vocab"):"");
  h+='<div class="bar" style="margin-top:8px"><i style="width:'+(queueTotal?Math.round(queueDone/queueTotal*100):100)+'%"></i></div>';
  
  if(cur&&p===me){
    h+='<p style="text-align:center;padding:14px 0 4px;font-size:16px"><b>今日进度 '+queueDone+" / "+queueTotal+'</b></p>'+
       
       '<button class="btn" style="width:100%;margin-top:10px;min-height:52px" data-act="vocab-focus-enter">▶ 继续背单词</button>';
  }else if(cur){
    var quiz=ensureVocabQuiz(cur,p), picked=quiz.picked, answered=picked!==null;
    var pickedRight=answered&&picked!=="answer"&&quiz.options[picked]&&quiz.options[picked].correct;
    h+='<div class="wordcard'+(answered?" wc-answered":"")+'"><div class="wc-body'+(answered?" answered":"")+'" data-word="'+esc(cur.word)+'">'+
       '<div class="wc-progress"><span>今日进度</span><b>'+queueDone+" / "+queueTotal+'</b></div>'+wordHeadHtml(cur)+
       (answered?"":'<p class="wc-hint">先回想词义再选择，想不起来「看答案」</p>')+
       '<div class="quiz-opts">'+quiz.options.map(function(o,i){
          var lines=parseMeaningLines(o.meaning);
          var pos=lines.map(function(l){return l.pos;}).filter(Boolean).join(" ");
          var txt=lines.map(function(l){return l.text;}).join("；");
          var cls=!answered?"":o.correct?" right":(picked===i?" wrongpick":" dim");
          var mark=!answered?"":o.correct?" ✓":(picked===i?" ✕":"");
          return '<button class="quiz-opt'+cls+'" data-act="vocab-pick" data-i="'+i+'" '+(answered?"disabled":"")+
            ' aria-label="释义选项 '+(i+1)+(answered?(o.correct?"，正确":picked===i?"，你选的，不正确":""):"")+'">'+
            (pos?'<span class="pos">'+esc(pos)+"</span>":"")+'<span class="txt">'+esc(txt)+mark+"</span></button>";
        }).join("")+"</div>";
    if(!answered){
      h+='</div><div class="wc-actions single"><button class="answerb" data-act="vocab-answer">看答案<span class="bar2"></span></button></div></div>';
    }else{
      var canRegradeVocab=pickedRight&&!quiz.regradedWrong;
      h+='<p class="result-line '+((pickedRight&&!quiz.regradedWrong)?"ok":"bad")+'">'+
         (quiz.regradedWrong?"↩ 已改判记错，已进错词本"+(quiz.requeuePending?"，本轮还会再出现一次":"，按艾宾浩斯排期复习")
          :pickedRight?"✓ 选对了"
          :picked==="answer"?"已看答案，算记错，已进错词本按艾宾浩斯排期"
          :"✕ 选错了，正确释义已标绿，该词已进错词本")+"</p>"+
         detailHtml(cur,p)+
         (canRegradeVocab?'<p class="regrade-hint">选对了但其实没记住？点红色「记错了」改判，进错词本再练</p>':"")+
         '</div><div class="wc-actions wc-actions-fixed '+(canRegradeVocab?"two":"single")+'">'+
         (canRegradeVocab?'<button class="wrongb" data-act="vocab-regrade">记错了<span class="bar2"></span></button>':"")+
         '<button class="next" data-act="vocab-next">'+(queue.length>1||quiz.requeuePending?"下一词":"完成今天的单词")+'<span class="bar2"></span></button></div></div><div class="wc-fixed-spacer" aria-hidden="true"></div>'+
         '<p class="muted small" style="text-align:center;margin-top:8px">选对间隔拉长；选错 / 看答案会进错词本，本轮还会再出现一次。还剩 '+queue.length+" 个（含本轮重现）</p>";
    }
  }else{
    var vocabRemain=p===me?buildQueue(p).length:0;
    if(vocabRemain>0){
      h+='<p style="text-align:center;padding:18px 0 6px;font-size:17px"><b>🎉 这一组背完了！</b></p>'+
         '<p class="muted" style="text-align:center">今天还剩 '+vocabRemain+' 个，休息一下或继续下一组。</p>'+
         '<button class="btn" style="width:100%;margin-top:10px;min-height:52px" data-act="vocab-next-group">▶ 背下一组（'+Math.min(vocabRemain,groupSizes.vocab||vocabRemain)+' 个）</button>';
    }else{
      h+='<p style="text-align:center;padding:18px 0 6px;font-size:17px"><b>'+(queueTotal?"🎉 今天的单词背完了！":"今天没有要背的单词")+"</b></p>"+
         '<p class="muted" style="text-align:center">'+(vocabOf(p).length?"到期复习和今日新词都完成了，明天再来。":"先在下面导入词包或粘贴单词进来。")+"</p>";
    }
    h+=spellPromptHtml(p,"vocab");
  }
  /* daily target */
  h+='<h3>'+NAMES[p]+" 每天背多少个新词</h3><p class=\"muted\">今天已学新词 "+introducedToday(p)+" 个，还可补 "+Math.max(0,(state.settings.dailyNew[p]||10)-introducedToday(p))+" 个进今日队列。</p>"+
     '<div class="chips">'+[5,10,20,30,50].map(function(n){
       return '<button class="chip'+(state.settings.dailyNew[p]===n?" on":"")+'" data-act="daily-target" data-n="'+n+'">'+n+" 个</button>";
     }).join("")+
     '<span class="row" style="flex:1;min-width:150px"><input id="customTarget" type="number" min="1" max="200" placeholder="自定义 1–200" style="width:110px"><button class="btn sm ghost" data-act="daily-target-custom">设定</button></span></div>';
  h+="</div>";
  h+=practiceHtml+spellHtml;

  /* wrong-word book: Ebbinghaus spaced review, today's queue = due/overdue only */
  var wrongs=wrongList(p), dueWrongs=wrongDueList(p);
  var overdueCount=dueWrongs.filter(function(w){return w.dueDate<t;}).length;
  while(wrongQueue.length&&!(state.wrong[p][wrongQueue[0]]&&isPracticeWord(state.wrong[p][wrongQueue[0]].word))){
    wrongQueue.shift(); if(wrongTotal>wrongDone)wrongTotal--;
  }
  h+='<div class="card" id="wrongCard"><div class="row card-head"><h2 class="grow">错词本 · '+NAMES[p]+'（'+wrongs.length+'）</h2>'+autoSpeakBtn("wrong")+"</div>"+
     reviewHelpHtml()+
     '<div class="wrong-stats"><span class="badge'+(dueWrongs.length?" amber":"")+'">今日待复习 '+dueWrongs.length+' 个</span>'+
     (overdueCount?'<span class="badge no">含逾期 '+overdueCount+' 个</span>':"")+
     '<span class="badge">共 '+wrongs.length+' 个错词</span></div>'+
     '<p class="num-note">今日到期含逾期；「共」为错词本全部。</p>'+(p===me?groupSizeHtml("wrong"):"")+
     (wrongs.length&&p===me?'<details class="manage"><summary>管理（清空错词本）</summary><div class="manage-body"><button class="btn sm danger" data-act="clear-wrong">清空错词本…</button><span class="muted small">清空要二次确认（输入「清空」）。</span></div></details>':"");
  var wcurId=wrongQueue[0], wcur=wcurId?state.wrong[p][wcurId]:null;
  if(wcur&&p===me)h+='<button class="btn coral" style="width:100%;margin-top:12px;min-height:52px" data-act="wrong-focus-enter">▶ 继续今日错词复习（'+wrongDone+" / "+wrongTotal+'）</button>';
  if(wcur)migrateWrong(wcur);
  var wPractice=!!(wcur&&wrongRequeued[wcurId]);
  if(wcur){
    /* 复习单词（左图式）：释义先遮住，认识/模糊/忘记了选完先看详情，再点下一词 */
    h+='<div class="wordcard"><div class="wc-body" data-word="'+esc(wcur.word)+'">'+
       '<div class="wc-progress"><span>本轮错词复习 <b>'+wrongDone+" / "+wrongTotal+"</b></span><span>"+wrongStageLabel(wcur)+" · "+wrongDueLabel(wcur,t)+(wPractice?" · 本轮再练":"")+"</span></div>"+wordHeadHtml(wcur);
    if(wrongPicked){
      h+='<p class="result-line '+(wrongPicked==="known"?"ok":"bad")+'">'+esc(wrongGradeMsg)+"</p>"+
         detailHtml(wcur,p)+
         '<p class="wc-note">已错 '+(wcur.count||1)+' 次 · '+wrongStageLabel(wcur)+
         (wrongMasteredPending?" · 点下一词后移出错词本":" · 下次 "+fmtDateShort(wcur.dueDate)+"（"+wrongDueLabel(wcur,t)+"）")+"</p>"+
         ((wrongPicked==="known"||wrongPicked==="fuzzy")?'<p class="regrade-hint">看完释义发现其实没记住？点红色「忘记了」改判，不会直接放你过去</p>':"")+
         '</div><div class="wc-actions '+((wrongPicked==="known"||wrongPicked==="fuzzy")?"two":"single")+'">'+
         ((wrongPicked==="known"||wrongPicked==="fuzzy")?'<button class="wrongb" data-act="wrong-regrade">忘记了<span class="bar2"></span></button>':"")+
         '<button class="next" data-act="wrong-next">'+(wrongQueue.length>1||wrongRequeuePending?"下一词":"完成今日复习")+'<span class="bar2"></span></button></div></div>';
    }else{
      h+='<div class="blur-bars" aria-hidden="true"><i></i><i></i></div>'+
         '<p class="wc-hint center">瞬间想起词义，选「认识」<br>思考后想起词义，选「模糊」</p>'+
         '</div><div class="wc-actions">'+
           '<button class="next" data-act="wrong-grade" data-g="known">认识<span class="bar2"></span></button>'+
           '<button class="fuzzy" data-act="wrong-grade" data-g="fuzzy">模糊<span class="bar2"></span></button>'+
           '<button class="wrongb" data-act="wrong-grade" data-g="unknown">忘记了<span class="bar2"></span></button></div></div>'+
         '<p class="muted small" style="text-align:center">'+(wPractice?"这是本轮再练，选什么都不会改变刚才的排期，也不会重复计错。"
           :wcur.stage>=6?"认识 → 毕业移出错词本；模糊 → 保持 30 天关，明天再练；忘记了 → 回到起点，今天稍后再练。"
           :"认识 → 隔 "+wrongGapFor(wcur,p)+" 天再练（按掌握级微调）；模糊 → 保持"+wrongStageLabel(wcur)+"，明天再练；忘记了 → 回到起点，今天稍后再练。")+"</p>";
    }
    h+='<button class="btn sm line" style="width:100%;margin-top:8px" data-act="wrong-stop">先停一下，稍后再复习</button>';
  }else if(dueWrongs.length){
    var wrongSaved=p===me?progLoad("wrong",me):null;
    h+='<button class="btn coral" style="width:100%;margin-top:12px" data-act="wrong-start">'+(wrongSaved&&Array.isArray(wrongSaved.queue)&&wrongSaved.queue.length
      ?"▶ 继续复习本组（"+(wrongSaved.done|0)+" / "+(wrongSaved.total|0)+"，还剩 "+wrongSaved.queue.length+" 个）"
      :(wrongDone>0?"▶ 复习下一组":"开始今日错词复习")+'（本组 '+Math.min(dueWrongs.length,groupSizes.wrong||dueWrongs.length)+' 个，还剩 '+dueWrongs.length+' 个到期'+(overdueCount?"，逾期优先":"")+'）')+'</button>'+
       '<p class="muted small" style="text-align:center">不用一次练完：练过的会自动排到下次日期，中途停下明天接着练剩下的。</p>';
  }else if(wrongs.length){
    var nextDue=wrongs[0].dueDate, nextCount=wrongs.filter(function(w){return w.dueDate===nextDue;}).length;
    h+='<p style="text-align:center;padding:14px 0 4px"><b>🎉 今天到期的错词都练完了</b></p>'+
       '<p class="muted" style="text-align:center">下一批 '+fmtDateShort(nextDue)+' 到期（'+nextCount+' 个），到日子再来。切到「全部错词」可以看每个词的阶段和排期。</p>';
    h+=spellPromptHtml(p,"wrong");
  }
  if(!wrongs.length){
    wrongPage=1;
    h+='<p class="muted" style="text-align:center;padding:10px 0">错词本是空的，继续保持！</p>';
    if(wrongDone>0)h+=spellPromptHtml(p,"wrong");
  }else{
    h+='<p class="sort-note">排序：逾期最久优先，其次错次多的、最近错的靠前。同一个词只占一条，多个释义已合并。今日到期 <b>'+dueWrongs.length+'</b> 个 · 全部错词 <b>'+wrongs.length+'</b> 个。</p>';
    h+='<div class="seg" style="margin-top:10px">'+
      [["due","今日到期（"+dueWrongs.length+"）"],["all","全部错词（"+wrongs.length+"）"]].map(function(o){
        return '<button data-act="wrong-list-mode" data-mode="'+o[0]+'" class="'+(wrongListMode===o[0]?"on":"")+'">'+o[1]+"</button>";
      }).join("")+"</div>";
    var shownWrongs=wrongListMode==="all"?wrongs:dueWrongs;
    if(!shownWrongs.length){
      wrongPage=1;
      h+='<p class="muted" style="text-align:center;padding:12px 0">今天没有到期的错词。切到「全部错词」看排期。</p>';
    }else{
      /* 翻页：每页 20 个。先按当前列表总数修正页码，删除/移出/同步减少后不越界、不出现空页 */
      var wrongPages=Math.ceil(shownWrongs.length/WRONG_PAGE_SIZE);
      if(wrongPage>wrongPages)wrongPage=wrongPages;
      if(wrongPage<1)wrongPage=1;
      var wrongStart=(wrongPage-1)*WRONG_PAGE_SIZE;
      h+=shownWrongs.slice(wrongStart,wrongStart+WRONG_PAGE_SIZE).map(function(w){
        var when=w.lastWrong?new Date(w.lastWrong).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}):"";
        return '<div class="wrow"><div class="grow"><span class="w">'+esc(w.word)+'</span> <span class="p">'+esc(w.phonetic||"")+'</span> '+masteryBadge(p,w)+'<div class="m wrong-mean">'+esc(normPos(w.meaning))+'</div>'+
          '<div class="m">'+wrongStageLabel(w)+" · 下次 "+fmtDateShort(w.dueDate)+"（"+wrongDueLabel(w,t)+"）· 错了 "+(w.count||1)+" 次"+(when?" · 最近错于 "+when:"")+'</div></div>'+
          '<button class="iconbtn" data-act="speak" data-text="'+esc(w.word)+'" aria-label="发音">'+SPK+'</button>'+
          (p===me?'<button class="iconbtn" data-act="wrong-del" data-id="'+esc(w.id)+'" aria-label="移出错词本">✕</button>':"")+'</div>';
      }).join("");
      if(wrongPages>1){
        h+='<div class="wrong-pager">'+
          '<button class="btn sm line" data-act="wrong-prev" '+(wrongPage<=1?"disabled":"")+' aria-label="错词本上一页">‹ 上一页</button>'+
          '<span class="pageinfo">第 '+wrongPage+' / 共 '+wrongPages+' 页<br>'+(wrongListMode==="all"?"全部":"今日到期")+"共 "+shownWrongs.length+' 个</span>'+
          '<button class="btn sm line" data-act="wrong-page-next" '+(wrongPage>=wrongPages?"disabled":"")+' aria-label="错词本下一页">下一页 ›</button>'+
          "</div>";
      }
    }
  }
  h+="</div>";
  /* daily new words: one day at a time, 20 words, add individually */
  if(!dailyDate||dailyDate>t)dailyDate=t;
  var dDate=dailyDate, dWords=dailyWordsFor(dDate);
  var dBack=diffDays(t,dDate);
  var dLabel=dBack===0?"今天":dBack===1?"昨天":dBack===2?"前天":dDate.slice(5).replace("-","月")+"日";
  var dWeek=["周日","周一","周二","周三","周四","周五","周六"][new Date(dDate+"T12:00:00Z").getUTCDay()];
  function inBook(p,word){ return vocabOf(p).some(function(x){return x.word.toLowerCase()===word.toLowerCase();}); }
  var inMeCount=dWords.filter(function(w){return inBook(me,w.word);}).length;
  var inPaCount=dWords.filter(function(w){return inBook(partner(),w.word);}).length;
  h+='<div class="card" id="dailyCard"><details class="vocab-fold"'+(dailyOpen?" open":"")+'><summary><h2>每日新词</h2><span class="muted small">'+dLabel+' '+dWords.length+' 个 · 已加入 '+inMeCount+'</span><span class="fold-hint"></span></summary><p class="muted">每天推荐 20 个进阶新词，可选、不必全完成，不占每日目标；加入后明天排进队列。</p>';
  h+='<div class="daily-date">'+
     '<button class="btn sm line" data-act="daily-prev" aria-label="看前一天的新词">‹ 前一天</button>'+
     '<input type="date" id="dailyDateInput" value="'+dDate+'" max="'+t+'" aria-label="选择要看哪一天的新词">'+
     '<button class="btn sm line" data-act="daily-next" '+(dBack<=0?"disabled":"")+' aria-label="看后一天的新词">后一天 ›</button>'+
     (dBack>0?'<button class="btn sm ghost" data-act="daily-today">回到今天</button>':"")+
     "</div>";
  h+='<h3>'+dLabel+" · "+dDate+" "+dWeek+"（"+dWords.length+' 个）</h3>'+
     '<p class="muted small">已加入我的单词本 '+inMeCount+" / "+dWords.length+" · "+NAMES[partner()]+" 已有 "+inPaCount+" / "+dWords.length+"</p>";
  h+=dWords.map(function(w){
    var inMe=inBook(me,w.word), inPa=inBook(partner(),w.word);
    return '<div class="daily-word"><div class="row" style="align-items:flex-start"><div class="grow"><span class="w" style="font-weight:800;font-size:16.5px">'+esc(w.word)+'</span> <span class="p" style="color:var(--dim);font-size:13px">'+esc(w.phonetic)+'</span><div class="m" style="color:var(--dim);font-size:13.5px">'+esc(normPos(w.meaning))+"</div></div>"+
      '<button class="iconbtn" data-act="speak" data-text="'+esc(w.word)+'" aria-label="发音">'+SPK+'</button></div>'+
      '<div class="daily-actions">'+
      (inMe?'<button class="btn sm added" disabled>✓ 已加入我的单词本</button>'
           :'<button class="btn sm" data-act="add-daily-one" data-date="'+dDate+'" data-word="'+esc(w.word)+'" data-sel="me">＋ 加入我的单词本</button>')+
      (inPa?'<button class="btn sm added" disabled>✓ '+NAMES[partner()]+'已有</button>'
           :'<button class="btn sm ghost" data-act="add-daily-one" data-date="'+dDate+'" data-word="'+esc(w.word)+'" data-sel="partner">＋ 给'+NAMES[partner()]+'</button>')+
      ((!inMe&&!inPa)?'<button class="btn sm line" data-act="add-daily-one" data-date="'+dDate+'" data-word="'+esc(w.word)+'" data-sel="both">两人一起加</button>':"")+
      "</div></div>";
  }).join("");
  if(dWords.length<20)h+='<p class="muted small">这一天能出的新词不足 20 个（词池里没学过的快用完了），先把这些加了。</p>';
  h+='<h3>整批导入这一天的 '+dWords.length+' 个</h3>'+
     '<div class="row"><button class="btn sm line" data-act="import-daily" data-date="'+dDate+'" data-sel="me">整批导入给'+NAMES[me]+'</button><button class="btn sm line" data-act="import-daily" data-date="'+dDate+'" data-sel="partner">整批导入给'+NAMES[partner()]+'</button><button class="btn sm ghost" data-act="import-daily" data-date="'+dDate+'" data-sel="both">两人一起整批导入</button></div>';
  h+="</details></div>";
  /* import */
  h+='<div class="card" id="importCard"><details class="vocab-fold"'+(importOpen||importPreview||pasteRaw||pasteEdited?" open":"")+'><summary><h2>导入单词</h2><span class="muted small">词包 / 粘贴 / 识图文本 / 手动添加</span><span class="fold-hint"></span></summary>'+
     '<p class="muted">先选导入给谁，再选词包或粘贴。已有词自动跳过，一次最多 2000 个。</p>'+
     sylAiProgressHtml()+
     '<div class="seg" style="margin-top:10px">'+[["me","只导入给我"],["partner","只导入给小伙伴"],["both","两人一起导入"]].map(function(o){
       return '<button data-act="import-target" data-sel="'+o[0]+'" class="'+(importTarget===o[0]?"on":"")+'">'+o[1]+"</button>";
     }).join("")+"</div>";
  WORD_PACKS.forEach(function(pack){
    h+='<div class="wrow"><div class="grow"><b>'+esc(pack.title)+'</b><div class="m">'+esc(pack.desc)+'</div></div>'+
       '<button class="btn sm" data-act="import-pack" data-id="'+pack.id+'">导入给'+targetLabel(importTarget)+"</button></div>";
  });
  h+='<label class="fl" for="importText">粘贴单词（一行一个）</label>'+
     '<textarea id="importText" placeholder="abandon /əˈbændən/ v. 放弃&#10;significant /sɪɡˈnɪfɪkənt/ adj. 重要的&#10;也支持：单词,中文意思 / 单词 - 中文 / 纯英文一行一个">'+esc(importTextDraft)+"</textarea>"+ocrBtnsHtml("importText")+
     '<div class="row" style="margin-top:10px"><label class="btn sm line" style="cursor:pointer">📁 选择 .txt / .csv 文件<input type="file" id="importFile" accept=".txt,.csv,.tsv,text/plain" class="hidden"></label>'+
     '<button class="btn sm ghost" data-act="import-preview">预览解析结果</button></div>';
  if(importPreview){
    h+='<p style="margin-top:12px"><b>预览：识别到 '+importPreview.length+" 个单词</b>，将导入给 "+targetLabel(importTarget)+"</p>"+
       importPreview.slice(0,15).map(function(w){return '<div class="wrow"><div class="grow"><span class="w">'+esc(w.word)+'</span> <span class="p">'+esc(w.phonetic)+'</span><div class="m">'+esc(normPos(w.meaning))+"</div></div></div>";}).join("")+
       (importPreview.length>15?'<p class="muted small">…还有 '+(importPreview.length-15)+" 个</p>":"")+
       '<button class="btn" style="width:100%;margin-top:12px" data-act="import-confirm">确认导入 '+importPreview.length+" 个给"+targetLabel(importTarget)+"</button>";
  }
  h+=pasteHtml();
  h+='<h3>手动添加一个生词（给 '+NAMES[p]+"）</h3>"+
     '<div class="row"><input id="addWord" placeholder="英文单词" style="flex:1;min-width:110px"><input id="addPhon" placeholder="音标 /…/（可空）" style="flex:1;min-width:110px"><input id="addMean" placeholder="中文意思" style="flex:1.4;min-width:130px"><button class="btn sm ghost" data-act="add-word">添加</button></div>';
  h+="</details></div>";
  /* list + clear */
  var allList=vocabOf(p).slice().sort(function(x,y){return x.word.localeCompare(y.word);});
  var catCounts={}; VOCAB_CATS.forEach(function(c){ catCounts[c[0]]=c[0]==="all"?allList.length:
    allList.filter(function(w){return wordCats(p,w).indexOf(c[0])>=0;}).length; });
  var list=vocabCat==="all"?allList:allList.filter(function(w){return wordCats(p,w).indexOf(vocabCat)>=0;});
  var searchQ=vocabSearch.trim().toLowerCase();
  if(searchQ)list=list.filter(function(w){
    return w.word.toLowerCase().indexOf(searchQ)>=0||String(w.meaning||"").toLowerCase().indexOf(searchQ)>=0;
  });
  h+='<div class="card" id="wordbookCard"><div class="row card-head"><h2 class="grow">'+NAMES[p]+" 的单词本（"+list.length+(vocabCat==="all"?"":" / 共 "+allList.length)+'）</h2></div>'+
     '<div class="chips">'+VOCAB_CATS.map(function(c){
       return '<button class="chip sel-chip'+(vocabCat===c[0]?" on":"")+'" data-act="vocab-cat" data-cat="'+c[0]+'">'+c[1]+" "+catCounts[c[0]]+"</button>";
     }).join("")+"</div>"+
     '<p class="muted small" style="margin:6px 0 0">分类按来源、错次和掌握级推导。</p>'+
     '<input id="vocabSearch" placeholder="搜索单词或中文意思" autocomplete="off" value="'+esc(vocabSearch)+'" style="margin-top:10px" aria-label="搜索单词本">'+
     (searchQ?'<p class="muted small" style="margin:6px 0 0">搜索「'+esc(vocabSearch.trim())+'」找到 '+list.length+' 个</p>':"");
  if(list.length){
    h+='<details class="manage"><summary>管理（导出备份 / 清空单词本）</summary><div class="manage-body">'+
       '<button class="btn sm line" data-act="export-vocab" data-fmt="txt">⬇ 导出备份 .txt</button>'+
       '<button class="btn sm line" data-act="export-vocab" data-fmt="json">⬇ 导出备份 .json</button>'+
       (p===me?'<button class="btn sm danger" data-act="clear-vocab">清空单词本…</button>':"")+
       '<span class="muted small">清空要二次确认（输入「清空」），建议先导出一份备份。</span></div></details>';
  }
  if(!list.length)h+='<p class="muted">'+(searchQ?"没找到匹配的词，换个关键词试试。":"还没有单词，先导入一个词包吧。")+'</p>';
  if(list.length)h+='<p class="list-count">已显示 '+Math.min(listLimit,list.length)+' / '+list.length+' 个</p>';
  h+=list.slice(0,listLimit).map(function(w){
    var status=!w.introduced?"新词":(w.due&&w.due<=t?"今天复习":"下次 "+(w.due||"").slice(5));
    return '<div class="wrow"><div class="grow"><span class="w">'+esc(w.word)+'</span> <span class="p">'+esc(w.phonetic||phoneticOf(w.word,""))+'</span> '+masteryBadge(p,w)+'<div class="m">'+esc(normPos(w.meaning))+'</div></div>'+
      '<span class="badge">'+status+'</span><button class="iconbtn" data-act="speak" data-text="'+esc(w.word)+'" aria-label="发音">'+SPK+'</button>'+
      (p===me?'<button class="iconbtn" data-act="del-word" data-id="'+esc(w.id)+'" aria-label="删除">🗑</button>':"")+'</div>';
  }).join("");
  if(list.length>listLimit)h+='<button class="btn line" style="width:100%;margin-top:10px" data-act="list-more">显示更多（已显示 '+Math.min(listLimit,list.length)+' / '+list.length+' 个）</button>';
  h+="</div>";
  return h;
}

/* ---------- course: list + lesson detail with 9 sections ---------- */
var COURSE_SECTIONS=[["goal","","目标"],["words","","单词"],["patterns","","句型"],["grammar","","语法"],["dialogue","","对话"],["listening","","听力"],["speaking","","口语"],["quiz","","小测"],["summary","","总结"],["checklist","","清单"]];
var CHECK_ITEMS=[
  ["goal","看懂本节目标","知道这节课学完要能做到什么"],
  ["words","核心单词过一遍","本节核心词逐个点读，不认识的加入单词本"],
  ["patterns","核心句型跟读","8 个句型模板 + 例句，读到顺口"],
  ["dialogue","双人对话分角色读","A/B 角色读一遍，再交换角色读一遍"],
  ["listening","听力练习做完","先听后答，错题看解析再听一遍"],
  ["grammar","语法讲解 + 小练习","规则、常见错误和 3 道改错题都过完"],
  ["speaking","双人口语任务完成","按步骤聊满建议时长，卡住用救援句"],
  ["quiz","课后小测做完","自动判分，错题已进错词本并看过解析"],
  ["review","和伙伴互查复盘","互相抽查 3 个词 + 2 个句型，说一句感受"]];
function lessonKeyOf(week,day){ return "w"+week+"d"+day; }
function lessonIndexOf(week,day){ return week*7+(day-1); }
function flatLessons(){
  var out=[],w,d;
  for(w=0;w<12;w++)for(d=1;d<=7;d++)out.push({week:w,day:d});
  return out;
}
function lessonMeta(week,day){
  if(week===0)return {level:day<=3?"入门进阶 ★★☆☆☆":"日常进阶 ★★★☆☆",mins:"约 45–60 分钟"};
  if(week<=3)return {level:"日常进阶 ★★★☆☆",mins:"约 45–60 分钟"};
  if(week<=7)return {level:"交流提升 ★★★★☆",mins:"约 45–60 分钟"};
  return {level:"雅思衔接 ★★★★☆",mins:"约 45–60 分钟"};
}
function shuffledOpts(opts,seed){
  return opts.map(function(o,i){return {o:o,i:i,h:hashStr(seed+"-"+i+"-"+o)};})
    .sort(function(a,b){return a.h-b.h;});
}
var enrichCache={};
function enrichLesson(week,day){
  var key=lessonKeyOf(week,day);
  if(enrichCache[key])return enrichCache[key];
  var base=getLesson(week,day), _entry=dailyEntry(week,day), extra=(_entry&&_entry.extra)||{words:"",patterns:[],dialogue:[],errors:[]};
  var seen={},words=[];
  function addWord(wd){ var k=wd.word.toLowerCase(); if(seen[k]||/\s/.test(wd.word.trim()))return; seen[k]=1; words.push(wd); }
  base.words.forEach(addWord);
  extra.words.split(";").forEach(function(s){ var p=s.split("|"); if(p.length>=3)addWord({word:p[0],phonetic:p[1],meaning:p[2]}); });
  var patterns=extra.patterns.map(function(p){return {template:p[0],zh:p[1],examples:[p[2],p[3]],exampleZh:[p[4]||"",p[5]||""]};}); /* v40.67 例句中文 p[4]/p[5]，旧缓存无此字段时为空不报错 */
  var dialogue=base.dialogue.concat(extra.dialogue.map(function(d){return {who:d[0],en:d[1],zh:d[2]};}));
  /* v40.58 听力答案对不上修复：此前每题只播对话中截取的 4 句（第 i 题播第 i*3 起 4 句），
     部分题答案所在句不在所播片段里（如时间课 Q1 答案在第5句、只播前4句），听到的和答案对不上。
     改为每题播本节完整基础对话（10句，题目均出自基础对话），答案信息一定在所听内容里；
     三题同一段音频，TTS 缓存只生成一次。 */
  var listenAudio=base.dialogue.map(function(d){return d.en;}).join(" ");
  var listening=base.listening.map(function(q,i){
    return {q:q.q,options:q.options,answer:q.answer,explain:q.explain,audio:listenAudio};
  });
  [1,5,9].forEach(function(li,n){
    var line=dialogue[li%dialogue.length];
    var opts=[line.zh,dialogue[(li+4)%dialogue.length].zh,dialogue[(li+8)%dialogue.length].zh];
    var sh=shuffledOpts(opts,key+"-listen-"+n), ans=0;
    sh.forEach(function(s,i){ if(s.i===0)ans=i; });
    listening.push({q:"听这句话，它的意思是？",options:sh.map(function(s){return s.o;}),answer:ans,
      explain:"原句："+line.en+"（"+line.zh+"）",audio:line.en});
  });
  var quiz=base.quiz.map(function(q){return {q:q.q,options:q.options,answer:q.answer,explain:q.explain};});
  [2,9,16].forEach(function(wi,n){
    var wd=words[wi%words.length];
    var opts=[wd.meaning,words[(wi+7)%words.length].meaning,words[(wi+13)%words.length].meaning];
    var sh=shuffledOpts(opts,key+"-vocab-"+n), ans=0;
    sh.forEach(function(s,i){ if(s.i===0)ans=i; });
    quiz.push({q:"单词 "+wd.word+" "+wd.phonetic+" 的意思是？",options:sh.map(function(s){return s.o;}),answer:ans,
      explain:wd.word+" = "+wd.meaning,word:wd});
  });
  if(patterns.length){
    var pat=patterns[1%patterns.length];
    var popts=[pat.template,patterns[3%patterns.length].template,patterns[5%patterns.length].template];
    var psh=shuffledOpts(popts,key+"-pattern"), pans=0;
    psh.forEach(function(s,i){ if(s.i===0)pans=i; });
    quiz.push({q:"「"+pat.zh+"」对应的句型模板是？",options:psh.map(function(s){return s.o;}),answer:pans,
      explain:"例句："+pat.examples[0]});
  }
  var grammarQuiz=extra.errors.map(function(e,i){
    var sh=shuffledOpts([e[0],e[1]],key+"-grammar-"+i), ans=0;
    sh.forEach(function(s,j){ if(s.i===1)ans=j; });
    return {q:"选出正确的句子：",options:sh.map(function(s){return s.o;}),answer:ans,explain:e[2]};
  });
  /* 每道题绑定错题入本内容：有对应单词用单词，语法/句型题用正确句本身，保证答错必进错词本 */
  function bindWrong(q){
    /* v38.5 只绑定可独立练习且归因可靠的单词：题自带单词，或正确答案本身
       就是单个单词。听力理解/句型模板/语法整句题不绑错词（答错只记本题
       成绩、看解析），不再子串猜词、不再把整句/中文选项塞进错词本。 */
    if(q.word&&isPracticeWord(q.word.word)){ q.wrongWord=q.word; return q; }
    var correct=String(q.options[q.answer]||"");
    if(isPracticeWord(correct)){
      var inBook=words.filter(function(w){return normWrongKey(w.word)===normWrongKey(correct);})[0];
      q.wrongWord=inBook||{word:cleanWrongWord(correct),phonetic:"",meaning:q.explain||""};
    }
    return q;
  }
  quiz.forEach(bindWrong); listening.forEach(bindWrong); grammarQuiz.forEach(bindWrong);
  var out={key:key,week:week,day:day,base:base,title:base.title,goal:base.goal,words:words,
    patterns:patterns,coreSentences:base.patterns,dialogue:dialogue,listeningTip:base.listeningTip,
    listening:listening,grammarTitle:base.grammarTitle,grammarPoints:base.grammarPoints,
    grammarExamples:base.grammarExamples,errors:extra.errors,grammarQuiz:grammarQuiz,
    speakingBasic:base.speakingBasic,speakingAdvanced:base.speakingAdvanced,quiz:quiz,
    meta:lessonMeta(week,day)};
  enrichCache[key]=out; return out;
}
function courseProg(key,p){
  var c=(state.course&&state.course[key]&&state.course[key][p])||null;
  return c||{checks:{},answers:{},ts:0};
}
function ensureCourseProg(key,p){
  if(!state.course)state.course={};
  if(!state.course[key])state.course[key]={};
  if(!state.course[key][p])state.course[key][p]={checks:{},answers:{},ts:0};
  var c=state.course[key][p];
  if(!c.checks)c.checks={}; if(!c.answers)c.answers={};
  return c;
}
function checkOn(key,p,item){ return (courseProg(key,p).checks[item]||0)>0; }
function checkCount(key,p){ return CHECK_ITEMS.filter(function(it){return checkOn(key,p,it[0]);}).length; }
function checkPct(key,p){ return Math.round(checkCount(key,p)/CHECK_ITEMS.length*100); }
/* v38.9 课程目录入口：只按当前用户自己的 9 项清单判断。无记录=尚未完成；
   结构损坏/清单值类型异常/今日课不在课程表时返回 null，调用方保持原行为。 */
function courseEntryState(pos,flat,p){
  function plain(v){ return !!v&&typeof v==="object"&&!Array.isArray(v); }
  if(!pos||!Array.isArray(flat)||!flat.length||(p!=="a"&&p!=="b")||
     !plain(state)||!plain(state.course)||!Array.isArray(CHECK_ITEMS)||CHECK_ITEMS.length!==9)return null;
  var todayKey=lessonKeyOf(pos.week,pos.day);
  var todayIdx=flat.findIndex(function(f){return f&&lessonKeyOf(f.week,f.day)===todayKey;});
  if(todayIdx<0)return null;
  function doneState(f){
    var key=lessonKeyOf(f.week,f.day), entry=state.course[key];
    if(entry===undefined)return false;
    if(!plain(entry))return null;
    var prog=entry[p];
    if(prog===undefined)return false;
    if(!plain(prog)||!plain(prog.checks))return null;
    var n=0;
    for(var i=0;i<CHECK_ITEMS.length;i++){
      var v=prog.checks[CHECK_ITEMS[i][0]];
      if(v===undefined)continue;
      if(typeof v!=="number"||!isFinite(v))return null;
      if(v>0)n++;
    }
    return n===CHECK_ITEMS.length;
  }
  var todayDone=doneState(flat[todayIdx]);
  if(todayDone===null)return null;
  if(!todayDone)return {kind:"today",target:flat[todayIdx],todayDone:false};
  var i,done,firstUnknown=false;
  for(i=todayIdx+1;i<flat.length;i++){
    done=doneState(flat[i]);
    if(done===false)return {kind:"next",target:flat[i],todayDone:true};
    if(done===null)firstUnknown=true;
  }
  /* 今日之后都完成但更早还有未完成课时，指向最早未完成课，避免误报全部完成。 */
  for(i=0;i<todayIdx;i++){
    done=doneState(flat[i]);
    if(done===false)return {kind:"next",target:flat[i],todayDone:true};
    if(done===null)firstUnknown=true;
  }
  return firstUnknown?null:{kind:"all-done",target:null,todayDone:true};
}
function answerOf(key,kind,qi){
  var a=courseProg(key,me).answers[kind+"-"+qi];
  return a?a.v:undefined;
}
function scoreOf(key,kind,questions){
  var score=0,answered=0;
  questions.forEach(function(q,qi){ var sel=answerOf(key,kind,qi);
    if(sel!==undefined){answered++; if(sel===q.answer)score++;} });
  return {score:score,answered:answered,total:questions.length};
}
function progBar(pct,label){
  return '<div class="progrow"><span class="proglabel">'+esc(label)+'</span><div class="bar grow"><i style="width:'+pct+'%"></i></div><b class="progpct">'+pct+"%</b></div>";
}
/* v40.68 听力写完查看原文：未做完不给入口（防偷看），做完可展开/收起逐句原文；
   展开状态只存界面变量不进同步，重做后完成判定失效自动重新隐藏。
   与独立听力的字幕开关区分：字幕是播放时逐句显隐，原文是做完后整段复盘（英文+中文）。 */
var transcriptOpen={};
function transcriptHtml(tkey,lines,done,hint){
  if(!done)return '<div class="row" style="margin-top:14px"><button class="btn sm line" disabled>查看原文（做完可看）</button>'+
    '<span class="muted small">'+esc(hint||"先做完这组听力，再看原文对答案")+"</span></div>";
  var open=!!transcriptOpen[tkey];
  var h='<div class="row" style="margin-top:14px"><button class="btn sm ghost" data-act="transcript-toggle" data-key="'+esc(tkey)+'" aria-expanded="'+open+'">'+(open?"收起原文":"查看原文")+"</button>"+
    '<span class="muted small">做完了，对照原文复盘</span></div>';
  if(open)h+='<div class="qcard" style="margin-top:10px"><h3 style="margin-top:0">听力原文</h3>'+lines.map(function(l,i){
    return '<p style="margin:8px 0"><span class="badge">'+esc(l.who||"")+'</span> <span class="muted small">第 '+(i+1)+' 句</span><br>'+
      '<span style="font-size:16.5px">'+esc(l.en)+"</span>"+(l.zh?'<br><span class="muted">'+esc(l.zh)+"</span>":"")+"</p>";
  }).join("")+"</div>";
  return h;
}
function quizHtml(kind,questions,lessonKey){
  var h="",st=scoreOf(lessonKey,kind,questions);
  questions.forEach(function(q,qi){
    var sel=answerOf(lessonKey,kind,qi), lkey=lessonKey+"-"+kind+"-"+qi;
    h+='<div class="qcard"><p style="margin:0"><b>'+(qi+1)+". "+esc(q.q)+"</b></p>";
    if(kind==="listen"){
      var heard=!!listened[lkey]||sel!==undefined;
      h+='<div class="row" style="margin-top:10px"><button class="btn sm" data-act="listen-play" data-key="'+lkey+'" data-text="'+esc(q.audio||"")+'">▶ '+(heard?"再听一遍":"先听音频")+"</button>"+
         (heard?'<span class="muted small">听完选答案</span>':'<span class="muted small">先点播放，听完才能选</span>')+"</div>";
      if(!heard){ h+='<p class="muted small" style="margin:10px 0 0">🔒 选项已隐藏，听完音频后出现（先听后答，不许先看选项猜）。</p></div>'; return; }
    }
    q.options.forEach(function(op,oi){
      var cls=sel===undefined?"":oi===q.answer?" right":oi===sel?" wrong":"";
      h+='<button class="opt'+cls+'" data-act="quiz" data-key="'+lkey+'" data-oi="'+oi+'" '+(sel!==undefined?"disabled":"")+'>'+esc(op)+(sel!==undefined&&oi===q.answer?" ✓":"")+"</button>";
    });
    if(sel!==undefined)h+='<p class="explain">'+(sel===q.answer?"✅ 答对了。":"❌ 答错了，正确答案已标绿。")+esc(q.explain)+"</p>";
    h+="</div>";
  });
  if(st.answered>0){
    h+='<div class="row" style="margin-top:14px"><span class="badge">已答 '+st.answered+" / "+st.total+" · 得分 "+st.score+" / "+st.total+"</span>"+
       (st.answered===st.total?'<span class="badge amber">'+(st.score===st.total?"全对 🎉":st.score>=Math.ceil(st.total*0.75)?"过关，错题看解析":"没过关，建议重做一遍")+"</span>":"")+
       '<button class="btn sm line" data-act="quiz-reset" data-kind="'+kind+'">重做这组题</button></div>';
  }
  return h;
}
function sectionDoneBtn(key,section){
  var on=checkOn(key,me,section);
  return '<button class="btn '+(on?"ghost":"")+'" style="width:100%;margin-top:16px" data-act="course-check" data-item="'+section+'">'+
    (on?"✓ 本分区已打勾（点此取消）":"学完了，标记本分区完成 ✓")+"</button>";
}
function viewCourseList(){
  var pos=coursePosition(), todayKey=lessonKeyOf(pos.week,pos.day);
  var flat=flatLessons();
  var myDone=flat.filter(function(f){return checkPct(lessonKeyOf(f.week,f.day),me)===100;}).length;
  var paDone=flat.filter(function(f){return checkPct(lessonKeyOf(f.week,f.day),partner())===100;}).length;
  var entry=courseEntryState(pos,flat,me);
  var entryBtn;
  if(entry&&entry.kind==="all-done"){
    entryBtn='<button class="btn" style="width:100%;margin-top:12px" disabled>✓ 全部课程已完成</button>';
  }else if(entry&&entry.kind==="next"){
    entryBtn='<button class="btn" style="width:100%;margin-top:12px" data-act="course-open" data-w="'+entry.target.week+'" data-d="'+entry.target.day+'">▶ 今日课程已完成，继续下一节：第 '+(entry.target.week+1)+" 周「"+esc(getLesson(entry.target.week,entry.target.day).title)+"」</button>";
  }else{
    /* 今日未完成，或进度结构不足以可靠判断时，保持原入口与跳转。 */
    entryBtn='<button class="btn" style="width:100%;margin-top:12px" data-act="course-open" data-w="'+pos.week+'" data-d="'+pos.day+'">▶ 继续今天的课：第 '+(pos.week+1)+" 周「"+esc(getLesson(pos.week,pos.day).title)+"」</button>";
  }
  var h=centerHead()+'<div class="card"><h2>日常英语 · 84 天日课</h2>'+
    '<p class="muted">12 周每天一节新课、共 84 天，每周一个生活主题拆 7 天，第 7 天本周实战+周测。每天约 45–60 分钟，忙时保底只做句型+对话。点任意一天进入当天课程。每节课分 10 个分区：目标、单词、句型、语法、对话、听力、口语、小测、总结、清单。<b>完成一节 = 该节 9 项清单全勾</b>，目录百分比和课内清单用同一份打勾记录。</p>'+
    progBar(Math.round(myDone/flat.length*100),NAMES[me]+" 已完成 "+myDone+"/"+flat.length+" 节（清单全勾）")+
    progBar(Math.round(paDone/flat.length*100),NAMES[partner()]+" 已完成 "+paDone+"/"+flat.length+" 节（清单全勾）")+
    entryBtn+
    '<div class="chips">'+[["all","全部课程"],["todo","我还没学完"],["done","我已学完"]].map(function(f){
      return '<button class="chip'+(courseFilter===f[0]?" on":"")+'" data-act="course-filter" data-f="'+f[0]+'">'+f[1]+"</button>";
    }).join("")+"</div></div>";
  for(var week=0;week<12;week++){
    var lessons=flat.filter(function(f){return f.week===week;});
    var visible=lessons.filter(function(f){
      var pct=checkPct(lessonKeyOf(f.week,f.day),me);
      return courseFilter==="all"||(courseFilter==="done"?pct===100:pct<100);
    });
    if(!visible.length)continue;
    var wk=WEEKS[week];
    var myAvg=Math.round(lessons.reduce(function(s,f){return s+checkPct(lessonKeyOf(f.week,f.day),me);},0)/lessons.length);
    var paAvg=Math.round(lessons.reduce(function(s,f){return s+checkPct(lessonKeyOf(f.week,f.day),partner());},0)/lessons.length);
    h+='<div class="card"><div class="row card-head"><h2 class="grow" style="margin:0">第 '+(week+1)+" 周 · "+esc(wk.theme)+"</h2>"+
       (week===pos.week?'<span class="badge amber">本周</span>':"")+"</div>"+
       '<p class="muted" style="margin:6px 0 0">'+esc(wk.phase)+"｜能做到："+esc(wk.canDo)+"</p>"+
       progBar(myAvg,NAMES[me]+" 本周进度")+progBar(paAvg,NAMES[partner()]+" 本周进度");
    visible.forEach(function(f){
      var les=enrichLesson(f.week,f.day), key=les.key;
      var myPct=checkPct(key,me), paPct=checkPct(key,partner());
      var isEntryTarget=!!(entry&&entry.kind==="next"&&entry.target&&lessonKeyOf(entry.target.week,entry.target.day)===key);
      var status=myPct===100?(key===todayKey?'<span class="badge">✓ 今日已完成</span>':'<span class="badge">✓ 我已学完</span>')
        :key===todayKey?'<span class="badge amber">今天学这节</span>'
        :isEntryTarget?'<span class="badge amber">下一节学这节</span>'
        :myPct>0?'<span class="badge">进行中</span>':'<span class="badge no">未开始</span>';
      h+='<button class="lesson-row" data-act="course-open" data-w="'+f.week+'" data-d="'+f.day+'">'+
        '<span class="grow"><b>'+(themeOf(f.week,f.day)?("主题 · "+esc(themeOf(f.week,f.day))+"（"+esc(les.title)+"）"):esc(les.title))+"</b> "+status+
        '<span class="lesson-goal">'+esc(les.goal)+"</span>"+
        '<span class="lesson-meta">'+esc(les.meta.level)+" · "+esc(les.meta.mins)+" · 单词 "+les.words.length+" · 句型 "+les.patterns.length+" · 对话 "+les.dialogue.length+" 句（约 "+Math.ceil(les.dialogue.length/2)+" 组 A/B 问答）</span>"+
        '<span class="lesson-meta">'+NAMES[me]+" 清单 "+checkCount(key,me)+"/"+CHECK_ITEMS.length+"（"+myPct+"%）· "+NAMES[partner()]+" 清单 "+checkCount(key,partner())+"/"+CHECK_ITEMS.length+"（"+paPct+"%）</span></span>"+
        '<span class="lesson-arrow">›</span></button>';
    });
    h+="</div>";
  }
  if(courseFilter!=="all"&&h.indexOf("lesson-row")<0)
    h+='<div class="card"><p class="muted" style="margin:0">这个筛选下还没有课程，切换到「全部课程」看看。</p></div>';
  return h;
}
function viewCourseDetail(){
  var pos=coursePosition();
  if(courseWeek===null){ courseWeek=pos.week; courseDay=pos.day; }
  var les=enrichLesson(courseWeek,courseDay), key=les.key;
  var flat=flatLessons(), idx=flat.findIndex(function(f){return lessonKeyOf(f.week,f.day)===key;});
  var h='<button class="btn sm line" data-act="course-list">← 返回课程目录</button>';
  h+='<div class="card" style="margin-top:12px"><p class="muted small" style="margin:0">第 '+(courseWeek+1)+" 周"+(" · 第 "+courseDay+" 天")+" · "+esc(WEEKS[courseWeek].theme)+"</p>"+
     '<h2 style="font-size:21px;margin:4px 0">'+(themeOf(courseWeek,courseDay)?("主题 · "+esc(themeOf(courseWeek,courseDay))):esc(les.title))+"</h2>"+
     (themeOf(courseWeek,courseDay)?'<p class="muted" style="margin:0">本节课：'+esc(les.title)+"</p>":"")+
     '<div class="chips" style="margin-top:6px"><span class="chip meta-chip">'+esc(les.meta.level)+'</span><span class="chip meta-chip">⏱ '+esc(les.meta.mins)+'</span><span class="chip meta-chip">单词 '+les.words.length+'</span><span class="chip meta-chip">对话 '+les.dialogue.length+' 句（约 '+Math.ceil(les.dialogue.length/2)+' 组问答）</span></div>'+
     progBar(checkPct(key,me),NAMES[me]+" 本节进度 "+checkCount(key,me)+"/"+CHECK_ITEMS.length)+
     progBar(checkPct(key,partner()),NAMES[partner()]+" 本节进度 "+checkCount(key,partner())+"/"+CHECK_ITEMS.length)+
     voiceSettingsHtml("course")+
     '<div class="course-tabs">'+COURSE_SECTIONS.map(function(s){
       var done=checkOn(key,me,s[0]);
       return '<button class="'+(courseSection===s[0]?"on":"")+'" data-act="course-section" data-s="'+s[0]+'">'+s[1]+" "+s[2]+(done?" ✓":"")+"</button>";
     }).join("")+"</div></div>";
  h+='<div class="card">'+courseSectionHtml(les)+"</div>";
  /* 底部导航：主按钮「下一步」走本节分区顺序（目标→单词→…→清单），
     到清单时主按钮变「下一节课」跳下一节课的目标分区；
     次要按钮「下一节课」随时跳下一节（清单页主按钮已是下一节课，不再重复） */
  var secIdx=COURSE_SECTIONS.findIndex(function(s){return s[0]===courseSection;});
  var nextSec=secIdx>=0&&secIdx<COURSE_SECTIONS.length-1?COURSE_SECTIONS[secIdx+1]:null;
  var hasNextLesson=idx>=0&&idx<flat.length-1;
  h+='<div class="course-nav">'+
     '<button class="btn ghost" data-act="course-list">课程目录</button>'+
     (nextSec
       ? (hasNextLesson?'<button class="btn line" data-act="course-next">下一节课</button>'
                        :'<button class="btn line" disabled>下一节课</button>')+
         '<button class="btn main" data-act="course-next-step">下一步：'+nextSec[2]+' →</button>'
       : (hasNextLesson?'<button class="btn main" data-act="course-next">下一节课 →</button>'
                        :'<button class="btn main" disabled>已是最后一节课</button>'))+
     "</div>";
  return h;
}
function courseSectionHtml(les){
  var key=les.key, s=courseSection, h="";
  if(s==="goal"){
    h+="<h2>本节目标与完成标准</h2><p><b>"+esc(les.goal)+"</b></p>"+
      '<p class="muted">本周能做到：'+esc(WEEKS[les.week].canDo)+"。预计用时 "+esc(les.meta.mins)+"，难度 "+esc(les.meta.level)+"。本节共 10 个学习分区，建议按分区顺序学：目标 → 单词 → 句型 → 语法 → 对话 → 听力 → 口语 → 小测 → 总结 → 清单，点底部「下一步」就会按这个顺序走。</p>"+
      '<p class="muted">完成标准说明：完成情况按 9 项清单统计（清单分区里逐项打勾，9 项全勾才算学完）；总结分区是回顾本课内容，不单独计入完成清单。</p>'+
      "<h3>完成标准（达到才算学完）</h3>"+
      ["核心单词 "+les.words.length+" 个逐个点读过，不认识的已加入单词本",
       "8 个句型模板能看着中文说出英文，例句跟读顺口",
       "双人对话 "+les.dialogue.length+" 句（约 "+Math.ceil(les.dialogue.length/2)+" 组 A/B 问答）：分角色读一遍、交换角色再读一遍",
       "听力 "+les.listening.length+" 题先听后答，至少答对 "+Math.ceil(les.listening.length*0.66)+" 题",
       "课后小测 "+les.quiz.length+" 题至少答对 "+Math.ceil(les.quiz.length*0.75)+" 题，错题进错词本并看过解析",
       "双人口语任务按步骤聊满建议时长，尽量不切中文"].map(function(x){
        return '<p style="margin:7px 0">• '+esc(x)+"</p>";}).join("");
    h+="<h3>本节内容一览</h3><div class=\"stat3\">"+
      '<div><div class="n">'+les.words.length+'</div><div class="t">核心单词</div></div>'+
      '<div><div class="n">'+les.patterns.length+'</div><div class="t">句型模板</div></div>'+
      '<div><div class="n">'+les.dialogue.length+'</div><div class="t">对话句数</div></div>'+
      '<div><div class="n">'+les.listening.length+'</div><div class="t">听力题</div></div>'+
      '<div><div class="n">'+les.quiz.length+'</div><div class="t">小测题</div></div>'+
      '<div><div class="n">'+checkCount(key,me)+"/"+CHECK_ITEMS.length+'</div><div class="t">我的打勾</div></div></div>';
    h+=sectionDoneBtn(key,"goal");
  }
  else if(s==="words"){
    h+="<h2>🔤 核心单词（"+les.words.length+" 个）</h2>"+
      '<p class="muted">单个词为主，都是这个场景里真会卡住人的词。点喇叭按钮听发音（美式/英式在上方语音设置里切换）；不认识的点「加入」进单词本，按复习节奏背。两个人的单词本分开加。每个词还能单独点「隐藏英文」，只遮英文、留音标和中文，自己先拼一拼再点显示。</p>'+
      '<div class="row"><button class="btn sm" data-act="course-add-all" data-target="a">全部加入'+NAMES.a+'单词本</button>'+
      '<button class="btn sm coral" data-act="course-add-all" data-target="b">全部加入'+NAMES.b+'单词本</button>'+
      '<button class="btn sm line" data-act="toggle-mean">'+(hideMean?"显示中文意思":"自测：隐藏中文")+"</button>"+
      '<button class="btn sm line" data-act="toggle-hide-en-all">'+(les.words.every(function(wd){return hiddenEn[key+":"+wd.word.toLowerCase()];})?"显示全部英文":"自测：一键隐藏英文")+"</button></div>";
    h+=les.words.map(function(wd){
      function addBtn(p){
        var inBook=vocabOf(p).some(function(x){return x.word.toLowerCase()===wd.word.toLowerCase();});
        return '<button class="btn sm '+(inBook?"added":"ghost")+'" data-act="course-add-word" data-word="'+esc(wd.word)+'" data-target="'+p+'" '+(inBook?"disabled":"")+">"+(inBook?"✓ 已在"+NAMES[p]+"本":"加入"+NAMES[p])+"</button>";
      }
      var enKey=key+":"+wd.word.toLowerCase(), enHidden=!!hiddenEn[enKey];
      var wex=wd.ex?{en:wd.ex[0],zh:wd.ex[1]}:exampleFor(wd), wcol=(wd.col||collocationsFor(wd)).slice(0,2);
      return '<div class="daily-word"><div class="row"><div class="grow">'+
        (enHidden
          ?'<button data-act="toggle-hide-en" data-key="'+esc(enKey)+'" aria-label="显示英文" style="font-weight:800;font-size:17px;letter-spacing:3px;padding:0;min-height:28px">••• <span class="muted" style="font-size:12.5px;letter-spacing:0;font-weight:600">点这里显示英文</span></button>'
          :'<span class="w" style="font-weight:800;font-size:17px">'+esc(wd.word)+"</span>")+
        ' <span class="p muted">'+esc(wd.phonetic)+"</span>"+
        (hideMean?'<div class="m muted">（先自己想意思，再点显示）</div>':'<div class="m muted">'+esc(normPos(wd.meaning))+"</div>")+
        (enHidden?"":'<div class="word-extra">'+(wcol.length?"搭配："+wcol.map(function(c){return "<b>"+esc(c[0])+"</b>"+(hideMean?"":"（"+esc(c[1])+"）");}).join(" · ")+"<br>":"")+
        "例句："+esc(wex.en)+(hideMean?"":'<br><span class="muted">'+esc(wex.zh)+"</span>")+"</div>")+"</div>"+
        '<button class="iconbtn" data-act="speak" data-kind="course" data-text="'+esc(wd.word)+'" aria-label="发音">'+SPK+'</button></div>'+
        '<div class="daily-actions">'+addBtn("a")+addBtn("b")+
        '<button class="btn sm line" data-act="toggle-hide-en" data-key="'+esc(enKey)+'">'+(enHidden?"显示英文":"隐藏英文")+"</button></div></div>";
    }).join("");
    h+=sectionDoneBtn(key,"words");
  }
  else if(s==="patterns"){
    h+="<h2>🧩 核心句型（"+les.patterns.length+" 个模板）</h2>"+
      '<p class="muted">先看模板和中文，自己试着造句，再点例句跟读。点任意英文单词查释义并单独发音，点喇叭听整句。每个模板给 2 个例句，替换里面的词就是自己的句子。</p>';
    h+=les.patterns.map(function(p,i){
      return '<div class="pattern-card"><p style="margin:0"><b>'+(i+1)+". "+tapWords(p.template)+'</b> <span class="muted">'+esc(p.zh)+(p.scene?" · 场景："+esc(p.scene):"")+'</span> '+
        '<button class="chip auto-speak" data-act="speak" data-kind="course" data-text="'+esc(p.template)+'" aria-label="朗读句型模板">'+SPK+' 读模板</button></p>'+
        p.examples.map(function(ex,ei){
          var ezh=(p.exampleZh&&p.exampleZh[ei])||"";
          return '<button class="line-say" data-act="speak" data-kind="course" data-text="'+esc(ex)+'"><span class="grow"><span class="en">'+tapWords(ex)+'</span>'+(ezh?'<span class="zh">'+esc(ezh)+'</span>':"")+'</span><span class="spk-btn" aria-hidden="true">'+SPK+'</span></button>';
        }).join("")+"</div>";
    }).join("");
    h+="<h3>整句跟读（本节核心句）</h3>"+les.coreSentences.map(function(p){
      return '<button class="line-say" data-act="speak" data-kind="course" data-text="'+esc(p.en)+'"><span class="grow"><span class="en">'+tapWords(p.en)+'</span><span class="zh">'+esc(p.zh)+'</span></span><span class="spk-btn" aria-hidden="true">'+SPK+'</span></button>';
    }).join("");
    h+=sectionDoneBtn(key,"patterns");
  }
  else if(s==="dialogue"){
    var nameA=roleSwap?NAMES.b:NAMES.a, nameB=roleSwap?NAMES.a:NAMES.b;
    h+="<h2>双人对话（"+les.dialogue.length+" 句，约 "+Math.ceil(les.dialogue.length/2)+" 组 A/B 问答）</h2>"+
      '<p class="muted">A 角色 = <b>'+nameA+"</b>，B 角色 = <b>"+nameB+"</b>。先逐句点读跟读，再分角色读一遍，然后交换角色再读一遍。隐藏中文可以自测听力。点任意英文单词查释义并单独发音，点喇叭听整句。连播每句之间会停顿一下，A/B 角色的发音人可在上方语音设置里分别绑定。</p>"+
      '<div class="row"><button class="btn sm" data-act="play-dialogue">▶ 连播整段</button>'+
      '<button class="btn sm line" data-act="stop-speak">⏹ 停止</button>'+
      '<button class="btn sm ghost" data-act="swap-roles">⇄ 交换角色</button>'+
      '<button class="btn sm line" data-act="toggle-zh">'+(hideZh?"显示中文":"隐藏中文")+"</button></div>";
    /* 跟读录音对比：选一句听原音 → 录自己读的 → 回放和原音对比（不做语音评分） */
    if(recState.lineIdx>=les.dialogue.length)recState.lineIdx=les.dialogue.length-1;
    if(recState.lineIdx<0)recState.lineIdx=0;
    var recLine=les.dialogue[recState.lineIdx];
    h+='<div class="rec-panel"><b>🎙️ 跟读录音对比</b>'+
      '<p class="muted small" style="margin:4px 0 0">选一句：先听原音，再录自己读的，回放对比语调和停顿。手机离嘴 20–30cm 正常说话即可，回放会自动调大音量。录音只留在这台设备本次打开期间，不上传。</p>'+
      '<div class="row" style="margin-top:10px"><button class="btn sm line" data-act="rec-prev" '+(recState.lineIdx<=0?"disabled":"")+'>‹ 上一句</button>'+
      '<span class="muted small">第 '+(recState.lineIdx+1)+" / "+les.dialogue.length+" 句 · "+recLine.who+" 角色（"+(recLine.who==="A"?nameA:nameB)+'）</span>'+
      '<button class="btn sm line" data-act="rec-next" '+(recState.lineIdx>=les.dialogue.length-1?"disabled":"")+'>下一句 ›</button></div>'+
      '<p class="rec-line">'+esc(recLine.en)+"</p>"+
      (hideZh?"":'<p class="muted small" style="margin:0">'+esc(recLine.zh)+"</p>")+
      '<div class="row" style="margin-top:10px">'+
      '<button class="btn sm ghost" data-act="rec-original" data-role="'+recLine.who+'" data-text="'+esc(recLine.en)+'">▶ 听原音</button>'+
      (recState.recording
        ?'<button class="btn sm coral" data-act="rec-stop"><span class="rec-dot" aria-hidden="true"></span>停止录音</button><span class="rec-level" aria-hidden="true"><i id="recLevelBar"></i></span><span class="muted small" id="recLevelHint">正在录，读完点停止（最长 60 秒自动停）</span>'
        :'<button class="btn sm" data-act="rec-start">● 开始录音</button>')+
      "</div>"+
      (recState.error?'<p class="small" style="color:var(--bad);margin:10px 0 0">'+esc(recState.error)+"</p>":"")+
      (recState.url&&!recState.recording
        ?'<p class="muted small" style="margin:12px 0 0">我的录音'+(recState.forIdx>=0?"（第 "+(recState.forIdx+1)+" 句）":"")+(recState.boosted?" · 已自动调大音量":"")+"："+esc(recState.forText)+"</p>"+
         '<audio controls playsinline preload="auto" src="'+recState.url+'" aria-label="回放我的跟读录音"></audio>'+
         '<div class="row" style="margin-top:8px"><button class="btn sm ghost" data-act="rec-original" data-role="'+(les.dialogue[recState.forIdx]?les.dialogue[recState.forIdx].who:"")+'" data-text="'+esc(recState.forText)+'">▶ 再听原音对比</button></div>'
        :"")+
      "</div>";
    h+=les.dialogue.map(function(d,i){
      return '<button class="line-say" data-act="speak" data-kind="course" data-role="'+d.who+'" data-text="'+esc(d.en)+'"><span class="who '+d.who+'">'+d.who+'</span><span class="grow"><span class="muted small">'+(i+1)+". "+(d.who==="A"?nameA:nameB)+'</span><br><span class="en">'+tapWords(d.en)+"</span>"+(hideZh?"":'<span class="zh">'+esc(d.zh)+"</span>")+'</span><span class="spk-btn" aria-hidden="true">'+SPK+'</span></button>';
    }).join("");
    h+=sectionDoneBtn(key,"dialogue");
  }
  else if(s==="listening"){
    var lst=scoreOf(key,"listen",les.listening);
    h+="<h2>听力练习（"+les.listening.length+" 题 · 先听后答）</h2>"+
      '<p class="muted">'+esc(les.listeningTip)+" 每题先点播放听音频，选项才会出现；答错看解析，再听一遍原句。</p>"+
      (lst.answered?'<p><span class="badge">当前得分 '+lst.score+" / "+lst.total+"</span></p>":"")+
      quizHtml("listen",les.listening,key);
    h+=transcriptHtml("course-"+key,les.dialogue,lst.total>0&&lst.answered===lst.total,"答完 "+lst.total+" 题后可看原文（现在已答 "+lst.answered+" 题）");
    h+=sectionDoneBtn(key,"listening");
  }
  else if(s==="grammar"){
    h+="<h2>📐 语法讲解 · "+esc(les.grammarTitle)+"</h2>"+
      "<h3>规则</h3>"+les.grammarPoints.map(function(g){return '<p style="margin:7px 0">• '+esc(g)+"</p>";}).join("")+
      "<h3>例句（点读跟读）</h3>"+les.grammarExamples.map(function(p){
        return '<button class="line-say" data-act="speak" data-kind="course" data-text="'+esc(p.en)+'"><span class="grow"><span class="en">'+tapWords(p.en)+'</span><span class="zh">'+esc(p.zh)+'</span></span><span class="spk-btn" aria-hidden="true">'+SPK+'</span></button>';
      }).join("")+
      "<h3>常见错误（中国人最容易错的）</h3>"+les.errors.map(function(e){
        return '<div class="pattern-card"><p style="margin:0;color:var(--bad)">✗ '+tapWords(e[0])+'</p><p style="margin:4px 0;color:var(--teal-d)"><b>✓ '+tapWords(e[1])+'</b> '+
          '<button class="chip auto-speak" data-act="speak" data-kind="course" data-text="'+esc(e[1])+'" aria-label="朗读正确句子">'+SPK+' 读正确句</button></p><p class="muted small" style="margin:0">'+esc(e[2])+"</p></div>";
      }).join("")+
      "<h3>语法小练习（"+les.grammarQuiz.length+" 题改错）</h3>"+quizHtml("grammar",les.grammarQuiz,key);
    h+=sectionDoneBtn(key,"grammar");
  }
  else if(s==="speaking"){
    var remain=timerRemain();
    h+="<h2>🗣️ 双人口语任务</h2>"+
      '<p class="muted">两个人一起做，全程尽量英文。卡住不许切中文，先用下面的救援句拖住，再换简单词绕过去。</p>'+
      "<h3>任务步骤</h3>"+
      ["第 1 步 · 跟读热身（3 分钟）：去「对话」分区连播整段，逐句跟读到顺口。",
       "第 2 步 · 分角色读（5 分钟）：A 读 A 句、B 读 B 句，读完交换角色再来一遍。",
       "第 3 步 · 第一轮实战："+les.speakingBasic,
       "第 4 步 · 第二轮进阶："+les.speakingAdvanced,
       "第 5 步 · 互问互答（3 分钟）：轮流用本节句型向对方提问，答不上来就用救援句，再一起查句型分区。"].map(function(x){
        return '<p style="margin:8px 0">'+esc(x)+"</p>";}).join("")+
      "<h3>计时器（建议每轮 5–10 分钟）</h3>"+
      '<div class="timer" id="speakTimer">'+fmtTimer(remain)+"</div>"+
      '<div class="row" style="justify-content:center">'+
      [5,10,15].map(function(m){return '<button class="btn sm ghost" data-act="timer-start" data-min="'+m+'">'+m+" 分钟</button>";}).join("")+
      '<button class="btn sm line" data-act="timer-pause">'+(timerState.running?"暂停":"继续")+"</button>"+
      '<button class="btn sm line" data-act="timer-reset">重置</button></div>'+
      "<h3>卡住时救援句（先背熟这几句）</h3>"+
      [["Let me think…","让我想想……"],["How do you say this in English?","这个用英语怎么说？"],
       ["Sorry, could you say that again slowly?","抱歉，能慢慢再说一遍吗？"],
       ["What I mean is…","我的意思是……"],["For example…","比如说……"],
       ["Anyway, let's keep going.","反正，我们继续吧。"]].map(function(r){
        return '<button class="line-say" data-act="speak" data-kind="course" data-text="'+esc(r[0])+'"><span class="grow"><span class="en">'+tapWords(r[0])+'</span><span class="zh">'+esc(r[1])+'</span></span><span class="spk-btn" aria-hidden="true">'+SPK+'</span></button>';
      }).join("");
    h+=sectionDoneBtn(key,"speaking");
  }
  else if(s==="quiz"){
    var qst=scoreOf(key,"quiz",les.quiz), qPass=Math.ceil(les.quiz.length*0.75);
    h+="<h2>✍️ 课后小测（"+les.quiz.length+" 题）</h2>"+
      '<p class="muted">点选即判对错并给解析。答错的题会自动收进<b>你的错词本</b>（单词页可复习）。'+les.quiz.length+' 题至少答对 '+qPass+' 题算过关。</p>'+
      (qst.answered===qst.total?'<p><span class="badge '+(qst.score>=qPass?"":"amber")+'">最终得分 '+qst.score+" / "+qst.total+(qst.score>=qPass?" · 过关 🎉":" · 没过关，看解析后重做")+"</span></p>":"")+
      quizHtml("quiz",les.quiz,key);
    h+=sectionDoneBtn(key,"quiz");
  }
  else if(s==="summary"){
    var sumL=scoreOf(key,"listen",les.listening), sumQ=scoreOf(key,"quiz",les.quiz), sumG=scoreOf(key,"grammar",les.grammarQuiz);
    h+="<h2>本课总结"+(themeOf(les.week,les.day)?" · 主题「"+esc(themeOf(les.week,les.day))+"」":" · "+esc(les.title))+"</h2>"+
      "<p><b>目标回顾：</b>"+esc(les.goal)+"</p>"+
      "<h3>核心句型（看着中文能说出英文）</h3>"+
      les.patterns.slice(0,4).map(function(p){return '<p style="margin:7px 0">• <b>'+esc(p.template)+'</b> <span class="muted">'+esc(p.zh)+"</span></p>";}).join("")+
      "<h3>重点语法</h3><p>"+esc(les.grammarTitle)+"</p>"+
      "<h3>我的成绩</h3><p>听力 "+sumL.score+" / "+sumL.total+" · 语法练习 "+sumG.score+" / "+sumG.total+" · 课后小测 "+sumQ.score+" / "+sumQ.total+"</p>"+
      progBar(checkPct(key,me),NAMES[me]+" 本节清单 "+checkCount(key,me)+"/"+CHECK_ITEMS.length)+
      progBar(checkPct(key,partner()),NAMES[partner()]+" 本节清单 "+checkCount(key,partner())+"/"+CHECK_ITEMS.length)+
      '<p class="muted">复盘动作：和伙伴互相抽查 3 个核心词 + 2 个句型，各说一句今天的感受；错题已进错词本，明天优先复习。</p>'+
      '<div class="row" style="margin-top:12px"><button class="btn grow" data-act="course-check" data-item="review">'+(checkOn(key,me,"review")?"✓ 已和伙伴互查复盘（点此取消）":"和伙伴互查完，标记复盘 ✓")+"</button>"+
      '<button class="btn ghost grow" data-act="course-sub" data-sub="roleplay">去口语角色扮演</button></div>';
  }
  else{
    h+="<h2>✅ 本节打勾清单</h2>"+
      '<p class="muted">学完一项勾一项，进度自动同步给伙伴。两个人各自打勾，9 项清单全部勾完这节课才算学完（本节共 10 个分区，总结分区不单独计入清单）。</p>'+
      progBar(checkPct(key,me),NAMES[me]+"（我）"+checkCount(key,me)+"/"+CHECK_ITEMS.length)+
      progBar(checkPct(key,partner()),NAMES[partner()]+" "+checkCount(key,partner())+"/"+CHECK_ITEMS.length);
    if(checkPct(key,me)===100)h+='<p><span class="badge amber">🎉 你已学完本节课，点下面「下一节课」继续吧</span></p>';
    h+=CHECK_ITEMS.map(function(it){
      var mine=checkOn(key,me,it[0]), theirs=checkOn(key,partner(),it[0]);
      return '<button class="task'+(mine?" on":"")+'" data-act="course-check" data-item="'+it[0]+'"><span class="box">'+(mine?"✓":"")+"</span>"+
        "<span><b>"+esc(it[1])+'</b><span class="how">'+esc(it[2])+"</span></span>"+
        '<span class="mins">'+NAMES[partner()]+(theirs?" ✓":" 未勾")+"</span></button>";
    }).join("");
    h+='<div class="row" style="margin-top:14px"><button class="btn ghost grow" data-act="course-list">回课程目录</button>'+
       '<button class="btn line grow" data-act="course-section" data-s="quiz">去做课后小测</button></div>';
  }
  return h;
}
function viewCourse(){
  if(!dataReady.apply(null,["WEEKS","LISTEN_SETS","ROLEPLAYS","EXAM_GRAMMAR","WORD_PACKS"].concat(allDailyDataNames()))){
    loadDataAll(["WEEKS","LISTEN_SETS","ROLEPLAYS","EXAM_GRAMMAR","WORD_PACKS"].concat(allDailyDataNames()));
    return dataLoadingHtml();
  }
  var pos=coursePosition();
  if(courseWeek===null){ courseWeek=pos.week; courseDay=pos.day; }
  if(courseSub==="ai")return viewAiTeacher();
  if(courseSub==="essay")return centerHead()+essayCardHtml();
  if(courseSub==="trans")return centerHead()+trgCardHtml();
  if(courseTrack==="exam")return viewExam();
  if(courseSub==="listen")return viewListen();
  if(courseSub==="roleplay")return viewRoleplay();
  return courseMode==="detail"?viewCourseDetail():viewCourseList();
}
/* ================= v26 第二阶段：课程中心（日常英语 / 考研英语） =================
   数据说明（仍存同步中转保存的同一份 JSON 里同步）：
   - examRecords[人][题目ID]：考研语法/长难句/阅读答题、翻译译文与自查、作文稿与评分；
   - listenRecords[人][题目ID]：听力填空、听写、理解测试的作答与判分；
   - speakRecords[人][场景ID]：角色扮演对话记录与反馈摘要。
   三者都按 a/b 分人存、按 ts 合并（新者胜），互不覆盖；课程/题目 ID 两人共用同一套。
   全部练习内容为 AI 原创，不冒充考研真题；听力为语音合成朗读，不是真人录音。 */
var courseTrack="daily", courseSub="", examModule="home", examTopic="";
var THEMES18=["自我介绍","日常问候","介绍家庭和朋友","兴趣爱好","学校与学习","时间和日期","购物","餐厅点餐","问路与交通","酒店入住","旅行与出行","天气与生活","电话交流","工作与职业","表达观点和感受","医疗与身体不适","日常社交","突发情况和求助"];
/* 18 主题体系与现有 18 节课按内容对齐（不是按顺序硬贴标签）；
   无对应主题的课只显示原课名。 */
var LESSON_THEME=["自我介绍","时间和日期","介绍家庭和朋友","餐厅点餐","购物","问路与交通","学校与学习","天气与生活","医疗与身体不适","","工作与职业","表达观点和感受","旅行与出行","突发情况和求助","","兴趣爱好","日常社交",""];
function themeOf(week,day){ return ""; } /* v40.70 84天日课标题本身即主题，不再叠18主题标签 */
function recGet(field,key,p){ var f=state[field]&&state[field][p||me]; return f?f[key]:undefined; }
function recSet(field,key,val,owner){
  /* v37.5 记录归属在写入层决定：owner 是请求发起时冻结的身份（AI 结果），
     不传时才是当前用户（同步的本地操作）。非法 owner 直接拒绝，不落到当前身份。 */
  var who=owner===undefined?me:owner;
  if(who!=="a"&&who!=="b")return false;
  if(!state[field])state[field]={a:{},b:{}}; if(!state[field][who])state[field][who]={};
  val.ts=Date.now();
  /* v37.4 删除后重新创建的 AI 记录，ts 必须严格大于墓碑时间，
     否则同毫秒新建会被墓碑误杀；旧墓碑保留，由上限淘汰。 */
  if(field==="aiRecords"&&state.aiDeleted){
    var tomb=state.aiDeleted[who+":"+key];
    if(tomb&&val.ts<=tomb)val.ts=tomb+1;
  }
  /* v38.4 删除后新建的练习记录 ts 严格大于通用墓碑，不被旧墓碑误删 */
  if(state.recDeleted){
    var rtomb2=state.recDeleted[recTombKey(who,field,key)];
    if(rtomb2&&val.ts<=rtomb2)val.ts=rtomb2+1;
  }
  state[field][who][key]=val; saveSoon(); return true; }
function ttsOK(){ return typeof window!=="undefined"&&"speechSynthesis" in window&&typeof SpeechSynthesisUtterance!=="undefined"; }
function srOK(){ return typeof window!=="undefined"&&!!(window.SpeechRecognition||window.webkitSpeechRecognition); }
/* v33.1：iOS Safari 等不支持网页语音识别时不显示语音按钮，改提示用键盘听写 */
var SR_HINT="当前浏览器暂不支持网页语音识别。你可以点击键盘上的麦克风图标，使用 iPhone 自带听写功能，说完后点击发送即可。";
function srHintHtml(){ return srOK()?"":'<p class="explain" role="note">🎤 '+SR_HINT+"</p>"; }

/* v40.37 课程中心查词翻译：单词先查本地词库（两人单词本/错词本/课程核心词/常用词，
   含词形还原），查不到再 AI 补；句子/短语/中文走 AI 翻译（ai-proxy，Key 在后端）。
   v40.55：AI 查词/翻译结果写入 state.dictCache 双人共享同步缓存（最早生成者胜出），
   同词/同句再查直接读缓存不再重复调用；加入单词本走现有 importWords。 */
var dictQ="", dictBusy=false, dictErr="", dictRes=null, dictSeq=0;
function dictIsWord(q){ return /^[A-Za-z][A-Za-z'\-]*$/.test(q); }
function dictParseAi(reply,q){
  var out={query:q,word:"",phonetic:"",meaning:"",example:"",exampleZh:"",trans:"",source:"AI"};
  String(reply||"").split(/\n/).forEach(function(line){
    var m=line.match(/^\s*(WORD|PHONETIC|MEANING|EXAMPLE_ZH|EXAMPLE|TRANS)\s*[:：]\s*(.+)$/i);
    if(!m)return; var v=m[2].trim();
    if(m[1].toUpperCase()==="WORD")out.word=v;
    else if(m[1].toUpperCase()==="PHONETIC")out.phonetic=v;
    else if(m[1].toUpperCase()==="MEANING")out.meaning=v;
    else if(m[1].toUpperCase()==="EXAMPLE_ZH")out.exampleZh=v;
    else if(m[1].toUpperCase()==="EXAMPLE")out.example=v;
    else if(m[1].toUpperCase()==="TRANS")out.trans=v;
  });
  if(!out.meaning&&!out.trans)out.trans=String(reply||"").trim();
  return out;
}
function dictShared(){ if(!state||typeof state!=="object")return null;
  if(!state.dictCache||typeof state.dictCache!=="object"||Array.isArray(state.dictCache))state.dictCache={};
  return state.dictCache; }
function dictCacheKey(q){
  var t=q.trim().replace(/\s+/g," ");
  return dictIsWord(t)?("w:"+t.toLowerCase()):("t:"+t);
}
function dictCacheGet(q){
  var shared=dictShared(); if(!shared)return null;
  var e=shared[dictCacheKey(q)];
  if(!e||(!e.meaning&&!e.trans))return null;
  return {query:q,word:e.word||"",phonetic:e.phonetic||"",meaning:e.meaning||"",
    example:e.example||"",exampleZh:e.exampleZh||"",trans:e.trans||"",source:"AI缓存"};
}
function dictCacheStore(q,res){
  var shared=dictShared(); if(!shared||(!res.meaning&&!res.trans))return;
  var k=dictCacheKey(q);
  if(shared[k])return; /* 已有固定版不覆盖 */
  shared[k]={word:res.word||"",phonetic:res.phonetic||"",meaning:res.meaning||"",
    example:res.example||"",exampleZh:res.exampleZh||"",trans:res.trans||"",source:"AI",ts:Date.now()};
  var keys=Object.keys(shared);
  if(keys.length>1000){ keys.sort(function(x,y){return (shared[y].ts||0)-(shared[x].ts||0)||(x<y?-1:1);});
    keys.slice(1000).forEach(function(x){delete shared[x];}); }
  if(room)saveSoon(true);
}
function dictLookup(){
  var q=dictQ.trim(); dictErr="";
  if(!q){ toast("先输入单词或句子"); return; }
  if(q.length>500){ dictErr="太长了，最多 500 字，长段落请用 AI 翻译批改"; render(); return; }
  var seq=++dictSeq, owner=me, ownerRoom=room, ownerGen=roomGen;
  if(dictIsWord(q)){
    var hit=lookupWord(q);
    if(hit){
      dictRes={query:q,word:hit.word,phonetic:hit.phonetic,meaning:hit.meaning,example:"",exampleZh:"",trans:"",source:hit.source};
      dictBusy=false; render(); speak(hit.word,cardAccent); return;
    }
  }
  var cached=dictCacheGet(q);
  if(cached){ /* 查过的不再重复调用 AI */
    dictRes=cached; dictBusy=false; render();
    var sayC=dictIsWord(q)?cached.word:(/[\u4e00-\u9fff]/.test(q)?cached.trans:"");
    if(sayC)speak(sayC,cardAccent,/[\u4e00-\u9fff]/.test(q)?"course":undefined);
    return;
  }
  dictBusy=true; dictRes=null; render();
  var isZh=/[\u4e00-\u9fff]/.test(q);
  var prompt;
  if(dictIsWord(q)){
    prompt="你是英汉词典。查英文单词「"+q+"」，严格按下面格式输出，不要多余文字：\nWORD: 单词原形\nPHONETIC: /英式音标/\nMEANING: 词性. 中文释义（多个义项用；隔开）\nEXAMPLE: 一个简单英文例句\nEXAMPLE_ZH: 例句中文翻译";
  }else if(isZh){
    prompt="把下面中文翻译成自然地道的英文，只输出一行：\nTRANS: 英文译文\n中文："+q;
  }else{
    prompt="把下面英文翻译成自然通顺的中文，只输出一行：\nTRANS: 中文译文\n英文："+q;
  }
  aiCall("chat",[{role:"user",content:prompt}]).then(function(reply){
    if(seq!==dictSeq||owner!==me||ownerRoom!==room||ownerGen!==roomGen)return;
    dictBusy=false; dictRes=dictParseAi(reply,q);
    if(dictIsWord(q)&&!dictRes.word)dictRes.word=q;
    dictCacheStore(q,dictRes); /* 固定缓存双人同步，再查不再花钱 */
    render();
    var say=dictIsWord(q)?dictRes.word:(isZh?dictRes.trans:"");
    if(say)speak(say,cardAccent,isZh?"course":undefined);
  }).catch(function(e){
    if(seq!==dictSeq||owner!==me||ownerRoom!==room||ownerGen!==roomGen)return;
    dictBusy=false; dictErr=(e&&e.message)||"查询失败，请重试"; render();
  });
}
function dictResultHtml(){
  if(dictBusy)return '<p class="muted" style="margin:8px 0 0">查询中…</p>';
  if(dictErr)return '<p class="muted" style="margin:8px 0 0;color:var(--coral,#d95f4b)">'+esc(dictErr)+'</p>';
  var r=dictRes; if(!r)return "";
  var h='<div style="margin-top:10px;padding:12px;border:1px solid var(--line,#e5e0d8);border-radius:14px">';
  if(r.word){
    h+='<div class="row" style="align-items:baseline;gap:8px;flex-wrap:wrap"><b style="font-size:20px">'+esc(r.word)+'</b>'+
      (r.phonetic?'<span class="muted">'+esc(r.phonetic)+'</span>':"")+
      '<span class="badge">'+esc(r.source)+'</span></div>';
    if(r.meaning)h+='<p style="margin:6px 0 0">'+esc(r.meaning)+'</p>';
    if(r.example)h+='<p class="muted" style="margin:6px 0 0">'+tapWords(r.example)+" "+(r.exampleZh?"（"+esc(r.exampleZh)+"）":"")+'</p>';
    h+='<div class="row" style="margin-top:10px;flex-wrap:wrap">'+
      '<button class="btn sm ghost" data-act="dict-speak">🔊 发音</button>'+
      ["a","b"].map(function(pp){
        var inBook=vocabOf(pp).some(function(x){return x.word.trim().toLowerCase()===r.word.toLowerCase();});
        return '<button class="btn sm ghost" data-act="dict-add" data-target="'+pp+'" '+(inBook?"disabled":"")+">"+
          (inBook?"✓ 已在"+NAMES[pp]+"本":"＋ 加入"+NAMES[pp]+"本")+"</button>";
      }).join("")+"</div>";
  }else{
    h+='<p class="muted" style="margin:0">'+esc(r.query)+'</p>'+
      '<p style="margin:6px 0 0;font-size:17px">'+esc(r.trans)+'</p>'+
      '<div class="row" style="margin-top:10px"><button class="btn sm ghost" data-act="dict-speak">🔊 读英文</button></div>';
  }
  return h+"</div>";
}
function dictHtml(){
  return '<div style="margin-top:12px"><div class="row" style="gap:8px">'+
    '<input id="dictInput" type="text" maxlength="500" placeholder="查单词或翻译句子（中英文都可以）" value="'+esc(dictQ)+'" '+
    'style="flex:1;min-width:0;padding:11px 14px;border-radius:14px;border:1px solid var(--line,#e5e0d8);font-size:16px;background:var(--card,#fff);color:inherit">'+
    '<button class="btn ghost" data-act="dict-clear" title="清空输入和结果" aria-label="清空">✕ 清空</button>'+
    '<button class="btn" data-act="dict-go" '+(dictBusy?"disabled":"")+">"+(dictBusy?"查询中":"查词翻译")+"</button></div>"+
    ocrBtnsHtml("dictInput")+dictResultHtml()+"</div>";
}
function centerHead(){
  var h='<div class="card"><h2>课程中心</h2><div class="seg" role="tablist" aria-label="学习方向">'+
    [["daily","日常英语"],["exam","考研英语"]].map(function(t){
      return '<button data-act="course-track" data-track="'+t[0]+'" class="'+(courseTrack===t[0]?"on":"")+'" aria-pressed="'+(courseTrack===t[0])+'">'+t[1]+"</button>";
    }).join("")+"</div>"+
    '<div class="row" style="margin-top:10px"><button class="btn coral grow" data-act="ai-open">🤖 AI 英语老师 · 开放问答</button>'+
    '<button class="btn grow" data-act="essay-open">✍️ AI 作文批改</button>'+'<button class="btn grow" data-act="trg-open">🌐 AI 翻译批改</button></div>'+dictHtml();
  if(courseTrack==="daily"){
    h+='<p class="muted">两人共同重点：18 个生活主题（同一套课程、同一顺序），外加独立听力与口语角色扮演。成绩与答题记录按人分开存。</p>'+
      '<div class="row"><button class="btn grow" data-act="course-sub" data-sub="listen">🎧 听力训练</button>'+
      '<button class="btn grow" data-act="course-sub" data-sub="roleplay">🗣️ 口语角色扮演</button></div>'+
      '<details class="manage"><summary>18 个主题分别在哪学（覆盖对照）</summary><div class="manage-body">'+
      [["自我介绍","主题课「自我介绍」"],["日常问候","融在主题课「自我介绍」+ 听力 + 角色扮演"],["介绍家庭和朋友","主题课「家人与喜好」"],["兴趣爱好","主题课「故事与复述」"],
       ["学校与学习","主题课「周测与复盘」"],["时间和日期","主题课「日常作息」"],["购物","主题课「购物」+ 角色扮演"],["餐厅点餐","主题课「点餐」+ 听力 + 角色扮演"],
       ["问路与交通","主题课「问路与出行」+ 听力 + 角色扮演"],["酒店入住","听力 + 角色扮演"],["旅行与出行","主题课「出行与旅行」"],
       ["天气与生活","主题课「时间、天气与计划」"],["电话交流","听力 + 角色扮演"],["工作与职业","主题课「工作与学习」"],
       ["表达观点和感受","主题课「喜好、观点与理由」"],["医疗与身体不适","主题课「吃喝与健康生活」"],["日常社交","主题课「社会话题入门」"],
       ["突发情况和求助","主题课「解决问题 · 求助与建议」"]].map(function(t){
        return '<p style="margin:6px 0"><b>'+t[0]+"</b> · "+t[1]+"</p>"; }).join("")+"</div></details>"+
      '<div class="row" style="margin-top:8px"><button class="btn ghost grow" data-act="exam-vocab" data-cat="daily">日常词汇（单词本）</button>'+
      '<button class="btn ghost grow" data-act="course-sub" data-sub="">课程目录</button></div>';
  }else{
    h+='<p class="muted">考研英语二专项，与日常英语分开管理。基础语法、长难句、阅读、翻译和作文的预设材料均为 <b>AI 原创辅助练习</b>，不是历年真题，不能代替历年真题训练；备考后期请配合真题限时练习。从基础语法逐步过渡到阅读、翻译与作文。</p>'+
      '<div class="chips">'+[["home","专项总览"],["vocab","核心词汇"],["grammar","基础语法"],["long","长难句"],["reading","阅读理解"],["trans","英译汉"],["write","作文批改"]].map(function(m){
        return '<button class="chip sel-chip'+(examModule===m[0]?" on":"")+'" data-act="exam-module" data-m="'+m[0]+'">'+m[1]+"</button>";
      }).join("")+"</div>";
  }
  return h+"</div>";
}
/* 通用选择题：field=记录字段，prefix=题目ID前缀；答错进错词本（有 wrongWord 时） */
function recQuizHtml(field,prefix,questions){
  var h="",done=0,score=0;
  questions.forEach(function(q,qi){
    var rec=recGet(field,prefix+"-"+qi), sel=rec?rec.v:undefined;
    if(sel!==undefined){done++; if(sel===q.answer)score++;}
    h+='<div class="qcard"><p style="margin:0"><b>'+(qi+1)+". "+esc(q.q)+"</b></p>";
    q.options.forEach(function(op,oi){
      var cls=sel===undefined?"":oi===q.answer?" right":oi===sel?" wrong":"";
      h+='<button class="opt'+cls+'" data-act="rec-pick" data-field="'+field+'" data-key="'+prefix+"-"+qi+'" data-oi="'+oi+'" '+(sel!==undefined?"disabled":"")+'>'+esc(op)+(sel!==undefined&&oi===q.answer?" ✓":sel!==undefined&&oi===sel?" ✕":"")+"</button>";
      if(sel!==undefined&&q.optWhy&&q.optWhy[oi])h+='<p class="explain" style="margin:2px 0 0 4px">'+esc(q.optWhy[oi])+"</p>";
    });
    if(sel!==undefined)h+='<p class="explain">'+(sel===q.answer?"✅ 答对了。":"❌ 答错了，正确答案已标绿。")+esc(q.explain||"")+"</p>";
    h+="</div>";
  });
  if(done)h+='<p style="margin-top:12px"><span class="badge">已答 '+done+" / "+questions.length+" · 答对 "+score+" 题</span> "+
    '<button class="btn sm line" data-act="rec-reset" data-field="'+field+'" data-prefix="'+prefix+'">重做这组</button></p>';
  return h;
}
function recScore(field,prefix,questions,p){
  var s=0,d=0; questions.forEach(function(q,qi){ var r=recGet(field,prefix+"-"+qi,p); if(r){d++; if(r.v===q.answer)s++;} });
  return {score:s,done:d,total:questions.length};
}

/* ---------- 听力训练（AI 原创材料 · 语音合成朗读） ---------- */
let LISTEN_SETS = []; /* v40.62 数据拆到 data/listen-sets.json 按需加载 */
var lsState={set:0,idx:0,showEn:true,showZh:false,paused:false,playing:false};
var lsDraft={};
function normEn(s){ return String(s||"").toLowerCase().replace(/[’]/g,"'").replace(/[^a-z0-9' ]+/g," ").replace(/\s+/g," ").trim(); }
/* v38.2 听写判分：按词序对齐（序列对齐 DP），不再是无序词袋计数。
   标准化：小写、标点转空格、多空格合并、常见缩写展开（don't=do not 等不误伤）。
   对齐信用：同位置序列对齐的完全相同词=1；拼写接近（Damerau 编辑距离1且词长≥4）=0.6，
   距离2且词长≥8=0.35；错词/漏词/多词/重复词信用0。
   得分 = round(200×信用/(原句词数+作答词数))，即带部分分的词级 F1，封顶100。
   词序全反时序列对齐最多对上1个词，得分很低，不再满分。 */
var DICT_CONTRACTIONS={"i'm":"i am","you're":"you are","he's":"he is","she's":"she is","it's":"it is","we're":"we are","they're":"they are","i've":"i have","we've":"we have","they've":"they have","i'll":"i will","you'll":"you will","we'll":"we will","they'll":"they will","don't":"do not","doesn't":"does not","didn't":"did not","can't":"cannot","couldn't":"could not","won't":"will not","wouldn't":"would not","isn't":"is not","aren't":"are not","wasn't":"was not","weren't":"were not","haven't":"have not","hasn't":"has not","let's":"let us","that's":"that is","there's":"there is","what's":"what is"};
function dictTokens(s){
  var t=normEn(s); if(!t)return [];
  var out=[];
  t.split(" ").forEach(function(w){
    w=w.replace(/^'+|'+$/g,""); if(!w)return;
    if(DICT_CONTRACTIONS[w])DICT_CONTRACTIONS[w].split(" ").forEach(function(x){out.push(x);});
    else out.push(w.replace(/'/g,""));
  });
  return out;
}
function dictEdit(a,b){
  var m=a.length,n=b.length,i,j;
  var d=[]; for(i=0;i<=m;i++){ d.push([i]); for(j=1;j<=n;j++)d[i].push(i===0?j:0); }
  for(i=1;i<=m;i++)for(j=1;j<=n;j++){
    var cost=a[i-1]===b[j-1]?0:1;
    d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+cost);
    if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);
  }
  return d[m][n];
}
function dictWordCredit(a,b){
  if(a===b)return 1;
  var len=Math.max(a.length,b.length), dist=dictEdit(a,b);
  if(dist===1&&len>=4)return 0.6;
  if(dist===2&&len>=8)return 0.35;
  return 0;
}
function dictScore(targetText,gotText){
  var target=dictTokens(targetText), got=dictTokens(gotText);
  var n=target.length,m=got.length;
  if(!n)return {score:0,credit:0,hit:0,total:0};
  if(!m)return {score:0,credit:0,hit:0,total:n};
  var dp=[],from=[],i,j;
  for(i=0;i<=n;i++){ dp.push([]); from.push([]);
    for(j=0;j<=m;j++){ dp[i].push(0); from[i].push(""); } }
  for(i=1;i<=n;i++)for(j=1;j<=m;j++){
    var sub=dp[i-1][j-1]+dictWordCredit(target[i-1],got[j-1]);
    var del=dp[i-1][j], ins=dp[i][j-1];
    if(sub>=del&&sub>=ins){ dp[i][j]=sub; from[i][j]="sub"; }
    else if(del>=ins){ dp[i][j]=del; from[i][j]="del"; }
    else { dp[i][j]=ins; from[i][j]="ins"; }
  }
  var credit=dp[n][m], hit=0; i=n; j=m;
  while(i>0&&j>0){
    if(from[i][j]==="sub"){ if(target[i-1]===got[j-1])hit++; i--; j--; }
    else if(from[i][j]==="del")i--;
    else j--;
  }
  var score=Math.min(100,Math.round(200*credit/(n+m)));
  return {score:score,credit:credit,hit:hit,total:n};
}
function viewListen(){ return centerHead()+'<div class="card" id="listenCard">'+listenInner(false)+"</div>"; }
function listenInner(embedded){
  var set=LISTEN_SETS[lsState.set], h="";
  h+='<h2>🎧 听力训练'+(embedded?(" · "+esc(set.title)):"")+'</h2>'+
    '<p class="muted">AI 原创听力材料 · 语音合成朗读（不是真人录音，也不是考试听力）。先盲听，再开字幕核对，最后做填空、听写和理解测试。</p>'+
    (ttsOK()?"":'<p class="explain" style="color:var(--bad)"><b>当前浏览器不支持语音合成，无法播放。</b>可以先看字幕练阅读，或换 Chrome / Safari 打开再听。</p>')+
    (embedded?"":'<div class="chips">'+LISTEN_SETS.map(function(s,i){
      return '<button class="chip sel-chip'+(lsState.set===i?" on":"")+'" data-act="ls-set" data-i="'+i+'">'+esc(s.title)+"</button>";
    }).join("")+"</div>")+
    '<p class="muted small">'+esc(set.level)+" · 共 "+set.lines.length+' 句</p>'+
    voiceSettingsHtml("listen")+
    '<div class="row" style="margin-top:10px">'+
    '<button class="chip sel-chip'+(lsState.showEn?" on":"")+'" data-act="ls-toggle" data-k="showEn">英文字幕 '+(lsState.showEn?"开":"关")+"</button>"+
    '<button class="chip sel-chip'+(lsState.showZh?" on":"")+'" data-act="ls-toggle" data-k="showZh">中文翻译 '+(lsState.showZh?"开":"关")+"</button></div>"+
    '<div class="row" style="margin-top:12px"><button class="btn grow" data-act="ls-play-all" '+(ttsOK()?"":"disabled")+'>▶ 播放整段</button>'+
    '<button class="btn ghost" id="lsPauseBtn" data-act="ls-pause" '+(ttsOK()?"":"disabled")+">"+(lsState.paused?"▶ 继续":"⏸ 暂停")+"</button>"+
    '<button class="btn line" data-act="ls-stop">⏹ 停止</button></div>';
  h+=set.lines.map(function(l,i){
    return '<div class="qcard"><div class="row"><span class="badge">'+l[0]+"</span><span class=\"muted small\">第 "+(i+1)+' 句</span>'+
      '<button class="btn sm ghost" style="margin-left:auto" data-act="ls-play-line" data-i="'+i+'" '+(ttsOK()?"":"disabled")+">▶ 逐句播放</button></div>"+
      (lsState.showEn?'<p style="margin:8px 0 0;font-size:16.5px">'+esc(l[1])+"</p>":'<p class="muted" style="margin:8px 0 0">（英文字幕已隐藏，先听）</p>')+
      (lsState.showZh?'<p class="muted" style="margin:4px 0 0">'+esc(l[2])+"</p>":"")+"</div>";
  }).join("");
  /* 填空 */
  h+="<h3>听力填空（听原句，填缺的词）</h3>"+set.blanks.map(function(b,i){
    var key=set.id+"-fill-"+i, rec=recGet("listenRecords",key);
    var masked=set.lines[b.line][1].replace(new RegExp("\\b"+b.word+"\\b","i"),"______");
    return '<div class="qcard"><p style="margin:0">'+esc(masked)+'</p><p class="muted small" style="margin:4px 0 0">提示：'+esc(b.hint)+"</p>"+
      '<div class="row" style="margin-top:8px"><button class="btn sm ghost" data-act="ls-play-line" data-i="'+b.line+'" '+(ttsOK()?"":"disabled")+">▶ 听这句</button>"+
      '<input id="lsFill'+i+'" class="grow" style="width:auto" placeholder="填入听到的词" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="80" value="'+esc(lsDraft[key]!==undefined?lsDraft[key]:(rec?rec.text:""))+'">'+
      '<button class="btn sm" data-act="ls-fill-check" data-i="'+i+'"'+(rec?" disabled":"")+'>'+(rec?"已判分":"判分")+'</button></div>'+
      (rec?'<p class="explain">'+(rec.ok?"✅ 正确："+esc(b.word):"❌ 你填的是「"+esc(rec.text)+"」，正确答案："+esc(b.word))+"</p>":"")+"</div>";
  }).join("");
  /* 听写 */
  var dkey=set.id+"-dict", drec=recGet("listenRecords",dkey), dline=set.lines[set.dictation];
  h+="<h3>听写练习（整句听写）</h3><div class=\"qcard\">"+
    '<div class="row"><button class="btn sm ghost" data-act="ls-play-line" data-i="'+set.dictation+'" '+(ttsOK()?"":"disabled")+">▶ 听写句（可反复听）</button>"+
    '<span class="muted small">先关掉英文字幕再听写</span></div>'+
    '<textarea id="lsDict" placeholder="把听到的整句写下来" maxlength="500" autocapitalize="none" autocorrect="off" spellcheck="false" style="margin-top:10px">'+esc(lsDraft[dkey]!==undefined?lsDraft[dkey]:(drec?drec.text:""))+"</textarea>"+
    '<button class="btn" style="width:100%;margin-top:10px" data-act="ls-dict-check"'+(drec?" disabled":"")+'>'+(drec?"已判分（首次成绩）":"判分")+'</button>'+
    (drec?'<p class="explain">'+(drec.ok?"✅ 全对！":"得分 "+drec.score+"%（词对 "+drec.hit+" / "+drec.total+"）")+"<br>原句："+esc(dline[1])+"<br>"+esc(dline[2])+"</p>":"")+"</div>";
  h+="<h3>理解测试</h3>"+recQuizHtml("listenRecords",set.id+"-quiz",set.quiz);
  var lsQuiz=recScore("listenRecords",set.id+"-quiz",set.quiz,me);
  var lsDone=set.blanks.every(function(b,i){return !!recGet("listenRecords",set.id+"-fill-"+i);})&&!!drec&&lsQuiz.done===lsQuiz.total;
  h+=transcriptHtml("ls-"+set.id,set.lines.map(function(l){return {who:l[0],en:l[1],zh:l[2]};}),lsDone,"填空、听写、理解测试都做完后可看原文");
  var pa=recScore("listenRecords",set.id+"-quiz",set.quiz,partner());
  h+='<p class="muted small">'+NAMES[partner()]+" 理解测试："+(pa.done?pa.score+" / "+pa.total:"还没做")+"（两人题目相同、记录独立）</p>";
  return h;
}

/* ---------- 口语角色扮演（文字模式 + 可选语音识别） ---------- */
let ROLEPLAYS = []; /* v40.62 数据拆到 data/roleplays.json 按需加载 */
var rpState={scen:4,step:-1,log:[],mine:[],done:false,feedback:null,draft:"",voiceMsg:""};
function rpReset(i){ rpState={scen:i,step:-1,log:[],mine:[],done:false,feedback:null,draft:"",voiceMsg:""}; }
var GRAMMAR_RULES=[
 [/\bI (is|are)\b/i,"I 后面要用 am，不要用 is/are。","I am ..."],
 [/\b(he|she|it) (go|want|like|need|have|come|live|work)\b/i,"第三人称单数动词要加 -s（goes/wants/has）。","He goes / She wants / It has"],
 [/\bI am agree\b/i,"agree 是动词，不用 am agree。","I agree with you."],
 [/\bmore better\b/i,"better 本身已是比较级，不加 more。","much better"],
 [/\bgo to home\b/i,"home 前不加 to。","go home"],
 [/\bdiscuss about\b/i,"discuss 是及物动词，不加 about。","discuss the problem"],
 [/\breturn back\b/i,"return 已含「回」意，不加 back。","return the book"],
 [/\bpeoples\b/i,"people 已是复数。","many people"],
 [/\bchilds\b/i,"child 的复数是 children。","children"],
 [/\bdidn't (went|came|saw|took)\b/i,"didn't 后用动词原形。","didn't go"],
 [/\bcan to\b/i,"can 后直接加动词原形。","can help"],
 [/\bvery much like\b/i,"语序：like ... very much。","I like it very much."],
 [/\bI no (know|understand|like)\b/i,"否定用 don't，不用 no。","I don't know."],
 [/\bhow to say\b/i,"问说法用 How do you say ... in English?","How do you say this in English?"],
 [/\bopen the light\b/i,"开灯用 turn on the light。","turn on the light"]];
function rpFeedback(scen){
  var issues=[],seen={};
  rpState.mine.forEach(function(t){
    GRAMMAR_RULES.forEach(function(r){ if(r[0].test(t)&&!seen[r[1]]){seen[r[1]]=1;issues.push({from:t,issue:r[1],fix:r[2]});} });
    if(t.trim().split(/\s+/).length<3)issues.push({from:t,issue:"回答太短，尽量说完整句（主语+动词）。",fix:"把关键词放进完整句子里再说一遍。"});
    if(!/^[A-Z]/.test(t.trim()))issues.push({from:t,issue:"句首字母要大写。",fix:t.trim().charAt(0).toUpperCase()+t.trim().slice(1)});
  });
  return issues;
}
function viewRoleplay(){ return centerHead()+'<div class="card" id="roleplayCard">'+roleplayInner(false)+"</div>"; }
function roleplayInner(embedded){
  var scen=ROLEPLAYS[rpState.scen], h="";
  h+='<h2>🗣️ 口语角色扮演'+(embedded?(" · "+esc(scen.title)):"")+'</h2>'+
    '<div class="seg" role="tablist" aria-label="陪练模式">'+
    [["ai","🤖 AI 自由对话"],["local","本地规则版"]].map(function(m){
      return '<button data-act="ai-speak-mode" data-mode="'+m[0]+'" class="'+(rpMode===m[0]?"on":"")+'" aria-pressed="'+(rpMode===m[0])+'">'+m[1]+"</button>";
    }).join("")+"</div>"+
    (rpMode==="ai"
      ? '<p class="muted">AI 陪练（DeepSeek）扮演对方自由对话：根据你刚说的话自然接话，每轮同时给出简短纠错反馈。'+(srOK()?"打字或语音识别输入都可以":"打字输入，或用键盘麦克风听写输入")+'，AI 回复可点读（语音合成，不是真人录音）；对话记录按人独立保存。</p>'
      : '<p class="muted">本地规则版：系统按关键词规则判断并推进对话，不是大模型对话。'+(srOK()?"可用语音输入，也可打字。":"此浏览器不支持网页语音识别，已切换为键盘听写 / 打字模式。")+"跟读录音对比在每节课的「对话」分区里。</p>")+
    voiceSettingsHtml("roleplay")+
    (embedded?"":'<div class="chips">'+["rp-greetings","rp-hotel","rp-restaurant","rp-shopping","rp-phone","rp-airport","rp-free","rp-directions"].map(function(id){
      var i=ROLEPLAYS.findIndex(function(x){return x.id===id;}); if(i<0)return "";
      var rec=recGet("speakRecords",id);
      return '<button class="chip sel-chip'+(rpState.scen===i?" on":"")+'" data-act="rp-scen" data-i="'+i+'">'+esc(ROLEPLAYS[i].title)+(rec?" ✓":"")+"</button>";
    }).join("")+"</div>")+
    '<div class="rp-info"><p><b>'+esc(scen.title)+"</b> · "+esc(scen.intro)+"</p>"+
    '<p>你扮演：<b>'+esc(scen.you)+"</b> · "+(rpMode==="ai"?"AI":"系统")+"扮演：<b>"+esc(scen.ai)+"</b>"+(rpMode==="ai"?" · 自由对话，不限轮数":" · 共 "+scen.steps.length+" 轮")+"</p>"+
    '<p class="rp-goal">🎯 对话目标：'+esc(scen.goal)+"</p>"+
    '<p class="rp-goal" style="margin-top:8px">常用表达（点一下听发音）：</p><div class="rp-phrases">'+
    scen.phrases.map(function(ph){
      return '<button class="rp-phrase" data-act="speak" data-kind="course" data-role="A" data-text="'+esc(ph[0])+'"><b>'+esc(ph[0])+"</b><span>"+esc(ph[1])+"</span></button>";
    }).join("")+"</div></div>";
  if(rpMode==="ai"){
    h+=aiSpeakInner(scen);
    var paAi=recGet("speakRecords",scen.id,partner());
    h+='<p class="muted small" style="margin-top:12px">'+NAMES[partner()]+" 这个场景："+(paAi?"已练过（"+new Date(paAi.ts).toLocaleDateString()+"）":"还没练")+"；AI 对话记录两人各自独立，不互相覆盖。</p>";
    return h;
  }
  if(rpState.step<0&&!rpState.done){
    h+='<button class="btn" style="width:100%" data-act="rp-start">开始对话：'+esc(scen.title)+"</button>";
  }else{
    h+=rpState.log.map(function(m){
      return '<div class="qcard" style="'+(m.who==="me"?"margin-left:36px":"margin-right:36px")+'"><p class="muted small" style="margin:0">'+(m.who==="me"?NAMES[me]+"（"+esc(scen.you)+"）":"系统（"+esc(scen.ai)+"）")+
        ' <button class="chip auto-speak" data-act="speak" data-kind="course" data-role="'+(m.who==="me"?"A":"B")+'" data-text="'+esc(m.text)+'" aria-label="朗读这句">'+SPK+"</button></p>"+
        '<p style="margin:4px 0 0;font-size:16px">'+esc(m.text)+"</p></div>";
    }).join("");
    if(!rpState.done){
      var step=scen.steps[rpState.step];
      h+='<p class="muted" style="margin-top:12px">第 '+(rpState.step+1)+" / "+scen.steps.length+" 轮 · 提示："+esc(step.hint)+"</p>"+
        '<textarea id="rpInput" placeholder="用英文回答（说完整句）" style="min-height:64px">'+esc(rpState.draft)+"</textarea>"+srHintHtml()+
        '<div class="row" style="margin-top:10px">'+
        (srOK()?'<button class="btn ghost" data-act="rp-voice">🎤 语音输入</button>':"")+
        '<button class="btn grow" data-act="rp-send">发送回答</button>'+
        '<button class="btn line" data-act="rp-hint">看参考说法</button></div>'+
        (rpState.voiceMsg?'<p class="explain">'+esc(rpState.voiceMsg)+"</p>":"")+
        (rpState.showHint?'<p class="explain">参考说法：<b>'+esc(step.natural)+"</b></p>":"");
    }else{
      var fb=rpState.feedback||[];
      h+="<h3>本轮反馈</h3><p class=\"muted\">你的原始表达：</p>"+
        rpState.mine.map(function(t,i){return '<p style="margin:6px 0">'+(i+1)+". "+esc(t)+"</p>";}).join("");
      if(fb.length)h+="<p class=\"muted\">检测到的常见语法/用词问题（本地规则检测，供参考）：</p>"+fb.map(function(f){
        return '<div class="pattern-card"><p style="margin:0">「'+esc(f.from)+'」</p><p class="explain" style="margin:4px 0 0">'+esc(f.issue)+"<br>更自然：<b>"+esc(f.fix)+"</b></p></div>";
      }).join("");
      else h+='<p><span class="badge">未检测到常见语法问题，继续保持完整句表达 🎉</span></p>';
      h+="<p class=\"muted\">本场景更自然的说法（建议跟读重练）：</p>"+scen.steps.map(function(s){
        return '<button class="line-say" data-act="speak" data-kind="course" data-role="A" data-text="'+esc(s.natural)+'"><span class="grow"><span class="en">'+esc(s.natural)+'</span>'+(s.naturalZh?'<span class="zh">'+esc(s.naturalZh)+'</span>':"")+'</span><span class="spk-btn" aria-hidden="true">'+SPK+"</span></button>";
      }).join("")+
      '<div class="row" style="margin-top:12px"><button class="btn grow" data-act="rp-start">再练一遍这个场景</button>'+
      (embedded?'<button class="btn ghost grow" data-act="course-section" data-s="quiz">去课后测试</button>'
               :'<button class="btn ghost grow" data-act="course-sub" data-sub="">回课程目录</button>')+"</div>";
    }
  }
  var paRec=recGet("speakRecords",scen.id,partner());
  h+='<p class="muted small" style="margin-top:12px">'+NAMES[partner()]+" 这个场景："+(paRec?"已练过（"+new Date(paRec.ts).toLocaleDateString()+"）":"还没练")+"</p>";
  return h;
}

/* 当前打开的课程（84天日课） */
function currentCourseLesson(){ return enrichLesson(courseWeek,courseDay); }
function currentCourseKey(){ return lessonKeyOf(courseWeek,courseDay); }

/* ---------- 考研英语专项（AI 原创，非真题） ---------- */
let EXAM_GRAMMAR = []; /* v40.62 数据拆到 data/exam-grammar.json 按需加载 */
var EXAM_LONG=[
 {id:"long-1",en:"The habit of reading English aloud every morning, which many successful learners consider essential, gradually builds both confidence and a natural sense of rhythm.",
  zh:"每天早上朗读英语的习惯——许多成功的学习者认为它必不可少——会逐渐培养自信心和自然的语言节奏感。",
  parts:[["The habit of reading English aloud every morning","主语"],["which many successful learners consider essential","非限制性定语从句，补充说明 habit"],["gradually builds","谓语"],["both confidence and a natural sense of rhythm","宾语（both...and 并列）"]],
  quiz:[{q:"这句的主干是？",options:["learners consider essential","The habit builds confidence and rhythm","reading aloud every morning","successful learners build rhythm"],answer:1,explain:"去掉定语从句，主干 habit builds confidence and rhythm。"}]},
 {id:"long-2",en:"Although technology has made information easier to obtain than ever before, the ability to judge whether it is reliable remains a skill that students must develop.",
  zh:"尽管科技使获取信息比以往任何时候都更容易，但判断信息是否可靠，仍是学生必须培养的一种能力。",
  parts:[["Although technology has made information easier to obtain","让步状语从句"],["the ability to judge whether it is reliable","主句主语（whether 宾语从句）"],["remains","系动词"],["a skill that students must develop","表语（that 定语从句）"]],
  quiz:[{q:"whether it is reliable 在句中作什么？",options:["主语","judge 的宾语","定语","状语"],answer:1,explain:"judge whether... 判断是否……，作宾语从句。"}]},
 {id:"long-3",en:"What matters most in language learning is not how many words you memorize in a day, but whether you can use them naturally in real conversations.",
  zh:"语言学习中最重要的，不是你一天背多少单词，而是你能否在真实对话中自然地使用它们。",
  parts:[["What matters most in language learning","主语从句"],["is","系动词"],["not how many words you memorize in a day","表语①（how many 宾语从句）"],["but whether you can use them naturally","表语②（whether 宾语从句，not...but...）"]],
  quiz:[{q:"What matters most... 属于什么从句？",options:["定语从句","主语从句","状语从句","同位语从句"],answer:1,explain:"整个从句作主语，What 在从句中作主语。"}]}
];
var EXAM_READING={id:"read-1",title:"Small Habits, Big Change（AI 原创短文，非真题）",
 paras:[{gist:"段落大意：小习惯比大目标更容易坚持。",
   sents:[["Many people fail to keep their New Year plans because the goals are too big.","许多人坚持不了新年计划，是因为目标定得太大。"],
          ["Instead of reading for two hours a day, start with just ten minutes.","与其每天读两小时，不如从十分钟开始。"],
          ["A small habit is easy to repeat, and repetition is the key to progress.","小习惯容易重复，而重复是进步的关键。"]]},
  {gist:"段落大意：固定时间+记录，让习惯自动运行。",
   sents:[["Choose a fixed time, such as right after breakfast, so you do not need to decide every day.","选一个固定时间，比如早餐后，这样你不必每天做决定。"],
          ["Writing down what you have done also gives you a sense of achievement.","把做过的事记下来，还能给你成就感。"],
          ["After a few months, these small steps often lead to surprising change.","几个月后，这些小步子往往带来令人惊讶的改变。"]]}],
 vocab:[["repeat","/rɪˈpiːt/","v. 重复"],["progress","/ˈprəʊɡres/","n. 进步"],["fixed","/fɪkst/","adj. 固定的"],["achievement","/əˈtʃiːvmənt/","n. 成就"]],
 quiz:[{q:"作者认为人们坚持不了计划的主要原因是？",options:["时间太少","目标太大","没有兴趣","方法不对"],answer:1,explain:"第一句：because the goals are too big。",
        optWhy:["A 未提及时间不够。","B 正确，与原文一致。","C 未提及兴趣。","D 太笼统，原文指向目标过大。"]},
       {q:"「repetition is the key to progress」中 repetition 指？",options:["重复小习惯","重复犯错","背单词","做计划"],answer:0,explain:"上下文：小习惯容易重复，重复带来进步。",
        optWhy:["A 正确。","B 原文未提犯错。","C 文章讲习惯，非专指背词。","D 与 repetition 无关。"]},
       {q:"作者建议固定时间的原因是？",options:["早上效率最高","不用每天做决定","方便记录","和家人一起"],answer:1,explain:"so you do not need to decide every day。",
        optWhy:["A 原文未比较效率。","B 正确。","C 记录是另一建议。","D 未提及家人。"]}]};
var EXAM_TRANS=[
 {id:"trans-1",en:"With the development of online education, more and more students choose to learn English at home, which saves both time and money.",
  ref:"随着在线教育的发展，越来越多的学生选择在家学习英语，这既节省时间又节省金钱。",
  keys:["在线教育","越来越多","在家","节省时间","金钱"],
  vocab:[["development","发展"],["online education","在线教育"],["save","节省"]],
  grammar:"With... 作伴随状语译「随着……」；which 非限制性定语从句指代整件事，译「这……」；both...and... 译「既……又……」。",
  checklist:["with 结构译成「随着」","which 从句单独成句","both...and 两项都译出","语序符合中文习惯"]},
 {id:"trans-2",en:"It is widely believed that regular exercise not only improves physical health but also helps people deal with stress in daily life.",
  ref:"人们普遍认为，经常锻炼不仅能改善身体健康，还能帮助人们应对日常生活中的压力。",
  keys:["普遍认为","经常锻炼","身体健康","应对","压力"],
  vocab:[["widely believed","普遍认为"],["regular exercise","经常锻炼"],["deal with","应对；处理"],["stress","压力"]],
  grammar:"It is widely believed that... 译「人们普遍认为……」；not only...but also... 译「不仅……还……」。",
  checklist:["正确理解 It is widely believed that 的句式结构；可按中文表达习惯调整语态，不强制转换成主动语态","not only/but also 对应译出","deal with 译「应对」","无漏译 daily life"]}];
var EXAM_WRITE=[
 {id:"write-small",kind:"小作文（应用文）",min:110,max:130,score:10,
  prompt:"【AI原创练习题·非真题】Directions: Suppose you are Li Hua, a member of the Student Union. Your university is going to hold a volunteer activity to help freshmen adapt to campus life. Write a notice (about 100 words; 本站训练字数 110–130 词) to: 1) introduce the activity and its time and place; 2) explain what volunteers will do; 3) invite students to sign up and give the contact information.",
  expr:[["I am writing to...","我写信是为了……"],["I would like to recommend...","我想推荐……"],["Please let me know...","请告诉我……"],["Looking forward to your reply.","期待你的回复。"]]},
 {id:"write-big",kind:"大作文（议论文）",min:140,max:180,score:15,
  prompt:"【AI原创练习题·非真题】Directions: Write an essay based on the chart below. In your writing, you should 1) describe the chart, and 2) give your comments. You should write about 150 words. (15 points) 图表：College Students' Spare Time（占比）手机娱乐 2021年 35% → 2025年 48%；阅读 22% → 15%；运动 18% → 21%；其他 25% → 16%。",
  expr:[["As is shown in the chart,...","如图表所示……"],["The proportion of ... rose/fell from ... to ...","……的比例从……升/降到……"],["By contrast,...","相比之下……"],["This trend may be attributed to...","这一趋势可能归因于……"],["In conclusion,...","总之……"]]}];
var writeDraft={}, transDraft={}, examShow={}, examOcrDraft={};
function examWrongList(p){
  var out=[];
  function pushWrong(from,q,r){
    out.push({from:from,q:q.q,explain:q.explain,
      mine:(q.options&&q.options[r.v])||"",right:(q.options&&q.options[q.answer])||""});
  }
  EXAM_GRAMMAR.forEach(function(g){ g.quiz.forEach(function(q,i){ var r=recGet("examRecords",g.id+"-"+i,p);
    if(r&&r.v!==q.answer)pushWrong("语法 · "+g.title,q,r); }); });
  EXAM_LONG.forEach(function(g){ g.quiz.forEach(function(q,i){ var r=recGet("examRecords",g.id+"-"+i,p);
    if(r&&r.v!==q.answer)pushWrong("长难句",q,r); }); });
  EXAM_READING.quiz.forEach(function(q,i){ var r=recGet("examRecords",EXAM_READING.id+"-"+i,p);
    if(r&&r.v!==q.answer)pushWrong("阅读理解",q,r); });
  return out;
}

/* v40.37 阅读/长难句/语法各自拍照入口：识别填入本区输入框，一键带去 AI 老师讲解 */
var EXAM_OCR_KINDS={
  reading:{title:"📷 拍阅读文章和题目",hint:"拍阅读文章或题目，识别后点「让 AI 老师讲解」，带过去逐题讲思路（不写入题库）。",
    prompt:"这是我拍的考研英语阅读文章和题目（OCR 识别，可能有个别错字，请结合上下文理解）。请：1) 概括文章主旨；2) 逐题给出答案和定位依据；3) 讲清干扰选项错在哪；4) 列出生词。\n\n"},
  long:{title:"📷 拍长难句",hint:"拍长难句，识别后点「让 AI 老师讲解」，带过去拆主干和成分。",
    prompt:"这是我拍的英语长难句（OCR 识别，可能有个别错字）。请：1) 找句子主干（主谓宾）；2) 逐层标出从句和修饰成分修饰谁；3) 给出通顺的中文翻译；4) 列出生词。\n\n"},
  grammar:{title:"📷 拍语法题",hint:"拍语法题，识别后点「让 AI 老师讲解」，带过去逐题讲考点（不写入题库）。",
    prompt:"这是我拍的英语语法题（OCR 识别，可能有个别错字）。请逐题：1) 给出答案；2) 讲清考的语法点；3) 说明其他选项为什么错。\n\n"}
};
function examOcrHtml(kind){
  var k=EXAM_OCR_KINDS[kind]; if(!k)return "";
  return '<div class="card"><h2>'+k.title+'</h2><p class="muted">'+k.hint+'</p>'+
    '<textarea id="examOcr-'+kind+'" maxlength="4000" placeholder="拍照识别结果会出现在这里，也可以直接粘贴文字…" style="min-height:90px">'+esc(examOcrDraft[kind]||"")+"</textarea>"+
    ocrBtnsHtml("examOcr-"+kind)+
    '<div class="row" style="margin-top:10px"><button class="btn coral grow" data-act="exam-ocr-ask" data-kind="'+kind+'">🤖 让 AI 老师讲解</button></div></div>';
}
function viewExam(){
  var h=centerHead()+'<div class="card">'+voiceSettingsHtml("exam")+"</div>", m=examModule;
  if(m==="home"){
    var wrongs=examWrongList(me), paWrongs=examWrongList(partner());
    h+='<div class="card"><h2>考研英语专项总览</h2>'+
      '<p class="muted">顺序建议：核心词汇（关联现有词库）→ 基础语法 10 讲 → 长难句 → 阅读 → 翻译 → 作文。每天考研专项约 5 分钟即可，不必和日常英语同日堆满。这里的预设材料是辅助练习（AI 原创，非真题），不能代替历年真题训练。</p>'+
      [["vocab","核心词汇","直接用现有单词本的「考研核心」分类，不重复建词"],
       ["grammar","基础语法","10 个知识点：讲解+例句+练习+错题记录"],
       ["long","长难句","主干拆解+逐层分析+小测"],
       ["reading","阅读理解","AI 原创短文：逐句翻译/生词/题目/选项解析"],
       ["trans","英译汉","预设句自查 + AI 翻译批改：英二满分15分、档位评分、模拟采分点逐句批改、完整修改版、复盘积累"],
       ["write","作文批改","英二大小作文、日常、自由主题：切题核查+档位评分+逐句批改+修改全文+复盘"]].map(function(x){
        return '<button class="lesson-row" data-act="exam-module" data-m="'+x[0]+'"><span class="grow"><b>'+x[1]+'</b><span class="lesson-goal">'+x[2]+'</span></span><span class="lesson-arrow">›</span></button>';
      }).join("")+
      "<h3>我的考研错题（"+wrongs.length+"）</h3>"+
      (wrongs.length?wrongs.map(function(w){return '<div class="pattern-card"><p style="margin:0"><span class="badge">'+esc(w.from)+"</span> "+esc(w.q)+
          '</p><p class="explain">你选的：'+esc(w.mine)+"<br>正确答案："+esc(w.right)+"<br>"+esc(w.explain)+"</p></div>";}).join("")
        :'<p class="muted">还没有错题。做语法/长难句/阅读练习后，答错的题会自动收在这里（按人独立）。</p>')+
      '<p class="muted small">'+NAMES[partner()]+" 的考研错题："+paWrongs.length+" 道（只能看数量与进度，不能改对方记录）</p></div>";
  }
  else if(m==="vocab"){
    var mine=vocabOf(me).filter(function(w){return wordCats(me,w).indexOf("kaoyan")>=0;});
    var learned=mine.filter(function(w){return !!w.introduced;}).length;
    h+='<div class="card"><h2>考研核心词汇</h2>'+
      '<p class="muted">与现有单词库关联：直接筛选你单词本里的「考研核心」分类，不新建重复词条。掌握等级、错词复习与单词页共用同一份记录。</p>'+
      progBar(mine.length?Math.round(learned/mine.length*100):0,NAMES[me]+" 考研核心词已学 "+learned+" / "+mine.length)+
      '<div class="row" style="margin-top:12px"><button class="btn grow" data-act="exam-vocab" data-cat="kaoyan">去单词本练考研核心词</button>'+
      '<button class="btn ghost grow" data-act="exam-vocab" data-cat="wrong">练易错词</button></div>'+
      (mine.length?"":'<p class="explain">你的单词本里暂时没有考研核心分类的词，先去单词页导入六级·雅思词包。</p>')+"</div>";
  }
  else if(m==="grammar"){
    h+=examOcrHtml("grammar");
    if(!examTopic){
      h+='<div class="card"><h2>基础语法 · 10 个知识点</h2><p class="muted">从词性到特殊句式，每讲含讲解、例句和 2 道练习，错题自动记录。讲解与练习为辅助材料，非真题。</p>'+
        EXAM_GRAMMAR.map(function(g,i){
          var s=recScore("examRecords",g.id,g.quiz,me), ps=recScore("examRecords",g.id,g.quiz,partner());
          return '<button class="lesson-row" data-act="exam-topic" data-id="'+g.id+'"><span class="grow"><b>'+(i+1)+". "+esc(g.title)+'</b>'+
            '<span class="lesson-meta">'+NAMES[me]+" "+(s.done?s.score+" / "+s.total:"未做")+" · "+NAMES[partner()]+" "+(ps.done?ps.score+" / "+ps.total:"未做")+'</span></span><span class="lesson-arrow">›</span></button>';
        }).join("")+"</div>";
    }else{
      var g=EXAM_GRAMMAR.filter(function(x){return x.id===examTopic;})[0]||EXAM_GRAMMAR[0];
      h+='<button class="btn sm line" data-act="exam-topic" data-id="">← 返回语法目录</button><div class="card" style="margin-top:12px"><h2>'+esc(g.title)+"</h2><h3>讲解</h3>"+
        g.points.map(function(p){return '<p style="margin:7px 0">• '+esc(p)+"</p>";}).join("")+"<h3>例句</h3>"+
        g.examples.map(function(e){return '<button class="line-say" data-act="speak" data-kind="course" data-text="'+esc(e[0])+'"><span class="grow"><span class="en">'+esc(e[0])+'</span><span class="zh">'+esc(e[1])+'</span></span><span class="spk-btn" aria-hidden="true">'+SPK+"</span></button>";}).join("")+
        "<h3>练习</h3>"+recQuizHtml("examRecords",g.id,g.quiz)+"</div>";
    }
  }
  else if(m==="long"){
    h+=examOcrHtml("long");
    h+='<div class="card"><h2>长难句分析</h2><p class="muted">先自己找主干，再展开分析核对，最后做小测。AI 原创例句，属辅助练习，非真题。</p>'+
      EXAM_LONG.map(function(L,i){
        var show=examShow[L.id];
        return '<div class="qcard"><p style="margin:0;font-size:16px"><b>'+(i+1)+".</b> "+esc(L.en)+
          ' <button class="chip auto-speak" data-act="speak" data-kind="course" data-text="'+esc(L.en)+'" aria-label="朗读长难句">'+SPK+" 朗读</button></p>"+
          '<button class="btn sm ghost" style="margin-top:10px" data-act="exam-show" data-id="'+L.id+'">'+(show?"收起分析":"展开成分分析与译文")+"</button>"+
          (show?L.parts.map(function(p){return '<p style="margin:7px 0"><span class="badge">'+esc(p[1])+"</span> "+esc(p[0])+"</p>";}).join("")+
            '<p class="explain">参考译文：'+esc(L.zh)+"</p>":"")+
          recQuizHtml("examRecords",L.id,L.quiz)+"</div>";
      }).join("")+"</div>";
  }
  else if(m==="reading"){
    h+=examOcrHtml("reading");
    var R=EXAM_READING, showZh=examShow[R.id+"-zh"], showVocab=examShow[R.id+"-vocab"];
    h+='<div class="card"><h2>阅读理解</h2><p><b>'+esc(R.title)+'</b></p><p class="muted">预设短文与题目为 AI 原创辅助练习，不是历年真题，不能代替真题阅读训练。</p>'+
      '<div class="row"><button class="btn sm ghost" data-act="exam-show" data-id="'+R.id+'-zh">'+(showZh?"隐藏逐句翻译":"显示逐句翻译")+"</button>"+
      '<button class="btn sm ghost" data-act="exam-show" data-id="'+R.id+'-vocab">'+(showVocab?"隐藏生词":"显示生词解释")+"</button></div>";
    R.paras.forEach(function(pa){
      h+=pa.sents.map(function(s){return '<p style="margin:10px 0;font-size:16px">'+esc(s[0])+(showZh?'<br><span class="muted">'+esc(s[1])+"</span>":"")+"</p>";}).join("")+
        '<p class="muted small">'+esc(pa.gist)+"</p>";
    });
    if(showVocab)h+="<h3>生词</h3>"+R.vocab.map(function(v){
      return '<p style="margin:6px 0"><b>'+esc(v[0])+"</b> "+esc(v[1])+" "+esc(v[2])+
        ' <button class="chip auto-speak" data-act="speak" data-text="'+esc(v[0])+'" aria-label="发音">'+SPK+"</button></p>";}).join("");
    h+="<h3>题目（附选项分析）</h3>"+recQuizHtml("examRecords",R.id,R.quiz)+
      '<p class="muted small">错题复盘：答错的题会进入「专项总览」的我的考研错题，并看选项分析定位误选原因。</p></div>';
  }
  else if(m==="trans"){
    h+='<div class="card"><h2>英译汉训练</h2><p class="muted">先独立翻译再看参考译文；系统按关键词覆盖提示漏译位置，语法点与自查清单逐项核对。AI 原创练习句，属辅助练习，非真题，不能代替真题翻译训练。</p>'+
      EXAM_TRANS.map(function(T,i){
        var rec=recGet("examRecords",T.id), show=examShow[T.id];
        var aiKeyT="translate:"+T.id;
        var _ld=draftLoad(me,"trans",T.id); var draft=_ld?_ld.text:(transDraft[me+":"+T.id]!==undefined?transDraft[me+":"+T.id]:(rec?rec.text:""));
        var covered=T.keys.filter(function(k){return draft.indexOf(k)>=0;});
        return '<div class="qcard"><p style="margin:0;font-size:16px"><b>原文 '+(i+1)+"：</b>"+esc(T.en)+"</p>"+
          '<textarea id="trans-'+T.id+'" placeholder="写下你的译文" style="margin-top:10px">'+esc(draft)+"</textarea>"+ocrBtnsHtml("trans-"+T.id)+
          '<div class="row" style="margin-top:10px"><button class="btn coral grow" data-act="ai-translate" data-id="'+T.id+'" '+(aiBusy[aiKeyT]?"disabled":"")+">"+(aiBusy[aiKeyT]?"🤖 AI 批改中…":"🤖 AI 批改译文")+"</button>"+
          '<button class="btn grow" data-act="trans-save" data-id="'+T.id+'">保存译文并自查</button>'+
          '<button class="btn ghost" data-act="exam-show" data-id="'+T.id+'">'+(show?"收起参考":"看参考译文")+"</button>"+
          '<button class="btn ghost" data-act="trg-preset" data-id="'+T.id+'">载入下方 AI 翻译批改页</button></div>'+
          aiStatusHtml(aiKeyT)+aiResultHtml(aiKeyT,draft)+
          (rec?'<p class="explain">关键词覆盖 '+covered.length+" / "+T.keys.length+(covered.length<T.keys.length?"，可能漏译："+T.keys.filter(function(k){return draft.indexOf(k)<0;}).join("、"):"，关键词齐全 ✓")+"</p>":"")+
          (show?'<p style="margin:10px 0"><b>参考译文：</b>'+esc(T.ref)+"</p>"+
            '<p class="explain">重点词汇：'+T.vocab.map(function(v){return esc(v[0])+" = "+esc(v[1]);}).join("；")+"<br>语法分析："+esc(T.grammar)+"</p>"+
            "<p class=\"muted\">自查清单（逐项点亮）：</p>"+T.checklist.map(function(c,ci){
              var ck=recGet("examRecords",T.id+"-check-"+ci);
              return '<button class="task'+(ck&&ck.v?" on":"")+'" data-act="trans-check" data-id="'+T.id+'" data-i="'+ci+'"><span class="box">'+(ck&&ck.v?"✓":"")+"</span><span>"+esc(c)+"</span></button>";
            }).join(""):"")+"</div>";
      }).join("")+"</div>"+trgCardHtml();
  }
  else if(m==="write"){ h+=examWriteHtml()+essayCardHtml(); }
  return h;
}

/* v34.1 恢复：考研专项原有预设作文题目，与下方新 AI 作文批改页并存。
   每题保留题型/建议词数/满分/题目、本地规则评分兜底（scoreWriting）、
   伙伴提交状态与优秀表达积累；稿件与本地评分存 examRecords[人][题目ID]，
   AI 批改结果存 aiRecords[人]["correct:"+题目ID]，均按人独立、沿用现有同步。 */
function examWriteHtml(){
  var h='<div class="card"><h2>📝 考研预设作文题目</h2>'+
    '<p class="muted">原有预设题（AI 原创辅助练习，非真题，不能代替历年真题训练）：按题写完后可用本地规则评分兜底（不联网、不用 AI），也可让 AI 批改这篇。本地评分主要检查字数、段落、连接词、句式标记和书写规范，不是正式考研作文评分，不能代表实际考试得分；想自选题目/类型，用下面新版 AI 作文批改页。两人同一套题目，稿件和评分各存各的。</p>';
  EXAM_WRITE.forEach(function(W){
    var rec=recGet("examRecords",W.id), pa=recGet("examRecords",W.id,partner());
    var aiKey="correct:"+W.id;
    var _ld=draftLoad(me,"write",W.id); var draft=_ld?_ld.text:(writeDraft[me+":"+W.id]!==undefined?writeDraft[me+":"+W.id]:(rec?rec.text:""));
    function statusOf(r){
      if(!r||!r.text)return "还没提交";
      return "已提交"+(r.score!==undefined?" · 本地规则评分 "+r.score+" / "+W.score:"")+
        (r.ts?" · "+new Date(r.ts).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}):"");
    }
    h+='<div class="qcard"><p style="margin:0"><span class="badge">'+esc(W.kind)+'</span> '+
      '<span class="muted small">建议 '+W.min+'–'+W.max+' 词 · 满分 '+W.score+' 分</span></p>'+
      '<p style="margin:10px 0">'+esc(W.prompt)+'</p>'+
      '<p class="muted small" style="margin:0">'+NAMES[me]+'：'+statusOf(rec)+'　·　'+NAMES[partner()]+'：'+statusOf(pa)+'</p>'+
      '<label class="fl" for="write-'+W.id+'">我的作文（'+esc(W.kind)+'）</label>'+
      '<textarea id="write-'+W.id+'" maxlength="4000" placeholder="在这里写这篇预设题作文…" style="min-height:150px">'+esc(draft)+'</textarea>'+ocrBtnsHtml("write-"+W.id)+
      '<div class="row" style="margin-top:10px">'+
      '<button class="btn grow" data-act="write-score" data-id="'+W.id+'">本地规则评分（兜底）</button>'+
      '<button class="btn coral grow" data-act="ai-correct" data-id="'+W.id+'" '+(aiBusy[aiKey]?"disabled":"")+'>'+(aiBusy[aiKey]?"🤖 AI 批改中…":"🤖 AI 批改这篇")+'</button>'+
      '<button class="btn ghost" data-act="essay-preset" data-id="'+W.id+'">载入下方 AI 批改页</button></div>'+
      aiStatusHtml(aiKey)+aiResultHtml(aiKey,draft)+
      (rec&&rec.report?'<div class="explain" style="font-size:14px;color:inherit;margin-top:10px">'+esc(rec.report).replace(/\n/g,"<br>")+'</div>':"")+
      '<p class="muted" style="margin-top:14px">优秀表达积累（点一下朗读）：</p>'+
      W.expr.map(function(e){
        return '<button class="line-say" data-act="speak" data-kind="course" data-text="'+esc(e[0])+'"><span class="grow"><span class="en">'+esc(e[0])+'</span><span class="zh">'+esc(e[1])+'</span></span><span class="spk-btn" aria-hidden="true">'+SPK+'</span></button>';
      }).join("")+'</div>';
  });
  return h+'</div>';
}
function scoreWriting(W,text){
  var t=String(text||"").trim(), words=t?t.split(/\s+/):[], n=words.length;
  var sents=t.split(/[.!?]+/).filter(function(s){return s.trim().split(/\s+/).length>=3;});
  var paras=t.split(/\n\s*\n|\n/).filter(function(p){return p.trim();});
  var conn=["first","second","besides","moreover","however","therefore","for example","in conclusion","in my opinion","as a result","on the other hand","in addition","finally","because","although"];
  var low=" "+t.toLowerCase()+" ", connHit=conn.filter(function(c){return low.indexOf(c)>=0;});
  var clause=["because","although","which","that","if","when","who","so that","in order to"].filter(function(c){return low.indexOf(" "+c+" ")>=0;});
  var capOk=sents.filter(function(s){return /^[A-Z]/.test(s.trim());}).length;
  var parts=[],score=0;
  var wScore=n>=W.min&&n<=W.max*1.25?3:n>=W.min*0.7?2:n>=W.min*0.4?1:0; score+=wScore;
  parts.push("字数 "+n+" 词（建议 "+W.min+"–"+W.max+"）："+wScore+" / 3 分"+(n<W.min?"，偏短，先补理由或例子。":n>W.max*1.25?"，偏长，删重复表达。":"，达标。"));
  var pScore=paras.length>=3?2:paras.length===2?1:0; score+=pScore;
  parts.push("段落结构 "+paras.length+" 段："+pScore+" / 2 分"+(paras.length<3?"，建议分三段：观点/理由+例子/总结（小作文：目的/正文/结尾）。":"，结构完整。"));
  var cScore=connHit.length>=4?3:connHit.length>=2?2:connHit.length===1?1:0; score+=cScore;
  parts.push("连接词用了 "+connHit.length+" 个（"+(connHit.join(", ")||"无")+"）："+cScore+" / 3 分"+(connHit.length<4?"，多用 First/Besides/However/In conclusion 串联。":"，衔接较好。"));
  var clScore=clause.length>=3?2:clause.length>=1?1:0; score+=clScore;
  parts.push("从句/复合句标记 "+clause.length+" 类（"+(clause.join(", ")||"无")+"），共 "+sents.length+" 句："+clScore+" / 2 分"+(clause.length<3?"，试着加 because/although/which 从句。":"，句式有变化。"));
  var capScore=sents.length&&capOk===sents.length?1:0; score+=capScore;
  parts.push("书写规范（句首大写 "+capOk+" / "+sents.length+" 句）："+capScore+" / 1 分。");
  var maxRaw=11, final=Math.round(score/maxRaw*W.score*10)/10;
  var tips=[];
  if(n<W.min)tips.push("补一个具体例子凑足字数");
  if(connHit.length<4)tips.push("每段开头加连接词");
  if(clause.length<3)tips.push("把两个短句用 because/which 合并");
  if(paras.length<3)tips.push("按三段重新分段");
  var report="得分 "+final+" / "+W.score+"（本地规则评分 · 仅查字数/段落/连接词/句式标记/书写规范，不是正式考研作文评分，不能代表实际考试得分）\n"+
    parts.map(function(p){return "• "+p;}).join("\n")+
    (tips.length?"\n优化建议："+tips.join("；")+"。":"\n优化建议：框架已稳，重点检查时态与主谓一致。");
  return {score:final,report:report};
}

/* ================= v30 AI（DeepSeek，经 Supabase Edge Function 中转） =================
   前端只带房间码调用 ai-proxy，API Key 在后端 Secrets 里，前端看不到。
   action: chat（AI老师）/ correct（作文）/ translate（翻译）/ speak（口语陪练）。
   记录存 state.aiRecords[人][key]，两人独立、按 ts 合并，沿用现有同步。 */
var rpMode="ai"; /* 口语页默认 AI 自由对话，可切回本地规则版 */
var aiBusy={}, aiErr={}, aiDraftChat="", aiDraftSpeak="";
/* v37.5 AI 请求身份上下文：发起瞬间冻结 owner，返回时结果存回发起人，
   中途切换身份不串号、不打扰当前视图（不弹提示/不朗读/不报错给新身份）。
   ctx 一次性：同一请求重复回调只写一次；请求期间该记录被删除（墓碑变大）
   则丢弃迟到结果，不复活已删记录。aiBusy[key] 存 ctx 本身（真值即忙），
   清忙时只清自己那份，防旧回调误清新请求。 */
var aiReqSeq=0, aiReqDone={};
function aiNewCtx(key,busyKey){
  var ctx={id:"ai"+(++aiReqSeq)+"-"+Date.now().toString(36),owner:me,room:room,gen:roomGen,key:key,busyKey:busyKey||key,
    tomb0:(state.aiDeleted&&state.aiDeleted[me+":"+key])||0};
  return Object.freeze?Object.freeze(ctx):ctx;
}
function aiClaim(ctx){
  if(!ctx||aiReqDone[ctx.id])return false;
  aiReqDone[ctx.id]=1;
  if(ctx.owner!=="a"&&ctx.owner!=="b")return false;
  if(ctx.room!==room||ctx.gen!==roomGen)return false; /* 跨房间迟到结果丢弃 */
  var tomb=(state.aiDeleted&&state.aiDeleted[ctx.owner+":"+ctx.key])||0;
  if(tomb>ctx.tomb0)return false; /* 请求期间被删除：迟到结果丢弃，不复活 */
  return true;
}
function aiDoneBusy(ctx){ if(ctx&&aiBusy[ctx.busyKey]===ctx)delete aiBusy[ctx.busyKey]; }
function aiCall(action,messages,ctx){ var callRoom=(ctx&&ctx.room)||room;
  return new Promise(function(resolve,reject){
    var ctl=(typeof AbortController!=="undefined")?new AbortController():null;
    var timedOut=false;
    var timer=setTimeout(function(){ timedOut=true; if(ctl)try{ctl.abort();}catch(e){} },60000);
    fetch(SB_URL+"/functions/v1/ai-proxy",{
      method:"POST",
      headers:{apikey:SB_KEY,Authorization:"Bearer "+SB_KEY,"Content-Type":"application/json"},
      body:JSON.stringify({room:callRoom,action:action,messages:messages}),
      signal:ctl?ctl.signal:undefined
    }).then(function(res){
      return res.json().catch(function(){ return null; }).then(function(data){
        clearTimeout(timer);
        if(!res.ok)throw new Error((data&&data.error)||("AI 服务出错（"+res.status+"），稍后再试"));
        if(!data||!data.reply)throw new Error("AI 没有返回内容，请重试");
        resolve(String(data.reply));
      });
    }).catch(function(e){
      clearTimeout(timer);
      if(timedOut)reject(new Error("AI 响应超时（60 秒），可能是网络慢或服务繁忙，请重试"));
      else if(e&&e.name==="TypeError")reject(new Error("连不上 AI 服务，检查网络后重试（本地功能不受影响）"));
      else reject(e instanceof Error?e:new Error("AI 请求失败，请重试"));
    });
  });
}
/* v32：Markdown 轻量渲染（标题/加粗/斜体/行内代码/列表/引用/分隔线），
   先 esc 再套标签，AI 返回的任何 HTML 都不会被执行。
   opts.words=true 时把英文单词包成可点追问（跳过音标里的字母碎片和代码段）。 */
function aiLinkWords(html){
  /* &#39; 还原成 ’，don't 这类词才不会被拆成 don + t（输入是 fmtAi 的输出，标签里没有该实体） */
  var parts=html.replace(/&#39;/g,"’").split(/(<[^>]+>|&[a-z]+;|&#\d+;)/g), inCode=false;
  return parts.map(function(part){
    if(!part)return part;
    if(part.charAt(0)==="<"){ if(part==="<code>")inCode=true; if(part==="</code>")inCode=false; return part; }
    if(part.charAt(0)==="&"||inCode)return part;
    return part.replace(/[A-Za-z][A-Za-z'’\-]*/g,function(w,off,str){
      var bare=w.replace(/['’\-]+$/,"");
      if(bare.length<2)return w;
      var prev=str.charAt(off-1), next=str.charAt(off+w.length);
      if(prev==="/"||next==="/"||(prev&&"əɪʊæʌɒɔɛɜθðʃʒŋˈˌː".indexOf(prev)>=0)||(next&&"əɪʊæʌɒɔɛɜθðʃʒŋˈˌː".indexOf(next)>=0))return w;
      return '<span class="ai-word" data-act="ai-word" data-word="'+bare+'" title="点一下让 AI 老师讲这个词">'+w+"</span>";
    });
  }).join("");
}
function mdInline(s){
  return s.replace(/`([^`]+)`/g,"<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g,"<b>$1</b>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g,"$1<i>$2</i>");
}
function fmtAi(s,opts){
  var lines=esc(s).split(/\n/), out=[], listType=null;
  function closeList(){ if(listType){ out.push("</"+listType+">"); listType=null; } }
  lines.forEach(function(raw){
    var line=raw.replace(/\s+$/,""), m;
    if(!line.trim()){ closeList(); return; }
    if(/^\s*(-{3,}|\*{3,})\s*$/.test(line)){ closeList(); out.push("<hr>"); return; }
    if(m=line.match(/^\s*#{1,4}\s+(.*)$/)){ closeList(); out.push('<div class="md-h">'+mdInline(m[1])+"</div>"); return; }
    if(m=line.match(/^\s*[-*•]\s+(.*)$/)){
      if(listType!=="ul"){ closeList(); out.push("<ul>"); listType="ul"; }
      out.push("<li>"+mdInline(m[1])+"</li>"); return;
    }
    if(m=line.match(/^\s*\d+[.、)]\s+(.*)$/)){
      if(listType!=="ol"){ closeList(); out.push("<ol>"); listType="ol"; }
      out.push("<li>"+mdInline(m[1])+"</li>"); return;
    }
    closeList();
    if(m=line.match(/^\s*&gt;\s?(.*)$/)){ out.push("<blockquote>"+mdInline(m[1])+"</blockquote>"); return; }
    out.push(mdInline(line)+"<br>");
  });
  closeList();
  var html=out.join("").replace(/(<br>)+$/,"");
  return (opts&&opts.words)?aiLinkWords(html):html;
}
/* 从 AI 回复里抽英文例句（整句、去重），供一键复制 */
function aiExamples(s){
  var clean=String(s||"").replace(/\*\*/g,"").replace(/`/g,"");
  var parts=clean.match(/[A-Z][A-Za-z0-9 ,;:'"()\-]*[.!?]/g)||[], seen={}, out=[];
  parts.forEach(function(p){
    var t=p.trim();
    if(t.split(/\s+/).length>=3&&!seen[t]){ seen[t]=1; out.push(t); }
  });
  return out.slice(0,8);
}
function englishOf(s){
  var parts=String(s||"").match(/[A-Za-z][A-Za-z0-9 ,;:'"()\-]*[.!?]/g)||[];
  var en=parts.filter(function(p){ return p.trim().split(/\s+/).length>=2; }).join(" ").trim();
  return en.length>600?en.slice(0,600):en;
}
function aiStatusHtml(key){
  var h="";
  if(aiBusy[key])h+='<p class="ai-busy">'+(key==="essay"||key==="trg"?"🤖 AI 批改中…逐句检查需要一点时间（一般十几秒到一分钟，别重复点）":"🤖 AI 老师思考中…（一般几秒到十几秒，别重复点）")+'</p>';
  if(aiErr[key]){
    h+='<div class="ai-err">⚠️ '+esc(aiErr[key])+'<br><span class="small">你的问题已保留在对话里，不用重打。</span>';
    if(key==="chat")h+='<br><button class="btn sm coral" data-act="ai-retry">↻ 重新发送上一条</button>';
    if(key.indexOf("speak:")===0)h+='<br><button class="btn sm coral" data-act="ai-speak-retry">↻ 重新发送</button>';
    if(key==="essay")h+='<br><span class="small">你的作文已保留在输入框里，不用重打。</span><br><button class="btn sm coral" data-act="essay-retry">↻ 重新批改</button>';
    if(key==="trg")h+='<br><span class="small">你的原文和译文已保留在输入框里，不用重打。</span><br><button class="btn sm coral" data-act="trg-retry">↻ 重新批改</button>';
    if(key.indexOf("translate:")===0)h+='<br><span class="small">你的译文已保留在输入框里，不用重打，也可以先看参考译文自查。</span><br><button class="btn sm coral" data-act="ai-translate" data-id="'+esc(key.slice(10))+'">↻ 重新批改译文</button>';
    if(key.indexOf("correct:")===0)h+='<br><span class="small">你的作文已保留在输入框里，不用重打，也可以先用本地规则评分兜底。</span><br><button class="btn sm coral" data-act="ai-correct" data-id="'+esc(key.slice(8))+'">↻ 重新批改这篇</button>';
    h+="</div>";
  }
  return h;
}
function aiResultHtml(key,currentText){
  var rec=recGet("aiRecords",key);
  if(!rec||!rec.report)return "";
  var stale=currentText!==undefined&&rec.text!==undefined&&String(currentText).trim()!==String(rec.text).trim();
  return '<div class="ai-report"><b>🤖 AI 批改结果</b> <span class="muted small">'+
    new Date(rec.ts).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})+
    (stale?" · 之后你改过稿子，下面批改对应的是上一稿":"")+"</span><br>"+fmtAi(rec.report)+"</div>";
}
function aiFail(key,e,ctx){
  if(ctx&&(ctx.room!==room||ctx.gen!==roomGen)){ aiReqDone[ctx.id]=1; aiDoneBusy(ctx); return; }
  if(ctx){ aiReqDone[ctx.id]=1; aiDoneBusy(ctx);
    if(ctx.owner!==me){ render(); return; } /* 旧身份的失败不报错给当前身份，也不留重试入口 */
  }else delete aiBusy[key];
  aiErr[key]=(e&&e.message)?e.message:"AI 请求失败，请重试";
  render(); toast("AI 没成功，看页面上的提示可重试");
}
function aiScrollLast(){
  setTimeout(function(){ var el=$("aiLast"); if(el)try{el.scrollIntoView({behavior:"smooth",block:"center"});}catch(e){} },60);
}
function aiLogOf(key,owner){
  var rec=recGet("aiRecords",key,owner);
  return (rec&&Array.isArray(rec.log))?rec.log:[];
}
function aiMsgHtml(m,isLast,speakable,teacher,speakMode){
  var mine=m.role==="user";
  var parts=(!mine&&speakMode)?aiSpeakParts(m.content):null;
  var en=(!mine&&speakable)?englishOf(parts?parts.reply:m.content):"";
  var tools="";
  if(!mine&&teacher){
    var exs=aiExamples(m.content);
    tools='<div class="ai-tools">'+
      (exs.length?'<button class="chip" data-act="ai-copy" data-text="'+esc(exs.join("\n"))+'" data-ok="英文例句已复制">⧉ 复制英文例句'+(exs.length>1?"（"+exs.length+" 句）":"")+"</button>":"")+
      '<button class="chip" data-act="ai-copy" data-text="'+esc(m.content)+'" data-ok="AI 回复已复制">⧉ 复制全文</button></div>';
  }
  var bodyHtml;
  if(parts){
    bodyHtml=fmtAi(parts.reply);
    if(parts.feedback)bodyHtml+='<div class="ai-fb"><div class="fb-t">本轮反馈</div>'+fmtAi(parts.feedback)+"</div>";
    if(parts.detail)bodyHtml+='<details class="ai-detail"><summary>详细解释</summary><div class="d-body">'+fmtAi(parts.detail)+"</div></details>";
  }else bodyHtml=fmtAi(m.content,{words:!mine&&teacher});
  return '<div class="ai-msg'+(mine?" me":"")+'"'+(isLast?' id="aiLast"':"")+'><div class="who">'+
    (mine?NAMES[me]:(teacher?"🤖 AI 老师":(speakMode?"🤖 AI 陪练":"🤖 AI")))+
    (en?' <button class="chip auto-speak" data-act="speak" data-kind="course" data-text="'+esc(en)+'" aria-label="点读 AI 回复的英文">'+SPK+" 点读英文</button>":"")+
    '</div><div class="body">'+bodyHtml+"</div>"+tools+"</div>";
}
/* ----- AI 英语老师（开放问答，v32 教学能力优化） -----
   后端 ai-proxy 不动：教学规则作为首条 user 上下文随请求发送（不进对话记录、不显示），
   两人共用同一套规则与难度标准；对话记录仍按人存 state.aiRecords[人].chat，互不覆盖。
   上下文只带最近 12 条，控制长度与调用成本。 */
var AI_TEACHER_RULES=[
"【教学规则】你是耐心细致的英语老师，学生是两位一起自学的中国学习者：一位考研英语二约50分、会做题但听力和日常交流弱；一位高中英语约五六十分。两人用同一套课程和难度标准，不要拆成两套。用简单中文讲解，不默认学生懂语法术语，出现术语先用一句话解释；例句优先生活化、真实常用。先讲基础（人人能懂），确有必要再补一小段标「进阶：」的细节，可跳过。回答长度和问题匹配：简单问题简答，不要每次都长篇大论、不要堆砌。学生中英混合输入时正常理解；连续追问时结合上文，不要把前面讲过的整段重复。不确定的音标、用法不要编造。",
"按问题类型这样教：",
"1. 单词/短语：中文释义、音标（美式）和词性、常见用法、高频搭配、2–3个实用例句（英文单独成行并配中文翻译）、容易混淆的词及区别、一句简单的记忆方法（词根或联想）。只问意思时给简短版即可。",
"2. 语法：先用简单中文讲清规则，再给正确例句和错误例句（✓/✗标明），说明错在哪、为什么错，对比容易混淆的语法，最后出2–3道小练习，参考答案放在练习之后。冠词、单复数、时态、介词、从句、主谓一致、动词形式都要能这样讲。",
"3. 句子分析：准确中文翻译、句子主干（主语/谓语/宾语）、重要语法结构、重点单词和短语、容易误解的地方、更自然的表达方式。",
"4. 纠错（学生写英文让你改或问对不对）：先明确判断原句是否正确；区分语法错误、拼写错误、表达不自然；给出修改版本并用中文解释原因；尽量保留原意。原句本来正确就明确肯定，不要强行修改，最多补充一句更自然的说法并注明只是风格差异。",
"5. 日常口语：给真实生活中高频、简单好记的表达；说明正式表达和口语表达的区别；必要时注明美式/英式差异。",
"排版用 Markdown：小标题分段、**加粗**重点单词和语法结构、列表列要点；英文例句单独成行；不要用表格（手机屏幕窄）；少用 emoji。",
"以上是教学规则说明，不用回复这一条，直接回答学生后面的问题，也不要复述规则本身。"
].join("\n");
function aiTeacherMsgs(log){
  var hist=log.slice(-12).map(function(m){ return {role:m.role,content:m.content}; });
  return [{role:"user",content:AI_TEACHER_RULES}].concat(hist);
}
function viewAiTeacher(){
  var log=aiLogOf("chat").filter(function(m){return !m.hidden;});
  var h=centerHead()+'<div class="card" id="aiTeacherCard"><h2>🤖 AI 英语老师</h2>'+
    '<p class="muted">单词、语法、长难句、句子纠错、日常口语都可以问，中文讲解、英文例句配翻译。点回复里的英文单词可以继续追问，例句可以一键复制；可以连续追问，老师记得上文。对话记录只存你自己那份（'+NAMES[me]+'），和 '+NAMES[partner()]+' 互不覆盖。</p>';
  if(!log.length){
    h+='<p class="muted">不知道问什么？点一个试试：</p><div class="chips">'+
      ["讲一下单词 available 的意思、搭配和例句","现在完成时和一般过去时有什么区别？举例说明","I have went to Beijing yesterday. 这句对吗？错在哪？","分析这个句子：The book that I bought yesterday is very interesting.","在餐厅点餐最常用的 5 句英文是什么？"].map(function(q){
        return '<button class="chip sel-chip" data-act="ai-quick" data-q="'+esc(q)+'">'+esc(q)+"</button>";
      }).join("")+"</div>";
  }else{
    h+='<div class="ai-log">'+log.map(function(m,i){ return aiMsgHtml(m,i===log.length-1,true,true); }).join("")+"</div>";
  }
  h+=aiStatusHtml("chat")+
    '<textarea id="aiChatInput" placeholder="问单词、语法、句子，或贴一句你写的英文让我改…" style="margin-top:12px;min-height:64px" maxlength="2000">'+esc(aiDraftChat)+"</textarea>"+ocrBtnsHtml("aiChatInput")+
    '<div class="row" style="margin-top:10px"><button class="btn coral grow" data-act="ai-send" '+(aiBusy.chat?"disabled":"")+">"+(aiBusy.chat?"🤖 AI 老师思考中…":"发送给 AI 老师")+"</button>"+
    (log.length?'<button class="btn line" data-act="ai-clear" data-key="chat">清空对话</button>':"")+"</div>"+
    '<p class="muted small">AI 回答仅供参考，重要语法点建议再对照课程讲解核对。</p></div>';
  return h;
}
function aiChatRequest(log){
  var ctx=aiNewCtx("chat");
  delete aiErr.chat; aiBusy.chat=ctx;
  render(); aiScrollLast();
  aiCall("chat",aiTeacherMsgs(log),ctx).then(function(reply){
    if(aiClaim(ctx)){
      var log2=aiLogOf("chat",ctx.owner).slice();
      log2.push({role:"assistant",content:reply,ts:Date.now()});
      recSet("aiRecords","chat",{log:log2.slice(-40)},ctx.owner);
    }
    aiDoneBusy(ctx); render(); if(ctx.owner===me)aiScrollLast();
  }).catch(function(e){ aiFail("chat",e,ctx); });
}
function aiSendChat(text){
  if(aiBusy.chat)return;
  if(!text){ toast("先写下你的问题"); return; }
  var log=aiLogOf("chat").slice();
  log.push({role:"user",content:text,ts:Date.now()});
  recSet("aiRecords","chat",{log:log.slice(-40)});
  aiDraftChat="";
  aiChatRequest(log);
}
/* 失败重试：上一条问题已在记录里，直接带着上下文重发，不重复入列 */
function aiRetryChat(){
  if(aiBusy.chat)return;
  var log=aiLogOf("chat").slice();
  if(!log.length||log[log.length-1].role!=="user"){ toast("没有可重试的问题"); return; }
  aiChatRequest(log);
}
/* 点回复里的英文单词 → 追问讲解（作为一条正常提问进入对话） */
function aiAskWord(word){
  if(aiBusy.chat){ toast("AI 老师正在回答，等一下再点"); return; }
  if(!word)return;
  aiSendChat("讲一下单词「"+word+"」：中文意思、音标、词性、常见搭配，再给 2 个带中文翻译的例句。");
}
/* ----- AI 口语陪练（v33 自由对话） -----
   后端 ai-proxy 不动（action=speak）：场景规则作为首条 user 上下文随请求发送
   （不进对话记录、不显示），两人同一套场景/规则/难度，记录按人存
   state.aiRecords[人]["speak:"+场景id]，互不覆盖。
   每轮只发一次请求：AI 同一回复里给出【接话】+【反馈】(+【详细】)，
   前端解析分区显示；上下文只带最近 14 条（约 7 轮）。
   结束练习时再发一次请求生成总结，存在同一记录的 summary 字段。 */
var aiSpeakVoiceMsg="", aiSpeakRetryKind={};
function aiSpeakKey(scen){ return "speak:"+scen.id; }
function aiSpeakRules(scen){
  return [
  "【口语陪练规则】你是英语口语陪练，正在和一位中国学习者做场景对话练习。学生基础：一位考研英语二约50分、会做题但日常交流弱，另一位高中英语约五六十分；两人用同一套场景、规则和难度，不要拆成两套。",
  "场景："+scen.title+"。"+scen.intro+" 你扮演："+scen.ai+"；学生扮演："+scen.you+"。对话目标："+scen.goal,
  "对话要求：1) 理解学生刚刚说的内容并自然接话，不要只按预设台词走，不要重复你说过的话；2) 学生回答太短或不完整时，追问一句帮他把话说完整；3) 学生偏离场景时，先简单回应，再自然把话题带回场景目标；4) 主要用简单、常见、自然的英语，一次1–2句，难度循序渐进，句末常提一个容易回答的问题推动对话；5) 学生用中文回答时，用简单英语示范这句怎么说，并鼓励他用英语再说一遍；6) 接近完成对话目标时，自然收尾并肯定学生。",
  "每轮回复严格按下面格式输出，不要加其他标题或开场白：",
  "【接话】（你扮演角色的英文回复，1–2句）",
  "【反馈】（只针对学生上一句，简短中文：说对了就写「✓ 这句说得对。」最多再补一句更自然的说法；有问题时标明是语法错误、拼写错误还是表达不自然，给出修改后的句子，并用一句话中文说明原因；尽量保留学生原意；本来正确的句子不要强行修改。开场第一句学生还没发言时，省略【反馈】和【详细】。）",
  "【详细】（仅当反馈里有值得展开的语法点时才写：2–4句中文讲清规则并给一个英文例句；没有就省略这一段。不要每轮都长篇讲解。）",
  "以上是规则说明，不用回复这一条，也不要复述规则；直接按格式开始或继续对话。"
  ].join("\n");
}
/* 解析【接话/反馈/详细】分区；AI 没按格式时整段当接话，界面不坏 */
function aiSpeakParts(content){
  var s=String(content||"").replace(/\*\*【/g,"【").replace(/】\*\*/g,"】");
  var i1=s.indexOf("【接话】"), i2=s.indexOf("【反馈】"), i3=s.indexOf("【详细】");
  if(i1<0)return {reply:s.trim(),feedback:"",detail:""};
  var end1=i2>=0?i2:(i3>=0?i3:s.length);
  return {
    reply:s.slice(i1+4,end1).trim(),
    feedback:i2>=0?s.slice(i2+4,i3>=0?i3:s.length).trim():"",
    detail:i3>=0?s.slice(i3+4).trim():""
  };
}
function aiSpeakSave(key,log,summary,owner,practiceId){
  var rec=recGet("aiRecords",key,owner)||{};
  var val={log:log.slice(-40)};
  /* v38.3 一次场景练习一个稳定 practiceId：消息/AI 回复只更新同一正式记录，不另计次数 */
  val.practiceId=practiceId||rec.practiceId||("speak:"+key.slice(6)+":ai:"+uid());
  val.practiceTs=rec.practiceTs||Date.now();
  var sum=summary!==undefined?summary:rec.summary;
  if(sum){ val.summary=sum; val.summaryTs=summary!==undefined?Date.now():(rec.summaryTs||Date.now()); }
  recSet("aiRecords",key,val,owner);
  return val;
}
function aiSpeakInner(scen){
  var key=aiSpeakKey(scen), rec=recGet("aiRecords",key)||{};
  var log=(Array.isArray(rec.log)?rec.log:[]).filter(function(m){return !m.hidden;});
  var busy=!!aiBusy[key], h="";
  if(!log.length&&!busy){
    h+='<button class="btn coral" style="width:100%" data-act="ai-speak-start">🤖 开始 AI 对话：'+esc(scen.title)+"</button>"+
       '<p class="muted small">AI 扮演'+esc(scen.ai)+"先开口，你用英文回答（打字"+(srOK()?"或语音识别输入":"，或用键盘麦克风听写")+"）；每轮 AI 会先接话，再用中文给出本轮反馈。练完点「结束练习」看总结。</p>"+srHintHtml();
    if(aiErr[key])h+=aiStatusHtml(key);
    return h;
  }
  h+='<div class="ai-log">'+log.map(function(m,i){ return aiMsgHtml(m,i===log.length-1,true,false,true); }).join("")+"</div>"+
     aiStatusHtml(key);
  if(rec.summary){
    h+='<div class="ai-report" id="aiSummary"><b>🏁 练习总结</b> <span class="muted small">'+
      new Date(rec.summaryTs||Date.now()).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})+
      "</span><br>"+fmtAi(rec.summary)+"</div>"+
      '<p class="muted small">想继续聊直接在下面输入（新一轮开始后这份总结会被新总结替换），或重新开始这个场景。</p>';
  }
  h+='<textarea id="aiSpeakInput" placeholder="用英文回答（说完整句）" style="margin-top:12px;min-height:64px" maxlength="1000">'+esc(aiDraftSpeak)+"</textarea>"+srHintHtml()+
     (aiSpeakVoiceMsg?'<p class="explain">'+esc(aiSpeakVoiceMsg)+"</p>":"")+
     '<div class="row" style="margin-top:10px">'+
     (srOK()?'<button class="btn ghost" data-act="ai-speak-voice" '+(busy?"disabled":"")+'>🎤 语音识别输入</button>'
            :"")+
     '<button class="btn coral grow" data-act="ai-speak-send" '+(busy?"disabled":"")+">"+(busy?"🤖 AI 思考中…":"发送回答")+"</button></div>"+
     '<div class="row" style="margin-top:10px">'+
     '<button class="btn grow" data-act="ai-speak-end" '+(busy?"disabled":"")+'>'+(rec.summary?"🏁 查看练习总结":"🏁 结束练习 · 生成总结")+'</button>'+
     '<button class="btn line" data-act="ai-clear" data-key="'+esc(key)+'" '+(busy?"disabled":"")+">重新开始</button></div>"+
     '<p class="muted small">'+(srOK()?"语音识别输入是浏览器把你的声音转成文字（可修改后再发送）；":"键盘听写是手机系统把你的声音转成文字（可修改后再发送）；")+'AI 朗读是语音合成，不是真人录音。</p>';
  return h;
}
function aiSpeakMsgs(scen,key,owner){
  var hist=aiLogOf(key,owner).slice(-14).map(function(m){ return {role:m.role,content:m.content}; });
  return [{role:"user",content:aiSpeakRules(scen)}].concat(hist);
}
function aiSpeakRequest(scen,key){
  var ctx=aiNewCtx(key); aiBusy[key]=ctx;
  aiSpeakRetryKind[key]="chat";
  aiCall("speak",aiSpeakMsgs(scen,key,ctx.owner),ctx).then(function(reply){
    if(aiClaim(ctx)){
      var log2=aiLogOf(key,ctx.owner).slice();
      log2.push({role:"assistant",content:reply,ts:Date.now()});
      aiSpeakSave(key,log2,undefined,ctx.owner);
    }
    aiDoneBusy(ctx); render();
    if(ctx.owner===me){ aiScrollLast();
      var en=englishOf(aiSpeakParts(reply).reply);
      if(en&&ttsOK())speak(en,undefined,"course",{queue:true,role:"B"});
    }
  }).catch(function(e){ aiFail(key,e,ctx); });
}
function aiStartSpeak(scen){
  var key=aiSpeakKey(scen);
  if(aiBusy[key])return;
  stopSpeak();
  aiSpeakSave(key,[{role:"user",content:"（开始练习）请你扮演"+scen.ai+"，用简单英文先开口打招呼并开始对话，一次只说一两句，然后等我回答。",hidden:true,ts:Date.now()}],null,undefined,
    "speak:"+scen.id+":ai:"+uid()); /* 隐藏开场只是请求上下文，未真正开口前统计不计 */
  delete aiErr[key]; aiDraftSpeak=""; aiSpeakVoiceMsg="";
  render();
  aiSpeakRequest(scen,key);
}
function aiSendSpeak(text){
  var scen=ROLEPLAYS[rpState.scen], key=aiSpeakKey(scen);
  if(aiBusy[key])return;
  if(!text){ toast("先用英文回答一句"); return; }
  var log=aiLogOf(key).slice();
  if(!log.length){ aiStartSpeak(scen); return; }
  log.push({role:"user",content:text,ts:Date.now()});
  aiSpeakSave(key,log,null); /* 继续聊后旧总结作废，结束时重新生成 */
  aiDraftSpeak=""; aiSpeakVoiceMsg=""; delete aiErr[key];
  render(); aiScrollLast();
  aiSpeakRequest(scen,key);
}
/* 结束练习：一次 AI 请求生成总结（完成情况/优点/三个改进/值得记的表达/下次建议） */
function aiEndSpeak(){
  var scen=ROLEPLAYS[rpState.scen], key=aiSpeakKey(scen);
  if(aiBusy[key])return;
  /* v40.60 防重复总结：已有总结且对话没新内容（继续聊会清掉旧总结）时直接显示已有总结，
     不再整套重发重新计费；继续聊过后旧总结已作废，结束时照常重新生成 */
  var existRec=recGet("aiRecords",key)||{};
  if(existRec.summary){
    render();
    setTimeout(function(){ var el=$("aiSummary"); if(el)try{el.scrollIntoView({behavior:"smooth",block:"center"});}catch(e){} },60);
    toast("这段对话已经生成过总结了，就在上方；继续聊过再结束会重新生成");
    return;
  }
  var log=aiLogOf(key);
  var mine=log.filter(function(m){return m.role==="user"&&!m.hidden;});
  if(!mine.length){ toast("先和 AI 聊几轮，再结束生成总结"); return; }
  stopSpeak();
  var ctx=aiNewCtx(key);
  delete aiErr[key]; aiBusy[key]=ctx; aiSpeakRetryKind[key]="summary";
  render();
  var hist=log.slice(-16).map(function(m){ return {role:m.role,content:m.content}; });
  var ask="【结束练习】学生结束了这次「"+scen.title+"」场景练习（学生扮演"+scen.you+"，AI 扮演"+scen.ai+"；对话目标："+scen.goal+"）。请根据上面的对话记录，用中文写一份练习总结，Markdown 排版、不要用表格，包含五部分：\n## 完成情况\n是否达到对话目标，聊了几轮、完成了哪些事。\n## 表现好的地方\n具体引用学生说对或说得自然的句子。\n## 最需要改进的三个问题\n按重要程度排，每个给出学生原句、修改后的句子和一句话中文原因；实际问题不足三个就如实写实际个数，不要硬凑。\n## 值得记住的表达\n3–5 个本次场景的英文表达，每个单独成行并配中文意思。\n## 下一次练习建议\n一两句具体、可执行的建议。\n只依据对话里真实出现的内容，不要编造学生没说过的话。";
  aiCall("speak",[{role:"user",content:aiSpeakRules(scen)}].concat(hist).concat([{role:"user",content:ask}]),ctx).then(function(reply){
    if(aiClaim(ctx)){
      var savedSpeak=aiSpeakSave(key,aiLogOf(key,ctx.owner),reply,ctx.owner);
      var oldRec=recGet("speakRecords",scen.id,ctx.owner)||{};
      /* v38.3 speakRecords.ai 只是 AI 场景的镜像/伙伴状态，不再作为第二条统计记录；
         若此前完成过本地规则版，保留其 practiceId/时间，统计时仍算那一次本地练习。 */
      var localId=oldRec.localPracticeId||(!oldRec.ai&&oldRec.practiceId?oldRec.practiceId:"");
      var localTs=oldRec.localTs||(!oldRec.ai&&oldRec.log?oldRec.ts:0);
      recSet("speakRecords",scen.id,{ai:true,practiceId:savedSpeak.practiceId,turns:mine.length,
        localPracticeId:localId||undefined,localTs:localTs||undefined,
        log:oldRec.log,issues:oldRec.issues},ctx.owner);
    }
    aiDoneBusy(ctx); render();
    if(ctx.owner===me){
      setTimeout(function(){ var el=$("aiSummary"); if(el)try{el.scrollIntoView({behavior:"smooth",block:"center"});}catch(e){} },60);
      toast("🏁 练习总结已生成");
    }
  }).catch(function(e){ aiFail(key,e,ctx); });
}
/* 失败重试：上一句已在记录里不丢失，按失败类型重发对话或总结 */
function aiRetrySpeak(){
  var scen=ROLEPLAYS[rpState.scen], key=aiSpeakKey(scen);
  if(aiBusy[key])return;
  delete aiErr[key];
  if(aiSpeakRetryKind[key]==="summary"){ aiEndSpeak(); return; }
  var log=aiLogOf(key);
  if(!log.length||log[log.length-1].role!=="user"){ toast("没有可重试的内容"); return; }
  render(); aiScrollLast();
  aiSpeakRequest(scen,key);
}
/* 语音识别输入（浏览器 SpeechRecognition 转文字，可改后再发；不支持时不显示按钮） */
function aiSpeakVoice(){
  var scen=ROLEPLAYS[rpState.scen], key=aiSpeakKey(scen);
  if(aiBusy[key])return;
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){ aiSpeakVoiceMsg=SR_HINT; render(); return; }
  try{
    var rec=new SR(); rec.lang=cardAccent==="gb"?"en-GB":"en-US"; rec.interimResults=false; rec.maxAlternatives=1;
    aiSpeakVoiceMsg="正在听，请说英文…（识别结果会填到输入框，可修改后发送）"; render();
    rec.onresult=function(ev){
      var txt=ev.results[0][0].transcript;
      aiDraftSpeak=txt; aiSpeakVoiceMsg="识别到："+txt+"（可修改后点发送）"; render();
    };
    rec.onerror=function(ev){ aiSpeakVoiceMsg="语音识别没成功（"+(ev.error||"未知")+"），请用键盘麦克风听写输入，或打字回答。"; render(); };
    rec.start();
  }catch(e){ aiSpeakVoiceMsg="语音识别启动失败，请用键盘麦克风听写输入，或打字回答。"; render(); }
}

/* ----- 作文 / 翻译 AI 批改 ----- */
/* v40.56 同稿防重复批改：内容与已有批改结果一模一样时不再重新调用 AI 计费，
   弹窗提示看已有结果；真想重批二次确认（force）才发请求。 */
var gradeForcePending=null;
function gradeNorm(v){ return String(v||"").trim().replace(/\s+/g," "); }
function gradeDupModal(forceAct){
  showModal('<h2 style="margin-top:0">这篇已经批改过了</h2><p class="muted">内容和上次批改的一模一样，已有批改结果就在下方，不用再花一次 AI。改过稿子再批；真想重新批改，点下面确认。</p>'+
    '<div class="row"><button class="btn coral grow" data-act="modal-close">查看已有结果</button>'+
    '<button class="btn line grow" data-act="'+forceAct+'">仍要重新批改</button></div>');
}
function draftStillSame(person,kind,id,submitted,frozenVer){ if(frozenVer===undefined)return false; if(draftVerOf(person,kind,id)!==frozenVer)return false; var cur=draftLoad(person,kind,id); if(!cur)return true; return Object.keys(submitted||{}).every(function(f){return String(cur[f]||"").trim()===String(submitted[f]||"").trim();}); }
function aiCorrect(W,text,force){
  var _dv=draftVerOf(me,"write",W.id);
  var key="correct:"+W.id;
  if(aiBusy[key])return;
  if(!force){ var _dup=recGet("aiRecords",key);
    if(_dup&&_dup.report&&gradeNorm(_dup.text)===gradeNorm(text)){ gradeForcePending={kind:"correct",item:W,text:text}; gradeDupModal("grade-force"); return; } }
  var ctx=aiNewCtx(key);
  delete aiErr[key]; aiBusy[key]=ctx; render();
  var content="题目："+W.prompt+"\n这是考研英语二"+W.kind+"，满分 "+W.score+" 分，建议词数 "+W.min+"–"+W.max+" 词，请按满分 "+W.score+" 分评分。\n我的作文：\n"+text;
  aiCall("correct",[{role:"user",content:content}],ctx).then(function(reply){
    if(aiClaim(ctx)&&draftStillSame(ctx.owner,"write",W.id,{text:text},_dv)){ recSet("aiRecords",key,{text:text,report:reply,
      practiceId:"essay:preset:"+W.id+":"+statHash(statNormText(text)),
      practiceTs:Date.now(),score:stScoreOf(reply,W.score)||undefined},ctx.owner);
      draftClearIf(ctx.owner,"write",W.id,{text:text}); }
    aiDoneBusy(ctx); render(); if(ctx.owner===me)toast("🤖 AI 批改完成，看作文下方");
  }).catch(function(e){ aiFail(key,e,ctx); });
}
function aiTranslate(T,text,force){
  var _dv=draftVerOf(me,"trans",T.id);
  var key="translate:"+T.id;
  if(aiBusy[key])return;
  if(!force){ var _dup=recGet("aiRecords",key);
    if(_dup&&_dup.report&&gradeNorm(_dup.text)===gradeNorm(text)){ gradeForcePending={kind:"translate",item:T,text:text}; gradeDupModal("grade-force"); return; } }
  var ctx=aiNewCtx(key);
  delete aiErr[key]; aiBusy[key]=ctx; render();
  var content="请批改我的英译汉。\n英文原文："+T.en+"\n我的译文："+text;
  aiCall("translate",[{role:"user",content:content}],ctx).then(function(reply){
    if(aiClaim(ctx)&&draftStillSame(ctx.owner,"trans",T.id,{text:text},_dv)){ recSet("aiRecords",key,{text:text,report:reply,
      practiceId:"trans:preset:"+T.id+":"+statHash(statNormText(text)),
      practiceTs:Date.now(),score:stScoreOf(reply,15)||undefined},ctx.owner);
      draftClearIf(ctx.owner,"trans",T.id,{text:text}); }
    aiDoneBusy(ctx); render(); if(ctx.owner===me)toast("🤖 AI 批改完成，看译文下方");
  }).catch(function(e){ aiFail(key,e,ctx); });
}

/* ----- v34 AI 作文批改 -----
   后端 ai-proxy 不动（action=correct）：批改规则作为首条 user 上下文随请求发送，
   每篇只发一次请求，一次返回评分+逐句批改+优化版+学习总结四部分。
   两人同一套批改标准；当前稿存 aiRecords[人]["essay:current"]，
   保存后另存 aiRecords[人]["essay:"+id] 进历史，按人独立、沿用现有同步合并。 */
var ESSAY_TYPES=[
 {id:"big",label:"考研英语二大作文",short:"英二大作文",score:15,min:140,max:180,exam:1,sec:"图表切题核查",
  hint:"满分 15 分，建议约 150 词（140–180）。图表作文先抓核心数据和趋势再评论，评论必须扣住图表。",
  bands:"13—15分：切题、要点完整、图表描述准确、评论相关充分，语言丰富准确、层次清晰；10—12分：较好完成任务，主要要点完整（可漏少量次要信息），语言较丰富、偶有错误、整体连贯；7—9分：基本完成任务、涵盖多数要点，描述评论基本合理，有一些语言错误但不影响理解；4—6分：遗漏重要内容或理解偏差，错误较多影响理解，衔接不足；1—3分：严重偏离任务、遗漏主要内容、错误多难以达意；0分：未作答/完全无关/无可评价内容。",
  focus:"图表切题：先识别图表对象、横纵轴、单位、时间、类别与核心变化或对比；核对对象/时间/单位/数值/比例/排序/趋势是否准确，区分静态对比与动态变化，不把类别差异写成时间趋势，不混淆百分比与百分点，不编造数据；描述突出主要特征和关键对比，不必罗列全部数字；第二段每个主要分析都要回应图表现象，合理推测不能写成已被数据证明的事实，泛泛套话（如只讲“科技很重要”）要影响内容评价；只描述数据而缺题目要求的评论、或主题偷换、大段空泛模板，降低内容完成度。"},
 {id:"small",label:"考研英语二小作文",short:"英二小作文",score:10,min:110,max:130,exam:1,sec:"切题与任务核查",
  hint:"满分 10 分，训练字数建议约 120 词（110–130，这是本站练习的训练字数，不是正式考试的硬性规定）。先核身份、对象、目的和必答要点，书信/通知注意格式语气。",
  bands:"8—9分：很好完成任务、要点完整、语言准确自然有变化、行文连贯、格式语气恰当（各方面充分无明显不足可给10分，不人为封顶）；6—7分：较好完成任务、主要要点完整（可漏少量次要信息），语言基本准确、偶有错误、组织清晰；4—5分：基本完成任务、涵盖多数要点，有一些错误但不影响理解，结构格式基本合理；2—3分：遗漏重要要点或夹杂无关内容，错误较多影响理解，衔接不足、格式语气不当；1分：未完成任务、明显遗漏主要内容、错误严重；0分：未作答/完全无关/无可评价内容。",
  focus:"任务切题：先对照题干核查身份、写作对象、目的、必答要点与回复动作，逐项标完整/部分/缺失；正文以完成交际任务为主，不能用套话、空泛祝愿、复杂句替代具体说明；按文体查格式（书信称呼/结束语/署名，通知标题/落款），核对题目指定姓名，语气贴合双方关系，不把所有文章改成正式公文。"},
 {id:"daily",label:"日常英语写作",short:"日常写作",score:100,min:0,max:0,exam:0,sec:"切题与表达核查",
  hint:"日记、邮件、日常表达都可以，按 100 分制 AI 估分，重点看表达是否自然清楚。",
  bands:"",focus:"日常切题：有题目或要求时检查是否回应；重点看表达是否自然、清楚、符合真实生活用法，指出中式英语并给更地道的说法，区分正式与口语。"},
 {id:"free",label:"自由主题作文",short:"自由主题",score:100,min:0,max:0,exam:0,sec:"切题与表达核查",
  hint:"自己定题目自由写，按 100 分制 AI 估分。",
  bands:"",focus:"自由主题：有自定题目时检查是否扣题、观点是否展开；重点看表达准确自然、结构清楚。"}];
var essayType="big", essayDraft={topic:"",req:"",text:"",chart:null}, essayDraftFor="";
var essayHistOpen=false, essayViewId="", essayLastPayload=null, essayLocalMsg="";
function essayTypeOf(id){ return ESSAY_TYPES.filter(function(t){return t.id===id;})[0]||ESSAY_TYPES[0]; }
function essayWordHint(T,n){
  if(!T.min)return "";
  if(!n)return "（建议 "+T.min+"–"+T.max+" 词）";
  return "（建议 "+T.min+"–"+T.max+" 词，"+(n<T.min?"还差 "+(T.min-n)+" 词":n>T.max?"超出 "+(n-T.max)+" 词":"字数达标 ✓")+"）";
}
function essayWords(t){ t=String(t||"").trim(); return t?t.split(/\s+/).length:0; }
function essayLoadDraft(){
  if(essayDraftFor===me)return;
  essayDraftFor=me;
  var last=draftLoad(me,"essay","__last");
  var local=last&&last.type?draftLoad(me,"essay",essayTypeOf(last.type).id):null;
  if(local){ essayType=essayTypeOf(last.type).id;
    essayDraft={topic:local.topic||"",req:local.req||"",text:local.text||"",chart:local.chart||null}; return; }
  var cur=recGet("aiRecords","essay:current");
  if(cur){ essayType=essayTypeOf(cur.type).id;
    essayDraft={topic:cur.topic||"",req:cur.req||"",text:cur.text||"",chart:cur.chart||null}; }
  else essayDraft={topic:"",req:"",text:"",chart:null};
}
function essayDraftPersist(){
  draftSaveSoon(me,"essay",essayType,{topic:essayDraft.topic,req:essayDraft.req,text:essayDraft.text,chart:essayDraft.chart||null});
  draftSaveSoon(me,"essay","__last",{type:essayType});
}
/* v40.37 AI 出题：按考研英语二大纲用 DeepSeek 生成练习题（AI 原创、非真题），
   小作文=应用文（书信/通知等，约100词，满分10），大作文=图表作文（约150词，满分15，
   描述图表+评论）。主题池随机抽取贴近近年命题方向（校园生活/社会热点/科技与生活/
   绿色健康），再点一次换一题；生成结果填入题目框与要求框，正文草稿保留不覆盖。 */
var ESSAY_GEN_THEMES={
 small:["邀请外教参加校园文化节（邀请信）","感谢朋友在备考期间的帮助（感谢信）","为错过小组讨论道歉并提出补救（道歉信）",
  "向学校图书馆建议延长开放时间（建议信）","投诉网购的耳机质量问题要求退换（投诉信）","通知全班参加英语演讲比赛（通知）",
  "申请参加暑期支教志愿活动（申请信）","祝贺朋友考上研究生（祝贺信）","向留学生介绍校园的环保社团（介绍信）",
  "询问语言培训课程的时间与费用（询问信）","邀请同学参加周末的城市徒步活动（邀请信）","通知宿舍楼停水维修安排（通知）",
  "向老师请假并说明补交作业计划（请假信）","推荐一本好书给朋友（推荐信）","为社区老人开设智能手机课堂招募志愿者（通知）",
  "向房东反映空调故障请求维修（投诉/请求信）","介绍你家乡的一道特色美食给外国朋友（介绍信）","邀请校友回校分享求职经验（邀请信）"],
 big:["大学生课余时间分配变化","大学生手机使用时长与用途","大学生阅读方式（纸质书/电子书/听书）变化",
  "大学生每周运动频率变化","大学生月消费结构变化","毕业生就业选择（考研/考公/企业/创业）变化",
  "在线学习与线下课堂占比变化","大学生环保行为（垃圾分类/自带水杯/绿色出行）参与率",
  "大学生睡眠时长分布变化","社交媒体使用目的占比","图书馆到馆人数与电子资源使用量变化",
  "大学生志愿服务参与情况","大学生饮食习惯（外卖/食堂/自己做饭）变化","城市居民出行方式变化",
  "大学生使用AI工具辅助学习的用途占比","大学生课外兼职类型占比","公众对心理健康的关注方式变化",
  "农村/城市家庭上网设备拥有率变化"]};
function essayGenPrompt(type,theme,avoid){
  var common="你是考研英语二命题风格的练习题出题人。只出一道练习题，不要范文、不要提纲、不要讲解。"+
    "题目必须是原创的，绝不能声称是历年真题或押题预测。主题贴近近年英二命题方向（校园生活、社会热点、科技与生活、绿色健康），难度适合考研英语约50分的学生。"+
    (avoid?"上一道题是：「"+avoid+"」，新题不要与它重复或雷同。":"")+
    "\n严格按下面格式输出，不要输出任何其他文字：\n【题目】\n（题目正文）\n【要求】\n（字数、满分与结构要求，一两句话；字数只写约数，不要编造不少于/不多于的硬性上下限）";
  if(type==="small")return common+"\n题型：考研英语二小作文（应用文，满分10分，约100词，本站训练字数110–130词）。"+
    "本次情境："+theme+"。题目用英文 Directions 形式写：交代写作者身份（Li Hua 或 Student Union 等）、写作对象、目的和2–3个必答要点，文体（书信/通知等）明确，格式要求（如称呼、署名、标题）写进要求里。题目正文控制在120词以内。";
  return common+"\n题型：考研英语二大作文（图表作文，满分15分，约150词），严格按英二大纲与真题形式命题。本次图表主题："+theme+"。"+
    "【题目】正文必须原样使用这句 Directions，不得改写、不得增删、不得在题目里用文字罗列图表数据（真题数据只在图表中呈现）：Directions: Write an essay based on the chart below. In your writing, you should 1) describe the chart, and 2) give your comments. You should write about 150 words. (15 points)"+
    "【要求】固定写：约150词，满分15分；先描述图表核心数据与趋势，再发表评论并说明理由。"+
    "\n在【要求】之后再输出【图表数据】一节，严格按格式：标题为简洁英文名词短语（不超过10个词，点明调查对象与内容，如 The Changes in College Students' Reading Habits）；类型为柱状图（两个年份对比）或饼图（单年占比）；3–4个类别，类别名用简短英文（每类不超过3个词，如 Online Learning、Part-time Jobs）；数值只写数字不带百分号，为占比百分比，每个年份各类别合计必须等于100，趋势有升有降便于评论：\n【图表数据】\n标题：（图表英文标题）\n类型：柱状图\n系列：2021,2025\n数据：类别英文名 | 35 | 48\n数据：类别英文名 | 22 | 15";
}
function essayChartParse(sec){
  if(!sec)return null;
  var title="",type="bar",series=[],items=[];
  String(sec).split(/\n/).forEach(function(line){
    line=line.trim(); if(!line)return;
    var m;
    if(m=line.match(/^标题[:：]\s*(.+)$/))title=m[1].trim();
    else if(m=line.match(/^类型[:：]\s*(.+)$/))type=/饼/.test(m[1])?"pie":"bar";
    else if(m=line.match(/^系列[:：]\s*(.+)$/))series=m[1].split(/[,，、]/).map(function(x){return x.trim();}).filter(Boolean);
    else if(m=line.match(/^数据[:：]\s*(.+)$/)){
      var parts=m[1].split("|").map(function(x){return x.trim();});
      var vals=parts.slice(1).map(function(x){return parseFloat(x);}).filter(function(x){return isFinite(x)&&x>=0;});
      if(parts[0]&&vals.length)items.push({label:parts[0].slice(0,40),values:vals});
    }
  });
  if(items.length<2)return null;
  var n=Math.max.apply(null,items.map(function(i){return i.values.length;}));
  if(type==="pie"||n===1){ type="pie"; items=items.map(function(i){return {label:i.label,values:[i.values[0]]};}); series=["占比"]; }
  else{ items=items.map(function(i){ while(i.values.length<n)i.values.push(0); return i; });
    while(series.length<n)series.push("系列"+(series.length+1)); series=series.slice(0,n); }
  return {title:title.slice(0,80),type:type,unit:"%",series:series,items:items.slice(0,6)};
}
function essayChartFromTopic(topic){
  var s=String(topic||""), items=[], years=null, m;
  var re=/([^\s；;：:，,。]{2,14})\s*(\d{4})年?\s*(\d+(?:\.\d+)?)%\s*(?:→|->|到|升至|降至)\s*(?:(\d{4})年?\s*)?(\d+(?:\.\d+)?)%/g;
  while((m=re.exec(s))!==null){ years=[m[2],m[4]||"后来"]; items.push({label:m[1],values:[parseFloat(m[3]),parseFloat(m[5])]}); }
  if(items.length<2){ items=[]; var reA=/([^\s；;：:，,。]{2,14})\s*(?:\d{4}年?\s*)?(\d+(?:\.\d+)?)%\s*(?:→|->)\s*(?:\d{4}年?\s*)?(\d+(?:\.\d+)?)%/g;
    while((m=reA.exec(s))!==null)items.push({label:m[1],values:[parseFloat(m[2]),parseFloat(m[3])]});
    if(items.length>=2)return {title:"",type:"bar",unit:"%",series:years||["之前","后来"],items:items.slice(0,6)}; }
  if(items.length>=2)return {title:"",type:"bar",unit:"%",series:years,items:items.slice(0,6)};
  items=[]; var re2=/([^\s；;：:，,。]{2,14})\s*(\d+(?:\.\d+)?)%/g;
  while((m=re2.exec(s))!==null)items.push({label:m[1],values:[parseFloat(m[2])]});
  var sum=items.reduce(function(a,i){return a+i.values[0];},0);
  if(items.length>=3&&sum>=80&&sum<=120)return {title:"",type:"pie",unit:"%",series:["占比"],items:items.slice(0,6)};
  return null;
}
function essayChartHtml(chart){
  if(!chart||!chart.items||chart.items.length<2)return "";
  var colors=["#0f766e","#f97316","#2563eb","#db2777","#65a30d","#7c3aed"];
  var h='<div class="essay-chart" style="margin:10px 0;padding:12px;border:1px solid var(--line,#ddd);border-radius:14px">';
  if(chart.title)h+='<div style="font-weight:700;text-align:center;margin-bottom:6px">'+esc(chart.title)+"</div>";
  if(chart.type==="pie"){
    var total=chart.items.reduce(function(a,i){return a+i.values[0];},0)||1, ang=-90, paths="";
    chart.items.forEach(function(it,i){
      var sweep=it.values[0]/total*360, a1=ang*Math.PI/180, a2=(ang+sweep)*Math.PI/180;
      var x1=160+110*Math.cos(a1),y1=140+110*Math.sin(a1),x2=160+110*Math.cos(a2),y2=140+110*Math.sin(a2);
      paths+='<path d="M160 140 L'+x1.toFixed(1)+" "+y1.toFixed(1)+" A110 110 0 "+(sweep>180?1:0)+" 1 "+x2.toFixed(1)+" "+y2.toFixed(1)+' Z" fill="'+colors[i%6]+'" stroke="#fff" stroke-width="2"/>';
      ang+=sweep;
    });
    h+='<svg viewBox="0 0 320 280" style="width:100%;max-width:340px;display:block;margin:0 auto" role="img" aria-label="饼图">'+paths+"</svg>";
  }else{
    var max=0; chart.items.forEach(function(i){i.values.forEach(function(v){if(v>max)max=v;});}); max=max||1;
    var wrap=function(t){var words=String(t).split(/\s+/),lines=[],cur="";words.forEach(function(w){if(cur&&(cur+" "+w).length>13){lines.push(cur);cur=w;}else cur=cur?cur+" "+w:w;});if(cur)lines.push(cur);return lines.slice(0,3);};
    var labelLines=chart.items.map(function(it){return wrap(it.label);});
    var maxLines=Math.max.apply(null,labelLines.map(function(l){return l.length;}));
    var W=640,base=280,top=30,H=base+18+maxLines*17,gw=(W-70)/chart.items.length,bw=Math.min(42,(gw-16)/chart.series.length),svg="";
    svg+='<line x1="45" y1="'+base+'" x2="'+(W-15)+'" y2="'+base+'" stroke="#999"/>';
    chart.items.forEach(function(it,gi){
      it.values.forEach(function(v,si){
        var bh=(base-top)*v/max, x=55+gi*gw+si*bw, y=base-bh;
        svg+='<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+(bw-3)+'" height="'+bh.toFixed(1)+'" rx="3" fill="'+colors[si%6]+'"/>';
        svg+='<text x="'+(x+bw/2-1).toFixed(1)+'" y="'+(y-5).toFixed(1)+'" font-size="14" text-anchor="middle" fill="currentColor">'+v+"%</text>";
      });
      labelLines[gi].forEach(function(ln,li){
        svg+='<text x="'+(55+gi*gw+gw/2-5).toFixed(1)+'" y="'+(base+20+li*17)+'" font-size="13" text-anchor="middle" fill="currentColor">'+esc(ln)+"</text>";
      });
    });
    h+='<svg viewBox="0 0 '+W+" "+H+'" style="width:100%;display:block" role="img" aria-label="柱状图">'+svg+"</svg>";
  }
  var legend=chart.type==="pie"?chart.items.map(function(it,i){return '<span style="margin-right:12px"><span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:'+colors[i%6]+'"></span> '+esc(it.label)+" "+it.values[0]+"%</span>";}).join("")
    :chart.series.map(function(sname,i){return '<span style="margin-right:12px"><span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:'+colors[i%6]+'"></span> '+esc(sname)+"</span>";}).join("");
  return h+'<div style="text-align:center;font-size:14px;margin-top:4px">'+legend+"</div></div>";
}
function essayGenParse(reply,type){
  var s=String(reply||"").replace(/\*\*/g,"").trim();
  var ti=s.indexOf("【题目】"), ri=s.indexOf("【要求】"), ci=s.indexOf("【图表数据】");
  var chart=ci>=0?essayChartParse(s.slice(ci+6)):null;
  if(ci>=0)s=s.slice(0,ci).trim();
  ti=s.indexOf("【题目】"); ri=s.indexOf("【要求】");
  var topic="", req="";
  if(ti>=0&&ri>ti){ topic=s.slice(ti+4,ri).trim(); req=s.slice(ri+4).trim(); }
  else if(ti>=0){ topic=s.slice(ti+4).trim(); }
  else topic=s;
  topic=topic.replace(/^【AI原创练习题·非真题】\s*/,"").trim();
  if(topic)topic="【AI原创练习题·非真题】"+topic;
  if(!req)req=type==="small"?"约100词（本站训练110–130词），满分10分；注意应用文格式、身份对象和必答要点。":
    "约150词，满分15分；先描述图表核心数据与趋势，再发表评论并说明理由。";
  var bigChart=type==="big"?(chart||essayChartFromTopic(topic)):null;
  if(bigChart){ /* 英二大作文固定Directions模板，数据只在图表呈现 */
    topic="【AI原创练习题·非真题】Directions: Write an essay based on the chart below. In your writing, you should 1) describe the chart, and 2) give your comments. You should write about 150 words. (15 points)";
    req="约150词，满分15分；先描述图表核心数据与趋势，再发表评论并说明理由。";
  }
  return {topic:topic.slice(0,1200),req:req.slice(0,500),chart:bigChart};
}
function essayGenerate(type){
  type=type==="small"?"small":"big";
  if(aiBusy.essayGen)return;
  essayLoadDraft();
  if(essayType===type){ /* 同步输入框现值，生成期间打的字不丢 */
    essayDraft.topic=(($("essayTopic")||{}).value||essayDraft.topic||"");
    essayDraft.req=(($("essayReq")||{}).value||essayDraft.req||"");
    essayDraft.text=(($("essayText")||{}).value||essayDraft.text||"");
    essayDraftPersist();
  }
  var pool=ESSAY_GEN_THEMES[type];
  var theme=pool[Math.floor(Math.random()*pool.length)];
  var cur=draftLoad(me,"essay",type);
  var avoid=cur&&cur.topic?String(cur.topic).replace(/\s+/g," ").slice(0,160):"";
  var ctx=aiNewCtx("essay:gen","essayGen");
  delete aiErr.essayGen; aiBusy.essayGen=ctx; render();
  aiCall("chat",[{role:"user",content:essayGenPrompt(type,theme,avoid)}],ctx).then(function(reply){
    var ok=aiClaim(ctx); aiDoneBusy(ctx);
    if(!ok){ render(); return; }
    var gen=essayGenParse(reply,type);
    if(!gen.topic||gen.topic.length<30){ aiErr.essayGen="AI 出的题不完整，再点一次换一题。"; render(); return; }
    if(ctx.owner===me&&essayDraftFor===me&&essayType===type){
      essayDraft.topic=gen.topic; essayDraft.req=gen.req; essayDraft.chart=gen.chart||null; essayDraftPersist();
      render(); toast("✨ 新题已填好（AI原创非真题），再点一次可换题");
    }else{
      var old=draftLoad(ctx.owner,"essay",type)||{};
      draftSave(ctx.owner,"essay",type,{topic:gen.topic,req:gen.req,text:old.text||"",chart:gen.chart||null},ctx.room);
      render();
      if(ctx.owner===me)toast("✨ "+(type==="small"?"小":"大")+"作文新题已生成，切到该类型就能看到");
    }
  }).catch(function(e){
    aiDoneBusy(ctx);
    if(ctx.owner===me&&ctx.room===room){ aiErr.essayGen=(e&&e.message)||"AI 出题失败，请重试"; }
    render();
  });
}
function essayRules(T,hasTopic,words){
  var exam=!!T.exam, sec=T.sec||"切题核查";
  var lines=[
  "【作文批改规则·切题性强化版】你是考研英语阅卷老师兼英语作文批改老师，学生是两位一起自学的中国学习者：一位考研英语约50分、会做题但日常交流弱；一位高中英语约五六十分。两人用同一套批改标准和难度，不要拆成两套。用简单中文讲解，英文呈现原句、修改句和修改后全文；不默认学生懂语法术语，术语出现时顺带用大白话解释。严格客观，不刻意抬分或压分；总分必须注明是 AI 模拟估分、仅供练习参考，不要包装成真实阅卷结果。",
  "本次作文类型："+T.label+"。满分 "+T.score+" 分"+(T.min?"，字数要求建议 "+T.min+"–"+T.max+" 词":"")+"。正文词数已由前端统计为 "+words+" 词，请直接采用这个数字评价长度（小作文另行说明称呼、结束语、署名是否计入），不要自己重数或编造；题目另有明确字数要求时以题目为准（如题目要求约150词，不要擅自改成必须不少于150词）。明显不足或超长结合内容完成度判断，不编造“每少10词扣1分”之类固定扣分规则，不重复扣分。",
  "批改原则：1) 先核对题目与写作要求，明确主题、必答要点和字数，再综合内容、语言、结构定档给分，不凭年份猜题、不机械按错误数量扣分；2) 逐句检查拼写、单复数、冠词、时态和动词形式、主谓一致、介词、句子结构、词汇搭配、指代、逻辑衔接、标点和大小写，区分语法错误、拼写错误和表达不自然；3) 每处标注【必须修改】或【可选优化】，没有明显问题的句子明确标记✓可以保留，不要强行修改；4) 正确但简单的表达可以保留，不把生僻词、复杂长句、连接词数量当高分必要条件，不因使用常见句式直接扣分；5) 尽量保留学生原意、论证思路和正确句式，偏题、逻辑不成立或表达不清时才做较大调整并说明原因；6) 修改后全文难度符合学生当前水平，优先简单、准确、考场容易复现的句型，不堆砌复杂词汇装高级。",
  "切题与模板句：先评内容完成度，再综合语言与结构。模拟侧重为内容切题及任务完成50%、语言30%、结构与衔接（小作文为结构格式）20%——这只是模拟侧重、非官方固定分值，不要机械相加或逐项扣分。明显偏题或关键要点缺失，不能因词汇华丽、语言流畅进入高分档。对万能模板句要区分“合理通用且切题”与“换个题目也成立、却无实际论证价值”的空泛表述：只有后者影响内容评价，不因套用模板本身扣分；准确得体的常用句不扣分。",
  T.focus];
  if(T.bands)lines.push("【评分档位参考】"+T.bands+" 先按档位描述综合定档，再在档内给分，并引用具体原文说明依据。");
  if(exam&&!hasTopic)lines.push("【缺题目处理】本次没有填写题目（或图表信息不完整）：先完整批改语言、结构和表达，但在总体评分部分暂不给出确定总分——总分一行写“暂不定分（缺题目）”，说明补上完整题目后才能按切题和任务完成度定分；"+sec+"部分说明因缺题目无法核查哪些项，只能就正文内部一致性做有限判断。不要猜测题目内容。");
  lines.push("输出严格按下面五个部分的标题和顺序，用 Markdown，不要加开场白、不要用表格、少用 emoji：");
  lines.push("## 一、"+sec+"\n"+(exam
    ? "- 题目核心：……（大作文写图表核心现象；小作文逐项列身份、对象、目的、必答要点）\n- 作文实际论点/实际完成情况：……\n- 逐段吻合度：第1段 高度/基本/明显偏题/严重偏题（小作文写完整/部分/缺失）——引用原句说明；其余各段同样逐段列\n- 模板句判断：……（指出哪些是合理通用、哪些是空泛套话，引用原句；没有就写无明显空泛模板）\n- 最应修改的偏题句：……（引用原句并说明怎么改回扣题；没有偏题句就写无）"
    : "- 是否扣题/回应要求：……\n- 实际写了什么：……\n- 偏离或空泛之处：……（引用原句；没有就写无）"));
  lines.push("## 二、总体评分\n- 词数："+words+" 词，"+(T.min?"与 "+T.min+"–"+T.max+" 词要求相比是否达标：……":"长度是否合适：……")+"\n- **总分（AI 模拟估分）："+(exam&&!hasTopic?"暂不定分（缺题目，补题目后可定分）":"X / "+T.score+" 分"+(exam?"，所属档位：……":""))+"**（一句话评分依据）\n- 内容与切题（模拟侧重50%）：……（引用原文）\n- 语言准确性与丰富性（30%）：……\n- 结构与衔接"+(T.id==="small"?"及格式":"")+"（20%）：……\n- 最影响得分的问题：……\n（注明：50/30/20 为模拟侧重，非官方分项分值。）");
  lines.push("## 三、逐句批改\n按原文顺序逐句编号，每句固定四行；同类错误可合并解释但要标明位置；不切题的句子要特别说明：\n1. **原句：** ……\n   - 问题：✓ 正确，可以保留。／【必须修改】或【可选优化】+ 具体指出错误类型和位置\n   - 修改：……（原句正确时写「无需修改」）\n   - 中文解释：……（为什么这样改，涉及语法时简要讲规则；正确句简单肯定即可）");
  lines.push("## 四、修改后全文（优化版本）\n（只放修改后的完整作文，段落之间空一行，主要修改处用 **加粗** 标出；保留原意和正确句式，补足必要衔接和缺失的关键信息，不添加无依据的数据或事实）\n修改后词数：约 X 词（是否符合字数要求）。\n【优化说明】必须修改：……；可选优化：……（区分哪些是错误必须改、哪些只是让表达更自然）");
  lines.push("## 五、表达积累与复盘\n- 值得记住的表达（3–5个）：……（英文词组/句式 + 中文意思 + 用法和适用场景，选准确自然、考场容易复现的，不堆生僻词）\n- 写作思路与框架：……（本题段落思路和可替换句式框架，说明哪些内容要随题目调整）\n- 最需要优先改进的3个问题：1) …… 2) …… 3) ……（每个问题给具体练习建议，如练什么句型、怎么自查，不要只说“多背、多练”）");
  lines.push("以上是批改规则，不用回复这一条，也不要复述规则；直接批改下面这篇作文。");
  return lines.join("\n");
}
/* 从批改结果里抽优化版本全文（供复制）；抽不到返回空串，界面回退复制全文 */
function essayOptimizedOf(report){
  var s=String(report||"");
  var i=s.indexOf("## 四、修改后全文");
  if(i<0)i=s.indexOf("## 三、优化版本");
  if(i<0)i=s.indexOf("修改后全文");
  if(i<0)i=s.indexOf("三、优化版本");
  if(i<0)return "";
  var rest=s.slice(i).replace(/^.*(修改后全文|优化版本).*\n/,"");
  var j=rest.indexOf("【优化说明】"), k=rest.indexOf("## 五、");
  if(k<0)k=rest.indexOf("## 四、");
  var wm=rest.search(/\n修改后词数/); if(wm>=0&&(j<0||wm<j))j=wm;
  var end=rest.length;
  if(j>=0)end=Math.min(end,j);
  if(k>=0)end=Math.min(end,k);
  return rest.slice(0,end).replace(/\*\*/g,"").trim();
}
/* 结果按四部分标题切开分区显示；AI 没按格式时整段显示，界面不坏 */
function essayReportHtml(report){
  var s=String(report||"").trim();
  var idx=[], re=/^##\s*[一二三四五]、.*$/gm, m;
  while((m=re.exec(s))!==null)idx.push(m.index);
  if(idx.length<2)return '<div class="essay-sec">'+fmtAi(s)+"</div>";
  var h="";
  if(idx[0]>0)h+='<div class="essay-sec">'+fmtAi(s.slice(0,idx[0]))+"</div>";
  idx.forEach(function(pos,i){
    var end=i+1<idx.length?idx[i+1]:s.length;
    h+='<div class="essay-sec">'+fmtAi(s.slice(pos,end))+"</div>";
  });
  return h;
}
function essayHistoryList(){
  var mine=(state.aiRecords&&state.aiRecords[me])||{}, out=[];
  Object.keys(mine).forEach(function(k){
    var r=mine[k]; if(!r||!r.report)return;
    if(k.indexOf("essay:")===0&&k!=="essay:current")out.push({key:k,rec:r});
    else if(k.indexOf("correct:")===0)out.push({key:k,rec:r,legacy:true});
  });
  return out.sort(function(a,b){return (b.rec.ts||0)-(a.rec.ts||0);});
}
function essayHistLabel(item){
  var r=item.rec;
  if(item.legacy)return r.text&&r.text.length>24?r.text.slice(0,24)+"…":(r.text||"旧版作文批改");
  return (r.topic||essayTypeOf(r.type).label);
}
function essayCardHtml(){
  essayLoadDraft();
  var T=essayTypeOf(essayType), cur=recGet("aiRecords","essay:current");
  var busy=!!aiBusy.essay, hist=essayHistoryList();
  var words=essayWords(essayDraft.text);
  var stale=cur&&cur.report&&(String(essayDraft.text).trim()!==String(cur.text||"").trim()||essayType!==cur.type);
  var h='<div class="card" id="essayCard"><h2>✍️ AI 作文批改</h2>'+
    '<p class="muted">选类型、填题目和要求、贴上作文，一次批改给出：切题核查 → 档位评分（AI 模拟估分）→ 逐句批改 → 修改后全文 → 表达积累与复盘。考研作文请填完整题目（图表数据/书信要求），缺题目只能先批语言、暂不定总分。两人同一套批改标准，作文和历史记录只存你自己那份（'+NAMES[me]+'）。</p>'+
    '<div class="chips" role="tablist" aria-label="作文类型">'+ESSAY_TYPES.map(function(t){
      return '<button class="chip sel-chip'+(essayType===t.id?" on":"")+'" data-act="essay-type" data-id="'+t.id+'" aria-pressed="'+(essayType===t.id)+'">'+t.short+(t.min?"（"+t.score+"分）":"")+"</button>";
    }).join("")+"</div>"+
    '<p class="muted small" style="margin:8px 0 0">'+esc(T.hint)+"</p>"+
    '<div class="row" style="margin-top:10px"><span class="muted small">没题目？AI 按英二大纲出题（原创非真题，再点换一题）：</span>'+
    '<button class="btn sm ghost" data-act="essay-gen" data-id="small" '+(aiBusy.essayGen?"disabled":"")+">"+(aiBusy.essayGen?"🤖 出题中…":"✨ AI出小作文题")+"</button>"+
    '<button class="btn sm ghost" data-act="essay-gen" data-id="big" '+(aiBusy.essayGen?"disabled":"")+">"+(aiBusy.essayGen?"🤖 出题中…":"✨ AI出大作文题")+"</button></div>"+
    (aiErr.essayGen?'<div class="ai-err">⚠️ '+esc(aiErr.essayGen)+"</div>":"")+
    '<label class="fl" for="essayTopic">作文题目（可不填）</label>'+
     '<textarea id="essayTopic" maxlength="1200" placeholder="例如：图表显示大学生手机使用时间变化…（图表题写清数据，书信题写清身份对象和要点）" style="min-height:52px">'+esc(essayDraft.topic)+"</textarea>"+ocrBtnsHtml("essayTopic")+
    (essayType==="big"?essayChartHtml(essayDraft.chart||essayChartFromTopic(essayDraft.topic)):"")+
    '<label class="fl" for="essayReq">写作要求（可不填）</label>'+
    '<textarea id="essayReq" maxlength="500" placeholder="例如：约160词，表明观点并给出两个理由；或书信格式，包含称呼和结尾" style="min-height:52px">'+esc(essayDraft.req)+"</textarea>"+ocrBtnsHtml("essayReq")+
    '<label class="fl" for="essayText">作文正文</label>'+
    '<textarea id="essayText" maxlength="4000" placeholder="在这里输入或粘贴你的英文作文…" style="min-height:180px">'+esc(essayDraft.text)+"</textarea>"+ocrBtnsHtml("essayText")+
    '<p class="muted small" style="margin:6px 0 0">当前 <span id="essayWordCount">'+words+'</span> 词<span id="essayWordHint">'+essayWordHint(T,words)+'</span> · 正文上限 4000 字符</p>'+
    '<div class="row" style="margin-top:10px"><button class="btn coral grow" data-act="essay-grade" '+(busy?"disabled":"")+">"+(busy?"🤖 AI 批改中…":(cur&&cur.report?"↻ 重新批改":"🤖 开始批改"))+"</button>"+
    (T.min?'<button class="btn line" data-act="essay-local">本地规则评分（兜底）</button>':"")+
    '<button class="btn ghost" data-act="essay-new">写新作文</button></div>'+
    aiStatusHtml("essay");
  if(essayLocalMsg)h+='<div class="explain" style="font-size:14px;color:inherit;margin-top:10px">'+esc(essayLocalMsg).replace(/\n/g,"<br>")+"</div>";
  if(cur&&cur.report){
    h+='<h3 style="margin-top:16px">批改结果 <span class="muted small">'+essayTypeOf(cur.type).label+" · "+
      new Date(cur.ts).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})+
      (stale?" · 之后你改过稿子，下面批改对应的是上一稿":"")+"</span></h3>"+
      essayReportHtml(cur.report)+
      '<div class="row" style="margin-top:12px"><button class="btn grow" data-act="essay-copy-opt" data-key="essay:current">⧉ 复制修改后全文</button>'+
      '<button class="btn grow" data-act="essay-save" '+(cur.savedId?"disabled":"")+">"+(cur.savedId?"✓ 已保存到历史":"保存本次批改")+"</button>"+
      '<button class="btn line" data-act="essay-grade" '+(busy?"disabled":"")+">↻ 重新批改</button></div>";
  }
  h+='<div class="row" style="margin-top:16px"><button class="btn ghost grow" data-act="essay-history">'+(essayHistOpen?"收起历史作文记录":"📚 历史作文记录（"+hist.length+"）")+"</button></div>";
  if(essayHistOpen){
    if(!hist.length)h+='<p class="muted">还没有保存过的批改。批改完点「保存本次批改」，就会出现在这里。</p>';
    hist.forEach(function(item){
      var r=item.rec, open=essayViewId===item.key;
      h+='<div class="essay-hist"><p><b>'+esc(essayHistLabel(item))+"</b></p>"+
        '<p class="muted small">'+(item.legacy?"旧版批改记录":essayTypeOf(r.type).label)+" · "+
        new Date(r.ts||Date.now()).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})+
        (r.text?" · "+essayWords(r.text)+" 词":"")+"</p>"+
        '<div class="row" style="margin-top:8px"><button class="btn sm ghost" data-act="essay-view" data-key="'+esc(item.key)+'">'+(open?"收起":"查看批改")+"</button>"+
        '<button class="btn sm ghost" data-act="essay-copy-opt" data-key="'+esc(item.key)+'">⧉ 复制修改后全文</button>'+
        (item.legacy?"":'<button class="btn sm ghost" data-act="essay-load" data-key="'+esc(item.key)+'">载入编辑再改</button>')+
        '<button class="btn sm line" data-act="ai-clear" data-key="'+esc(item.key)+'">删除</button></div>';
      if(open){
        if(r.text)h+='<p style="margin-top:10px"><b>原文：</b><br>'+esc(r.text).replace(/\n/g,"<br>")+"</p>";
        h+=essayReportHtml(r.report);
      }
      h+="</div>";
    });
  }
  /* 优秀表达积累（按当前考研类型显示，日常/自由不显示） */
  var W=EXAM_WRITE.filter(function(x){return (essayType==="small"&&x.id==="write-small")||(essayType==="big"&&x.id==="write-big");})[0];
  if(W)h+='<p class="muted" style="margin-top:16px">优秀表达积累（点一下朗读）：</p>'+W.expr.map(function(e){
    return '<button class="line-say" data-act="speak" data-kind="course" data-text="'+esc(e[0])+'"><span class="grow"><span class="en">'+esc(e[0])+'</span><span class="zh">'+esc(e[1])+'</span></span><span class="spk-btn" aria-hidden="true">'+SPK+"</span></button>";
  }).join("");
  return h+"</div>";
}
function essayPayloadFromDraft(){
  return {type:essayType,topic:essayDraft.topic.trim(),req:essayDraft.req.trim(),text:essayDraft.text.trim()};
}
function essayGrade(payload,force){
  var _dv=draftVerOf(me,"essay",payload.type);
  if(aiBusy.essay)return;
  if(!force){ var _dup=recGet("aiRecords","essay:current");
    if(_dup&&_dup.report&&_dup.type===payload.type&&gradeNorm(_dup.topic)===gradeNorm(payload.topic)&&gradeNorm(_dup.req)===gradeNorm(payload.req)&&gradeNorm(_dup.text)===gradeNorm(payload.text)){
      gradeForcePending={kind:"essay",payload:payload}; gradeDupModal("grade-force"); return; } }
  var T=essayTypeOf(payload.type);
  if(payload.text.length<30){ toast("作文太短了，至少写几句完整的话再批改"); return; }
  essayLastPayload=payload; essayLocalMsg="";
  var ctx=aiNewCtx("essay:current","essay");
  delete aiErr.essay; aiBusy.essay=ctx; render();
  var content=essayRules(T,!!payload.topic,essayWords(payload.text))+"\n\n【题目】"+(payload.topic||"（未填写——按规则先批语言、暂不定总分）")+
    "\n【写作要求】"+(payload.req||"（未填写）")+"\n【我的作文】\n"+payload.text;
  aiCall("correct",[{role:"user",content:content}],ctx).then(function(reply){
    if(aiClaim(ctx)&&draftStillSame(ctx.owner,"essay",payload.type,{topic:payload.topic,req:payload.req,text:payload.text},_dv)){ recSet("aiRecords","essay:current",{type:payload.type,topic:payload.topic,req:payload.req,
      text:payload.text,report:reply,optimized:essayOptimizedOf(reply),savedId:"",
      practiceId:"essay:"+uid(),practiceTs:Date.now(),
      score:stScoreOf(reply,essayTypeOf(payload.type).score)||undefined},ctx.owner);
      draftClearIf(ctx.owner,"essay",payload.type,{topic:payload.topic,req:payload.req,text:payload.text}); }
    aiDoneBusy(ctx); render();
    if(ctx.owner===me){ toast("🤖 批改完成，看下方五部分结果");
      setTimeout(function(){ var el=$("essayCard"); if(el)try{el.scrollIntoView({behavior:"smooth",block:"start"});}catch(e){} },60); }
  }).catch(function(e){ aiFail("essay",e,ctx); });
}
function essaySaveCurrent(){
  var cur=recGet("aiRecords","essay:current");
  if(!cur||!cur.report){ toast("先批改一次再保存"); return; }
  if(cur.savedId){ toast("这次批改已经保存过了"); return; }
  /* v38.3 历史键=正式练习 ID：重复点击/双设备同时保存同一篇只落同一键，不生成第二篇；
     旧 current 无 ID 时按内容+报告派生确定性 ID（两端派生一致）。 */
  var id=statFormalId("essay","essay:current",cur);
  if(id.indexOf("essay:")!==0)id="essay:"+statHash(id);
  recSet("aiRecords",id,{type:cur.type,topic:cur.topic||"",req:cur.req||"",text:cur.text||"",
    report:cur.report,optimized:cur.optimized||essayOptimizedOf(cur.report),
    practiceId:id,practiceTs:cur.practiceTs||cur.ts||Date.now(),
    score:stRecordScore(cur,essayTypeOf(cur.type).score)||undefined});
  cur.practiceId=id; cur.savedId=id; recSet("aiRecords","essay:current",cur);
  /* 历史最多留 30 篇，超出的删最旧的，避免同步数据无限变大 */
  var hist=essayHistoryList().filter(function(x){return !x.legacy;});
  if(hist.length>30&&state.aiRecords&&state.aiRecords[me]){
    hist.slice(30).forEach(function(x){ aiDeleteRecord(x.key); }); /* v37.4 超限清理也写墓碑，防旧设备写回 */
    saveSoon();
  }
  essayHistOpen=true; render(); toast("已保存到历史作文记录");
}

/* ----- v36.1 AI 翻译批改（考研类型整合用户提供的英二翻译批改指令） -----
   后端 ai-proxy 不动（action=translate）：批改规则作为首条 user 上下文随请求发送，
   每篇只发一次请求。考研英二英译汉：满分15分、档位评分、按句/意群模拟采分点
   （注明模拟非官方）逐句批改+总分依据+完整修改版+复盘积累；
   日常/长难句/自由主题保留 v36 五部分批改。
   两人同一套批改标准；当前稿存 aiRecords[人]["trans:current"]，
   保存后另存 aiRecords[人]["trans:"+id] 进历史，按人独立、沿用现有同步合并。
   旧预设题批改记录（translate:题目ID）也并入历史列表查看。 */
var TRG_TYPES=[
 {id:"exam",label:"考研英语二英译汉",short:"英二英译汉",
  hint:"满分 15 分：13—15 / 9—12 / 5—8 / 0—4 四档，按句或意群划分模拟采分点（合计 15 分，模拟划分、非官方标准）逐句批改，查词义、主干、修饰、指代、否定与逻辑。",
  focus:""},
 {id:"daily",label:"日常英语句子翻译",short:"日常句子",
  hint:"日常交流句子：重点看意思对不对、中文说得自不自然。",
  focus:"日常句子：重点看意思是否准确、中文是否自然口语化，指出直译腔并给更自然的说法，区分正式与口语；句子短时长难句分析可简写。"},
 {id:"long",label:"英语长难句翻译",short:"长难句",
  hint:"一句话很长、从句套从句时选这个：重点拆主干、理逻辑。",
  focus:"长难句：重点做结构分析——先找主干（主谓宾），再逐层标从句、非谓语、介词短语等修饰成分分别修饰谁，理清逻辑关系（因果/转折/条件/让步等），讲清翻译难点和拆分重组的方法。"},
 {id:"free",label:"自由主题翻译",short:"自由主题",
  hint:"任何英文段落都可以贴进来批改。",
  focus:"自由主题：按准确、完整、流畅批改，兼顾语体是否贴合原文（正式/口语/书面）。"}];
var trgType="exam", trgDraft={src:"",dst:""}, trgDraftFor="";
var trgHistOpen=false, trgViewId="", trgLastPayload=null;
function trgTypeOf(id){ return TRG_TYPES.filter(function(t){return t.id===id;})[0]||TRG_TYPES[0]; }
function trgLoadDraft(){
  if(trgDraftFor===me)return;
  trgDraftFor=me;
  var last=draftLoad(me,"trg","__last");
  var local=last&&last.type?draftLoad(me,"trg",trgTypeOf(last.type).id):null;
  if(local){ trgType=trgTypeOf(last.type).id;
    trgDraft={src:local.src||"",dst:local.dst||""}; return; }
  var cur=recGet("aiRecords","trans:current");
  if(cur){ trgType=trgTypeOf(cur.type).id;
    trgDraft={src:cur.src||"",dst:cur.dst||""}; }
  else trgDraft={src:"",dst:""};
}
function trgDraftPersist(){
  draftSaveSoon(me,"trg",trgType,{src:trgDraft.src,dst:trgDraft.dst});
  draftSaveSoon(me,"trg","__last",{type:trgType});
}
function trgRules(T){
  if(T.id==="exam"){
    return [
    "【翻译批改规则】你是一名考研英语二阅卷老师，批改学生的英译汉，满分15分。学生是两位一起自学的中国学习者：一位考研英语约50分、会做题但日常交流弱；一位高中英语约五六十分。两人用同一套批改标准和难度，不要拆成两套。用简单中文讲解，不默认学生懂语法术语，术语出现时顺带用大白话解释。按照下面的练习评分参考严格客观地评价，不刻意抬分或压分；这是 AI 模拟估分、仅供练习参考，不是官方阅卷结果，没有官方答案时参考译文必须明确标注为 AI 参考译文。",
    "【评分参考（满分15分）】13—15分：很好地完成任务，理解准确，表达通顺清楚，无明显误译、漏译。9—12分：基本完成任务，理解基本准确，表达较通顺，无重大误译、漏译。5—8分：未充分完成任务，理解存在明显偏差，表达欠通顺，有明显误译或漏译。0—4分：大部分内容理解错误或缺失，表达支离破碎，难以传达原意。未作答或译文完全无关时为0分。",
    "【批改原则】1) 根据原文及上下文，按句子或意群划分模拟采分点，依据内容量和重要性分配分值，合计15分；若学生明确指定「5句专项练习，每句3分」，则每句划分3—4个采分点、合计3分。必须注明这是模拟划分，不冒充官方标准。2) 意思准确、信息完整、符合上下文即可得分，不要求与参考译文用词和语序完全一致，允许合理调整语序、拆句和合句，长句要拆分重组符合中文习惯、不逐词硬译。3) 重点检查词义、句子主干、修饰关系、指代、否定和逻辑关系（因果/转折/条件/让步等），专有名词、数字、比较、逻辑连接词要译准；局部误译或漏译按对应采分点评价，不重复扣分，不把局部错误扩大为整句错误。4) 正确但可以优化的表达不直接判错：每处标注【必须修改】或【可选优化】，译得准确自然的明确标记✓可以保留，不要强行修改、不要为显得高级而换说法。5) 同一处提供多个备选译法时，若其中有错，按错误译法评价。6) 本次练习约定：不影响原意的中文错别字按全文累计，每满3个扣0.5分，余下1—2个扣0.25分，没有则不扣；已按误译扣分的错误不再重复计算，总分最低为0分。7) 分值合计必须一致：除上述错别字扣分外，不在逐点评分之外重复扣分。8) 缺少原文或关键上下文、或某处理解不确定时，说明不确定之处并提醒补充，不要编造；参考译文仅供对照，判断以英文原文和上下文为准。",
    "输出严格按下面四个部分的标题和顺序，用 Markdown，不要加开场白、不要用表格、少用 emoji：",
    "## 一、逐句批改（模拟采分点）\n开头先用一句话注明：以下采分点为 AI 模拟划分（合计15分），非官方标准。按原文顺序逐句（或逐意群）编号，每句固定五项：\n1. **英文原句：** ……\n   - 我的译文：……\n   - 采分点及得分：① 对应英文「……」应表达的意思……（X分，得Y分）；② ……（X分，得Y分）；本句得分：Z/该句总分\n   - 问题解释：✓ 准确自然，可以保留。／【必须修改】或【可选优化】+ 具体指出误译、漏译、词义、主干、修饰、指代、否定、逻辑等问题及位置；涉及复杂句时简要拆解结构（主干是什么、修饰成分修饰谁、逻辑关系靠哪个词体现），区分真正错误与可选优化\n   - 修改译文：……（尽量保留学生译对的表达；原译正确时写「无需修改」）",
    "## 二、总分与依据\n- 各句得分汇总：句1 X分 + 句2 X分 + …… = 合计X分（与逐句采分点得分一致）\n- 错别字扣分：全文不影响原意的错别字共N个（逐个列出），按每满3个扣0.5分、余1—2个扣0.25分，扣X分；没有则写扣0分\n- 最终得分：X/15（AI 模拟估分，非官方阅卷）\n- 所属档位与依据：……分档（13—15/9—12/5—8/0—4），结合全文准确性、完整性、通顺程度说明为什么落在这个档位\n- 最影响得分的问题：……",
    "## 三、完整修改版（AI 参考译文）\n（只放修改后的完整中文译文，段落之间空一行，主要修改处用 **加粗** 标出；尽量保留学生正确的表达，准确、完整、自然，不随意增删原文信息）\n【优化说明】必须修改：……；可选优化：……（区分哪些是错误必须改、哪些只是让中文更自然）",
    "## 四、复盘积累\n- 三个主要薄弱点：1) …… 2) …… 3) ……（结合本次具体错误，每个给改进办法）\n- 值得积累的词组或句法（3—5个）：……（选原文里真正出现的，英文表达 + 中文译法 + 含义解释 + 同类句子的翻译方法）\n- 下一次练习建议：……（具体练什么、怎么自查）",
    "以上是批改规则，不用回复这一条，也不要复述规则；直接批改下面这篇翻译。"].join("\n");
  }
  var lines=[
  "【翻译批改规则】你是考研英语翻译阅卷老师兼英语翻译批改老师，学生是两位一起自学的中国学习者：一位考研英语约50分、会做题但日常交流弱；一位高中英语约五六十分。两人用同一套批改标准和难度，不要拆成两套。用简单中文讲解，不默认学生懂语法术语，术语出现时顺带用大白话解释。严格客观；没有官方答案时，参考译文必须明确标注为 AI 参考译文，不要包装成官方答案或真实阅卷结果。",
  "本次翻译类型："+T.label+"。"+T.focus,
  "批改原则：1) 逐句对照检查漏译、错译、词义错误、语法理解错误、搭配错误、逻辑关系错误（因果/转折/条件/否定范围等）、指代错误和语序问题；2) 每处标注【必须修改】或【可选优化】，译得准确自然的句子明确标记✓可以保留，不要强行修改、不要为显得高级而换说法；3) 保留学生译文里正确的部分，优化译文在其基础上改，不另起炉灶；4) 优化译文要准确、完整、中文自然通顺，难度符合学生水平；5) 长难句分析要落到原文具体成分，不要泛泛讲语法。",
  "输出严格按下面五个部分的标题和顺序，用 Markdown，不要加开场白、不要用表格、少用 emoji：",
  "## 一、整体评价\n- 准确性：……（意思对不对，引用译文说明）\n- 完整性：……（有没有漏译信息点，逐个点名）\n- 流畅度：……（中文是否自然通顺、有没有翻译腔）\n- 最影响得分的问题：……",
  "## 二、逐句对照批改\n按原文顺序逐句编号，每句固定五行；原文只有一句时就批这一句，可按意群拆开对照：\n1. **英文原文：** ……\n   - 我的译文：……\n   - 问题：✓ 准确自然，可以保留。／【必须修改】或【可选优化】+ 具体指出错误类型（漏译/错译/词义/语法/搭配/逻辑）和位置\n   - 参考修改：……（原译正确时写「无需修改」）\n   - 中文解释：……（为什么这样改，涉及语法或词义时简要讲清）",
  "## 三、长难句分析\n（原文有长句/复杂句时逐句分析；都是简单句时简要说明主干即可，不要硬凑）\n- 句子主干：……（主语+谓语+宾语/表语，引用英文）\n- 从句与修饰成分：……（每个成分是什么、修饰谁）\n- 逻辑关系：……（因果/转折/条件/让步等，靠哪个词体现）\n- 翻译难点：……（哪里容易译错、应该怎么拆分重组和调整语序）",
  "## 四、完整优化译文（AI 参考译文）\n（只放优化后的完整中文译文，段落之间空一行，主要修改处用 **加粗** 标出；保留原意和学生译对的部分）\n【优化说明】必须修改：……；可选优化：……（区分哪些是错误必须改、哪些只是让中文更自然）",
  "## 五、学习总结\n- 本次三个主要问题：1) …… 2) …… 3) ……（每个给具体改进办法，不要只说多练）\n- 值得记住的五个重点表达：……（英文表达 + 中文译法 + 用法说明，选原文里真正出现的）\n- 三个翻译技巧：……（结合本次原文举例，如先找主干、从句后置、否定转移等）\n- 下一次练习建议：……（具体练什么、怎么自查）",
  "以上是批改规则，不用回复这一条，也不要复述规则；直接批改下面这篇翻译。"];
  return lines.join("\n");
}
/* 从批改结果里抽优化译文（供复制）；抽不到返回空串，界面回退复制全文 */
function trgOptimizedOf(report){
  var s=String(report||"");
  var i=s.indexOf("## 三、完整修改版");
  if(i<0)i=s.indexOf("## 四、完整优化译文");
  if(i<0)i=s.indexOf("完整修改版");
  if(i<0)i=s.indexOf("完整优化译文");
  if(i<0)return "";
  var rest=s.slice(i).replace(/^.*(完整修改版|完整优化译文).*\n/,"");
  var j=rest.indexOf("【优化说明】"), k=rest.indexOf("## 五、"), k2=rest.indexOf("## 四、复盘");
  if(k2>=0&&(k<0||k2<k))k=k2;
  var end=rest.length;
  if(j>=0)end=Math.min(end,j);
  if(k>=0)end=Math.min(end,k);
  return rest.slice(0,end).replace(/\*\*/g,"").trim();
}
function trgHistoryList(){
  var mine=(state.aiRecords&&state.aiRecords[me])||{}, out=[];
  Object.keys(mine).forEach(function(k){
    var r=mine[k]; if(!r||!r.report)return;
    if(k.indexOf("trans:")===0&&k!=="trans:current")out.push({key:k,rec:r});
    else if(k.indexOf("translate:")===0)out.push({key:k,rec:r,legacy:true});
  });
  return out.sort(function(a,b){return (b.rec.ts||0)-(a.rec.ts||0);});
}
function trgHistLabel(item){
  var r=item.rec;
  if(item.legacy){ var T=EXAM_TRANS.filter(function(x){return "translate:"+x.id===item.key;})[0];
    return T?("预设题："+T.en.slice(0,36)+"…"):"旧版翻译批改"; }
  return r.src&&r.src.length>40?r.src.slice(0,40)+"…":(r.src||trgTypeOf(r.type).label);
}
function trgCardHtml(){
  trgLoadDraft();
  var T=trgTypeOf(trgType), cur=recGet("aiRecords","trans:current");
  var busy=!!aiBusy.trg, hist=trgHistoryList();
  var stale=cur&&cur.report&&(String(trgDraft.src).trim()!==String(cur.src||"").trim()||String(trgDraft.dst).trim()!==String(cur.dst||"").trim()||trgType!==cur.type);
  var h='<div class="card" id="trgCard"><h2>🌐 AI 翻译批改</h2>'+
    '<p class="muted">'+(trgType==="exam"
      ?"选类型、贴英文原文、写你的中文译文。考研英语二英译汉满分 15 分（13—15 / 9—12 / 5—8 / 0—4 四档），按句或意群划分模拟采分点（合计 15 分，模拟划分、非官方标准）：逐句批改（原句—我的译文—采分点及得分—问题解释—修改译文）→ 总分与档位依据 → 完整修改版（AI 参考译文）→ 复盘积累。译得对的地方不会强行改，不重复扣分。"
      :"选类型、贴英文原文、写你的中文译文，一次批改给出：整体评价（准确/完整/流畅）→ 逐句对照 → 长难句分析 → 完整优化译文（AI 参考译文）→ 学习总结。译得对的地方不会强行改。")
    +'两人同一套批改标准，练习记录只存你自己那份（'+NAMES[me]+'）。</p>'+
    '<div class="chips" role="tablist" aria-label="翻译类型">'+TRG_TYPES.map(function(t){
      return '<button class="chip sel-chip'+(trgType===t.id?" on":"")+'" data-act="trg-type" data-id="'+t.id+'" aria-pressed="'+(trgType===t.id)+'">'+t.short+"</button>";
    }).join("")+"</div>"+
    '<p class="muted small" style="margin:8px 0 0">'+esc(T.hint)+"</p>"+
    '<div class="row" style="margin-top:10px"><span class="muted small">没原文？用练习句：</span>'+
    EXAM_TRANS.map(function(X,i){
      return '<button class="btn sm ghost" data-act="trg-preset" data-id="'+X.id+'">练习句 '+(i+1)+"</button>";
    }).join("")+"</div>"+
    '<label class="fl" for="trgSrc">英文原文</label>'+
    '<textarea id="trgSrc" maxlength="2000" placeholder="在这里输入或粘贴英文原文…" style="min-height:110px">'+esc(trgDraft.src)+"</textarea>"+ocrBtnsHtml("trgSrc")+
    '<label class="fl" for="trgDst">我的中文译文</label>'+
    '<textarea id="trgDst" maxlength="2000" placeholder="写下你的译文，先自己译完再批改…" style="min-height:110px">'+esc(trgDraft.dst)+"</textarea>"+ocrBtnsHtml("trgDst")+
    '<p class="muted small" style="margin:6px 0 0">原文和译文各上限 2000 字符</p>'+
    '<div class="row" style="margin-top:10px"><button class="btn coral grow" data-act="trg-grade" '+(busy?"disabled":"")+">"+(busy?"🤖 AI 批改中…":(cur&&cur.report?"↻ 重新批改":"🤖 开始批改"))+"</button>"+
    '<button class="btn ghost" data-act="trg-new">练新一篇</button></div>'+
    aiStatusHtml("trg");
  if(cur&&cur.report){
    h+='<h3 style="margin-top:16px">批改结果 <span class="muted small">'+trgTypeOf(cur.type).label+" · "+
      new Date(cur.ts).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})+
      (stale?" · 之后你改过原文或译文，下面批改对应的是上一稿":"")+"</span></h3>"+
      essayReportHtml(cur.report)+
      '<div class="row" style="margin-top:12px"><button class="btn grow" data-act="trg-copy-opt" data-key="trans:current">⧉ 复制优化译文</button>'+
      '<button class="btn grow" data-act="trg-save" '+(cur.savedId?"disabled":"")+">"+(cur.savedId?"✓ 已保存到历史":"保存本次练习")+"</button>"+
      '<button class="btn line" data-act="trg-grade" '+(busy?"disabled":"")+">↻ 重新批改</button></div>";
  }
  h+='<div class="row" style="margin-top:16px"><button class="btn ghost grow" data-act="trg-history">'+(trgHistOpen?"收起历史翻译记录":"📚 历史翻译记录（"+hist.length+"）")+"</button></div>";
  if(trgHistOpen){
    if(!hist.length)h+='<p class="muted">还没有保存过的练习。批改完点「保存本次练习」，就会出现在这里。</p>';
    hist.forEach(function(item){
      var r=item.rec, open=trgViewId===item.key;
      h+='<div class="essay-hist"><p><b>'+esc(trgHistLabel(item))+"</b></p>"+
        '<p class="muted small">'+(item.legacy?"旧版预设题批改":trgTypeOf(r.type).label)+" · "+
        new Date(r.ts||Date.now()).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})+"</p>"+
        '<div class="row" style="margin-top:8px"><button class="btn sm ghost" data-act="trg-view" data-key="'+esc(item.key)+'">'+(open?"收起":"查看批改")+"</button>"+
        '<button class="btn sm ghost" data-act="trg-copy-opt" data-key="'+esc(item.key)+'">⧉ 复制优化译文</button>'+
        (item.legacy?"":'<button class="btn sm ghost" data-act="trg-load" data-key="'+esc(item.key)+'">载入编辑再改</button>')+
        '<button class="btn sm line" data-act="ai-clear" data-key="'+esc(item.key)+'">删除</button></div>';
      if(open){
        if(r.src)h+='<p style="margin-top:10px"><b>英文原文：</b><br>'+esc(r.src).replace(/\n/g,"<br>")+"</p>";
        if(r.dst||r.text)h+='<p><b>我的译文：</b><br>'+esc(r.dst||r.text).replace(/\n/g,"<br>")+"</p>";
        h+=essayReportHtml(r.report);
      }
      h+="</div>";
    });
  }
  return h+"</div>";
}
function trgPayloadFromDraft(){
  return {type:trgType,src:trgDraft.src.trim(),dst:trgDraft.dst.trim()};
}
function trgGrade(payload,force){
  var _dv=draftVerOf(me,"trg",payload.type);
  if(aiBusy.trg)return;
  if(!force){ var _dup=recGet("aiRecords","trans:current");
    if(_dup&&_dup.report&&_dup.type===payload.type&&gradeNorm(_dup.src)===gradeNorm(payload.src)&&gradeNorm(_dup.dst)===gradeNorm(payload.dst)){
      gradeForcePending={kind:"trg",payload:payload}; gradeDupModal("grade-force"); return; } }
  var T=trgTypeOf(payload.type);
  if(payload.src.length<10){ toast("英文原文太短了，至少贴一整句再批改"); return; }
  if(!payload.dst){ toast("先写下你的中文译文再批改"); return; }
  trgLastPayload=payload;
  var ctx=aiNewCtx("trans:current","trg");
  delete aiErr.trg; aiBusy.trg=ctx; render();
  var content=trgRules(T)+"\n\n【英文原文】\n"+payload.src+"\n【我的中文译文】\n"+payload.dst;
  aiCall("translate",[{role:"user",content:content}],ctx).then(function(reply){
    if(aiClaim(ctx)&&draftStillSame(ctx.owner,"trg",payload.type,{src:payload.src,dst:payload.dst},_dv)){ recSet("aiRecords","trans:current",{type:payload.type,src:payload.src,dst:payload.dst,
      report:reply,optimized:trgOptimizedOf(reply),savedId:"",
      practiceId:"trans:"+uid(),practiceTs:Date.now(),
      score:stScoreOf(reply,payload.type==="exam"?15:0)||undefined},ctx.owner);
      draftClearIf(ctx.owner,"trg",payload.type,{src:payload.src,dst:payload.dst}); }
    aiDoneBusy(ctx); render();
    if(ctx.owner===me){ toast("🤖 批改完成，看下方批改结果");
      setTimeout(function(){ var el=$("trgCard"); if(el)try{el.scrollIntoView({behavior:"smooth",block:"start"});}catch(e){} },60); }
  }).catch(function(e){ aiFail("trg",e,ctx); });
}
function trgSaveCurrent(){
  var cur=recGet("aiRecords","trans:current");
  if(!cur||!cur.report){ toast("先批改一次再保存"); return; }
  if(cur.savedId){ toast("这次练习已经保存过了"); return; }
  /* v38.3 历史键=正式练习 ID，重复/双设备保存同一篇不重复计数；旧记录派生确定性 ID。 */
  var id=statFormalId("trans","trans:current",cur);
  if(id.indexOf("trans:")!==0)id="trans:"+statHash(id);
  recSet("aiRecords",id,{type:cur.type,src:cur.src||"",dst:cur.dst||"",
    report:cur.report,optimized:cur.optimized||trgOptimizedOf(cur.report),
    practiceId:id,practiceTs:cur.practiceTs||cur.ts||Date.now(),
    score:stRecordScore(cur,cur.type==="exam"?15:0)||undefined});
  cur.practiceId=id; cur.savedId=id; recSet("aiRecords","trans:current",cur);
  /* 历史最多留 30 篇，超出的删最旧的，避免同步数据无限变大 */
  var hist=trgHistoryList().filter(function(x){return !x.legacy;});
  if(hist.length>30&&state.aiRecords&&state.aiRecords[me]){
    hist.slice(30).forEach(function(x){ aiDeleteRecord(x.key); }); /* v37.4 超限清理也写墓碑，防旧设备写回 */
    saveSoon();
  }
  trgHistOpen=true; render(); toast("已保存到历史翻译记录");
}

document.addEventListener("change",function(e){
  if(!e.target||!e.target.classList)return;
  if(e.target.classList.contains("voice-sel")){
    var accent=e.target.getAttribute("data-accent")==="gb"?"gb":"us"; var _g="female";
    var _v=e.target.value?findVoice(e.target.value):null;
    if(e.target.value&&!femaleOk(_v,accentLang(accent))){ toast("这不是可确认的合格女声，已取消选择"); render(); refreshVoiceSlot(); return; }
    voiceSlots[accent+"-"+_g]=e.target.value||""; storeSet("duo:voiceSlots",JSON.stringify(voiceSlots));
    pickCache.key="";
    render(); refreshVoiceSlot();
    speak("Hello! Let's practice English together.",accent,"course",{gender:_g});
    toast("发音人："+currentVoiceDesc(accent,_g));
  }else if(e.target.classList.contains("role-voice-sel")){
    var role=e.target.getAttribute("data-role")==="B"?"B":"A";
    if(role==="B"){ roleVoiceB=e.target.value||""; storeSet("duo:roleVoiceB",roleVoiceB); }
    else{ roleVoiceA=e.target.value||""; storeSet("duo:roleVoiceA",roleVoiceA); }
    pickCache.key="";
    render();
    speak("Hello! Let's practice English together.",undefined,"course",{role:role});
    toast("角色 "+role+" 发音人："+roleVoiceDesc(role));
  }
});
document.addEventListener("input",function(e){
  if(!e.target||!e.target.id)return;
  if(e.target.id==="vocabSearch"){ vocabSearch=e.target.value; listLimit=20; render(); return; }
  if(e.target.id==="rpInput")rpState.draft=e.target.value;
  if(e.target.id==="aiChatInput")aiDraftChat=e.target.value;
  if(e.target.id==="dictInput")dictQ=e.target.value;
  if(e.target.id.indexOf("examOcr-")===0)examOcrDraft[e.target.id.slice(8)]=e.target.value;
  if(e.target.id==="aiSpeakInput")aiDraftSpeak=e.target.value;
  if(e.target.id.indexOf("write-")===0){ var _wid=e.target.id.slice(6);
    writeDraft[me+":"+_wid]=e.target.value; draftSaveSoon(me,"write",_wid,{text:e.target.value}); }
  if(e.target.id.indexOf("trans-")===0){ var _tid=e.target.id.slice(6);
    transDraft[me+":"+_tid]=e.target.value; draftSaveSoon(me,"trans",_tid,{text:e.target.value}); }
  if(e.target.id==="importText")importTextDraft=e.target.value;
  if(e.target.id==="pasteRaw")pasteRaw=e.target.value;
  if(e.target.id==="pasteEdited")pasteEdited=e.target.value;
  if(e.target.id==="trgSrc"){ trgDraft.src=e.target.value; trgDraftPersist(); }
  if(e.target.id==="trgDst"){ trgDraft.dst=e.target.value; trgDraftPersist(); }
  if(e.target.id==="essayTopic"){ essayDraft.topic=e.target.value; essayDraftPersist(); }
  if(e.target.id==="essayReq"){ essayDraft.req=e.target.value; essayDraftPersist(); }
  if(e.target.id==="essayText"){ essayDraft.text=e.target.value; essayDraftPersist();
    var wc=$("essayWordCount"); if(wc)wc.textContent=essayWords(e.target.value);
    var wh=$("essayWordHint"); if(wh)wh.textContent=essayWordHint(essayTypeOf(essayType),essayWords(e.target.value)); }
  if(e.target.id==="lsDict")lsDraft[LISTEN_SETS[lsState.set].id+"-dict"]=e.target.value;
  if(e.target.id.indexOf("lsFill")===0)lsDraft[LISTEN_SETS[lsState.set].id+"-fill-"+e.target.id.slice(6)]=e.target.value;
});


function weekStats(p,monday){
  var days=0,tasks=0,words=0;
  for(var i=0;i<7;i++){
    var d=addDays(monday,i); if(d>todayStr())break;
    var c=checkinOf(d,p);
    if(c){ if(c.done)days++; tasks+=taskCountOf(p,d); }
    words+=vocabOf(p).filter(function(w){return w.introduced===d;}).length;
  }
  return {days:days,tasks:tasks,words:words};
}

/* ---------- 我的数据仪表盘：两人各一份，记录页顶部切换查看、互相可见 ----------
   数字全部由现有记录推算：已学习 = 单词本里已引入（背过）的词；今日学习&复习 =
   今天背过/复习过的词（todayWords 去重）；累计学习 = 已引入词数；
   错词本 = 当前错词数；日历/连续签到按各自打卡记录。
   学习时长没有历史记录：v22 起页面打开且可见时按分钟累加进同步状态，两人各自记。
   词书名按人固定、不再按词表重叠自动识别：两人词表都有几千词且重叠近千，
   自动匹配会把两人都判成同一本，看起来像共用一个单词本。 */
function bookInfoOf(p){
  return p==="a"
    ? { title:"六级·雅思核心单词本", short:"六级雅思" }
    : { title:"日常交流核心单词本", short:"日常交流" };
}
function personStreak(p){
  var t=todayStr(), d=(checkinOf(t,p)&&checkinOf(t,p).done)?t:addDays(t,-1), n=0;
  while(checkinOf(d,p)&&checkinOf(d,p).done){ n++; d=addDays(d,-1); if(n>3650)break; }
  return n;
}
function studyMinutesOn(p,date){ return (state.studyTime&&state.studyTime[p]&&state.studyTime[p][date])||0; }
function studyMinutesTotal(p){
  var m=(state.studyTime&&state.studyTime[p])||{}, sum=0, t=todayStr();
  Object.keys(m).forEach(function(d){
    if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&d<=t&&isFinite(+m[d])&&+m[d]>0)sum+=+m[d];
  });
  return sum;
}
function dashIcon(kind,color){
  var paths={
    list:'<path d="M4 6.5h13"/><path d="M4 12h9"/><path d="M4 17.5h11"/>',
    chart:'<path d="M4 19.5h16"/><path d="M5.5 15.5 10 10l3.5 3L18.5 7"/>',
    clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    timer:'<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.4 1.6"/><path d="M9.5 3h5"/>'
  };
  return '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="'+color+'" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[kind]+'</svg>';
}
function dashHtml(p,sec){
  var t=todayStr(), monday=mondayOf(t);
  var vocab=vocabOf(p), total=vocab.length;
  var learned=vocab.filter(function(w){ return !!w.introduced; }).length;
  var pct=total?Math.min(100,Math.round(learned/total*100)):0;
  var book=bookInfoOf(p), wrongs=wrongList(p).length, dueWrongs=wrongDueList(p).length;
  var todayList=todayWords(p), todayCount=todayList.length;
  /* 今日拆分与总数同源、互斥计数，保证 新词+单词复习+错词复习 === 总数：
     每个今日词只算一类，优先级 新词（今天首次引入）> 错词复习 > 单词复习（旧词到期复习等）。
     旧口径新词按 introduced、错词复习按来源分别数，旧词复习两边都不算，
     就会出现总数 1、拆分 0+0；同一词又学又复习时还会重复计数。 */
  var introducedMap={};
  vocab.forEach(function(w){ if(w.introduced===t)introducedMap[w.word.trim().toLowerCase()]=1; });
  var todayNew=0, todayVocabReview=0, todayWrongReview=0;
  todayList.forEach(function(w){
    if(introducedMap[w.word.trim().toLowerCase()])todayNew++;
    else if(w.srcs.indexOf("错词复习")>=0)todayWrongReview++;
    else todayVocabReview++;
  });
  var accent=p==="a"?"var(--teal)":"var(--coral)";
  var h="";
  if(sec==="overview"){ /* 正在学习 */
  h+='<div class="card dash-card"><h2>正在学习</h2>'+
     '<div class="dash-book"><div class="dash-cover '+p+'" aria-hidden="true"><span>'+esc(book.short)+'</span>'+
     '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11.5 12 4l8 7.5"/><path d="M6.5 10v9h11v-9"/></svg></div>'+
     '<div class="grow"><div class="bt">'+esc(book.title)+'</div>'+
     '<div class="dash-wrong"><span class="sq" aria-hidden="true"></span>错词本 <b>'+wrongs+'</b>'+(dueWrongs?' · 今日待复习 <b>'+dueWrongs+'</b>':"")+'</div>'+
     (total?"":'<p class="muted small" style="margin:8px 0 0">单词本还是空的，去「单词」页导入词包后这里就有进度了。</p>')+
     '</div></div>'+
     '<div class="dash-bar '+p+'" role="img" aria-label="已学习 '+learned+' / 总词数 '+total+'"><i style="width:'+pct+'%"></i></div>'+
     '<div class="dash-prow"><span>已学习 <b>'+learned+'</b></span><span>'+pct+'%</span><span>总词数 <b>'+total+'</b></span></div></div>';
  /* 概览 */
  h+='<div class="card dash-card"><h2>概览</h2><div class="dash-grid">'+
     '<div class="dash-stat"><div class="lb">'+dashIcon("list","var(--amber)")+'今日学习&amp;复习</div>'+
       '<div class="num">'+todayCount+'<span class="unit">词</span></div>'+
       '<div class="muted small dash-break"><span>新词 '+todayNew+'</span> · <span>单词复习 '+todayVocabReview+'</span> · <span>错词复习 '+todayWrongReview+'</span></div></div>'+
     '<div class="dash-stat"><div class="lb">'+dashIcon("chart","var(--coral)")+'累计学习</div>'+
       '<div class="num">'+learned+'<span class="unit">词</span></div>'+
       '<div class="muted small">已学过的新词</div></div>'+
     '<div class="dash-stat"><div class="lb">'+dashIcon("timer","var(--amber)")+'今日总时长</div>'+
       '<div class="num">'+studyMinutesOn(p,t)+'<span class="unit">分钟</span></div></div>'+
     '<div class="dash-stat"><div class="lb">'+dashIcon("clock","var(--coral)")+'累计时长</div>'+
       '<div class="num">'+studyMinutesTotal(p)+'<span class="unit">分钟</span></div></div>'+
     '</div></div>';
  } if(sec==="calendar"){ /* 日历 */
  var wd=["MON","TUE","WED","THU","FRI","SAT","SUN"];
  h+='<div class="card dash-card"><div class="dash-cal-head"><h2>日历</h2>'+
     '<span class="streak-n">连续签到 <b>'+personStreak(p)+'</b> 天</span></div>'+
     '<div class="dash-week '+p+'">'+[0,1,2,3,4,5,6].map(function(i){
       var d=addDays(monday,i), c=checkinOf(d,p), done=!!(c&&c.done), isToday=d===t;
       var dayNum=+d.slice(8,10);
       return '<div><div class="wd'+(isToday?" now":"")+'">'+wd[i]+'</div>'+
         '<div class="dash-day'+(done?" done":"")+(isToday?" today":"")+(d>t?" future":"")+'"'+
         ' aria-label="'+d+(done?" 已打卡":isToday?" 今天":"")+'">'+(isToday?"今":dayNum)+'</div></div>';
     }).join("")+'</div>'+
     '<p class="muted small" style="margin:12px 0 0">实心 = '+NAMES[p]+' 当天已打卡。学习时长从这一版开始按页面打开时间统计，之前的没有记录、从 0 累积。</p></div>';
  }
  return h;
}
/* ---------- v37 个人学习数据统计与分析 ----------
   全部由现有真实记录在前端计算：不调用 AI、不新增后端请求、不改数据库结构、
   不写入任何新字段。两人按 dataView 分别计算、绝不混合。
   数据来源：checkins（打卡/任务）、studyTime（页面活跃分钟，v22 起）、
   vocab.introduced/box、wrong（错次/阶段/复习时间）、mastery（五级档案）、
   listenRecords / speakRecords / examRecords / aiRecords / course.answers。
   每类记录只保留最近一次作答（按 ts 合并），所以「练习次数」= 有记录的条目数，
   趋势按每条记录的最近时间分布；没有真实数据的指标显示「暂无数据」，不虚构。 */
var statsRange=30; /* 趋势时间范围（天），0=全部；只存内存 */
function stTsDate(ts){ return ts>0?dateStrOfTs(ts):""; }
function stFmtTs(ts){ return ts>0?fmtDateShort(dateStrOfTs(ts)):"暂无"; }
function stPct(a,b){ return b>0?Math.round(a/b*100):null; }
/* v38.5 统计统一口径：未来日期（时钟/旧数据异常）一律不计入任何统计，
   六能力、趋势、薄弱点共用同一过滤；无真实数据仍显示暂无数据。 */
function stValidDate(d){
  if(typeof d!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d)||d>todayStr())return false;
  var p=d.split("-"), dt=new Date(Date.UTC(+p[0],+p[1]-1,+p[2]));
  return dt.getUTCFullYear()===+p[0]&&dt.getUTCMonth()===+p[1]-1&&dt.getUTCDate()===+p[2];
}
function stValidTs(ts){ return isFinite(+ts)&&+ts>0&&dateStrOfTs(+ts)<=todayStr(); }
function stCheckinDates(p){
  return Object.keys(state.checkins||{}).filter(function(d){
    return stValidDate(d)&&checkinOf(d,p);
  }).sort();
}
function stEarliestDate(p){
  var out="", t=todayStr();
  function consider(d){ if(stValidDate(d)&&(!out||d<out))out=d; }
  function considerTs(ts){ if(stValidTs(ts))consider(dateStrOfTs(+ts)); }
  stCheckinDates(p).forEach(consider);
  Object.keys((state.studyTime&&state.studyTime[p])||{}).forEach(consider);
  vocabOf(p).forEach(function(w){ consider(w.introduced); });
  wrongList(p).forEach(function(w){ considerTs(w.lastWrong); considerTs(w.lastReview); });
  ["listenRecords","speakRecords","examRecords","aiRecords"].forEach(function(f){
    var recs=(state[f]&&state[f][p])||{};
    Object.keys(recs).forEach(function(k){
      var r=recs[k]||{}; considerTs(r.practiceTs||r.ts); considerTs(r.summaryTs);
    });
  });
  Object.keys(state.course||{}).forEach(function(key){
    var prog=state.course[key]&&state.course[key][p];
    if(!prog||!prog.answers)return;
    Object.keys(prog.answers).forEach(function(k){ considerTs((prog.answers[k]||{}).ts); });
  });
  return out||t;
}
function stNewWordsBetween(p,start,end){
  var t=todayStr(); if(end>t)end=t;
  if(!stValidDate(start)||start>end)return 0;
  return vocabOf(p).filter(function(w){
    return w.introduced&&w.introduced>=start&&w.introduced<=end;
  }).length;
}
/* v38.3 统计三件套：正式练习稳定 ID + 结构化分数优先 + 历史文本兼容解析。
   - 新记录写入 practiceId（一次正式提交一个 ID），current 与保存到历史共用同一 ID；
   - 旧记录无 ID 时按 类型/题目/正文/报告 的稳定哈希派生键，只用于统计去重，
     不删除、不改写历史数据本身；内容与报告都相同的重复保存合并为一篇，
     正文或报告不同的正式提交派生键不同，分别计数；
   - 预设题以 题目ID+提交文本 为键：同一稿的本地评分/保存自查与 AI 批改合并，
     改稿后是新的正式提交。两人数据本就分开存，ID 只在各自名下比较。 */
function statNormText(t){ return String(t||"").trim().replace(/\s+/g," "); }
function statHash(str){
  var a=2166136261,b=5381,i,c;
  str=String(str||"");
  for(i=0;i<str.length;i++){ c=str.charCodeAt(i);
    a^=c; a=Math.imul(a,16777619);
    b=((b<<5)+b+c)|0;
  }
  return (a>>>0).toString(36)+"-"+(b>>>0).toString(36);
}
function statFormalId(kind,key,rec){
  rec=rec||{};
  if(typeof rec.practiceId==="string"&&rec.practiceId)
    return rec.practiceId.indexOf(kind+":")===0?rec.practiceId:(kind+":"+statHash(rec.practiceId));
  if(/:current$/.test(key||"")&&typeof rec.savedId==="string"&&rec.savedId)return rec.savedId;
  if(kind==="essay"){
    if((key||"").indexOf("correct:")===0)
      return "essay:preset:"+key.slice(8)+":"+statHash(statNormText(rec.text));
    return "essay:legacy:"+statHash([rec.type||"",statNormText(rec.topic),
      statNormText(rec.req),statNormText(rec.text),statNormText(rec.report)].join("\u0001"));
  }
  if((key||"").indexOf("translate:")===0)
    return "trans:preset:"+key.slice(10)+":"+statHash(statNormText(rec.text||rec.dst));
  return "trans:legacy:"+statHash([rec.type||"",statNormText(rec.src),
    statNormText(rec.dst||rec.text),statNormText(rec.report)].join("\u0001"));
}
function stValidScore(got,full){
  got=parseFloat(got); full=parseFloat(full);
  if(!isFinite(got)||!isFinite(full)||!(full>0)||full>1000||got<0||got>full)return null;
  return {got:got,full:full,pct:Math.round(got/full*100)}; /* 不同满分统一换算得分率再平均 */
}
/* 从批改报告里抽总分。v38.3 修复 B7：考研翻译报告写「最终得分：9/15」，
   旧正则只认「总分 X/Y」或「X/15 分」，所以永远抽不到。
   优先级：最终得分 > 总分 > 行首得分/评分 > X/(10|15|100)分；
   同类取最后一次（报告后文的结论优先于前文引用旧分）；
   采分点/本句得分/档位区间/扣分行不算总分；无分母时只用调用方给的满分提示，
   没有提示就不猜满分。抽不到返回 null，统计显示暂无数据，绝不编造。 */
function stScoreOf(report,fullHint){
  var s=String(report||"").replace(/\*\*/g,"").replace(/／/g,"/");
  if(/暂不定分|暂不评分/.test(s))return null; /* v38.5 缺题目暂不定分，报告别处数字不算总分 */
  function lastOf(re){
    var m,found=null;
    while((m=re.exec(s))!==null){
      var lineStart=s.lastIndexOf("\n",m.index)+1;
      var lineEnd=s.indexOf("\n",m.index); if(lineEnd<0)lineEnd=s.length;
      var line=s.slice(lineStart,lineEnd);
      /* v38.5 显式总分行常同行写所属档位，不能整行排除；档位区间本身无「总分」前缀不会误抽 */
      if(/采分点|本句得分|各句得分|错别字扣分|模拟侧重|暂不定分/.test(line))continue;
      var sc=stValidScore(m[1],m[2]!==undefined?m[2]:fullHint);
      if(sc)found=sc;
    }
    return found;
  }
  return lastOf(/最终(?:得分|总分)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?)\s*分?|分)/g)
      || lastOf(/总分(?:（[^）]*）|\([^)]*\))?\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?)\s*分?|分)/g)
      || lastOf(/(?:^|\n)\s*[-•]?\s*(?:得分|评分)\s*[:：]\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?)\s*分?|分)/g)
      || lastOf(/(\d+(?:\.\d+)?)\s*\/\s*(15|10|100)\s*分/g);
}
/* 优先读结构化分数（新记录 score:{got,full,pct}，旧本地评分 score:数字+题目满分），
   没有结构化分数的历史记录才解析文本报告。 */
function stRecordScore(rec,fullHint){
  rec=rec||{};
  if(rec.score&&typeof rec.score==="object"){
    var sc=stValidScore(rec.score.got,rec.score.full);
    if(sc)return sc;
  }
  if(typeof rec.score==="number"){
    var sc2=stValidScore(rec.score,rec.full||rec.scoreFull||rec.maxScore||fullHint);
    if(sc2)return sc2;
  }
  if(rec.scoreGot!==undefined){
    var sc3=stValidScore(rec.scoreGot,rec.scoreFull||fullHint);
    if(sc3)return sc3;
  }
  return stScoreOf(rec.report,fullHint);
}
/* 课程答题记录（按课次）：返回 {quiz:[{ok,ts}],listening:[...],grammarQuiz:[...],lessonsDone:{kind:n}} */
function stCourseAnswers(p){
  var out={quiz:[],listening:[],grammarQuiz:[]}, doneSets={quiz:0,listening:0,grammarQuiz:0};
  Object.keys(state.course||{}).forEach(function(key){
    var m=key.match(/^w(\d+)d(\d+)$/); if(!m)return;
    /* v40.70 旧18节源键已迁移到新位置，统计只算新键避免重复/错位 */
    if(state.course84&&["w0d3","w0d4","w0d5","w0d6","w1d1","w2d1","w3d1","w4d1","w5d1","w7d1","w8d1","w9d1","w10d1","w11d1"].indexOf(key)>=0)return;
    var prog=state.course[key]&&state.course[key][p];
    if(!prog||!prog.answers||!Object.keys(prog.answers).length)return;
    var lesson;
    try{ lesson=enrichLesson(+m[1],+m[2]); }catch(e){ return; }
    /* v38.5 存储键为 quiz/listen/grammar（quizHtml 写入），统计字段名为
       quiz/listening/grammarQuiz，此前直接用字段名查键导致课程听力/语法恒为 0 */
    [["quiz","quiz"],["listening","listen"],["grammarQuiz","grammar"]].forEach(function(pair){
      var kind=pair[0], storeKind=pair[1];
      var qs=lesson[kind]||[], answered=0;
      qs.forEach(function(q,qi){
        var a=prog.answers[storeKind+"-"+qi];
        if(a&&a.v!==undefined&&(!a.ts||stValidTs(a.ts))){ answered++; out[kind].push({ok:a.v===q.answer,ts:a.ts||0}); }
      });
      if(qs.length&&answered>=qs.length)doneSets[kind]++;
    });
  });
  out.doneSets=doneSets;
  return out;
}
function stWeeklyCounts(events){
  /* 近 8 周（本周一往前）每周事件数，events 为 ts 数组 */
  var monday=mondayOf(todayStr()), out=[];
  for(var i=7;i>=0;i--){
    var start=addDays(monday,-7*i), end=addDays(start,6);
    var capEnd=end>todayStr()?todayStr():end;
    out.push({label:fmtDateShort(start),val:events.filter(function(ts){
      var d=stTsDate(ts); return d>=start&&d<=capEnd;
    }).length});
  }
  return out;
}
function stMiniBars(p,weekly,unit){
  var max=0; weekly.forEach(function(w){ if(w.val>max)max=w.val; });
  if(!max)return '<p class="st-empty">近 8 周暂无新练习记录。</p>';
  return '<div class="st-mini'+(p==="b"?" b":"")+'" role="img" aria-label="近 8 周每周练习量：'+
    weekly.map(function(w){return w.label+" "+w.val+unit;}).join("，")+'">'+
    weekly.map(function(w){
      return '<i class="'+(w.val?"":"zero")+'" style="height:'+Math.max(6,Math.round(w.val/max*100))+'%" title="'+w.label+'这一周 '+w.val+unit+'"></i>';
    }).join("")+"</div>"+
    '<p class="muted small" style="margin:4px 0 0">近 8 周每周练习量（'+unit+'），最高一周 '+max+unit+'。</p>';
}
/* 六项能力：练习/完成/最近/正确率或评分/趋势，全部来自真实记录 */
function stAbilities(p){
  var course=stCourseAnswers(p), out=[];
  /* 单词 */
  var vocab=vocabOf(p), learned=vocab.filter(function(w){return stValidDate(w.introduced);});
  var mastered=learned.filter(function(w){return masteryOf(p,w)>=3;}).length;
  var wordEvents=learned.map(function(w){return Date.parse(w.introduced+"T12:00:00");});
  var wordLast=wordEvents.length?Math.max.apply(null,wordEvents):0;
  wrongList(p).forEach(function(w){ if(stValidTs(w.lastReview)&&w.lastReview>wordLast)wordLast=w.lastReview; });
  Object.keys((state.mastery&&state.mastery[p])||{}).forEach(function(k){
    var ts=(state.mastery[p][k]||{}).ts||0; if(stValidTs(ts)&&ts>wordLast)wordLast=ts;
  });
  out.push({key:"vocab",label:"单词",unit:"词",practice:learned.length,practiceLabel:"累计学习",
    done:mastered,doneLabel:"已掌握（掌握级≥3）",last:wordLast,
    rate:learned.length?("掌握率 "+stPct(mastered,learned.length)+"%（已掌握/已学习）"):"",
    events:wordEvents,note:"没有逐题作答流水，正确率不单独统计，用掌握率代替。"});
  /* 听力：独立听力（填空/听写/理解）+ 课程听力题 */
  var lr=(state.listenRecords&&state.listenRecords[p])||{};
  var lAns=0,lOk=0,lLast=0,lEvents=[],dictScores=[],setsDone=0;
  LISTEN_SETS.forEach(function(set){
    var total=set.blanks.length+1+set.quiz.length, answered=0;
    set.blanks.forEach(function(b,i){
      var r=lr[set.id+"-fill-"+i]; if(!r||(r.ts&&!stValidTs(r.ts)))return;
      answered++; lAns++; if(r.ok)lOk++; if(r.ts)lEvents.push(r.ts); if((r.ts||0)>lLast)lLast=r.ts;
    });
    var d=lr[set.id+"-dict"];
    if(d&&(!d.ts||stValidTs(d.ts))){ answered++;
      if(typeof d.score==="number"&&isFinite(d.score))dictScores.push(Math.max(0,Math.min(100,d.score)));
      if(d.ts)lEvents.push(d.ts); if((d.ts||0)>lLast)lLast=d.ts; }
    set.quiz.forEach(function(q,i){
      var r=lr[set.id+"-quiz-"+i]; if(!r||r.v===undefined||(r.ts&&!stValidTs(r.ts)))return;
      answered++; lAns++; if(r.v===q.answer)lOk++; if(r.ts)lEvents.push(r.ts); if((r.ts||0)>lLast)lLast=r.ts;
    });
    if(answered>=total)setsDone++;
  });
  course.listening.forEach(function(a){
    lAns++; if(a.ok)lOk++; if(a.ts)lEvents.push(a.ts); if(a.ts>lLast)lLast=a.ts;
  });
  var dictAvg=dictScores.length?Math.round(dictScores.reduce(function(s,x){return s+x;},0)/dictScores.length):null;
  out.push({key:"listen",label:"听力",unit:"题",practice:lAns+dictScores.length,practiceLabel:"累计作答",
    done:setsDone+course.doneSets.listening,doneLabel:"做完的组数",last:lLast,
    rate:lAns?("正确率 "+stPct(lOk,lAns)+"%（填空/理解/课程听力 "+lOk+"/"+lAns+"）"):"",
    events:lEvents,note:dictAvg!==null?("听写平均得分 "+dictAvg+"%（"+dictScores.length+" 次）。"):""});
  /* 口语：AI 自由对话 + 本地规则版。v38.3 按正式练习 ID 去重：
     AI 记录是 AI 练习的唯一统计来源，speakRecords.ai 只是镜像/伙伴状态不再加一次；
     镜像里保留的本地练习（localPracticeId 或旧 log）仍算那一次本地练习。
     隐藏开场消息和 AI 回复不算开口；只有真正开口（非 hidden 用户消息）
     或已生成总结的 AI 练习才计一次，消息条数不增加练习次数。 */
  var ai=(state.aiRecords&&state.aiRecords[p])||{}, sp=(state.speakRecords&&state.speakRecords[p])||{};
  var speakMap={}, sDone=0,sLast=0,fbTotal=0,fbOk=0,turns=0;
  function speakAdd(id,ts,done){
    if(!id)return;
    var cur=speakMap[id];
    if(!cur){ speakMap[id]={ts:ts||0,done:!!done}; return; }
    if(ts&&(!cur.ts||ts<cur.ts))cur.ts=ts;
    if(done)cur.done=true;
  }
  Object.keys(ai).forEach(function(k){
    if(k.indexOf("speak:")!==0)return;
    var r=ai[k]||{}, log=Array.isArray(r.log)?r.log:[];
    if(r.ts&&!stValidTs(r.ts)&&!stValidTs(r.practiceTs))return;
    var mine=log.filter(function(m){return m&&m.role==="user"&&!m.hidden;}).length;
    if(!mine&&!r.summary)return; /* 只有隐藏开场/AI 回复：还没正式练习 */
    speakAdd(r.practiceId||("speak:"+k.slice(6)+":ai:legacy"),
      r.practiceTs||r.summaryTs||r.ts||0,!!r.summary);
    turns+=mine;
    if(stValidTs(r.ts)&&r.ts>sLast)sLast=r.ts;
    /* v38.5 反馈只统计紧跟学生真实发言的那一轮；说对须以 ✓ 开头且无错误标记，
       避免开场反馈、引用中的 ✓ 把正确率算高。分母=有反馈的轮数。 */
    var awaiting=false;
    log.forEach(function(m){
      if(!m)return;
      if(m.role==="user"&&!m.hidden){ awaiting=true; return; }
      if(m.role!=="assistant"||!awaiting)return;
      awaiting=false;
      var fb=aiSpeakParts(m.content||"").feedback.trim();
      if(!fb)return;
      fbTotal++;
      if(/^✓/.test(fb)&&!/语法错误|拼写错误|表达不自然|✗|✕/.test(fb))fbOk++;
    });
  });
  Object.keys(sp).forEach(function(k){
    var r=sp[k]||{}, log=Array.isArray(r.log)?r.log:[];
    if(r.ts&&!stValidTs(r.ts)&&!stValidTs(r.localTs)&&!stValidTs(r.practiceTs))return;
    var localMine=log.some(function(m){return m&&(m.who==="me"||(m.role==="user"&&!m.hidden));});
    if(r.ai){
      /* AI 镜像本身不计数；只恢复其中保留的本地正式练习（旧数据靠 log 判断） */
      if(r.localPracticeId||localMine)
        speakAdd(r.localPracticeId||("speak:"+k+":local:legacy"),r.localTs||r.practiceTs||r.ts||0,false);
      return;
    }
    if(!localMine)return;
    speakAdd(r.practiceId||("speak:"+k+":local:legacy"),r.practiceTs||r.ts||0,false);
    if(stValidTs(r.ts)&&r.ts>sLast)sLast=r.ts;
  });
  var speakEntries=Object.keys(speakMap).map(function(id){return speakMap[id];});
  sDone=speakEntries.filter(function(x){return x.done;}).length;
  var sEvents=speakEntries.map(function(x){return x.ts;}).filter(function(ts){return ts>0;});
  out.push({key:"speak",label:"口语",unit:"次",practice:speakEntries.length,practiceLabel:"场景练习",
    done:sDone,doneLabel:"AI 练习已生成总结",last:sLast,
    rate:fbTotal?("说对比例 "+stPct(fbOk,fbTotal)+"%（有反馈的 "+fbTotal+" 轮中说对 "+fbOk+" 轮）"):"",
    events:sEvents,note:turns?("AI 对话累计开口 "+turns+" 轮。"):""});
  /* 阅读：考研阅读题 + 课程小测 */
  var er=(state.examRecords&&state.examRecords[p])||{};
  var rAns=0,rOk=0,rLast=0,rEvents=[],rDone=course.doneSets.quiz;
  var readAnswered=0;
  EXAM_READING.quiz.forEach(function(q,i){
    var r=er[EXAM_READING.id+"-"+i]; if(!r||r.v===undefined||(r.ts&&!stValidTs(r.ts)))return;
    readAnswered++; rAns++; if(r.v===q.answer)rOk++;
    if(r.ts){rEvents.push(r.ts); if(r.ts>rLast)rLast=r.ts;}
  });
  if(EXAM_READING.quiz.length&&readAnswered>=EXAM_READING.quiz.length)rDone++;
  course.quiz.forEach(function(a){
    rAns++; if(a.ok)rOk++; if(a.ts)rEvents.push(a.ts); if(a.ts>rLast)rLast=a.ts;
  });
  out.push({key:"read",label:"阅读",unit:"题",practice:rAns,practiceLabel:"累计作答",
    done:rDone,doneLabel:"做完的组数",last:rLast,
    rate:rAns?("正确率 "+stPct(rOk,rAns)+"%（"+rOk+"/"+rAns+"）"):"",
    events:rEvents,note:"含考研阅读题与课程小测。"});
  /* 作文 / 翻译：v38.3 按正式练习 ID 去重后计数。
     current 与已保存历史共用 practiceId/savedId，只算一篇；旧数据用派生键合并
     内容+报告相同的重复保存。预设题同一稿的本地评分/保存自查与 AI 批改合并，
     改稿或不同篇分别计数；未提交草稿（无报告、无本地评分的作文稿）不算正式练习。
     分数优先结构化 score，历史文本报告走兼容解析，抽不到显示暂无数据。 */
  function reportAbility(key,label,prefixes,examItems,doneLabel){
    var map={};
    function fullHintOf(k,r){
      if(key==="essay"){
        if(k.indexOf("correct:")===0){
          var W=EXAM_WRITE.filter(function(w){return "correct:"+w.id===k;})[0];
          return W?W.score:0;
        }
        return essayTypeOf(r&&r.type).score;
      }
      if(k.indexOf("translate:")===0)return 15;
      return r&&r.type==="exam"?15:0;
    }
    function addFormal(id,k,r,score,priority,saved,hasReport){
      if(!id)return;
      var ts=(r&&(r.practiceTs||r.ts))||0;
      var cur=map[id];
      if(!cur){
        map[id]={id:id,key:k,rec:r,score:score||null,priority:priority||0,
          ts:ts,last:(r&&r.ts)||ts,saved:!!saved,hasReport:!!hasReport};
        return;
      }
      if(ts&&(!cur.ts||ts<cur.ts))cur.ts=ts; /* 事件时间取正式提交时间，不取保存时间 */
      if(r&&(r.ts||0)>cur.last)cur.last=r.ts;
      if(saved)cur.saved=true;
      if(hasReport&&!cur.hasReport){ cur.hasReport=true; cur.key=k; cur.rec=r; }
      if(score&&(!cur.score||(priority||0)>cur.priority)){
        cur.score=score; cur.priority=priority||0;
        if(hasReport){ cur.key=k; cur.rec=r; }
      }
    }
    Object.keys(ai).forEach(function(k){
      var hit=prefixes.some(function(pre){return k.indexOf(pre)===0;});
      if(!hit)return;
      var r=ai[k]||{}; if(!r.report)return; /* AI 回复本身不是练习，无报告不计数 */
      if((r.practiceTs||r.ts)&&!stValidTs(r.practiceTs||r.ts))return;
      var fid=statFormalId(key,k,r);
      /* 旧 current 只有 savedId 指向随机历史键时，跟随那条历史的派生 ID，
         才能与双设备重复保存出的另一条历史合并为一篇。 */
      if(/:current$/.test(k)&&r.savedId&&ai[r.savedId]&&ai[r.savedId].report)
        fid=statFormalId(key,r.savedId,ai[r.savedId]);
      addFormal(fid,k,r,stRecordScore(r,fullHintOf(k,r)),2,
        k.indexOf(":current")<0||!!r.savedId,true);
    });
    examItems.forEach(function(item){
      var r=er[item.id];
      if(!r||!r.text||!String(r.text).trim())return;
      if((r.practiceTs||r.ts)&&!stValidTs(r.practiceTs||r.ts))return;
      /* 作文预设只有本地评分后才写 examRecords：有结构化/文本分数才算正式提交；
         翻译预设的 examRecords 是「保存译文并自查」的提交记录。纯草稿不计数。 */
      var score=stRecordScore(r,item.full||0);
      if(key==="essay"&&!score&&!r.report)return;
      addFormal(statFormalId(key,(key==="essay"?"correct:":"translate:")+item.id,r),
        item.id,r,score,1,false,false); /* reports 列表只放 AI 批改报告，供薄弱点分析 */
    });
    var entries=Object.keys(map).map(function(id){return map[id];});
    var reports=entries.filter(function(x){return x.hasReport;})
      .map(function(x){return {key:x.key,rec:x.rec,score:x.score,id:x.id,ts:x.ts};});
    var scored=entries.filter(function(x){return x.score;});
    var avg=scored.length?Math.round(scored.reduce(function(sum,x){return sum+x.score.pct;},0)/scored.length):null;
    var latest=scored.slice().sort(function(a,b){return (b.ts||0)-(a.ts||0);})[0];
    var last=entries.reduce(function(mx,x){return Math.max(mx,x.last||0);},0);
    return {key:key,label:label,unit:"篇",practice:entries.length,
      practiceLabel:"批改/练习",
      done:entries.filter(function(x){return x.saved;}).length,doneLabel:doneLabel,last:last,
      rate:avg!==null?("平均得分率 "+avg+"%（"+scored.length+" 篇有评分"+
        (latest?"，最近一篇 "+latest.score.got+"/"+latest.score.full:"")+"）"):"",
      events:entries.map(function(x){return x.ts;}).filter(function(ts){return ts>0;}),
      reports:reports,
      note:entries.length&&!scored.length?"暂无可靠评分数据，不编造分数。":""};
  }
  out.push(reportAbility("essay","作文",["essay:","correct:"],
    EXAM_WRITE.map(function(w){return {id:w.id,full:w.score};}),"已保存到历史"));
  out.push(reportAbility("trans","翻译",["trans:","translate:"],
    EXAM_TRANS.map(function(t){return {id:t.id,full:15};}),"已保存到历史"));
  return out;
}
/* 趋势分桶：≤31 天按天，≤210 天按周，更长按 30 天 */
function stBuckets(p,range){
  var t=todayStr(), start;
  if(range>0)start=addDays(t,-(range-1));
  else start=stEarliestDate(p)||t;
  if(start>t)start=t;
  var span=diffDays(t,start)+1;
  /* v38.5 桶数封顶靠放大桶宽实现，不再截掉最近数据（旧版全部时间超 40 桶丢尾） */
  var size=span<=31?1:(span<=210?7:Math.max(30,Math.ceil(span/40)));
  var out=[], d=start;
  while(d<=t&&out.length<40){
    var end=addDays(d,size-1); if(end>t)end=t;
    var minutes=0,tasks=0,days=0;
    for(var x=d;x<=end;x=addDays(x,1)){
      minutes+=studyMinutesOn(p,x);
      tasks+=taskCountOf(p,x);
      var c=checkinOf(x,p); if(c&&c.done)days++;
    }
    out.push({start:d,end:end,minutes:minutes,tasks:tasks,days:days,
      newWords:stNewWordsBetween(p,d,end),
      label:size===1?fmtDateShort(d):(fmtDateShort(d)+"起")});
    d=addDays(end,1);
  }
  return {buckets:out,size:size,start:start};
}
function stBarChart(p,buckets,field,unit,title){
  var max=0; buckets.forEach(function(b){ if(b[field]>max)max=b[field]; });
  var showVal=buckets.length<=14;
  var h='<h3 style="margin:16px 0 0">'+title+(max?' <span class="muted small">最高 '+max+unit+"</span>":"")+"</h3>";
  if(!max)return h+'<p class="st-empty">这段时间暂无数据。</p>';
  h+='<div class="st-bars'+(p==="b"?" b":"")+'" role="img" aria-label="'+title+"："+
    buckets.map(function(b){return b.label+" "+b[field]+unit;}).join("，")+'">'+
    buckets.map(function(b){
      return '<div class="st-bar'+(b[field]?"":" zero")+'" title="'+b.label+" "+b[field]+unit+'">'+
        (showVal?'<span class="v">'+b[field]+"</span>":"")+
        '<i style="height:'+Math.max(2,Math.round(b[field]/max*88))+'%"></i></div>';
    }).join("")+"</div>";
  var mid=buckets[Math.floor(buckets.length/2)];
  h+='<div class="st-axis"><span>'+buckets[0].label+"</span>"+
    (buckets.length>2?"<span>"+mid.label+"</span>":"")+
    "<span>"+buckets[buckets.length-1].label+"</span></div>";
  return h;
}
function stWeaknessHtml(p,abilities){
  var h='<div class="card dash-card st-weak"><h2>薄弱点分析</h2>'+
    '<p class="muted small" style="margin:4px 0 0">只根据 '+NAMES[p]+' 自己的真实练习记录；数据不够的项目会明确写数据不足，不猜测。</p>';
  /* 反复出错的单词 */
  var wrongs=wrongList(p).slice().sort(function(a,b){
    return (b.count||0)-(a.count||0)||(b.lastWrong||0)-(a.lastWrong||0);
  });
  h+="<h3>反复出错的单词</h3>";
  if(!wrongs.length)h+='<p class="st-empty">错词本是空的，暂无反复出错的单词。</p>';
  else{
    var repeat=wrongs.filter(function(w){return (w.count||0)>=2;});
    if(!repeat.length)h+='<p class="st-empty">还没有错过 2 次以上的词，下面是当前错词（各错 1 次）：</p>';
    h+='<div class="st-tags">'+wrongs.slice(0,8).map(function(w){
      return '<span class="st-tag"><b>'+esc(w.word)+"</b> 错 "+(w.count||0)+" 次 · "+wrongStageLabel(w)+"</span>";
    }).join("")+"</div>";
  }
  /* 经常出错的语法知识点 */
  var course=stCourseAnswers(p), er=(state.examRecords&&state.examRecords[p])||{};
  var gAns=0,gTopics=[];
  EXAM_GRAMMAR.forEach(function(g){
    var ans=0,wrong=0;
    g.quiz.forEach(function(q,i){
      var r=er[g.id+"-"+i]; if(!r||r.v===undefined||(r.ts&&!stValidTs(r.ts)))return;
      ans++; if(r.v!==q.answer)wrong++;
    });
    gAns+=ans;
    if(wrong>0)gTopics.push({title:g.title,wrong:wrong,ans:ans});
  });
  var longAns=0,longWrong=0;
  EXAM_LONG.forEach(function(g){
    g.quiz.forEach(function(q,i){
      var r=er[g.id+"-"+i]; if(!r||r.v===undefined||(r.ts&&!stValidTs(r.ts)))return;
      longAns++; if(r.v!==q.answer)longWrong++;
    });
  });
  var cgAns=course.grammarQuiz.length,
      cgWrong=course.grammarQuiz.filter(function(a){return !a.ok;}).length;
  h+="<h3>经常出错的语法知识点</h3>";
  if(gAns+longAns+cgAns<4){
    h+='<p class="st-empty">数据不足：语法类题目一共只答了 '+(gAns+longAns+cgAns)+' 题（考研语法/长难句/课程语法），答满 4 题后这里才会分析。</p>';
  }else if(!gTopics.length&&!longWrong&&!cgWrong){
    h+='<p class="st-empty">已答的 '+(gAns+longAns+cgAns)+' 道语法题全对，暂无明显薄弱知识点。</p>';
  }else{
    gTopics.sort(function(a,b){return b.wrong-a.wrong;});
    h+='<div class="st-tags">'+gTopics.map(function(x){
      return '<span class="st-tag"><b>'+esc(x.title)+"</b> 错 "+x.wrong+"/"+x.ans+" 题</span>";
    }).join("")+
    (longWrong?'<span class="st-tag"><b>长难句</b> 错 '+longWrong+"/"+longAns+" 题</span>":"")+
    (cgWrong?'<span class="st-tag"><b>课程语法练习</b> 错 '+cgWrong+"/"+cgAns+" 题</span>":"")+
    "</div>";
  }
  /* 听力薄弱环节 */
  var lr=(state.listenRecords&&state.listenRecords[p])||{};
  var parts={fill:{ans:0,ok:0,label:"听力填空"},quiz:{ans:0,ok:0,label:"理解测试"},
             course:{ans:0,ok:0,label:"课程听力题"}};
  var dictScores=[], setStats=[];
  LISTEN_SETS.forEach(function(set){
    var sAns=0,sOk=0;
    set.blanks.forEach(function(b,i){
      var r=lr[set.id+"-fill-"+i]; if(!r||(r.ts&&!stValidTs(r.ts)))return;
      parts.fill.ans++; sAns++; if(r.ok){parts.fill.ok++; sOk++;}
    });
    var d=lr[set.id+"-dict"];
    if(d&&(!d.ts||stValidTs(d.ts))&&typeof d.score==="number"&&isFinite(d.score))
      dictScores.push(Math.max(0,Math.min(100,d.score)));
    set.quiz.forEach(function(q,i){
      var r=lr[set.id+"-quiz-"+i]; if(!r||r.v===undefined||(r.ts&&!stValidTs(r.ts)))return;
      parts.quiz.ans++; sAns++; if(r.v===q.answer){parts.quiz.ok++; sOk++;}
    });
    if(sAns)setStats.push({title:set.title,ans:sAns,ok:sOk,pct:stPct(sOk,sAns)});
  });
  course.listening.forEach(function(a){ parts.course.ans++; if(a.ok)parts.course.ok++; });
  var lTotal=parts.fill.ans+parts.quiz.ans+parts.course.ans+dictScores.length;
  h+="<h3>听力薄弱环节</h3>";
  if(lTotal<3){
    h+='<p class="st-empty">数据不足：听力一共只作答了 '+lTotal+' 项（填空/听写/理解/课程听力），做满 3 项后这里才会分析。</p>';
  }else{
    var rows=Object.keys(parts).map(function(k){return parts[k];})
      .filter(function(x){return x.ans>0;})
      .map(function(x){return {label:x.label,text:"正确率 "+stPct(x.ok,x.ans)+"%（"+x.ok+"/"+x.ans+"）",pct:stPct(x.ok,x.ans)};});
    if(dictScores.length){
      var avg=Math.round(dictScores.reduce(function(s,x){return s+x;},0)/dictScores.length);
      rows.push({label:"整句听写",text:"平均得分 "+avg+"%（"+dictScores.length+" 次）",pct:avg});
    }
    rows.sort(function(a,b){return a.pct-b.pct;});
    h+='<div class="st-tags">'+rows.map(function(x,i){
      return '<span class="st-tag">'+(i===0&&rows.length>1&&x.pct<100?"<b>最弱："+esc(x.label)+"</b> ":"<b>"+esc(x.label)+"</b> ")+x.text+"</span>";
    }).join("")+"</div>";
    var weakSet=setStats.filter(function(s){return s.ans>=2;})
      .sort(function(a,b){return a.pct-b.pct;})[0];
    if(weakSet&&setStats.length>1&&weakSet.pct<100)
      h+='<p class="muted small" style="margin:8px 0 0">独立听力里相对最弱的一套：「'+esc(weakSet.title)+'」正确率 '+weakSet.pct+"%（"+weakSet.ok+"/"+weakSet.ans+"）。</p>";
  }
  /* 作文 / 翻译高频错误：批改报告中错误类型关键词的提及次数 */
  function reportWeak(title,ability,cats){
    var reports=(ability&&ability.reports)||[];
    var out="<h3>"+title+"</h3>";
    if(reports.length<2)
      return out+'<p class="st-empty">数据不足：只有 '+reports.length+' 篇批改报告，攒满 2 篇后这里才会统计高频错误。</p>';
    /* v38.5 按篇计数：一篇报告同类错误提及多次只算 1 篇，避免长报告刷高频 */
    var counts=cats.map(function(c){
      var n=0;
      reports.forEach(function(r){
        var txt=String(r.rec.report||"");
        if(c.words.some(function(w){return txt.indexOf(w)>=0;}))n++;
      });
      return {label:c.label,n:n};
    }).filter(function(x){return x.n>0;}).sort(function(a,b){return b.n-a.n;}).slice(0,5);
    if(!counts.length)
      return out+'<p class="st-empty">'+reports.length+' 篇报告里没统计到常见错误类型关键词，暂无高频错误。</p>';
    return out+'<p class="muted small" style="margin:0">按 '+reports.length+' 篇批改报告中出现该错误类型的篇数统计：</p>'+
      '<div class="st-tags">'+counts.map(function(x){
        return '<span class="st-tag"><b>'+esc(x.label)+"</b> "+x.n+" 篇提及</span>";
      }).join("")+"</div>";
  }
  var byKey={}; abilities.forEach(function(a){byKey[a.key]=a;});
  h+=reportWeak("作文批改高频错误",byKey.essay,[
    {label:"切题/偏题",words:["偏题","切题","要点缺失","遗漏"]},
    {label:"冠词",words:["冠词"]},
    {label:"单复数",words:["单复数"]},
    {label:"时态/动词形式",words:["时态","动词形式"]},
    {label:"主谓一致",words:["主谓一致"]},
    {label:"介词",words:["介词"]},
    {label:"拼写",words:["拼写"]},
    {label:"词汇搭配",words:["搭配"]},
    {label:"结构/衔接",words:["衔接","结构"]},
    {label:"标点/大小写",words:["标点","大小写"]}]);
  h+=reportWeak("翻译高频错误",byKey.trans,[
    {label:"漏译",words:["漏译"]},
    {label:"错译",words:["错译"]},
    {label:"词义错误",words:["词义"]},
    {label:"语法错误",words:["语法"]},
    {label:"搭配错误",words:["搭配"]},
    {label:"逻辑关系",words:["逻辑"]},
    {label:"语序",words:["语序"]},
    {label:"时态",words:["时态"]}]);
  return h+"</div>";
}
function statsHtml(p,sec){
  var t=todayStr(), abilities=stAbilities(p);
  var dates=stCheckinDates(p);
  var studyDaysSet={};
  dates.forEach(function(d){
    var c=checkinOf(d,p);
    if(c&&(c.done||taskCountOf(p,d)>0))studyDaysSet[d]=1;
  });
  Object.keys((state.studyTime&&state.studyTime[p])||{}).forEach(function(d){
    if(stValidDate(d)&&studyMinutesOn(p,d)>0)studyDaysSet[d]=1;
  });
  var studyDays=Object.keys(studyDaysSet).length;
  var totalTasks=0;
  dates.forEach(function(d){ totalTasks+=taskCountOf(p,d); });
  var first=dates.length?dates[0]:"";
  var spanDays=first?diffDays(t,first)+1:0;
  var taskRate=spanDays?Math.min(100,stPct(totalTasks,spanDays*DAILY_TASKS.length)):null;
  var last7Start=addDays(t,-6), last7Days=0,last7Tasks=0,last7Min=0;
  for(var d7=last7Start;d7<=t;d7=addDays(d7,1)){
    var c7=checkinOf(d7,p); if(c7&&c7.done)last7Days++;
    last7Tasks+=taskCountOf(p,d7); last7Min+=studyMinutesOn(p,d7);
  }
  var last7Words=stNewWordsBetween(p,last7Start,t);
  var hasAny=studyDays>0||vocabOf(p).some(function(w){return stValidDate(w.introduced);})||
    wrongList(p).length>0||Object.keys((state.examRecords&&state.examRecords[p])||{}).length>0||
    abilities.some(function(a){return a.practice>0;});
  var h=sec==="overview"?('<div class="dash-head" style="margin-top:18px"><h2>学习统计与分析</h2>'+
    '<span class="muted small">'+NAMES[p]+' 的数据 · 两人分别计算</span></div>'):"";
  if(sec==="overview"&&!hasAny)
    h+='<div class="card dash-card"><p class="st-empty" style="margin:0">'+NAMES[p]+
      ' 还没有学习记录：打卡、背单词或做一次练习后，这里会自动统计总览、单词、六项能力和薄弱点。现在下面各指标都是暂无数据。</p></div>';
  /* 学习总览 */
  function stat(lb,num,unit,sub){
    return '<div class="st-stat"><div class="lb">'+lb+'</div><div class="num">'+num+
      (unit?'<span class="unit">'+unit+"</span>":"")+"</div>"+
      (sub?'<div class="muted small">'+sub+"</div>":"")+"</div>";
  }
  if(sec==="overview")h+='<div class="card dash-card"><h2>学习总览</h2><div class="st-grid">'+
    stat("累计学习天数",studyDays,"天","有打卡/勾任务/学习时长的天数")+
    stat("累计学习时长",studyMinutesTotal(p),"分钟","页面打开活跃时间，v22 起统计")+
    stat("当前连续打卡",personStreak(p),"天","")+
    stat("累计完成任务",totalTasks,"项","每日 "+DAILY_TASKS.length+" 项任务勾选总数")+
    stat("任务完成率",taskRate===null?"暂无数据":taskRate,taskRate===null?"":"%",
      first?("自首次打卡记录（"+fmtDateShort(first)+"）以来"):"还没有打卡记录")+
    stat("最近 7 天",last7Days,"/ 7 天打卡",
      "任务 "+last7Tasks+" 项 · 时长 "+last7Min+" 分钟 · 新词 "+last7Words+" 个")+
    "</div></div>";
  /* 单词统计 */
  var vocab=vocabOf(p), learned=vocab.filter(function(w){return stValidDate(w.introduced);});
  var mastered=learned.filter(function(w){return masteryOf(p,w)>=3;}).length;
  var longTerm=learned.filter(function(w){return masteryOf(p,w)>=4;}).length;
  var due=dueReviewCount(p);
  var relearn=wrongList(p).filter(function(w){return (w.stage||0)<=0;}).length;
  var rangeStart=statsRange>0?addDays(t,-(statsRange-1)):(stEarliestDate(p)||t);
  var rangeWords=stNewWordsBetween(p,rangeStart,t);
  var dist=[0,0,0,0,0];
  learned.forEach(function(w){ dist[masteryOf(p,w)]++; });
  var distColors=["var(--bad)","var(--amber)","#7fb069","var(--teal)","var(--teal-d)"];
  var recentMastered=0, cutoff30=Date.now()-30*86400000;
  var learnedKeys={}; learned.forEach(function(w){learnedKeys[normWrongKey(w.word)]=1;});
  Object.keys((state.mastery&&state.mastery[p])||{}).forEach(function(k){
    var m=state.mastery[p][k]||{};
    if(learnedKeys[k]&&(m.level||0)>=3&&(m.ts||0)>=cutoff30&&stValidTs(m.ts)&&isPracticeWord(m.word||k))recentMastered++;
  });
  if(sec==="words"){ h+='<div class="card dash-card"><h2>单词统计</h2><div class="st-grid">'+
    stat("累计学习单词",learned.length,"词","背过的新词（已引入）")+
    stat("已掌握单词",mastered,"词","掌握级≥3，其中长期掌握 "+longTerm+" 词")+
    stat("今日待复习",due,"词","今天到期：错词 + 单词本到期词（去重）")+
    stat("需要重新学习",relearn,"词","错词本回到起点阶段的词（错词本共 "+wrongList(p).length+" 词）")+
    stat("近期学习量",rangeWords,"词",(statsRange>0?("最近 "+statsRange+" 天"):"全部时间")+"新学的词，随趋势页时间范围切换")+
    stat("近 30 天掌握更新",recentMastered,"词","掌握级≥3 且档案近 30 天有更新")+
    "</div>";
  if(learned.length){
    h+='<h3 style="margin:16px 0 0">掌握情况分布（已学 '+learned.length+' 词）</h3>'+
      '<div class="st-stack" role="img" aria-label="掌握分布：'+
      MASTERY_LABELS.map(function(lb,i){return lb+" "+dist[i]+" 词";}).join("，")+'">'+
      dist.map(function(n,i){
        return n?'<i style="width:'+(n/learned.length*100)+'%;background:'+distColors[i]+'" title="'+MASTERY_LABELS[i]+" "+n+' 词"></i>':"";
      }).join("")+"</div>"+
      '<div class="st-tags">'+MASTERY_LABELS.map(function(lb,i){
        return '<span class="st-tag">'+lb+" <b>"+dist[i]+"</b> 词</span>";
      }).join("")+"</div>"+
      '<p class="muted small" style="margin:8px 0 0">学过 ≠ 掌握：已掌握只算掌握级达到「掌握/长期掌握」的词。</p>';
  }else{
    h+='<p class="st-empty">暂无数据：还没背过新词，背完第一批后这里会显示掌握分布。</p>';
  }
  h+="</div>"; }
  /* 六项能力 */
  if(sec==="ability")h+='<div class="card dash-card"><h2>英语能力统计</h2>'+
    '<p class="muted small" style="margin:4px 0 0">正确率/评分只在有真实作答或批改记录时显示；没有记录的项目显示暂无数据。</p>'+
    '<div class="st-abilities">'+abilities.map(function(a){
      var inner="<h3>"+a.label+"</h3>";
      if(!a.practice){
        inner+='<p class="st-empty">暂无数据：还没有'+a.label+'练习记录。</p>';
      }else{
        inner+='<div class="st-kv"><span>'+a.practiceLabel+" <b>"+a.practice+"</b> "+a.unit+"</span>"+
          "<span>"+a.doneLabel+" <b>"+a.done+"</b></span>"+
          "<span>最近练习 <b>"+stFmtTs(a.last)+"</b></span>"+
          (a.rate?"<span>"+esc(a.rate)+"</span>":"<span>正确率/评分 <b>暂无数据</b></span>")+
          "</div>"+stMiniBars(p,stWeeklyCounts(a.events),a.unit);
      }
      if(a.note)inner+='<p class="muted small" style="margin:6px 0 0">'+esc(a.note)+"</p>";
      return '<div class="st-ability">'+inner+"</div>";
    }).join("")+"</div></div>";
  /* 学习趋势（时间范围切换） */
  if(sec==="trend"){ var bk=stBuckets(p,statsRange);
  h+='<div class="card dash-card"><h2>学习趋势</h2>'+
    '<div class="seg" style="margin-top:10px" role="tablist" aria-label="统计时间范围">'+
    [[7,"最近 7 天"],[30,"最近 30 天"],[90,"最近 90 天"],[0,"全部时间"]].map(function(r){
      return '<button data-act="stats-range" data-range="'+r[0]+'" class="'+
        (statsRange===r[0]?"on":"")+'" aria-pressed="'+(statsRange===r[0])+'">'+r[1]+"</button>";
    }).join("")+"</div>"+
    '<p class="muted small" style="margin:8px 0 0">'+
    (bk.size===1?"按天统计":bk.size===7?"按周统计（每根柱 = 一周）":("按 "+bk.size+" 天统计（每根柱 = "+bk.size+" 天）"))+
    "，范围 "+fmtDateShort(bk.start)+" – "+fmtDateShort(t)+"。</p>"+
    stBarChart(p,bk.buckets,"minutes","分钟","学习时长")+
    stBarChart(p,bk.buckets,"tasks","项","任务完成")+
    stBarChart(p,bk.buckets,"newWords","词","新学单词");
  /* 每周变化 */
  var nWeeks=statsRange>0?Math.max(2,Math.ceil(statsRange/7)):26;
  var monday=mondayOf(t), weekRows=[];
  for(var wi=nWeeks-1;wi>=0;wi--){
    var ws=addDays(monday,-7*wi), we=addDays(ws,6); if(we>t)we=t;
    if(statsRange>0&&ws<rangeStart)ws=rangeStart; /* v38.5 每周行按所选范围裁剪 */
    var wDays=0,wTasks=0,wMin=0;
    for(var x=ws;x<=we;x=addDays(x,1)){
      var c=checkinOf(x,p); if(c&&c.done)wDays++;
      wTasks+=taskCountOf(p,x); wMin+=studyMinutesOn(p,x);
    }
    weekRows.push({ws:ws,days:wDays,tasks:wTasks,minutes:wMin,
      words:stNewWordsBetween(p,ws,we)});
  }
  if(!statsRange){
    var earliest=stEarliestDate(p);
    if(earliest)weekRows=weekRows.filter(function(r){return addDays(r.ws,6)>=earliest;});
    if(!weekRows.length)weekRows=[{ws:monday,days:0,tasks:0,minutes:0,words:0}];
  }
  h+='<h3 style="margin:18px 0 4px">每周学习变化</h3>'+
    weekRows.map(function(r){
      return '<div class="st-week"><b>'+fmtDateShort(r.ws)+" 那周</b>"+
        "<span>打卡 "+r.days+" 天</span><span>任务 "+r.tasks+" 项</span>"+
        "<span>新词 "+r.words+" 个</span><span>时长 "+r.minutes+" 分钟</span></div>";
    }).join("");
  /* 能力练习分布（所选范围内） */
  var rangeStartTs=statsRange>0?Date.parse(rangeStart+"T00:00:00"):0;
  var distRows=abilities.map(function(a){
    var n=a.events.filter(function(ts){return ts>=rangeStartTs&&stValidTs(ts);}).length;
    return {label:a.label,n:n,unit:a.unit};
  });
  var distMax=0; distRows.forEach(function(r){ if(r.n>distMax)distMax=r.n; });
  h+='<h3 style="margin:18px 0 0">能力练习分布（'+(statsRange>0?("最近 "+statsRange+" 天"):"全部时间")+'）</h3>';
  if(!distMax)h+='<p class="st-empty">这段时间暂无练习记录。</p>';
  else h+=distRows.map(function(r){
    return '<div class="st-hbar'+(p==="b"?" b":"")+'"><span class="nm">'+r.label+"</span>"+
      '<span class="track"><i style="width:'+(distMax?Math.round(r.n/distMax*100):0)+'%"></i></span>'+
      '<span class="val">'+r.n+" "+r.unit+"</span></div>";
  }).join("")+
  '<p class="muted small" style="margin:8px 0 0">各能力单位不同（词/题/次/篇），柱长只表示相对练习量；按每条记录的最近练习时间计入范围。</p>';
  h+="</div>"; }
  /* 薄弱点 */
  if(sec==="weak")h+=stWeaknessHtml(p,abilities);
  return h;
}
function viewRecords(){
  loadDataAll(["EXAM_GRAMMAR","LISTEN_SETS","WEEKS"].concat(allDailyDataNames()));
  if(!reviewView)reviewView=me;
  if(!dataView)dataView=me;
  var best=bestStreak(),cur=currentStreak(),t=todayStr(),monday=mondayOf(t);
  var recTabs=[["overview","总览"],["words","单词"],["ability","能力"],["trend","趋势"],["weak","薄弱点"],["calendar","日历"],["review","成就·复盘"]];
  if(!recTabs.some(function(x){return x[0]===recSection;}))recSection="overview";
  var h='<div class="dash-head"><h2>我的数据</h2><span class="muted small">两人各一份，切换查看</span></div>';
  h+='<div class="seg dash-seg">'+["a","b"].map(function(person){
       return '<button data-act="data-view" data-sel="'+person+'" class="'+(dataView===person?"on":"")+'">'+NAMES[person]+"的数据"+(person===me?"（我）":"")+"</button>";
     }).join("")+"</div>";
  h+='<div class="rec-tabs" role="tablist" aria-label="记录板块">'+recTabs.map(function(x){
       return '<button data-act="rec-section" data-sec="'+x[0]+'" role="tab" aria-selected="'+(recSection===x[0])+'" class="rec-tab'+(recSection===x[0]?" on":"")+'">'+x[1]+"</button>";
     }).join("")+"</div>";
  if(recSection==="overview"||recSection==="calendar")h+=dashHtml(dataView,recSection);
  if(recSection!=="calendar"&&recSection!=="review")h+=statsHtml(dataView,recSection);
  if(recSection==="review"){
  var graceRec=graceStatusThisWeek();
  h+='<div class="card"><h2>双人成就</h2><p class="muted">按两人共同连续打卡天数解锁（免断卡抵掉的日子也算连击）。当前连击 <b>'+cur+" 天</b>，历史最佳 <b>"+best+" 天</b>。本周免断卡："+(graceRec.used?("已用（"+fmtDateShort(graceRec.used)+"）"):"还没用")+"。天数和奖励都可以自己改。</p>";
  if(!state.achievements.length)h+='<p class="muted">还没有成就，在下面添加一个吧。</p>';
  h+=state.achievements.map(function(a){
    var un=best>=a.days, pct=Math.min(100,Math.round(best/a.days*100));
    return '<div class="ach'+(un?" unlocked":"")+'"><div class="medal">'+(un?STAR:LOCK)+'</div><div class="grow"><b>共同连击 '+a.days+" 天</b>"+
      (un?' <span class="badge amber">已解锁 🎉</span>':' <span class="muted small">还差 '+(a.days-best)+" 天</span>")+
      '<div>'+esc(a.reward)+'</div><div class="bar" style="margin-top:6px"><i style="width:'+pct+'%"></i></div></div>'+
      '<button class="iconbtn" data-act="ach-edit" data-id="'+a.id+'" aria-label="编辑">'+PENCIL+'</button>'+
      '<button class="iconbtn" data-act="ach-del" data-id="'+a.id+'" aria-label="删除">🗑</button></div>';
  }).join("");
  h+='<h3>添加成就</h3><div class="row"><input id="achDays" type="number" min="1" max="3650" placeholder="天数，如 14" style="width:130px">'+
     '<input id="achReward" class="grow" placeholder="奖励事情，如：一起去吃火锅" maxlength="80"><button class="btn sm" data-act="ach-add">添加</button></div></div>';
  /* weekly review */
  var p=reviewView, st=weekStats(p,monday), rv=(state.reviews[monday]&&state.reviews[monday][p])||{good:"",stuck:"",next:""};
  h+='<div class="card"><h2>本周复盘</h2><p class="muted">'+monday+" 这一周。两人的复盘分开写、分开看，但互相都能看到。</p>"+
     '<div class="seg" style="margin-top:10px">'+["me","partner"].map(function(sel){
       var person=sel==="me"?me:partner();
       return '<button data-act="review-view" data-sel="'+sel+'" class="'+(p===person?"on":"")+'">'+(sel==="me"?"我的复盘":"小伙伴的复盘")+" · "+NAMES[person]+"</button>";
     }).join("")+"</div>"+
     '<div class="stat3"><div><div class="n">'+st.days+'<span class="small muted">/7</span></div><div class="t">本周打卡天数</div></div>'+
     '<div><div class="n">'+st.tasks+'</div><div class="t">本周完成任务数</div></div>'+
     '<div><div class="n">'+st.words+'</div><div class="t">本周新背单词</div></div></div>'+
     '<p class="muted small" style="text-align:center">'+NAMES[p]+" 单词本共 "+vocabOf(p).length+" 个词 · "+
     (function(){ var c=checkinOf(t,p);
       return "今日"+(c&&c.done?"已打卡":"还没打卡")+"，完成 "+taskCountOf(p,t)+" / "+DAILY_TASKS.length+" 项（与「今日」页同一份打卡记录）"; })()+"</p>"+
     '<div class="grid28" style="grid-template-columns:repeat(7,1fr)">'+[0,1,2,3,4,5,6].map(function(i){
       var d=addDays(monday,i),c=checkinOf(d,p);
       return '<div class="dcell'+(d===t?" today":"")+'"><span>'+["一","二","三","四","五","六","日"][i]+'</span><span class="dots"><span class="dot '+(p==="a"?"a":"b")+(c&&c.done?" on":"")+'"></span></span></div>';
     }).join("")+"</div>";
  if(p===me){
    h+='<label class="fl" for="rvGood">这周做得好的</label><textarea id="rvGood" maxlength="500" placeholder="比如：对话敢开口了，不再逐字翻译">'+esc(rv.good)+"</textarea>"+
       '<label class="fl" for="rvStuck">卡住的地方</label><textarea id="rvStuck" maxlength="500" placeholder="比如：听力连读听不清，过去时总忘">'+esc(rv.stuck)+"</textarea>"+
       '<label class="fl" for="rvNext">下周重点</label><textarea id="rvNext" maxlength="500" placeholder="比如：每天精听 15 分钟，背完日常进阶词包">'+esc(rv.next)+"</textarea>"+
       '<button class="btn" style="width:100%;margin-top:14px" data-act="review-save">保存我的本周复盘</button>';
  }else{
    h+="<h3>做得好的</h3><p>"+(esc(rv.good)||'<span class="muted">还没写</span>')+"</p>"+
       "<h3>卡住的地方</h3><p>"+(esc(rv.stuck)||'<span class="muted">还没写</span>')+"</p>"+
       "<h3>下周重点</h3><p>"+(esc(rv.next)||'<span class="muted">还没写</span>')+"</p>";
  }
  var past=Object.keys(state.reviews).filter(function(w){return w!==monday&&state.reviews[w][p];}).sort().reverse().slice(0,4);
  if(past.length){
    h+="<h3>"+NAMES[p]+" 的往周复盘</h3>"+past.map(function(w){
      var r=state.reviews[w][p];
      return '<div class="msg"><span class="who">'+w+" 那周</span><br>做得好："+esc(r.good||"—")+"<br>卡住："+esc(r.stuck||"—")+"<br>下周重点："+esc(r.next||"—")+"</div>";
    }).join("");
  }
  h+="</div>";
  }
  return h;
}
function viewPlan(){
  var pos=coursePosition();
  var h="";
  h+='<div class="card"><h2>24 周计划</h2><p class="muted">先达到日常交流，再衔接雅思。听说优先：每天共同课程 60 分钟（单词15/语法10/听力15/口语10/阅读5/互测5），忙时先勾保底两项（单词 + 听力）打卡。</p>'+
     '<p class="muted">周期说明：前 12 周有完整课程表（见下方「12 周课程表」，逐周主题与课程）；第 13–24 周属于后续巩固和雅思衔接阶段，不再逐周排新课，按下方第三阶段的安排轮换巩固、限时表达，想考雅思的一方转入雅思备考。</p>'+
     '<div class="stat3"><div><div class="n">'+(pos.diff+1)+'</div><div class="t">学习第几天</div></div>'+
     '<div><div class="n">第 '+(pos.week+1)+" 周</div><div class=\"t\">当前课程周</div></div>"+
     '<div><div class="n">'+currentStreak()+'</div><div class="t">双人连击天数</div></div></div></div>';
  var phases=[
    ["第一阶段 · 补地基（第 1–4 周）","目标：敢开口。寒暄、作息、点餐、购物、问路、讲过去的事。把认识的词读出声，听力抓大意，不追求语法完美。"],
    ["第二阶段 · 日常交流（第 5–12 周）","目标：聊得下去。工作学习、观点理由、旅行、求助建议、描述人物与社会话题。用 because / for example 把句子连起来，双人对话延长到 15 分钟，自然衔接雅思口语 Part 1–3 的答题结构。"],
    ["第三阶段 · 流利度与雅思衔接（第 13–24 周）","目标：说得有内容、听得更准。日常话题轮换复述 + 限时表达；想考雅思的一方转入听力精听、口语话题库、阅读限时与写作框架，每周一套真题；另一方继续巩固日常交流，词汇量冲 3000+。两人仍共用打卡与对话互相监督。"]
  ];
  h+='<div class="card"><h2>三阶段</h2>'+phases.map(function(ph){
    return "<h3>"+esc(ph[0])+"</h3><p>"+esc(ph[1])+"</p>";
  }).join("")+"</div>";
  if(!dataReady.apply(null,["WEEKS"].concat(allDailyDataNames())))loadDataAll(["WEEKS"].concat(allDailyDataNames()));
  h+='<div class="card"><h2>12 周课程表</h2>'+(dataReady.apply(null,["WEEKS"].concat(allDailyDataNames()))?WEEKS.map(function(w,i){
    /* v40.70 84天日课：每周7天各1节，计划页列出7天标题 */
    var plan="7 天各 1 节："+(DAILY_LESSONS[i]||[]).map(function(e){return e.lesson.title;}).join(" → ");
    return '<div class="wrow"><div class="grow"><b>第 '+(i+1)+" 周 · "+esc(w.theme)+'</b><div class="m">'+esc(w.phase)+"｜能做到："+esc(w.canDo)+'</div><div class="m">'+esc(plan)+'</div></div>'+
      (i===pos.week?'<span class="badge">本周</span>':"")+
      '<button class="btn sm ghost" data-act="goto-course" data-w="'+i+'">看课程</button></div>';
  }).join(""):dataLoadingHtml())+"</div>";
  h+='<div class="card"><h2>双人规则</h2><ol class="rules-list">'+RULES.map(function(r){return "<li>"+esc(r)+"</li>";}).join("")+"</ol></div>";
  h+='<div class="card"><h2>房间与同步</h2>'+
     '<p class="muted">我是 <b>'+NAMES[me]+"</b>，房间码 <b>"+esc(room)+"</b>。伙伴在微信里打开同一个链接，输入相同房间码、选自己的身份，就能和你同步打卡、单词、留言和复盘。</p>"+
     '<div class="row"><button class="btn ghost" data-act="copy-invite">📋 复制邀请（房间码）</button>'+
     '<button class="btn line" data-act="switch-identity">切换身份 / 房间</button>'+
     '<button class="btn line" data-act="sync-now">立即同步</button></div>'+
     '<label class="fl" for="startDate">学习开始日期（决定今天上第几周的课）</label>'+
     '<div class="row"><input type="date" id="startDate" value="'+esc(state.startDate||todayStr())+'" style="width:auto;flex:1"><button class="btn sm ghost" data-act="save-start">保存</button></div>'+
     '<p class="muted small">同步状态：'+esc(syncStatus)+(lastSyncError?"；最近一次失败："+esc(lastSyncError):"")+"。同步经安全中转校验房间码后保存，换手机输同一个房间码就能接着学。</p></div>";
  return h;
}

/* ---------- modal / onboarding ---------- */
function closeModal(){ $("modal").innerHTML=""; }
function showModal(html){ $("modal").innerHTML='<div class="overlay"><div class="sheet">'+html+"</div></div>"; }
var obMe=urlRoomMismatch?"":(me||"a");
function showOnboarding(err){
  var cur=$("obRoom");
  var prefill=(cur&&cur.value)||urlRoom||room||"";
  showModal(
    '<h2 style="margin:0 0 6px;font-size:22px">学习的小屋</h2>'+
    '<p class="muted">两个人输<b>同一个房间码</b>，打卡、单词、留言、复盘就会自动同步。在微信里把链接发给伙伴，她点开输房间码即可，不用装任何东西。</p>'+
    '<label class="fl">我是哪一位（先选好再进）</label><div class="seg">'+
      '<button data-act="ob-me" data-me="a" class="'+(obMe==="a"?"on":"")+'">我是小何</button>'+
      '<button data-act="ob-me" data-me="b" class="'+(obMe==="b"?"on":"")+'">我是果子</button></div>'+
    '<label class="fl" for="obRoom">房间码（至少 4 位，两人约定同一个，别太简单）</label>'+
    '<input id="obRoom" value="'+esc(prefill)+'" placeholder="比如 xiaohe-guozi-2026" maxlength="32" autocomplete="off" autocapitalize="off" autocorrect="off" enterkeyhint="go">'+
    '<div class="row" style="margin-top:10px"><button class="btn sm line" data-act="ob-random">随机生成一个</button><span class="muted small">没有房间码就点这个生成，再发给伙伴</span></div>'+
    '<div id="obError" class="ob-error" role="alert" style="display:'+(err?"block":"none")+'">'+esc(err||"")+'</div>'+
    '<button class="btn" id="obJoin" style="width:100%;margin-top:18px;min-height:52px;font-size:17px" data-act="ob-join">进入房间，开始学习</button>'+
    '<p class="muted small" style="text-align:center">第一次进入会自动创建房间；伙伴输同一个房间码就是同一个房间。网络慢也能先进去，同步会在后台完成。</p>'
  );
}
function obShowError(msg){
  var e=$("obError"), inp=$("obRoom");
  if(e){ e.textContent=msg; e.style.display="block"; }
  if(inp){ inp.classList.add("ob-bad"); try{ inp.focus(); }catch(err){} }
  /* 不再弹 toast：它会盖住「进入」按钮，错误已在弹窗内红框显示 */
}
function downloadText(filename,text,mime){
  try{
    var blob=new Blob([text],{type:mime||"text/plain;charset=utf-8"});
    var url=URL.createObjectURL(blob);
    var a=document.createElement("a");
    a.href=url; a.download=filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function(){ try{URL.revokeObjectURL(url);}catch(e){} },4000);
    toast("备份已导出："+filename);
  }catch(e){ toast("导出失败，换个浏览器再试"); }
}
function copyText(text,okMsg){
  function fallback(){
    var ta=document.createElement("textarea"); ta.value=text; ta.style.position="fixed"; ta.style.opacity="0";
    document.body.appendChild(ta); ta.select();
    try{ document.execCommand("copy"); toast(okMsg); }catch(e){ toast("复制失败，请长按手动复制"); }
    document.body.removeChild(ta);
  }
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(function(){toast(okMsg);},fallback);
  }else fallback();
}

/* ---------- actions ---------- */
document.addEventListener("click",function(e){
  var tapEl=(e.target&&e.target.closest)?e.target.closest("[data-tap-word]"):null;
  if(tapEl){ e.preventDefault();
    /* 单词盖住了整句按钮的大部分面积：点词查义时把整句带进弹窗，弹窗里能一键读整句，
       不再出现「点句子没声音」的错觉 */
    var hostBtn=tapEl.closest('[data-act="speak"]');
    openWordPop(tapEl,hostBtn?{text:hostBtn.getAttribute("data-text"),
      accent:hostBtn.getAttribute("data-accent")||undefined,
      kind:hostBtn.getAttribute("data-kind")||undefined}:null);
    return; }
  if(wordPop&&!(e.target&&e.target.closest&&e.target.closest(".wordpop")))closeWordPop();
  var el=(e.target&&e.target.closest)?e.target.closest("[data-act]"):null; if(!el)return;
  var act=el.getAttribute("data-act"), t=todayStr();
  if(act==="retry-data"){ retryFailedData(); toast("正在重新加载…"); render(); }
  else if(act==="reload-page"){ location.reload(); }
  else if(act==="theme-toggle"){
    var nextTheme=document.documentElement.getAttribute("data-theme")==="light"?"dark":"light";
    document.documentElement.setAttribute("data-theme",nextTheme);
    storeSet("duo:theme",nextTheme);
    toast(nextTheme==="light"?"已切换到浅色清爽风":"已切换到深色高级风");
  }
  else if(act==="tab"){ stopSpeak(); tab=el.getAttribute("data-tab"); if(tab==="vocab"){ if(!queue.length)resetQueue(); else if(typeof aiExPrefetchQueue==="function")aiExPrefetchQueue("vocab"); } if(tab==="course")courseMode="list"; render(); scrollTopNow(); }
  else if(act==="ob-me"){
    /* 只切换高亮，不重绘弹窗，避免把已输入的房间码清掉 */
    obMe=el.getAttribute("data-me");
    var segBtns=document.querySelectorAll('[data-act="ob-me"]');
    for(var si=0;si<segBtns.length;si++) segBtns[si].classList.toggle("on",segBtns[si]===el);
  }
  else if(act==="ob-random"){
    var code="duo-"+Math.random().toString(36).slice(2,8);
    var rinp=$("obRoom"); if(rinp){ rinp.value=code; rinp.classList.remove("ob-bad"); }
    var rerr=$("obError"); if(rerr)rerr.style.display="none";
    toast("房间码已生成："+code+"，记得发给伙伴");
  }
  else if(act==="ob-join"){
    var inp=$("obRoom");
    var jcode=((inp&&inp.value)||"").trim().replace(/\s+/g,"");
    if(!obMe){ obShowError("还没选身份：先点上面「我是小何」或「我是果子」，再点进入。"); return; }
    if(!jcode){ obShowError("还没输房间码：两个人约定一个（至少 4 位），输好再点进入；没有就点「随机生成一个」。"); return; }
    if(jcode.length<4){ obShowError("房间码太短了（现在 "+jcode.length+" 位）：至少 4 位，比如 xiaohe-guozi-2026。两个人要输同一个。"); return; }
    if(jcode.length>32){ obShowError("房间码太长了：最多 32 位，改短一点再进入。"); return; }
    el.disabled=true; el.textContent="正在进入房间…";
    try{
      joinRoom(jcode,obMe);
    }catch(err){
      el.disabled=false; el.textContent="进入房间，开始学习";
      obShowError("进入失败了，请再点一次「进入房间」重试。如果一直失败，把这句话截图发给小何："+(err&&err.message?err.message:err));
    }
  }
  else if(act==="copy-invite"){
    copyText("学习的小屋：打开我发的链接，输入房间码「"+room+"」，选「我是"+NAMES[partner()]+"」，就能和我同步打卡、背单词啦。","邀请已复制，发到微信给"+NAMES[partner()]+"吧");
  }
  else if(act==="switch-identity"){ obMe=me; showOnboarding(); }
  else if(act==="sync-now"){ resetSyncBackoff(); clearTimeout(saveTimer); syncUserPending=true; setSync("同步中…",false); toast("正在重新同步…"); doSave(); }
  else if(act==="save-start"){
    var v=$("startDate").value; if(!v)return;
    state.startDate=v; state.startTs=Date.now(); courseWeek=null; saveSoon(); render(); toast("开始日期已保存");
  }
  else if(act==="toggle-task"){
    var c=ensureCheckin(t,me), k=el.getAttribute("data-key");
    if(!c.taskTs)c.taskTs={};
    c.tasks[k]=!c.tasks[k];
    if(c.done&&!c.makeup&&taskCountOf(me,t)<2){ c.done=false; c.confirmed=false; var unow=Math.max(Date.now(),(c.doneTs||0)+1,(c.confirmedTs||0)+1); c.doneTs=unow; c.confirmedTs=unow; toast("任务少于 2 项，今日打卡已取消"); }
    /* 单调递增：同一毫秒内连点或本机时钟回拨时，后一次操作时间也严格更大 */
    c.taskTs[k]=Math.max(Date.now(),(c.taskTs[k]||0)+1); c.ts=c.taskTs[k];
    saveSoon(); render();
  }
  else if(act==="checkin"){
    if(taskCountOf(me,t)<2){ toast("先勾至少 2 项再打卡"); return; }
    var c2=ensureCheckin(t,me); if(c2.done&&!c2.makeup)return;
    var cnow=Math.max(Date.now(),(c2.doneTs||0)+1,(c2.makeupTs||0)+1);
    c2.done=true; c2.makeup=false; c2.doneTs=cnow; c2.makeupTs=cnow; c2.ts=cnow; saveSoon(); render();
    toast(jointDone(t)?"🎉 两人都打卡了，连击 +1！"
      :graceStatusThisWeek().used?"打卡成功。本周免断卡已用过，今天 "+NAMES[partner()]+" 不打卡连击会断，催一下！"
      :"打卡成功，等 "+NAMES[partner()]+" 确认（实在没空，本周免断卡能自动抵一次）");
  }
  else if(act==="confirm-partner"){
    var pc0=checkinOf(t,partner()); if(!pc0||!pc0.done){ toast("伙伴还没打卡，不能确认"); return; }
    var pc=ensureCheckin(t,partner()), pnow=Math.max(Date.now(),(pc.confirmedTs||0)+1);
    pc.confirmed=true; pc.confirmedTs=pnow; pc.ts=pnow; saveSoon(); render(); toast("已确认 "+NAMES[partner()]+" 的打卡");
  }
  else if(act==="nudge"){
    state.messages.push({id:uid(),from:me,kind:"nudge",text:"今天还没打卡哦，快来把连击保住！",ts:Date.now()});
    saveSoon(); render(); toast("已催 "+NAMES[partner()]+"，她打开页面就能看到");
  }
  else if(act==="msg-toggle"){ homeMsgOpen=!homeMsgOpen; render(); }
  else if(act==="voice-toggle"){ var _w=el.getAttribute("data-where")||"course"; voicePanelOpen[_w]=!voicePanelOpen[_w]; render(); }
  else if(act==="wc-ex-toggle"){ wcExOpen=!wcExOpen; var exBox=el.closest?el.closest(".wc-example"):null; if(exBox){ exBox.classList.toggle("open",wcExOpen); el.textContent=wcExOpen?"收起例句":"展开例句"; el.setAttribute("aria-expanded",wcExOpen?"true":"false"); }else{ keepScrollOnce=true; render(); } }
  else if(act==="wc-root-toggle"){ wcRootOpen=!wcRootOpen; var rootP=el.parentNode?el.parentNode.querySelector(".wc-root"):null; if(rootP){ rootP.classList.toggle("open",wcRootOpen); el.textContent=wcRootOpen?"收起":"展开全文"; el.setAttribute("aria-expanded",wcRootOpen?"true":"false"); }else{ keepScrollOnce=true; render(); } }
  else if(act==="send-msg"){
    var inp=$("msgInput"), txt=(inp.value||"").trim(); if(!txt){toast("先写点什么");return;}
    state.messages.push({id:uid(),from:me,kind:"msg",text:txt,ts:Date.now()});
    saveSoon(); render(); toast("留言已发送");
  }
  else if(act==="push-ack"){
    var pushId=el.getAttribute("data-id"), pushStatus=el.getAttribute("data-status");
    var pushEntry=(state.wordPushes||[]).filter(function(m){return m.id===pushId&&m.to===me;})[0];
    if(!pushEntry||["received","digested"].indexOf(pushStatus)<0)return;
    pushEntry.status=pushStatus; pushEntry.statusTs=Date.now();
    saveSoon(); render();
    toast(pushStatus==="digested"?"✓ 已回传「已消化」，"+NAMES[pushEntry.from]+" 能看到":"已回传「已收到」，"+NAMES[pushEntry.from]+" 能看到");
  }
  else if(act==="makeup"){
    var d=el.getAttribute("data-date");
    showModal('<h2 style="margin-top:0">补卡 '+d+'</h2><p class="muted">补卡能保住记录完整，但不恢复已断的连击。确定给 '+NAMES[me]+' 补这一天吗？</p>'+
      '<div class="row"><button class="btn grow" data-act="makeup-confirm" data-date="'+d+'">确定补卡</button><button class="btn line grow" data-act="modal-close">取消</button></div>');
  }
  else if(act==="makeup-confirm"){
    var md=el.getAttribute("data-date"), mdiff=diffDays(t,md);
    if(!(mdiff>=1&&mdiff<=3)){ toast("只能补最近 3 天"); closeModal(); return; }
    var mc0=checkinOf(md,me); if(mc0&&mc0.done){ toast(mc0.makeup?"这一天已经补过卡":"这一天已正常打卡，不用补卡"); closeModal(); return; }
    var mc=ensureCheckin(md,me);
    var mnow=Math.max(Date.now(),(mc.doneTs||0)+1,(mc.makeupTs||0)+1);
    mc.done=true; mc.makeup=true; mc.doneTs=mnow; mc.makeupTs=mnow; mc.ts=mnow; closeModal(); saveSoon(); render(); toast("补卡完成");
  }
  else if(act==="modal-close"){ closeModal(); }
  /* vocab */
  else if(act==="vocab-jump"){
    if(el.getAttribute("data-target")==="dailyCard"&&!dailyOpen){ dailyOpen=true; render(); }
    var jt=$(el.getAttribute("data-target"));
    if(jt){ try{ jt.scrollIntoView({behavior:"smooth",block:"start"}); }catch(e){ jt.scrollIntoView(); } }
  }
  else if(act==="practice-mode"){
    var pmode=el.getAttribute("data-mode");
    if(pmode==="en2zh"){ var vc=$("vocabCard"); if(vc)try{vc.scrollIntoView({behavior:"smooth",block:"start"});}catch(e){vc.scrollIntoView();} toast("英译中就是下面的背单词卡"); }
    else if(pmode==="spell"){ if(!guardOwn(vocabView))return; restoreSpellProgress(); spellOpen=true; spellFocusActive=true; render(); if(spellQuiz&&spellQuiz.phase==="ask"){ focusSpellInput(); speakSpellAuto(); } }
    else startPractice(pmode);
  }
  else if(act==="practice-pick"){
    if(!practice||practice.picked!==null||practice.idx>=practice.list.length)return;
    if(!guardOwn(practice.owner))return;
    var pItem=practice.list[practice.idx], pIdx=+el.getAttribute("data-i");
    /* v38.2 首次作答定分：本题只计分一次，答后锁定，改选/重复点击不再升降掌握级 */
    if(pItem.scored||!pItem.options[pIdx])return;
    pItem.scored=true;
    practice.picked=pIdx;
    var pOk=pItem.options[pIdx].word.toLowerCase()===pItem.word.toLowerCase();
    if(pOk){ practice.right++; recordMastery(practice.owner,pItem,"right"); }
    else { recordMastery(practice.owner,pItem,"wrong"); addWrong(practice.owner,pItem); }
    logTodayWord(practice.owner,pItem,"单词练习");
    saveSoon(); render();
  }
  else if(act==="practice-next"){
    if(!practice||practice.picked===null||Date.now()<advanceLockUntil)return;
    advanceLockUntil=Date.now()+350;
    practice.idx++; practice.picked=null; render();
    if(practice.mode==="listen"&&practice.idx<practice.list.length)speak(practice.list[practice.idx].word,cardAccent);
  }
  else if(act==="practice-close"){ practice=null; render(); }
  else if(act==="vocab-cat"){ vocabCat=el.getAttribute("data-cat")||"all"; listLimit=20; render(); }
  else if(act==="vocab-view"){ stopSpeak();
    vocabView=el.getAttribute("data-sel")==="me"?me:partner();
    importTarget=el.getAttribute("data-sel")==="me"?"me":"partner";
    listLimit=20; wrongQueue=[]; wrongFlipped=false; wrongPicked=null; wrongGradeMsg=""; wrongMasteredPending=false; wrongRequeuePending=false; wrongPage=1; wrongListMode="due"; cardTab="col";
    spellOpen=false; spellQuiz=null; spellSel={}; spellLastFinished=""; spellFocusActive=false; practice=null; vocabCat="all";
    resetQueue(); render();
  }
  else if(act==="speak"){ speak(el.getAttribute("data-text"),el.getAttribute("data-accent")||undefined,el.getAttribute("data-kind")||undefined,{role:el.getAttribute("data-role")||undefined}); }
  else if(act==="wordpop-close"){ closeWordPop(); }
  else if(act==="wordpop-speak"){ if(wordPop)speak(wordPop.surface,cardAccent); }
  else if(act==="wordpop-sentence"){ if(wordPop&&wordPop.sentence)speak(wordPop.sentence.text,wordPop.sentence.accent||cardAccent,wordPop.sentence.kind); }
  else if(act==="wordpop-add"){
    if(!wordPop)return;
    var wpTarget=el.getAttribute("data-target");
    var wpRes=importWords([{word:wordPop.addWord,phonetic:wordPop.phonetic,meaning:wordPop.meaning}],[wpTarget],t);
    if(wpRes.added>0)preserveQueue([wpTarget]); saveSoon();
    el.disabled=true; el.textContent="✓ 已在"+NAMES[wpTarget]+"本";
    toast(wpRes.added?("✓ "+wordPop.addWord+" 已加入"+NAMES[wpTarget]+"单词本"):("这个词已经在"+NAMES[wpTarget]+"单词本里了"));
  }
  else if(act==="card-tab"){
    /* v40.42 只换标签内容区，不 render 整页：专注页内部滚动与页面位置原样保持，不跳回顶部 */
    cardTab=el.getAttribute("data-tab2")||"col";
    var panel=el.closest?el.closest(".wc-panel"):null;
    var content=panel?panel.querySelector(".wc-tabcontent"):null;
    if(content&&cardDetailCtx){
      content.innerHTML=cardTabContentHtml(wordDetail(cardDetailCtx.w,cardDetailCtx.p));
      var btns=panel.querySelectorAll(".wc-tabs button");
      for(var bi=0;bi<btns.length;bi++)btns[bi].classList.toggle("on",btns[bi].getAttribute("data-tab2")===cardTab);
    }else{ keepScrollOnce=true; render(); }
  }
  else if(act==="card-accent"){
    setSpeakAccent(el.getAttribute("data-accent"));
    render();
    var accentWord=el.getAttribute("data-word");
    if(accentWord)speak(accentWord,cardAccent);
  }
  else if(act==="speak-accent-set"){
    setSpeakAccent(el.getAttribute("data-accent"));
    render(); refreshVoiceSlot();
    speak("Let's practice English together.",cardAccent,"course");
    toast("已切换为"+(cardAccent==="us"?"美式英语":"英式英语")+"，单词、课程、听力、口语全站共用");
  }
  else if(act==="voice-panel"){ var slot=document.getElementById("voicePanelSlot"); if(!slot){slot=document.createElement("div");slot.id="voicePanelSlot";var tb=document.querySelector(".topbar");tb.parentNode.insertBefore(slot,tb.nextSibling);} slot.innerHTML=slot.innerHTML?"":'<div class="card" style="margin:8px 0">'+voiceSettingsHtml("panel")+'</div>'; }
  else if(act==="voice-close"){ $("modal").innerHTML=""; }
  else if(act==="speak-gender-set"){ speakGender="female"; pickCache.key=""; render(); refreshVoiceSlot(); speak("Hello, let's practice English.",cardAccent); }
  else if(act==="voice-assign"){ var av=findVoice(el.getAttribute("data-voice")); if(!av){toast("发音人不可用");return;} if(!isQualifiedFemale(av,voiceLangNorm(av),true)){toast("这不是可确认的女声（男声/未知不可选）");return;} var acc2=voiceLangNorm(av)==="en-gb"?"gb":"us"; voiceSlots[acc2+"-female"]=voiceId(av); storeSet("duo:voiceSlots",JSON.stringify(voiceSlots)); pickCache.key=""; toast("已指定"+(acc2==="us"?"美式":"英式")+"女声"+"："+av.name); render(); refreshVoiceSlot(); }
  else if(act==="tts-voice-set"){
    ttsVoice=el.getAttribute("data-voice")==="tide"?"tide":"stella";
    storeSet("duo:ttsVoice",ttsVoice);
    render(); refreshVoiceSlot();
    speak("Hello! Let's practice English together. How are you today?",undefined,"course");
    toast("在线发音已切换为 "+(ttsVoice==="tide"?"Tide 男声":"Stella 女声"));
  }
  else if(act==="tts-test"){
    speak("Hello! Let's practice English together. How are you today?",undefined,"course");
    toast("正在试听在线发音："+(ttsVoice==="tide"?"Tide 男声":"Stella 女声"));
  }
  else if(act==="voice-test"){
    refreshVoices(); migrateLegacyVoice();
    var testAccent=el.getAttribute("data-accent")||undefined; var testGender="female";
    speak("Hello! Let's practice English together. How are you today?",testAccent,"course",{gender:testGender});
    toast("正在试听发音人："+currentVoiceDesc(testAccent,testGender));
  }
  else if(act==="voice-test-role"){
    refreshVoices(); migrateLegacyVoice();
    var testRole=el.getAttribute("data-role")==="B"?"B":"A";
    speak("Hello! Let's practice English together. How are you today?",undefined,"course",{role:testRole});
    toast("正在试听角色 "+testRole+" 发音人："+roleVoiceDesc(testRole));
  }
  else if(act==="voice-preview"){
    refreshVoices(); migrateLegacyVoice();
    var pv=findVoice(el.getAttribute("data-voice"));
    if(!pv||!isQualifiedFemale(pv,voiceLangNorm(pv),true)){ toast("这不是可确认的女声，不能试听"); return; }
    speak("Hello! Let's practice English together. How are you today?",voiceLangNorm(pv)==="en-gb"?"gb":"us","course",{voiceId:voiceId(pv)});
    toast("试听发音人："+pv.name+"（"+String(pv.lang||"").replace(/_/g,"-")+"）");
  }
  else if(act==="auto-speak"){
    autoSpeak=!autoSpeak;
    storeSet("duo:autoSpeak",autoSpeak?"1":"0");
    autoSpeakReady=autoSpeak; /* 开关是用户点击开启的，此后切词才自动朗读 */
    render();
    if(autoSpeak){
      var where=el.getAttribute("data-where");
      var curAuto=where==="wrong"?(wrongQueue[0]?state.wrong[vocabView][wrongQueue[0]]:null)
                                 :where==="spell"?(spellQuiz&&spellQuiz.list[spellQuiz.idx]?spellQuiz.list[spellQuiz.idx]:null)
                                 :(queue[0]?wordById(vocabView,queue[0]):null);
      if(curAuto)speakAuto(curAuto.word);
      toast("自动发音已开，切到新单词会自动朗读");
    }else{
      stopSpeak();
      toast("自动发音已关，点喇叭仍可手动发音");
    }
    if(el.getAttribute("data-where")==="spell"&&spellQuiz&&spellQuiz.phase==="ask")focusSpellInput(); /* v40.46 开关重渲染后把焦点还给拼写框，键盘不撤 */
  }
  else if(act==="speak-rate"){
    var whereR=el.getAttribute("data-where");
    speakRateMode=speakRateMode==="slow"?"normal":speakRateMode==="normal"?"fast":"slow";
    storeSet("duo:speakRate2",speakRateMode);
    render();
    var curR=whereR==="wrong"?(wrongQueue[0]?state.wrong[vocabView][wrongQueue[0]]:null)
                             :whereR==="spell"?(spellQuiz&&spellQuiz.list[spellQuiz.idx]?spellQuiz.list[spellQuiz.idx]:null)
                             :(queue[0]?wordById(vocabView,queue[0]):null);
    if(curR)speak(curR.word,cardAccent); /* 立刻用新语速读当前词，听得出差别；v40.60 拼写此前误读背词队列的词 */
    if(whereR==="spell"&&spellQuiz&&spellQuiz.phase==="ask")focusSpellInput();
    toast("语速已调为"+speakRateLabel(speakRateMode)+(speakRateMode==="slow"?"，发音更清楚":""));
  }
  else if(act==="speak-rate-set"){
    var rateSet=el.getAttribute("data-rate");
    if(["slow","normal","fast"].indexOf(rateSet)<0)return;
    speakRateMode=rateSet;
    storeSet("duo:speakRate2",speakRateMode);
    render();
    speak("Let's practice English together.",undefined,"course"); /* 用新语速试听一句 */
    toast("语速已调为"+speakRateLabel(speakRateMode)+"，课程点读、连播、听力都按这个速度");
  }
  else if(act==="wrong-help"){
    wrongHelpOpen=!wrongHelpOpen;
    storeSet("duo:wrongHelp",wrongHelpOpen?"1":"0");
    render();
  }
  else if(act==="group-size"){
    if(!guardOwn(vocabView))return;
    var gk=el.getAttribute("data-kind"), gn=+el.getAttribute("data-n");
    if(["vocab","wrong","spell"].indexOf(gk)<0||[0,10,20,30].indexOf(gn)<0)return;
    groupSizes[gk]=gn; storeSet("duo:groupSize:"+gk,String(gn));
    if(gk==="vocab"){
      if(!queue.length)resetQueue();
      if(gn&&queue.length>gn){ queue=queue.slice(0,gn); queueTotal=queueDone+queue.length; }
      else preserveQueue([vocabView]);
    }
    if(gk==="wrong"){
      if(!wrongQueue.length)restoreWrongProgress();
      if(gn&&wrongQueue.length>gn){ wrongQueue=wrongQueue.slice(0,gn); wrongTotal=wrongDone+wrongQueue.length; }
    }
    if(gk==="spell"){
      restoreSpellProgress();
      if(gn&&spellQuiz&&spellQuiz.phase!=="done"){
        var keepN=Math.max(spellQuiz.idx+1,gn);
        if(spellQuiz.list.length>keepN){
          spellQuiz.remain=spellQuiz.list.slice(keepN).concat(spellQuiz.remain||[]);
          spellQuiz.list=spellQuiz.list.slice(0,keepN);
        }
      }
    }
    render(); toast("每组 "+(gn?gn+" 个":"全部")+"，已生效");
  }
  else if(act==="vocab-next-group"){
    if(!guardOwn(vocabView))return;
    resetQueue(true); vocabFocusExited=false; keepScrollOnce=true; render();
    autoSpeakReady=true; var ngW=queue[0]?wordById(vocabView,queue[0]):null; if(ngW)speakAuto(ngW.word);
  }
  else if(act==="spell-next-group"){
    if(!spellQuiz||!(spellQuiz.remain||[]).length)return;
    var remainList=spellQuiz.remain;
    spellQuiz={owner:spellQuiz.owner,list:sliceGroup(remainList,"spell"),remain:groupSizes.spell?remainList.slice(groupSizes.spell):[],idx:0,phase:"ask",draft:"",results:[]};
    spellFocusActive=true; render(); focusSpellInput(); speakSpellAuto();
  }
  else if(act==="spell-open"||act==="spell-go"||act==="spell-go-review"){
    if(!guardOwn(vocabView))return;
    restoreSpellProgress(); /* 有未拼完的组先接上，不从头选词 */
    if(!spellQuiz){ if(act==="spell-go")spellScope="today"; if(act==="spell-go-review")spellScope="review"; }
    spellOpen=true; spellFocusActive=true; render();
    if(spellQuiz&&spellQuiz.phase==="ask"){ focusSpellInput(); speakSpellAuto(); } /* v40.60 接上未拼完的组也自动读词 */
  }
  else if(act==="spell-scope"){
    var sc=el.getAttribute("data-scope");
    if(["today","review","past","all"].indexOf(sc)>=0){ spellScope=sc; render(); }
  }
  else if(act==="spell-focus-enter"){ if(!guardOwn(vocabView))return; spellFocusActive=true; render(); if(spellQuiz&&spellQuiz.phase==="ask"){ focusSpellInput(); speakSpellAuto(); } }
  else if(act==="spell-focus-exit"){ spellFocusActive=false; keepScrollOnce=true; render(); }
  else if(act==="spell-skip"){
    /* 暂时不拼写：复习后提示只关这一次；背词后提示今天不再出现。入口卡仍可随时进 */
    if(spellLastFinished==="wrong")spellReviewDismissed=true; else spellDismiss(vocabView);
    render();
  }
  else if(act==="spell-close"||act==="spell-exit"){
    spellOpen=false; spellFocusActive=false;
    if(spellQuiz&&spellQuiz.phase==="done"&&!(spellQuiz.remain||[]).length){ progSave("spell",me,null); spellQuiz=null; }
    else saveSpellProgress(); /* v40.59 退出保留本组与剩余组，重进接下一组 */
    render();
  }
  else if(act==="spell-all"||act==="spell-none"){
    var allWords=spellWords(vocabView), selVal=act==="spell-all";
    allWords.forEach(function(w){ spellSel[w.word.toLowerCase()]=selVal; });
    document.querySelectorAll(".spell-check").forEach(function(cb){ cb.checked=selVal; });
    updateSpellSelCount();
  }
  else if(act==="spell-start"){
    if(!guardOwn(vocabView))return;
    var chosen=spellWords(vocabView).filter(function(w){ return spellSel[w.word.toLowerCase()]!==false; });
    if(!chosen.length){ toast("先勾选至少一个词"); return; }
    for(var si=chosen.length-1;si>0;si--){ var sj=Math.floor(Math.random()*(si+1)), stmp=chosen[si]; chosen[si]=chosen[sj]; chosen[sj]=stmp; }
    spellQuiz={owner:vocabView,list:sliceGroup(chosen,"spell"),remain:groupSizes.spell?chosen.slice(groupSizes.spell):[],idx:0,phase:"ask",draft:"",results:[]}; spellFocusActive=true;
    spellDismiss(vocabView); /* 已去拼写，完成提示今天不再重复出现 */
    render(); focusSpellInput(); speakSpellAuto();
  }
  else if(act==="spell-check"||act==="spell-giveup"){
    if(!spellQuiz||spellQuiz.phase!=="ask"||spellQuiz.results.length>spellQuiz.idx)return; /* v38.2 每词只计分一次 */
    var sItem=spellQuiz.list[spellQuiz.idx];
    var sInput=act==="spell-giveup"?"":(($("spellInput")?$("spellInput").value:spellQuiz.draft)||"").trim();
    if(act==="spell-check"&&!sInput){ toast("先输入拼写，实在不会就点「不会拼，看答案」"); focusSpellInput(); return; }
    var sOk=act==="spell-check"&&spellNorm(sInput)===spellNorm(sItem.word);
    spellQuiz.results.push({word:sItem.word,phonetic:sItem.phonetic,meaning:sItem.meaning,ok:sOk,input:sInput,gaveUp:act==="spell-giveup"});
    spellQuiz.phase="feedback"; spellQuiz.draft="";
    if(sOk)recordMastery(spellQuiz.owner,sItem,"right");
    else { recordMastery(spellQuiz.owner,sItem,"wrong"); addWrong(spellQuiz.owner,sItem); }
    saveSoon();
    render();
  }
  else if(act==="spell-next"){
    if(!spellQuiz||spellQuiz.phase!=="feedback")return;
    spellQuiz.idx++;
    if(spellQuiz.idx>=spellQuiz.list.length)spellQuiz.phase="done";
    else { spellQuiz.phase="ask"; spellQuiz.draft=""; }
    render();
    if(spellQuiz.phase==="ask"){ focusSpellInput(); speakSpellAuto(); }
  }
  else if(act==="spell-retry-wrong"){
    if(!spellQuiz)return;
    var retry=spellQuiz.results.filter(function(r){ return !r.ok; }).map(function(r){ return {word:r.word,phonetic:r.phonetic,meaning:r.meaning,srcs:[]}; });
    if(!retry.length)return;
    spellQuiz={owner:spellQuiz.owner,list:retry,remain:spellQuiz.remain||[],idx:0,phase:"ask",draft:"",results:[]}; spellFocusActive=true;
    render(); focusSpellInput(); speakSpellAuto();
  }
  else if(act==="spell-reselect"){
    progSave("spell",me,null); spellQuiz=null; spellOpen=true; spellFocusActive=true; render();
  }
  else if(act==="vocab-focus-enter"){ vocabFocusExited=false; keepScrollOnce=true; aiExPrefetchQueue("vocab"); render(); autoSpeakReady=true; var vfW=queue[0]?wordById(vocabView,queue[0]):null; if(vfW&&vocabQuiz.picked===null)speakAuto(vfW.word); } /* v40.60 继续背词进入也自动读当前词 */
  else if(act==="vocab-focus-exit"){ vocabFocusExited=true; vocabFocusActive=false; keepScrollOnce=true; render(); }
  else if(act==="vocab-grade"||act==="vocab-pick"||act==="vocab-answer"){
    if(!guardOwn(vocabView))return;
    var id=queue[0], w=wordById(vocabView,id); if(!w)return;
    var quizNow=ensureVocabQuiz(w,vocabView);
    if(quizNow.picked!==null||quizNow.scored)return; /* v38.2 首次作答定分，不能重复判分 */
    quizNow.scored=true;
    /* v40.3 三档自评映射原判定：认识=原选对路径（box+1 间隔拉长）；模糊/忘记了=原选错/看答案路径（box 归零、进错词本、本轮重现）。排期与错词算法不变，不新造数据结构 */
    var grade=act==="vocab-grade"?el.getAttribute("data-g"):null;
    var pickIdx=grade?("grade-"+grade):act==="vocab-answer"?"answer":+el.getAttribute("data-i");
    var isRight=grade?grade==="known":pickIdx!=="answer"&&quizNow.options[pickIdx]&&quizNow.options[pickIdx].correct;
    var g=isRight?"known":"unknown"; /* 选错/看答案都算记错，进错词本 */
    quizNow.picked=pickIdx;
    quizNow.detailShown=(pickIdx==="answer");
    if(!w.introduced)w.introduced=t;
    if(g==="known"){ w.box=Math.min(INTERVALS.length-1,(w.box||0)+1); w.due=addDays(t,INTERVALS[w.box]); }
    else { w.box=0; w.due=addDays(t,1); }
    w.ts=Date.now();
    recordMastery(vocabView,w,g==="known"?"right":"wrong");
    if(g!=="known")addWrong(vocabView,w);
    quizNow.requeuePending=(g!=="known"&&!requeued[id]);
    if(!quizNow.requeuePending)queueDone++;
    logTodayWord(vocabView,w,"背单词");
    cardTab="col"; saveSoon(); keepScrollOnce=true; render();
  }
  else if(act==="vocab-detail"){
    var dtId=queue[0], dtW=wordById(vocabView,dtId); if(!dtW)return;
    var dtQuiz=ensureVocabQuiz(dtW,vocabView);
    if(dtQuiz.picked===null)return;
    dtQuiz.detailShown=true; keepScrollOnce=true; render();
  }
  else if(act==="vocab-regrade"){
    if(!guardOwn(vocabView))return;
    /* 答对看完详情发现其实没记住：改判记错，进错词本，本轮再出现一次 */
    var rgId=queue[0], rgW=wordById(vocabView,rgId); if(!rgW)return;
    var rgQuiz=ensureVocabQuiz(rgW,vocabView);
    if(rgQuiz.picked===null||rgQuiz.picked==="answer"||rgQuiz.regradedWrong)return;
    if(rgQuiz.picked!=="grade-known"&&(!rgQuiz.options[rgQuiz.picked]||!rgQuiz.options[rgQuiz.picked].correct))return;
    rgW.box=0; rgW.due=addDays(t,1); rgW.ts=Date.now();
    recordMastery(vocabView,rgW,"wrong");
    addWrong(vocabView,rgW);
    rgQuiz.regradedWrong=true;
    rgQuiz.requeuePending=!requeued[rgId];
    if(rgQuiz.requeuePending)queueDone=Math.max(0,queueDone-1);
    saveSoon(); keepScrollOnce=true; render();
    toast("↩ "+rgW.word+" 已改判记错，进错词本");
  }
  else if(act==="vocab-next"){
    if(!queue.length||vocabQuiz.picked===null||Date.now()<advanceLockUntil)return;
    advanceLockUntil=Date.now()+350;
    var doneId=queue.shift();
    if(vocabQuiz.requeuePending){ requeued[doneId]=1; queue.push(doneId); }
    vocabQuiz={id:null,owner:null,options:[],picked:null,requeuePending:false}; vocabQuizRound++;
    if(!queue.length){ spellLastFinished="vocab"; progSave("vocab",me,null); }
    cardFlipped=false; cardTab="col"; keepScrollOnce=true; aiExPrefetchQueue("vocab"); render();
    /* v40.2 下一词只换卡内内容：不 scrollIntoView、不回顶部，新词出现在原位置；
       卡内滚动区随新 DOM 回到顶部，页面滚动位置由 keepScrollOnce 精确保持 */
    if(!queue.length)toast(buildQueue(vocabView).length?"🎉 这一组背完了":"🎉 今天的单词背完了");
    else { autoSpeakReady=true; var nextW=wordById(vocabView,queue[0]); if(nextW)speakAuto(nextW.word); }
  }
  else if(act==="daily-target"||act==="daily-target-custom"){
    if(!guardOwn(vocabView))return;
    var n=act==="daily-target"?+el.getAttribute("data-n"):parseInt($("customTarget").value,10);
    if(!n||n<1||n>200){ toast("请输入 1–200 的数字"); return; }
    state.settings.dailyNew[vocabView]=n; state.settingsTs[vocabView]=Date.now();
    resetQueue(true); saveSoon(); render(); toast(NAMES[vocabView]+" 每天背 "+n+" 个新词，已立刻生效");
  }
  else if(act==="import-target"){ importOpen=true; importTarget=el.getAttribute("data-sel"); render(); }
  else if(act==="syl-ai-retry"){ importOpen=true; var retryWords=sylAiJob.failed.slice(); sylAiJob.failed=[]; sylAiJob.done-=retryWords.length; sylAiJob.total-=retryWords.length; queueSyllableAi(retryWords); render(); }
  else if(act==="import-pack"){ importOpen=true;
    var pack=WORD_PACKS.filter(function(x){return x.id===el.getAttribute("data-id");})[0]; if(!pack)return;
    var res=importWords(pack.words,targetsFor(importTarget),t); if(res.added>0)preserveQueue(targetsFor(importTarget)); saveSoon(); render();
    toast("已导入给"+targetLabel(importTarget)+"：新增 "+res.added+" 个"+(res.skipped?"，跳过已有 "+res.skipped+" 个":""));
  }
  else if(act==="daily-prev"){ dailyOpen=true; dailyDate=addDays(dailyDate||t,-1); render(); }
  else if(act==="daily-next"){ dailyOpen=true;
    var nd=addDays(dailyDate||t,1); dailyDate=nd>t?t:nd; render();
  }
  else if(act==="daily-today"){ dailyOpen=true; dailyDate=t; render(); }
  else if(act==="add-daily-one"){ dailyOpen=true;
    var oneDate=el.getAttribute("data-date"), oneWord=(el.getAttribute("data-word")||"").toLowerCase();
    var one=dailyWordsFor(oneDate).filter(function(x){return x.word.toLowerCase()===oneWord;})[0];
    if(!one){ toast("这个词找不到了，刷新一下再试"); return; }
    var oneSel=el.getAttribute("data-sel");
    var rOne=importWords([one],targetsFor(oneSel),addDays(t,1));
    if(rOne.added>0)preserveQueue(targetsFor(oneSel)); saveSoon(); render();
    toast(rOne.added?("✓ "+one.word+" 已加入"+(oneSel==="me"?"我的":targetLabel(oneSel)+"的")+"单词本，明天开始复习")
                    :(one.word+" 已经在单词本里了，不用重复加"));
  }
  else if(act==="import-daily"){ dailyOpen=true;
    var words=dailyWordsFor(el.getAttribute("data-date"));
    var sel=el.getAttribute("data-sel");
    var r2=importWords(words,targetsFor(sel),addDays(t,1));
    if(r2.added>0)preserveQueue(targetsFor(sel)); saveSoon(); render();
    toast("每日新词已导入给"+targetLabel(sel)+"：新增 "+r2.added+" 个，明天开始复习"+(r2.skipped?"（已有 "+r2.skipped+" 个跳过）":""));
  }
  else if(act==="import-preview"){ importOpen=true;
    var parsed=parseImportText($("importText").value);
    if(!parsed.length){ toast("没识别到单词，检查一下格式"); return; }
    importPreview=parsed; importPreviewRoom=room; importPreviewGen=roomGen; importPreviewMe=me; render();
  }
  else if(act==="import-confirm"){ importOpen=true;
    if(!importPreview)return;
    if(importPreviewRoom!==room||importPreviewGen!==roomGen||importPreviewMe!==me){ importPreview=null; toast("预览已过期（房间或身份已切换），请重新生成预览"); render(); return; }
    var r3=importWords(importPreview,targetsFor(importTarget),t);
    importPreview=null; if(r3.added>0)preserveQueue(targetsFor(importTarget)); saveSoon(); render();
    toast("已导入给"+targetLabel(importTarget)+"：新增 "+r3.added+" 个"+(r3.skipped?"，跳过已有 "+r3.skipped+" 个":""));
  }
  else if(act==="paste-type"){ importOpen=true; pasteSyncFromDom();
    pasteType=el.getAttribute("data-id"); pasteEdited=""; pasteReady=false; pasteErr=""; pasteWarn=""; render(); }
  else if(act==="paste-organize"){ importOpen=true; pasteOrganize(); }
  else if(act==="paste-raw-preview"){ importOpen=true; pasteSyncFromDom();
    if(!pasteRaw.trim()){ toast("先粘贴识别文本"); return; }
    pasteSetPreview(pasteRaw,""); render(); toast("已用原文生成预览，核对编辑后确认导入"); }
  else if(act==="paste-clear"){ importOpen=true;
    pasteRaw=""; pasteEdited=""; pasteReady=false; pasteErr=""; pasteWarn=""; pasteProgress=""; render(); }
  else if(act==="paste-copy"){ importOpen=true; pasteSyncFromDom();
    if(pasteEdited.trim())copyText(pasteEdited.trim(),"整理稿已复制"); else toast("还没有整理稿可复制"); }
  else if(act==="paste-confirm"){ importOpen=true; pasteConfirm(); }
  else if(act==="paste-trans-append"){ pasteFillTrans("append"); }
  else if(act==="paste-trans-replace"){ pasteFillTrans("replace"); }
  else if(act==="paste-essay-append"){ pasteFillEssay("append"); }
  else if(act==="paste-essay-replace"){ pasteFillEssay("replace"); }
  else if(act==="add-word"){ importOpen=true;
    var word=($("addWord").value||"").trim(), mean=($("addMean").value||"").trim(), phon=($("addPhon").value||"").trim();
    if(!word){ toast("先填英文单词"); return; }
    if(phon&&phon[0]!=="/")phon="/"+phon+"/";
    var r4=importWords([{word:word,phonetic:phon,meaning:mean}],[vocabView],t);
    if(r4.added>0)preserveQueue([vocabView]); saveSoon(); render();
    toast(r4.added?"已添加到 "+NAMES[vocabView]+" 的单词本":"这个词已经在单词本里了");
  }
  else if(act==="del-word"){
    if(!guardOwn(vocabView))return;
    var wid=el.getAttribute("data-id");
    state.vocab[vocabView]=vocabOf(vocabView).filter(function(w){return w.id!==wid;});
    state.vocabDeleted[wid]=Math.max(Date.now(),(state.vocabDeleted[wid]||0)+1);
    queue=queue.filter(function(x){return x!==wid;});
    saveSoon(); render(); toast("已删除");
  }
  else if(act==="export-vocab"){
    var expList=vocabOf(vocabView).slice().sort(function(x,y){return x.word.localeCompare(y.word);});
    if(!expList.length){ toast("单词本是空的，没什么可导出"); return; }
    if(el.getAttribute("data-fmt")==="json"){
      downloadText(NAMES[vocabView]+"单词本-"+t+".json",
        JSON.stringify({person:NAMES[vocabView],exportedAt:new Date().toISOString(),count:expList.length,
          words:expList.map(function(w){return {word:w.word,phonetic:w.phonetic||"",meaning:w.meaning||"",
            introduced:w.introduced||"",due:w.due||"",box:w.box||0};})},null,2),
        "application/json;charset=utf-8");
    }else{
      downloadText(NAMES[vocabView]+"单词本-"+t+".txt",
        expList.map(function(w){return w.word+(w.phonetic?" "+w.phonetic:"")+(w.meaning?" "+w.meaning:"");}).join("\n"),
        "text/plain;charset=utf-8");
    }
  }
  else if(act==="clear-vocab"){
    if(!guardOwn(vocabView))return;
    var cnt=vocabOf(vocabView).length;
    showModal('<h2 style="margin-top:0">清空 '+NAMES[vocabView]+' 的单词？</h2><p class="muted">将删除 '+NAMES[vocabView]+' 单词本里的全部 <b>'+cnt+'</b> 个单词（导入的和手动添加的都删），删除后不能恢复。另一人的单词不受影响。建议先导出备份。</p>'+
      '<div class="row"><button class="btn sm line" data-act="export-vocab" data-fmt="txt">⬇ 先导出 .txt 备份</button><button class="btn sm line" data-act="export-vocab" data-fmt="json">⬇ 导出 .json</button></div>'+
      '<label class="fl" for="clearConfirmInput">确认清空：输入「清空」二字</label>'+
      '<input id="clearConfirmInput" placeholder="输入 清空" autocomplete="off">'+
      '<div class="row" style="margin-top:14px"><button class="btn coral grow" data-act="clear-confirm" disabled>确定清空 '+cnt+' 个</button><button class="btn line grow" data-act="modal-close">取消</button></div>');
  }
  else if(act==="clear-confirm"){
    if(!guardOwn(vocabView))return;
    if((($("clearConfirmInput")||{}).value||"").trim()!=="清空"){ toast("先输入「清空」二字确认"); return; }
    vocabOf(vocabView).forEach(function(w){ state.vocabDeleted[w.id]=Math.max(Date.now(),(w.ts||0)+1,(state.vocabDeleted[w.id]||0)+1); });
    state.vocab[vocabView]=[]; closeModal(); resetQueue(true); saveSoon(); render(); toast("已清空 "+NAMES[vocabView]+" 的单词本");
  }
  else if(act==="list-more"){ listLimit+=20; render(); }
  else if(act==="wrong-start"){
    if(!guardOwn(vocabView))return;
    /* v40.59 有未练完的组先接上（已判忘记了的词到期日=今天，重排会重复练） */
    if(!restoreWrongProgress()){
      /* 今日队列只含到期/逾期词，逾期越久越靠前（wrongDueList 已排序） */
      wrongQueue=sliceGroup(wrongDueList(vocabView).map(function(w){return w.id;}),"wrong");
      wrongTotal=wrongQueue.length; wrongDone=0; wrongFlipped=false; wrongRequeued={}; wrongPicked=null; wrongGradeMsg=""; wrongMasteredPending=false; wrongRequeuePending=false;
    }
    cardTab="col";
    if(!wrongQueue.length){ toast("今天没有到期的错词，到日子再来"); return; }
    wrongFocusActive=true; keepScrollOnce=true;
    aiExPrefetchQueue("wrong"); /* v40.52 只预生成当前复习队列前方10个 */
    render();
    autoSpeakReady=true;
    var firstWrong=state.wrong[vocabView][wrongQueue[0]];
    if(firstWrong)speakAuto(firstWrong.word);
  }
  else if(act==="wrong-list-mode"){
    wrongListMode=el.getAttribute("data-mode")==="all"?"all":"due"; wrongPage=1; render();
  }
  else if(act==="wrong-focus-enter"){ if(wrongQueue.length){ wrongFocusActive=true; keepScrollOnce=true; aiExPrefetchQueue("wrong"); render(); autoSpeakReady=true; var wfW=state.wrong[vocabView][wrongQueue[0]]; if(wfW&&!wrongPicked)speakAuto(wfW.word); } } /* v40.60 继续复习进入也自动读当前词 */
  else if(act==="wrong-focus-exit"){
    /* 退出保留本轮队列/进度稍后继续；已判毕业的先落实移除，已完成词不重入今日队列 */
    if(wrongMasteredPending&&wrongQueue[0]){ removeWrong(vocabView,wrongQueue[0]); wrongQueue.shift(); wrongMasteredPending=false; wrongPicked=null; wrongGradeMsg=""; saveSoon(); }
    wrongFocusActive=false; keepScrollOnce=true; render();
  }
  else if(act==="wrong-stop"){
    /* v40.59 停下保留本组进度（含本轮再练），重进接上，不从头排组 */
    saveWrongProgress();
    wrongQueue=[]; wrongFlipped=false; wrongPicked=null; wrongGradeMsg=""; wrongMasteredPending=false; wrongRequeuePending=false; wrongFocusActive=false; render();
  }
  else if(act==="wrong-grade"){
    if(!guardOwn(vocabView))return;
    var wid2=wrongQueue[0], ww=state.wrong[vocabView][wid2]; if(!isValidWordEntry(ww)){wrongQueue.shift();render();return;}
    if(wrongPicked)return; /* 已选过在看详情，不能重复判分 */
    var wg=el.getAttribute("data-g");
    var isPractice=!!wrongRequeued[wid2]; /* 本轮再练：只巩固，不改排期、不重复计错 */
    wrongPicked=wg; wrongMasteredPending=false; wrongRequeuePending=false;
    if(isPractice){
      wrongDone++;
      wrongGradeMsg=wg==="known"?"✓ 认识（本轮再练，不改变排期）":wg==="fuzzy"?"◐ 模糊（本轮再练，不改变排期）":"↩ 忘记了（本轮再练，不改变排期）";
    }else{
      var gres=applyWrongGrade(ww,wg,t,vocabView); wrongGradeMsg=gres.msg;
      recordMastery(vocabView,ww,wg==="known"?"right":wg==="fuzzy"?"fuzzy":"wrong");
      if(gres.mastered){ wrongMasteredPending=true; wrongDone++; }
      else if(wg==="known"){ wrongDone++; }
      else { wrongRequeuePending=true; }
    }
    logTodayWord(vocabView,ww,"错词复习");
    wrongFlipped=true; cardTab="col"; saveSoon(); keepScrollOnce=true; render();
  }
  else if(act==="wrong-regrade"){
    if(!guardOwn(vocabView))return;
    /* 认识/模糊看完详情发现其实忘了：改判忘记了，回起点、明天再练、错次+1，本轮再练一次 */
    var wrId=wrongQueue[0], wrW=state.wrong[vocabView][wrId];
    if(!isValidWordEntry(wrW)||!wrongPicked||wrongPicked==="unknown")return;
    if(wrongRequeued[wrId]){
      /* 本轮再练：原始判分是模糊才需要真正改判；原始已是忘记了不重复计错。
         改判后本轮再出现一次巩固，提示与实际一致 */
      if(wrongRequeued[wrId]!=="unknown"){
        applyWrongGrade(wrW,"unknown",t,vocabView);
        wrongRequeuePending=true; wrongDone=Math.max(0,wrongDone-1);
      }
    }else{
      if(wrongPicked==="known")wrongDone=Math.max(0,wrongDone-1);
      applyWrongGrade(wrW,"unknown",t,vocabView);
      wrongMasteredPending=false; wrongRequeuePending=true;
    }
    recordMastery(vocabView,wrW,"wrong");
    wrongPicked="unknown";
    wrongGradeMsg="↩ "+wrW.word+" 已改判忘记了，回到起点，今天稍后再练";
    saveSoon(); keepScrollOnce=true; render();
  }
  else if(act==="wrong-next"){
    if(!wrongQueue.length||!wrongPicked||Date.now()<advanceLockUntil)return;
    advanceLockUntil=Date.now()+350;
    var wDoneId=wrongQueue.shift();
    if(wrongMasteredPending)removeWrong(vocabView,wDoneId);
    else if(wrongRequeuePending){ wrongRequeued[wDoneId]=wrongPicked||"unknown"; wrongQueue.push(wDoneId); }
    if(!wrongQueue.length){ spellLastFinished="wrong"; spellReviewDismissed=false; progSave("wrong",me,null); }
    wrongPicked=null; wrongGradeMsg=""; wrongMasteredPending=false; wrongRequeuePending=false;
    wrongFlipped=false; cardTab="col"; if(!wrongQueue.length)wrongFocusActive=false;
    saveSoon(); keepScrollOnce=true; aiExPrefetchQueue("wrong"); render();
    if(!wrongQueue.length)toast(wrongDueList(vocabView).length?"🎉 这一组复习完了":"🎉 今日到期错词复习完成");
    else { autoSpeakReady=true; var nextWrong=state.wrong[vocabView][wrongQueue[0]]; if(nextWrong)speakAuto(nextWrong.word); }
  }
  else if(act==="wrong-prev"||act==="wrong-page-next"){
    var wrongShownNow=wrongListMode==="all"?wrongList(vocabView).length:wrongDueList(vocabView).length;
    var wrongPagesNow=Math.max(1,Math.ceil(wrongShownNow/WRONG_PAGE_SIZE));
    wrongPage=Math.min(wrongPagesNow,Math.max(1,wrongPage+(act==="wrong-page-next"?1:-1)));
    render();
  }
  else if(act==="wrong-del"){
    if(!guardOwn(vocabView))return;
    var delId=el.getAttribute("data-id"), wasCurrent=wrongQueue[0]===delId, beforeLen=wrongQueue.length;
    if(!removeWrong(vocabView,delId))return;
    wrongQueue=wrongQueue.filter(function(x){return x!==delId;});
    wrongTotal=Math.max(wrongDone,wrongTotal-(beforeLen-wrongQueue.length));
    if(wasCurrent){ wrongPicked=null; wrongGradeMsg=""; wrongMasteredPending=false; wrongRequeuePending=false; delete wrongRequeued[delId]; }
    saveSoon(); render(); toast("已移出错词本");
  }
  else if(act==="clear-wrong"){
    if(!guardOwn(vocabView))return;
    var wcnt=wrongList(vocabView).length;
    showModal('<h2 style="margin-top:0">清空 '+NAMES[vocabView]+' 的错词本？</h2><p class="muted">将删除 '+NAMES[vocabView]+' 错词本里的全部 <b>'+wcnt+'</b> 个错词，删除后不能恢复。单词本和另一人的错词本不受影响。</p>'+
      '<label class="fl" for="clearConfirmInput">确认清空：输入「清空」二字</label>'+
      '<input id="clearConfirmInput" placeholder="输入 清空" autocomplete="off">'+
      '<div class="row" style="margin-top:14px"><button class="btn coral grow" data-act="clear-wrong-confirm" disabled>确定清空 '+wcnt+' 个</button><button class="btn line grow" data-act="modal-close">取消</button></div>');
  }
  else if(act==="clear-wrong-confirm"){
    if(!guardOwn(vocabView))return;
    if((($("clearConfirmInput")||{}).value||"").trim()!=="清空"){ toast("先输入「清空」二字确认"); return; }
    wrongList(vocabView).forEach(function(w){ removeWrong(vocabView,w.id); });
    wrongQueue=[]; wrongPicked=null; wrongMasteredPending=false; wrongRequeuePending=false; wrongPage=1; progSave("wrong",me,null); closeModal(); saveSoon(); render(); toast("已清空 "+NAMES[vocabView]+" 的错词本");
  }
  /* course */
  else if(act==="course-open"){ stopSpeak();
    courseWeek=+el.getAttribute("data-w"); courseDay=+el.getAttribute("data-d");
    courseMode="detail"; courseSection="goal"; courseTrack="daily"; courseSub=""; tab="course"; render(); scrollTopNow();
  }
  else if(act==="course-next"||act==="course-prev"){ stopSpeak();
    var flatNow=flatLessons();
    var curKey=lessonKeyOf(courseWeek||0,courseDay||1);
    var curIdx=flatNow.findIndex(function(f){return lessonKeyOf(f.week,f.day)===curKey;});
    var targetIdx=curIdx+(act==="course-next"?1:-1);
    if(curIdx<0||targetIdx<0||targetIdx>=flatNow.length){
      toast(act==="course-next"?"已是最后一节课":"已是第一节课"); return;
    }
    courseWeek=flatNow[targetIdx].week; courseDay=flatNow[targetIdx].day;
    courseMode="detail"; courseSection="goal"; tab="course";
    render(); scrollTopNow();
    toast((act==="course-next"?"下一节课：":"上一节课：")+enrichLesson(courseWeek,courseDay).title);
  }
  else if(act==="course-next-step"){ stopSpeak();
    var secIdxNow=COURSE_SECTIONS.findIndex(function(s){return s[0]===courseSection;});
    if(secIdxNow<0||secIdxNow>=COURSE_SECTIONS.length-1)return;
    courseSection=COURSE_SECTIONS[secIdxNow+1][0];
    render(); scrollTopNow();
  }
  else if(act==="course-list"){ stopSpeak(); courseMode="list"; courseTrack="daily"; courseSub=""; tab="course"; render(); scrollTopNow(); }
  else if(act==="course-section"){ stopSpeak(); courseSection=el.getAttribute("data-s"); render(); scrollTopNow(); }
  else if(act==="course-filter"){ courseFilter=el.getAttribute("data-f"); render(); }
  else if(act==="course-week"){ stopSpeak(); courseWeek=+el.getAttribute("data-w"); courseMode="detail"; render(); }
  else if(act==="course-day"){ stopSpeak(); courseDay=+el.getAttribute("data-d"); render(); }
  else if(act==="goto-course"){ stopSpeak(); courseWeek=+el.getAttribute("data-w"); var _p=coursePosition(); courseDay=(courseWeek===_p.week?_p.day:1); courseMode="detail"; courseSection="goal"; courseTrack="daily"; courseSub=""; tab="course"; render(); scrollTopNow(); }
  else if(act==="toggle-zh"){ hideZh=!hideZh; render(); }
  else if(act==="toggle-mean"){ hideMean=!hideMean; render(); }
  else if(act==="toggle-hide-en"){
    var enKey2=el.getAttribute("data-key");
    if(hiddenEn[enKey2])delete hiddenEn[enKey2]; else hiddenEn[enKey2]=1;
    render();
  }
  else if(act==="toggle-hide-en-all"){
    /* 整组开关直接作用到本节每个词的单独状态：全隐藏→全部显示，否则→全部隐藏；
       之后每个词仍可单独点显示/隐藏，互不冲突 */
    var lesNow=currentCourseLesson();
    var allHiddenNow=lesNow.words.every(function(wd){return hiddenEn[lesNow.key+":"+wd.word.toLowerCase()];});
    lesNow.words.forEach(function(wd){
      var k=lesNow.key+":"+wd.word.toLowerCase();
      if(allHiddenNow)delete hiddenEn[k]; else hiddenEn[k]=1;
    });
    render();
  }
  else if(act==="swap-roles"){ roleSwap=!roleSwap; render(); toast(roleSwap?"角色已交换：A = "+NAMES.b+"，B = "+NAMES.a:"角色已换回：A = "+NAMES.a+"，B = "+NAMES.b); }
  else if(act==="stop-speak"){ stopSpeak(); }
  else if(act==="play-dialogue"){
    var plesson=currentCourseLesson();
    speakSeq(plesson.dialogue.map(function(d){return {text:d.en,role:d.who};}),0);
    toast("连播整段对话（"+plesson.dialogue.length+" 句，约 "+Math.ceil(plesson.dialogue.length/2)+" 组 A/B 问答，句间有停顿），点「停止」可中断");
  }
  else if(act==="rec-prev"||act==="rec-next"){
    var recLes=currentCourseLesson();
    recState.lineIdx=Math.max(0,Math.min(recLes.dialogue.length-1,recState.lineIdx+(act==="rec-next"?1:-1)));
    render();
  }
  else if(act==="rec-original"){ speak(el.getAttribute("data-text"),undefined,"course",{role:el.getAttribute("data-role")||undefined}); }
  else if(act==="rec-start"){
    if(recState.recording)return;
    var recLes2=currentCourseLesson();
    var recTarget=recLes2.dialogue[Math.max(0,Math.min(recLes2.dialogue.length-1,recState.lineIdx))];
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||typeof MediaRecorder==="undefined"){
      recState.error="这台设备/浏览器不支持录音（需要麦克风权限和 MediaRecorder）。可以先用点读跟读，或换 Chrome / Safari 打开再试。";
      render(); toast("当前浏览器不支持录音"); return;
    }
    stopSpeak();
    try{ document.querySelectorAll("audio").forEach(function(a){ try{a.pause();}catch(e){} }); }catch(e0){}
    var recConstraints={audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,
      channelCount:1,sampleRate:{ideal:48000}}};
    navigator.mediaDevices.getUserMedia(recConstraints).catch(function(err){
      if(err&&(err.name==="NotAllowedError"||err.name==="SecurityError"))throw err;
      return navigator.mediaDevices.getUserMedia({audio:true}); /* 参数不被支持时回退默认 */
    }).then(function(stream){
      recState.stream=stream; recState.chunks=[]; recState.error=""; recState.boosted=false;
      var recorder=recMakeRecorder(stream);
      recState.recorder=recorder;
      recorder.ondataavailable=function(ev){ if(ev.data&&ev.data.size)recState.chunks.push(ev.data); };
      recorder.onstop=function(){
        clearTimeout(recState.stopTimer);
        recState.recording=false; recStopLevel();
        if(recState.stream){ recState.stream.getTracks().forEach(function(tr){try{tr.stop();}catch(e){}}); recState.stream=null; }
        var blob=new Blob(recState.chunks,{type:(recorder.mimeType||"")});
        recState.forText=recTarget.en; recState.forIdx=recState.lineIdx;
        if(recState.url){ try{URL.revokeObjectURL(recState.url);}catch(e){} recState.url=""; }
        render(); toast("录好了，正在调大音量…");
        recNormalizeBlob(blob,function(out,boosted){
          if(recState.url){ try{URL.revokeObjectURL(recState.url);}catch(e){} }
          recState.url=URL.createObjectURL(out); recState.boosted=!!boosted;
          render(); toast(boosted?"录好了，已自动调大音量，点播放回放":"录好了，点播放回放，再听原音对比");
        });
      };
      recorder.start(250);
      recState.recording=true;
      recState.stopTimer=setTimeout(function(){
        if(recState.recording&&recState.recorder){ try{recState.recorder.stop();}catch(e){} }
      },60000);
      render(); recStartLevel(stream);
    }).catch(function(err){
      recState.recording=false;
      recState.error=(err&&(err.name==="NotAllowedError"||err.name==="SecurityError"))
        ?"麦克风权限被拒绝：请在浏览器或微信的站点设置里允许麦克风，再点「开始录音」。不录音也可以先点读跟读。"
        :"没能打开麦克风（"+(err&&err.name?err.name:"未知错误")+"）。检查麦克风是否被其他应用占用，再重试。";
      render(); toast("麦克风没打开，看录音面板里的提示");
    });
  }
  else if(act==="rec-stop"){
    if(recState.recorder&&recState.recording){ try{recState.recorder.stop();}catch(e){ recState.recording=false; render(); } }
  }
  else if(act==="listen-play"){
    listened[el.getAttribute("data-key")]=1;
    speak(el.getAttribute("data-text"),undefined,"listen");
    render();
  }
  else if(act==="course-check"){
    var ckey=currentCourseKey(), item=el.getAttribute("data-item");
    var prog=ensureCourseProg(ckey,me), now=Date.now();
    prog.checks[item]=checkOn(ckey,me,item)?-now:now; prog.ts=now;
    saveSoon(); render();
    if(checkPct(ckey,me)===100)toast("🎉 本节课全部打勾完成！");
  }
  else if(act==="course-add-word"||act==="course-add-all"){
    var ales=currentCourseLesson(), target=el.getAttribute("data-target");
    var toAdd=act==="course-add-all"?ales.words:ales.words.filter(function(w){return w.word===el.getAttribute("data-word");});
    var ares=importWords(toAdd,[target],t);
    if(ares.added>0)preserveQueue([target]); saveSoon(); render();
    toast(ares.added?("✓ 已加入"+NAMES[target]+"单词本 "+ares.added+" 个"+(ares.skipped?"（已有 "+ares.skipped+" 个跳过）":"")):("这些词已经在"+NAMES[target]+"单词本里了"));
  }
  else if(act==="quiz-reset"){
    var rkey=currentCourseKey(), rkind=el.getAttribute("data-kind");
    var rprog=ensureCourseProg(rkey,me);
    Object.keys(rprog.answers).forEach(function(k){ if(k.indexOf(rkind+"-")===0){
      writeRecTomb(me,"course",rkey+":"+k,rprog.answers[k]&&rprog.answers[k].ts); delete rprog.answers[k]; } });
    Object.keys(listened).forEach(function(k){ if(k.indexOf(rkey+"-"+rkind+"-")===0)delete listened[k]; });
    Object.keys(quizWrongCounted).forEach(function(k){ if(k.indexOf(rkey+"-"+rkind+"-")===0)delete quizWrongCounted[k]; });
    if(rkind==="listen")delete transcriptOpen["course-"+rkey];
    rprog.ts=Date.now(); saveSoon(); render(); toast("已清空这组答案，重新做一遍");
  }
  else if(act==="timer-start"){ timerStart((+el.getAttribute("data-min"))*60); render(); toast("计时开始，专心说英文！"); }
  else if(act==="timer-pause"){
    if(timerState.running){ timerState.remain=timerRemain(); timerStop(); }
    else if(timerState.remain>0){ timerStart(timerState.remain); }
    else toast("先选 5 / 10 / 15 分钟开始计时");
    render();
  }
  else if(act==="timer-reset"){ timerStop(); timerState.remain=600; render(); }
  else if(act==="quiz"){
    var qkey=el.getAttribute("data-key"), qoi=+el.getAttribute("data-oi");
    /* v38.2 首次作答定分：已有答案直接忽略改选，错后改对不算首次答对、不再升掌握级；
       想重练用「重做这组题」清空后作为新一轮重新计分 */
    var qm0=qkey.match(/^(w\d+d\d+)-(listen|quiz|grammar)-(\d+)$/);
    if(qm0&&answerOf(qm0[1],qm0[2],+qm0[3])!==undefined){ render(); return; }
    quizAns[qkey]=qoi;
    var qm=qkey.match(/^(w\d+d\d+)-(listen|quiz|grammar)-(\d+)$/);
    if(qm){
      var qlesson=enrichLesson(+qm[1].match(/^w(\d+)d(\d+)$/)[1],+qm[1].match(/^w(\d+)d(\d+)$/)[2]);
      var qlist=qm[2]==="listen"?qlesson.listening:qm[2]==="grammar"?qlesson.grammarQuiz:qlesson.quiz;
      var qq=qlist[+qm[3]];
      var qprog=ensureCourseProg(qm[1],me);
      var qts=Math.max(Date.now(),((state.recDeleted&&state.recDeleted[recTombKey(me,"course",qm[1]+":"+qm[2]+"-"+qm[3])])||0)+1);
      qprog.answers[qm[2]+"-"+qm[3]]={v:qoi,ts:qts}; qprog.ts=qts;
      if(qq&&qoi===qq.answer&&qq.wrongWord){
        recordMastery(me,qq.wrongWord,"right");
      }
      if(qq&&qoi!==qq.answer&&!quizWrongCounted[qkey]){
        quizWrongCounted[qkey]=1;
        var hit=qq.wrongWord?[qq.wrongWord]:[], added=[];
        hit.forEach(function(w){ recordMastery(me,w,"wrong"); if(addWrong(me,w))added.push(w.word); });
        if(added.length)toast("错题已收进你的错词本："+added.join("、"));
      }
      saveSoon();
    }
    render();
  }
  /* v26 课程中心 / 听力 / 口语 / 考研 */
  else if(act==="course-track"){ courseTrack=el.getAttribute("data-track")==="exam"?"exam":"daily"; courseSub=""; stopSpeak(); render(); scrollTopNow(); }
  else if(act==="dict-go"){ var di=$("dictInput"); if(di)dictQ=di.value; dictLookup(); }
  else if(act==="dict-clear"){ dictQ=""; dictRes=null; dictErr=""; dictBusy=false; dictSeq++; render(); var dc=$("dictInput"); if(dc)dc.focus(); }
  else if(act==="dict-speak"){
    if(!dictRes)return;
    if(dictRes.word)speak(dictRes.word,cardAccent);
    else if(/^[\u4e00-\u9fff]/.test(dictRes.query)||/[\u4e00-\u9fff]/.test(dictRes.query))speak(dictRes.trans,cardAccent,"course");
    else speak(dictRes.query,cardAccent,"course");
  }
  else if(act==="dict-add"){
    if(!dictRes||!dictRes.word)return;
    var dTarget=el.getAttribute("data-target");
    var dRes2=importWords([{word:dictRes.word,phonetic:dictRes.phonetic,meaning:dictRes.meaning}],[dTarget],t);
    if(dRes2.added>0)preserveQueue([dTarget]); saveSoon();
    el.disabled=true; el.textContent="✓ 已在"+NAMES[dTarget]+"本";
    toast(dRes2.added?("✓ "+dictRes.word+" 已加入"+NAMES[dTarget]+"单词本"):("这个词已经在"+NAMES[dTarget]+"单词本里了"));
  }
  else if(act==="course-sub"){ courseTrack="daily"; courseSub=el.getAttribute("data-sub")||""; courseMode="list"; stopSpeak(); render(); /* v40.53 听力/口语按钮点一下直接滚到对应功能卡（在课程中心卡下方，只滚顶看起来没跳转）；课程目录等仍滚顶 */ if(courseSub==="listen")scrollToCard("listenCard"); else if(courseSub==="roleplay")scrollToCard("roleplayCard"); else scrollTopNow(); }
  else if(act==="exam-ocr-ask"){
    var ek=el.getAttribute("data-kind"), etext=(examOcrDraft[ek]||"").trim();
    var eta=$("examOcr-"+ek); if(eta)etext=eta.value.trim();
    if(!etext){ toast("先拍照识别或粘贴文字"); return; }
    aiDraftChat=(EXAM_OCR_KINDS[ek]?EXAM_OCR_KINDS[ek].prompt:"")+etext.slice(0,1800);
    stopSpeak(); tab="course"; courseTrack="daily"; courseSub="ai"; courseMode="list"; render(); scrollTopNow();
    toast("已带到 AI 老师，点发送开始讲解");
  }
  else if(act==="exam-module"){ stopSpeak(); courseTrack="exam"; examModule=el.getAttribute("data-m")||"home"; examTopic=""; render(); scrollTopNow(); }
  else if(act==="exam-topic"){ stopSpeak(); examTopic=el.getAttribute("data-id")||""; render(); scrollTopNow(); }
  else if(act==="exam-show"){ var sid=el.getAttribute("data-id"); examShow[sid]=!examShow[sid]; render(); }
  else if(act==="exam-vocab"){ stopSpeak(); vocabCat=el.getAttribute("data-cat")||"all"; vocabView=me; listLimit=20; tab="vocab"; render(); scrollTopNow(); }
  else if(act==="rec-pick"){
    var rfield=el.getAttribute("data-field"), rkey2=el.getAttribute("data-key"), roi=+el.getAttribute("data-oi");
    /* v38.2 首次作答定分：已有记录忽略改选，不重复升降掌握级；重做整组才是新一轮 */
    if(recGet(rfield,rkey2)){ render(); return; }
    recSet(rfield,rkey2,{v:roi});
    /* 考研题答错：有对应单词的进错词本并降掌握级 */
    var allQ=[];
    EXAM_GRAMMAR.forEach(function(g){g.quiz.forEach(function(q,i){allQ.push([g.id+"-"+i,q]);});});
    EXAM_LONG.forEach(function(g){g.quiz.forEach(function(q,i){allQ.push([g.id+"-"+i,q]);});});
    EXAM_READING.quiz.forEach(function(q,i){allQ.push([EXAM_READING.id+"-"+i,q]);});
    var hitQ=allQ.filter(function(x){return x[0]===rkey2;})[0];
    if(hitQ&&hitQ[1].wrongWord){
      if(roi===hitQ[1].answer)recordMastery(me,hitQ[1].wrongWord,"right");
      else{ recordMastery(me,hitQ[1].wrongWord,"wrong");
        if(addWrong(me,hitQ[1].wrongWord))toast("错题已收进你的错词本："+hitQ[1].wrongWord.word); }
      saveSoon();
    }
    render();
  }
  else if(act==="rec-reset"){
    var rf2=el.getAttribute("data-field"), rp2=el.getAttribute("data-prefix");
    if(state[rf2]&&state[rf2][me])Object.keys(state[rf2][me]).forEach(function(k){ if(k.indexOf(rp2+"-")===0)recDelete(rf2,k); });
    if(rf2==="listenRecords")delete transcriptOpen["ls-"+rp2.replace(/-quiz$/,"")];
    saveSoon(); render(); toast("已清空这组答案，重新做一遍");
  }
  else if(act==="transcript-toggle"){ var tk=el.getAttribute("data-key"); transcriptOpen[tk]=!transcriptOpen[tk]; render(); }
  else if(act==="ls-set"){ lsState.set=+el.getAttribute("data-i"); lsState.paused=false; stopSpeak(); render(); }
  else if(act==="ls-toggle"){ var lk=el.getAttribute("data-k"); lsState[lk]=!lsState[lk]; render(); }
  else if(act==="ls-play-all"){
    if(!ttsOK()){ toast("当前浏览器不支持语音合成"); return; }
    lsState.paused=false; lsState.playing=true;
    speakSeq(LISTEN_SETS[lsState.set].lines.map(function(l){return {text:l[1],role:l[0]};}),0,undefined,undefined,"listen");
    render(); toast("播放整段（语音合成朗读），可暂停或逐句重播");
  }
  else if(act==="ls-play-line"){
    if(!ttsOK()){ toast("当前浏览器不支持语音合成"); return; }
    lsState.paused=false;
    var _line=LISTEN_SETS[lsState.set].lines[+el.getAttribute("data-i")];
    speak(_line[1],undefined,"listen",{role:_line[0]});
    render();
  }
  else if(act==="ls-pause"){
    if(!voiceUI.busy){ toast("还没有在播放，先点「播放整段」或逐句播放"); return; }
    togglePauseSpeak(); lsState.paused=voiceUI.paused;
    render();
  }
  else if(act==="ls-stop"){ lsState.paused=false; lsState.playing=false; stopSpeak(); render(); }
  else if(act==="ls-fill-check"){
    var fi=+el.getAttribute("data-i"), fset=LISTEN_SETS[lsState.set], fb=fset.blanks[fi];
    if(recGet("listenRecords",fset.id+"-fill-"+fi)){ toast("首次成绩已记录，不能改答案刷分；重做整组请用理解测试的重做"); return; }
    var fin=(($("lsFill"+fi)||{}).value||"").trim();
    if(!fin){ toast("先填入听到的词"); return; }
    var fok=normEn(fin)===normEn(fb.word);
    var prevFill=recGet("listenRecords",fset.id+"-fill-"+fi);
    var wrongCounted=!!(prevFill&&prevFill.wrongCounted);
    recSet("listenRecords",fset.id+"-fill-"+fi,{text:fin,ok:fok,wrongCounted:wrongCounted||!fok});
    /* v38.5 同一填空反复判错只记一次错次，可改对重练但不刷错词次数 */
    if(!fok&&!wrongCounted){ addWrong(me,{word:fb.word,phonetic:"",meaning:"听力填空错词（"+fset.title+"）"}); saveSoon(); }
    render(); toast(fok?"✅ 填对了":"❌ 再听一遍，正确答案已显示");
  }
  else if(act==="ls-dict-check"){
    var dset=LISTEN_SETS[lsState.set];
    if(recGet("listenRecords",dset.id+"-dict")){ toast("首次听写成绩已记录，不能照抄原句改分"); return; }
    var dtext=(($("lsDict")||{}).value||"").trim();
    if(!dtext){ toast("先写下听到的句子"); return; }
    var dres=dictScore(dset.lines[dset.dictation][1],dtext);
    recSet("listenRecords",dset.id+"-dict",{text:dtext,ok:dres.score===100,score:dres.score,hit:dres.hit,total:dres.total});
    render(); toast(dres.score===100?"🎉 听写全对":"听写得分 "+dres.score+"%，对照原句看词序、漏词和拼写");
  }
  else if(act==="rp-scen"){ stopSpeak(); rpReset(+el.getAttribute("data-i")); aiDraftSpeak=""; aiSpeakVoiceMsg=""; render(); }
  else if(act==="rp-start"){
    var rscen=ROLEPLAYS[rpState.scen];
    rpState.step=0; rpState.done=false; rpState.feedback=null; rpState.mine=[]; rpState.draft=""; rpState.showHint=false;
    rpState.log=[{who:"ai",text:rscen.opening}];
    render(); if(ttsOK())speak(rscen.opening,undefined,"course",{queue:true,role:"B"});
  }
  else if(act==="rp-hint"){ rpState.showHint=!rpState.showHint; render(); }
  else if(act==="rp-voice"){
    var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){ rpState.voiceMsg=SR_HINT; render(); return; }
    try{
      var rec=new SR(); rec.lang="en-US"; rec.interimResults=false; rec.maxAlternatives=1;
      rpState.voiceMsg="正在听，请说英文…"; render();
      rec.onresult=function(ev){
        var txt=ev.results[0][0].transcript;
        rpState.draft=txt; rpState.voiceMsg="识别到："+txt+"（可修改后发送）"; render();
      };
      rec.onerror=function(ev){ rpState.voiceMsg="语音识别没成功（"+(ev.error||"未知")+"），请用键盘麦克风听写输入，或打字回答。"; render(); };
      rec.start();
    }catch(e){ rpState.voiceMsg="语音识别启动失败，请用键盘麦克风听写输入，或打字回答。"; render(); }
  }
  else if(act==="rp-send"){
    var scen2=ROLEPLAYS[rpState.scen], step2=scen2.steps[rpState.step];
    var ans=(($("rpInput")||{}).value||rpState.draft||"").trim();
    if(!ans){ toast("先用英文回答一句"); return; }
    rpState.log.push({who:"me",text:ans}); rpState.mine.push(ans);
    rpState.draft=""; rpState.showHint=false; rpState.voiceMsg="";
    var lowAns=" "+ans.toLowerCase()+" ";
    var matched=step2.keys.some(function(k){
      if(k.indexOf(" ")>=0||k.indexOf("-")>=0)return lowAns.indexOf(k)>=0;
      return new RegExp("\\b"+k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(s|es|ed|ing)?\\b").test(ans.toLowerCase());
    });
    if(matched){
      if(rpState.step>=scen2.steps.length-1){
        rpState.log.push({who:"ai",text:step2.ok});
        rpState.done=true; rpState.feedback=rpFeedback(scen2);
        recSet("speakRecords",scen2.id,{log:rpState.log.slice(0,20),issues:rpState.feedback.length,
          practiceId:"speak:"+scen2.id+":local:"+uid(),practiceTs:Date.now()});
        render(); if(ttsOK())speak(step2.ok,undefined,"course",{queue:true,role:"B"});
        toast("对话完成，看下面的反馈");
      }else{
        rpState.log.push({who:"ai",text:step2.ok});
        rpState.step++;
        render(); if(ttsOK())speak(step2.ok,undefined,"course",{queue:true,role:"B"});
      }
    }else{
      rpState.log.push({who:"ai",text:step2.no});
      render(); if(ttsOK())speak(step2.no,undefined,"course",{queue:true,role:"B"});
      toast("对方没听懂，按提示换个说法再试");
    }
  }
  else if(act==="trans-save"){
    var tid=el.getAttribute("data-id"), ttext=(($("trans-"+tid)||{}).value||"").trim();
    if(!ttext){ toast("先写下你的译文"); return; }
    transDraft[me+":"+tid]=ttext; examShow[tid]=true;
    recSet("examRecords",tid,{text:ttext,
      practiceId:"trans:preset:"+tid+":"+statHash(statNormText(ttext)),practiceTs:Date.now()});
    draftClearIf(me,"trans",tid,{text:ttext});
    render(); toast("译文已保存，对照参考译文和自查清单");
  }
  else if(act==="trans-check"){
    var tcid=el.getAttribute("data-id")+"-check-"+el.getAttribute("data-i");
    var curCk=recGet("examRecords",tcid);
    recSet("examRecords",tcid,{v:curCk&&curCk.v?0:1});
    render();
  }
  else if(act==="write-score"){
    var wid=el.getAttribute("data-id"), wtext=(($("write-"+wid)||{}).value||"").trim();
    if(!wtext){ toast("先写作文再评分"); return; }
    var W2=EXAM_WRITE.filter(function(x){return x.id===wid;})[0];
    var scored=scoreWriting(W2,wtext);
    writeDraft[me+":"+wid]=wtext;
    recSet("examRecords",wid,{text:wtext,score:{got:scored.score,full:W2.score,
      pct:Math.round(scored.score/W2.score*100)},report:scored.report,
      practiceId:"essay:preset:"+wid+":"+statHash(statNormText(wtext)),practiceTs:Date.now()});
    draftClearIf(me,"write",wid,{text:wtext});
    render(); toast("评分完成："+scored.score+" / "+W2.score+"，依据在作文下方");
  }
  /* AI (v30) */
  else if(act==="ai-open"){ stopSpeak(); tab="course"; courseTrack="daily"; courseSub="ai"; courseMode="list"; render(); scrollToCard("aiTeacherCard"); }
  else if(act==="ai-send"){ aiSendChat((($("aiChatInput")||{}).value||aiDraftChat||"").trim()); }
  else if(act==="ai-quick"){ aiSendChat(el.getAttribute("data-q")||""); }
  else if(act==="ai-retry"){ aiRetryChat(); }
  else if(act==="ai-word"){ aiAskWord(el.getAttribute("data-word")||""); }
  else if(act==="ai-copy"){ copyText(el.getAttribute("data-text")||"",el.getAttribute("data-ok")||"已复制"); }
  else if(act==="ai-speak-mode"){ stopSpeak(); rpMode=el.getAttribute("data-mode")==="local"?"local":"ai"; render(); }
  else if(act==="ai-speak-start"){ aiStartSpeak(ROLEPLAYS[rpState.scen]); }
  else if(act==="ai-speak-send"){ aiSendSpeak((($("aiSpeakInput")||{}).value||aiDraftSpeak||"").trim()); }
  else if(act==="ai-speak-voice"){ aiSpeakVoice(); }
  else if(act==="ai-speak-end"){ aiEndSpeak(); }
  else if(act==="ai-speak-retry"){ aiRetrySpeak(); }
  else if(act==="ai-correct"){
    var wid2=el.getAttribute("data-id"), wtext2=(($("write-"+wid2)||{}).value||"").trim();
    if(!wtext2){ toast("先写作文再批改"); return; }
    var W3=EXAM_WRITE.filter(function(x){return x.id===wid2;})[0];
    writeDraft[me+":"+wid2]=wtext2; aiCorrect(W3,wtext2);
  }
  else if(act==="ai-translate"){
    var tid2=el.getAttribute("data-id"), ttext2=(($("trans-"+tid2)||{}).value||"").trim();
    if(!ttext2){ toast("先写下你的译文再批改"); return; }
    var T3=EXAM_TRANS.filter(function(x){return x.id===tid2;})[0];
    transDraft[me+":"+tid2]=ttext2; aiTranslate(T3,ttext2);
  }
  else if(act==="essay-open"){ stopSpeak(); tab="course"; courseSub="essay"; courseMode="list"; render(); scrollToCard("essayCard"); }
  else if(act==="essay-type"){ essayLoadDraft(); essayType=essayTypeOf(el.getAttribute("data-id")).id;
    var _ed=draftLoad(me,"essay",essayType);
    essayDraft=_ed?{topic:_ed.topic||"",req:_ed.req||"",text:_ed.text||"",chart:_ed.chart||null}:{topic:"",req:"",text:"",chart:null};
    draftSaveSoon(me,"essay","__last",{type:essayType});
    essayLocalMsg=""; render(); }
  else if(act==="essay-gen"){ essayGenerate(el.getAttribute("data-id")); }
  else if(act==="essay-preset"){
    var Wp=EXAM_WRITE.filter(function(x){return x.id===el.getAttribute("data-id");})[0];
    if(Wp){ essayLoadDraft(); essayType=Wp.id==="write-small"?"small":"big";
      var _pd=draftLoad(me,"essay",essayType);
      essayDraft=_pd?{topic:_pd.topic||"",req:_pd.req||"",text:_pd.text||"",chart:_pd.chart||null}:{topic:"",req:"",text:"",chart:null};
      essayDraft.topic=Wp.prompt;
      essayDraft.req="建议 "+Wp.min+"–"+Wp.max+" 词，满分 "+Wp.score+" 分。";
      essayDraftPersist();
      essayLocalMsg=""; render(); toast("题目已填好，写完正文点开始批改"); setTimeout(function(){ var el=$("essayCard"); if(el)try{el.scrollIntoView({behavior:"smooth",block:"start"});}catch(e){} },60); }
  }
  else if(act==="essay-grade"){
    essayLoadDraft();
    essayDraft.topic=(($("essayTopic")||{}).value||essayDraft.topic||"");
    essayDraft.req=(($("essayReq")||{}).value||essayDraft.req||"");
    essayDraft.text=(($("essayText")||{}).value||essayDraft.text||"");
    essayGrade(essayPayloadFromDraft());
  }
  else if(act==="essay-retry"){ essayGrade(essayLastPayload||essayPayloadFromDraft()); }
  else if(act==="essay-save"){ essaySaveCurrent(); }
  else if(act==="essay-copy-opt"){
    var recC=recGet("aiRecords",el.getAttribute("data-key"));
    var opt=recC?(recC.optimized||essayOptimizedOf(recC.report)):"";
    if(opt)copyText(opt,"修改后全文已复制");
    else if(recC&&recC.report)copyText(recC.report,"没找到修改后全文段落，已复制批改全文");
    else toast("还没有可复制的批改结果");
  }
  else if(act==="essay-history"){ essayHistOpen=!essayHistOpen; render(); }
  else if(act==="essay-view"){ var vk=el.getAttribute("data-key"); essayViewId=essayViewId===vk?"":vk; render(); }
  else if(act==="essay-load"){
    var recL=recGet("aiRecords",el.getAttribute("data-key"));
    if(recL){ essayDraftFor=me; essayType=essayTypeOf(recL.type).id;
      essayDraft={topic:recL.topic||"",req:recL.req||"",text:recL.text||"",chart:recL.chart||null}; essayDraftPersist();
      essayLocalMsg=""; render(); scrollTopNow(); toast("已载入，改完点重新批改"); }
  }
  else if(act==="essay-new"){
    essayDraftFor=me; essayDraft={topic:"",req:"",text:"",chart:null}; draftSave(me,"essay",essayType,null); essayLocalMsg=""; delete aiErr.essay;
    render(); scrollTopNow(); toast("新作文：选类型、填题目，开始写吧");
  }
  else if(act==="essay-local"){
    essayLoadDraft();
    var textL=(($("essayText")||{}).value||essayDraft.text||"").trim();
    if(!textL){ toast("先写作文再评分"); return; }
    var Tl=essayTypeOf(essayType);
    var scoredL=scoreWriting({min:Tl.min,max:Tl.max,score:Tl.score},textL);
    essayLocalMsg="本地规则评分（兜底，非 AI 批改）：\n"+scoredL.report;
    render(); toast("本地评分完成："+scoredL.score+" / "+Tl.score);
  }
  else if(act==="trg-open"){ stopSpeak(); tab="course"; courseSub="trans"; courseMode="list"; render(); scrollToCard("trgCard"); }
  else if(act==="trg-type"){ trgLoadDraft(); trgType=trgTypeOf(el.getAttribute("data-id")).id;
    var _td=draftLoad(me,"trg",trgType);
    trgDraft=_td?{src:_td.src||"",dst:_td.dst||""}:{src:"",dst:""};
    draftSaveSoon(me,"trg","__last",{type:trgType});
    render(); }
  else if(act==="trg-preset"){
    var Xp=EXAM_TRANS.filter(function(x){return x.id===el.getAttribute("data-id");})[0];
    if(Xp){ trgLoadDraft(); trgType="exam";
      var _xd=draftLoad(me,"trg",trgType);
      trgDraft=_xd?{src:_xd.src||"",dst:_xd.dst||""}:{src:"",dst:""};
      trgDraft.src=Xp.en; trgDraftPersist();
      render(); toast("原文已填好，写完译文点开始批改"); setTimeout(function(){ var el=$("trgCard"); if(el)try{el.scrollIntoView({behavior:"smooth",block:"start"});}catch(e){} },60); }
  }
  else if(act==="trg-grade"){
    trgLoadDraft();
    trgDraft.src=(($("trgSrc")||{}).value||trgDraft.src||"");
    trgDraft.dst=(($("trgDst")||{}).value||trgDraft.dst||"");
    trgGrade(trgPayloadFromDraft());
  }
  else if(act==="trg-retry"){ trgGrade(trgLastPayload||trgPayloadFromDraft()); }
  else if(act==="trg-save"){ trgSaveCurrent(); }
  else if(act==="trg-copy-opt"){
    var recT=recGet("aiRecords",el.getAttribute("data-key"));
    var optT=recT?(recT.optimized||trgOptimizedOf(recT.report)):"";
    if(optT)copyText(optT,"优化译文已复制");
    else if(recT&&recT.report)copyText(recT.report,"没找到优化译文段落，已复制批改全文");
    else toast("还没有可复制的批改结果");
  }
  else if(act==="trg-history"){ trgHistOpen=!trgHistOpen; render(); }
  else if(act==="trg-view"){ var tvk=el.getAttribute("data-key"); trgViewId=trgViewId===tvk?"":tvk; render(); }
  else if(act==="trg-load"){
    var recTL=recGet("aiRecords",el.getAttribute("data-key"));
    if(recTL){ trgDraftFor=me; trgType=trgTypeOf(recTL.type).id;
      trgDraft={src:recTL.src||"",dst:recTL.dst||""}; trgDraftPersist();
      render(); scrollTopNow(); toast("已载入，改完点重新批改"); }
  }
  else if(act==="trg-new"){
    trgDraftFor=me; trgDraft={src:"",dst:""}; draftSave(me,"trg",trgType,null); delete aiErr.trg;
    render(); scrollTopNow(); toast("新一篇：选类型、贴原文，开始译吧");
  }
  else if(act==="grade-force"){
    var _gp=gradeForcePending; gradeForcePending=null; closeModal();
    if(_gp){ if(_gp.kind==="essay")essayGrade(_gp.payload,true);
      else if(_gp.kind==="trg")trgGrade(_gp.payload,true);
      else if(_gp.kind==="correct")aiCorrect(_gp.item,_gp.text,true);
      else if(_gp.kind==="translate")aiTranslate(_gp.item,_gp.text,true); }
  }
  else if(act==="ai-clear"){
    var ck=el.getAttribute("data-key");
    showModal('<h2 style="margin-top:0">清空这段 AI 记录？</h2><p class="muted">只清你自己的这份，'+NAMES[partner()]+' 的记录不受影响。清空后不能恢复。</p>'+
      '<div class="row"><button class="btn coral grow" data-act="ai-clear-confirm" data-key="'+esc(ck)+'">确定清空</button><button class="btn line grow" data-act="modal-close">取消</button></div>');
  }
  else if(act==="ai-clear-confirm"){
    var ck2=el.getAttribute("data-key");
    aiDeleteRecord(ck2); /* v37.4 写墓碑再删键，同步后不复活 */
    delete aiErr[ck2]; aiDraftSpeak=""; aiSpeakVoiceMsg=""; closeModal(); saveSoon(); render(); toast("已清空");
  }
  /* records */
  else if(act==="data-view"){ dataView=el.getAttribute("data-sel")==="b"?"b":"a"; render(); }
  else if(act==="rec-section"){ recSection=el.getAttribute("data-sec")||"overview"; render(); var appEl2=$("app"); if(appEl2)appEl2.style.minHeight=""; window.scrollTo(0,0); }
  else if(act==="stats-range"){ statsRange=+el.getAttribute("data-range")||0; render(); }
  else if(act==="review-view"){ reviewView=el.getAttribute("data-sel")==="me"?me:partner(); render(); }
  else if(act==="review-save"){
    var monday=mondayOf(t);
    if(!state.reviews[monday])state.reviews[monday]={};
    var rvGood=$("rvGood").value.trim(),rvStuck=$("rvStuck").value.trim(),rvNext=$("rvNext").value.trim();
    if(!rvGood&&!rvStuck&&!rvNext){
      /* v38.4 三栏全空保存 = 删除本周复盘：写墓碑再删键，旧设备合并不能复活 */
      var oldRv=state.reviews[monday][me];
      writeRecTomb(me,"reviews",monday,oldRv&&oldRv.ts);
      delete state.reviews[monday][me];
      saveSoon(); render(); toast("本周复盘已清空"); return;
    }
    var rvTs=Math.max(Date.now(),((state.recDeleted&&state.recDeleted[recTombKey(me,"reviews",monday)])||0)+1);
    state.reviews[monday][me]={good:rvGood,stuck:rvStuck,next:rvNext,ts:rvTs};
    saveSoon(); render(); toast("本周复盘已保存，"+NAMES[partner()]+" 能看到");
  }
  else if(act==="ach-add"){
    var days=parseInt($("achDays").value,10), reward=($("achReward").value||"").trim();
    if(!days||days<1){ toast("先填天数"); return; }
    if(!reward){ toast("写一下奖励事情"); return; }
    state.achievements.push({id:uid(),days:days,reward:reward,ts:Date.now()});
    state.achievements.sort(function(x,y){return x.days-y.days;});
    saveSoon(); render(); toast("成就已添加：连击 "+days+" 天解锁");
  }
  else if(act==="ach-del"){
    var aid=el.getAttribute("data-id");
    state.achievements=state.achievements.filter(function(a){return a.id!==aid;});
    state.achDeleted[aid]=Math.max(Date.now(),(state.achDeleted[aid]||0)+1); saveSoon(); render(); toast("成就已删除");
  }
  else if(act==="ach-edit"){
    var a=state.achievements.filter(function(x){return x.id===el.getAttribute("data-id");})[0]; if(!a)return;
    showModal('<h2 style="margin-top:0">编辑成就</h2>'+
      '<label class="fl" for="editAchDays">共同连击天数</label><input id="editAchDays" type="number" min="1" max="3650" value="'+a.days+'">'+
      '<label class="fl" for="editAchReward">奖励事情</label><input id="editAchReward" value="'+esc(a.reward)+'" maxlength="80">'+
      '<div class="row" style="margin-top:16px"><button class="btn grow" data-act="ach-edit-save" data-id="'+a.id+'">保存</button><button class="btn line grow" data-act="modal-close">取消</button></div>');
  }
  else if(act==="ach-edit-save"){
    var a2=state.achievements.filter(function(x){return x.id===el.getAttribute("data-id");})[0]; if(!a2)return;
    var nd=parseInt($("editAchDays").value,10), nr=($("editAchReward").value||"").trim();
    if(!nd||nd<1||!nr){ toast("天数和奖励都要填"); return; }
    a2.days=nd; a2.reward=nr; a2.ts=Date.now();
    state.achievements.sort(function(x,y){return x.days-y.days;});
    closeModal(); saveSoon(); render(); toast("成就已更新");
  }
});
document.addEventListener("keydown",function(e){
  if(e.target&&e.target.id==="spellInput"&&(e.key==="Enter"||e.keyCode===13)){
    e.preventDefault();
    var spellCheckBtn=document.querySelector('[data-act="spell-check"]'); if(spellCheckBtn)spellCheckBtn.click();
  }
  if(e.key==="Escape"||e.keyCode===27){ if(wordPop)closeWordPop(); else closeModal(); }
  if(e.target&&e.target.id==="dictInput"&&(e.key==="Enter"||e.keyCode===13)){
    e.preventDefault(); dictQ=e.target.value; dictLookup();
  }
  if(e.target&&e.target.id==="obRoom"&&(e.key==="Enter"||e.keyCode===13)){
    e.preventDefault();
    var jb=$("obJoin"); if(jb&&!jb.disabled)jb.click();
  }
});
document.addEventListener("input",function(e){
  if(e.target&&e.target.id==="clearConfirmInput"){
    var okClear=e.target.value.trim()==="清空";
    document.querySelectorAll('[data-act="clear-confirm"],[data-act="clear-wrong-confirm"]').forEach(function(b){ b.disabled=!okClear; });
  }
  if(e.target&&e.target.id==="spellInput"&&spellQuiz){ spellQuiz.draft=e.target.value; saveSpellProgress(); }
  if(e.target&&e.target.id==="obRoom"){
    e.target.classList.remove("ob-bad");
    var oe=$("obError"); if(oe)oe.style.display="none";
  }
});
document.addEventListener("change",function(e){
  if(e.target.classList&&e.target.classList.contains("spell-check")){
    spellSel[e.target.getAttribute("data-word")]=!!e.target.checked;
    updateSpellSelCount();
    return;
  }
  if(e.target.id==="dailyDateInput"&&e.target.value){
    var dv=e.target.value, dt=todayStr();
    dailyDate=dv>dt?dt:dv; render();
  }
  if((e.target.id==="ocrFile"||e.target.id==="ocrCamera")&&e.target.files&&e.target.files[0]){
    var ocrF=e.target.files[0]; e.target.value=""; importOpen=true; ocrRecognize(ocrF);
  }
  if(e.target.classList&&e.target.classList.contains("ocr-input")&&e.target.files&&e.target.files[0]){
    var ocrF2=e.target.files[0], ocrT=e.target.getAttribute("data-ocr-target"); e.target.value="";
    ocrRecognize(ocrF2,ocrT);
  }
  if(e.target.id==="importFile"&&e.target.files&&e.target.files[0]){
    var file=e.target.files[0], reader=new FileReader(), fileRoom=room, fileGen=roomGen, fileMe=me;
    reader.onload=function(){
      if(fileRoom!==room||fileGen!==roomGen||fileMe!==me){ toast("房间或身份已切换，文件导入已取消，请重新选择"); return; }
      var parsed=parseImportText(String(reader.result||""));
      if(!parsed.length){ toast("文件里没识别到单词"); return; }
      importPreview=parsed; importPreviewRoom=room; importPreviewGen=roomGen; importPreviewMe=me; render(); toast("已从文件识别到 "+parsed.length+" 个单词，请确认导入");
    };
    reader.readAsText(file);
  }
});
window.addEventListener("online",function(){ resetSyncBackoff(); clearTimeout(saveTimer); if(dirty)doSave(); else pollRemote(0); });
/* v39.3 只对需键盘输入的文本框/文本域做聚焦滚动，日期/文件/复选/单选等控件不滚动；
   延迟执行前确认焦点仍在原输入框，快速切换时不滚错位置 */
/* v40.46 点拼写发音/自动发音开关时阻止默认失焦：输入框保持焦点，键盘不撤下去；
   只拦 pointerdown/mousedown 的默认行为，click 照常触发发音与开关 */
["pointerdown","mousedown"].forEach(function(ev){ document.addEventListener(ev,function(e){
  var b=(e.target&&e.target.closest)?e.target.closest('[data-keep-focus="1"],[data-act="auto-speak"][data-where="spell"]'):null;
  if(b&&$("spellInput")&&document.activeElement===$("spellInput"))e.preventDefault();
}); });
document.addEventListener("focusin",function(e){ var t=e.target; if(!t||t.id==="spellInput")return; /* v40.44 拼写框不自动居中滚动，否则中文意思被顶没 */
  var textTypes={text:1,search:1,email:1,tel:1,url:1,password:1,number:1};
  if(t.tagName==="TEXTAREA"||(t.tagName==="INPUT"&&textTypes[String(t.type||"text").toLowerCase()])){
    setTimeout(function(){ if(document.activeElement!==t)return; try{t.scrollIntoView({block:"center",behavior:"smooth"});}catch(err){} },320);
  } });
/* v40.44 visualViewport 适配：键盘弹起时把可见高度/偏移写进 CSS 变量，
   拼写专注容器随之缩到键盘上方，中文/音标固定可见；无 visualViewport 时回退 100dvh */
var vvLastH=-1,vvLastTop=-1,vvKbWas=null;
function syncVisualViewport(){
  var vv=window.visualViewport, root=document.documentElement;
  if(!vv){ root.style.removeProperty("--vv-h"); root.style.removeProperty("--vv-top"); document.body.classList.remove("kb-open"); return; }
  /* v40.57 iPhone 滑动时地址栏收放会连续触发 visualViewport scroll/resize：
     值没变不写 CSS 变量（免得每帧重排）；拼写内层回顶只在键盘刚弹起那一次做，
     以前键盘开着时每次事件都把内层滚回顶部，滑动就跳 */
  var h=Math.round(vv.height),top=Math.round(vv.offsetTop||0);
  if(h!==vvLastH){ vvLastH=h; root.style.setProperty("--vv-h",h+"px"); }
  if(top!==vvLastTop){ vvLastTop=top; root.style.setProperty("--vv-top",top+"px"); }
  var kb=window.innerHeight-vv.height>120;
  if(kb!==vvKbWas){
    vvKbWas=kb;
    document.body.classList.toggle("kb-open",kb);
    if(kb){ var b=document.querySelector(".sf-body.sf-ask"); if(b)b.scrollTop=0; }
  }
}
if(window.visualViewport){ window.visualViewport.addEventListener("resize",syncVisualViewport); window.visualViewport.addEventListener("scroll",syncVisualViewport); }
window.addEventListener("resize",syncVisualViewport); syncVisualViewport();
function flushOnHide(){ if(room&&state){ cacheSave(); if(dirty||localVersion>syncedVersion)doSave(); } }
document.addEventListener("visibilitychange",function(){ if(document.hidden){ stopSpeak(); flushOnHide(); } else { resetSyncBackoff(); pollRemote(0); } });
window.addEventListener("pagehide",function(){ stopSpeak(); flushOnHide(); });

/* ---------- init ---------- */
/* v40.71 先用本地数据渲染首屏，数据/同步后台加载不阻塞；预加载必须在 state 就绪后 */
try{
if(room&&me&&!urlRoomMismatch){
  vocabView=me; reviewView=me; dataView=me;
  var cachedInit=cacheLoad();
  state=cachedInit||defaultState();
  /* v38.6 同 joinRoom：pull 前不预填共同设置默认值，云端优先 */
  if(cachedInit)markDirty();
  resetQueue(); render(); setSync("同步中…",false);
  doSave().then(function(){ resetQueue(); render(); });
}else{
  state=defaultState(); render();
}
}catch(err){
  try{
    var _app=document.getElementById("app");
    if(_app)_app.innerHTML='<div class="card"><h2>页面没显示出来</h2><p class="muted">数据还在本机，没有丢。点下面重新加载试试；还不行就把这页截图发给小何。</p><p style="margin-top:12px"><button class="btn" onclick="location.reload()">重新加载</button></p></div>';
    window.__duoBooted=true;
  }catch(_){}
}
try{ loadDataAll(["WORD_PACKS",dailyDataName(coursePosition().week)]); }catch(e){}
setInterval(pollRemote,25000); /* v40.63 轮询 25 秒一次 check，hidden 时 pollRemote 内暂停 */
window.addEventListener("offline",function(){ if(room)setSync("离线待同步",true); });
/* 学习时长计时：页面打开且可见时累积秒数，满 60 秒记 1 分钟进同步状态（只记自己那份）。
   不满一分钟的余数存本机，下次打开接着算；正在输入（复盘/拼写等）时先攒着不落盘，
   免得同步重渲染把没保存的输入冲掉。 */
var studySecRemain=-1, studyLastTick=0, studyRemainLoadedKey="";
function studyRemainKey(){ return "duo:studySec:"+room+":"+me+":"+todayStr(); }
function studyTick(){
  if(!state||!room||!me||document.hidden){ studyLastTick=0; return; }
  var now=Date.now();
  if(studySecRemain<0||studyRemainLoadedKey!==studyRemainKey()){
    /* v38.5 余数按 房间+人+日期 隔离，切身份/房间/跨日重新加载，不串人；
       攒满一小时不丢，折算成分钟落盘 */
    studyRemainLoadedKey=studyRemainKey();
    studySecRemain=parseInt(storeGet(studyRemainKey())||"0",10);
    if(!(studySecRemain>=0&&isFinite(studySecRemain)))studySecRemain=0;
    studyLastTick=0;
  }
  if(studyLastTick)studySecRemain+=Math.min(20,(now-studyLastTick)/1000);
  studyLastTick=now;
  if(studySecRemain<60){ storeSet(studyRemainKey(),String(Math.floor(studySecRemain))); return; }
  var ae=document.activeElement;
  if(ae&&/^(TEXTAREA|INPUT|SELECT)$/.test(ae.tagName)){ storeSet(studyRemainKey(),String(Math.floor(studySecRemain))); return; }
  var mins=Math.floor(studySecRemain/60);
  studySecRemain-=mins*60;
  storeSet(studyRemainKey(),String(Math.floor(studySecRemain)));
  if(!state.studyTime)state.studyTime={a:{},b:{}};
  if(!state.studyTime[me])state.studyTime[me]={};
  var t=todayStr();
  state.studyTime[me][t]=Math.min(1440,(state.studyTime[me][t]||0)+mins);
  saveSoon(true); /* 学习时长后台记账，静默保存不闪同步中 */
}
setInterval(studyTick,10000);


