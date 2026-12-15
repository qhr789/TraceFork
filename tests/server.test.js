"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {guide,brief,parse,prepare,prepareBrief,parseBrief,resolveEndpoint,resolveModel,ENDPOINT}=require("../coach.js");
const server=require("../server.js");
const input={domain:"cache",history:[{id:"C001",answer:"E"},{id:"C041",answer:"M"},{id:"C002",answer:"M"}],
  thought:"同一块里两个字节也要占两个格子吗？",consent:true};
const valid={intent:"concept",strategy:"contrast",step:1,transfer:"CT001"};
const briefInput={domain:"cache",counts:{truth:3,byte:4,direct:2,none:1},note:"课上还剩 8 分钟，先投票再讲",consent:true};
const validBrief={primary:"byte",pacing:"vote",step:2,poll:"CT001"};
const mock=async (url,o)=>{
  assert.equal(url,ENDPOINT);assert.equal(o.headers.Authorization,"Bearer sentinel");assert.equal(o.redirect,"error");
  const body=JSON.parse(o.body);assert.equal(body.model,"yuanjing-70b-chat");assert.equal(body.stream,false);
  assert.equal(body.max_new_tokens,320);assert.equal(body.max_tokens,undefined);
  assert.ok(!JSON.stringify(body).includes("sentinel"));
  const isBrief=body.messages[1].content.includes("规则分布");
  const payload=isBrief?validBrief:valid;
  return {ok:true,json:async()=>({choices:[{message:{content:"<think>内部推理不外露</think>\n```json\n"+JSON.stringify(payload)+"\n```"}}]})};
};
test("official 70B: max_new_tokens, fixed origin, <think> stripping, guide and brief",async()=>{
  const r=await guide(input,{token:"sentinel",model:"yuanjing-70b-chat",transport:mock});
  assert.equal(r.strategy,"contrast");assert.equal(r.transfer,"CT001");
  const b=await brief(briefInput,{token:"sentinel",model:"yuanjing-70b-chat",transport:mock});
  assert.equal(b.primary,"byte");assert.equal(b.pacing,"vote");assert.equal(b.poll,"CT001");
  assert.equal(resolveEndpoint("https://maas-api.ai-yuanjing.com/openapi/compatible-mode/v1"),ENDPOINT);
});
test("documented Yuanjing gpt-oss-20b uses max_tokens, never both fields",async()=>{
  const result=await guide(input,{token:"sentinel",model:"gpt-oss-20b",transport:async (url,o)=>{
    assert.equal(url,ENDPOINT);
    const b=JSON.parse(o.body);
    assert.equal(b.model,"gpt-oss-20b");assert.equal(b.max_tokens,320);assert.equal(b.max_new_tokens,undefined);
    return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(valid)}}]})};
  }});
  assert.equal(result.model,"gpt-oss-20b");
  assert.equal(result.provider,"中国联通 · 元景 MaaS");
});
test("misconfigured endpoints/models are rejected before any transport call",async()=>{
  for(const endpoint of [
    "https://example.invalid/openapi/compatible-mode/v1/chat/completions",
    "https://maas.ai-yuanjing.com/openapi/compatible-mode/v1",
    "http://maas-api.ai-yuanjing.com/openapi/compatible-mode/v1",
    "https://name@maas-api.ai-yuanjing.com/openapi/compatible-mode/v1",
    ENDPOINT+"?sample=placeholder",ENDPOINT+"#fragment",ENDPOINT+"-other",
    "https://maas-api.ai-yuanjing.com:8443/openapi/compatible-mode/v1",
    "https://maas-api.ai-yuanjing.com.evidence.invalid/openapi/compatible-mode/v1"
  ]) {
    assert.throws(()=>resolveEndpoint(endpoint),{code:"ENDPOINT"});
    await assert.rejects(guide(input,{token:"sentinel",endpoint,transport:assert.fail}),{code:"ENDPOINT"});
  }
  assert.throws(()=>resolveModel("ecnu-plus"),{code:"MODEL_CONFIG"});
  await assert.rejects(guide(input,{token:"bad value",transport:assert.fail}),{code:"TOKEN_CONFIG"});
});
test("reject missing consent / malformed input / likely identifiers on both guide and brief",()=>{
  assert.throws(()=>prepare({...input,consent:false}),{code:"CONSENT"});
  assert.throws(()=>prepare({...input,thought:"我的邮箱 a@example.test"}),{code:"PRIVACY"});
  assert.throws(()=>prepare({...input,thought:"11111111111"}),{code:"PRIVACY"});
  assert.throws(()=>prepare({...input,history:[]}),{code:"INPUT"});
  assert.throws(()=>prepareBrief({...briefInput,consent:false}),{code:"CONSENT"});
  assert.throws(()=>prepareBrief({...briefInput,counts:{}}),{code:"INPUT"});
  assert.throws(()=>prepareBrief({...briefInput,counts:{unknown:2}}),{code:"INPUT"});
  assert.throws(()=>prepareBrief({...briefInput,note:"联系我 https://bad.test"}),{code:"PRIVACY"});
});
test("reject model-invented evidence, out-of-set transfer, extra content",()=>{
  const {plan}=prepare(input);
  for(const invalid of [{...valid,step:99},{...valid,transfer:"CT300"},{...valid,strategy:"new"},{...valid,text:"untrusted"}]){
    assert.throws(()=>parse(JSON.stringify(invalid),plan),{code:"CONTRACT"});
  }
  assert.throws(()=>parse("bad-json",plan),{code:"CONTRACT"});
  const bp=prepareBrief(briefInput).plan;
  for(const invalid of [{...validBrief,primary:"fifo"},{...validBrief,pacing:"free"},{...validBrief,step:99},{...validBrief,poll:"CT999"},{...validBrief,extra:1}]){
    assert.throws(()=>parseBrief(JSON.stringify(invalid),bp),{code:"CONTRACT"});
  }
});
test("failure modes never become successful AI responses",async()=>{
  await assert.rejects(guide(input,{token:""}),{code:"UNCONFIGURED"});
  for(const [status,code] of [[401,"AUTH"],[403,"AUTH"],[429,"QUOTA"],[500,"UPSTREAM"]])
    await assert.rejects(guide(input,{token:"test",transport:async()=>({ok:false,status})}),{code,status});
  await assert.rejects(guide(input,{token:"test",transport:async()=>{throw Error("offline");}}),{code:"NETWORK"});
});
test("loopback status, same-origin checks, safe file list and numerical API",async t=>{
  const instance=server({token:"sentinel",model:"yuanjing-70b-chat",transport:mock});
  await new Promise(r=>instance.listen(0,"127.0.0.1",r));t.after(()=>instance.close());
  const base="http://127.0.0.1:"+instance.address().port;
  const post=(route,j,origin=base)=>fetch(base+route,{method:"POST",headers:{"Content-Type":"application/json",Origin:origin},body:JSON.stringify(j)});
  assert.equal((await fetch(base+"/coach.js")).status,404);
  const status=await(await fetch(base+"/api/status")).json();
  assert.deepEqual(status,{configured:true,version:"1.1.1"});
  assert.equal((await post("/api/guide",input,"https://example.invalid")).status,403);
  assert.equal((await post("/api/guide",input)).status,200);
  assert.equal((await post("/api/brief",briefInput)).status,200);
  assert.equal((await post("/api/guide",{data:"x".repeat(8300)})).status,413);
  const sim=await(await post("/api/simulate",{question:{domain:"cache",a:[0,8,1],s:1,e:2,b:2}})).json();
  assert.equal(sim.answer,"H");assert.equal(sim.rows.length,3);
  const pageSim=await(await post("/api/simulate",{question:{domain:"page",a:[1,2,3,2,1,4],f:3},rule:"lru"})).json();
  assert.equal(pageSim.answer,"3");
  assert.equal((await post("/api/simulate",{question:{domain:"lower",a:[6,3],x:2}})).status,400);
});

test("Docker is local-only; no token use, no broad Host allowance",async t=>{
  const instance=server({docker:"1",token:"sentinel",endpoint:"https://example.invalid/v1",transport:assert.fail});
  await new Promise(r=>instance.listen(0,"127.0.0.1",r));t.after(()=>instance.close());
  const base="http://127.0.0.1:"+instance.address().port;
  const status=await(await fetch(base+"/api/status")).json();
  assert.deepEqual(status,{configured:false,version:"1.1.1",error:"LOCAL_ONLY"});
  const result=await fetch(base+"/api/brief",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(briefInput)});
  assert.equal(result.status,503);assert.deepEqual(await result.json(),{error:"LOCAL_ONLY"});
});
