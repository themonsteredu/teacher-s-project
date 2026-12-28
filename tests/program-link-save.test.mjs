import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const source = readFileSync(new URL('../lib/api.js',import.meta.url),'utf8');
const link = id => ({id,lesson_id:1,position:id-1,kind:'aiapp',label:`학생 활동 ${id}`,url:`/lessons/초2-인공지능/${id}차시-학생용.html`});
function fixture() {
  const live = Array.from({length:50},(_,i)=>link(i+1));
  const statements = [];
  const view = { broken:false, shared:new Set([1,2]), links:live };
  const db = {
    ACADEMY_ID:'tenant', ready:async()=>{}, getSettings:async()=>({site_open:true}), TS:x=>x, log:async()=>{},
    async one(sql,args){
      if(sql.includes('FROM programs WHERE id'))return {id:10};
      if(sql.includes('FROM settings WHERE key'))return null;
      if(sql.includes('FROM board_items WHERE link_id'))return args[0].some(id=>view.shared.has(Number(id))) ? {ok:true} : null;
      throw Error(sql);
    },
    async q(sql,args){
      statements.push(sql);
      if(sql.startsWith('SELECT pg_advisory_xact_lock') || sql.startsWith('UPDATE programs SET updated_at'))return [];
      if(sql.startsWith('SELECT id,lesson_id,position'))return structuredClone(view.links).sort((a,b)=>a.position-b.position);
      if(sql.startsWith('SELECT id FROM lessons'))return [{id:1},{id:2}];
      assert.equal(args[0],10);
      if(sql.startsWith('DELETE FROM program_links')){
        assert.match(sql,/program_id=\$1 AND id=ANY/);
        view.links=view.links.filter(l=>!args[1].includes(String(l.id)));
      }else if(sql.startsWith('UPDATE program_links')){
        assert.match(sql,/p.program_id=\$1 AND p.id=x.id/);
        if(!view.broken) for(const row of JSON.parse(args[1])){
          const prior=view.links.find(x=>x.id===Number(row.id));
          Object.assign(prior,row,{id:prior.id});
        }
      }else if(sql.startsWith('INSERT INTO program_links')){
        for(const row of JSON.parse(args[1]))view.links.push({...row,id:Math.max(0,...view.links.map(x=>x.id))+1});
      }else throw Error(sql);
      return [];
    },
    async transaction(work){
      const old=structuredClone(view.links);
      try{return await work(db);}catch(e){view.links=old;throw e;}
    }
  };
  const deps={
    'node:crypto':require('node:crypto'),'./db':db,'./course-plan':require('../lib/course-plan'),
    './worksheet-headers':require('../lib/worksheet-headers'),'./storage':{},'./password':{},'./cookies':{},
    './auth':{getSessionUser:async req=>({user:req.user}),roleLevel:r=>r==='admin'?2:1},
  };
  const module={exports:{}};
  vm.runInNewContext(source,{module,require:x=>deps[x],process:{env:{ACADEMY_ID:'tenant'}},URL,Buffer});
  return {view,statements,async put(links,previous=structuredClone(view.links),role='admin'){
    let status,body;
    await module.exports.handleApi({method:'PUT',headers:{},user:{id:12,role}},{
      writeHead(code){status=code;},end(value){body=JSON.parse(value);}
    },'/api/programs/10/links',{links,previous});
    return {status,body};
  }};
}

test('공유 중인 기존 50개 링크를 보존하면서 51번째를 추가하고 순서·이름·차시를 바꾼다',async()=>{
  const f=fixture(),list=structuredClone(f.view.links).reverse();
  list.at(-1).label='새 이름';list.at(-1).lesson_id=2;
  list.push({...link(51),id:undefined});
  const r=await f.put(list);
  assert.equal(r.status,200);
  assert.equal(r.body.count,51);
  assert.deepEqual(r.body.links.map(l=>l.id),list.map((l,i)=>l.id||i+1));
  assert.equal(r.body.links[49].label,'새 이름');
  assert.equal(String(r.body.links[49].lesson_id),'2');
  assert.ok(!f.statements.some(s=>s.startsWith('DELETE')));
  const edits=f.statements.filter(s=>s.startsWith('UPDATE program_links')).length;
  assert.equal((await f.put(r.body.links,r.body.links)).status,200);
  assert.equal(f.statements.filter(s=>s.startsWith('UPDATE program_links')).length,edits);
});

test('수정 충돌과 타 수업 자료, 공유 중인 링크 삭제·주소 변경을 거부한다',async()=>{
  const f=fixture(),list=structuredClone(f.view.links);
  for(const edit of [
    items=>items.shift(),
    items=>items[0].url='https://example.org/new',
    items=>items[0].id=333,
    items=>items[2].id=2,
    items=>items[0].lesson_id=777,
  ]){
    const invalid=structuredClone(list);edit(invalid);
    assert.equal((await f.put(invalid)).status,409);
  }
  assert.equal((await f.put(list,list.slice(1))).status,409);
  assert.equal((await f.put(list,list,'teacher')).status,403);
  assert.deepEqual(f.view.links,list);
  assert.equal((await f.put(list.slice(0,-1))).status,200);
  assert.equal(f.view.links.length,49);
  assert.equal(f.view.links[0].id,1);
});

test('트리거가 변경을 누락하면 나머지 변경도 롤백한다',async()=>{
  const f=fixture();f.view.broken=true;
  const original=structuredClone(f.view.links);
  await assert.rejects(f.put(original.slice(0,-1).reverse()),/취소/);
  assert.deepEqual(f.view.links,original);
});
