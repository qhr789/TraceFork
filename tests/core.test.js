"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const F=require("../src/core.js");
function cacheRef({s,b,e,a}){
  const lines=Array.from({length:2**s},()=>new Map()),out=[];
  a.forEach((addr,t)=>{
    const n=Math.floor(addr/(2**b)),line=lines[n%(2**s)];
    let ans="M";
    if(line.has(n))ans="H";
    else if(line.size===e){
      const victim=[...line.keys()].reduce((x,y)=>line.get(x)<line.get(y)?x:y);
      line.delete(victim);ans="E";
    }
    line.set(n,t);out.push(ans);
  });return out;
}
function pageRef({f,a}){
  const ring=Array.from({length:f},()=>({page:null,bit:0}));
  let ptr=0,out=[];
  for(const p of a){
    const hit=ring.find(slot=>slot.page===p);
    if(hit){hit.bit=1;out.push("H");continue;}
    const emptyIdx=ring.findIndex(slot=>slot.page===null);
    if(emptyIdx>=0){ring[emptyIdx]={page:p,bit:1};ptr=(emptyIdx+1)%f;out.push("M");continue;}
    while(ring[ptr].bit===1){ring[ptr].bit=0;ptr=(ptr+1)%f;}
    const evicted=ring[ptr].page;
    ring[ptr]={page:p,bit:1};ptr=(ptr+1)%f;
    out.push(String(evicted));
  }
  return out;
}
function verify(q){
  if(q.domain==="cache")assert.deepEqual(F.run(q,"truth",true).rows.map(r=>r.out),cacheRef(q));
  else if(q.domain==="page")assert.deepEqual(F.run(q,"truth",true).rows.map(r=>r.out),pageRef(q));
  else{const at=q.a.findIndex(x=>x>=q.x);assert.equal(F.run(q),String(at<0?q.a.length:at));}
}
test("independent timestamp/linear/ring oracles: all 1,603 fixtures",()=>{
  let n=0;
  for(const {bank,pool,byId} of Object.values(F.banks)){
    const known=new Set();
    for(const q of [...bank,...pool]){
      verify(q);n++;assert.ok(byId.has(q.id));
      const sig=JSON.stringify([q.domain,q.a,q.s,q.b,q.e,q.x,q.f]);
      assert.ok(!known.has(sig));known.add(sig);
    }
  }assert.equal(n,1603);
});
test("independent oracles: 6,000 generated inputs across full custom parameter range",()=>{
  let state=175;const r=n=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state%n;};
  for(let i=0;i<2000;i++){
    verify({domain:"cache",s:r(5),b:r(7),e:r(4)+1,a:Array.from({length:1+r(12)},()=>r(i%2?65536:24))});
    verify({domain:"lower",x:r(20)-10,a:Array.from({length:1+r(12)},()=>r(20)-10).sort((a,b)=>a-b)});
    verify({domain:"page",f:2+r(3),a:Array.from({length:1+r(12)},()=>r(i%2?100:8))});
  }
});
test("same wrong answer, separating second question; shortest witness",()=>{
  const q=F.choose("cache",[]);
  assert.deepEqual([q.pred.truth,q.pred.byte,q.pred.direct],["H","E","E"]);
  const t=F.choose("cache",[{id:q.id,answer:"E"}]);
  assert.deepEqual([t.pred.truth,t.pred.byte,t.pred.direct],["H","M","E"]);
  assert.deepEqual(F.shrink(q,"byte").q.a,[0,1]);assert.deepEqual(F.shrink(q,"direct").q.a,[0,8]);
  assert.equal(F.shrink(q,"fifo"),null);
  const pq=F.choose("page",[]);
  assert.deepEqual([pq.pred.truth,pq.pred.lru,pq.pred.cold0],["1","3","3"]);
  const pt=F.choose("page",[{id:pq.id,answer:"3"}]);
  assert.notEqual(pt.pred.lru,pt.pred.cold0);
  assert.deepEqual(F.shrink(pq,"lru").q.a,[1,2,3,1,4]);
});
test("exhaustive witness minimality against independent bit masks",()=>{
  for(const [d,{bank,pool}] of Object.entries(F.banks)){
    for(const q of [...bank,...pool])for(const k of F.keys(d).slice(1)){
      const result=F.shrink(q,k);
      if(q.pred[k]===q.pred.truth){assert.equal(result,null);continue;}
      assert.ok(F.run(result.q)!==F.run(result.q,k));
      for(let mask=1;mask<(1<<q.a.length);mask++){
        const a=q.a.filter((_,i)=>mask&(1<<i));
        if(a.length>=result.q.a.length)continue;
        const w={...q,a};assert.equal(F.run(w),F.run(w,k));
      }
    }
  }
});
test("all 19 simulated profiles: valid, deterministic, 3–4 steps, distinct transfer challenge",()=>{
  for(const d of Object.keys(F.SPACE))for(const k of F.keys(d)){
    const h=[];let st=F.posterior(d,h);
    while(!st.done){
      const q=F.choose(d,h,st);
      assert.ok(!h.some(u=>u.id===q.id));
      assert.ok(F.info(q,st.ranking)>=0);
      h.push({id:q.id,answer:q.pred[k]});st=F.posterior(d,h);
      assert.ok(Math.abs(st.ranking.reduce((s,x)=>s+x.p,0)-1)<1e-10);
    }
    assert.ok(st.settled&&h.length>=3&&h.length<=4);assert.equal(st.best.id,k);
    const c=F.caseFor(d,h);assert.equal(new Set(c.transfer.map(t=>t.id)).size,3);
    for(const t of c.transfer){
      assert.ok(t.pred.truth!==t.pred[c.wrong]);
      assert.ok(F.banks[d].pool.includes(t));
      F.validateLog({domain:d,history:h,transfer:{id:t.id,answer:t.pred.truth}});
    }
    assert.ok(F.plans(d,h).checkpoints.length>0);
  }
});
test("abstain on conflicting or insufficient evidence",()=>{
  const h=[];for(let i=0;i<F.MAX;i++)h.push({id:F.choose("cache",h).id,answer:"?"});
  let s=F.posterior("cache",h);assert.equal(s.observations,0);assert.ok(!s.settled&&s.done);
  h[0].answer="M";s=F.posterior("cache",h);
  assert.equal(s.compatible.length,0);assert.equal(F.conflict("cache",h).length,1);assert.ok(!s.settled);
});
test("invalid input, fabricated path and transfer are rejected",()=>{
  assert.throws(()=>F.run({domain:"cache",s:0,b:2,e:1,a:[-1]}));
  assert.throws(()=>F.run({domain:"lower",x:0,a:[1,0]}));
  assert.throws(()=>F.run({domain:"lower",x:0,a:[]}));
  assert.throws(()=>F.run({domain:"lower",x:0,a:[1]},"__proto__"));
  assert.throws(()=>F.validateLog({domain:"cache",history:[{id:"C021",answer:"H"}]}));
  assert.throws(()=>F.validateLog({domain:"cache",history:[]}));
  assert.throws(()=>F.validateLog({domain:"cache",history:[{id:"C001",answer:"E"},{id:"C041",answer:"M"},{id:"C002",answer:"M"}],transfer:{id:"CT999",answer:"E"}}));
});
test("strict mode uses 20x e-value gate, verified paths, no loss on noiseless profiles",()=>{
  for(const d of Object.keys(F.SPACE))for(const k of F.keys(d)){
    const h=[];let st=F.posterior(d,h,true);
    assert.ok(Math.abs(st.eValue-1)<1e-10);
    while(!st.done){
      const q=F.choose(d,h,st),a=q.pred[k];
      const next=F.options(q).map(answer=>F.posterior(d,[...h,{id:q.id,answer}],true).eValue);
      assert.ok(Math.abs(next.reduce((s,x)=>s+x,0)/next.length-st.eValue)<1e-8);
      h.push({id:q.id,answer:a});st=F.posterior(d,h,true);
    }
    assert.ok(st.eValue>=20&&st.settled&&st.best.id===k);
    F.validateLog({domain:d,history:h,strict:true});
  }
});
