// Run from the application root with node. No personal data, network or test doubles for analytics.
const fs = require('node:fs'), path = require('node:path'), {execFileSync} = require('node:child_process');
const assert = require('node:assert/strict');
const req = require('module').createRequire(path.resolve('package.json'));
const ts = req('typescript');
function load(base) {
  const modules = {};
  function read(name) {
    if (!name.startsWith('.')) return req(name);
    if (modules[name]) return modules[name];
    const file = 'src/tokenvane/lib/' + name.slice(2) + '.ts';
    const source = base ? execFileSync('git',['-C',process.argv[2],'show',base+':'+file],{encoding:'utf8'}) : fs.readFileSync(file,'utf8');
    const js = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
    const out = modules[name] = {};
    new Function('exports','require',js)(out,read);
    return out;
  }
  return {...read('./unified-usage'),...read('./usage-workspace'),...read('./workspace-time')};
}
const old = load('8051adf'), current = process.argv.includes('--baseline') ? old : load();
const size=Number(process.env.SIZE||120000);
const overrides={'["server-3","private"]':{rates:[0.5,0,3,null],note:"test"}};
const now=Date.parse('2026-12-31T15:59:59.000Z');
const dates=Array.from({length:365},(_,i)=>new Date(now-i*86400000).toISOString().slice(0,10));
let seed=744;
const rnd = n => (seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n;
const rows=Array.from({length:size},(_,i)=>{
 const day=rnd(365), h=rnd(86400000), id=rnd(11);
 const sourceId=id<3?'codex-local':'server-'+id;
 return {id:'response:'+i,sourceId,sourceLabel:sourceId,client:['codex','claude-code','api','deepseek-harness','antigravity'][rnd(5)],
   model:['gpt-5.4','claude-sonnet-5-5','private','gpt-5.1','deepseek-flash','unknown','gpt-5.4-mini'][rnd(7)],
   date:dates[day],timestamp:i%43 ? now-day*86400000-h : undefined,project:'/home/fixture/project-'+rnd(171)+'/code',
   usage:[rnd(i%50?10000:600000),rnd(10000),i%7?0:rnd(300),rnd(1500)]};
});
const win=s=>old.workspaceTimeWindow(s,'Asia/Shanghai',now);
const choices=['all','month:2026-12-31','week:2026-12-31','day:2026-12-31'].map(win);
function baseline(w,scope=old.EMPTY_SCOPE){
 const rowsInScope=old.scopeRows(old.selectWorkspaceRows(rows,w),scope);
 return {rows:rowsInScope,summary:old.summarizeEstimate(rowsInScope,overrides),clients:old.groupWorkspaceRows(rowsInScope,'client',overrides),
  machines:old.groupWorkspaceRows(rowsInScope,'machine',overrides),projects:old.groupWorkspaceRows(rowsInScope,'project',overrides),timeline:old.workspaceTimeline(rowsInScope,overrides,w)};
}
const init=()=>current===old ? baseline : current.createUsageIndex(rows,overrides).query;
const check=init();
function compare(a,b,key) {
 if(typeof a==='number' && typeof b==='number'){assert.ok(Math.abs(a-b)<=Math.max(1e-9,Math.abs(a)*1e-10),key+' '+a+' vs '+b);return}
 if(a instanceof Set) return assert.deepEqual(a,b);
 if(!a||typeof a!=='object') return assert.equal(a,b,key);
 if(Array.isArray(a)) assert.equal(a.length,b.length,key);
 for(const k of Object.keys(a)) compare(a[k],b[k],key+'.'+k);
}
const project = i=>({...old.EMPTY_SCOPE,project:'/home/fixture/project-'+i});
let matchedScopes=0;
if(current!==old) for(const w of [...choices,win('24h'),win('year:2026-01-01'),win('30d'),win('custom:2026-09-01_2026-09-20')]){
 for(const scope of [old.EMPTY_SCOPE,{...old.EMPTY_SCOPE,client:'api'},{...old.EMPTY_SCOPE,model:'gpt-5.4'},project(24),{...project(8),client:'api'}]){
  const a=baseline(w,scope),b=check(w,scope);
  assert.deepEqual(a.rows.map(x=>x.id).sort(),b.rows.map(x=>x.id).sort());
  for(const key of ['summary','clients','machines','projects','timeline'])compare(a[key],b[key],key);
  matchedScopes++;
 }
}
let sum=0;
const read=v=>v.summary.totalTokens+v.projects.length+v.timeline.points.length+v.machines.length+v.clients.length+v.rows.length;
function cases(impl,build){
  const index=build();
  return {
    dedup:()=>impl.deduplicateUsage(rows).records.length,
    firstAll:()=>read(build()(choices[0])),
    firstDay:()=>read(build()(choices[3])),
    firstProject:()=>read(build()(choices[0],project(24))),
    nextProject:i=>read(index(choices[0],project(i+50))),
    freshDay:i=>read(index(win('day:'+dates[75+i]))),
    freshMonth:i=>read(index(win('month:2026-'+String(12-i).padStart(2,"0")+'-01'))),
    returnFour:()=>choices.reduce((n,w)=>n+read(index(w)),0)
  };
}
const casesByName={ before:cases(old,()=>baseline), after:cases(current,init) };
const data={before:{},after:{}};
const speed={};
for(const key of Object.keys(casesByName.before)){
  const samples={before:[],after:[]};
  const n=key==='freshDay'?15:9;
  for(let i=0; i<n+2; i++) {
    let beforeTotal,afterTotal;
    for(const label of i%2?['after','before']:['before','after']) {
      const reps=key==='returnFour'&&label==='after'&&i>=2?1000:1;
      const sample=casesByName[label][key];
      let value;
      const start=performance.now();
      for(let r=0;r<reps;r++){ value=sample(i); sum+=value; }
      const elapsed=(performance.now()-start)/reps;
      if(label==='before')beforeTotal=value;else afterTotal=value;
      if(i>=2)samples[label].push(elapsed);
    }
    assert.equal(beforeTotal,afterTotal,key);
  }
  for(const [name,times] of Object.entries(samples)){
     times.sort((a,b)=>a-b);
     data[name][key]={median:times[Math.floor(n/2)],p90:times[Math.floor(n*.9)],times};
  }
  speed[key]=data.before[key].median/data.after[key].median;
}
console.log(JSON.stringify({size,node:process.version,ms:true,matchedScopes,sum,...data,speed},null,2));
