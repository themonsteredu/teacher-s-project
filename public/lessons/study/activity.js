'use strict';
(function(root){
  const F=root.FruitStudy;
  const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const n=i=>String(i+1).padStart(2,'0');
  const button=(id,text,v='',cls='',attrs='')=>`<button type="button" class="${cls}" data-act="${id}" data-value="${v}" ${attrs}>${text}</button>`;
  const ok=(id,label='확인하기')=>button(id,label,'','sw-primary');
  const fields=['지식','기능','태도'];
  const groups=['함께','함께','직접 해 보기','짝과 함께','혼자 확인'];
  function find(g){
    const key=g?.name==='인공지능 이해'?'인공지능이해':g?.name;
    if(root.StudyUnits && Object.hasOwn(root.StudyUnits,key))return root.StudyUnits[key];
  }
  const rows=(cards,order=[0,1,2])=>order.map((i,j)=>[F.names[i],cards[j]]);
  const table=(caption,vals,order)=>`<figure class="sw-table"><figcaption>${caption}</figcaption><table><thead><tr>${rows(vals,order).map(([x])=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody><tr>${vals.map(x=>`<td>${x}개</td>`).join('')}</tr></tbody></table></figure>`;
  function plot(values,label,key=''){
    const controls=!!key;
    return `<figure class="sw-dots"><figcaption><b>${label}</b><span>동그라미 한 개 = 과일 한 개</span></figcaption>
      ${values.map((v,i)=>`<div class="sw-row"><strong>${F.names[i]}</strong><div class="sw-cells">${Array.from({length:6},(_,j)=>{
        const dot=j<v?'<i></i>':'';
        return controls?button('mark',dot,key+':'+i+':'+(j+1),'sw-cell',`aria-label="${F.names[i]} ${j+1}칸" aria-pressed="${j<v}"`):`<span class="sw-cell">${dot}</span>`;
      }).join('')}</div><span>${v}개</span></div>`).join('')}</figure>`;
  }
  const hint=t=>`<p class="sw-hint">${t}</p>`;
  const note=t=>`<p class="sw-speech">${t}</p>`;
  const actions=(...parts)=>`<div class="sw-actions">${parts.join('')}</div>`;
  const status=s=>`<p class="sw-result ${s.good?'sw-good':''}" role="status" tabindex="-1">${escape(s.flash)}</p>`;
  function orders(s){
    const count=F.counts(s.taken),i=s.taken.length;
    let html=`<div class="sw-order"><div>${i<9?`<p>주문표 ${i+1} / 9</p><strong>${F.names[s.orders[i]]} 한 개</strong>${actions(...F.names.map((f,k)=>button('take',f,k)))}`:
      `<p>주문 9장 · 접수 완료</p><strong>모두 몇 개씩일까요?</strong>`}
      ${i?button('undo','한 장 되돌리기','','sw-link'):''}</div><table>
        <thead><tr><th>과일</th><th>받은 주문</th>${i===9?'<th>개수</th>':''}</tr></thead><tbody>${count.map((v,j)=>`<tr><th scope="row">${F.names[j]}</th>
        <td class="sw-count" aria-label="${v}개">${'<i aria-hidden="true"></i>'.repeat(v)||'—'}</td>
        ${i===9?`<td>${s.tableOK?`${v}개`:`<input aria-label="${F.names[j]} 개수" inputmode="numeric" maxlength="1" data-field="${j}" value="${escape(s.record[j])}">`}</td>`:''}</tr>`).join('')}</tbody></table></div>`;
    if(i===9&&!s.tableOK)html+=actions(ok('record','표 확인하기'));
    if(s.tableOK)html+=plot(s.charted,'우리 가게 주문','charted')+actions(ok('chart','표와 그래프 맞춰 보기'));
    if(s.verified&&!s.flash)html+=hint('표와 그래프를 맞췄어요. 다음에는 짝에게 문제를 내요.');
    return html+status(s);
  }
  function partners(s){
    const v=s.verified?s.charted:[5,4,6],q=F.question(s.solved);
    const label=s.verified?'우리 가게 주문':'연습용 · 지난 시간 과일 카드';
    return `<div class="sw-peers"><section>
      <h3>내가 낼 문제</h3>${plot(v,label)}
      ${hint(s.verified?'우리 가게의 그래프를 보고 질문을 하나 고르세요.':'우리 주문을 쓰려면 3단계에서 그래프까지 확인해요. 여기서는 4차시 자료로도 연습할 수 있어요.')}
      <div class="sw-questions">${F.prompts.map((t,i)=>button('make',`${i+1}. ${t}`,i+1,'',`aria-pressed="${s.shared.endsWith(String(i+1))}"`)).join('')}</div>
      ${s.shared?`<div class="sw-code">내 문제 번호 <b>${s.shared}</b>${button('self','내 문제 풀어 보기','','sw-link')}</div>`:''}
      ${hint('앞 세 숫자는 사과, 포도, 바나나 개수예요. 마지막은 질문 번호예요.')}
      </section><section><h3>짝이 낸 문제</h3>
        ${hint('수업 참여 코드와 다른 번호예요. 짝이 없으면 연습 문제를 열어 보세요.')}
        ${actions(`<input class="sw-code-input" data-field="peer" aria-label="짝의 문제 번호" maxlength="4" inputmode="numeric" placeholder="네 자리" value="${escape(s.peer)}">`,ok('solve','문제 열기'),button('sample','연습 문제','','sw-link'))}
        ${q?plot(q.v,'짝의 과일 그래프')+`<p>${q.prompt}</p>`+actions(...q.options.map((v,i)=>button('answer',v,i,'',`aria-pressed="${s.choice===i}"`))):''}
      </section></div>${status(s)}`;
  }
  function fruit(s,p,u){
    if(p===0)return note(u.story)+`<div class="sw-pair">${table('지난 시간에 센 카드',[5,6,4],[0,2,1])}${table(s.fixed?'고친 주문표':'로봇이 옮겨 적은 주문표',s.fixed?[5,4,6]:[5,6,4])}</div>`+
      hint('두 표 모두 합이 15예요. 잘못 옮긴 과일 이름 두 개를 눌러요.')+
      actions(...F.names.map((x,i)=>button('suspect',x,i,'',`aria-pressed="${s.wrong[i]}" ${s.fixed?'disabled':''}`)),ok('compare','두 표 비교하기'))+status(s);
    if(p===1)return note(u.concept)+`<div class="sw-example">${table('연습 가게의 주문',[3,1,2])}${plot(s.reading,'연습 가게의 주문','reading')}</div>`+
      hint('왼쪽부터 한 칸씩 눌러요. 마지막 칸을 누르면 그곳까지 채워져요. 같은 칸을 다시 누르면 하나가 지워져요.')+
      actions(ok('check-example','표와 비교하기'),button('clear-example','다시 그리기','','sw-link'))+status(s);
    if(p===2)return note(u.practice)+orders(s);
    if(p===3)return partners(s);
    return plot([4,4,2],'새 가게의 오늘 주문')+
      `<div class="sw-questions">${['포도만 가장 많이 팔렸어요.','사과와 포도가 똑같이 가장 많이 팔렸어요.','내일도 바나나가 가장 적게 팔릴 거예요.'].map((t,i)=>button('exit',t,i)).join('')}</div>`+
      status(s)+`<label class="sw-write">그래프로 보니 무엇이 편했나요?
      <textarea data-field="writing" maxlength="180" rows="2" placeholder="내 생각을 쓰거나 아래에서 골라요.">${escape(s.writing)}</textarea></label>`+
      actions(button('starter','같은 수 찾기',0),button('starter','많고 적음 비교하기',1),ok('finish','내 기록 완성하기'))+
      (s.finished?note(escape(F.summary(s)))+hint('창을 닫으면 기록이 지워져요. 활동지에 옮기거나 선생님이 제출함을 열면 기록을 가져와요.'):'');
  }
  function promptFor(g,p){
    return (!g.graph&&p===4&&find(g)?.check)||g.steps[p].prompt;
  }
  function generic(u,p,s) {
    const body=[note(u.story),note(u.concept)+`<p class="sw-example-line"><b>예를 들어</b> ${escape(u.example)}</p>`,note(u.practice),note(u.pair),''][p];
    if(p===0||p===1)return body;
    return body+`<label class="sw-write">${['','','내가 한 일','짝과 비교한 점','내가 알아낸 것'][p]}<textarea rows="3" maxlength="500" data-field="entry${p}" placeholder="그림은 종이에 그리고, 하고 싶은 말은 여기에 적어요.">${escape(s['entry'+p])}</textarea></label>`+
    (p===4?hint('창을 닫으면 기록이 사라져요. 완성한 내용은 활동지에 옮겨요.'):'');
  }
  function create(g){
    const u=find(g);
    if(!u)return null;
    const s=g.graph?F.fresh():{};
    let previous=-1,element;
    function mount(el,p,instruction=''){
      if(!el||!Number.isInteger(p)||p<0||p>4)return;
      element=el;
      if(previous!==p)s.flash='';
      previous=p;
      const prompt=promptFor(g,p);
      function draw(){
        el.innerHTML=`<div class="sw-study"><div class="sw-intro"><strong>${n(p)}　${escape(g.steps[p].label)}</strong><span>${groups[p]} · ${g.steps[p].minutes}분</span></div>
          ${instruction===prompt?'':'<h2>'+escape(prompt)+'</h2>'}${g.graph?fruit(s,p,u):generic(u,p,s)}</div>`;
      }
      el.oninput=e=>{
        const key=e.target.dataset.field;
        if(!key)return;
        if(/^[012]$/.test(key))e.target.value=s.record[Number(key)]=e.target.value.replace(/[^0-9]/g,'').slice(0,1);
        if(key==='peer'){s.peer=e.target.value.replace(/[^0-9]/g,'').slice(0,4);e.target.value=s.peer;}
        if(key==='writing'||/^entry[234]$/.test(key)){
          s[key]=e.target.value;
          if(s.finished){s.finished=false;el.querySelector('.sw-speech')?.remove();el.querySelector('.sw-hint')?.remove();s.flash='';el.querySelector('.sw-result').textContent='';}
        }
      };
      el.onclick=e=>{
        const b=e.target.closest('button[data-act]');
        if(!b||!el.contains(b))return;
        e.stopPropagation();
        const {act,value}=b.dataset;
        F.act(s,act,value);draw();
        const again=Array.from(el.querySelectorAll('[data-act]')).find(x=>x.dataset.act===act&&x.dataset.value===value);
        const feedback=el.querySelector('.sw-result');
        if(again&&!again.disabled)again.focus({preventScroll:true});
        if(s.flash&&feedback&&feedback.getBoundingClientRect().bottom>innerHeight-94)feedback.scrollIntoView({block:'nearest'});
        if(act==='record'&&s.tableOK)el.querySelector('.sw-dots')?.scrollIntoView({block:'nearest'});
        if(act==='finish'&&s.finished)el.querySelector('.sw-speech')?.scrollIntoView({block:'nearest'});
      };
      draw();
    }
    return {mount,summary:()=>g.graph?F.summary(s):[s.entry2,s.entry3,s.entry4].filter(Boolean).join(' '),
      reset:()=>{Object.assign(s,g.graph?F.fresh():{entry2:'',entry3:'',entry4:''},{finished:false});if(element?.isConnected)mount(element,previous);}};
  }
  function guide(g){
    const u=find(g);
    if(!u)return '';
    const sections=[['수업 목표',u.goal],['디지털 활동',u.digital],['도입 이야기',u.story],['핵심 개념',u.concept],['함께 볼 예',u.example],['실습',u.practice],['짝 활동',u.pair],['마무리 질문',u.check],['예시 답안',u.answer],['도움이 필요할 때',u.support],['한 걸음 더',u.extend]];
    return `<section class="sw-guide"><header><h2>수업 지도안</h2>${escape(u.subject)} · ${g.time}분</header>
      <p>교육과정 연계 예시　${escape(u.standard)}</p>
      <dl>${sections.map(([title,body])=>`<div><dt>${title}</dt><dd>${escape(body)}</dd></div>`).join('')}</dl>
      <h3>수업 중 확인할 점</h3>${u.assess.map((a,i)=>`<p><strong>${fields[i]}</strong>　${escape(a)}</p>`).join('')}</section>`;
  }
  root.MoaStudy={create,find,guide,escape,groups,fields,promptFor};
})(globalThis);
