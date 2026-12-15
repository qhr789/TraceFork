#!/usr/bin/env node
"use strict";
/* Zero-dependency CLI for EduWork / AI Tutoring Agents & reproducible verification. */
const F=require("../src/core.js");
function runCli(argv){
  const [cmd,arg1,arg2]=argv;
  if(cmd==="rules"){
    const domains=arg1?[arg1]:Object.keys(F.SPACE);
    const out={};
    for(const d of domains){
      if(!Object.hasOwn(F.SPACE,d))throw Error("未知模块："+d);
      out[d]={name:F.SPACE[d].name,brief:F.SPACE[d].brief,
        rules:Object.fromEntries(Object.entries(F.SPACE[d].rules).map(([k,[title,definition,prompt]])=>[k,{title,definition,prompt}]))};
    }
    return out;
  }
  if(cmd==="simulate"){
    if(!arg1)throw Error("用法：node scripts/cli.js simulate '<question-json>' [rule]");
    const q=F.check(JSON.parse(arg1)),rule=arg2||"truth";
    const trace=F.run(q,rule,true);
    const predictions=Object.fromEntries(F.keys(q.domain).map(k=>[k,F.run(q,k)]));
    const standardExplain=F.explain(q);
    const explain=rule==="truth"?standardExplain:
      F.SPACE[q.domain].rules[rule][1]+" 按此对照规则，末次结果为："+F.label(q,trace.answer)+"。";
    return {question:q,rule,answer:trace.answer,label:F.label(q,trace.answer),explain,
      ...(rule==="truth"?{}:{standardExplain}),predictions,rows:trace.rows};
  }
  if(cmd==="shrink"){
    if(!arg1||!arg2)throw Error("用法：node scripts/cli.js shrink '<question-json>' <wrong-rule>");
    const q=F.check(JSON.parse(arg1)),w=F.shrink(q,arg2);
    if(!w)return {distinguishable:false,reason:"两条规则在该输入上的末次输出一致。"};
    return {
      distinguishable:true,
      originalLength:q.a.length,
      witnessLength:w.q.a.length,
      keptIndices:w.indices,
      witness:w.q,
      truth:F.run(w.q,"truth",true),
      contrasted:{rule:arg2,title:F.SPACE[q.domain].rules[arg2][0],...F.run(w.q,arg2,true)}
    };
  }
  if(cmd==="diagnose"){
    if(!arg1)throw Error("用法：node scripts/cli.js diagnose '{\"domain\":\"cache\",\"history\":[...],\"strict\":false}'");
    const payload=JSON.parse(arg1),d=payload.domain;
    if(!Object.hasOwn(F.SPACE,d))throw Error("未知模块："+d);
    const {strict,history}=F.validateLog({...payload,history:payload.history??[]},false);
    const st=F.posterior(d,history,strict);
    const next=st.done?null:F.choose(d,history,st);
    const summary=st.done?F.caseFor(d,history,strict):null;
    return {
      domain:d,strict,done:st.done,settled:st.settled,
      best:st.best,eValue:Number(st.eValue.toFixed(4)),
      compatible:st.compatible,
      conflicts:st.compatible.length?[]:F.conflict(d,history),
      nextQuestion:next?{id:next.id,task:F.task(next),detail:F.detail(next),a:next.a,options:F.options(next)}:null,
      witness:summary?.witness?.q||null,
      transferCandidates:summary?summary.transfer.map(t=>({id:t.id,detail:F.detail(t),a:t.a})):[]
    };
  }
  throw Error("支持命令：rules | simulate | shrink | diagnose");
}
if(require.main===module){
  try{
    console.log(JSON.stringify(runCli(process.argv.slice(2)),null,2));
  }catch(err){
    console.error(JSON.stringify({error:err.message}));
    process.exitCode=1;
  }
}
module.exports={runCli};
