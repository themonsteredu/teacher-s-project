'use strict';
const SB_TYPES = {photo:'사진',document:'PDF·문서',text:'글·웹앱 결과 붙여넣기'};
// 활동지가 여러 장이라 한 제출에 이만큼까지 붙인다. lib/student-board.js 의 MAX_FILES 와 같아야 한다.
const SB_MAX_FILES = 5;
const SB_DEFAULT = () => ({enabled:true,types:['photo','document','text'],sharing:'teacher'});
let sbViewEpoch = 0;
function sbRead(key) { if(!key)return null;try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch { return null; } }
function sbWrite(key,value) { if(!key)return;try { if(value === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key,JSON.stringify(value)); } catch {} }
function sbDraftKeys(code, session) {
  const scope=session?.draftScope;
  if(typeof scope!=='string'||!/^[A-Za-z0-9_-]{16,100}$/.test(scope))return {draft:null,name:null};
  return {draft:`moakit-submission-draft:${code}:${scope}`,name:`moakit-submission-name:${code}:${scope}`};
}
function sbAccountUrl(code) {
  return /^[a-z0-9]{4,10}$/i.test(code||'')?`/student-accounts.html?board=${encodeURIComponent(code)}`:'/student-accounts.html';
}
// 반 코드 화면(#/board/<반 코드>)에서 과정으로 들어왔으면 그 반 목록으로 돌아가는 길을 둔다.
// app.js 의 renderClassLanding() 이 이 탭(sessionStorage)에 반 코드와 그 반의 과정 코드를 남긴다 — 그 반의 과정일 때만 보인다.
function sbClassBackHtml(code) {
  const c=sbRead('moakit:class-landing');
  if(!c||!/^[a-z0-9]{4,10}$/.test(c.code||'')||c.code===code||!Array.isArray(c.boards)||!c.boards.includes(code))return '';
  return `<a class="sc-classback" href="#/board/${esc(c.code)}">← 우리 반 목록</a>`;
}
function sbRecordEnabled(course,lesson) { return course.careerEnabled===true&&lesson.record?.enabled===true; }
function sbCareerSettingsHtml(config, available, schools, error='') {
  const setting=config.career||{enabled:false,schoolId:null};
  const canEnable=available&&schools.length>0&&!error;
  return `<fieldset class="sc-panel"><legend>학생 계정·진로기록 연결</legend><label class="sc-share-consent"><input type="checkbox" id="sbt-career" ${setting.enabled?'checked':''} ${!canEnable&&!setting.enabled?'disabled':''}> 학생 계정으로 참여하고 진로기록 남기기</label><label>이 수업의 학교<select id="sbt-school" ${!canEnable?'disabled':''}><option value="">담당 학교를 선택하세요</option>${schools.map(s=>`<option value="${esc(s.id)}" ${s.id===setting.schoolId?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><p class="small muted">연결하면 이 학교의 학생 계정으로 입장합니다. 차시에서 기록을 켠 제출물만 저장하며, 게시판 공개 여부와 정답 여부는 저장 조건이 아닙니다.</p>${!canEnable?`<p class="small muted">${esc(error||(!available?'학생 계정 연결 설정이 준비되면 사용할 수 있습니다.':'담당 학교와 학생 계정을 먼저 등록하세요.'))}</p>`:''}${setting.schoolId?`<button type="button" class="btn btn-soft" id="sbt-disconnect">학생 계정 연결 해제</button><p class="small muted">해제하면 참여 코드만으로 입장합니다. 대신 코드를 아는 사람은 누구나 제출할 수 있습니다. 이미 저장된 진로기록과 제출물은 그대로 남습니다.</p>`:''}<a href="/student-accounts.html">학교·학생 계정 관리</a></fieldset>`;
}
async function sbRequest(method,path,body) {
  const controller = new AbortController(), timeout = setTimeout(()=>controller.abort(),30000);
  try {
    const r = await fetch(path,{method,credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:controller.signal});
    const data = await r.json();
    if (!r.ok) { const e = new Error(data.error === 'site_closed' ? '지금은 수업이 닫혀 있습니다.' : data.error || '요청을 처리하지 못했습니다.');e.status=r.status;throw e; }
    return data;
  } finally { clearTimeout(timeout); }
}
// Holds exactly one immutable snapshot until the server acknowledges its request UUID.
function submissionAttempt(snapshot, saved) {
  if (saved?.snapshot && /^[0-9a-f-]{36}$/i.test(saved.snapshot.requestId || '')) return saved;
  return {snapshot:{...snapshot,requestId:crypto.randomUUID()},uploaded:false};
}
function sbCareerLabel(state) {
  return {saved:'진로기록 저장 완료',pending:'진로기록 저장 대기',not_requested:'게시판 제출만'}[state] || '게시판 제출만';
}
function sbRecordsHtml(records) {
  return records.map(r=>{
    const p=r.record,s=p.raw_data.submission;
    return `<article class="sc-career-record"><div><small>${esc(s.session_title)}</small><h3>${esc(p.artifact)}</h3><p>${esc(p.process)}</p><p class="small muted">활동일 ${esc(new Date(p.occurred_at).toLocaleString('ko-KR'))} · 교사 확인 미요청</p><span class="sc-record-status">${sbCareerLabel(r.state)}</span>${r.recordId?`<p class="small muted">저장 번호 ${esc(r.recordId)}</p>`:''}<details><summary>내가 제출한 원본 보기</summary><p class="sc-original-text">${esc(s.content||'글 설명 없음')}</p>${(s.attachments?.length?s.attachments:s.attachment?[s.attachment]:[]).map((a,i)=>`<button class="btn btn-soft btn-sm" data-career-file="${esc(r.postId)}" data-index="${i}">${esc(a.name)} 열기</button>`).join('')}</details>${r.state==='pending'?`<p class="small muted">제출물은 보관되었습니다. 진로기록 저장을 다시 확인해 주세요.</p><button class="btn btn-soft btn-sm" data-career-retry="${esc(r.postId)}">같은 기록 저장 재시도</button>`:''}</div></article>`;
  }).join('') || '<div class="sc-empty">아직 진로기록으로 제출한 활동이 없습니다.<p>선생님이 기록을 켠 차시에서 결과물을 제출하면 여기에 표시됩니다.</p></div>';
}
function sbAttachments(p) {
  // 서버가 준 목록이 원본. 이 기능 이전의 제출은 목록이 없으므로 한 장짜리로 만든다.
  if (Array.isArray(p.attachments) && p.attachments.length) return p.attachments;
  return p.file_name ? [{index:0,name:p.file_name,mime:p.mime,previewUrl:p.previewUrl}] : [];
}
function sbCard(p) {
  const files=sbAttachments(p), photos=files.filter(f=>f.previewUrl), docs=files.filter(f=>!f.previewUrl);
  const gallery=photos.length?`<div class="sc-photos${photos.length>1?' is-many':''}">${photos.map(f=>`<button class="sc-photo" data-photo="${p.id}" data-index="${f.index}" aria-label="${esc(p.title)} ${f.index+1}번째 사진 크게 보기"><img src="${esc(f.previewUrl)}" alt="${esc(p.title)}" loading="lazy"></button>`).join('')}${photos.length>1?`<span class="sc-photo-count">${icon('file')} ${photos.length}장</span>`:''}</div>`
    :docs.length?`<div class="sc-document">${icon('file')}<span>${esc(docs[0].name)}${docs.length>1?` 외 ${docs.length-1}개`:''}</span></div>`:'';
  return `<article class="sc-post"><div class="sc-post-top"><span class="sc-avatar" aria-hidden="true">${p.mine?'나':'•'}</span><b>${esc(p.student_name)}</b>${p.mine?'<span class="sc-pill">내 제출</span>':''}</div>${gallery}<div class="sc-post-copy"><small>${esc(p.sessionTitle)}</small><h3>${esc(p.title)}</h3>${p.content?`<p>${esc(p.content)}</p>`:''}${files.map(f=>`<button class="sc-file-link" data-subfile="${p.id}" data-index="${f.index}">${icon('download')} ${esc(f.name)}</button>`).join('')}<footer><span>${p.mine?sbCareerLabel(p.careerStatus):'제출 완료'} · ${p.visibility==='class'?'우리 반 공개':'선생님만 열람'}</span><time>${esc(new Date(p.created_at).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}))}</time></footer></div></article>`;
}

// Old school boards keep their IDs, permissions and personal submissions. Only
// exact matches from the former textbook change labels or move to the archive.
function sbBookEdition(programTitle,course) {
  const book=globalThis.LessonBook;
  if(!book||programTitle!=='5학년 사회·인공지능 융합수업 · 삼국과 가야 생활 탐구실')return course;
  const sessions=course.sessions.map(s=>{
    const n=Number(/^\s*(\d+)\s*차시/.exec(s.title)?.[1]);
    if(!n||n<4||n>10||book.clean(s.title)!==book.priorTitles[n-4])return s;
    if(n<=6)return {...s,title:`${n}차시 ${book.historyTitles[n-1]}`};
    if(course.live)return s;
    const links=s.materials.links.filter(l=>!['lesson','activity'].some(part=>l.url===`https://5class.vercel.app/#${part}/${n}`));
    return {...s,archived:true,materials:{...s.materials,links}};
  });
  const chosen=sessions.find(s=>s.id===course.activeSession);
  const activeSession=chosen?.archived&&!chosen.materials.links.length&&!chosen.materials.files.length
    ?sessions.find(s=>!s.archived)?.id||course.activeSession:course.activeSession;
  return {...course,activeSession,sessions};
}
function sbSessionOptions(sessions,current){
  const option=(s,i)=>{
    const label=/^\s*\d+\s*차시/.test(s.title)?s.title:sbLessonTitle(s,i);
    return `<option value="${esc(s.id)}" ${s.id===current?'selected':''}>${esc(label)}</option>`;
  };
  const regular=[], archived=[];
  sessions.forEach((s,i)=>(s.archived?archived:regular).push(option(s,i)));
  return regular.join('')+(archived.length?`<optgroup label="이전 교재">${archived.join('')}</optgroup>`:'');
}
function sbLessonResources(items,code,studentId,sessionId) {
  // Keep link rewriting for protected activities and the same file-view routes as the board.
  const row=(label,action)=>`<strong>${esc(label)}</strong><span>${action} →</span>`;
  const links=items.links.map(l=>l.kind==='video'
    ? `<div class="mat-video">${videoEmbed(l.url)}<div class="mat-cap">${esc(l.label||'영상')}</div></div>`
    : `<a class="sc-resource" href="${esc(careerMaterialUrl(l,code,studentId,sessionId))}" target="_blank" rel="noopener noreferrer">${row(l.label||'수업 자료','열기')}</a>`);
  const files=items.files.map(f=>/\.html?$/i.test(f.name)||f.mime==='text/html'
    ? `<a class="sc-resource" href="/api/join-board/${code}/file/${esc(f.id)}/open" target="_blank" rel="noopener noreferrer">${row(f.name,'실행')}</a>`
    : `<button type="button" class="sc-resource" data-matfile="${esc(f.id)}">${row(f.name,'보기')}</button>`);
  return [...links,...files].join('');
}
async function renderStudentClass(code, join, careerStudentId) {
  const epoch = ++sbViewEpoch;
  const onPage=()=>epoch===sbViewEpoch && location.hash.toLowerCase()===`#/board/${code}`;
  const base=`/api/join-board/${code}`;
  let data;
  $app.innerHTML='<div class="login-wrap"><div class="card"><p role="status">학생 세션을 확인하고 있어요.</p></div></div>';
  try { data=await sbRequest('GET',`${base}/submissions`); } catch(e) { if(!onPage())return; $app.innerHTML=`<div class="login-wrap"><div class="card"><h1>${e.status===401?'학생 로그인이 필요해요':'수업을 불러오지 못했어요'}</h1><p>${esc(e.message)}</p>${e.status===401?`<a class="btn btn-primary" href="${esc(sbAccountUrl(code))}">학생 계정으로 로그인</a>`:''}<button class="btn btn-soft" id="sc-reload">다시 불러오기</button></div></div>`;document.getElementById('sc-reload').onclick=()=>navigate();return; }
  if(!onPage())return;
  // Old code-only drafts cannot establish ownership on a shared tablet.
  sbWrite(`moakit-submission-draft:${code}`,null);sbWrite(`moakit-submission-name:${code}`,null);
  data.course=sbBookEdition(join.programTitle,data.course);
  let keys=sbDraftKeys(code,data.studentSession);
  let current=data.course.activeSession, tab='activity', page='today', scope='mine', files=[], previews=[], busy=false, pending=null, message='', feedBusy=false;
  let readEpoch=0,screenLocked=false,gateError=null,watchTimer=null,voiceDialog=null;
  let draft={student_name:sbRead(keys.name) || '',title:'',content:''};

  // Unsubmitted text and File objects stay in this tab. Only a retry snapshot
  // (with its original requestId) is persisted in the server-issued draft scope.
  const parked=new Map();
  // Volatile pupil work is scoped to one tab, identity and session. No auto-submit.
  const workbooks=new Map();
  const dirty=()=>!!(files.length||draft.student_name||draft.title||draft.content||pending);
  function switchLesson(id) {
    if(id===current)return;
    if(current&&dirty())parked.set(current,{draft,files,previews,pending,message});
    current=id;
    const stored=parked.get(id);
    parked.delete(id);
    draft=stored?.draft||{student_name:'',title:'',content:''};
    files=stored?.files||[];previews=stored?.previews||[];pending=stored?.pending||null;message=stored?.message||'';
  }
  const retry=sbRead(keys.draft);
  if(retry){
    for(const item of [retry,...(Array.isArray(retry.otherLessons)?retry.otherLessons:[])]){
      const s=item?.snapshot;
      if(!s||s.draftScope!==data.studentSession?.draftScope||typeof s.sessionId!=='string')continue;
      const {otherLessons,...attempt}=item;
      parked.set(s.sessionId,{draft:{student_name:s.student_name,title:s.title,content:s.content},pending:attempt,files:[],previews:[]});
    }
    const sid=retry.snapshot?.sessionId;
    const resume=(!data.course.live&&parked.has(sid)&&data.course.sessions.some(s=>s.id===sid))?sid:current;
    if(parked.has(resume)){current=null;switchLesson(resume);tab='board';}
  }
  const lesson=()=>data.course.sessions.find(s=>s.id===current)||data.course.sessions[0];
  const hasWork=()=>!!(files.length||draft.title||draft.content||pending||[...parked.values()].some(x=>x.files.length||x.draft.title||x.draft.content||x.pending));
  const unload=e=>{if(onPage()&&hasWork()){e.preventDefault();e.returnValue='';}};
  const stopWatch=()=>{clearTimeout(watchTimer);watchTimer=null;};
  function closeOverlays(){
    voiceDialog?.close();voiceDialog=null;
    document.querySelectorAll?.('.img-lightbox,.file-viewer').forEach(el=>el.remove());
  }
  const cleanup=()=>{
    if(onPage())return;
    readEpoch++;stopWatch();closeOverlays();dropPreviews();clearParked();
    window.removeEventListener('beforeunload',unload);window.removeEventListener('hashchange',cleanup);
    window.removeEventListener('pageshow',onPageShow);window.removeEventListener('pagehide',suspend);
    document.removeEventListener?.('visibilitychange',onVisibility);
  };
  function suspend(){if(!onPage())return;stopWatch();closeOverlays();readEpoch++;screenLocked=true;gateError=null;feedBusy=false;busy=false;data.posts=[];data.careerRecords=[];data.next=null;render();}
  function onPageShow(event){if(event.persisted&&onPage()){suspend();return feed(false,true);}}
  function onVisibility(){if(!onPage())return;if(document.visibilityState==='hidden')suspend();else if(document.visibilityState==='visible')return feed(false,true);}
  window.addEventListener('beforeunload',unload);window.addEventListener('hashchange',cleanup);
  window.addEventListener('pagehide',suspend);window.addEventListener('pageshow',onPageShow);document.addEventListener?.('visibilitychange',onVisibility);
  function remember(){
    const attempts=[pending,...[...parked.values()].map(x=>x.pending)].filter(Boolean);
    sbWrite(keys.draft,attempts.length?{...attempts[0],otherLessons:attempts.slice(1)}:null);
  }
  function dropPreviews(list=previews){for(const url of list)if(url)URL.revokeObjectURL(url);}
  function clearFiles(){dropPreviews();files=[];previews=[];}
  function clearParked(){for(const entry of parked.values())dropPreviews(entry.previews);parked.clear();}
  function discardDraft() {
    workbooks.clear();
    sbWrite(keys.draft,null);sbWrite(keys.name,null);pending=null;draft={student_name:'',title:'',content:''};clearFiles();clearParked();
  }
  function updateSession(next) {
    if(next.studentSession?.draftScope===data.studentSession?.draftScope)return;
    closeOverlays();discardDraft();keys=sbDraftKeys(code,next.studentSession);
    message='학생 세션이 변경되어 이전 학생의 작성 내용을 비웠습니다. 본인 계정을 확인하고 제출하세요.';
  }
  function privateFailure(error) {
    stopWatch();closeOverlays();
    if(error.status===401||error.status===403||error.status===409){discardDraft();keys={draft:null,name:null};data.studentSession=null;}
    data.posts=[];data.careerRecords=[];data.next=null;screenLocked=true;gateError=error;
  }
  function scheduleWatch(){
    stopWatch();
    if(!onPage()||screenLocked||document.visibilityState==='hidden'||!Object.hasOwn(data.course,'revision'))return;
    // Stagger tablets. A full authenticated feed is only needed on change.
    watchTimer=setTimeout(poll,8000+Math.floor(Math.random()*2000));
    watchTimer?.unref?.();
  }
  async function poll(){
    watchTimer=null;
    if(!onPage()||screenLocked||document.visibilityState==='hidden')return;
    if(busy||feedBusy){scheduleWatch();return;}
    const ticket=readEpoch;
    const valid=()=>onPage()&&!screenLocked&&!busy&&!feedBusy&&ticket===readEpoch;
    try{
      const remote=await sbRequest('GET',`${base}/live`);
      if(!valid())return;
      if(remote.revision!==data.course.revision||remote.studentSession?.draftScope!==data.studentSession?.draftScope) {
        return feed(false,true);
      }
      const status=document.getElementById('sc-sync');
      if(status)status.textContent='';
    }catch(e){
      if(!valid())return;
      if([401,403,409].includes(e.status)){readEpoch++;privateFailure(e);render();return;}
      const status=document.getElementById('sc-sync');
      if(status)status.textContent='수업 연결을 다시 확인하고 있어요.';
    }finally{if(ticket===readEpoch)scheduleWatch();}
  }
  function inputDisabled(){return busy||feedBusy||!!pending;}
  function renderHistory(active,canSubmit) {
    const records=page==='records';
    return `<section class="sc-panel sc-board">
      <div class="sc-panel-title"><h2>${records?'제출 활동과 기록 상태':active?'내 제출물':'내가 제출한 결과물'}</h2>
        <span class="sc-privacy">제출물은 선생님과 나만 볼 수 있어요.</span>
      </div>
      ${records?`<div class="sc-records">${sbRecordsHtml(data.careerRecords||[])}</div>`
        :`<div class="sc-grid">${data.posts.map(sbCard).join('')||'<div class="sc-empty">아직 내 제출물이 없습니다.</div>'}
          ${active&&canSubmit?'<button class="sc-add" id="sc-focus-compose">내 결과물 올리기</button>':''}
        </div>`}
      ${data.next?'<button class="btn btn-soft sc-more" id="sc-more">더 보기</button>':''}
    </section>`;
  }
  function renderForm(s,live,recordEnabled) {
    const settings=s.submissions,photo=settings.types.includes('photo'),doc=settings.types.includes('document');
    const accepts=[...(photo?['.png','.jpg','.jpeg','.webp','.gif']:[]),...(doc?['.pdf','.ppt','.pptx','.doc','.docx','.xls','.xlsx','.hwp','.hwpx']:[])];
    const selected=files.length?files.map((f,i)=>({name:f.name,preview:previews[i]})):(pending?.fileNames||[]).map(name=>({name,preview:''}));
    const disabled=inputDisabled()?'disabled':'';
    if(!settings.enabled)return '<p class="sc-empty">이 차시는 지금 제출을 받지 않습니다.</p>';
    return `<section class="sc-panel sc-compose" aria-labelledby="sc-compose-title">
      <h2 id="sc-compose-title">내 결과물 올리기</h2>
      ${recordEnabled?`<p class="sc-help">진로기록 제출 안내 · ${esc(s.record.completion)}</p>`:''}
      ${live&&workbooks.get(s.id)?.summary()&&settings.types.includes('text')?`<button type="button" class="btn btn-soft" id="sc-bring-work" ${disabled}>활동 기록 가져오기</button>`:''}
      <form id="sc-form">
        <label>이름<input id="sc-name" value="${esc(draft.student_name)}" maxlength="20" autocomplete="off" required ${disabled}></label>
        ${!live||draft.title?`<label>제목 (선택)<input id="sc-title" value="${esc(draft.title)}" maxlength="120" placeholder="비워두면 이름으로 표시돼요" ${disabled}></label>`:''}
        <label>${live?'내 답':'설명'} ${selected.length||!settings.types.includes('text')?'(선택)':''}
          <textarea id="sc-content" rows="3" maxlength="2000" placeholder="${live?'여기에 적어 보세요.':'작품 설명이나 링크를 입력해요'}" ${disabled}>${esc(draft.content)}</textarea>
        </label>
        ${photo||doc?`<div class="sc-upload-actions">
          ${photo?`<button type="button" id="sc-camera" ${disabled}>사진 찍기</button>`:''}
          <button type="button" id="sc-file" ${disabled}>파일 선택</button>
        </div>
        <p class="sc-help">${settings.types.filter(t=>t!=='text').map(t=>SB_TYPES[t]).join(' · ')} 최대 ${SB_MAX_FILES}개, 하나당 20MB</p>
        <input id="sc-camera-input" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden>
        <input id="sc-file-input" type="file" multiple accept="${accepts.join(',')}" hidden>`:''}
        ${selected.map((f,i)=>`<div class="sc-selected">${f.preview?`<img src="${esc(f.preview)}" alt="선택한 사진 미리보기">`:''}<span>${esc(f.name)}</span><button data-remove-file="${i}" type="button" ${disabled}>빼기</button></div>`).join('')}
        ${files.length>1?`<p class="sc-help">${files.every(f=>f.type?.startsWith('image/'))?`사진 ${files.length}장을`:`파일 ${files.length}개를`} 한 제출로 올려요.</p>`:''}
        <p class="sc-visibility">선생님에게 제출 · 다른 학생에게는 보이지 않아요.</p>
        <button class="sc-submit" type="submit" ${busy?'disabled':''}>${busy?'제출 중…':pending?'같은 제출 다시 확인':'제출하기'}</button>
        <p id="sc-message" role="status" aria-live="polite">${esc(message)}</p>
        ${pending&&!busy?'<button class="btn btn-ghost btn-sm" type="button" id="sc-reset">확인 중인 제출 취소</button>':''}
      </form></section>`;
  }
  function renderActivity(s,live) {
    const all=s.materials;
    const appLink=l=>l.kind==='aiapp'||/^\/api\/tools\/\d+\/open$/.test(l.url);
    const appFile=f=>f.purpose==='app'||/\.html?$/i.test(f.name)||f.mime==='text/html';
    const apps={links:all.links.filter(appLink),files:all.files.filter(appFile)};
    const other={links:all.links.filter(l=>!appLink(l)),files:all.files.filter(f=>!appFile(f))};
    const showAll=!!live||(!apps.links.length&&!apps.files.length&&tab==='activity');
    const items=showAll?all:tab==='materials'?other:apps;
    const rows=sbLessonResources(items,code,careerStudentId,s.id);
    if(live?.mode==='activity'&&live.workbook===true&&!workbooks.has(s.id)&&globalThis.MoaStudy&&globalThis.LessonBook){
      const work=MoaStudy.create(LessonBook.guide(s.title,s.minutes));
      if(work)workbooks.set(s.id,work);
    }
    const enabled=live?.mode==='activity'&&live.workbook===true&&workbooks.has(s.id);
    return `<section class="sc-panel sc-activity">
      ${enabled?'<div id="sc-workbook"></div>':''}
      ${rows?`<div class="sc-app-links">${rows}</div>`:enabled?'':`<p class="sc-note">${live?'선생님의 안내에 따라 활동해요.':'아직 공유된 자료가 없습니다.'}</p>`}
      ${!live&&tab==='activity'&&s.submissions.enabled?'<button class="btn btn-primary" data-sc-tab="board">활동 결과물 제출하기 →</button>':''}
    </section>`;
  }
  function render() {
    if(!onPage())return;
    if(screenLocked){$app.innerHTML=`<div class="login-wrap"><div class="card"><h1>${gateError?'학생 입장을 다시 확인해 주세요':'학생 세션을 확인하고 있어요'}</h1><p role="status">${esc(gateError?.message||'확인이 끝나면 내 제출물과 기록을 표시합니다.')}</p>${gateError?`<a class="btn btn-primary" href="${esc(sbAccountUrl(code))}">학생 계정 확인</a><button class="btn btn-soft" id="sc-session-reload">수업 다시 확인</button><a href="/app#/login">참여 코드로 다시 입장</a>`:''}</div></div>`;document.getElementById('sc-session-reload')?.addEventListener('click',()=>feed(false,true));return;}
    const s=lesson(), active=page==='today', live=active?data.course.live:null;
    const recordEnabled=sbRecordEnabled(data.course,s);
    const heading=page==='mine'?'내 제출물':page==='records'?'내 진로기록':s.title;
    const activity=live?.mode==='submit'?'결과물을 제출해요.':live?.mode==='activity'?'오늘의 활동을 시작해요.':'선생님과 칠판을 봐요.';
    const showEditor=live?live.mode==='submit':tab==='board';
    const title=live?(live.instruction||activity):heading;
    const linked=data.studentSession?.accountLinked;
    const pages=[['today','오늘 수업'],['mine','내 제출물']];
    if(linked)pages.push(['records','내 진로기록']);
    const tabs=[['activity','활동하기'],['materials','자료·활동지'],['board','제출 게시판']];
    const sessionPicker=active&&!live&&data.course.sessions.length>1;
    const body=!active?renderHistory(false,false)
      :live?.mode==='wait'?'<p class="sc-note">선생님이 활동을 열면 이 화면에 나타나요.</p>'
      :!showEditor?renderActivity(s,live)
      :live?renderForm(s,live,recordEnabled)
      :`<div class="sc-board-layout">${renderHistory(true,s.submissions.enabled)}${renderForm(s,null,recordEnabled)}</div>`;
    $app.innerHTML=`<div class="student-class sc-lesson-book">
      <header class="sc-masthead">
        <a class="sc-wordmark" href="#/board/${code}">모아허브</a>
        <nav aria-label="학생 메뉴">${pages.map(([id,name])=>`<button data-sc-page="${id}" aria-pressed="${page===id}">${name}</button>`).join('')}
          ${linked?'':`<a href="${esc(sbAccountUrl(code))}" aria-label="로그인하고 내 진로기록 보기">내 진로기록</a>`}</nav>
        <div class="sc-account">
          ${linked?`<a href="${esc(sbAccountUrl(code))}"><span class="sc-wide">내 계정·전체 진로기록</span><span class="sc-short">내 계정</span></a>`:''}
          <button id="sc-leave">${linked?'<span class="sc-wide">로그아웃하고 수업 나가기</span><span class="sc-short">로그아웃</span>':'수업 나가기'}</button>
        </div>
      </header>
      <main class="sc-main${live?' sc-focused':''}">
        ${sbClassBackHtml(code)}
        <div class="sc-context">
          <span>${esc(join.board.title)}${live?` · ${esc(s.title)}`:''}</span>
          <button id="sc-refresh" type="button" aria-label="수업 새로고침"><span class="sc-wide">수업 </span>새로고침</button>
        </div>
        <div class="sc-headline">
          <h1 aria-live="polite">${esc(title)}</h1>
          ${sessionPicker?`<select id="sc-list" aria-label="차시 선택">${sbSessionOptions(data.course.sessions,current)}</select>`:''}
        </div>
        <div id="sc-sync" role="status"></div>
        ${active&&!live?`${s.bridge?`<p class="sc-note">${esc(s.bridge)}</p>`:''}
          <nav class="sc-tabs" aria-label="수업 화면">${tabs.map(([id,name])=>`<button data-sc-tab="${id}" aria-pressed="${tab===id}">${name}</button>`).join('')}</nav>`:''}
        <div class="sc-body">${body}</div>
        ${active&&(!live||showEditor)&&s.submissions.enabled?`<p class="sc-record-note">${recordEnabled?'진로기록 저장 여부는 내 진로기록에서 확인하세요.':'이 차시는 게시판 제출만 받습니다.'}</p>`:''}
      </main>
    </div>`;
    bind();
  }
  async function feed(append=false,force=false) {
    if((feedBusy&&!force)||!onPage())return;
    const ticket=++readEpoch,selectedPage=page,selectedScope=scope,selectedLesson=current;
    const valid=()=>onPage()&&ticket===readEpoch&&page===selectedPage&&scope===selectedScope&&current===selectedLesson;
    const oldPosts=data.posts||[],oldRecords=data.careerRecords||[],oldScope=data.studentSession?.draftScope;
    const previousCourse=data.course;
    stopWatch();
    const p=new URLSearchParams();
    if(page==='today'&&!force)p.set('lesson',current);
    if(page!=='today'||scope==='mine')p.set('scope','mine');
    if(append&&data.next)p.set('before',data.next);
    feedBusy=true;screenLocked=true;gateError=null;data.posts=[];data.careerRecords=[];data.next=null;render();
    try {
      if(selectedPage==='records'){
        // Check the browser's current account before returning to cached record views.
        const context=await sbRequest('GET',`${base}/submissions?scope=mine`);
        if(!valid())return;
        updateSession(context);data={...context,posts:[],careerRecords:[],next:null};
        if(oldScope!==context.studentSession?.draftScope)p.delete('before');
        if(context.studentSession?.accountLinked){
          const next=await sbRequest('GET',`${base}/career-records?${p}`);
          if(!valid())return;
          if(next.studentSession?.draftScope!==context.studentSession?.draftScope)throw Object.assign(new Error('학생 세션이 변경되었습니다. 본인 계정으로 수업을 다시 확인하세요.'),{status:409});
          data={...data,careerRecords:append&&oldScope===context.studentSession?.draftScope?[...oldRecords,...next.records]:next.records,next:next.next};
        }
      }else{
        const next=await sbRequest('GET',`${base}/submissions?${p}`);
        if(!valid())return;
        updateSession(next);data={...next,posts:append&&oldScope===next.studentSession?.draftScope?[...oldPosts,...next.posts]:next.posts};
      }
      screenLocked=false;gateError=null;
    }catch(e){if(valid()){message=e.message;privateFailure(e);}}
    finally{
      if(valid()){
        feedBusy=false;
        if(!screenLocked){
          if(page==='records'&&!data.studentSession?.accountLinked)page='today';
          data.course=sbBookEdition(join.programTitle,data.course);
          const course=data.course;
          if(course.live||previousCourse.live)closeOverlays();
          const nextLesson=course.live?.sessionId||(previousCourse.live||!course.sessions.some(s=>s.id===current)
            ?course.activeSession:current);
          const changed=nextLesson!==current;
          if(changed)switchLesson(nextLesson);
          if(course.live)tab=course.live.mode==='submit'?'board':'activity';
          else if(previousCourse.live||changed)tab=pending?'board':'activity';
          // A refresh can reunite a student with a different lesson. Never render
          // the previous or unfiltered feed as this lesson's submissions.
          if(page==='today'&&(changed||p.get('lesson')!==current)){
            data.posts=[];data.next=null;
            if(!course.live&&tab==='board')return feed();
          }
        }
        render();scheduleWatch();
      }
    }
  }
  function move(fn) {
    if(busy||feedBusy)return;
    fn();data.posts=[];data.next=null;render();feed();
  }
  function selectFile(chosen) {
    const list=[...(chosen||[])];
    if(!list.length)return;
    let rejected=false;
    for(const next of list){
      const ext=next.name.split('.').pop().toLowerCase(),photo=['png','jpg','jpeg','webp','gif'].includes(ext),doc=['pdf','ppt','pptx','doc','docx','xls','xlsx','hwp','hwpx'].includes(ext);
      if(!next.size||next.size>20*1024*1024||(!photo&&!doc)||!lesson().submissions.types.includes(photo?'photo':'document')){rejected=true;continue;}
      if(files.length>=SB_MAX_FILES){message=`한 번에 ${SB_MAX_FILES}개까지 올릴 수 있어요. 나머지는 다음 제출로 올려주세요.`;render();return;}
      files.push(next);previews.push(photo?URL.createObjectURL(next):'');
    }
    message=rejected?'이 차시에 허용된 파일만 담았어요. 파일 하나당 최대 20MB입니다.':'';
    render();
  }
  function removeFile(index) {
    if(previews[index])URL.revokeObjectURL(previews[index]);
    files.splice(index,1);previews.splice(index,1);render();
  }
  async function openPrivateFile(button,path) {
    const ticket=readEpoch;button.disabled=true;
    try{
      const result=await sbRequest('GET',path);
      if(!onPage()||screenLocked||ticket!==readEpoch)return;
      const a=document.createElement('a');a.href=result.url;a.rel='noopener noreferrer';a.target='_blank';a.click();
    }catch(e){if(onPage()&&ticket===readEpoch){if([401,403,409].includes(e.status)){privateFailure(e);render();}else toast(e.message,true);}}
    finally{button.disabled=false;}
  }
  function bind() {
    const root=document.querySelector('.student-class');
    // A camera or file chooser can return after the class or account switched.
    const boundId=current, owner=data.studentSession?.draftScope;
    const sameDraft=()=>onPage()&&boundId===current&&owner===data.studentSession?.draftScope;
    const work=root.querySelector('#sc-workbook');
    if(work)workbooks.get(current)?.mount(work,data.course.live.phase,data.course.live.instruction);
    root.querySelector('#sc-bring-work')?.addEventListener('click',()=>{
      if(!sameDraft()||busy||pending)return;
      const value=workbooks.get(current)?.summary();
      if(!value||draft.content.trim()&&!confirm('작성 중인 답을 내 활동 기록으로 바꿀까요?'))return;
      draft.content=value.slice(0,2000);
      const field=root.querySelector('#sc-content');field.value=draft.content;field.focus();
    });
    root.querySelector('.sc-classback')?.addEventListener('click',e=>{
      if(busy||(hasWork()&&!confirm('작성 중인 내용이 사라질 수 있어요. 우리 반 목록으로 돌아갈까요?')))e.preventDefault();
    });
    for(const link of root.querySelectorAll('.sc-app-links a')){
      if(!data.course.live&&link.href.split('?')[0]==='https://aitool-green-ten.vercel.app/story-voice/'){
        link.onclick=e=>{e.preventDefault();openVoiceActivity()};
      }
    }
    root.querySelectorAll('[data-sc-tab]').forEach(b=>b.onclick=()=>{if(busy||feedBusy||data.course.live)return;tab=b.dataset.scTab;render();if(tab==='board')feed();});
    root.querySelectorAll('[data-sc-page]').forEach(b=>b.onclick=()=>move(()=>{page=b.dataset.scPage;}));
    root.querySelector('#sc-list')?.addEventListener('change',e=>{
      if(data.course.live||busy||feedBusy||!data.course.sessions.some(s=>s.id===e.target.value)){e.target.value=current;return;}
      move(()=>{switchLesson(e.target.value);if(pending)tab='board';});
    });
    root.querySelector('#sc-refresh')?.addEventListener('click',()=>{if(!busy&&!feedBusy)return feed(false,true);});
    root.querySelectorAll('[data-sc-scope]').forEach(b=>b.onclick=()=>move(()=>{scope=b.dataset.scScope;}));
    root.querySelectorAll('[data-photo]').forEach(b=>b.onclick=()=>{const p=data.posts.find(p=>String(p.id)===b.dataset.photo),a=sbAttachments(p||{}).find(x=>String(x.index)===b.dataset.index);if(a?.previewUrl)openImageLightbox(a.previewUrl);});
    root.querySelectorAll('[data-subfile]').forEach(b=>b.onclick=()=>openPrivateFile(b,`${base}/submission-file/${b.dataset.subfile}/${b.dataset.index||0}`));
    root.querySelectorAll('[data-career-retry]').forEach(b=>b.onclick=async()=>{
      if(busy||screenLocked)return;const ticket=readEpoch;busy=true;b.disabled=true;
      try{const r=await sbRequest('POST',`${base}/career-records/${b.dataset.careerRetry}/retry`,{draftScope:data.studentSession?.draftScope});if(onPage()&&!screenLocked&&ticket===readEpoch)toast(r.state==='saved'?'진로기록 저장을 확인했습니다.':'저장 연결을 확인하지 못했습니다. 제출 원본은 보관되어 있습니다.',r.state!=='saved');}
      catch(e){if(onPage()&&ticket===readEpoch){if([401,403,409].includes(e.status))privateFailure(e);else toast(e.message,true);}}
      finally{if(onPage()&&ticket===readEpoch){busy=false;if(screenLocked)render();else await feed();}}
    });
    root.querySelectorAll('[data-career-file]').forEach(b=>b.onclick=()=>openPrivateFile(b,`${base}/career-records/${b.dataset.careerFile}/file/${b.dataset.index||0}`));
    root.querySelectorAll('[data-matfile]').forEach(b=>b.onclick=()=>{
      const ticket=readEpoch;
      return openStudentFile(code,b.dataset.matfile,()=>sameDraft()&&!screenLocked&&ticket===readEpoch);
    });
    root.querySelector('#sc-more')?.addEventListener('click',()=>feed(true));
    root.querySelector('#sc-focus-compose')?.addEventListener('click',()=>{root.querySelector('#sc-compose-title')?.scrollIntoView({behavior:'smooth',block:'start'});root.querySelector('#sc-name')?.focus();});
    for(const [id,key] of [['sc-name','student_name'],['sc-title','title'],['sc-content','content']]){const el=root.querySelector('#'+id);if(el)el.oninput=e=>{if(sameDraft())draft[key]=e.target.value;};}
    root.querySelector('#sc-camera')?.addEventListener('click',()=>root.querySelector('#sc-camera-input').click());
    root.querySelector('#sc-file')?.addEventListener('click',()=>root.querySelector('#sc-file-input').click());
    for(const id of ['sc-camera-input','sc-file-input'])root.querySelector('#'+id)?.addEventListener('change',e=>{if(sameDraft()&&!pending)selectFile(e.target.files);e.target.value='';});
    root.querySelectorAll('[data-remove-file]').forEach(b=>b.onclick=()=>{if(pending)return toast('확인 중인 제출은 바꿀 수 없어요. 먼저 취소해 주세요.',true);removeFile(Number(b.dataset.removeFile));});
    root.querySelector('#sc-reset')?.addEventListener('click',()=>{if(confirm('통신 오류가 났다면 이미 제출되었을 수도 있어요. 내 제출물을 확인한 뒤 취소해 주세요. 취소할까요?')){pending=null;remember();message='새 제출로 다시 작성할 수 있습니다.';render();}});
    root.querySelector('#sc-form')?.addEventListener('submit',e=>{e.preventDefault();if(sameDraft())return send();});
    root.querySelector('#sc-leave').onclick=async()=>{
      if(busy)return;
      if(!confirm(hasWork()?'작성 중인 내용이 있습니다. 수업에서 나갈까요?':data.studentSession?.accountLinked?'로그아웃하고 수업에서 나갈까요? 공유기기의 다음 학생은 본인 계정으로 로그인해야 합니다.':'수업에서 나갈까요? 공유기기의 다음 학생은 새 제출 세션으로 입장합니다.'))return;
      stopWatch();busy=true;
      try{await sbRequest('POST',`${base}/leave`,{});discardDraft();location.hash='#/login';}
      catch(e){busy=false;toast(e.message,true);scheduleWatch();}
    };
  }
  function openVoiceActivity(){
    if(!onPage()||screenLocked||busy||pending)return;
    if(!lesson().submissions.enabled||!lesson().submissions.types.includes('document')){toast('선생님이 이 차시의 파일 제출을 열어 주세요.',true);return}
    const sid=current, owner=data.studentSession?.draftScope, dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(1000px,96vw);height:92vh;padding:12px;border:0;border-radius:14px';
    const label=document.createElement('label');label.textContent='제출할 학생 이름 ';
    const roster=join.board.roster||[],name=document.createElement(roster.length?'select':'input');
    if(roster.length){name.add(new Option('내 이름 선택',''));for(const n of roster)name.add(new Option(n,n))}
    name.maxLength=20;name.value=draft.student_name||'';label.append(name);
    const close=document.createElement('button');close.textContent='닫기';close.onclick=()=>dialog.close();
    const frame=document.createElement('iframe');frame.title='이야기 목소리 비교';frame.allow='microphone';frame.style.cssText='width:100%;height:90%;border:0';frame.src='/lessons/story-voice.html';
    dialog.append(label,close,frame);document.body.append(dialog);dialog.showModal();
    const transfer=async(source,result)=>{
      if(source!==frame.contentWindow || !dialog.open || !onPage() || screenLocked || current!==sid || owner!==data.studentSession?.draftScope)throw Error('수업에 다시 입장해 주세요.');
      const student=name.value.trim();
      if(!student || (roster.length&&!roster.includes(student)))throw Error('위에서 내 이름을 선택해 주세요.');
      const ext={'audio/webm':'webm','audio/mp4':'m4a','audio/ogg':'ogg'};
      const suffix=ext[result.student.type.split(';')[0]];
      if(!suffix||!result.student.size||!result.ai.size||Math.max(result.student.size,result.ai.size)>20*1024*1024)throw Error('녹음을 20MB 이내로 다시 만들어 주세요.');
      clearFiles();files=[new File([result.student],'내 목소리.'+suffix),new File([result.ai],'AI 목소리.mp3')];previews=['',''];
      draft={student_name:student,title:result.title||'이야기 목소리 비교',content:result.text};
      tab='board';dialog.close();await send();
    };
    voiceDialog=dialog;window.submitStoryVoice=transfer;
    dialog.addEventListener('close',()=>{if(window.submitStoryVoice===transfer)delete window.submitStoryVoice;if(voiceDialog===dialog)voiceDialog=null;dialog.remove()},{once:true});
  }
  async function send() {
    if(busy||feedBusy||screenLocked||!lesson().submissions.enabled||page!=='today')return;
    if(pending&&pending.snapshot.sessionId!==current)return;
    if(!pending&&(!draft.student_name.trim()||(!draft.content.trim()&&!files.length))){message='이름을 적고 작품 파일이나 내용·링크를 추가하세요.';render();return;}
    if(!pending){pending=submissionAttempt({...draft,sessionId:current,uploadIds:[],draftScope:data.studentSession?.draftScope});pending.fileNames=files.map(f=>f.name);remember();}
    const attempt=pending,ticket=readEpoch;
    const valid=()=>onPage()&&!screenLocked&&ticket===readEpoch&&attempt.snapshot.draftScope===data.studentSession?.draftScope;
    busy=true;message='제출 내용을 확인하고 있어요.';render();
    let acknowledged=false,paused=false;
    try {
      // 이미 올라간 장은 건너뛰고 남은 장부터 이어 올린다 — 통신이 끊겨도 처음부터 다시 올리지 않는다.
      const wanted=attempt.fileNames||[];
      if(wanted.length&&attempt.snapshot.uploadIds.length<wanted.length){
        if(files.length!==wanted.length)throw Object.assign(new Error('새로고침 전 파일은 다시 선택해야 합니다. 확인 중인 제출을 취소한 뒤 파일을 선택하세요.'),{status:400});
        for(let i=attempt.snapshot.uploadIds.length;i<files.length;i++){
          const one=files[i];
          message=wanted.length>1?`사진을 올리고 있어요 (${i+1}/${wanted.length})`:'파일을 올리고 있어요.';render();
          const sign=await sbRequest('POST',`${base}/file-sign`,{sessionId:attempt.snapshot.sessionId,name:one.name,size:one.size,draftScope:attempt.snapshot.draftScope});
          if(!valid())return;
          const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),120000);
          try{const r=await fetch(sign.uploadUrl,{method:'PUT',headers:{'Content-Type':sign.mime,'x-upsert':'false'},body:one,signal:controller.signal});if(!r.ok)throw new Error('파일 업로드에 실패했습니다. 같은 제출로 다시 시도하세요.');}finally{clearTimeout(timer);}
          if(!valid())return;attempt.snapshot.uploadIds.push(sign.uploadId);remember();
        }
      }
      const submitted = await sbRequest('POST',`${base}/posts`,attempt.snapshot);
      if(!valid())return;
      acknowledged=true;sbWrite(keys.name,draft.student_name);pending=null;remember();
      draft={student_name:draft.student_name,title:'',content:''};clearFiles();message=submitted.career?.state==='saved'?'제출과 진로기록 저장이 완료되었어요.':submitted.career?.state==='pending'?'제출은 완료되었어요. 내 진로기록에서 저장을 다시 확인해 주세요.':'제출 완료! 선생님에게 전달했어요.';scope='mine';tab='board';
    }catch(e){if(!valid())return;message=e.name==='AbortError'?'응답이 늦어지고 있어요. 같은 제출 다시 확인을 눌러주세요.':e.message;if(e.status===400){pending=null;remember();}if(e.status===423)paused=true;if([401,403,409].includes(e.status))privateFailure(e);}
    finally{if(onPage()&&ticket===readEpoch){busy=false;render();}}
    if(paused&&valid())await feed(false,true);
    else if(acknowledged&&valid())await feed();
  }
  if(document.visibilityState==='hidden')suspend();
  else if(!data.course.live&&tab==='board')await feed();
  else {data.posts=[];data.next=null;render();scheduleWatch();}
}
function sbLessonTitle(session,index) {
  const title=String(session.title||'').replace(/^\s*\d+\s*차시\s*(?:[·:.\-]\s*)?/,'');
  return `${index+1}차시 · ${title||'수업'}`;
}
async function loadSubmissionSettings(el,boardId) {
  let data,busy=false,schools=[],schoolError='',selected='',drafts=[],activeSession='';
  try{data=await sbRequest('GET',`/api/boards/${boardId}/submission-settings`);}catch(e){el.textContent=e.message;return;}
  if(data.careerAvailable){try{schools=(await sbRequest('GET','/api/student-accounts/schools')).schools||[];}catch(e){schoolError=e.message;}}
  const message=text=>{el.querySelector('#sbt-message').textContent=text;};
  const dirty=()=>message('저장 전 변경사항이 있습니다.');
  const capture=()=>{
    const draft=drafts.find(s=>s.id===selected),enabled=el.querySelector('#sbt-enabled');
    if(!draft||!enabled)return;
    draft.submissions={enabled:enabled.checked,types:Object.keys(SB_TYPES).filter(k=>el.querySelector(`[data-sbt-type="${k}"]`).checked),sharing:'teacher'};
  };
  const today=()=>{
    const i=data.config.sessions.findIndex(s=>s.id===activeSession);
    el.querySelector('#sbt-today').textContent=i<0?'차시를 선택하세요':sbLessonTitle(data.config.sessions[i],i);
  };
  const drawLesson=()=>{
    const c=data.config,i=c.sessions.findIndex(s=>s.id===selected),s=c.sessions[i];
    const pane=el.querySelector('#sbt-lesson-panel');
    if(!s){pane.innerHTML='<p class="small muted">운영 구성을 적용하면 차시를 설정할 수 있습니다.</p>';return;}
    const setting=drafts[i].submissions;
    pane.innerHTML=`<div class="sbt-lesson-heading"><h3>${esc(sbLessonTitle(s,i))}</h3><button type="button" class="btn btn-soft btn-sm" id="sbt-use-today" ${selected===activeSession?'disabled':''}>${selected===activeSession?'오늘 수업으로 선택됨':'오늘 수업으로 선택'}</button></div>
      <label class="sbt-toggle"><input type="checkbox" id="sbt-enabled" ${setting.enabled?'checked':''}><span><strong>학생 제출 받기</strong><small>끄면 이 차시의 새 제출을 받지 않습니다.</small></span></label>
      <fieldset class="sbt-types"><legend>받을 수 있는 형식</legend>${Object.entries(SB_TYPES).map(([k,n])=>`<label><input type="checkbox" data-sbt-type="${k}" ${setting.types.includes(k)?'checked':''}>${n}</label>`).join('')}</fieldset>
      <p class="small muted sbt-privacy">학생 제출물은 선생님과 제출한 학생만 볼 수 있습니다.</p>`;
    pane.querySelectorAll('input,select').forEach(input=>input.onchange=dirty);
    el.querySelector('#sbt-use-today').onclick=()=>{capture();activeSession=selected;today();drawLesson();dirty();};
  };
  const draw=()=>{
    const c=data.config;
    drafts=c.sessions.map(s=>({id:s.id,submissions:{...s.submissions,types:[...s.submissions.types]}}));
    activeSession=c.activeSession;
    if(!c.sessions.some(s=>s.id===selected))selected=c.activeSession||c.sessions[0]?.id||'';
    const gated=!!c.career?.schoolId;
    el.innerHTML=`<h2>학생 제출 설정</h2><p class="small muted">차시를 골라 제출 방법을 설정하세요.</p>
      ${gated?'<p class="sbt-gate">이 수업은 학교가 연결돼 있어 <b>학생 계정 로그인</b>이 필요합니다 — 참여 코드만으로는 학생이 들어오지 못합니다. 코드만으로 입장시키려면 아래 <b>학생 계정·진로기록</b>에서 <b>학생 계정 연결 해제</b>를 누르세요.</p>':''}
      <div class="sbt-today"><span>오늘 수업</span><strong id="sbt-today"></strong></div>
      <label class="sbt-field sbt-picker">설정할 차시<select id="sbt-lesson">${c.sessions.map((s,i)=>`<option value="${esc(s.id)}" ${s.id===selected?'selected':''}>${esc(sbLessonTitle(s,i))}</option>`).join('')}</select></label>
      <section class="sbt-lesson-panel" id="sbt-lesson-panel" aria-label="선택한 차시의 제출 설정"></section>
      <details class="sbt-advanced"><summary>운영 구성·자료 공유</summary><div class="sc-teacher-variant"><label>운영 구성<select id="sbt-variant"><option value="${esc(c.variantId)}">${esc(c.name)} · ${c.sessions.length}차시 (현재)</option>${data.variants.filter(v=>v.id!==c.variantId).map(v=>`<option value="${esc(v.id)}">${esc(v.name)} · ${v.count}차시</option>`).join('')}</select></label><button class="btn btn-soft" id="sbt-apply">구성 적용</button></div><label class="sc-share-consent"><input type="checkbox" id="sbt-share"> 전체 차시의 학생 웹앱·활동지를 함께 공유</label><p class="small muted">차시별 자료는 아래 수업자료에서 선택할 수 있습니다.</p></details>
      <details class="sbt-advanced" ${gated?'open':''}><summary>학생 계정·진로기록 · ${gated?'학생 로그인 필요':'참여 코드만으로 입장'}</summary>${sbCareerSettingsHtml(c,data.careerAvailable===true,schools,schoolError)}<button class="btn btn-soft" id="sbt-records">이 수업의 진로기록 확인</button></details>
      <div class="sbt-actions"><button class="btn btn-primary" id="sbt-save">제출 설정 저장</button><p id="sbt-message" role="status" aria-live="polite"></p></div>`;
    today();drawLesson();
    el.querySelector('#sbt-lesson').onchange=e=>{capture();selected=e.target.value;drawLesson();};
    el.querySelectorAll('#sbt-share,#sbt-career,#sbt-school').forEach(input=>input.onchange=dirty);
    el.querySelector('#sbt-records').onclick=async()=>{const button=el.querySelector('#sbt-records');button.disabled=true;try{const result=await sbRequest('GET',`/api/boards/${boardId}/career-records`);const modal=openModal(`<h3>이 수업의 진로기록</h3><p>최근 200건의 제출 원본과 실제 저장 결과입니다. 교사 확인 여부와 저장 성공은 별개입니다.</p>${result.records.map(r=>`<section class="ce-preview"><h4>${esc(r.studentName)} · ${esc(r.record.artifact)}</h4><p>${esc(r.record.raw_data.submission.session_title)}</p><p>${esc(r.record.process)}</p><span>${sbCareerLabel(r.state)}</span>${r.recordId?`<p class="small muted">저장 번호 ${esc(r.recordId)}</p>`:''}<details><summary>제출한 글 보기</summary><p class="sc-original-text">${esc(r.record.raw_data.submission.content||'글 설명 없음')}</p></details></section>`).join('')||'<p>진로기록으로 제출한 활동이 없습니다.</p>'}<div class="m-actions"><button class="btn btn-primary" id="sbt-records-close">닫기</button></div>`);modal.querySelector('#sbt-records-close').onclick=()=>modal.remove();}catch(e){toast(e.message,true);}finally{button.disabled=false;}};
    el.querySelector('#sbt-save').onclick=()=>save(false);el.querySelector('#sbt-apply').onclick=()=>save(true);
    // 학교 연결 해제는 되돌릴 수 없고(같은 학교로 다시 연결은 가능) 수업이 코드만으로 열리므로 한 번 더 묻는다.
    const disconnectBtn=el.querySelector('#sbt-disconnect');
    if(disconnectBtn)disconnectBtn.onclick=()=>{
      if(!confirm('학생 계정 로그인을 해제할까요?\n참여 코드만 알면 누구나 이 수업에 제출할 수 있게 됩니다.\n이미 저장된 진로기록과 제출물은 그대로 남습니다.'))return;
      save(false,{disconnect:true});
    };
  };
  async function save(changeVariant,{disconnect=false}={}){
    if(busy)return;
    capture();
    const c=data.config,variantId=changeVariant?el.querySelector('#sbt-variant').value:c.variantId;
    if(changeVariant&&variantId===c.variantId)return;
    if(changeVariant&&!confirm('새 운영 구성을 적용할까요? 기존 제출물은 해당 차시 이름으로 보관됩니다.'))return;
    const sessions=drafts;
    const invalid=sessions.find(s=>!s.submissions.types.length);
    if(!changeVariant&&invalid){selected=invalid.id;el.querySelector('#sbt-lesson').value=selected;drawLesson();message('이 차시의 제출 형식을 하나 이상 선택하세요.');el.querySelector('[data-sbt-type]').focus();return;}
    const shareStudentMaterials=el.querySelector('#sbt-share').checked;
    const careerEnabled=disconnect?false:el.querySelector('#sbt-career').checked;
    const selectedSchool=el.querySelector('#sbt-school').value||c.career?.schoolId||null;
    if(careerEnabled&&(!selectedSchool||!data.careerAvailable||schoolError)){message(schoolError||'학생 계정 연결 상태와 담당 학교를 확인하세요.');return;}
    const career=disconnect?{enabled:false,schoolId:null,disconnect:true}:{enabled:careerEnabled,schoolId:careerEnabled?selectedSchool:null};
    busy=true;const controls=[...el.querySelectorAll('button,input,select')].map(node=>({node,disabled:node.disabled}));controls.forEach(({node})=>node.disabled=true);message('설정을 저장하고 있습니다…');
    try{
      const r=await sbRequest('PUT',`/api/boards/${boardId}/submission-settings`,{revision:c.revision,variantId,sessions,activeSession,shareStudentMaterials,career});
      data.config=r.config;draw();message('설정이 저장되었습니다.');
      if(shareStudentMaterials){const card=document.getElementById('share-card');if(card)loadShareCard(card,boardId);}
    }catch(e){message(e.message);}finally{busy=false;controls.forEach(({node,disabled})=>node.disabled=disabled);}
  }
  draw();
}
