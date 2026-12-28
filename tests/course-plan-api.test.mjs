import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url), source=readFileSync(new URL('../lib/api.js',import.meta.url),'utf8');
const plan=()=>({version:1,appUrl:'',variants:[{id:'v1',name:'독립 2차시',sessions:Array.from({length:2},()=>({title:'탐구',minutes:40,sourceLessons:['1'],bridge:'',assets:Object.fromEntries(['app','ppt','worksheet','guide'].map(k=>[k,{url:'https://example.org/'+k,fileId:''}])),record:{mode:'none',completion:'',original:'',process:''}}))}]});
function app(academy=false){
 const settings=new Map(),program={id:71,title:'이전 제목',description:'소개'};
 let writes=0,queue=Promise.resolve(),locks=0;const module={exports:{}};
 const db={
  TS:c=>c,ACADEMY_ID:academy?'tenant':null,ready:async()=>{},log:async()=>{},getSettings:async()=>({site_open:api.open}),
  async one(sql,[key]){
    if(sql.includes('FROM programs'))return {...program,published:api.published};
    if(sql.startsWith('SELECT value FROM settings'))return settings.has(key)?{value:settings.get(key)}:null;
    throw new Error(sql);
  },
  async q(sql,args){
    if(sql.startsWith('SELECT pg_advisory_xact_lock')){locks++;return[];}
    if(sql.startsWith('SELECT id FROM lessons'))return[{id:1}];
    if(sql.startsWith('SELECT id FROM program_files'))return[{id:5}];
    if(sql.startsWith('INSERT INTO settings')){
      assert.equal(sql.includes('ON CONFLICT'),!academy);
      if(!api.skipWrite)settings.set(args[0],args[1]);writes++;return[];
    }
    if(sql.startsWith('UPDATE programs SET title')){program.title=args[0];return[];}
    if(sql.startsWith('UPDATE programs SET description')){program.description=args[0];return[];}
    if(sql.startsWith('UPDATE programs SET published')){api.published=args[0];return[];}
    if(sql.startsWith('UPDATE programs SET updated_at')){if(api.fail)throw Error('trigger failed');return[];}
    throw new Error(sql);
  },
  transaction(work){
    const run=queue.then(async()=>{
      const before=new Map(settings),old={...program},visible=api.published;
      try{return await work(db);}
      catch(error){
        settings.clear();for(const [k,v] of before)settings.set(k,v);
        Object.assign(program,old);api.published=visible;throw error;
      }
    });queue=run.catch(()=>{});return run;
  }
 };
 const deps={'node:crypto':require('node:crypto'),'./course-plan':require('../lib/course-plan'),'./password':{},'./cookies':{},'./storage': {}, './worksheet-headers': require('../lib/worksheet-headers'),'./auth':{getSessionUser:async req=>req.user?{user:req.user}:null,roleLevel:r=>({admin:2,teacher:1}[r]||0)},'./db':db};
 vm.runInNewContext(source,{module,require:id=>deps[id],process:{env:academy?{ACADEMY_ID:'tenant'}:{}},Buffer,URL});
 const api={open:true,published:true,program,settings,get writes(){return writes;},get locks(){return locks;},async request(method='PUT',body={revision:null,plan:plan()},role='admin',query=''){let status,result;const path='/api/programs/71/course-plan';await module.exports.handleApi({method,url:path+query,headers:{},user:role?{id:1,role}:null},{writeHead(s){status=s;},end(s){result=JSON.parse(s);}},path,body);return{status,result};}};return api;
}
test('actual handler persists and reloads arbitrary course variants',async()=>{const a=app(),r=await a.request();assert.equal(r.status,200);assert.equal(r.result.plan.variants[0].sessions.length,2);const get=await a.request('GET');assert.deepEqual(get.result.plan,r.result.plan);assert.equal(get.result.revision,r.result.revision);});
test('unauthenticated and teacher writes denied before storing',async()=>{const a=app();assert.equal((await a.request('PUT',{},null)).status,401);assert.equal((await a.request('PUT',{},'teacher')).status,403);assert.equal(a.writes,0);});
test('concurrent initial saves serialize through the transaction lock',async()=>{const a=app();const r=await Promise.all([a.request(),a.request()]);assert.deepEqual(r.map(x=>x.status).sort(),[200,409]);assert.equal(a.writes,1);});
test('stale edit cannot overwrite current revision',async()=>{const a=app();await a.request();assert.equal((await a.request()).status,409);assert.equal(a.writes,1);});
test('unpublished program, unpublished draft and site kill switch restrict teacher reads',async()=>{const a=app();await a.request();assert.equal((await a.request('GET',null,'teacher')).result.plan,null);a.published=false;assert.equal((await a.request('GET',null,'teacher')).status,403);a.published=true;a.open=false;assert.equal((await a.request('GET',null,'teacher')).status,403);});
test('publish requires valid activities and exposes only explicit published configuration',async()=>{const a=app(),p=plan();p.variants[0].sessions[0].title='';assert.equal((await a.request('PUT',{revision:null,plan:p,publish:true})).status,400);assert.equal(a.writes,0);assert.equal((await a.request('PUT',{revision:null,plan:plan(),publish:true})).status,200);assert.equal((await a.request('GET',null,'teacher')).result.plan.variants[0].name,'독립 2차시');});
test('foreign file ownership is enforced by the real save handler',async()=>{const a=app(),p=plan();p.variants[0].sessions[0].assets.ppt={fileId:'999',url:''};assert.equal((await a.request('PUT',{revision:null,plan:p})).status,400);assert.equal(a.writes,0);});
test('curriculum survives save, reload and revision update without cross-product links',async()=>{
 const a=app(),p=plan();p.curriculum={links:[{school:'elementary',grade:2,subject:'국어'},{school:'elementary',grade:3,subject:'과학'}],topic:'관찰과 이야기',purpose:'teaching'};
 const first=await a.request('PUT',{revision:null,plan:p,publish:true});assert.equal(first.status,200);
 assert.deepEqual((await a.request('GET',null,'teacher')).result.plan.curriculum,p.curriculum);
 const revision=first.result.revision;p.curriculum.links=[];
 const cleared=await a.request('PUT',{revision,plan:p});assert.equal(cleared.status,200);
 assert.deepEqual((await a.request('GET')).result.plan.curriculum.links,[]);
 assert.equal((await a.request('PUT',{revision,plan:p})).status,409);
 assert.equal(a.writes,2);
});
test('invalid curriculum and teacher curriculum edits never write',async()=>{
 const a=app(),p=plan();p.curriculum={links:[{school:'middle',grade:4,subject:'국어'}]};
 assert.equal((await a.request('PUT',{revision:null,plan:p})).status,400);
 p.curriculum={links:[]};assert.equal((await a.request('PUT',{revision:null,plan:p},'teacher')).status,403);
 assert.equal(a.writes,0);
});

for(const mode of [false,true])test(`공개본과 임시 구성을 분리하고 이전 판은 관리자에게만 반환한다 · academy=${mode}`,async()=>{
 const a=app(mode);
 const first=await a.request('PUT',{revision:null,plan:plan(),publish:true,info:{title:'첫 공개',description:'소개1'}});
 const next=plan();next.variants[0].name='비공개 새 구성';
 const draft=await a.request('PUT',{revision:first.result.revision,plan:next,publish:false,info:{title:'비공개 제목',description:'소개2'}});
 assert.equal(draft.status,200);
 assert.equal(a.program.title,'첫 공개');
 const publicPlan=await a.request('GET',null,'teacher');
 assert.equal(publicPlan.result.revision,first.result.revision);
 assert.doesNotMatch(JSON.stringify(publicPlan),/비공개|draft/);
 assert.deepEqual((await a.request('GET',null,'admin','?published=1')).result,publicPlan.result);
 assert.equal((await a.request('GET')).result.info.title,'비공개 제목');
 const second=await a.request('PUT',{revision:draft.result.revision,plan:next,publish:true,info:{title:'새 제목',description:'새 소개'}});
 assert.equal(second.status,200);assert.equal(second.result.hasPrevious,true);
 assert.equal((await a.request('GET',null,'teacher')).result.revision,second.result.revision);
 assert.equal((await a.request('GET',null,'teacher','?previous=1')).status,403);
 const restore=await a.request('GET',null,'admin','?previous=1');
 assert.deepEqual(restore.result.plan,first.result.plan);assert.equal(restore.result.info.title,'첫 공개');
 assert.equal(a.program.title,'새 제목');assert.equal(a.locks,3);
});

test('테넌트 저장 실패나 일부 갱신 실패 시 공개본과 제목을 모두 보존한다',async()=>{
 const a=app(true);a.skipWrite=true;
 await assert.rejects(a.request(),/저장 내용을 확인/);
 a.skipWrite=false;
 const first=await a.request('PUT',{revision:null,plan:plan(),publish:true});
 a.fail=true;
 await assert.rejects(a.request('PUT',{revision:first.result.revision,plan:plan(),publish:true,info:{title:'변경',description:'...'}}),/trigger failed/);
 assert.equal((await a.request('GET')).result.revision,first.result.revision);
 assert.equal(a.program.title,'이전 제목');assert.equal(a.settings.has('course_plan:previous:71'),false);
});

test('저장 전 한글 교안과 위험 경로를 구분한다',()=>{
 const {safeUrl}=require('../lib/course-plan');
 for(const url of ['/lessons/초2-인공지능/5차시-학생용-그래프탐정.html','/lessons/한글 파일/교사용.html?slide=3#quiz']){
  assert.equal(safeUrl(url),url);
 }
 for(const url of ['/lessons/../가.html','/lessons/./가.html','/lessons//가.html','/lessons/%2e%2e/가.html','/lessons/가.html/파일.js','/lessons/가.html?test=%2e%2e','/lessons/가\\나.html','https://name:pass@host.example'])assert.throws(()=>safeUrl(url),e=>e.status===400);
});
