"use strict";
/* Single-user teaching server. No logs, analytics, external assets, or key in browser. */
const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const {guide,brief,GuideError,validateConfig}=require("./coach.js");
const {version}=require("./package.json");
const F=require("./src/core.js");
const staticFiles={
  "/":["src/index.html","text/html"],"/src/app.js":["src/app.js","text/javascript"],
  "/src/core.js":["src/core.js","text/javascript"],"/src/style.css":["src/style.css","text/css"],
  "/src/results.js":["src/results.js","text/javascript"],"/assets/icon.svg":["assets/icon.svg","image/svg+xml"]
};
function allowedHost(host){
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i.test(host);
}
function localConfig(opts){
  if((opts.docker??process.env.TRACEFORK_DOCKER)==="1")return {configured:false,error:"LOCAL_ONLY"};
  try{validateConfig(opts);return {configured:true};}
  catch(err){return {configured:false,error:err instanceof GuideError?err.code:"INTERNAL"};}
}
function server(opts={}){
  const calls=[];
  return http.createServer(async(req,res)=>{
    res.setHeader("Cache-Control","no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("Content-Security-Policy","default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    const send=(status,value,type="application/json")=>{
      res.writeHead(status,{"Content-Type":type+"; charset=utf-8"});
      res.end(type==="application/json"?JSON.stringify(value):value);
    };
    const host=req.headers.host||"";
    if(!allowedHost(host)||
      (req.headers.origin&&req.headers.origin!=="http://"+host&&req.headers.origin!=="https://"+host))
      return send(403,{error:"ORIGIN"});
    try{
      if(req.method==="GET"){
        if(req.url==="/api/status"){
          const s=localConfig(opts);
          return send(200,{configured:s.configured,version,...(s.error&&s.error!=="UNCONFIGURED"?{error:s.error}:{})});
        }
        if(!Object.hasOwn(staticFiles,req.url))return send(404,{error:"NOT_FOUND"});
        const [file,type]=staticFiles[req.url];
        return send(200,fs.readFileSync(path.join(__dirname,file)),type);
      }
      if(req.method!=="POST"||!["/api/guide","/api/brief","/api/simulate"].includes(req.url))return send(404,{error:"NOT_FOUND"});
      if(!/^application\/json(?:;|$)/i.test(req.headers["content-type"]||""))return send(415,{error:"TYPE"});
      let bytes=0,chunks=[];
      for await(const chunk of req){bytes+=chunk.length;if(bytes>8192)return send(413,{error:"LARGE"});chunks.push(chunk);}
      let data;
      try{data=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{return send(400,{error:"JSON"});}
      if(req.url==="/api/simulate"){
        try{
          const {question,rule="truth"}=data;
          return send(200,F.run(question,rule,true));
        }catch{return send(400,{error:"INPUT"});}
      }
      const config=localConfig(opts);
      if(!config.configured)return send(503,{error:config.error});
      const now=Date.now();
      while(calls.length&&calls[0]<=now-60000)calls.shift();
      if(calls.length>=5)return send(429,{error:"QUOTA"});
      calls.push(now);
      const v=req.url==="/api/brief"?await brief(data,opts):await guide(data,opts);
      return send(200,v);
    }catch(err){
      const code=err instanceof GuideError?err.code:"INTERNAL";
      return send(["CONSENT","PRIVACY","INPUT"].includes(code)?400:502,{error:code});
    }
  });
}
if(require.main===module){
  const port=Number(process.env.PORT||4173),host=process.env.TRACEFORK_DOCKER==="1"?"0.0.0.0":"127.0.0.1";
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error("PORT 需为 1024–65535。");
  server().listen(port,host,()=>console.log("分岔实验室  http://127.0.0.1:"+port+"  ·  "+(localConfig({}).configured?"已配置元景凭据，尚未验证":"本地规则模式")));
}
module.exports=server;
