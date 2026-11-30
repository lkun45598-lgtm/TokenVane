// Synthetic v4 logs: never copy real message bodies into test fixtures.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const root=process.argv[2],mode=process.argv[3]??'create';
const folder=path.join(root,'sessions','workspace','main');
fs.mkdirSync(folder,{recursive:true});
const file=path.join(folder,'session.v4.jsonl.zstd');
const frame=rows=>zlib.zstdCompressSync(Buffer.from(rows.map(row=>typeof row==='string'?row:JSON.stringify(row)).join('\n')+'\n'));
const usage=(input,cache,output)=>({inputTokens:input,cacheReadTokens:cache,cacheWriteTokens:0,outputTokens:output,totalTokens:input+cache+output});
const message=(id,seq,counts)=>({type:'assistant/message',seq,time:1795910400000,data:{message:{id,role:'assistant',content:'private conversation body'},usage:counts,stream:[{chunk:{usage:counts}}]}});
if(mode==='append'){fs.appendFileSync(file,frame([message('fixture-added',8,usage(10,50,2))]));}
else if(mode==='corrupt'){fs.writeFileSync(file,Buffer.from('not a valid zstd frame'));}
else{
  const header={type:'session',version:4,id:'fixture-session',cwd:'D:\\Harness fixture\\project'};
  fs.writeFileSync(file,Buffer.concat([
    frame([header,{type:'model/selection',seq:0,data:{model:'not-the-request-model'}},{type:'request/context',seq:1,data:{model:'deepseek-flash'}}]),
    frame([message('fixture-one',2,usage(20,100,5))]),
    frame(['{malformed usage metadata',{type:'request/context',seq:3,data:{model:'deepseek-v4-pro'}},message('fixture-two',4,usage(30,200,7))]),
    frame([message('fixture-two',4,usage(30,200,7)),{type:'assistant/attempt',seq:5,time:1795910400000,data:{stream:[]}}]),
  ]));
  const copy=path.join(root,'sessions','workspace','copy');fs.mkdirSync(copy,{recursive:true});
  fs.copyFileSync(file,path.join(copy,'session.v4.jsonl.zstd'));
  const seed=path.join(root,'sessions','workspace','seed');fs.mkdirSync(seed,{recursive:true});
  fs.writeFileSync(path.join(seed,'session.v4.jsonl'),JSON.stringify({...header,id:'empty-seed'})+'\n');
}
