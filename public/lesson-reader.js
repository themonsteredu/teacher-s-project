'use strict';
// The teacher reader is independent of permanent sharing. Only the explicit
// "학생 화면 변경" confirmation can change what a class receives.
(() => {
  const Book = globalThis.LessonBook;
  const same = (x,y) => String(x)===String(y);
  const modes = {wait:'칠판 보기',activity:'활동하기',submit:'제출하기'};
  const modeName = {wait:'대기 화면 열기',activity:'학생 활동 열기',submit:'제출 열기'};
  const isTeacher = (x) => {
    let text = x.name || x.label || '';
    try {
      const url = new URL(x.url || '', 'https://hub.invalid');
      if (url.hostname === '5class.vercel.app' && !/^#activity\/[1-6](?:$|[?&])/.test(decodeURIComponent(url.hash))) return true;
      text += ' '+decodeURIComponent(x.url || '');
    } catch { return true; }
    return /선생님|교사(?:용|전용)|지도안|교안|강사용|정답지|teacher|instructor|guide|수업슬라이드|\.pptx?(?:$|[?#])/i.test(text.normalize('NFKC').replace(/\s+/g,''));
  };
  const presentable = u => /^\/lessons\/|^\/api\/tools\/\d+\/open$/.test(u);
  const allowedUrl = u => presentable(u) || /^https:\/\//i.test(u);
  const no = i=>String(i+1).padStart(2,'0');

  // Respect a saved short course's order, duration, source references and per-class IDs.
  function sessionsOf(data,config) {
    const source = new Map(data.lessons.map(l=>[String(l.id),l]));
    const retired = new Set((data.archive||[]).map(l=>String(l.id)));
    const rows = config?.sessions || data.lessons.map(l=>({id:'lesson-'+l.id,sourceLessons:[String(l.id)],title:l.title}));
    return rows.flatMap(s=>{
      const ids = (s.sourceLessons||[]).map(String);
      if(ids.length && ids.every(id=>retired.has(id)))return [];
      const lesson = ids.length===1 && source.get(ids[0]);
      const title = lesson && !config?.variantId ? lesson.title : s.title;
      return [{...s,title,sourceLessons:ids,guide:Book.guide(title,s.minutes,lesson?.topic)}];
    });
  }
  function materialList(data,sessions,session) {
    const items = [];
    const match = (a,x) => x.url ? a?.url===x.url : a?.fileId && same(a.fileId,x.id);
    const assigned = (s,x) => ['app','worksheet'].some(k=>match(s.assets?.[k],x));
    function add(x,type) {
      const own=session.sourceLessons.includes(String(x.lesson_id));
      if(!own && x.lesson_id!=null)return;
      if(type==='link' && !allowedUrl(x.url))return;
      const staff = isTeacher(x)||sessions.some(s=>['guide','ppt'].some(k=>match(s.assets?.[k],x)));
      const here=assigned(session,x);
      if(!here && sessions.some(s=>assigned(s,x)))return;
      items.push({...x,type,staff,common:!own&&!here,name:x.name||x.label||x.url,
        primary:here||(own && /학생용|학생 체험|로봇 실험/.test(x.label||''))});
    }
    data.links.forEach(x=>add(x,'link'));
    data.files.forEach(x=>add(x,'file'));
    // A planned resource may not have a program_link yet. It is teacher-only
    // here until the existing program sharing flow grants it a proper ID.
    for (const [slot,a] of Object.entries(session.assets||{})) {
      if(!a?.url || !allowedUrl(a.url) || items.some(x=>x.url===a.url))continue;
      items.push({type:'link',url:a.url,name:({guide:'지도안',app:'체험 웹앱',ppt:'수업 자료',worksheet:'활동지'})[slot]||'수업 자료',staff:true});
    }
    return items.sort((a,b)=>Number(a.common)-Number(b.common));
  }
  const pad = i=>String(i+1)+'차시';
  const graph = (phase, reverse)=>{
    const values=[['사과',5],['포도',4],['바나나',6]];
    if(phase===0) values.push(values.splice(1,1)[0]);
    if(reverse)values.reverse();
    return `<figure class="lr-plot"><figcaption>과일별 카드 수</figcaption>${values.map(([f,n])=>`<div><span>${f}</span><div class="lr-units" aria-hidden="true">${'<i></i>'.repeat(n)}</div><b>${n}개</b></div>`).join('')}</figure>`;
  };
  function display(data, config, preferred) {
    const {program:p,board:b}=data, sessions=sessionsOf(data,config);
    if(!sessions.length){location.hash=b?'#/boardview/'+b.id:'#/program/'+p.id;return;}
    const workbooks=new Map();
    const target = location.hash;
    const current=() => location.hash===target && $app.contains(frame);
    const frame=document.createElement('div');
    frame.className='lr-page';
    $app.replaceChildren(frame);
    let index=sessions.findIndex(s=>preferred?s.sourceLessons.includes(preferred):s.id===config?.activeSession);
    if(index<0)index=0;
    let phase=config?.live?.sessionId===sessions[index].id?config.live.phase:0;
    let show=false, guideOpen=false, reversed=false, saving=false, message='', stale=false, choice=null;
    const onExit=()=>{
      if(document.fullscreenElement===frame)document.exitFullscreen?.().catch(()=>{});
      disposeShell=()=>{};
    };
    disposeShell=onExit;
    const phaseName = () => {
      const live=config?.live;
      if (!live) return '기본 공유 중';
      const pos=sessions.findIndex(s=>s.id===live.sessionId);
      return (pos<0?'이전 차시':pad(pos))+' · '+modes[live.mode];
    };
    const heading = () => `<header class="lr-head">
      <a class="lr-word" href="#/">모아허브</a>
      <nav><a href="#/myclass" ${b?'aria-current="page"':''}>내 수업</a><a href="#/" ${b?'':'aria-current="page"'}>교재실</a></nav>
      <div class="lr-context">${b?`<a href="#/boardview/${b.id}">${esc(b.title)}</a>`:'교재 미리보기'}</div>
    </header>`;
    const selects = () => `<div class="lr-pickers">
      <label>차시 선택<select id="lr-lesson">${sessions.map((s,i)=>`<option value="${i}" ${i===index?'selected':''}>${pad(i)} · ${esc(s.guide.name)}</option>`).join('')}</select></label>
      <label>수업할 반<select id="lr-board">
        <option value="">교재만 보기</option>${data.boards.map(one=>`<option value="${esc(one.id)}" ${same(one.id,b?.id)?'selected':''}>${esc(one.title)}${one.is_open?'':' (마감)'}</option>`).join('')}
      </select></label>
      ${b?`<a href="#/boardview/${b.id}">제출물·반 설정</a>`:`<a href="#/program/${p.id}">새 반 만들기·자료 관리</a>`}
    </div>`;
    const resource = (x,i) => {
      const text=esc(x.name);
      if(x.type==='link'){
        if(presentable(x.url))return `<button data-launch="${i}">${text}</button>`;
        return `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${text} ↗</a>`;
      }
      if(/\.html?$/i.test(x.name)||x.mime==='text/html')return `<button data-launch="${i}">${text}</button>`;
      if(x.mime==='application/pdf'||/^image\//.test(x.mime))return `<button data-view="${i}">${text}</button>`;
      return isAdmin()||x.downloadable?`<a href="/api/files/${esc(x.id)}/download" target="_blank" rel="noopener">${text} 받기</a>`:`<span>${text} · 보기 전용</span>`;
    };
    function home(s,g,items) {
      const title=p.title.replace(/^\d학년 /,'').replace(/ · \d+차시$/,'');
      return heading()+`<main class="lr-main">
        <div class="lr-spread"><section class="lr-cover">
          <p class="lr-line">${esc(title)} <span>/</span> ${pad(index)}</p>
          <h1>${esc(g.name)}</h1>
          ${g.fruit?'<img class="lr-photo" src="/brand/fruit-study.webp" width="1448" height="1086" alt="모눈 공책 위에 펼쳐 놓은 사과, 포도, 바나나 사진 카드">':`<div class="lr-focus"><span>오늘의 질문</span><p>${esc(g.steps[0].prompt)}</p></div>`}
          <p class="lr-supplies"><b>준비물</b> ${esc(g.materials)}</p>
          ${s.bridge?`<p class="lr-hint">${esc(s.bridge)}</p>`:''}
        </section>
        <section class="lr-sequence">
          <div class="lr-title"><h2>수업 순서</h2><span>${g.time}분</span></div>
          <ol>${g.steps.map((step,i)=>`<li><button class="lr-step" data-phase="${i}" aria-label="${esc(step.label)} 칠판에 띄우기">
            <b>${no(i)}</b><span>${esc(step.label)}</span><small>${step.minutes}분</small></button>
            ${guideOpen?`<div class="lr-note"><p>${esc(step.prompt)}</p>${step.note?`<p>${esc(step.note)}</p>`:''}</div>`:''}</li>`).join('')}</ol>
          <div class="lr-foot"><button data-do="notes" class="lr-link" aria-expanded="${guideOpen}">${guideOpen?'지도안 접기':'지도안 보기'}</button>
          <button class="lr-go" data-do="start">${config?.live?'수업 이어가기':'수업 시작하기'} <span aria-hidden="true">→</span></button></div>
        </section></div>
        ${globalThis.MoaStudy?.find(g)?`<div class="sw-printers"><button data-print="sheet">활동지 인쇄</button><button data-print="guide">지도안 인쇄</button></div>
        ${guideOpen?MoaStudy.guide(g):''}`:''}
        ${notice()}
        ${selects()}
        ${b?`<div class="lr-base">${status()}</div>`:''}
        <section class="lr-materials"><h2>이 차시 자료</h2>${items.map(resource).join('')||'<span>등록된 자료가 없습니다.</span>'}<a href="#/program/${p.id}">전체 자료 보기</a></section>
        ${data.archive?.length?`<details class="lr-archive"><summary>이전 교재 목차 · ${data.archive.length}차시</summary>${data.archive.map(l=>`<p>${esc(l.title)}</p>`).join('')}<a href="${b?'#/boardview/'+b.id:'#/myclass'}">이전 수업 제출물 확인</a></details>`:''}
      </main>`;
    }
    function notice() {
      if(!message && !stale) return '';
      return `<div class="lr-alert" role="status">${esc(message || '수업 설정이 변경됐습니다.')}
        ${stale?'<button class="lr-go" data-do="reload">진행 상태 다시 불러오기</button>':''}</div>`;
    }
    function status() {
      if(!b)return '<span>교재 미리보기</span>';
      return `<span>${!p.published?'비공개 교재':b.isOpen?'참여 코드 '+esc(String(b.code).toUpperCase()):'마감된 반'}</span>
        <span>학생 화면 · ${esc(phaseName())}</span>
        ${config.live?'<button class="lr-link" data-do="restore">기본 공유로 복귀</button>':''}`;
    }
    function screen(s,g,items) {
      const step=g.steps[phase];
      const questions=step.prompt;
      const showGraph=g.graph && phase!==3;
      const teacher=items.map((x,i)=>x.staff&&!x.common?resource(x,i):'').filter(Boolean);
      return `<main class="lr-blackboard">
        <div class="lr-top"><button data-do="home">← 목차</button><span>${pad(index)} · ${esc(g.name)}</span><span>${no(phase)} / 05</span>
        ${frame.requestFullscreen?'<button data-do="full">전체 화면</button>':''}</div>
        ${workbooks.has(s.id)?`<div class="sw-mount"></div><div class="lr-tools">${teacher.join('')}<button data-do="reset-study">이 차시 다시 하기</button></div>`:`<section class="lr-display">
          <p>${esc(step.label)}</p><h1 aria-live="polite">${esc(questions)}</h1>
          ${showGraph?graph(phase,reversed):''}
          <div class="lr-tools">${showGraph?'<button class="lr-link" data-do="reverse">순서 바꾸기</button>':''}${teacher.join('')}</div>
        </section>`}
        ${notice()}
        <div class="lr-nav">
          <button data-do="prev" ${phase===0?'disabled':''}>← 이전</button>
          ${b?`<button class="lr-go" data-do="choose" ${!p.published||!b.isOpen?'disabled':''}>학생 화면 변경</button>`:'<button class="lr-link" data-do="home">반 선택하기</button>'}
          <button data-do="next">${phase===4?'목차로':'다음 →'}</button>
        </div>
        <div class="lr-base">${status()}</div>
      </main>`;
    }
    function picker(s,items) {
      const {mode,instruction}=choice;
      const available=items.filter(x=>!x.staff);
      return `<dialog class="lr-dialog" aria-labelledby="lr-caption">
        <form id="lr-change">
          <p class="lr-line">${esc(b.title)} · ${pad(index)}</p><h2 id="lr-caption">학생 화면 변경</h2>
          <div class="lr-options">${Object.entries(modes).map(([k,v])=>`<button type="button" data-mode="${k}" aria-pressed="${mode===k}" ${k==='submit'&&!s.submissions?.enabled?'disabled':''}>${v}</button>`).join('')}</div>
          ${!s.submissions?.enabled?`<p class="lr-hint">이 차시는 제출이 꺼져 있어요. <a href="#/boardview/${b.id}">반 설정</a></p>`:''}
          <label>학생에게 보낼 안내<textarea rows="3" id="lr-message" maxlength="250" required>${esc(instruction)}</textarea></label>
          <fieldset id="lr-share" ${mode==='activity'?'':'hidden'}><legend>함께 열 자료</legend>
            ${globalThis.MoaStudy?.find(s.guide)?`<label><input id="lr-workbook" type="checkbox" ${choice.workbook?'checked':''}><span>교재 활동 · ${esc(s.guide.steps[phase].label)}</span></label>`:''}
            ${available.map(x=>`<label><input type="checkbox" value="${esc(x.id)}" name="${x.type}Ids" ${choice.checked.has(x.type+':'+x.id)?'checked':''}><span>${x.common?'공통 · ':''}${esc(x.name)}</span></label>`).join('')}
            <p class="lr-hint">항목을 모두 해제하면 안내만 보냅니다.</p>
          </fieldset>
          <p class="lr-hint">이미 연 외부 웹앱은 학생 기기에서 계속 실행될 수 있어요.</p>
          <div class="lr-foot"><button type="button" data-do="cancel">취소</button><button class="lr-go" type="submit">${modeName[mode]}</button></div>
        </form>
      </dialog>`;
    }
    async function send(live) {
      if(saving||stale)return;
      saving=true;
      frame.querySelectorAll('button').forEach(btn=>btn.disabled=true);
      try{
        const response=await api('PUT','/api/boards/'+b.id+'/live',{revision:config.revision,live});
        if(!current())return;
        config=response.config;
        message=live?'학생 화면을 변경했습니다.':'이 반의 원래 공유 설정으로 돌아갔습니다.';
      }catch(e){
        if(e.handled||!current())return;
        stale=e.status===409;
        message=e.message;
      }finally{
        saving=false;
        if(current()){choice=null;draw();}
      }
    }
    function draw() {
      if(!current())return;
      const s=sessions[index],g=s.guide,items=materialList(data,sessions,s);
      if(show&&!workbooks.has(s.id)&&globalThis.MoaStudy?.find(g))workbooks.set(s.id,MoaStudy.create(g));
      document.title=g.name+' · 모아허브';
      frame.querySelector('dialog[open]')?.close?.();
      frame.innerHTML=(show?screen(s,g,items):home(s,g,items))+
        (choice?picker(s,items):'');
      const find=selector=>frame.querySelector(selector);
      if(show&&workbooks.has(s.id))workbooks.get(s.id).mount(find('.sw-mount'),phase);
      const dialog=find('dialog');
      if(dialog){
        dialog.showModal();
        dialog.oncancel=e=>{e.preventDefault();if(!saving){choice=null;draw();}};
        find('form').onsubmit=e=>{
          e.preventDefault();
          const instruction=find('#lr-message').value.trim();
          if(!instruction){find('#lr-message').focus();return;}
          const ids=k=>choice.mode==='activity'?Array.from(frame.querySelectorAll('input[name="'+k+'Ids"]:checked'),x=>x.value):[];
          const linkIds=ids('link');
          const linkUrls=Object.fromEntries(data.links.filter(l=>linkIds.includes(String(l.id))).map(l=>[l.id,l.url]));
          const workbook=choice.mode==='activity'&&find('#lr-workbook')?.checked===true;
          send({sessionId:s.id,phase,mode:choice.mode,instruction,linkIds,linkUrls,fileIds:ids('file'),...(workbook?{workbook}: {})});
        };
      }
      const lesson=find('#lr-lesson');
      if(lesson)lesson.onchange=()=>{index=Number(lesson.value);phase=0;message='';reversed=false;draw();window.scrollTo(0,0);};
      const room=find('#lr-board');
      if(room)room.onchange=()=>{
        const source=s.sourceLessons.length===1?'/'+s.sourceLessons[0]:'';
        location.hash=(room.value?'#/teach/'+room.value:'#/book/'+p.id)+source;
      };
      frame.onclick=e=>{
        const btn=e.target.closest('button');
        if(!btn||btn.disabled||saving)return;
        const d=btn.dataset;
        if(d.print)return MoaPaper.print(g,d.print);
        if(d.do==='reset-study'){
          if(confirm('이 칠판에서 작성한 이 차시의 기록을 지울까요? 학생의 기록은 유지됩니다.'))workbooks.get(s.id)?.reset();
          return;
        }
        if(d.view!=null){
          if(document.fullscreenElement===frame)document.exitFullscreen().catch(()=>{});
          return openFileViewer(Number(items[d.view].id));
        }
        if(d.launch!=null){
          const x=items[d.launch];
          if(document.fullscreenElement===frame)document.exitFullscreen().catch(()=>{});
          return openSlidePresent(x.url||Number(x.id),x.name);
        }
        if(d.mode){
          const old=choice.mode;
          choice.mode=d.mode;
          choice.instruction=find('#lr-message').value;
          if(choice.instruction===defaultInstruction(old))choice.instruction=defaultInstruction(d.mode);
          choice.workbook=!!find('#lr-workbook')?.checked;
          choice.checked=new Set(Array.from(frame.querySelectorAll('input[name]:checked'),x=>x.name.slice(0,-3)+':'+x.value));
          draw();return;
        }
        if(d.phase!=null){phase=Number(d.phase);reversed=false;show=true;}
        else if(!d.do)return;
        message='';
        switch(d.do){
          case 'notes':guideOpen=!guideOpen;break;
          case 'home':show=false;break;
          case 'start':show=true;break;
          case 'next':reversed=false;if(phase<4)phase++;else{show=false;phase=0;}break;
          case 'prev':reversed=false;phase=Math.max(0,phase-1);break;
          case 'reverse':reversed=!reversed;break;
          case 'full':
            (document.fullscreenElement?document.exitFullscreen():frame.requestFullscreen()).catch(()=>toast('이 기기에서는 전체 화면을 열 수 없습니다.',true));return;
          case 'choose':{
            if(stale){navigate();return;}
            const live=config?.live;
            const exitOpen=live?.sessionId===s.id&&live.phase===4&&live.mode==='activity'&&live.workbook;
            const offerSubmit=phase===4&&s.submissions?.enabled&&(!workbooks.has(s.id)||exitOpen);
            const mode=phase<2?'wait':offerSubmit?'submit':'activity';
            choice={mode,workbook:true,instruction:defaultInstruction(mode),checked:new Set(items.filter(x=>x.primary&&!x.staff&&!(g.graph&&workbooks.has(s.id))).map(x=>x.type+':'+x.id))};
            break;
          }
          case 'restore':
            if(stale){navigate();return;}
            if(confirm('기본 공유로 돌아가면 이 반에 원래 공유한 자료와 차시별 제출 설정이 다시 적용됩니다. 계속할까요?'))send(null);
            return;
          case 'cancel':choice=null;break;
          case 'reload':navigate();return;
        }
        draw();
        if(!choice&&d.do!=='notes'&&d.do!=='cancel'){frame.scrollTop=0;window.scrollTo(0,0);}
      };
      function defaultInstruction(mode){
        if(mode==='wait')return '전자칠판을 보며 함께 생각해요.';
        if(mode==='submit'&&workbooks.has(s.id))return '내가 만든 기록을 읽고 제출해요.';
        return (globalThis.MoaStudy?.promptFor(g,phase)||g.steps[phase].prompt).slice(0,250);
      }
    }
    draw();window.scrollTo(0,0);
  }
  let sequence=0;
  async function read(id,boardId,preferred){
    const target=location.hash, ticket=++sequence;
    $app.innerHTML='<p class="lr-loading" role="status">교재를 열고 있습니다.</p>';
    try{
      let room,config;
      if(boardId){
        const path='/api/boards/'+boardId;
        const [info,settings]=await Promise.all([api('GET',path+'/items'),api('GET',path+'/submission-settings')]);
        id=info.program.id;room=info.board;config=settings.config;
      }
      const data=Book.current(await api('GET','/api/programs/'+id));
      if(target!==location.hash||ticket!==sequence)return;
      display({...data,board:room},config,preferred);
    }catch(e){
      if(e.handled||target!==location.hash||ticket!==sequence)return;
      $app.innerHTML=`<div class="lr-loading"><p role="alert">${esc(e.message)}</p><a href="${boardId?'#/boardview/'+boardId:'#/'}">${boardId?'제출물·반 설정':'교재실'}로 돌아가기</a></div>`;
    }
  }
  route(/^#\/teach\/(\d+)(?:\/(\d+))?$/,(id,lesson)=>read(null,id,lesson));
  route(/^#\/book\/(\d+)(?:\/(\d+))?$/,(id,lesson)=>read(id,null,lesson));
})();
