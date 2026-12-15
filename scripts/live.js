"use strict";
// Explicitly requested live smoke check with wholly synthetic fixtures and zero student data.
const fs=require("node:fs"),path=require("node:path");
const {guide,brief,validateConfig}=require("../coach.js"),F=require("../src/core.js");
const history=[];
while(!F.posterior("cache",history).done){
  const q=F.choose("cache",history);history.push({id:q.id,answer:q.pred.byte});
}
if(!process.env.YUANJING_ACCESS_TOKEN||!process.argv.includes("--confirm")){
  console.error("请先在本机设置 YUANJING_ACCESS_TOKEN，再用 node scripts/live.js --confirm [--save] 明确发起元景实测；会消耗少量平台额度。");
  process.exitCode=2;
}else{
  (async()=>{
    const {url:endpoint,model,tokenField}=validateConfig();
    const t1=Date.now();
    const studentGuide=await guide({domain:"cache",history,thought:"两个地址不一样，即使同一组也得换出一个吗？",consent:true});
    const guideMs=Date.now()-t1;
    const t2=Date.now();
    const classBrief=await brief({domain:"cache",counts:{truth:3,byte:5,direct:3,none:1},note:"剩余10分钟，想先投票再板书反例",consent:true});
    const briefMs=Date.now()-t2;
    const receipt={
      mode:"live",
      syntheticOnly:true,
      endpoint,
      model,
      tokenField,
      verifiedAt:new Date().toISOString(),
      checks:{
        guide:{latencyMs:guideMs,result:studentGuide},
        brief:{latencyMs:briefMs,result:classBrief}
      }
    };
    if(process.argv.includes("--save")){
      const out=path.join(__dirname,"..","docs","yuanjing-live-receipt.json");
      fs.writeFileSync(out,JSON.stringify(receipt,null,2)+"\n");
    }
    console.log(JSON.stringify(receipt,null,2));
  })().catch(err=>{
    console.error("未通过元景实测："+(err.code||"ERROR")+(err.status?"（上游 HTTP "+err.status+"）":"")+"。详见 docs/API.md。");
    process.exitCode=1;
  });
}
