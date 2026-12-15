/* TraceFork — deterministic engines. Pure functions, shared by browser, tests & server. */
(function (root, factory) {
  const core = factory();
  if (typeof module === "object" && module.exports) module.exports = core;
  else root.TraceFork = core;
})(globalThis, function () {
  "use strict";
  const SPACE = {
    cache: {
      name:"Cache 缓存", brief:"组相联 · LRU", anchor:"C001",
      rules: {
        truth:["分组后按 LRU 更新","同一块的字节共享一个缓存项。只在对应组查找，每次命中都更新最近访问顺序。","先算块号，再算组号；组内从最久未用到最近使用排列。"],
        byte:["把字节当作独立块","即使块号相同，也要求字节地址完全相同才算命中。组号仍按正确块号计算。","把每个地址整除块大小。商相同、余数不同的两个地址需要搬入两次吗？"],
        direct:["每组只留一行","忽略每组的实际行数，相当于把相联度固定为 1。","画出每一组的全部空格。新块进入时，这一组真的已经满了吗？"],
        fifo:["命中后忘记更新顺序","块命中时维持原次序，把最早装入当成最久未使用。","在时间轴上圈出上一次命中。它改变的是访问顺序，还是装入顺序？"],
        full:["把所有组合成一组","保留总行数，却允许一个组借用其他组的空行。","先圈出目标组。别的组即使有空位，当前块能放进去吗？"],
        unbounded:["误以为缓存没有容量上限","记住见过的全部块，忽略组满时的替换。","只画题目允许的格子。若新块必须进来，哪一个旧块会离开？"],
        alias:["只对组号，不核对标记","只要组里已有块，就把映射到该组的新块也当作命中。","组号只定位到一组。两块落在同一组，凭哪一段信息区分它们？"]
      }
    },
    lower: {
      name:"二分查找",brief:"首个 ≥ x 的位置",anchor:"B001",
      rules: {
        truth:["保留首个可行位置","使用半开区间 [l,r)，遇到大于等于目标的值就把右边界移到 mid。","写出区间外的含义：左侧均小于目标，右侧均大于等于目标。"],
        upper:["把 ≥ 写成 >","遇到相等元素也右移，返回第一个严格大于目标的位置。","圈出所有相等元素。题目允许跳过它们吗？"],
        early:["一遇相等就返回","找到任意一个匹配位置后立即停下，忽略左侧更早的匹配。","如果中点刚好等于目标，左边还有没有可能出现同样的值？"],
        bound:["把右边界设为 n−1","仍使用半开区间更新，却使结果最大只能到 n−1。","若全部元素都比目标小，答案需要落在最后一个元素上，还是它后面？"],
        exact:["当作普通精确查找","找不到恰好相等的值就返回 −1，不考虑插入位置。","试着把目标插进有序数组。即使找不到相等元素，插槽还在吗？"],
        last:["返回最后一个相等位置","若目标存在则返回相等区间的末尾，否则返回正确的插入位置。","让两支笔分别指向相同值区间的两端。题意要的是哪支笔？"]
      }
    },
    page: {
      name:"页面置换",brief:"Clock 二次机会",anchor:"P001",
      rules: {
        truth:["按访问位循环扫描","新页装入与命中均置访问位 R=1（命中不移动指针）；替换时从指针起将 R=1 清零前移，遇 R=0 换出并将指针移至下一框。","先标出扫描前指针位置与每框的 R 位；替换完成后指针顺移一格。"],
        lru:["直接当成纯 LRU","忽略循环指针与清零过程，缺页时直接淘汰距离上次访问最久的页面。","全为 R=1 时指针扫过一圈会清零回到起点。它真的等价于按最近访问时间排序吗？"],
        cold0:["首次装入把 R 设为 0","误以为只有再次命中才置 R=1，新装入页初始 R=0，失去首次二次机会。","对照教材约定：刚调入主存的新页，初始访问位 R 应当是 1 还是 0？"],
        fifo:["忽略访问位退化为 FIFO","命中时不刷新或扫描时不检查 R=1，直接替换指针所指的最早装入页。","圈出中间再次命中的那一页。它的 R=1 在扫描时有没有帮它免除一次淘汰？"],
        stay:["替换后指针停在原框","找到 R=0 完成替换后未将指针移向下一框，导致下次扫描先剥夺刚装入页的 R=1。","新页装入被替换的页框后，扫描指针应该留在该框，还是移向下一框？"],
        hitmove:["命中时也顺移指针","页面命中时除了置 R=1，还错误地把扫描指针拨到了命中框的下一格。","命中并没有发生缺页扫描。此时循环指针的位置允许改变吗？"]
      }
    }
  };
  const answers = {H:"命中", M:"未命中，不替换", E:"未命中，发生替换"};
  function int(x,lo,hi){return Number.isSafeInteger(x)&&x>=lo&&x<=hi;}
  function check(q) {
    if(!q || !Array.isArray(q.a)||q.a.length<1||q.a.length>12) throw Error("请输入 1 至 12 个整数。");
    if(q.domain==="cache"){
      if(!int(q.s,0,4)||!int(q.b,0,6)||!int(q.e,1,4))throw Error("s 取 0–4，b 取 0–6，E 取 1–4。");
      if(!q.a.every(x=>int(x,0,65535))) throw Error("地址需为 0 至 65535 之间的整数。");
    }else if(q.domain==="lower"){
      if(!int(q.x,-9999,9999)||!q.a.every(x=>int(x,-9999,9999)))throw Error("目标和值都需为 −9999 至 9999 之间的整数。");
      if(q.a.some((v,i)=>i&&v<q.a[i-1]))throw Error("二分查找要求数组非递减，请先检查顺序。");
    }else if(q.domain==="page"){
      if(!int(q.f,2,4))throw Error("页框数 F 取 2–4。");
      if(!q.a.every(x=>int(x,0,99)))throw Error("页面号需为 0 至 99 之间的整数。");
    }else throw Error("未知实验。");
    return q;
  }
  const hex=n=>"0x"+n.toString(16).toUpperCase();
  function cache(q,id,trace) {
    const S=2**q.s,B=2**q.b;
    const E=id==="direct"?1:id==="full"?q.e*S:id==="unbounded"?Infinity:q.e;
    let sets={},rows=[],ans;
    for(let i=0;i<q.a.length;i++) {
      const addr=q.a[i],block=Math.floor(addr/B),tag=Math.floor(block/S),index=id==="full"?0:block%S;
      const bucket=sets[index]||(sets[index]=[]);
      const key=id==="byte"?addr:id==="alias"?index:block;
      const before=trace?bucket.slice():undefined,at=bucket.indexOf(key);
      let victim=null;
      if(at>=0){ ans="H"; if(id!=="fifo") bucket.push(...bucket.splice(at,1)); }
      else { if(bucket.length>=E){ans="E";victim=bucket.shift();}else ans="M"; bucket.push(key); }
      if(trace)rows.push({addr,block,index,tag,offset:addr%B,key,before,after:bucket.slice(),victim,out:ans});
    }
    return trace?{answer:ans,rows}:ans;
  }
  function lower(q,id,trace) {
    let l=0,r=q.a.length-(id==="bound"?1:0), rows=[],answer=null;
    while(l<r){
      const m=Math.floor((l+r)/2), v=q.a[m], old=[l,r];
      if(id==="early"&&v===q.x) answer=m;
      else if(v<q.x||(v===q.x&&(id==="upper"||id==="last")))l=m+1;
      else r=m;
      if(trace)rows.push({l:old[0],r:old[1],m,v,next:answer!==null?"立即返回 "+m:"["+l+", "+r+")"});
      if(answer!==null)break;
    }
    if(answer===null)answer=id==="exact"&&q.a[l]!==q.x?-1:id==="last"&&q.a[l-1]===q.x?l-1:l;
    if(trace)rows.push({l,r,m:null,v:null,next:"返回 "+answer});
    return trace?{answer:String(answer),rows}:String(answer);
  }
  function page(q,id,trace) {
    const f=q.f,frames=Array(f).fill(null),use=Array(f).fill(0),last=new Map();
    let hand=0,loaded=0,rows=[],ans;
    const snap=()=>frames.map((v,i)=>v===null?null:{page:v,r:use[i]});
    for(let t=0;t<q.a.length;t++){
      const p=q.a[t],at=frames.indexOf(p),before=trace?snap():undefined,handBefore=hand;
      let victim=null,evictAt=null;
      if(at>=0){
        ans="H";if(id!=="fifo")use[at]=1;if(id==="hitmove")hand=(at+1)%f;
      }else if(loaded<f){
        ans="M";frames[loaded]=p;use[loaded]=id==="cold0"?0:1;evictAt=loaded;loaded++;hand=loaded%f;
      }else if(id==="lru"){
        let idx=0;
        for(let i=1;i<f;i++)if(last.get(frames[i])<last.get(frames[idx]))idx=i;
        victim=frames[idx];evictAt=idx;ans=String(victim);frames[idx]=p;use[idx]=1;hand=(idx+1)%f;
      }else{
        while(id!=="fifo"&&use[hand]===1){use[hand]=0;hand=(hand+1)%f;}
        victim=frames[hand];evictAt=hand;ans=String(victim);
        frames[hand]=p;use[hand]=id==="cold0"?0:1;
        if(id!=="stay")hand=(hand+1)%f;
      }
      last.set(p,t);
      if(trace)rows.push({page:p,handBefore,handAfter:hand,evictAt,before,after:snap(),victim,out:ans});
    }
    return trace?{answer:ans,rows}:ans;
  }
  function run(q,id="truth",trace=false){
    check(q);
    if(!Object.hasOwn(SPACE[q.domain].rules,id))throw Error("未知规则。");
    return q.domain==="cache"?cache(q,id,trace):q.domain==="page"?page(q,id,trace):lower(q,id,trace);
  }
  function options(q) {
    if(q.domain==="cache")return ["H","M","E"];
    if(q.domain==="page")return ["H","M",...[...new Set(q.a)].sort((a,b)=>a-b).map(String)];
    return Array.from({length:q.a.length+2},(_,i)=>String(i-1));
  }
  const label=(q,v)=>v==="?"?"暂不确定":q.domain==="cache"?answers[v]:q.domain==="page"?(v==="H"?"命中":v==="M"?"装入空框":"换出页 "+v):"下标 "+v;
  const keys=d=>Object.keys(SPACE[d].rules);
  function detail(q) {
    return q.domain==="cache"?
      "B="+(2**q.b)+" 字节 · S="+(2**q.s)+" 组 · E="+q.e+" 行/组 · LRU":
      q.domain==="page"?
      "F = "+q.f+" 页框 · 初始为空 · Clock（新装入 R=1）":
      "x = "+q.x+" · n = "+q.a.length+" · 下标从 0 开始";
  }
  function task(q){
    return q.domain==="cache"?"从空缓存开始，依次读取这些字节。最后一次访问会怎样？":
      q.domain==="page"?"从空页框开始，按 Clock 算法依次访问页面。最后一次访问结果是什么？":
      "返回第一个大于等于 x 的下标。若所有值都小于 x，返回数组长度。";
  }
  // Partition without shuffling: training/probes vs held-out transfer. Never identical inputs.
  function generate(domain) {
    const bank=[],pool=[],seen=new Set(),rules=keys(domain);
    let dest=bank;
    function add(a,params) {
      const sig=JSON.stringify([a,params]);
      if(seen.has(sig))return;
      const q=check({domain,a,...params});
      q.pred=Object.fromEntries(rules.map(k=>[k,run(q,k)]));
      if(new Set(Object.values(q.pred)).size===1)return;
      seen.add(sig);
      q.id=({cache:"C",lower:"B",page:"P"}[domain])+(dest===pool?"T":"")+String(dest.length+1).padStart(3,"0");
      dest.push(q);
    }
    // Offset collision, conflicts, refresh-on-hit, cross-set and repeated-element probes.
    if(domain==="cache"){
      add([0,8,1],{s:1,b:2,e:2});
      const patterns=[[0,.5],[0,1],[0,2],[0,2,0],[0,2,.5],[0,2,4],[0,2,4,0],
        [0,2,0,4,0],[0,2,0,4,2],[0,2,4,0,6,0],[0,2,4,0,6,2],
        [0,1,2,3,4,0],[0,1,2,3,4,2],[0,.5,2,.5],[0,2,0,1,4,0],
        [0,1,.5,2,0],[0,2,1,4,.5],[0,2,2.5],[0,2,4,2,6,0]];
      for(const transfer of [false,true]){
        if(transfer)dest=pool;
        for(const s of [1,2])for(const b of [2,1,3])for(const e of [2,1,3])for(const p of patterns){
          const B=2**b,base=transfer?2**s*3+1:0;
          add(p.map(v=>(Math.floor(v/2)*2**s+Math.floor(v)%2+base)*B+(v%1?B-1:0)),{s,b,e});
        }
      }
    }else if(domain==="lower"){
      add([1,3,3,5],{x:3});
      const arrays=[[1],[1,1],[0,2],[1,3,3],[0,0,0],[1,2,4],[0,2,2,3],[1,1,1,1],[0,1,1,1,2],
        [0,1,2,2,2,4],[1,2,2,3,4,5],[0,0,1,1,2,2],[0,0,0,1,2,3,4],[0,0,1,1,1,1,3,4]];
      for(const transfer of [false,true]){
        if(transfer)dest=pool;
        for(const arr of arrays)for(const t of [-1,0,1,2,3,4,5,6])for(const f of [1,2]) {
          const base=transfer?11:0;
          add(arr.map(v=>v*f+base),{x:t*f+base});
        }
      }
    }else{
      add([1,2,3,2,1,4],{f:3});
      const seqs=[[0,1,2,0,3],[0,1,0,2,1,3],[0,1,2,3,1,4],[0,1,2,1,3,0,4],
        [0,1,2,0,3,1,4],[0,1,2,1,0,3,4],[0,1,2,2,3,1,4],[0,1,2,3,1,2,4],
        [0,1,2,3,2,1,4],[0,1,0,2,3],[0,1,1,2],[0,1,2,0,1,3],
        [0,1,2,3,0,4],[0,1,2,1,3,2,4],[0,1,2,0,3,2,4],[0,1,2,3,4,0,5],
        [0,1,0,2,0,3],[0,1,2,2,0,3,4]];
      for(const transfer of [false,true]){
        if(transfer)dest=pool;
        for(const f of [3,2,4])for(const step of [1,2])for(const shift of [1,2,3,4])for(const p of seqs){
          const base=transfer?20+shift*3:shift;
          add(p.map(v=>v*step+base),{f});
        }
      }
    }
    const all=bank.concat(pool),byId=new Map(all.map(q=>[q.id,q]));
    return {bank,pool,byId};
  }
  const banks=Object.fromEntries(Object.keys(SPACE).map(k=>[k,generate(k)]));
  const EPS=.10, MAX=6;
  // Categorical symmetric noise, uniform prior; abstention is uninformative.
  function posterior(domain,history=[],strict=false) {
    const d=banks[domain],ids=keys(domain), compatible=new Set(ids);
    let weights=ids.map(()=>1), observations=0,uniformRatio=1;
    for(const item of history){
      const q=d.byId.get(item.id),a=item.answer;
      if(!q||!options(q).concat("?").includes(a))throw Error("无效答题记录。");
      if(a==="?")continue;
      observations++;uniformRatio*=options(q).length;
      const noise=EPS/(options(q).length-1);
      weights=weights.map((w,i)=>{
        const match=q.pred[ids[i]]===a;
        if(!match)compatible.delete(ids[i]);
        return w*(match?1-EPS:noise);
      });
    }
    const Z=weights.reduce((s,v)=>s+v,0);
    const ranking=ids.map((id,i)=>({id,p:weights[i]/Z})).sort((a,b)=>b.p-a.p);
    const best=ranking[0];
    const agreements=history.filter(r=>r.answer===d.byId.get(r.id).pred[best.id]).length;
    // A deterministic model is not a psychological diagnosis. Contradictions veto labels.
    // Mixture likelihood ratio relative to independent uniform answers given the probes.
    // With a predictable question policy this is an e-process under the uniform null.
    const eValue=uniformRatio*Z/ids.length;
    const settled=observations>=3&&best.p>=.85&&compatible.size===1&&(!strict||eValue>=20);
    return {ranking,best,eValue,compatible:[...compatible],observations,agreements,settled,done:settled||history.length>=MAX};
  }
  function h(v){return v? -v*Math.log2(v):0;}
  function info(q,ranking) {
    const K=options(q).length,noise=EPS/(K-1);
    const groups={};
    for(const r of ranking){
      const y=q.pred[r.id];
      groups[y]=(groups[y]||0)+r.p;
    }
    const joined=Object.values(groups);
    const entropy=joined.reduce((acc,p)=>acc+h(noise+(1-EPS-noise)*p),0)+(K-joined.length)*h(noise);
    return Math.max(0,entropy-h(1-EPS)-(K-1)*h(noise));
  }
  function choose(domain,history,stats=posterior(domain,history)) {
    const bank=banks[domain].bank;
    if(!history.length)return bank[0];
    const seen=new Set(history.map(r=>r.id));
    // Penalise long traces and re-use of the same partition of model predictions.
    const pattern=q=>{
      const groups=new Map();
      return Object.values(q.pred).map(v=>{if(!groups.has(v))groups.set(v,groups.size);return groups.get(v);}).join(",");
    };
    const used=new Set(history.map(r=>pattern(banks[domain].byId.get(r.id))));
    let best=null,score=-Infinity;
    for(const q of bank){
      if(seen.has(q.id))continue;
      const g=info(q,stats.ranking)/((1+.09*(q.a.length-1))*(used.has(pattern(q))?1.6:1));
      if(g>score+1e-9||(Math.abs(g-score)<1e-9&&q.a.length<best.a.length)){score=g;best=q;}
    }
    return best;
  }
  // Find a shortest order-preserving witness *within the selected trace*, not a global minimum.
  function shrink(q,id) {
    check(q);
    if(id==="truth"||run(q)===run(q,id))return null;
    const n=q.a.length,idx=[];
    function visit(start,left){
      if(!left){
        const candidate={domain:q.domain,a:idx.map(i=>q.a[i]),...(q.domain==="cache"?{s:q.s,b:q.b,e:q.e}:q.domain==="page"?{f:q.f}:{x:q.x})};
        if(run(candidate)!==run(candidate,id))return {q:candidate,indices:idx.slice()};
        return null;
      }
      for(let i=start;i<=n-left;i++){idx.push(i);const r=visit(i+1,left-1);idx.pop();if(r)return r;}
      return null;
    }
    for(let length=1;length<=n;length++){const r=visit(0,length);if(r)return r;}
    return null;
  }
  function caseFor(domain,history,strict=false) {
    const st=posterior(domain,history,strict);
    const wrong=st.ranking.find(r=>r.id!=="truth").id;
    const q=history.map(r=>banks[domain].byId.get(r.id)).filter(q=>q.pred.truth!==q.pred[wrong])[0]||
      banks[domain].bank.filter(q=>q.pred.truth!==q.pred[wrong]).sort((a,b)=>a.a.length-b.a.length)[0];
    const witness=shrink(q,wrong);
    const pool=banks[domain].pool.filter(t=>t.pred.truth!==t.pred[wrong]).sort((a,b)=>a.a.length-b.a.length);
    const short=pool[0], varied=pool.find(t=>t.a.length>short.a.length&&t.a.length<=short.a.length+2&&t.id!==short.id)||pool[1];
    const other=pool.slice().reverse().find(t=>t.id!==short.id&&t.id!==varied.id);
    return {st,wrong,q,witness,transfer:[short,varied,other].filter(Boolean)};
  }
  function explain(q){
    const t=run(q,"truth",true),z=t.rows.at(-1);
    if(q.domain==="lower"){
      const j=Number(t.answer);
      return (j?"左侧末项 "+q.a[j-1]+" < "+q.x+"。":"左侧为空。")+(j<q.a.length?"下标 "+j+" 的值 "+q.a[j]+" ≥ "+q.x+"，它是第一个可行位置。":"没有可行元素，返回数组长度 "+j+"。");
    }
    if(q.domain==="page"){
      return "访问页 "+z.page+" 时，指针起于框 "+z.handBefore+"。"+
        (z.out==="H"?"该页已在框中，置访问位 R=1，指针保持在框 "+z.handAfter+"。":z.out==="M"?"仍有空页框，装入框 "+z.evictAt+" 并置 R=1，指针移至框 "+z.handAfter+"。":"扫描将沿途 R=1 清零后，在框 "+z.evictAt+" 遇 R=0 换出页 "+z.victim+"，新页置 R=1，指针移至框 "+z.handAfter+"。");
    }
    return hex(z.addr)+" 属于块 "+z.block+"，落在组 "+z.index+"。"+
      (z.out==="H"?"该组已含此块，所以命中；把它移到最近使用端。":z.out==="M"?"该组没有此块，还有空行，直接装入。":"该组已满且不含此块，替换最久未用的块 "+z.victim+"。");
  }
  // Smallest contradictory subset makes refusal explainable, even with skipped probes.
  function conflict(domain,history){
    if(posterior(domain,history).compatible.length)return [];
    let best=history;
    for(let mask=1;mask<(1<<history.length);mask++){
      const subset=history.filter((_,i)=>mask&(1<<i));
      if(subset.length<best.length&&!posterior(domain,subset).compatible.length)best=subset;
    }
    return best;
  }
  function validateLog(row,final=true) {
    if(!row||!Object.hasOwn(SPACE,row.domain)||!Array.isArray(row.history)||row.history.length>MAX)throw Error("无效报告。");
    const d=row.domain,h=[],strict=row.strict===true;
    for(const item of row.history){
      const st=posterior(d,h,strict);
      if(st.done||!item||item.id!==choose(d,h,st).id)throw Error("题目路径不符合规则。");
      h.push({id:item.id,answer:item.answer});
    }
    if(final&&!posterior(d,h,strict).done)throw Error("诊断未结束。");
    const result={domain:d,history:h,strict};
    if(row.transfer){
      const q=caseFor(d,h).transfer.find(q=>q.id===row.transfer.id);
      if(!q||!options(q).includes(row.transfer.answer))throw Error("迁移题无效。");
      result.transfer={id:q.id,answer:row.transfer.answer};
    }
    return result;
  }
  function checkpointList(domain,w){
    const rows=run(w,"truth",true).rows;
    return domain==="cache"?
      rows.map((r,i)=>({step:i+1,mark:"第 "+(i+1)+" 步 · "+hex(r.addr),fact:"先确认块 "+r.block+" 映射到组 "+r.index+"。用手遮住后面的访问，画出此刻组内的块。"})):
      domain==="page"?
      rows.map((r,i)=>({step:i+1,mark:"第 "+(i+1)+" 步 · 页 "+r.page,fact:"先标出扫描前指针在框 "+r.handBefore+"。逐框核对各页的访问位 R 是 1 还是 0，再看指针停在框 "+r.handAfter+"。"})):
      rows.filter(r=>r.m!==null).map((r,i)=>({step:i+1,mark:"第 "+(i+1)+" 步 · mid="+r.m,fact:"写出 ["+r.l+", "+r.r+") 的两个端点。比较中点值 "+r.v+" 和目标 "+w.x+"，再决定哪一侧还可能有答案。"}));
  }
  // The model selects among teacher-authored, trace-grounded interventions only.
  function plans(domain,history){
    const c=caseFor(domain,history),w=c.witness.q,rule=SPACE[domain].rules[c.wrong];
    return {checkpoints:checkpointList(domain,w),strategies:[
      {id:"contrast",name:"对比两条规则",hint:rule[2]},
      {id:"trace",name:"重画一步状态",hint:domain==="cache"?"空行也要画出来。每次只改被访问的那一组；检查命中后先后次序有没有变化。":domain==="page"?"画出圆环上的全部页框、每框的 R 位和当前指针箭头。命中只改 R=1 不动指针；替换后指针必须顺移一格。":"用两种颜色标出已排除的左、右区间，写出它们各自满足的不等式。"},
      {id:"boundary",name:"试一个临界条件",hint:domain==="cache"?"把块大小改成 1，或把每组行数改成 1。哪种改动会让两套推演暂时一致？在工坊里验证。":domain==="page"?"删去中间一次重访命中，或把页框数改成 2。观察哪一步开始指针位置或 R 位分道扬镳。":"把目标改成比所有元素都大，再改成最左边的值。两次检验分别在检查哪个边界？"}
    ],transfer:c.transfer.map((t,i)=>({id:t.id,name:["短例复练","变式迁移","长例挑战"][i]}))};
  }
  // Aggregate-only classroom briefing candidates (no individual student records required).
  function classPlans(domain,counts={}){
    if(!Object.hasOwn(SPACE,domain))throw Error("未知实验。");
    const nonTruth=keys(domain).slice(1);
    const ranked=nonTruth.slice().sort((a,b)=>(Number(counts[b])||0)-(Number(counts[a])||0));
    const rules=ranked.filter(k=>(Number(counts[k])||0)>0).slice(0,3);
    if(!rules.length)rules.push(nonTruth[0]);
    const optionsByRule=Object.fromEntries(rules.map(k=>{
      const probe=banks[domain].bank.filter(q=>q.pred.truth!==q.pred[k]).sort((a,b)=>a.a.length-b.a.length)[0];
      const witness=shrink(probe,k)?.q||probe;
      const pool=banks[domain].pool.filter(t=>t.pred.truth!==t.pred[k]).sort((a,b)=>a.a.length-b.a.length);
      const short=pool[0],varied=pool.find(t=>t.a.length>short.a.length&&t.a.length<=short.a.length+2&&t.id!==short.id)||pool[1];
      const long=pool.slice().reverse().find(t=>t.id!==short.id&&t.id!==varied.id);
      return [k,{rule:k,title:SPACE[domain].rules[k][0],prompt:SPACE[domain].rules[k][2],probe,witness,
        checkpoints:checkpointList(domain,witness),polls:[short,varied,long].filter(Boolean)}];
    }));
    const pacings=[
      {id:"vote",name:"同错投票开场",lead:"先不出示标准答案，让全班对最短反例举手预测，暴露分歧后再逐步推演。"},
      {id:"trace",name:"关键步板书重放",lead:"直接在黑板画出分岔步前后的状态，重点核对指针、边界或组内次序。"},
      {id:"contrast",name:"双规则并列对照",lead:"左右并列标准规则与高频错因规则，请学生指出从哪一步开始结果不同。"}
    ];
    return {rules,pacings,optionsByRule};
  }
  return {SPACE,banks,MAX,EPS,plans,classPlans,conflict,validateLog,hex,check,keys,run,options,label,detail,task,posterior,info,choose,shrink,caseFor,explain};
});
