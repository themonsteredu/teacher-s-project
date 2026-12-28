'use strict';
globalThis.studentPaper = (g,u) => {
  const esc = value=>String(value??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const title = g.name==='인공지능이해'?'인공지능 이해':g.name;
  const draw = (...labels)=>'<div class="pg-draw">'+labels.map(x=>'<div>'+esc(x)+'</div>').join('')+'</div>';
  const lines = (...labels)=>'<div class="pg-lines">'+labels.map(x=>'<div>'+esc(x)+'</div>').join('')+'</div>';
  const select = (...labels)=>'<div class="pg-options">'+labels.map(x=>'<div>'+esc(x)+'</div>').join('')+'</div>';
  function grid(headers,rows,widths=[]) {
    return '<table><colgroup>'+headers.map((_,i)=>'<col'+(widths[i]?' style="width:'+widths[i]+'%"':'')+'>').join('')+
      '</colgroup><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+
      rows.map(row=>'<tr>'+headers.map((_,i)=>'<td>'+esc(i===0?row:'')+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  }
  const section = (weight,html,prompt)=>({weight,html,prompt});
  const box = (weight,...labels)=>section(weight,draw(...labels));
  const ruled = (...labels)=>section(.54*labels.length,lines(...labels));
  const pick = (...labels)=>section(.38,select(...labels));
  const tally = (first,marks,unit,items)=>section(1.8,grid([first,marks,unit],items,[24,54,22]));
  function layout(){
    switch(title){
      case '반가워, 인공지능!': return [
        box(1,'소라의 우산'),pick('오늘 비가 올까?', '지금 몇 시야?'),box(1.45,'집을 나서는 소라')];
      case '인공지능이 배우는 자료': return [
        box(1.25,'빨간 사과','초록 사과','빨간 공'),
        section(.36,select('첫째 그림','둘째 그림','셋째 그림'),'로봇에게 ‘사과’라고 알려 줄 그림을 모두 골라 아래에 동그라미를 쳐요.'),
        box(1.2,'또 다른 사과')];
      case '그림으로 소개하는 나의 하루': return [
        box(.85,'아침에 한 일','저녁에 한 일'),box(1.8,'내가 들려주고 싶은 장면'),pick('아침에','저녁에')];
      case '기억에 남는 하루를 그려요': return [
        box(1.5,'나의 놀이'),section(1,grid(['놀이','친구 한 명에 점 하나'],['공놀이','그림 그리기'],[28,72])),
        box(.7,'공놀이를 그린 친구 수','그림 그리기를 그린 친구 수')];
      case '나의 그림일기를 소개해요': return [
        box(2,'기억에 남는 장면'),ruled('제목'),ruled('그때 나는','')];
      case '인공지능 이해': return [
        pick('가  스위치를 눌렀어요.','나  “불 켜 줘.”라고 했어요.'),ruled('내가 고른 방','그렇게 고른 까닭'),
        ruled('나의 부탁','스피커가 할 일')];
      case '소리로 소통하는 나와 AI': return [
        pick('오늘 우리 같이 놀자.'),ruled('첫 번째 읽기','두 번째 읽기'),pick('‘같이’ 뒤에서 쉬었어.','기계가 읽었을 거야.')];
      case '자연을 관찰하는 AI의 눈': return [
        section(1,grid(['우리 몸','같은 일을 하는 기기'],['눈','귀'],[30,70])),
        box(1.55,'잎의 모습과 두 가지 특징'),ruled('손으로 만져서 안 말')];
      case '데이터가 뭐예요?': return [
        section(.8,'<div class="pg-cards">'+['사과','포도','바나나','바나나','사과','포도','사과','바나나','포도','바나나','사과','바나나','포도','사과','바나나'].map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>',
          '과일 주문 카드 15장이에요. 왼쪽 위에서부터 한 줄씩 차례로 읽어요.'),
        tally('과일','주문 한 장에 금 하나','개수',['사과','바나나','포도']),
        ruled('세 가지를 모두 더한 수')];
      case '나만의 AI 만들기': return [
        box(1.35,'연필 세 자루','지우개 세 개'),box(.65,'남은 연필의 이름표','남은 지우개의 이름표'),
        ruled('로봇이 틀린 물건','바르게 고친 이름')];
      case '착한 AI, 바르게 쓰기': return [
        pick('함께 찍기','앱에 올리기'),ruled('친구에게 물어볼 말',''),box(1.4,'나의 대답','대신 쓸 그림')];
      case 'AI와 함께하는 우리 하루': return [
        box(.65,'누가','언제','찾던 것'),section(1.75,'<div class="pg-caption">도우미 이름</div>'+draw('보여 줄 것','도우미가 해 줄 일')),
        box(1,'도우미의 말풍선')];
      case '생활 속의 인공지능 알아보기': return [
        section(1.15,draw('집','학교'),'두 칸에 집과 학교를 하나씩 그려요.'),
        section(.84,draw('집에서 쓰는 물건','학교에서 쓰는 물건')),box(1,'내가 고른 물건이 하는 일')];
      case '인공지능이 할 수 있는 일': return [
        box(1.4,'눈으로 보는 것','귀로 듣는 것'),ruled('이상한 점','새 이름표'),ruled('누구에게','물어볼 말')];
      case '나를 도와주는 스마트 AI': return [
        pick('10분 뒤에 빌린 책 돌려주기'),ruled('내가 시계에 할 말',''),ruled('다르게 들은 부분','고쳐서 말하기')];
      case '인공지능이 이해하는 데이터': return [
        box(1,'1번','2번','3번','4번'),box(.8,'빨강','파랑'),
        section(1.25,draw('동그라미','네모')+'<div class="pg-caption">1번의 짝이　　　　 번에서　　　　 번으로 바뀌었어요.</div>')];
      case '데이터로 소개해요': return [
        pick('퍼즐','공놀이','그림','공놀이','퍼즐','공놀이'),
        tally('놀이','한 사람에 동그라미 하나','사람 수',['공놀이','그림','퍼즐']),
        ruled('여섯 친구 중','')];
      case '우리 학교 자연물 모으기': return [
        pick('1  잎','2  도토리','3  잎','4  솔방울','5  도토리'),
        pick('5  도토리','6  도토리','7  잎','8  솔방울','9  잎'),
        tally('종류','남은 번호','개수',['잎','도토리','솔방울'])];
      case '우리 표를 그래프로': return [
        section(.54,lines('그래프 제목'),'잎 4개, 도토리 3개, 솔방울 2개를 그래프로 만들어요. 제목에 ‘화단에서 찾은 자연물’이라고 써요.'),
        section(1.65,'<div class="pg-graph">'+['잎','도토리','솔방울'].map(x=>'<div><strong>'+x+'</strong>'+ '<span></span>'.repeat(5)+'</div>').join('')+'</div>','왼쪽 첫 칸부터 한 개에 한 칸씩 칠해요. 칠한 칸을 모두 세어 9칸이 되는지 확인해요.'),
        ruled('남는 칸의 수','비교한 결과')];
      case '교실 물건 캐릭터 만들기': return [
        box(1,'물건의 모양','하는 일'),section(1.6,draw('내 주인공')+'<div class="pg-caption">주인공 이름</div>'),box(.9,'소원을 담은 말풍선')];
      case '이어질 이야기를 그림으로': return [
        section(1.35,draw('첫 장면'),'첫 칸에 책상 위 필통 쏙이와 책상 끝으로 구르는 연필을 그려요. 연필이 가는 쪽에 화살표를 그려요.'),
        box(1.35,'이어질 장면'),ruled('주인공이 할 말','바뀐 점')];
      case '나만의 그림책 만들기': return [
        box(.6,'처음','가운데','끝'),
        section(1.8,'<div class="pg-caption">책 이름</div>'+draw('첫 장','둘째 장','셋째 장')+draw('첫 문장','둘째 문장','셋째 문장'),'세 칸에 차례로 장면을 하나씩 그려요. 그림마다 짧은 글을 붙이고 내가 지은 책 이름을 써요.'),
        ruled('고친 곳','고친 까닭')];
      case '초록탐험대 생태 역할극': return [
        pick('여기 종이랑 낙엽을 다 주워야지.','잠깐! 이 잎은 내 지붕이야.'),
        ruled('내 목소리','다른 목소리'),ruled('고른 목소리','들어 보니','')];
      case '우리 역할극에 어울리는 음악': return [
        box(1.1,'달팽이의 표정'),ruled('빠를 때','느릴 때'),ruled('고른 빠르기','어울리는 까닭')];
      case '과일을 알아보는 AI': return [
        ruled('같은 점','다른 점','내 예상과 까닭'),section(1,grid(['과일','로봇이 말한 이름'],['노란 사과','노란 바나나'],[32,68])),
        section(1.75,draw('더 보여 줄 사진')+'<div class="pg-caption">과일 이름</div><div class="pg-caption">고른 까닭</div>')];
      case '학용품을 알아보는 AI': return [
        section(1.5,draw('세로로 놓은 연필','가로로 놓은 연필')+'<div class="pg-predict"><span>내 예상</span><span>내 예상</span></div>'),
        box(.75,'바꾼 것','그대로 둔 것 하나','그대로 둔 것 둘'),box(1.35,'방향과 로봇의 답','다음에 시험할 방향')];
      case '삼국과 가야에 대한 궁금증 발견하기': return [
        box(1.45,'항아리의 생김새'),pick('입구가 좁다','몸통이 둥글다','쌀을 담았다'),
        ruled('조사할 질문','단서를 찾을 곳','고른 까닭')];
      case '우리 질문 조사와 유물 설명 검증': return [
        pick('카드 가　고구려 토기 항아리, 물건을 담는 그릇'),pick('이 항아리에는 쌀만 담았다.'),
        ruled('새 안내문','','출처','더 조사할 질문')];
      case '우리 모둠의 유물 자료 모으기': return [
        pick('쪽지 가','쪽지 나','쪽지 다'),section(1.15,grid(['유물 이름','쓰임','출처'],['',''])),
        ruled('보충할 곳','가르칠 내용','선택한 까닭')];
      case '우리 기준으로 나누고 모둠 로봇 만들기': return [
        pick('가  신라 금관','나  가야 갑옷','다  고구려 항아리'),
        section(1.3,draw('꾸미기','보호하기','담기')+'<div class="pg-caption">재료가 같은 두 카드의 쓰임 비교</div>'),
        ruled('맞지 않는 카드','고친 설명','')];
      case '이름을 잃어버린 박물관': return [
        ruled('금속인 후보'),section(1.25,grid(['전시 번호','유물 이름','선택한 단서'],['1번','2번'],[18,32,50])),
        ruled('두 후보','구별할 질문','')];
      case '우리 반 역사 OX 퀴즈': return [
        pick('신라 금관','백제 귀걸이','가야 갑옷','고구려 항아리'),
        section(1.2,grid(['문장 번호','O 또는 X','판단에 쓴 낱말'],['1번','2번'],[22,22,56])),
        ruled('고친 문장','','다음에 확인할 방법')];
      default: return [box(1,'관찰한 것'),box(1,'활동 기록'),ruled('알아낸 점','')];
    }
  }
  const work = layout().map(({weight,html,prompt},i)=>
    '<section class="pg-task" style="flex-grow:'+weight+'"><p><b>'+(i+1)+'</b><span>'+esc(prompt||u.sheet[i])+'</span></p><div class="pg-fill">'+html+'</div></section>').join('');
  return '<article class="pf-page pf-general">'+
    '<div class="pg-meta"><strong>모아허브</strong><span>'+esc(u.subject)+'</span><span>'+esc(u.course)+'　'+esc(u.number)+'차시</span></div>'+
    '<div class="pg-head"><h1>'+esc(title)+'</h1><span><i></i>반　이름<i></i></span></div>'+
    '<p class="pg-story">'+esc(u.story)+'</p>'+work+
    '<div class="pg-foot"><b>스스로 확인해요</b><span>세 가지 활동을 마쳤나요?</span><span>내 생각을 친구에게 들려줄 수 있나요?</span></div></article>';
};

(() => {
  const safe = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
  const row = (label, text) => '<div class="pt-row"><dt>' + safe(label) +
    '</dt><dd>' + safe(text) + '</dd></div>';
  const practiceGroups = new Map([
    ['기억에 남는 하루를 그려요', '모둠'], ['데이터로 소개해요', '모둠'], ['그래프 탐정', '짝'],
    ['우리 모둠의 유물 자료 모으기', '모둠'], ['우리 기준으로 나누고 모둠 로봇 만들기', '모둠'],
    ['초록탐험대 생태 역할극', '짝'], ['우리 역할극에 어울리는 음악', '짝']
  ]);

  globalThis.teacherPaper = (g, u) => {
    const total = g.steps.reduce((sum, s) => sum + (Number(s.minutes) || 0), 0);
    const inquiry = /[?？]/.test(u.story) ? '' : g.steps[0].prompt;
    const stages = [
      ['도입', '전체', safe(u.story) + (inquiry ? '<b class="pt-question">' + safe(inquiry) + '</b>' : '')],
      ['개념 탐색', '전체', safe(u.concept) + '<p><b>예시</b> ' + safe(u.example) + '</p>'],
      ['실습', practiceGroups.get(g.name) || '개별', safe(u.practice)],
      ['협력 활동', '짝', safe(u.pair)],
      ['마무리', '개별', safe(u.check)]
    ];
    const flow = stages.map(([stage, group, body], i) =>
      '<tr><th scope="row">' + stage + '<span>' + safe(g.steps[i].minutes) + '분 · ' + group +
      '</span></th><td>' + body + '</td></tr>').join('');
    const criteria = ['지식·이해', '과정·기능', '가치·태도'].map((label, i) => row(label, u.assess[i])).join('');
    return `<article class="pf-page pf-teacher">
      <header>
        <div class="pt-meta"><b>${safe(u.course)}</b><span>교사용 수업 지도안</span></div>
        <h1><span>${safe(u.number)}차시</span> ${safe(g.name)}</h1>
      </header>
      <dl class="pt-goals">
        ${row('연계 예시', [u.subject, u.standard].filter(Boolean).join('  '))}
        ${row('교과 목표', u.goal)}
        ${row('디지털 역량', u.digital)}
        ${row('준비물', g.materials)}
      </dl>
      <section class="pt-flow">
        <h2>교수·학습 활동 <span>총 ${safe(total)}분</span></h2>
        <table aria-label="단계별 수업 진행"><tbody>${flow}</tbody></table>
      </section>
      <dl class="pt-guidance">
        ${row('정리 문항 해설', u.answer)}
        ${row('학습 지원', u.support)}
        ${row('심화 활동', u.extend)}
      </dl>
      <section class="pt-assessment">
        <h2>관찰 평가</h2>
        <dl>${criteria}</dl>
      </section>
    </article>`;
  };
})();

(() => {
  const graphSheet = "<article class=\"pf-page pf-graph\" lang=\"ko\" aria-label=\"그래프 탐정 학생 활동지\">\n  <div class=\"pg-top\">\n    <div class=\"pg-meta\"><span>초등 2학년 · 인공지능 융합수업 · 5차시</span><b>모아허브</b></div>\n    <div class=\"pg-head\">\n      <h1>그래프 탐정</h1>\n      <div class=\"pg-name\"><span class=\"pg-class\"></span>반 <span>이름</span><span class=\"pg-student\"></span></div>\n    </div>\n  </div>\n\n  <div class=\"pg-part\">\n    <div class=\"pg-row\"><h2><b>1</b>잘못 옮긴 수를 찾아요</h2><p>과일 이름을 맞춰 보고 틀린 수에 ×표를 한 뒤 고쳐 써요.</p></div>\n    <table class=\"pg-old\" aria-label=\"지난 표와 옮긴 표를 비교하고 고친 표에 쓰기\">\n      <tbody>\n        <tr><th scope=\"row\">지난 표</th><td>사과 5개</td><td>바나나 6개</td><td>포도 4개</td></tr>\n        <tr><th scope=\"row\">옮긴 표</th><td>사과 5개</td><td>포도 6개</td><td>바나나 4개</td></tr>\n        <tr><th scope=\"row\">고친 표</th><td>사과 <span></span>개</td><td>포도 <span></span>개</td><td>바나나 <span></span>개</td></tr>\n      </tbody>\n    </table>\n  </div>\n\n  <div class=\"pg-part\">\n    <div class=\"pg-row\"><h2><b>2</b>짝과 새 주문을 모아요</h2><p>둘 중 한 사람의 주문 쪽지 9장만 오려 섞어요.</p></div>\n    <p>한 명이 한 장씩 읽으면 짝이 금을 하나씩 그어요. <b>5장</b>을 읽고 역할을 바꿔 같은 표에 이어서 써요.</p>\n    <p>금을 세어 수를 써요. 그 수만큼 <b>왼쪽 첫 칸부터</b> 한 칸에 <b>○</b>를 하나씩 그려요.</p>\n    <table class=\"pg-grid\" aria-label=\"새 과일 주문 표와 여섯 칸 그래프\">\n      <colgroup><col style=\"width:22mm\"><col style=\"width:45mm\"><col style=\"width:17mm\"><col span=\"6\"></colgroup>\n      <thead><tr><th scope=\"col\">과일</th><th scope=\"col\">금 긋기</th><th scope=\"col\">수</th><th colspan=\"6\" scope=\"colgroup\">주문 그래프　·　○ 한 개는 주문 한 장</th></tr></thead>\n      <tbody>\n        <tr><th scope=\"row\">사과</th><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>\n        <tr><th scope=\"row\">포도</th><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>\n        <tr><th scope=\"row\">바나나</th><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>\n      </tbody>\n    </table>\n  </div>\n\n  <div class=\"pg-part\">\n    <div class=\"pg-row\"><h2><b>3</b>네 자리 문제 번호를 만들어요</h2><p>과일별 주문 수와 질문 번호를 차례로 써요.</p></div>\n    <div class=\"pg-choices\">\n      <span><b>1</b> 가장 많은 과일은?</span>\n      <span><b>2</b> 가장 적은 과일은?</span>\n      <span><b>3</b> 사과와 포도는 몇 개 차이일까요?</span>\n    </div>\n    <div class=\"pg-exchange\">\n      <div class=\"pg-code\" aria-label=\"네 자리 문제 번호\">\n        <span>사과<i></i></span><span>포도<i></i></span><span>바나나<i></i></span><span>질문 번호<i></i></span>\n      </div>\n      <div class=\"pg-solve\"><p>짝에게 번호를 보여 주고 답을 들어요.</p><div><b>짝의 답</b><span></span></div></div>\n    </div>\n  </div>\n\n  <div class=\"pg-part pg-reflect\">\n    <h2><b>4</b>새 가게는 사과 4개, 포도 4개, 바나나 2개를 팔았어요.</h2>\n    <div>가장 많이 팔린 과일을 모두 써요.　</div><div>그래프로 보니 무엇이 편했나요?　</div>\n  </div>\n\n  <div class=\"pg-slips\">\n    <div class=\"pg-row\"><b>오려 쓰는 주문 쪽지</b><span>점선을 따라 오려요.</span></div>\n    <div class=\"pg-cut\">\n      <span>바나나</span><span>사과</span><span>바나나</span>\n      <span>포도</span><span>바나나</span><span>사과</span>\n      <span>사과</span><span>포도</span><span>바나나</span>\n    </div>\n  </div>\n</article>\n";
  function render(g,kind){
    const u=MoaStudy.find(g);
    if(!u)return '';
    if(kind==='guide')return teacherPaper(g,u);
    if(kind==='sheet')return g.graph ? graphSheet : studentPaper(g,u);
    return '';
  }
  function print(g,kind){
    const html=render(g,kind);
    if(!html)return;
    document.querySelector('.pf-job')?.remove();
    const job=document.createElement('div');
    job.className='pf-job';
    job.innerHTML=html;
    document.body.append(job);
    // Never print a teacher view, class roster or answer key behind a pupil worksheet.
    document.body.classList.add('pf-print');
    addEventListener('afterprint',()=>{job.remove();document.body.classList.remove('pf-print');},{once:true});
    window.print();
  }
  globalThis.MoaPaper={render,print};
})();
