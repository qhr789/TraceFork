#!/usr/bin/env node
"use strict";
/* Aggregate anonymous tracefork/1 JSON reports from a classroom pilot without storing PII. */
const fs=require("node:fs"),path=require("node:path");
const F=require("../src/core.js");
function summarizeFiles(files){
  const seen=new Set(),byDomain=Object.fromEntries(Object.keys(F.SPACE).map(d=>[d,{
    total:0,strict:0,settled:0,unsettled:0,rounds:0,transferAnswered:0,transferPassed:0,rules:{}
  }]));
  let skipped=0;
  for(const file of files){
    try{
      const stat=fs.statSync(file);
      if(stat.size>9000)throw Error();
      const raw=JSON.parse(fs.readFileSync(file,"utf8"));
      if(raw.schema!=="tracefork/1"||raw.demo!==false||typeof raw.id!=="string"||!/^[a-f0-9]{16}$/.test(raw.id)||seen.has(raw.id))throw Error();
      const row=F.validateLog(raw);
      seen.add(raw.id);
      const bucket=byDomain[row.domain],st=F.posterior(row.domain,row.history,row.strict);
      bucket.total++;bucket.rounds+=row.history.length;
      if(row.strict)bucket.strict++;
      if(st.settled){bucket.settled++;bucket.rules[st.best.id]=(bucket.rules[st.best.id]||0)+1;}
      else{bucket.unsettled++;bucket.rules.none=(bucket.rules.none||0)+1;}
      if(row.transfer){
        bucket.transferAnswered++;
        const q=F.banks[row.domain].byId.get(row.transfer.id);
        if(q&&q.pred.truth===row.transfer.answer)bucket.transferPassed++;
      }
    }catch{skipped++;}
  }
  return {validTotal:seen.size,skipped,byDomain};
}
function formatMarkdown(summary){
  const lines=["# 课堂匿名试用汇总（自动校验生成）","","- 有效去重报告：**"+summary.validTotal+"** 份（跳过演示/重复/越界文件 "+summary.skipped+" 份）",""];
  lines.push("| 模块 | 有效份数 | 审慎模式 | 唯一规则相符 | 证据不足（拒判） | 平均题数 | 保留迁移题答对 |");
  lines.push("|---|---:|---:|---:|---:|---:|---:|");
  for(const [d,b] of Object.entries(summary.byDomain)){
    if(!b.total)continue;
    const avg=(b.rounds/b.total).toFixed(2);
    const tr=b.transferAnswered?`${b.transferPassed}/${b.transferAnswered} (${(100*b.transferPassed/b.transferAnswered).toFixed(1)}%)`:"未作答";
    lines.push(`| ${F.SPACE[d].name} | ${b.total} | ${b.strict} | ${b.settled} | ${b.unsettled} | ${avg} | ${tr} |`);
  }
  return lines.join("\n");
}
if(require.main===module){
  const dir=process.argv[2];
  if(!dir||!fs.existsSync(dir)){
    console.error("用法：node scripts/pilot_summary.js <匿名报告目录> [--json]");
    process.exitCode=2;
  }else{
    const files=fs.readdirSync(dir).filter(f=>f.endsWith(".json")).map(f=>path.join(dir,f));
    const res=summarizeFiles(files);
    console.log(process.argv.includes("--json")?JSON.stringify(res,null,2):formatMarkdown(res));
  }
}
module.exports={summarizeFiles,formatMarkdown};
