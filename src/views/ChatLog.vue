<template><section><PageHeading title="聊天记录"><span class="pill"><UiIcon name="shield" :size="12"/>只读浏览</span><button class="btn" :disabled="loading||exporting" @click="openExport"><UiIcon name="download" :size="14"/>导出记录</button></PageHeading>
<div class="chat-page">
  <aside ref="sessionPicker" class="chat-session-rail" aria-labelledby="chat-sessions-title">
    <h2 id="chat-sessions-title">会话 <span class="count">{{ workspace.sessions.length }}</span></h2>
    <label class="search-field"><UiIcon name="search" :size="15"/><input v-model="sessionQuery" type="search" placeholder="搜索会话" aria-label="筛选会话"/></label>
    <div class="session-choices"><StatePanel v-if="workspace.loading" kind="loading"/><StatePanel v-else-if="workspace.errors.sessions" kind="error" title="会话读取失败" :description="workspace.errors.sessions" @retry="reloadWorkspace"/><template v-else><button v-for="session in shownSessions.slice(0,sessionLimit)" :key="session.id" class="chat-side-item" :class="{selected:talkers.length===1&&talkers[0]===session.id}" :aria-pressed="talkers.length===1&&talkers[0]===session.id" @click="selectSession(session)"><UiAvatar :name="session.name" :group="session.kind==='room'" small/><div><strong class="truncate">{{ session.name }}</strong><p class="truncate">{{ session.preview||'查看聊天记录' }}</p></div><time>{{ formatTime(session.lastMessageTime,true) }}</time></button></template>
      <p v-if="!workspace.loading&&!workspace.errors.sessions&&!shownSessions.length" class="scope-note">没有匹配的会话。也可以在筛选中输入对象 ID。</p>
      <button v-if="shownSessions.length>sessionLimit" class="btn btn-ghost" @click="showMoreSessions">显示更多会话</button>
    </div>
  </aside>
  <section class="chat-results" aria-labelledby="chat-results-title">
    <div class="conversation-heading"><h2 id="chat-results-title" ref="resultsHeading" tabindex="-1">{{ currentName }}</h2><button class="btn btn-ghost btn-square" aria-label="复制当前对象 ID" :disabled="!talkers.length" @click="copyText(talkers.join(','))"><UiIcon name="copy" :size="15"/></button><button class="btn btn-ghost btn-square" aria-label="刷新当前记录" :disabled="loading||!searched" @click="loadMessages(page)"><UiIcon name="refresh" :size="16"/></button></div>
    <form class="conversation-search" @submit.prevent="search"><label class="search-field"><UiIcon name="search" :size="16"/><input v-model="keyword" placeholder="搜索消息关键词…" aria-label="消息关键词" type="search"/></label><button class="btn btn-primary" type="submit" :disabled="loading">搜索</button><button class="btn" type="button" @click="openFilters"><UiIcon name="filter" :size="14"/>筛选<span v-if="filterCount" class="count">{{ filterCount }}</span></button></form><div v-if="startDate||endDate||extraKeywords.length" class="result-note">{{ startDate||'不限开始日期' }} — {{ endDate||'不限结束日期' }}<template v-if="extraKeywords.length"> · {{ isLocal?'本地索引':'本页' }}{{ matchMode==='all'?'全部':'任意' }}匹配：{{ extraKeywords.join('、') }}</template><button class="text-button" style="margin-left:10px" @click="resetFilters">清除筛选</button></div><p v-if="!isLocal && extraKeywords.length" class="scope-note">追加关键词仅筛选当前页，不代表全部匹配结果。<template v-if="searched&&!loading&&!error"> 本页匹配 {{ visibleLogs.length }} 条。</template></p><p v-if="pageNotice" class="scope-note" role="status">{{ pageNotice }}</p><div class="conversation-messages" :aria-busy="loading"><StatePanel v-if="loading" kind="loading"/><StatePanel v-else-if="error" kind="error" title="这段记录暂时无法读取" :description="error" @retry="retryMessages"/><StatePanel v-else-if="!searched" title="选择会话或搜索" description="从会话列表打开聊天，或输入关键词搜索。"/><StatePanel v-else-if="!visibleLogs.length" title="没有找到匹配的记录" description="尝试减少筛选条件；如果设置了本页筛选，也可继续翻页。"/><template v-else><template v-for="(message,index) in visibleLogs" :key="`${message.id||message.time}-${index}`"><div v-if="index===0||dateKey(message.time)!==dateKey(visibleLogs[index-1].time)" class="day-divider"><span>{{ dateKey(message.time)||'日期未知' }}</span></div><article class="message-row" :class="{self:message.isSelf}"><UiAvatar :name="message.senderName" small/><div class="message-column"><div class="message-meta"><strong>{{ message.senderName }}</strong><time>{{ formatTime(message.time,true) }}</time></div><div class="message-bubble"><MessageContent :message="message" :content="message.content" :keywords="highlights"/></div></div></article></template></template></div><UiPager v-if="searched&&!error" :page="page" :size="pageSize" :total="total" :has-next="hasNext" :busy="loading" jump @change="changePage"/>
  </section>
</div>
<UiDialog v-model="filtersOpen" title="筛选聊天记录"><form id="chat-filter-form" class="filter-grid" @submit.prevent="applyFilters"><label class="field"><span>开始日期</span><input v-model="draft.start" type="date" :max="draft.end||undefined"/></label><label class="field"><span>结束日期</span><input v-model="draft.end" type="date" :min="draft.start||undefined"/></label><label class="field field-full"><span>聊天对象 ID（可多个）</span><textarea v-model="draft.talkers" rows="2" placeholder="ID 之间用逗号分隔；留空查询所有对象"/><p>也可以输入后端支持的备注名、昵称或群名称。</p></label><label class="field field-full"><span>{{ isLocal?'本地索引追加关键词':'本页追加关键词筛选' }}</span><input v-model="draft.extra" placeholder="例如：设计, 交互"/><p>{{ isLocal?'对整个已导入索引执行匹配。未解码正文不会被当作有效搜索内容。':'仅对当前加载页执行匹配。全量关键词查询请使用主搜索框。' }}</p></label><label class="field"><span>{{ isLocal?'索引匹配规则':'本页匹配规则' }}</span><select v-model="draft.mode"><option value="all">全部匹配（AND）</option><option value="any">任意匹配（OR）</option></select></label><label class="field"><span>每页加载数量</span><select v-model.number="draft.size"><option v-for="n in [20,50,100,200]" :key="n" :value="n">{{ n }} 条</option></select></label><p v-if="filterError" class="error-text field-full" role="alert">{{ filterError }}</p></form><template #footer><button class="btn" @click="filtersOpen=false">取消</button><button class="btn btn-primary" type="submit" form="chat-filter-form">应用筛选<UiIcon name="arrow" :size="14"/></button></template></UiDialog><UiDialog v-model="exportOpen" title="导出聊天记录">
  <form id="chat-export-form" class="filter-grid" @submit.prevent="exportMessages">
    <label class="field"><span>导出格式</span><select v-model="exportFormat" :disabled="exporting"><option value="csv">CSV 表格</option><option value="json">JSON 数据</option><option value="text">纯文本</option></select></label>
    <label class="field"><span>导出范围</span><select v-model="exportScope" :disabled="exporting"><option value="page" :disabled="!visibleLogs.length">当前可见页</option><option value="query">按查询导出</option></select></label>
    <template v-if="exportScope==='query'">
      <label class="field"><span>开始日期</span><input v-model="exportDraft.start" type="date" :max="exportDraft.end||undefined" :required="!!exportDraft.end" :disabled="exporting" aria-describedby="export-date-hint"/></label>
      <label class="field"><span>结束日期</span><input v-model="exportDraft.end" type="date" :min="exportDraft.start||undefined" :required="!!exportDraft.start" :disabled="exporting" aria-describedby="export-date-hint"/></label>
      <p id="export-date-hint" class="muted field-full">日期都留空则不限日期；沿用聊天对象与关键词。</p>
      <label class="field field-full"><span>条数上限</span><input v-model="exportDraft.count" type="number" min="1" step="1" placeholder="留空不限条数" :disabled="exporting" aria-describedby="export-count-hint"/><p id="export-count-hint">大量记录可能耗时并占用浏览器内存。</p></label>
    </template>
  </form>
  <p class="scope-note">文件含聊天内容，请妥善保存。</p>
  <p v-if="exportError" class="error-text" role="alert">{{ exportError }}</p>
  <p v-if="exporting" class="scope-note" role="status">已准备 {{ exportProgress }} 条，正在读取…</p>
  <template #footer><button class="btn" @click="closeExport">{{ exporting?'停止导出':'取消' }}</button><button class="btn btn-primary" type="submit" form="chat-export-form" :disabled="exporting"><UiIcon name="download" :size="14"/>下载文件</button></template>
</UiDialog></section></template>
<script>
import { ref,reactive,computed,watch,onMounted,onUnmounted,nextTick } from 'vue'
import { useRoute } from 'vue-router'
import api from '@/api'
import { isLocal } from '@/data-sources/source'
import { workspace,loadWorkspace,copyText,notify } from '@/lib/workspace'
import { demoEnabled,clock } from '@/lib/demo'
import { dateKey,formatTime,toDate,csvString,download } from '@/lib/data'
import { exportOptions,exportQuery } from '@/lib/chat-export.mjs'
import { latestChatPage } from '@/lib/chat-pagination.mjs'
import UiIcon from '@/components/ui/UiIcon.vue'
import UiAvatar from '@/components/ui/UiAvatar.vue'
import UiDialog from '@/components/ui/UiDialog.vue'
import UiPager from '@/components/ui/UiPager.vue'
import PageHeading from '@/components/ui/PageHeading.vue'
import StatePanel from '@/components/ui/StatePanel.vue'
import MessageContent from '@/components/MessageContent.vue'
export default {name:'ArchiveChatLog',components:{UiIcon,UiAvatar,UiDialog,UiPager,PageHeading,StatePanel,MessageContent},setup(){
 const route=useRoute(),sessionQuery=ref(''),keyword=ref(''),appliedKeyword=ref(''),talkers=ref([]),startDate=ref(''),endDate=ref(''),extraKeywords=ref([]),matchMode=ref('all'),page=ref(1),pageSize=ref(20),total=ref(null),rawLogs=ref([]),loading=ref(false),searched=ref(false),error=ref(''),filtersOpen=ref(false),exportOpen=ref(false),filterError=ref(''),exportError=ref(''),exporting=ref(false),exportFormat=ref('csv'),exportScope=ref('page'),sessionPicker=ref(null),resultsHeading=ref(null),sessionLimit=ref(12)
 const draft=reactive({start:'',end:'',talkers:'',extra:'',mode:'all',size:20})
 const exportDraft=reactive({start:'',end:'',count:''}),exportProgress=ref(0)
 const pageNotice=ref('')
 let sequence=0,alive=true,exportController=null,requestedPage=null
 const split=value=>String(value||'').split(/[,，\n]/).map(s=>s.trim()).filter(Boolean)
 const shownSessions=computed(()=>workspace.sessions.filter(s=>(s.name+' '+s.id).toLowerCase().includes(sessionQuery.value.toLowerCase())))
 watch(sessionQuery,()=>{sessionLimit.value=12})
 const currentSession=computed(()=>talkers.value.length===1?workspace.sessions.find(s=>s.id===talkers.value[0]||s.name===talkers.value[0]):null)
 const currentName=computed(()=>currentSession.value?.name||(talkers.value.length===1?talkers.value[0]:talkers.value.length?`${talkers.value.length} 个聊天对象`:'全部聊天记录'))
 const matchKeywords=(logs,words,mode)=>words.length?logs.filter(log=>words[mode==='all'?'every':'some'](word=>log.content.toLowerCase().includes(word))):logs
 const matchLocal=logs=>isLocal.value?logs:matchKeywords(logs,extraKeywords.value.map(w=>w.toLowerCase()),matchMode.value)
 const visibleLogs=computed(()=>matchLocal(rawLogs.value).slice().sort((a,b)=>(toDate(a.time)?.getTime()||0)-(toDate(b.time)?.getTime()||0)))
 const highlights=computed(()=>[appliedKeyword.value,...extraKeywords.value].filter(Boolean)),hasNext=computed(()=>rawLogs.value.length>=pageSize.value),filterCount=computed(()=>Number(!!startDate.value||!!endDate.value)+Number(extraKeywords.value.length>0)+Number(talkers.value.length>1))
 const params=()=>({...(isLocal.value?{keywords:extraKeywords.value,match:matchMode.value}:{}),talker:talkers.value.join(','),keyword:appliedKeyword.value,time:startDate.value&&endDate.value?`${startDate.value}~${endDate.value}`:startDate.value||endDate.value||'',limit:pageSize.value})
 const loadMessages=async(target=null)=>{
   const current=++sequence, query=params(), size=pageSize.value
   if(!isLocal.value&&!demoEnabled&&!query.time)query.time='all'
   const isCurrent=()=>alive&&current===sequence
   const fetchPage=async(offset,limit)=>{
     if(!isCurrent())throw new DOMException('查询已替换','AbortError')
     return api.getChatLogs({...query,offset,limit})
   }
   requestedPage=target;loading.value=true;searched.value=true;error.value='';pageNotice.value=''
   try{
     const response=target===null?await latestChatPage(fetchPage,size):{ page:target,...await fetchPage((target-1)*size,size) }
     if(!isCurrent())return false
     if(target>1&&!response.data.length){
       pageNotice.value=`第 ${target} 页没有记录，仍显示第 ${page.value} 页。`
       return true
     }
     page.value=response.page
     rawLogs.value=response.data
     total.value=response.total??(target===null?null:total.value)
     if(response.latestUnavailable)pageNotice.value='无法自动定位末页。可按日期缩小范围，或输入页码跳转。'
     return true
   }catch(e){
     if(!isCurrent())return false
     error.value=e.message;rawLogs.value=[];total.value=null
     return true
   }finally{if(isCurrent())loading.value=false}
 }
 const retryMessages=()=>loadMessages(requestedPage)
 const search=()=>{appliedKeyword.value=keyword.value.trim();return loadMessages()}
 const chooseSession=session=>{talkers.value=[session.id];return search()}
 const selectSession=async session=>{
   if(!await chooseSession(session))return
   await nextTick()
   resultsHeading.value?.focus({preventScroll:true})
   resultsHeading.value?.scrollIntoView({block:'nearest'})
 }
 const showMoreSessions=async()=>{
   const previousLimit=sessionLimit.value
   sessionLimit.value+=12
   await nextTick()
   sessionPicker.value?.querySelectorAll('.chat-side-item')[previousLimit]?.focus()
 }
 const changePage=async target=>{
   resultsHeading.value?.focus({preventScroll:true})
   if(!await loadMessages(target))return
   await nextTick()
   resultsHeading.value?.scrollIntoView({block:'start'})
 }
 const openFilters=()=>{Object.assign(draft,{start:startDate.value,end:endDate.value,talkers:talkers.value.join(', '),extra:extraKeywords.value.join(', '),mode:matchMode.value,size:pageSize.value});filterError.value='';filtersOpen.value=true}
 const applyFilters=()=>{if((draft.start&&!draft.end)||(!draft.start&&draft.end)){filterError.value='请同时填写开始和结束日期，或者全部留空。';return}if(draft.start&&draft.end&&draft.start>draft.end){filterError.value='开始日期不能晚于结束日期。';return}startDate.value=draft.start;endDate.value=draft.end;talkers.value=split(draft.talkers);extraKeywords.value=split(draft.extra);matchMode.value=draft.mode;pageSize.value=draft.size;filtersOpen.value=false;search()}
 const resetFilters=()=>{startDate.value='';endDate.value='';extraKeywords.value=[];search()}
 const applyRoute=()=>{const q=route.query||{};talkers.value=split(Array.isArray(q.talker)?q.talker.join(','):q.talker);keyword.value=String(q.keyword||'');if(q.talker||q.keyword)search()}
 watch(()=>[route.query?.talker,route.query?.keyword],applyRoute)
 const openExport=()=>{
   Object.assign(exportDraft,{start:startDate.value,end:endDate.value,count:''})
   exportScope.value=visibleLogs.value.length?'page':'query'
   exportError.value='';exportOpen.value=true
 }
 const closeExport=()=>{exportController?.abort();exportOpen.value=false}
 watch(exportOpen,open=>{if(!open)exportController?.abort()})
 const exportMessages=async()=>{
   if(exporting.value)return
   const controller=new AbortController(),format=exportFormat.value,scope=exportScope.value
   const {signal}=controller,parts=[],local=isLocal.value,http=!local&&!demoEnabled
   const fields=[{key:'senderName',label:'发送者'},{key:'senderId',label:'发送者ID'},{key:'time',label:'时间'},{key:'content',label:'内容'}]
   const append=rows=>{
     if(format==='csv')parts.push(new Blob([(parts.length?'\r\n':'')+csvString(rows,fields,!parts.length)]))
     else if(format==='json')parts.push(new Blob([(parts.length?',\n':'[\n')+rows.map(row=>JSON.stringify(row)).join(',\n')]))
     else parts.push(new Blob([(parts.length?'\n\n':'')+rows.map(l=>`${l.senderName}(${l.senderId}) ${formatTime(l.time)}\n${l.content}`).join('\n\n')]))
     exportProgress.value+=rows.length
   }
   exportController=controller;exporting.value=true;exportError.value='';exportProgress.value=0
   try{
     if(scope==='page'){
       if(visibleLogs.value.length)append(visibleLogs.value)
     }else{
       const {time,maxRows}=exportOptions({...exportDraft,http}),query={...params(),time}
       if(http&&!query.talker)throw new Error('HTTP 服务需要聊天对象，请先选择会话。')
       const words=extraKeywords.value.map(w=>w.toLowerCase()),mode=matchMode.value
       // Upstream can return unstable offsets when multiple talkers share a query.
       const targets=http?[...new Set(talkers.value)]:[query.talker]
       for(const talker of targets){
         await exportQuery({fetchPage:api.getChatLogs,query:{...query,talker},maxRows:maxRows-exportProgress.value,
           keep:local?undefined:rows=>matchKeywords(rows,words,mode),append,signal,trustedTotal:!http})
         if(exportProgress.value>=maxRows)break
       }
     }
     signal.throwIfAborted()
     if(!exportProgress.value){exportError.value='没有可导出的记录。';return}
     if(format==='json')parts.push('\n]\n')
     const mime={csv:'text/csv;charset=utf-8',json:'application/json',text:'text/plain;charset=utf-8'}[format]
     const filename=`chatlog-${scope==='query'?'查询结果':'当前页'}-${dateKey(clock())}.${format==='text'?'txt':format}`
     download(new Blob(parts,{type:mime}),filename)
     exportOpen.value=false;notify(`已导出 ${exportProgress.value} 条记录`)
   }catch(e){if(!signal.aborted)exportError.value=e.message}
   finally{exportController=null;exporting.value=false}
 }
 onMounted(async()=>{applyRoute();await loadWorkspace();if(alive&&(demoEnabled||isLocal.value)&&!searched.value&&workspace.sessions.length)chooseSession(workspace.sessions[0])});onUnmounted(()=>{alive=false;sequence++;exportController?.abort()})
 return {isLocal,workspace,sessionQuery,shownSessions,keyword,appliedKeyword,talkers,startDate,endDate,extraKeywords,matchMode,page,pageSize,total,rawLogs,visibleLogs,loading,searched,error,currentName,currentSession,highlights,hasNext,filterCount,filtersOpen,exportOpen,filterError,exportError,exporting,exportFormat,exportScope,exportDraft,exportProgress,openExport,closeExport,sessionPicker,sessionLimit,resultsHeading,draft,dateKey,formatTime,copyText,selectSession,showMoreSessions,changePage,loadMessages,retryMessages,pageNotice,search,openFilters,applyFilters,resetFilters,exportMessages,reloadWorkspace:()=>loadWorkspace(true)}
}}
</script>

<style scoped>
.chat-page {
  display: grid;
  grid-template-columns: clamp(180px, 21vw, 260px) minmax(0, 1fr);
  gap: clamp(14px, 2vw, 28px);
  align-items: start;
}
.chat-session-rail {
  position: sticky;
  inset-block-start: 16px;
  min-width: 0;
  padding-inline-end: 12px;
  border-inline-end: 1px solid var(--line);
}
.chat-session-rail h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-block-end: 8px;
  font-size: 15px;
}
.chat-session-rail > .search-field { min-width: 0; max-width: none; margin-block-end: 8px; }
.session-choices {
  max-block-size: max(10rem, calc(100dvh - 8rem));
  overflow-y: auto;
  scrollbar-width: thin;
  padding: 3px;
}
.session-choices .chat-side-item { margin: 0; min-height: 44px; padding-block: 8px; }
.session-choices .chat-side-item:not(.selected):hover { background: var(--soft); }
.session-choices .scope-note { padding-block: 8px; }
.chat-results { min-width: 0; }
.conversation-heading { display: flex; align-items: center; gap: 4px; }
.conversation-heading h2 {
  flex: 1;
  min-width: 0;
  font-size: clamp(18px, 2vw, 25px);
  line-height: 1.3;
  overflow-wrap: anywhere;
  scroll-margin-block-start: 16px;
}
.conversation-heading h2:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.conversation-search {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 10px 0;
}
.conversation-search .search-field { min-width: min(100%, 8rem); max-width: none; }
.conversation-search button { flex: none; }
.chat-page .result-note { padding-inline: 0; }
.conversation-messages { padding-block: 5px 0; }
.conversation-messages .state-panel { min-height: 170px; }
.conversation-messages .message-row { margin: 0 0 14px; max-width: 100%; flex-direction: row; }
.conversation-messages .message-meta { flex-direction: row; }
.conversation-messages .message-column { text-align: start; flex: 1; }
.conversation-messages .message-bubble { max-inline-size: min(100%, 76ch); }
.chat-page .ui-pager { padding-inline: 0; }
@media (max-width: 640px) {
  .chat-page { grid-template-columns: minmax(0, 1fr); }
  .chat-session-rail {
    position: static;
    padding: 0 0 8px;
    border-inline-end: 0;
    border-block-end: 1px solid var(--line);
  }
  .session-choices { max-block-size: clamp(7rem, 24dvh, 12rem); }
}
@media (max-width: 480px) {
  .conversation-search .search-field { padding-inline: 7px; }
  .conversation-search .btn { padding-inline: 8px; }
}
</style>
