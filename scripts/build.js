"use strict";
const fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"..");
function read(f){return fs.readFileSync(path.join(root,f),"utf8");}
const icon="data:image/svg+xml;base64,"+Buffer.from(read("assets/icon.svg")).toString("base64");
let html=read("src/index.html").replaceAll("/assets/icon.svg",icon)
  .replace('<link rel="stylesheet" href="/src/style.css">',()=>"<style>"+read("src/style.css")+"</style>");
for(const n of ["core","results","app"]){
  const js=read("src/"+n+".js");
  html=html.replace('<script src="/src/'+n+'.js"></script>',()=>"<script>"+js.replace(/<\/script/gi,"<\\/script")+"</script>");
}
const target=path.join(root,"demo","TraceFork.html");
if(process.argv.includes("--check")){
  if(fs.readFileSync(target,"utf8")!==html)throw Error("离线文件需重新构建。");
}else fs.writeFileSync(target,html);
console.log("demo/TraceFork.html: "+Buffer.byteLength(html)+" bytes");
