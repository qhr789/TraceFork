(() => {
"use strict";
const F=window.TraceFork,R=window.TF_RESULTS;
const $=s=>document.querySelector(s);
const main=$("#main"),tabs=$("#tabs");
const modes={learn:"自测诊断",studio:"反例工坊",class:"课堂讲评",results:"实验数据"};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pct=(a,b=1)=>b?(100*a/b).toFixed(1)+"%":"未测";
const fmt=a=>a.toLocaleString("en-US");
const rule=(d,k)=>F.SPACE[d].rules[k];
const asText=(q,v)=>q.domain==="cache"?F.hex(v):v;
const pair=q=>q.a.map(x=>asText(q,x)).join(q.domain==="lower"?", ":" → ");
const modeName=strict=>strict?"审慎复核":"快速筛查";
const badge=(s,kind="")=>`<span class="badge ${kind}">${s}</span>`;
const tag=(s)=>`<span class="stamp">${s}</span>`;
const btn=(act,label,classes="",extra="")=>`<button type="button" data-act="${act}" class="${classes}" ${extra}>${label}</button>`;
const actionLink=(act,label,extra="")=>btn(act,label,"text plain",extra);
const eclass=(v)=>v>=20?"success":"muted";
const ref=(d,id)=>F.banks[d].byId.get(id);
function uid(){return Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,"0")).join("");}
function init(d,strict=false){
  return {id:uid(),domain:d,strict,history:[],demo:false,transfer:null,guide:null,transferId:null};
}
const sessions={cache:init("cache"),lower:init("lower"),page:init("page")};
const studios={
  cache:{q:{domain:"cache",a:[0,8,1],b:2,s:1,e:2},wrong:"byte",step:2},
  lower:{q:{domain:"lower",a:[1,3,3,5],x:3},wrong:"early",step:0},
  page:{q:{domain:"page",a:[1,2,3,2,1,4],f:3},wrong:"lru",step:5}
};
const classes={
  cache:{reports:[],demo:false,brief:null},
  lower:{reports:[],demo:false,brief:null},
  page:{reports:[],demo:false,brief:null}
};
let mode="learn",d="cache",configured=false,scenario=1,analyticStrict=false;
let noticeTimer;
function notice(s){clearTimeout(noticeTimer);$("#notice").textContent=s;noticeTimer=setTimeout(()=>$("#notice").textContent="",3300);}
function help(title,body){$("#helpBody").innerHTML=`<h2>${title}</h2>${body}`;$("#help").showModal();}
function scrollToBlock(id){document.getElementById(id)?.scrollIntoView({block:"start"});}
function domainChoice(){return `<div class="seg" aria-label="选择学科">${Object.entries(F.SPACE).map(([k,v])=>btn("domain",v.name,"",`data-key="${k}" aria-pressed="${d===k}"`)).join("")}</div>`;}
function intro(title,caption,section,side=domainChoice()){
  return `<section class="intro"><div>${tag(section)}<h1>${title}</h1><p>${caption}</p></div>${side}</section>`;
}
function refreshStatus(){
  const st=$("#status");
  st.textContent=configured?"元景已配置":"本地规则";
  st.setAttribute("aria-label",st.textContent+"，点此查看隐私与接入说明");
}
if((location.protocol==="http:"||location.protocol==="https:")&&["localhost","127.0.0.1","[::1]"].includes(location.hostname)){
  fetch("/api/status",{cache:"no-store"}).then(r=>r.json()).then(v=>{
    configured=v.configured===true;refreshStatus();
    if($("#aiStart"))$("#aiStart").disabled=!configured;
    if($("#aiMode"))$("#aiMode").textContent=configured?"已配置，待调用验证":"本地模式";
    if($("#classAiStart"))$("#classAiStart").disabled=!configured;
    if($("#classAiMode"))$("#classAiMode").textContent=configured?"已配置，待调用验证":"本地模式";
  }).catch(()=>{configured=false;refreshStatus();});
}
refreshStatus();
function formula(q){
  return q.domain==="cache"?
    `块号 = ⌊地址 ÷ ${2**q.b}⌋；组号 = 块号 mod ${2**q.s}；标记 = ⌊块号 ÷ ${2**q.s}⌋。只读，每次访问一个字节；命中后更新 LRU。`:
    q.domain==="page"?
    `共 ${q.f} 个空页框（框 0 至框 ${q.f-1}），指针初指框 0。新页装入与命中均置访问位 R=1（命中不动指针）；缺页替换时从指针起将 R=1 清 0 前移，遇首个 R=0 换出并将指针移向下一框。`:
    `区间从 [0,n) 开始；中点向下取整。若 a[mid] &lt; x，令 l = mid + 1；否则令 r = mid。最终返回 l。`;
}
function meta(q){
  return `<div class="meta">${q.domain==="cache"?
    `<span>块大小 <b>${2**q.b} B</b></span><span>组数 <b>${2**q.s}</b></span><span>每组 <b>${q.e} 行</b></span><span>策略 <b>LRU</b></span>`:
    q.domain==="page"?
    `<span>页框数 <b>F = ${q.f}</b></span><span>初态 <b>空框 · 新装入 R=1</b></span><span>策略 <b>Clock 循环扫描</b></span>`:
    `<span>目标 <b>x = ${q.x}</b></span><span>长度 <b>n = ${q.a.length}</b></span><span>下标从 <b>0</b> 开始</span>`}</div>`;
}
function tape(q){
  const isSeq=q.domain!=="lower";
  const arrow='<span class="arrow" aria-hidden="true"><svg viewBox="0 0 32 14"><path d="M1 7h28m-6-6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></span>';
  const head=q.domain==="cache"?["按顺序读取 · 十六进制","READ TRACE"]:
    q.domain==="page"?["按顺序访问页面 · 页号","CLOCK TRACE"]:["非递减数组 · 数值与下标","LOWER BOUND"];
  return `<div class="tape"><div class="tapeHead"><span>${head[0]}</span><span class="mono">${head[1]}</span></div>
    <div class="tokens ${q.a.length>4?"long":""} ${isSeq?"":"binary"}">
    ${q.a.map((n,i)=>`<span class="token ${isSeq&&i===q.a.length-1?"last":""}"><strong>${asText(q,n)}</strong><em>${isSeq?(i===q.a.length-1?"待判断":"#"+(i+1)):"["+i+"]"}</em></span>`).join(isSeq?arrow:"")}</div></div>`;
}
function choices(q,kind="answer") {
  const isC=q.domain==="cache",isP=q.domain==="page";
  const txt={H:"Hit",M:"Miss",E:"Miss + Eviction"};
  const cls=isC?"":isP?"pageChoices":"binaryChoices";
  return `<div class="choices ${cls}" role="group" aria-label="选择作答">${F.options(q).map((v,i)=>btn(kind,
   `<kbd>${String.fromCharCode(65+i)}</kbd><span>${isC||isP?F.label(q,v):v}</span>${isC?`<span class="end mono small">${txt[v]}</span>`:""}`,
   "choice",`data-val="${v}" aria-label="${String.fromCharCode(65+i)} · ${F.label(q,v)}"`)).join("")}</div>`;
}
function strands(s,st){
  const ids=F.keys(d),n=ids.length;
  const valid=new Set(st.compatible);
  const paths=ids.map((id,i)=>{
    const y=12+i*(90/(n-1)),ok=valid.has(id),
      dest=ok?57+(st.compatible.indexOf(id)-(valid.size-1)/2)*Math.min(11,83/valid.size):y;
    const color=ok?"#256c57":"#aab9af";
    const x=ok?267:146;
    return `<path d="M12 ${y} C89 ${y},96 ${dest},${x} ${dest}" fill="none" stroke="${color}" stroke-width="${ok?1.8:1.35}" ${ok?"":'stroke-dasharray="4 5"'}/><circle cx="12" cy="${y}" r="4.5" fill="${color}"/><circle cx="${x}" cy="${dest}" r="${ok?"#b9652a":color}"/>`;
  }).join("");
  return `<svg class="paths" viewBox="0 0 280 114" role="img" aria-label="${n} 条规则中有 ${valid.size} 条与所有有效作答相符">${paths}</svg>`;
}
function evidence(s,st){
  return `<article class="card evidence"><div class="row between"><h3>还说得通的规则</h3><span class="big mono">${st.compatible.length}<small> / ${F.keys(d).length}</small></span></div>
  ${strands(s,st)}
  <div class="legend"><span>候选推理规则</span><span>仍与作答一致</span></div>
  ${s.history.length?`<ol class="history">${s.history.map(x=>`<li><span>${x.id}</span><span>${F.label(ref(d,x.id),x.answer)}</span></li>`).join("")}</ol>`:""}
  <p class="small mt">${st.compatible.length===0?"已有回答不能被同一条规则解释。继续作答，结束时可回看冲突的题。":st.compatible.length===1?"只剩一种解释也可能是巧合。再用不同输入检验。":s.history.length?"下一题优先让这些候选规则给出不同答案，暂不揭示对错。":"一次作答未必能说明你是怎么想的。系统会用你的选择决定下一题。"}</p></article>`;
}
function modeControl(s){return `<div class="seg">${[false,true].map(v=>btn("strict",modeName(v),"",`data-strict="${v}" aria-pressed="${s.strict===v}"`)).join("")}</div>`;}
function learn(){
  const s=sessions[d],h=s.history,st=F.posterior(d,h,s.strict);
  if(st.done)return report(s,st);
  const q=F.choose(d,h,st);
  const ruleLabel=d==="cache"?"读题规则与地址公式":d==="page"?"读题规则与扫描约定":"读题规则与区间约定";
  return intro("同一道错题，可能有两种想法。","先预测，再用不同输入检验。全程 3 至 6 题，答完再看推演。","01  /  自测诊断")+
  `<div class="grid"><section class="card task">
    <div class="row between"><div class="row">${badge("第 "+(h.length+1)+" 题")}<span class="number muted">${q.id}</span></div>
    <div class="progress" aria-label="最多六题">${Array.from({length:F.MAX},(_,i)=>`<i class="${i<h.length?"on":i===h.length?"curr":""}"></i>`).join("")}</div></div>
    <h2>${F.task(q)}</h2>${meta(q)}${tape(q)}${choices(q)}
    <div class="tools"><div class="row">${actionLink("skip","暂不确定")}${h.length?actionLink("undo","撤回上一题"):""}</div>
    <span class="small">${h.length?btn("reset","重新开始","tight"):"可用字母键选择"}</span></div>
    <details class="mt"><summary class="small">${ruleLabel}</summary><p>${formula(q)}</p></details>
    </section><aside class="stack">${evidence(s,st)}
    <section class="card"><div class="row between"><h3>${h.length?modeName(s.strict):"选择筛查方式"}</h3>${actionLink("threshold","判定依据")}</div>
    ${h.length?"":`<div class="mt8">${modeControl(s)}</div>`}
    <p class="small mt8">${s.strict?"在快速筛查的基础上，增加对随机猜答的检验。用于需要更谨慎的场景。":"适合课前热身。结果只是一种待验证的推理假设，不用于打分。"}</p>
    <div class="line"></div><div class="row between"><span class="small">想先看一条完整路径？</span>${actionLink("demo","演示样例 →")}</div></section>
    </aside></div>`;
}
function witnessView(q,wrong,w){
  if(!w)return `<p class="note warm">两条规则在这个输入上的末次输出相同，不能凭它区分。换一个输入再试。</p>`;
  const a=F.run(w.q),b=F.run(w.q,wrong);
  return `<div class="row between"><h3>最短区分子序列</h3>${badge(q.a.length+" → "+w.q.a.length+" 项")}</div>
  <div class="witness">${q.a.map((v,i)=>w.indices.includes(i)?`<span class="keep">${asText(q,v)}</span>`:`<del>${asText(q,v)}</del>`).join("")}</div>
  <p class="small">保持原次序和参数，只删除输入项。${q.a.length===w.q.a.length?"再删任何一项，都无法保持两条规则的输出不同。":"保留的输入已足够让两条规则给出不同结果。"}</p>
  <div class="splitStatus mt"><div class="state"><span class="small">标准规则</span><div class="value">${F.label(w.q,a)}</div><p>${F.explain(w.q)}</p></div>
  <div class="state alt"><span class="small">对照 · ${rule(q.domain,wrong)[0]}</span><div class="value">${F.label(w.q,b)}</div><p>${rule(q.domain,wrong)[1]}</p></div></div>`;
}
function intervention(s){
  const p=F.plans(d,s.history),ai=s.guide;
  const strategy=p.strategies.find(z=>z.id===ai?.strategy)||p.strategies[0];
  const ck=p.checkpoints.find(z=>z.step===ai?.step)||p.checkpoints[0];
  const needs={concept:"概念区分",process:"推演步骤",boundary:"边界条件",review:"变式巩固"};
  const ph=d==="cache"?"地址不同，就一定要再占一格吗？":d==="page"?"页 1 刚才又命中过一次，为什么还是被换出了？":"碰到相等元素，为什么不能直接返回？";
  return `<section class="card" id="coach">
    <div class="row between"><h3>提示怎么选</h3>${ai?badge("联通元景 · 已返回"):`<span class="badge neutral" id="aiMode">${configured?"已配置，待调用验证":"本地模式"}</span>`}</div>
    <p class="mt8"><strong class="highlight">${strategy.name}</strong>　${strategy.hint}</p>
    ${ai?`<p class="small mt8">元景选择：${needs[ai.intent]} · ${ck.mark}<br>${ck.fact}</p><p class="mini mt8">只显示经本地校验的策略和题号。教学文字来自规则库。</p>`:""}
    ${s.transfer?"":`<details class="mt" id="aiPanel"><summary>用元景分析一句自述</summary>
    <p>模型从预先验证的观察点、提示策略和三道迁移题中各选一项，不生成判分依据。</p>
    <label class="field mt8"><span>你当时怎么想？不要写姓名、账号或联系方式。</span><textarea id="thought" maxlength="140" rows="3" placeholder="例如：${ph}"></textarea></label>
    <label class="check"><input type="checkbox" id="consent">我同意本次将自述及题目、规则证据发给联通元景，可能消耗账户额度。</label>
    ${btn("guide","让元景选择提示","primary tight",'id="aiStart" '+(configured?"":"disabled"))}
    <p class="mini" id="aiNote">${configured?"自述不写入导出文件。":"未启用云端。使用本地提示不需要密钥。"} ${actionLink("status","如何配置")}</p></details>`}
  </section>`;
}
function report(s,st){
  const h=s.history,c=F.caseFor(d,h,s.strict),wrong=c.wrong,found=st.settled;
  const same=found&&st.best.id==="truth",best=rule(d,st.best.id),conflict=F.conflict(d,h);
  const heading=found?(same?"这组答案符合标准规则。":"值得复查："+best[0]+"。"):"证据不足，暂不判断。";
  const sub=found?(same?"这只说明本轮与标准规则一致。用一个高频易混反例检验边界。":"这是本轮最相符的规则，不等于你一定这样思考。请用下面的反例核对。"):conflict.length?"没有一条预设规则能解释全部有效作答。先重看冲突，再练一道题。":"作答不足、仍有多种解释，或尚未达到复核门槛。以下仅作示范，不是诊断。";
  const t=c.transfer.find(q=>q.id===s.transferId)||c.transfer[1]||c.transfer[0];
  const tr=s.transfer;
  const source=c.q,sourceRecord=h.find(x=>x.id===source.id);
  const cardBadge=same?"巩固对照 "+source.id:(sourceRecord?"本轮题 ":"补充示例 ")+source.id;
  const cardSub=F.detail(source)+(same?"　·　本轮作答符合标准规则，以下展示高频易混规则的分岔点":sourceRecord?"　·　你的选择："+F.label(source,sourceRecord.answer):"");
  return intro(heading,sub,"01  /  推演报告")+
   `<div class="row between mt8" style="margin-bottom:15px"><div class="row">${badge(modeName(s.strict))}${s.demo?badge("合成演示 · 非真人","warm"):""}${badge(st.observations+" 次有效作答","neutral")}</div><div class="row">${btn("reset","重新开始","tight")}${btn("export","导出匿名报告","secondary tight")}${btn("print","打印","tight")}</div></div>
    <div class="grid"><div class="stack">
    ${conflict.length?`<section class="card"><h3>最小冲突记录</h3><p class="small mt8">以下记录已足以排除当前库中每一条单一规则，去掉其中任何一条则不再矛盾。</p><div class="row mt8">${conflict.map(r=>badge(r.id+" · "+F.label(ref(d,r.id),r.answer),"warm")).join("")}</div></section>`:""}
    <article class="card"><div class="row between">${tag("01  /  对照反例")}${badge(cardBadge,"neutral")}</div>
    <h2 class="mt8">${rule(d,wrong)[0]}，会在哪里出错？</h2>
    <p class="small mt8">${cardSub}</p>
    <div class="line"></div>${witnessView(source,wrong,c.witness)}
    <div class="tools">${btn("witness","逐步对照推演 →","primary")}${actionLink("original","查看完整原题")}</div>
    </article>
    <section class="card" id="transfer"><div class="row between">${tag("02  /  迁移检验")}${badge((s.guide?"元景选题":"本地选题")+" · "+t.id,"neutral")}</div>
      <h2 class="mt8">换一组输入，再试一次。</h2><p class="small mt8">${F.task(t)}</p><div class="mt8">${meta(t)}</div>${tape(t)}
      ${tr?`<div class="note ${tr.answer===t.pred.truth?"":"warm"}"><strong>${tr.answer===t.pred.truth?"这次判断正确":"这一步还值得再推一遍"} · 你的选择：${F.label(t,tr.answer)}</strong>标准输出：${F.label(t,t.pred.truth)}。${F.explain(t)}</div><div class="tools">${btn("trStudio","在工坊复盘","secondary")}${actionLink("export","导出含迁移结果的报告")}</div>`:choices(t,"transfer")}
    </section>
    <section class="card"><h3>每一步都可核对</h3><p class="small">点击题号，在工坊里逐行检查。信息增益按本题作答前的候选分布计算。</p>
    <div class="tableWrap"><table><thead><tr><th>题号</th><th>你的选择</th><th>标准输出</th><th>增益 / bit</th></tr></thead><tbody>
     ${h.map((r,i)=>{const q=ref(d,r.id),post=F.posterior(d,h.slice(0,i));return `<tr><td>${actionLink("replay",r.id,`data-id="${r.id}"`)}</td><td>${F.label(q,r.answer)}</td><td>${F.label(q,q.pred.truth)}</td><td>${F.info(q,post.ranking).toFixed(2)}</td></tr>`;}).join("")}
    </tbody></table></div></section>
    </div><aside class="stack">${intervention(s)}
    <section class="card evidence"><div class="row between"><h3>判定依据</h3>${actionLink("threshold","查看规则")}</div>
      <p class="small mt8">全部有效答案与 ${st.compatible.length} 条规则一致。下列数值只表示预设模型中的相对权重，不代表真实错因概率。</p>
      ${st.ranking.slice(0,3).map(z=>`<div class="mt"><div class="row between small"><span>${rule(d,z.id)[0]}</span><b class="mono">${pct(z.p)}</b></div><div class="meter mt8"><i style="width:${z.p*100}%"></i></div></div>`).join("")}
      <div class="line"></div><p class="small">相对均匀猜答的证据倍数：<b class="mono ${eclass(st.eValue)}">${st.eValue.toFixed(2)}×</b>。${s.strict?"本轮要求至少 20×。":"快筛不以此为门槛。"}</p>
    </section>
    <section class="card"><h3>迁移题为何不同？</h3><p class="small mt8">从未参加本轮筛查的保留题里，挑出标准规则与本次对照规则会给出不同答案的输入。单次答对不代表长期掌握。</p>${actionLink("jumpTransfer",tr?"查看迁移结果":"去做迁移题 ↓")}</section>
    </aside></div>`;
}
function openStudio(q,wrong,step){
  d=q.domain;mode="studio";
  studios[d]={q,wrong:wrong||F.keys(d)[1],step:step??(q.domain==="lower"?0:q.a.length-1)};
  render(true);
}
function labState(q,k,t,i,other){
  const isC=q.domain==="cache",isP=q.domain==="page",r=t.rows[Math.min(i,t.rows.length-1)],end=i>=t.rows.length-1;
  let detail="",value="";
  if(isC){
    const represent=v=>k==="byte"?F.hex(v):k==="alias"?"组"+v:"块"+v;
    const emptyCount=k==="unbounded"?0:Math.max(0,(k==="direct"?1:k==="full"?q.e*(2**q.s):q.e)-r.after.length);
    const cells=arr=>arr.length?arr.map(v=>`<b class="${v===r.key?"active":""}">${represent(v)}</b>`).join(""):'<span class="small">空</span>';
    value=F.label(q,r.out);
    const activeGroup=k==="full"?"共享区":"组 "+r.index;
    detail=`<p>${F.hex(r.addr)} → 块 ${r.block} → ${activeGroup}</p>
      <div class="stateRow">访问前 · ${activeGroup}<div class="cells">${cells(r.before)}</div></div>
      <div class="stateRow">访问后 · ${activeGroup}<div class="cells">${cells(r.after)}${Array.from({length:Math.min(emptyCount,4)},()=>'<b class="empty">空</b>').join("")}${emptyCount>4?"…":""}</div></div>
      <p class="small mt8">${r.victim!==null?"替换了 "+represent(r.victim)+"。":r.out==="H"?(k==="fifo"?"按装入顺序，命中不刷新。":"命中，标为最近使用。"):"装入新项，无需替换。"}${k==="byte"?"此栏用字节地址标记。":k==="alias"?"此栏只记组号。":""}</p>`;
  }else if(isP){
    const ring=(arr,ptr,focus)=>arr.map((slot,idx)=>{
      const mark=idx===ptr?"→":"";
      return slot?`<b class="${slot.page===focus?"active":""}">${mark}框${idx}: 页${slot.page}<small> R=${slot.r}</small></b>`:`<b class="empty">${mark}框${idx}: 空</b>`;
    }).join("");
    value=F.label(q,r.out);
    detail=`<p>访问页 ${r.page} · 指针 框 ${r.handBefore} → 框 ${r.handAfter}</p>
      <div class="stateRow">访问前 · 指针在框 ${r.handBefore}<div class="cells">${ring(r.before,r.handBefore,-1)}</div></div>
      <div class="stateRow">访问后 · 指针在框 ${r.handAfter}<div class="cells">${ring(r.after,r.handAfter,r.page)}</div></div>
      <p class="small mt8">${r.victim!==null?"在框 "+r.evictAt+" 换出页 "+r.victim+"。":r.out==="H"?(k==="hitmove"?"命中后误把指针移到了下一框。":k==="fifo"?"按装入次序，忽略命中刷新。":"命中，置 R=1 且指针不动。"):"装入空框 "+r.evictAt+"。"}${k==="cold0"?"此栏新装入页初始 R=0。":k==="lru"?"此栏忽略指针，直接淘汰最久未访问页。":k==="stay"&&r.victim!==null?"替换后指针未前移。":""}</p>`;
  }else{
    value=r.m===null?"返回 "+t.answer:"mid = "+r.m;
    detail=`<p>当前区间 [${r.l}, ${r.r})</p>
      <div class="cells">${q.a.map((x,j)=>`<b class="${r.m===j?"active":(j<r.l||j>=r.r)?"empty":""}">${x}</b>`).join("")}</div>
      <p class="mt8">${r.m===null?"已结束。":`中点值 ${r.v} ${r.v===q.x?"=":r.v<q.x?"&lt;":"&gt;"} ${q.x}。<br>下一步：${r.next}。`}</p>`;
  }
  return `<article class="state ${other?"alt":""}"><span class="mini">${other?"对照规则":"标准规则"}</span><h3>${rule(q.domain,k)[0]}</h3><div class="value">${value}</div>${detail}${!isC&&!isP&&end&&r.m!==null?`<p>返回 ${t.answer}</p>`:""}</article>`;
}
function studio(){
  const {q,wrong,step}=studios[d],isC=d==="cache",isP=d==="page",a=F.run(q,"truth",true),b=F.run(q,wrong,true),N=Math.max(a.rows.length,b.rows.length);
  const i=Math.min(step,N-1),w=F.shrink(q,wrong);
  const number=(id,label,value,min,max)=>`<label class="field"><span>${label}</span><input type="number" min="${min}" max="${max}" id="${id}" value="${value}" required></label>`;
  const hint=isC?"仅展开访问的组。标准规则中，左边最久未用，右边最近使用。格子显示块号。":
    isP?"箭头 → 表示当前扫描指针所在的页框，R=0/1 为访问位。":"两条推演分别执行；若某一侧较早结束，保留其最终状态。虚线表示已排除的位置。";
  const inputLabel=isC?"读取地址 · 十进制或 0x 前缀":isP?"页面访问序列 · 0 至 99 整数":"有序数组 · 十进制";
  return intro("把差别缩到最短。","输入同一组数据，比较两种推演。保留足以让输出分岔的最少输入项。","02  /  反例工坊")+
  `<div class="grid"><div class="stack">
    <section class="card">
    <div class="row between"><h2>逐步对照</h2>${badge(a.answer===b.answer?"最终输出相同":"最终输出不同",a.answer===b.answer?"neutral":"warm")}</div>
    <div class="mt8">${meta(q)}</div>
    <p class="mono small mt8" style="overflow-wrap:anywhere">${pair(q)}</p>
    <div class="stepper">${btn("prev","←","tight",i===0?'disabled aria-label="上一步"':'aria-label="上一步"')}${Array.from({length:N},(_,j)=>btn("step",j+1,"",`data-index="${j}" ${i===j?'aria-current="step"':""}`)).join("")}${btn("next","→","tight",i===N-1?'disabled aria-label="下一步"':'aria-label="下一步"')}<span class="small">第 ${i+1} / ${N} 步</span></div>
    <div class="splitStatus">${labState(q,"truth",a,i,false)}${labState(q,wrong,b,i,true)}</div>
    <p class="mini mt8">${hint}</p>
    <details class="mt"><summary>完整推演记录</summary>${traceTable(q,a,"标准")}${traceTable(q,b,"对照")}</details>
    </section>
    <section class="card">${witnessView(q,wrong,w)}
      ${w&&w.q.a.length<q.a.length?`<div class="tools">${btn("compress","只推演保留项","secondary")}<span class="mini">对原序列的所有更短子序列做过检查</span></div>`:""}
    </section></div><aside class="stack"><section class="card">
    <div class="row between"><h3>修改实验</h3>${actionLink("preset","换个示例")}</div>
    <form id="experiment" class="stack mt">
    <label class="field"><span>对照规则</span><select id="rule">${F.keys(d).slice(1).map(k=>`<option value="${k}" ${k===wrong?"selected":""}>${rule(d,k)[0]}</option>`).join("")}</select></label>
    <label class="field"><span>${inputLabel}，最多 12 项</span><textarea id="data" rows="3" maxlength="220" class="mono" required>${q.a.map(n=>asText(q,n)).join(" ")}</textarea></label>
    ${isC?`<div class="fields">${number("ps","组位 s",q.s,0,4)}${number("pe","行数 E",q.e,1,4)}${number("pb","块位 b",q.b,0,6)}</div><p class="mini">组数 S = 2ˢ，块大小 B = 2ᵇ 字节。地址范围 0 至 65535。</p>`:isP?`${number("pf","页框数 F",q.f,2,4)}<p class="mini">页框 0 至 F−1，初始为空。页面号范围 0 至 99。</p>`:number("px","目标 x",q.x,-9999,9999)}
    <button class="primary full" type="submit">重新推演</button>
    <p role="alert" id="customError" class="error"></p>
    </form>
    </section><section class="card evidence"><h3>标准规则</h3><p class="small mt8">${formula(q)}</p><div class="line"></div><h3>如何判定最短？</h3><p class="small mt8">按长度从小到大枚举非空子序列。保持参数和相对顺序不变，返回第一条末次输出不同的序列；可能存在并列解。</p></section>
    ${btn("back","← 返回自测报告","secondary")}</aside></div>`;
}
function traceTable(q,result,name){
  const isC=q.domain==="cache",isP=q.domain==="page";
  const cols=isC?["步","地址","块","组","标记*","偏移","结果"]:isP?["步","访问页","初指针","末指针","各框 (页:R)","结果"]:["步","区间","中点","值","下一步"];
  return `<h3 class="mt">${name} · ${F.label(q,result.answer)}</h3><div class="tableWrap"><table><thead><tr>${cols.map(x=>`<th>${x}</th>`).join("")}</tr></thead><tbody>${result.rows.map((r,i)=>{
    const cells=isC?[F.hex(r.addr),r.block,r.index,r.tag,r.offset,F.label(q,r.out)]:
      isP?[r.page,"框 "+r.handBefore,"框 "+r.handAfter,r.after.map((s,j)=>s?`[${j}]${s.page}:${s.r}`:`[${j}]空`).join(" "),F.label(q,r.out)]:
      ["["+r.l+", "+r.r+")",r.m??"—",r.v??"—",r.next];
    return `<tr><td>${i+1}</td>${cells.map(v=>`<td>${v}</td>`).join("")}</tr>`;
  }).join("")}</tbody></table></div>${isC?'<p class="mini">* 标记按题设的标准地址划分给出，对照规则可能忽略该字段。</p>':""}`;
}
function example(d,k,strict=false){
  const s=init(d,strict);
  s.demo=true;let st=F.posterior(d,s.history,strict);
  while(!st.done){
    const q=F.choose(d,s.history,st);s.history.push({id:q.id,answer:q.pred[k]});
    st=F.posterior(d,s.history,strict);
  }
  return s;
}
function packed(s){
  return {schema:"tracefork/1",id:s.id,domain:s.domain,strict:s.strict,history:s.history,transfer:s.transfer,demo:s.demo};
}
function download(name,obj){
  const u=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:"application/json"}));
  const a=document.createElement("a");a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),1500);
}
function classroom(){
  const cl=classes[d],records=cl.reports;
  const groups={},scores={total:records.length,unsettled:0,answered:0,passed:0,strict:0};
  for(const r of records){
    const st=F.posterior(d,r.history,r.strict);if(!st.settled)scores.unsettled++;
    if(r.strict)scores.strict++;
    const key=st.settled?st.best.id:"none";
    groups[key]=(groups[key]||0)+1;
    if(r.transfer){scores.answered++;if(ref(d,r.transfer.id).pred.truth===r.transfer.answer)scores.passed++;}
  }
  const sorted=Object.entries(groups).sort((a,b)=>b[1]-a[1]),target=sorted.find(([k])=>!["none","truth"].includes(k));
  const cp=F.classPlans(d,groups),ai=cl.brief;
  const k=(ai&&cp.optionsByRule[ai.primary])?ai.primary:(target?.[0]||cp.rules[0]);
  const item=cp.optionsByRule[k],probe=item.probe;
  const pacing=cp.pacings.find(p=>p.id===ai?.pacing)||cp.pacings[0];
  const ck=item.checkpoints.find(c=>c.step===ai?.step)||item.checkpoints.at(-1);
  const poll=item.polls.find(p=>p.id===ai?.poll)||item.polls[0];
  return intro("先讲哪一步，看全班的证据。","收集匿名报告后在本机汇总。只讨论推理规则，不给学生排名。","03  /  课堂讲评")+
    `<section class="card"><div class="row between">
    <div><h2>${F.SPACE[d].name} · ${cl.demo?"合成样例班":"本地报告集"}</h2><p class="small mt8">${cl.demo?"这里只演示汇总功能。合成样例与导入报告分开，不计入真实结果。":"每次最多导入 100 个本模块 JSON 文件。检查路径、按报告编号去重，不上传。"}</p></div>
    <div class="row"><input id="import" type="file" multiple accept=".json,application/json" hidden>${btn("import","导入匿名报告","primary")}${btn("classDemo","看合成样例","secondary")}${records.length?btn("clearClass","清空"):""}</div>
    </div></section>
    ${!records.length?`<div class="grid equal mt"><section class="card"><h2>一节课用三步</h2><div class="line"></div>${["课前：学生选择审慎复核，独立作答并导出报告。","课堂：导入文件，用最多人符合的非标准规则选反例。","课后：看保留题是否答对。隔周换题再检验，别把一次答对当成学会。"].map((v,i)=>`<p class="mt8">${badge("0"+(i+1))}　${v}</p>`).join("")}</section><section class="card evidence"><h2>数据边界</h2><p class="mt8">不记录姓名、学号、IP 或模型自述。报告含随机编号、模块、题目路径、选择、模式和可选迁移结果。匿名记录仍可能被关联，请征得同意后收集。</p><p class="small mt8">刷新即清空。路径可重算，不代表身份真实；本工具只用于低风险形成性反馈。</p></section></div>`:`
    <div class="stats mt">${metric("有效报告",scores.total,"审慎复核 "+scores.strict+" 份")}${metric("证据不足",scores.unsettled,"不纳入错因判断")}${metric("迁移题答对",pct(scores.passed,scores.answered),scores.passed+" / "+scores.answered+" 份已作答")}</div>
    <div class="grid mt"><div class="stack"><section class="card"><div class="row between"><h2>规则匹配分布</h2>${cl.demo?badge("合成数据","warm"):badge("匿名汇总")}</div>
    ${sorted.map(([rk,n])=>`<div class="mt"><div class="row between"><span>${rk==="none"?"证据不足":rule(d,rk)[0]}</span><b class="mono">${n} / ${scores.total}</b></div><div class="meter mt8"><i class="${rk==="none"?"base":""}" style="width:${100*n/scores.total}%"></i></div></div>`).join("")}
    <div class="tools">${btn("print","打印讲评页","secondary")}<span class="mini">一份报告不一定对应一个人。</span></div></section>
    <section class="card" id="classCoach"><div class="row between"><h3>10 分钟课堂讲评编排</h3>${ai?badge("联通元景 · 已编排"):`<span class="badge neutral" id="classAiMode">${configured?"已配置，待调用验证":"本地默认编排"}</span>`}</div>
      <p class="mt8"><strong class="highlight">01 · ${pacing.name}</strong>　${pacing.lead}</p>
      <p class="small mt8"><strong>02 · 板书焦点（${ck.mark}）</strong>　${ck.fact}</p>
      <p class="small mt8"><strong>03 · 当堂复测（${poll.id}）</strong>　${F.detail(poll)} · 输入 <code>${pair(poll)}</code>　${actionLink("teachingPoll","在工坊打开复测题 →",`data-id="${poll.id}" data-rule="${k}"`)}</p>
      <details class="mt"><summary>用元景按课时编排讲评方案</summary>
        <p>只发送全班规则聚合计数（不含任何报告编号或个人作答明细），从已验证反例步和复测题中编排。</p>
        <label class="field mt8"><span>课时目标或备注（可选，勿含姓名或联系方式）</span><input id="classNote" maxlength="140" placeholder="例如：还剩 8 分钟，想先投票暴露分歧再板书"></label>
        <label class="check"><input type="checkbox" id="classConsent">我同意将当前聚合统计计数与课时备注发给联通元景。</label>
        ${btn("classBrief","让元景编排讲评","primary tight",'id="classAiStart" '+(configured?"":"disabled"))}
        <p class="mini" id="classAiNote">${configured?"返回结果经本地白名单双重校验。":"未启用云端时使用上方本地默认编排。"} ${actionLink("status","如何配置")}</p>
      </details>
    </section></div>
    <aside class="card evidence"><span class="badge warm">${target?"优先讲评":"巩固示例"}</span><h2 class="mt8">${rule(d,k)[0]}</h2><p class="mt8">${rule(d,k)[2]}</p><p class="small mt">${F.detail(probe)}</p>${tape(probe)}${btn("teaching","打开教学反例 →","primary full",`data-id="${probe.id}" data-rule="${k}"`)}</aside></div>`}`;
}
function metric(label,value,caption){
  return `<div class="metric card"><span class="small">${label}</span><div class="big">${value}</div><p class="mini">${caption}</p></div>`;
}
function results(){
  const names=["无噪声","10% 错选","均匀乱选"],scenarioData=R.scenarios[scenario];
  const key=analyticStrict?["strictAdaptive","strictFixed","strictRandom"]:["adaptive","fixed","random"];
  const labels=["主动选题","固定强基线","随机选题"];
  const stats=key.map(k=>scenarioData.policies[k]),a=stats[0],random=scenario===2;
  const group=`<div class="seg">${[false,true].map(v=>btn("method",modeName(v),"",`data-strict="${v}" aria-pressed="${analyticStrict===v}"`)).join("")}</div>`;
  const doms=Object.values(R.domains);
  const totalRules=doms.reduce((s,x)=>s+x.models,0),totalDiag=doms.reduce((s,x)=>s+x.diagnosis,0),totalTr=doms.reduce((s,x)=>s+x.transfer,0);
  const noisyFast=R.scenarios[1].policies.adaptive,noisyStrict=R.scenarios[1].policies.strictAdaptive;
  return intro("能识别规则，不等于学生已经学会。","同一个起点，三种选题方法。所有结果来自可复现的合成规则实验，不含真人数据。","04  /  实验数据",group)+
  `<div class="row between"><div class="seg">${names.map((v,i)=>btn("scenario",v,"",`data-index="${i}" aria-pressed="${scenario===i}"`)).join("")}</div>${badge("固定种子 "+R.seed+" · 每种策略 "+fmt(a.sessions)+" 轮","neutral")}</div>
    <div class="stats mt">${metric(random?"主动选题 · 偶然匹配":"主动选题 · 正确识别",pct(random?a.incorrect:a.correct,a.sessions),fmt(random?a.incorrect:a.correct)+" / "+fmt(a.sessions))}
      ${metric("证据不足",pct(a.abstain,a.sessions),fmt(a.abstain)+" 轮暂不判定")}${metric("平均题数",(a.rounds/a.sessions).toFixed(2),"每轮上限 "+F.MAX+" 题")}</div>
    <div class="grid mt"><div class="stack"><section class="card"><h2>${random?"乱选时，仍有多少轮被判为匹配？":"正确识别占所有会话的比例"}</h2>
    <p class="small mt8">${random?"比例越低越好。均匀随机作答不存在目标规则，所有给出结论的会话均计为偶然匹配。":"分母包含判错和拒判，不剔除难例。比较使用相同的规则、首题、题库和停止条件。"}</p>
    ${stats.map((z,i)=>`<div class="barRow"><span>${labels[i]}</span><div class="meter"><i class="${random?"bad":i?"base":""}" style="width:${(random?z.incorrect:z.correct)/z.sessions*100}%"></i></div><b>${pct(random?z.incorrect:z.correct,z.sessions)}</b></div>`).join("")}
    <div class="tableWrap mt"><table><thead><tr><th>策略</th><th>正确</th><th>${random?"偶合":"误判"}</th><th>拒判</th><th>三题内正确</th><th>题数均值</th></tr></thead><tbody>${stats.map((z,i)=>`<tr><td>${labels[i]}</td><td>${random?"—":fmt(z.correct)}</td><td>${fmt(z.incorrect)}</td><td>${fmt(z.abstain)}</td><td>${random?"—":pct(z.at3,z.sessions)}</td><td>${(z.rounds/z.sessions).toFixed(2)}</td></tr>`).join("")}</tbody></table></div></section>
    <section class="card"><h3>为什么要提供两种模式？</h3><p class="mt8">快速筛查减少题数。审慎复核增加 20 倍证据门槛，降低随机作答偶合，也增加了拒判。在 10% 错选模拟里，主动选题的误判从 ${fmt(noisyFast.incorrect)} 次降到 ${fmt(noisyStrict.incorrect)} 次，拒判从 ${fmt(noisyFast.abstain)} 次升到 ${fmt(noisyStrict.abstain)} 次。</p>
      <p class="small mt8">同一算法在真实课堂中可能遇到多种错因、随时改变的推理方式，或并非均匀的误选。这里没有测量提分、迁移收益或长期掌握。</p></section></div>
    <aside class="stack"><section class="card evidence"><h3>怎样复现？</h3><p class="small mt8">${totalRules} 条规则，${doms.length} 个模块（Cache 缓存、二分查找、页面置换），${fmt(totalDiag)} 道诊断题和 ${fmt(totalTr)} 道独立保留输入。对每条规则模拟 ${R.repetitions} 轮，比较 3 种选题方法、2 种停止条件和 3 种作答情形。</p>
    <div class="line"></div><p class="small">在源码根目录运行</p><p class="mt8"><code>node scripts/benchmark.js --check</code></p>
    <div class="mt">${btn("downloadStats","导出实验汇总 JSON","secondary tight")}</div></section>
    <section class="card"><h3>读数说明</h3><details class="mt"><summary>怎样选题？</summary><p>主动法按当前分布计算互信息，对长题和重复分割降权。固定强基线预先优先覆盖尚未区分的规则对。随机法从剩余题里选择。</p></details><details><summary>怎样模拟错选？</summary><p>每一步以 10% 概率改选另一个选项，其余按目标规则作答。均匀乱选与目标规则无关。无噪声重复仅为统一计数，不能当成独立学生样本。</p></details><details><summary>何时拒判？</summary><p>最多六题。若缺少三次有效作答、无法找到唯一完全相符的规则、最高权重低于 85%，或未达到选定的复核门槛，均拒判。</p></details></section>
    </aside></div>`;
}
const aiMessages={CONSENT:"需要明确同意。",PRIVACY:"请删去邮箱、长号码、网址和控制字符，保持字数在限额内。",NETWORK:"连接超时或网络不可用。",QUOTA:"请求已限流，请稍后再试。",AUTH:"凭据无效或模型未授权。",CONTRACT:"模型未返回符合约束的选择。",ENDPOINT:"元景网关地址需为合法 HTTPS。",UNCONFIGURED:"没有配置元景凭据。"};
async function aiGuide(){
  const sys=sessions[d],domain=d,note=$("#aiNote"),button=$("#aiStart");
  const thought=$("#thought").value.trim(),consent=$("#consent").checked;
  if(thought.length<2||!consent){note.textContent="请写下思路，并确认本次发送。";return;}
  button.disabled=true;note.textContent="正在向联通元景请求教学策略…";
  try{
    const r=await fetch("/api/guide",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({domain,history:sys.history,strict:sys.strict,thought,consent})});
    const x=await r.json();if(!r.ok)throw Error(aiMessages[x.error]||"服务未返回有效策略。");
    if(sessions[domain]!==sys||sys.transfer)return;
    const p=F.plans(domain,sys.history);
    if(!p.transfer.some(t=>t.id===x.transfer)||!p.strategies.some(t=>t.id===x.strategy)||!p.checkpoints.some(t=>t.step===x.step)||!["process","boundary","concept","review"].includes(x.intent))throw Error(aiMessages.CONTRACT);
    sys.guide=x;sys.transferId=x.transfer;
    if(d===domain&&mode==="learn"){render(false);scrollToBlock("coach");notice("已校验元景返回的观察点、策略和题号。");}
  }catch(e){note.textContent=(Object.values(aiMessages).includes(e.message)?e.message:"元景请求未完成。")+" 保留本地提示，未采用模型结果。";}
  finally{button.disabled=false;}
}
async function aiClassBrief(){
  const cl=classes[d],domain=d,noteEl=$("#classAiNote"),button=$("#classAiStart");
  const note=$("#classNote").value.trim(),consent=$("#classConsent").checked;
  if(!consent){noteEl.textContent="请先勾选同意发送聚合统计计数。";return;}
  const counts={};
  for(const r of cl.reports){
    const st=F.posterior(domain,r.history,r.strict),k=st.settled?st.best.id:"none";
    counts[k]=(counts[k]||0)+1;
  }
  button.disabled=true;noteEl.textContent="正在向联通元景请求课堂讲评编排…";
  try{
    const r=await fetch("/api/brief",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({domain,counts,note,consent})});
    const x=await r.json();if(!r.ok)throw Error(aiMessages[x.error]||"服务未返回有效方案。");
    if(classes[domain]!==cl)return;
    const cp=F.classPlans(domain,counts),opt=cp.optionsByRule[x.primary];
    if(!opt||!cp.pacings.some(p=>p.id===x.pacing)||!opt.checkpoints.some(c=>c.step===x.step)||!opt.polls.some(p=>p.id===x.poll))throw Error(aiMessages.CONTRACT);
    cl.brief=x;
    if(d===domain&&mode==="class"){render(false);scrollToBlock("classCoach");notice("已校验元景返回的课堂讲评节奏、板书焦点与复测题。");}
  }catch(e){noteEl.textContent=(Object.values(aiMessages).includes(e.message)?e.message:"元景请求未完成。")+" 保留本地默认编排。";}
  finally{button.disabled=false;}
}
function render(top=false){
  tabs.innerHTML=Object.entries(modes).map(([k,label])=>`<button data-to="${k}" ${mode===k?'aria-current="page"':""}>${label}</button>`).join("");
  main.innerHTML=({learn,studio,class:classroom,results})[mode]();
  if(top){window.scrollTo(0,0);main.focus({preventScroll:true});}
}
function readExperiment(){
  const vals=$("#data").value.trim().split(/[\s,，;；]+/).filter(Boolean);
  const pattern=d==="cache"?/^(0x[0-9a-f]+|\d+)$/i:d==="page"?/^\d+$/:/^-?\d+$/;
  if(!vals.every(x=>pattern.test(x)))throw Error("请输入合法的整数，用空格或逗号分隔。");
  const extra=d==="cache"?{b:+$("#pb").value,s:+$("#ps").value,e:+$("#pe").value}:d==="page"?{f:+$("#pf").value}:{x:+$("#px").value};
  const q=F.check({domain:d,a:vals.map(Number),...extra});
  openStudio(q,$("#rule").value);
}
document.addEventListener("submit",e=>{
  if(e.target.id==="experiment"){e.preventDefault();try{readExperiment();}catch(err){$("#customError").textContent=err.message;}}
});
document.addEventListener("change",async e=>{
  if(e.target.id!=="import")return;
  const domain=d,cl=classes[d],files=[...e.target.files],fresh=cl.demo?[]:cl.reports.slice();
  if(files.length>100){notice("每次最多选择 100 份报告。");return;}
  const ids=new Set(fresh.map(r=>r.id));let ok=0,skip=0;
  for(const f of files)try{
    if(f.size>9000)throw Error();
    const row=JSON.parse(await f.text());
    if(row.schema!=="tracefork/1"||row.demo!==false||typeof row.id!=="string"||!/^[a-f0-9]{16}$/.test(row.id)||row.domain!==domain||ids.has(row.id))throw Error();
    const safe=F.validateLog(row);fresh.push({...safe,id:row.id,demo:false});ids.add(row.id);ok++;
  }catch{skip++;}
  if(ok&&classes[domain]===cl)classes[domain]={reports:fresh,demo:false,brief:null};
  if(d===domain&&mode==="class")render();
  notice("导入 "+ok+" 份；跳过重复、无效、演示或其他模块 "+skip+" 份。");
});
document.addEventListener("click",e=>{
  const el=e.target.closest("button");if(!el||el.disabled)return;
  const {to,act,key,val,index,id}=el.dataset;
  if(to){mode=to;render(true);return;}
  const s=sessions[d],h=s.history,u=studios[d];
  switch(act){
    case "domain":d=key;render(true);break;
    case "strict":s.strict=el.dataset.strict==="true";render();break;
    case "reset":sessions[d]=init(d,s.strict);render(true);break;
    case "demo":sessions[d]=example(d,d==="cache"?"byte":d==="page"?"lru":"early",s.strict);render(true);break;
    case "undo":h.pop();render();break;
    case "answer":case "skip":{
      const st=F.posterior(d,h,s.strict),q=F.choose(d,h,st);
      if(st.done)return;
      h.push({id:q.id,answer:act==="skip"?"?":val});render(true);break;
    }
    case "witness":case "original":case "replay":case "trStudio":{
      const c=F.caseFor(d,h,s.strict),q=act==="witness"?c.witness.q:act==="original"?c.q:ref(d,act==="trStudio"?s.transfer.id:id);
      openStudio(q,c.wrong);break;
    }
    case "teaching":case "teachingPoll":openStudio(ref(d,id),el.dataset.rule);break;
    case "preset":{
      const bank=F.banks[d].bank,keys=F.keys(d).slice(1);
      const k=keys[(keys.indexOf(u.wrong)+1)%keys.length];
      openStudio(bank.find(q=>q.pred.truth!==q.pred[k]),k);break;
    }
    case "prev":case "next":case "step":u.step=act==="step"?+index:u.step+(act==="next"?1:-1);render();break;
    case "compress":openStudio(F.shrink(u.q,u.wrong).q,u.wrong);break;
    case "back":mode="learn";render(true);break;
    case "jumpTransfer":scrollToBlock("transfer");break;
    case "guide":aiGuide();break;
    case "classBrief":aiClassBrief();break;
    case "transfer":{
      if(s.transfer)return;
      const c=F.caseFor(d,h,s.strict),t=c.transfer.find(q=>q.id===s.transferId)||c.transfer[1]||c.transfer[0];
      s.transfer={id:t.id,answer:val};render();scrollToBlock("transfer");break;
    }
    case "print":window.print();break;
    case "export":download("TraceFork-"+d+"-"+s.id+".json",packed(s));break;
    case "import":$("#import").click();break;
    case "classDemo":{
      const cl=classes[d];if(cl.reports.length&&!cl.demo&&!confirm("将清空当前导入的报告，改看合成样例。继续吗？"))break;
      const reports=[0,0,1,1,1,1,2,2,3,4,5,0].map((idx,i)=>{
        const x=example(d,F.keys(d)[idx],true),c=F.caseFor(d,x.history,true),q=c.transfer[1];
        x.transfer={id:q.id,answer:i%4===0?q.pred[c.wrong]:q.pred.truth};return packed(x);
      });
      classes[d]={demo:true,reports,brief:null};render();break;
    }
    case "clearClass":classes[d]={reports:[],demo:false,brief:null};render();break;
    case "scenario":scenario=+index;render();break;
    case "method":analyticStrict=el.dataset.strict==="true";render();break;
    case "downloadStats":download("TraceFork-synthetic-summary.json",R);break;
    case "threshold":help("什么时候可以给出假设？",`<p>每条规则从相同权重起步。符合预测的作答乘 0.9，不符合则平分剩余的 0.1；“暂不确定”不改变权重。新题优先区分当前的候选推理。</p><p>至少三次有效作答、唯一完全相符的规则、归一化权重不低于 85%，才通过快筛。审慎复核还要求，相比独立均匀猜答，混合规则模型的似然至少高 20 倍。</p><p>最多六题，达不到就暂不判断。证据倍数和权重都不是现实中的错因概率。</p>`);break;
    case "status":help("本地计算与联通元景",`<p>题目选择、推演、判分和报告均在本机完成。直接打开单文件时不会请求外部服务。</p><p>如需使用联通元景，请在运行服务的电脑设置 <code>YUANJING_ACCESS_TOKEN</code>（默认联通元景 70B；仅可切换另一个已核对的联通模型），从源码根目录执行 <code>node server.js</code>，再访问 <code>http://127.0.0.1:4173</code>。密钥仅发送至固定联通 HTTPS 端点，容器和 Pages 不启用上游。不要把密钥写入网页或上传到仓库。</p><p>支持个人自述导学（<code>/api/guide</code>）与班级聚合讲评编排（<code>/api/brief</code>），均经前后端白名单双重校验；失败时保留本地规则。详见随附 API 文档。</p>`);break;
  }
});
document.addEventListener("keydown",e=>{
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||$("#help").open||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
  if(mode==="learn"&&/^[a-n]$/i.test(e.key)){
    const list=main.querySelectorAll('[data-act="answer"]');
    list[e.key.toLowerCase().charCodeAt(0)-97]?.click();
  }
});
render();
})();
