"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {runCli}=require("../scripts/cli.js");
const {summarizeFiles,formatMarkdown}=require("../scripts/pilot_summary.js");
const F=require("../src/core.js");

test("EduWork CLI: rules, simulate, shrink and diagnose across all 3 CS domains",()=>{
  const allRules=runCli(["rules"]);
  assert.deepEqual(Object.keys(allRules),["cache","lower","page"]);
  assert.equal(Object.keys(allRules.page.rules).length,6);

  const sim=runCli(["simulate",'{"domain":"page","f":3,"a":[1,2,3,2,1,4]}',"truth"]);
  assert.equal(sim.answer,"1");
  assert.equal(sim.predictions.lru,"3");
  assert.equal(sim.predictions.cold0,"3");

  const shrunk=runCli(["shrink",'{"domain":"page","f":3,"a":[1,2,3,2,1,4]}',"lru"]);
  assert.equal(shrunk.distinguishable,true);
  assert.equal(shrunk.originalLength,6);
  assert.equal(shrunk.witnessLength,5);
  assert.deepEqual(shrunk.witness.a,[1,2,3,1,4]);

  const diag=runCli(["diagnose",'{"domain":"cache","strict":false,"history":[{"id":"C001","answer":"E"}]}']);
  assert.equal(diag.done,false);
  assert.ok(diag.nextQuestion&&diag.nextQuestion.id);
});

test("EduWork SKILL.md frontmatter and anonymous pilot report aggregator",()=>{
  const skill=fs.readFileSync(path.join(__dirname,"..","skills","tracefork","SKILL.md"),"utf8");
  assert.match(skill,/^---\nname:\s*tracefork\ndescription:\s*.+\n---/);
  assert.ok(skill.includes("node scripts/cli.js simulate"));

  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"tf-pilot-"));
  try{
    const h=[];
    while(!F.posterior("page",h,true).done){
      const q=F.choose("page",h,F.posterior("page",h,true));
      h.push({id:q.id,answer:q.pred.cold0});
    }
    const tr=F.caseFor("page",h,true).transfer[0];
    const validReport={schema:"tracefork/1",id:"a1b2c3d4e5f60718",domain:"page",strict:true,history:h,
      transfer:{id:tr.id,answer:tr.pred.truth},demo:false};
    const demoReport={...validReport,id:"1111222233334444",demo:true};
    fs.writeFileSync(path.join(dir,"r1.json"),JSON.stringify(validReport));
    fs.writeFileSync(path.join(dir,"r1-dup.json"),JSON.stringify(validReport));
    fs.writeFileSync(path.join(dir,"r2-demo.json"),JSON.stringify(demoReport));
    const summary=summarizeFiles(fs.readdirSync(dir).map(f=>path.join(dir,f)));
    assert.equal(summary.validTotal,1);
    assert.equal(summary.skipped,2);
    assert.equal(summary.byDomain.page.rules.cold0,1);
    assert.equal(summary.byDomain.page.transferPassed,1);
    assert.ok(formatMarkdown(summary).includes("页面置换"));
  }finally{
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test("CLI labels contrasted reasoning separately from the standard explanation",()=>{
  const q='{"domain":"lower","a":[1,3,3,5],"x":3}';
  const r=runCli(["simulate",q,"early"]);
  assert.equal(r.answer,"2");
  assert.match(r.explain,/下标 2/);
  assert.match(r.standardExplain,/下标 1/);
  assert.equal(runCli(["simulate",q,"truth"]).standardExplain,undefined);
  const bad='{"domain":"cache","history":[{"id":"C041","answer":"M"}]}';
  assert.throws(()=>runCli(["diagnose",bad]),/题目路径/);
});
