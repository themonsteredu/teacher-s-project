import test from 'node:test';
import assert from 'node:assert/strict';
import Book from '../public/lesson-book.js';
import F from '../public/lessons/study/fruit.js';
import '../public/lessons/study/units.js';
import {domFixture} from './dom-fixture.mjs';

globalThis.FruitStudy=F;
await import('../public/lessons/study/activity.js');
await import('../public/lessons/study/paper.js');
const {StudyUnits,MoaStudy,MoaPaper}=globalThis;

test('all 33 lessons match a 40-minute plan, 5 phases and separate teacher and student sheets',()=>{
  assert.equal(Object.keys(StudyUnits).length,33);
  const topics=new Set(), practice=new Set(), courses=new Set();
  for(const [name,u] of Object.entries(StudyUnits)){
    const g=Book.guide(u.number+'차시 · '+name);
    topics.add(g.name);practice.add(u.practice);courses.add(u.course);
    assert.equal(g.custom,true,name);
    assert.equal(MoaStudy.find(g),u);
    assert.equal(g.steps.length,5);
    assert.equal(g.steps.reduce((m,s)=>m+s.minutes,0),40);
    assert.ok([u.goal,u.story,u.concept,u.example,u.practice,u.pair,u.check,u.answer,u.support,u.extend].every(x=>x?.trim()));
    assert.equal(u.assess.length,3);
    const guide=domFixture(MoaPaper.render(g,'guide'));
    const paper=domFixture(MoaPaper.render(g,'sheet'));
    assert.equal(guide.querySelectorAll('.pf-page.pf-teacher').length,1);
    assert.ok(guide.querySelector('article').textContent.includes(u.answer),name);
    assert.equal(paper.querySelectorAll('article.pf-page').length,1);
    assert.equal(paper.querySelectorAll('.pf-teacher').length,0);
    assert.equal(paper.querySelector('h1').textContent,g.name);
    if(!g.graph){
      assert.equal(paper.querySelectorAll('.pg-task').length,3);
      assert.equal(MoaStudy.promptFor(g,4),u.check);
    }
    const desk=MoaStudy.create(g),el=domFixture().querySelector('main');
    for(let i=0;i<5;i++){
      desk.mount(el,i);
      assert.equal(el.querySelectorAll('.sw-study').length,1);
      assert.ok(!el.querySelector('.sw-study').textContent.includes(u.answer),name);
    }
  }
  assert.deepEqual([courses.size,topics.size,practice.size],[5,33,33]);
  for(const name of ['constructor','toString','과일 실험실'])assert.equal(MoaStudy.create(Book.guide(name)),null);
});

test('grade 2 fruit cards carry forward by label, not the index of the previous table',()=>{
  const previous=domFixture(MoaPaper.render(Book.guide('데이터가 뭐예요?'),'sheet'));
  const cards=Array.from(previous.querySelectorAll('.pg-cards span'),x=>F.names.indexOf(x.textContent));
  assert.deepEqual(F.counts(cards),[5,4,6]);
  const g=Book.guide('그래프 탐정'), printed=domFixture(MoaPaper.render(g,'sheet'));
  assert.deepEqual(F.counts(Array.from(printed.querySelectorAll('.pg-cut span'),x=>F.names.indexOf(x.textContent))),[3,2,4]);
  const s=F.fresh();
  F.act(s,'suspect','1');F.act(s,'compare');
  assert.equal(s.fixed,false);
  F.act(s,'suspect','2');F.act(s,'compare');
  assert.equal(s.fixed,true);
  assert.match(F.summary(s),/포도 4개와 바나나 6개/);
  for(const [i,v] of [3,1,2].entries())F.act(s,'mark','reading:'+i+':'+v);
  F.act(s,'check-example');assert.equal(s.learned,true);
  F.act(s,'mark','reading:0:3');assert.equal(s.learned,false);
  assert.equal(s.reading[0],2);
});

test('every deck has nine orders, requires a matching table and graph, and invalidates the code after an edit',()=>{
  const decks=new Set();
  for(let seed=0;seed<6;seed++){
    const s=F.fresh(()=>(seed+.4)/6);
    const counts=F.counts(s.orders);
    decks.add(counts.join(''));
    assert.equal(s.orders.length,9);
    F.act(s,'take',String((s.orders[0]+1)%3));
    assert.equal(s.taken.length,0);
    for(const k of s.orders)F.act(s,'take',String(k));
    F.act(s,'record');assert.equal(s.tableOK,false);
    s.record=counts.map(String);F.act(s,'record');assert.equal(s.tableOK,true);
    F.act(s,'chart');assert.equal(s.verified,false);
    for(const [i,v] of counts.entries())F.act(s,'mark','charted:'+i+':'+v);
    F.act(s,'chart');assert.equal(s.verified,true);
    F.act(s,'make','3');assert.equal(s.shared,counts.join('')+'3');
    F.act(s,'self');F.act(s,'answer',String(Math.abs(counts[0]-counts[1])));
    assert.equal(s.good,true);
    F.act(s,'mark','charted:0:1');assert.equal(s.verified,false);
    assert.equal(s.shared,'');
    F.act(s,'undo');assert.equal(s.tableOK,false);
    assert.equal(s.taken.length,8);
  }
  assert.equal(decks.size,6);
});

test('peer questions handle ties and zero differences without ambiguous answers',()=>{
  for(const code of ['0000','1111','1112','1114','4421','5112','1234','1235','123','123x','33210'])assert.equal(F.question(code),null);
  for(const [code,answer] of [['3523','2개'],['4413','0개'],['4414','사과와 포도'],['5224','포도와 바나나'],['5254','사과와 바나나'],['5461','바나나'],['5462','포도']]){
    const q=F.question(code);assert.equal(q.options[q.answer],answer);
  }
  const s=F.fresh();
  F.act(s,'finish');assert.ok(!s.finished);
  F.act(s,'exit','1');F.act(s,'finish');assert.ok(!s.finished);
  F.act(s,'starter','0');F.act(s,'finish');assert.ok(s.finished);
  F.act(s,'exit','2');assert.ok(!s.finished);
});

test('teacher and learner keep distinct records and drafts are escaped and resettable',()=>{
  const g=Book.guide('인공지능 이해'),a=MoaStudy.create(g),b=MoaStudy.create(g);
  const el=domFixture().querySelector('main');
  a.mount(el,2);
  const field=el.querySelector('textarea');
  field.value='</textarea><img src=x>';
  el.oninput({target:field});
  a.mount(el,2);
  assert.equal(el.querySelector('img'),null);
  assert.equal(a.summary(),field.value);
  assert.equal(b.summary(),'');
  a.reset();assert.equal(a.summary(),'');
});
