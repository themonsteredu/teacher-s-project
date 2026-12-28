import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const apiSource = readFileSync(new URL('../lib/api.js', import.meta.url), 'utf8');
const join = '/api/join-board/abcd12', livePath = '/api/boards/7/live';
const action = (change={}) => ({
  sessionId:'lesson-2',phase:2,mode:'activity',instruction:'문제를 만들어 보세요.',
  linkIds:['9007199254740993'],fileIds:['15'],...change,
});
const pause = () => action({mode:'wait',linkIds:[],fileIds:[]});
const submit = () => action({mode:'submit',phase:4,linkIds:[],fileIds:[]});

// Run real HTTP handlers with two mock boards sharing one program. No file, database,
// school account or Career Log service is contacted.
function fixture(tenant=true) {
  const settings = new Map(), posts = [];
  const board = {id:7,program_id:11,created_by:3,code:'abcd12',is_open:true,title:'1반'};
  const boards = [board,{...board,id:8,code:'abcd22',title:'2반'}];
  const lessons = [{id:1,title:'자료 나누기'},{id:2,title:'그래프 탐정'}];
  const links = [
    {id:'9007199254740993',kind:'aiapp',label:'학생 활동',url:'/api/tools/28/open',lesson_id:2},
    {id:'9',kind:'link',label:'다른 차시',url:'/api/tools/29/open',lesson_id:1},
    {id:'10',kind:'link',label:'수업 자료',url:'/lessons/초2/2차시-선생님용.html',lesson_id:2},
    {id:'11',kind:'link',label:'함께 쓰기',url:'https://example.org/shared',lesson_id:null},
  ];
  const files = [
    {id:'15',name:'학습지.pdf',mime:'application/pdf',size:12,lesson_id:2},
    {id:'16',name:'지난 시간.pdf',mime:'application/pdf',size:12,lesson_id:1},
    {id:'17',name:'지도안.pdf',mime:'application/pdf',size:12,lesson_id:null},
  ];
  let inTx=false,site=true,account=null;
  const q = async (sql,args=[]) => {
    if (sql.startsWith('SELECT pg_advisory')) return [];
    if (sql.startsWith('SELECT value FROM settings')) {
      const value = sql.includes("key='site_open'") ? (site?'1':'0') : settings.get(args[0]);
      return value == null ? [] : [{value}];
    }
    if (sql.startsWith('INSERT INTO settings')) {
      assert.equal(sql.includes('ON CONFLICT'),!tenant);
      settings.set(args[0],args[1]); return [];
    }
    if (sql.startsWith('SELECT * FROM boards WHERE')) return boards.filter(b=>sql.includes('WHERE code') ? b.code===args[0] : String(b.id)===String(args[0]));
    if (sql.startsWith('SELECT * FROM programs')) return [{id:11,title:'인공지능',published:true}];
    if (sql.includes('FOR SHARE OF b,p')) {
      assert.equal(sql.includes('hub.current_academy()'),tenant);
      return boards.filter(b=>b.id===args[0] && b.is_open);
    }
    if (sql.startsWith('SELECT id,title FROM lessons')) return lessons;
    if (sql.includes('FROM board_items bi')) return sql.includes('program_links')?[links[1]]:[files[1]];
    if (sql.includes('id=ANY($2::bigint[])')) {
      assert.equal(args[0],11);
      return (sql.includes('program_files') ? files : links).filter(item=>args[1].includes(item.id));
    }
    if (sql.startsWith('SELECT * FROM program_files')) return [{...files.find(f=>f.id===args[0]),storage_path:'private/path.pdf'}];
    if (sql.startsWith('SELECT * FROM tools')) return [{mime:'text/uri-list',storage_path:'https://example.org/'+args[0]}];
    if (sql.includes('m.value AS submission_meta')) return [];
    if (sql.startsWith('SELECT count(*)')) return [{c:0}];
    if (sql.startsWith('INSERT INTO board_posts')) {
      assert.ok(inTx);
      posts.push({id:posts.length+1,student_name:args[1]});
      return [posts.at(-1)];
    }
    if (sql.startsWith('SELECT id FROM board_posts')) return posts.filter(p=>p.id===args[0]);
    throw Error('unexpected SQL '+sql);
  };
  const tx = {q, one:async(...args)=>(await q(...args))[0] || null};
  const db = {
    ready:async()=>{},getSettings:async()=>({site_open:site}),TS:x=>x,ACADEMY_ID:tenant?'tenant':null,clientIp:()=>'127.0.0.1',
    q:(...args)=>{assert.ok(!inTx);return q(...args);},one:(...args)=>{assert.ok(!inTx);return tx.one(...args);},
    transaction:async work=>{inTx=true;try{return await work(tx);}finally{inTx=false;}},
  };
  const deps = {
    'node:crypto':require('node:crypto'),'./db':db,'./password':{},'./cookies':require('../lib/cookies'),
    './worksheet-headers':require('../lib/worksheet-headers'),'./student-board':require('../lib/student-board'),
    './auth':{getSessionUser:async req=>req.user?{user:req.user}:null, roleLevel:r=>r==='admin'?2:1},
    './storage':{storageEnabled:true,createSignedDownload:async()=> 'https://example.org/signed'},
    './student-accounts/http':{resolveStudent:async()=>account,configured:()=>false,
      authorizeStudent:async()=>{throw Object.assign(Error('학생 계정 필요'),{status:401});},
      authorizeSchool:async()=>{throw Object.assign(Error('학교 권한 필요'),{status:403});}},
  };
  const module = {exports:{}};
  const fetch=async url=>{
    assert.equal(url,'https://example.org/signed');
    return {ok:true,arrayBuffer:async()=>Buffer.from('<head></head>')};
  };
  vm.runInNewContext(apiSource,{module,require:key=>deps[key],process:{env:{}},Buffer,URL,console,fetch});
  const call = async (method,path,body,{id=3,origin='https://hub.test',cookie=''}={})=>{
    const headers={};
    let status,result;
    const req = {url:path,method,user:id?{id,role:'teacher'}:null,headers:{host:'hub.test',origin,cookie}};
    const res = {setHeader(k,v){headers[k]=v;},getHeader(k){return headers[k];},
      writeHead(s,h){status=s;Object.assign(headers,h);},end(v){result=Buffer.isBuffer(v)?v.toString():v?JSON.parse(v):null;}};
    await module.exports.handleApi(req,res,path.split('?')[0],body);
    return {status,result,headers};
  };
  const get = (path,cookie)=>call('GET',path,null,{cookie});
  const set = (revision,live,opts)=>call('PUT',livePath,{revision,live},opts);
  const open = async()=>{
    const r = await get(join);
    assert.equal(r.status,200);
    return r.headers['Set-Cookie'].split(';')[0];
  };
  return {call,get,set,open,settings,links,files,lessons,board,posts,set site(v){site=v;},set account(v){account=v;}};
}

for (const tenant of [true,false]) {
  test('one board can lead a lesson without replacing its existing shares or the other class · '+(tenant?'tenant':'legacy'),async()=>{
    const f=fixture(tenant), cookie=await f.open();
    const before=await f.get(join+'/live',cookie);
    assert.equal(before.result.revision,null);
    assert.equal(before.headers['Set-Cookie'],undefined);
    const active=await f.set(null,action());
    assert.equal(active.status,200);
    const cfg=active.result.config, rev=cfg.revision;
    assert.equal(cfg.activeSession,'lesson-2');
    const after=await f.get(join+'/live',cookie);
    assert.equal(after.result.revision,rev);
    assert.deepEqual(after.result.studentSession,before.result.studentSession);
    assert.match(after.headers['Cache-Control'],/no-store/);
    const course=(await f.get(join+'/submissions?lesson=lesson-1',cookie)).result.course;
    assert.equal(course.revision,rev);
    assert.deepEqual(course.live,{mode:'activity',instruction:'문제를 만들어 보세요.',phase:2,sessionId:'lesson-2'});
    assert.deepEqual(course.sessions.map(s=>s.id),['lesson-2']);
    assert.equal(course.sessions[0].submissions.enabled,false);
    assert.equal(cfg.sessions[1].submissions.enabled,true);
    assert.equal(course.sessions[0].materials.links[0].id,'9007199254740993');
    assert.deepEqual((await f.get(join)).result.materials.files.map(f=>f.id),['15']);
    assert.deepEqual((await f.get('/api/join-board/abcd22')).result.materials.files.map(f=>f.id),['16']);
    assert.equal((await f.get(join+'/file/15/view',cookie)).status,200);
    assert.equal((await f.get(join+'/file/16/view',cookie)).status,403);
    assert.equal((await f.get(join+'/file/16/open',cookie)).status,403);
    assert.equal((await f.get(join+'/tool/28/open',cookie)).status,302);
    assert.equal((await f.get(join+'/tool/29/open',cookie)).status,403);
    const waiting=await f.set(rev,pause());
    assert.equal((await f.get(join+'/tool/28/open',cookie)).status,403);
    assert.deepEqual((await f.get(join,cookie)).result.materials,{links:[],files:[]});
    assert.equal((await f.set(rev,null)).status,409);
    const off=await f.set(waiting.result.config.revision,null);
    assert.equal(off.result.config.activeSession,'lesson-1');
    assert.equal(off.result.config.live,undefined);
    assert.deepEqual((await f.get(join,cookie)).result.materials.files.map(f=>f.id),['16']);
    assert.equal((await f.get(join+'/submissions',cookie)).result.course.sessions.length,2);
  });
}
test('only the owner can open an authorized student material in this lesson, never a guide or edited destination',async()=>{
  const f=fixture();
  assert.equal((await f.set(null,action(),{id:8})).status,403);
  assert.equal((await f.set(null,action(),{id:null})).status,401);
  assert.equal((await f.set(null,action(),{origin:'https://elsewhere.test'})).status,403);
  for (const change of [{phase:5},{mode:'unknown'},{instruction:'a'.repeat(251)},{sessionId:'lesson-9'},
    {linkIds:['9']},{linkIds:['10']},{fileIds:['17']},{linkIds:['999']},{linkIds:[true]},{linkIds:['1.5']},{fileIds:['16']}]) {
    assert.equal((await f.set(null,action(change))).status,400,JSON.stringify(change));
  }
  assert.equal((await f.set(null,action({linkIds:['11','9007199254740993']}))).status,200);
  f.links[0].url='https://example.org/other';
  assert.deepEqual((await f.get(join)).result.materials.links.map(l=>l.id),['11']);
});
test('history links require a current student activity, and stale link selections do not grant access',async()=>{
  const f=fixture();
  const url='https://5class.vercel.app/';
  for (const hash of ['#lesson/2','#activity/7','#activity/10','#activity/2extra']) {
    f.links[0].url=url+hash;
    assert.equal((await f.set(null,action())).status,400);
  }
  f.links[0].url=url+'#activity/2';
  const selected=expected=>action({linkUrls:{[f.links[0].id]:expected}});
  assert.equal((await f.set(null,selected(url+'#activity/1'))).status,409);
  assert.equal(f.settings.has('sb:config:7'),false);
  assert.equal((await f.set(null,selected(f.links[0].url))).status,200);
});
test('temporary guidance does not freeze a default session list or discard explicit settings',async()=>{
  const f=fixture(), cookie=await f.open(), path='/api/boards/7/submission-settings';
  const active=(await f.set(null,action())).result.config;
  assert.equal(active.live.fingerprints,undefined);
  f.lessons.push({id:3,title:'새 차시'});
  const off=(await f.set(active.revision,null)).result.config;
  assert.equal(off.sessions.length,3);
  assert.equal((await f.set(null,pause())).status,409);
  f.lessons.push({id:4,title:'더 넓게 보기'});
  const course=(await f.get(join+'/submissions',cookie)).result.course;
  assert.equal(course.sessions.length,4);
  assert.equal((await f.get(join+'/live',cookie)).result.revision,course.revision);
  const again=(await f.set(off.revision,submit())).result.config;
  again.sessions[1].submissions.enabled=false;
  const saved=(await f.call('PUT',path,again)).result.config;
  await f.set(saved.revision,null);
  f.lessons.push({id:5,title:'별도 수업'});
  const explicit=(await f.get(path)).result.config;
  assert.equal(explicit.sessions.length,4);
  assert.equal(explicit.sessions[1].submissions.enabled,false);
  assert.equal(explicit.activeSession,'lesson-1');
});
test('retiring an implicit lesson keeps a committed receipt replayable without accepting another post',async()=>{
  const f=fixture(), cookie=await f.open();
  const cfg=(await f.set(null,submit())).result.config;
  const request={sessionId:'lesson-2',requestId:randomUUID(),student_name:'학생',content:'관찰한 글'};
  const post=body=>f.call('POST',join+'/posts',body,{cookie});
  assert.equal((await post(request)).status,200);
  f.lessons.pop();
  const off=(await f.set(cfg.revision,null)).result.config;
  assert.deepEqual(off.sessions.map(s=>s.id),['lesson-1']);
  assert.equal((await post(request)).result.replayed,true);
  assert.equal((await post({...request,requestId:randomUUID()})).status,400);
  assert.equal(f.posts.length,1);
});
test('live HTML receives only the selected video, never a fallback from another lesson',async()=>{
  const f=fixture(), cookie=await f.open(), path=join+'/file/15/open';
  Object.assign(f.files[0],{name:'활동.html',mime:'text/html'});
  f.links[0].kind='video';
  f.links[0].url='https://example.org/today.mp4';
  const active=(await f.set(null,action({linkIds:[]}))).result.config;
  assert.match((await f.get(path,cookie)).result,/__LESSON_VIDEO__=""/);
  await f.set(active.revision,action());
  assert.match((await f.get(path,cookie)).result,/__LESSON_VIDEO__="https:\/\/example.org\/today.mp4"/);
});
test('story recording roster stays within the original non-live guest activity',async()=>{
  const f=fixture();
  f.board.roster='가람\n보람';
  f.links[1].url='https://aitool-green-ten.vercel.app/story-voice/';
  assert.deepEqual((await f.get(join)).result.board.roster,['가람','보람']);
  f.account={careerStudentId:randomUUID(),accountId:randomUUID(),sessionHash:randomUUID(),expiresAt:new Date(Date.now()+60_000).toISOString()};
  const signed=(await f.get(join)).result;
  assert.equal(signed.accountLinked,true);
  assert.equal(signed.board.roster,undefined);
  f.account=null;
  f.links[0].url=f.links[1].url;
  await f.set(null,action());
  const live=(await f.get(join)).result;
  assert.equal(live.materials.links[0].url,f.links[0].url);
  assert.equal(live.board.roster,undefined);
});
test('submit requires the selected session, preserves private replay after pausing and respects lesson settings',async()=>{
  const f=fixture(), cookie=await f.open();
  const req={sessionId:'lesson-2',requestId:randomUUID(),student_name:'학생',content:'바나나가 6개예요.'};
  const post=(body)=>f.call('POST',join+'/posts',body,{cookie});
  const active=await f.set(null,action());
  assert.equal((await post(req)).status,423);
  assert.equal((await f.call('POST',join+'/file-sign',{...req,name:'활동.png',size:34},{cookie})).status,423);
  const allowed=await f.set(active.result.config.revision,submit());
  assert.equal((await post({...req,sessionId:'lesson-1'})).status,423);
  assert.equal((await post(req)).status,200);
  const cfg=allowed.result.config;
  const mismatch=await f.call('PUT','/api/boards/7/submission-settings',{...cfg,activeSession:'lesson-1'});
  assert.equal(mismatch.status,409);
  cfg.sessions[1].submissions.enabled=false;
  const disabled=await f.call('PUT','/api/boards/7/submission-settings',cfg);
  assert.equal(disabled.result.config.live.mode,'wait');
  assert.equal((await f.set(disabled.result.config.revision,submit())).status,400);
  assert.equal((await post(req)).result.replayed,true);
  assert.equal((await post({...req,requestId:randomUUID()})).status,423);
  assert.equal(f.posts.length,1);
});
test('polls never create sessions and enforce class, site, and school permissions',async()=>{
  const f=fixture();
  const unauth=await f.get(join+'/live');
  assert.equal(unauth.status,401);
  assert.equal(unauth.headers['Set-Cookie'],undefined);
  const cookie=await f.open();
  f.site=false; assert.equal((await f.get(join+'/live',cookie)).status,403);
  f.site=true; f.board.is_open=false;assert.equal((await f.get(join+'/live',cookie)).status,403);
  assert.equal((await f.set(null,pause())).status,403);
  f.board.is_open=true;
  f.settings.set('sb:config:7',JSON.stringify({career:{schoolId:randomUUID()}}));
  assert.equal((await f.get(join+'/live',cookie)).status,401);
  assert.equal((await f.set(null,pause())).status,403);
});
test('legacy Career Log integration recognizes a temporary assignment and blocks further writes during a pause',async()=>{
  const f=fixture();
  f.links[0].url='https://ai-history-ar.vercel.app/';
  await f.set(null,action({fileIds:[]}));
  const config=JSON.parse(f.settings.get('sb:config:7'));
  config.career={enabled:true,schoolId:randomUUID()};
  const studentId=randomUUID(), module={exports:{}};
  const deps={
    './db':{
      getSettings:async()=>({site_open:true}),
      one:async sql=>sql.includes('FROM settings')?{value:JSON.stringify(config)}:{...f.board,published:true},
      q:async sql=>{
        assert.ok(!sql.includes('board_items'),'permanent shares must not bypass a live pause');
        return [f.links[0]];
      },
    },
    './student-board':require('../lib/student-board'),
    './student-accounts/http':{authorizeStudent:async()=>({careerStudentId:studentId})},
    './career-log-integrations':require('../lib/career-log-integrations'),
    './aviation-record':require('../lib/aviation-record'),
  };
  vm.runInNewContext(readFileSync(new URL('../lib/career-log.js',import.meta.url),'utf8'),{module,require:key=>deps[key],URL});
  const ingest=async()=>{
    const req={method:'POST',headers:{origin:'https://ai-history-ar.vercel.app'}};
    const res={setHeader(){},end(v){this.body=JSON.parse(v);}};
    // No activity body, no OIDC token, no network. An allowed app reaches validation.
    await module.exports.handleCareerLogIngest(req,res,{board_code:'abcd12',program_ref:'history-ai-01'});
    return res.body.error;
  };
  assert.equal(await ingest(),'process_required');
  config.live.mode='wait';
  assert.equal(await ingest(),'career_program_not_assigned');
});

test('embedded activity is opt-in for one class and is absent in wait and submission modes',async()=>{
  const f=fixture(), cookie=await f.open();
  let rev=null;
  for(const mode of ['activity','wait','activity','submit']){
    const r=await f.set(rev,action({mode,workbook:true,linkIds:[],fileIds:[]}));
    assert.equal(r.status,200);
    rev=r.result.config.revision;
    const {course}=(await f.get(join+'/submissions',cookie)).result;
    assert.equal(course.live.workbook,mode==='activity'?true:undefined);
    assert.equal(course.sessions[0].submissions.enabled,mode==='submit');
    assert.deepEqual(course.sessions[0].materials,{links:[],files:[]});
  }
});
