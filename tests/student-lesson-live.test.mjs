import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {domFixture,esc} from './dom-fixture.mjs';

const source=readFileSync(new URL('../public/student-board.js',import.meta.url),'utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));

function classroom() {
  const document=domFixture('<html><body><div id="app"></div></body></html>');
  const window=document.defaultView;
  const $=selector=>document.querySelector(selector);
  const timers=new Map(),values=new Map(),posts=[],calls=[];
  let clock=0,scope=randomUUID(),rev=0,live=null,gateError=false,outage=false,linked=true,fileGuard;
  function publish(mode,sessionId='lesson-1',instruction='칠판을 볼까요?') {
    rev++;
    live=mode?{sessionId,mode,phase:2,instruction}:null;
  }
  const lesson=id=>({
    id,title:id==='lesson-1'?'과일 세기':'그래프 탐정',minutes:40,bridge:'처음부터 시작해요.',
    submissions:{enabled:!live||live.mode==='submit',types:['text','photo']},
    materials:{
      links:live?.mode==='activity'?[{url:'https://activity.example/',label:'과일 <세기>',kind:'aiapp'}]:[],
      files:live?.mode==='activity'?[{name:'활동지.pdf',id:45}]:[]
    }
  });
  const ctx={
    window,document,esc,crypto:{randomUUID},URL,URLSearchParams,AbortController,
    location:{hash:'#/board/abc123'},$app:$('#app'),careerMaterialUrl:l=>l.url,
    sessionStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)},
    openStudentFile(code,id,current){fileGuard=current;},confirm:()=>true,icon:()=>'',setTimeout(fn,ms){const key=++clock;timers.set(key,{fn,ms});return key;},clearTimeout:k=>timers.delete(k),
    async fetch(url,options){
      calls.push(url);
      const studentSession={accountLinked:linked,draftScope:scope};
      const ok=(data,status=200)=>({ok:status===200,status,json:async()=>data});
      if(url.endsWith('/live'))return ok({revision:rev,studentSession});
      if(url.includes('/submissions'))return ok({
        studentSession,posts:[],course:{revision:rev,live,activeSession:live?.sessionId||'lesson-1',
          sessions:live?[lesson(live.sessionId)]:[lesson('lesson-1'),lesson('lesson-2')]}
      });
      if(url.includes('/career-records?'))return ok({studentSession,records:[],next:null});
      if(url.endsWith('/posts')){
        posts.push(JSON.parse(options.body));
        if(outage)throw new Error('응답을 받지 못했어요.');
        if(gateError){publish('wait');return ok({error:'제출을 잠시 멈췄습니다.'},423);}
        return ok({id:1});
      }
      throw Error('Unexpected request '+url);
    }
  };
  vm.createContext(ctx);vm.runInContext(source,ctx);
  const fire=type=>window.dispatchEvent(new window.Event(type));
  const open=()=>ctx.renderStudentClass('abc123',{board:{title:'2학년 1반'}},'');
  const tick=async()=>{
    assert.equal(timers.size,1);
    const [key,{fn,ms}]=timers.entries().next().value;
    timers.delete(key);assert.ok(ms>=8000&&ms<10000);await fn();
  };
  function write(text){
    for(const [id,value] of [['#sc-name','테스트'],['#sc-content',text]]) {
      const el=$(id);el.value=value;el.oninput({target:el});
    }
  }
  async function submit(){
    $('#sc-form').dispatchEvent(new window.Event('submit',{cancelable:true}));
    await settle();
  }
  return {$,calls,posts,timers,values,open,tick,publish,write,submit,
    set pauseOnSubmit(value){gateError=value;},set offline(value){outage=value;},
    changeAccount(nextLinked=true){scope=randomUUID();linked=nextLinked;},
    fileStillOpenable(){return fileGuard();},
    exit(){ctx.location.hash='#/login';fire('hashchange');},
    suspend(){fire('pagehide');}
  };
}

test('entering a live lesson updates only on revision change, presenting one student task',async()=>{
  const t=classroom();await t.open();
  assert.ok(t.$('#sc-list'));
  await t.tick();
  assert.equal(t.calls.filter(path=>path.includes('/submissions')).length,1);
  t.publish('wait','lesson-2','<script>칠판을 봐요.</script>');await t.tick();
  assert.equal(t.$('h1').textContent,'<script>칠판을 봐요.</script>');
  assert.equal(t.$('script, #sc-list, [data-sc-tab], #sc-form, .sc-resource'),null);
  t.publish('activity','lesson-2','짝이 낸 문제를 풀어요.');await t.tick();
  assert.equal(t.$('h1').textContent,'짝이 낸 문제를 풀어요.');
  assert.equal(t.$('.sc-resource strong').textContent,'과일 <세기>');
  assert.equal(t.$('[data-matfile]').dataset.matfile,'45');
  assert.equal(t.$('#sc-form'),null);
  t.$('[data-matfile]').click();assert.equal(t.fileStillOpenable(),true);
  t.$('[data-sc-page="mine"]').click();await settle();
  assert.equal(t.$('h1').textContent,'내 제출물');
  t.$('[data-sc-page="today"]').click();await settle();
  assert.equal(t.$('h1').textContent,'짝이 낸 문제를 풀어요.');
  t.publish('submit','lesson-2','답을 써요.');await t.tick();
  assert.ok(t.$('#sc-form'));assert.equal(t.$('.sc-resource'),null);
  assert.equal(t.fileStillOpenable(),false);
  t.publish(null);await t.tick();
  assert.ok(t.$('#sc-list'));
  t.exit();assert.equal(t.timers.size,0);
});

test('switching away and back preserves work, without transferring it to another student or lesson',async()=>{
  const t=classroom();t.publish('submit');await t.open();t.write('과일은 15개예요.');
  const original=t.$('#sc-content');
  await t.tick();assert.equal(t.$('#sc-content'),original);
  t.publish('wait');await t.tick();assert.equal(t.$('#sc-content'),null);
  t.publish('submit','lesson-2');await t.tick();
  assert.equal(t.$('#sc-content').value,'');
  t.write('바나나가 6개예요.');
  t.publish('submit');await t.tick();
  assert.equal(t.$('#sc-content').value,'과일은 15개예요.');
  t.changeAccount();await t.tick();
  assert.equal(t.$('#sc-content').value,'');
  t.publish('submit','lesson-2');await t.tick();
  assert.equal(t.$('#sc-content').value,'');
  assert.equal(t.posts.length,0);
  t.suspend();assert.equal(t.timers.size,0);
});

test('a teacher pausing during submission keeps the same retry ID and never submits it to the next lesson',async()=>{
  const t=classroom();t.publish('submit');await t.open();
  t.write('그래프를 그렸어요.');t.pauseOnSubmit=true;await t.submit();
  assert.equal(t.$('#sc-form'),null);
  t.publish('submit','lesson-2');await t.tick();
  assert.equal(t.$('#sc-content').value,'');
  t.pauseOnSubmit=false;t.write('다른 차시의 답');await t.submit();
  t.publish('submit');await t.tick();
  assert.equal(t.$('#sc-content').value,'그래프를 그렸어요.');
  await t.submit();
  assert.deepEqual(t.posts.map(post=>post.sessionId),['lesson-1','lesson-2','lesson-1']);
  assert.deepEqual(t.posts[0],t.posts[2]);assert.notEqual(t.posts[0].requestId,t.posts[1].requestId);
});

test('retry snapshots survive a reload in a different live lesson, then clear when the account changes',async()=>{
  const t=classroom();t.publish('submit');await t.open();t.offline=true;
  t.write('첫 차시 기록');await t.submit();
  t.publish('submit','lesson-2');await t.tick();
  t.write('둘째 차시 기록');await t.submit();
  t.suspend();await t.open();
  assert.equal(t.$('#sc-content').value,'둘째 차시 기록');
  t.publish('submit');await t.tick();
  assert.equal(t.$('#sc-content').value,'첫 차시 기록');
  t.changeAccount();await t.tick();assert.equal(t.values.size,0);
  assert.equal(t.$('#sc-content').value,'');
});


test('historical sessions keep their student work, custom assets and active live configuration',()=>{
  const ctx={esc};
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../public/lesson-book.js',import.meta.url),'utf8'),ctx);
  vm.runInContext(source,ctx);
  const title='5학년 사회·인공지능 융합수업 · 삼국과 가야 생활 탐구실';
  const older=n=>({id:'lesson-'+n,title:`${n}차시 ${ctx.LessonBook.priorTitles[n-4]}`,
    materials:{links:[{url:`https://5class.vercel.app/#activity/${n}`}],files:[]}});
  const sessions=[4,5,6,7,8,9,10].map(older);
  sessions[4].materials.files.push({id:33,name:'이전 차시 사진'});
  sessions[5].materials.links.push({url:'https://example.org/library'});
  sessions[6].title='10차시 우리 반 프로젝트';
  const course={sessions,activeSession:'lesson-7'};
  const next=ctx.sbBookEdition(title,course);
  assert.equal(next.activeSession,'lesson-4');
  assert.equal(next.sessions[1].title,'5차시 이름을 잃어버린 박물관');
  assert.equal(next.sessions[3].materials.links.length,0);
  assert.equal(next.sessions[4].materials.files[0].id,33);
  assert.equal(next.sessions[5].materials.links[0].url,'https://example.org/library');
  assert.equal(next.sessions[6].title,sessions[6].title);
  assert.equal(next.sessions[6].archived,undefined);
  assert.deepEqual(next.sessions.map(s=>s.id),sessions.map(s=>s.id));
  assert.match(ctx.sbSessionOptions(next.sessions,'lesson-7'),/<optgroup label="이전 교재"><option value="lesson-7" selected>/);
  const live={...course,live:{mode:'activity'}};
  const projected=ctx.sbBookEdition(title,live);
  assert.equal(projected.live,live.live);
  assert.equal(projected.sessions[1].title,'5차시 이름을 잃어버린 박물관');
  assert.equal(projected.sessions[3],live.sessions[3]);
  assert.equal(ctx.sbBookEdition(title+' 별도 수업',course),course);
  assert.equal(course.sessions[3].materials.links.length,1);
});


test('a student changing to guest mode leaves records without requesting a private feed',async()=>{
  const t=classroom();t.publish('submit');await t.open();
  t.$('[data-sc-page="records"]').click();await settle();
  assert.equal(t.$('h1').textContent,'내 진로기록');
  t.changeAccount(false);await t.tick();
  assert.equal(t.$('[data-sc-page="records"]'),null);
  assert.equal(t.$('[data-sc-page="today"]').getAttribute('aria-pressed'),'true');
  assert.equal(t.calls.filter(x=>x.includes('/career-records?')).length,1);
  assert.ok(t.$('#sc-content'));
});
