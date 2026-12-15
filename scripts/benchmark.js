"use strict";
/* No student data. Each case is a fixed executable hypothesis passed through a seeded noise channel. */
const fs=require("node:fs"),path=require("node:path");
const F=require("../src/core.js");
const SEED=20261215,REPS=200;
function random(seed){
  let x=seed>>>0;
  return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/2**32;};
}
// Strong nonadaptive comparator: greedily reinforce the least-separated profile pairs.
function fixed(d){
  const {bank}=F.banks[d],ids=F.keys(d),pairs=ids.flatMap((a,i)=>ids.slice(i+1).map(b=>[a,b]));
  const seq=[bank[0]];
  while(seq.length<F.MAX){
    const weights=pairs.map(([a,b])=>1/(1+seq.filter(q=>q.pred[a]!==q.pred[b]).length)**2);
    const score=q=>pairs.reduce((s,[a,b],i)=>s+(q.pred[a]!==q.pred[b]?weights[i]:0),0)/(1+.09*(q.a.length-1));
    seq.push(bank.filter(q=>!seq.includes(q)).sort((a,b)=>score(b)-score(a))[0]);
  }
  return seq;
}
const fixedPaths=Object.fromEntries(Object.keys(F.SPACE).map(d=>[d,fixed(d)]));
const memo=new Map();
function adapt(d,h,st){
  const key=d+h.map(v=>v.id+":"+v.answer).join(",");
  if(!memo.has(key))memo.set(key,F.choose(d,h,st));
  return memo.get(key);
}
function play(d,k,policy,noise,tapes){
  const {bank}=F.banks[d],h=[];
  const strict=policy.startsWith('strict');if(strict)policy=policy.slice(6).toLowerCase();
  let st=F.posterior(d,h,strict),at3=false;
  while(!st.done){
    const i=h.length,[r,wrong,z]=tapes[i];let q;
    if(i===0)q=bank[0];
    else if(policy==="adaptive")q=adapt(d,h,st);
    else if(policy==="fixed")q=fixedPaths[d][i];
    else{let j=Math.floor(z*bank.length);while(h.some(v=>v.id===bank[j].id))j=(j+1)%bank.length;q=bank[j];}
    let options=F.options(q).filter(v=>k===null||v!==q.pred[k]);
    const answer=k===null||r<noise?options[Math.floor(wrong*options.length)]:q.pred[k];
    h.push({id:q.id,answer});st=F.posterior(d,h,strict);
    if(h.length===3)at3=st.settled&&st.best.id===k;
  }
  return {correct:st.settled&&st.best.id===k,incorrect:st.settled&&st.best.id!==k,abstain:!st.settled,at3,rounds:h.length};
}
function count(){return {sessions:0,correct:0,incorrect:0,abstain:0,at3:0,rounds:0};}
function add(t,r){t.sessions++;for(const key of Object.keys(r))t[key]+=Number(r[key]);}
const schema={seed:SEED,repetitions:REPS,maxRounds:F.MAX,notes:"纯合成；非教学效果。题目由显式规则作答，错选时在其他选项中均匀抽取。",domains:{},scenarios:[]};
for(const [d,value]of Object.entries(F.banks)){
  schema.domains[d]={models:F.keys(d).length,diagnosis:value.bank.length,transfer:value.pool.length,fixed:fixedPaths[d].map(q=>q.id)};
}
for(const kind of [0,.1,"random_answers"]){
  const rng=random(SEED),policies=["adaptive","fixed","random","strictAdaptive","strictFixed","strictRandom"];
  const result={noise:kind,policies:Object.fromEntries(policies.map(p=>[p,count()])),breakdown:[]};
  for(const d of Object.keys(F.banks))for(const id of F.keys(d)){
    const byPolicy=Object.fromEntries(policies.map(p=>[p,count()]));
    for(let i=0;i<REPS;i++){
      const tapes=Array.from({length:F.MAX},()=>[rng(),rng(),rng()]);
      for(const p of policies){
        const r=play(d,kind==="random_answers"?null:id,p,kind,tapes);
        add(result.policies[p],r);add(byPolicy[p],r);
      }
    }
    result.breakdown.push({domain:d,profile:kind==="random_answers"?"random":id,policies:byPolicy});
  }
  schema.scenarios.push(result);
}
const summary={...schema,scenarios:schema.scenarios.map(({noise,policies})=>({noise,policies}))};
const outputs={"docs/benchmark.json":JSON.stringify(schema,null,2)+"\n","src/results.js":"window.TF_RESULTS = "+JSON.stringify(summary)+";\n"};
for(const [file,content] of Object.entries(outputs)){
  const f=path.join(__dirname,"..",file);
  if(process.argv.includes("--check")){
    if(fs.readFileSync(f,"utf8")!==content)throw Error("结果不一致："+file);
  }else fs.writeFileSync(f,content);
}
console.log(JSON.stringify(summary,null,2));
