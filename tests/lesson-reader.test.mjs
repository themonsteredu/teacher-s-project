import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import Book from '../public/lesson-book.js';
import curriculum from '../lib/curriculum.js';
import {domFixture,esc} from './dom-fixture.mjs';
const {CURRICULUM,ensureCurriculumLinks}=curriculum;
const reader=readFileSync(new URL('../public/lesson-reader.js',import.meta.url),'utf8');
const extraTitles=[
  "1차시 과일을 알아보는 AI",
  "학용품을 알아보는 AI",
  "1차시 · 생활 속의 인공지능 알아보기",
  "2차시 · 인공지능이 할 수 있는 일",
  "3차시 · 나를 도와주는 스마트 AI",
  "4차시 · 인공지능이 이해하는 데이터",
  "5차시 · 데이터로 소개해요",
  "6차시 · 우리 학교 자연물 모으기",
  "7차시 · 우리 표를 그래프로",
  "8차시 · 교실 물건 캐릭터 만들기",
  "9차시 · 이어질 이야기를 그림으로",
  "10차시 · 나만의 그림책 만들기",
  "11차시 · 초록탐험대 생태 역할극",
  "12차시 · 우리 역할극에 어울리는 음악"
];

test('every current lesson has five topic-specific prompts and preserves the planned minutes',()=>{
  const titles=[...CURRICULUM.flatMap(c=>c.lessons.map(l=>l.title)),...extraTitles];
  assert.equal(titles.length,33);
  assert.equal(new Set(titles.map(t=>Book.guide(t).steps[0].prompt)).size,33);
  assert.equal(new Set(titles.map(t=>Book.guide(t).steps.map(s=>s.label).join('|'))).size,33);
  for(const title of titles){
    for(const minutes of [5,20,35,40,45,80,140,240]){
      const g=Book.guide(title,minutes);
      assert.equal(g.custom,true,title);
      assert.equal(g.steps.length,5);
      assert.ok(g.steps.every(s=>s.minutes>=1&&s.prompt.trim().length>0&&s.label.trim().length>0));
      assert.ok(g.materials&&g.steps[2].note&&g.steps[4].note);
      assert.equal(g.steps.reduce((n,s)=>n+s.minutes,0),minutes);
    }
  }
  assert.equal(Book.guide('수업',40,'질문 | 두 번째').steps[0].prompt,'질문 | 두 번째');
});

test('the former history book retains source IDs, custom lessons and past work without duplicate seeding',async()=>{
  const fifth=CURRICULUM[2];
  const lessons=[...fifth.lessons.slice(0,3).map(l=>l.title),...Book.priorTitles.map((t,i)=>(i+4)+'차시 '+t),'7차시 특별 활동'].map((title,i)=>({id:i+1,title}));
  const links=lessons.map(({id})=>({lesson_id:id,url:'https://5class.vercel.app/#activity/'+Math.min(id,10)}));
  const original={program:{title:fifth.title},lessons,links,files:[{lesson_id:10},{lesson_id:null}]};
  const book=Book.current(original);
  assert.deepEqual(book.lessons.map(l=>l.id),[1,2,3,4,5,6,11]);
  assert.deepEqual(book.lessons.slice(0,6).map(l=>l.title),fifth.lessons.map(l=>l.title));
  assert.equal(book.lessons[6].title,'7차시 특별 활동');
  assert.deepEqual(book.archive.map(l=>l.id),[7,8,9,10]);
  assert.deepEqual(book.files,[{lesson_id:null}]);
  assert.equal(original.files.length,2);
  assert.equal(original.lessons[3].title,'4차시 '+Book.priorTitles[0]);
  await ensureCurriculumLinks({
    one:async(query,args)=>{assert.match(query,/SELECT id FROM programs/);return args[0]===fifth.title?{id:6}:null;},
    q:async query=>{
      if(query.includes('FROM lessons'))return lessons;
      if(query.includes('FROM program_links'))return fifth.lessons.flatMap(l=>l.links);
      assert.fail('upgrading this existing edition must not write '+query);
    }
  });
});

async function teacher({open=true,conflict=false,preview=false}={}){
  const document=domFixture('<html><head></head><body><div id="app"></div></body></html>');
  const proto=document.createElement('dialog').constructor.prototype;
  proto.showModal=function(){this.setAttribute('open','');};
  proto.close=function(){this.removeAttribute('open');};
  const $app=document.getElementById('app'),routes=[],writes=[];
  const program={id:12,title:'인공지능 융합수업',published:true};
  const lessons=CURRICULUM[1].lessons.map((l,i)=>({title:l.title,id:i+1}));
  const board={id:7,isOpen:open,title:'2학년 1반',code:'abc7'};
  const config={revision:'r0',activeSession:'lesson-5',sessions:lessons.map(l=>({
    id:'lesson-'+l.id,title:l.title,sourceLessons:[String(l.id)],minutes:40,submissions:{enabled:true}
  }))};
  const links=[
    {id:1,label:'선생님용 교안',url:'/lessons/교사용.html',lesson_id:5},
    {id:'9007199254740993',label:'학생용 그래프',url:'/lessons/학생용.html',lesson_id:5},
    {id:3,label:'학생용 다른 차시',url:'/lessons/다른활동.html',lesson_id:4},
    {id:4,label:'이전 활동',url:'https://5class.vercel.app/',lesson_id:5},
    {id:5,label:'잘못된 주소',url:'javascript:alert(1)',lesson_id:5},
  ];
  const location={hash:preview?'#/book/12/5':'#/teach/7'},win={scrollTo(){}};
  const api=async(method,url,body)=>{
    if(method==='PUT'){
      assert.equal(url,'/api/boards/7/live');
      writes.push(body);
      if(conflict)throw Object.assign(new Error('다른 화면에서 변경했습니다.'),{status:409});
      return {config:{...config,revision:'r'+writes.length,live:body.live}};
    }
    if(url==='/api/boards/7/items')return {program,board};
    if(url==='/api/boards/7/submission-settings')return {config};
    if(url==='/api/programs/12')return {program,lessons,links,boards:[{id:7,is_open:open,title:board.title}],files:[]};
    assert.fail('unexpected request '+url);
  };
  vm.runInNewContext(reader,{document,$app,URL,LessonBook:Book,window:win,api,location,esc,isAdmin:()=>false,confirm:()=>true,
    route:(rx,fn)=>routes.push({rx,fn}),disposeShell:()=>{}});
  const r=routes.find(r=>r.rx.test(location.hash));
  await r.fn(...r.rx.exec(location.hash).slice(1));
  const find=sel=>$app.querySelector(sel);
  const click=sel=>{assert.ok(find(sel),sel);find(sel).click();};
  const submit=async()=>{find('form').onsubmit({preventDefault(){}});await new Promise(resolve=>setImmediate(resolve));};
  return {find,click,writes,submit,location};
}

test('opening a book, navigating the board and cancelling a dialog never sends an assignment',async()=>{
  const preview=await teacher({preview:true});
  assert.equal(preview.find('h1').textContent,'그래프 탐정');
  preview.click('[data-do=start]');
  assert.equal(preview.find('[data-do=choose]'),null);
  const {click,find,writes}=await teacher();
  click('[data-do=notes]');assert.match(find('.lr-note').textContent,/4차시/);
  click('[data-do=start]');assert.match(find('.lr-plot').textContent,/사과5개바나나6개포도4개/);
  click('[data-do=reverse]');assert.match(find('.lr-plot').textContent,/포도4개바나나6개사과5개/);
  click('[data-do=next]');assert.match(find('.lr-plot').textContent,/사과5개포도4개바나나6개/);
  click('[data-do=choose]');click('[data-mode=activity]');click('[data-do=cancel]');
  assert.equal(writes.length,0);
  const closed=await teacher({open:false});
  closed.click('[data-do=start]');assert.ok(closed.find('[data-do=choose]').hasAttribute('disabled'));
});

test('only explicit confirmation shares the selected class activity, then restores its base sharing',async()=>{
  const {find,click,writes,submit}=await teacher();
  click('[data-phase="2"]');
  assert.equal(find('[data-do=choose]').hasAttribute('disabled'),false);
  click('[data-do=choose]');
  assert.equal(find('#lr-share').querySelectorAll('input').length,1);
  find('#lr-message').value='만든 문제를 짝과 바꿔 보세요.';
  await submit();
  assert.equal(writes.length,1);
  assert.equal(writes[0].revision,'r0');
  assert.equal(writes[0].live.instruction,'만든 문제를 짝과 바꿔 보세요.');
  assert.equal(writes[0].live.mode,'activity');
  assert.deepEqual([...writes[0].live.linkIds],['9007199254740993']);
  assert.equal(writes[0].live.linkUrls['9007199254740993'],'/lessons/학생용.html');
  click('[data-do=next]');assert.equal(writes.length,1);
  click('[data-do=restore]');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(writes[1].revision,'r1');assert.equal(writes[1].live,null);
  assert.match(find('.lr-base').textContent,/기본 공유 중/);
});

test('a stale teacher tab displays refresh instead of sending a second write',async()=>{
  const {find,click,writes,submit}=await teacher({conflict:true});
  click('[data-phase="4"]');click('[data-do=choose]');await submit();
  assert.equal(writes[0].live.mode,'submit');
  assert.equal(writes[0].live.linkIds.length,0);
  assert.ok(find('.lr-blackboard [data-do=reload]'));
  assert.match(find('[role=status]').textContent,/다른 화면/);
});
