'use strict';
// The order and last digit follow the original grade 2 peer activity.
// The code represents the table and a question, never a student or classroom.
(function(root){
  const names=['사과','포도','바나나'];
  const prompts=['가장 많은 과일은 무엇인가요?','가장 적은 과일은 무엇인가요?','사과와 포도는 몇 개 차이 나나요?','개수가 같은 두 과일은 무엇인가요?'];
  function question(code) {
    if(typeof code!=='string'||!/^[1-6]{3}[1-4]$/.test(code))return null;
    const v=code.slice(0,3).split('').map(Number),k=Number(code[3])-1;
    let options=names,answer,reason;
    if(k<=1){
      const n=(k?Math.min:Math.max)(...v);
      if(v.filter(x=>x===n).length!==1)return null;
      answer=v.indexOf(n);
      reason=`${names[answer]} 줄이 ${n}칸으로 가장 ${k?'짧아요':'길어요'}.`;
    }else if(k===2){
      answer=Math.abs(v[0]-v[1]);
      options=Array.from({length:6},(_,i)=>i+'개');
      reason=`사과 ${v[0]}개와 포도 ${v[1]}개를 하나씩 짝지으면 ${answer}개가 남아요.`;
    }else{
      if(new Set(v).size!==2)return null;
      options=['사과와 포도','포도와 바나나','사과와 바나나'];
      answer=v[0]===v[1]?0:v[1]===v[2]?1:2;
      reason=`${options[answer]}의 줄은 모두 ${answer===1?v[1]:v[0]}칸이에요.`;
    }
    return {v,options,answer,reason,prompt:prompts[k]};
  }
  function deck(random=Math.random){
    const sets=[[2,4,3],[5,2,2],[3,1,5],[4,4,1],[2,3,4],[1,2,6]];
    const cards=sets[Math.floor(random()*sets.length)].flatMap((n,i)=>Array(n).fill(i));
    for(let i=cards.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [cards[i],cards[j]]=[cards[j],cards[i]];
    }
    return cards;
  }
  const counts=list=>names.map((_,i)=>list.filter(v=>v===i).length);
  const equal=(v,w)=>v.length===w.length&&v.every((x,i)=>x===w[i]);
  const marks=()=>[0,0,0];
  function fresh(random){
    return {wrong:[false,false,false],fixed:false,reading:marks(),learned:false,orders:deck(random),
      taken:[],record:['','',''],charted:marks(),tableOK:false,verified:false,shared:'',peer:'',solved:'',choice:-1,
      exit:false,finished:false,writing:'',flash:'',good:false};
  }
  function act(s,id,value){
    s.good=false;s.flash='';
    const place=Number(value);
    const say=(msg,ok=false)=>{s.flash=msg;s.good=ok;};
    switch(id){
      case 'suspect': if(!s.fixed)s.wrong[place]=!s.wrong[place];break;
      case 'compare':
        if(equal(s.wrong,[false,true,true])){
          s.fixed=true;say('찾았어요. 포도는 4개, 바나나는 6개예요. 이름을 따라가며 자리를 고쳐 봤어요.',true);
        }else say(s.wrong[0]?'사과는 두 곳 모두 5개예요. 바뀐 두 이름을 다시 찾아보세요.':'지난 표의 바나나와 포도를 하나씩 짚어 보세요. 두 가지를 골라요.');
        break;
      case 'mark':{
        const [key,row,n]=value.split(':');
        if(!['reading','charted'].includes(key))return;
        s[key][row]=s[key][row]===Number(n)?Number(n)-1:Number(n);
        if(key==='reading')s.learned=false;
        else{s.verified=false;s.shared='';}break;
      }
      case 'clear-example': s.reading=marks();s.learned=false;break;
      case 'check-example':{
        const v=[3,1,2],i=s.reading.findIndex((n,j)=>n!==v[j]);
        if(i<0){s.learned=true;say('여섯 장을 다 옮겼어요. 가장 긴 사과 줄과 가장 짧은 포도 줄이 한눈에 보이지요?',true);}
        else say(`${names[i]} 줄에 동그라미가 ${s.reading[i]}개예요. 표에는 ${v[i]}개예요. 마지막 칸을 다시 눌러요.`);
        break;
      }
      case 'take':
        if(s.taken.length===s.orders.length)break;
        if(s.orders[s.taken.length]!==place){say('주문표의 과일 이름을 다시 읽어 보세요. 아직 기록하지 않았어요.');break;}
        s.taken.push(place);
        if(s.taken.length===5)say('이제 주문을 읽는 사람과 기록하는 사람이 역할을 바꿔요.',true);
        if(s.taken.length===9)say('주문 9장을 모았어요. 각 줄의 빗금을 세어 표를 완성해요.',true);
        break;
      case 'undo':
        s.taken.pop(); s.record=['','',''];s.tableOK=s.verified=false;s.charted=marks();s.shared='';break;
      case 'record':{
        if(s.taken.length!==9)break;
        const v=counts(s.taken),i=v.findIndex((n,j)=>String(n)!==s.record[j]);
        if(i>=0){say(`${names[i]} 줄의 빗금을 하나씩 짚으며 다시 세어 보세요.`);break;}
        s.tableOK=true;say('세 수의 합이 9예요. 이제 아래 빈칸에 동그라미로 표시해요.',true);break;
      }
      case 'chart':{
        if(!s.tableOK)break;
        const v=counts(s.taken),i=s.charted.findIndex((n,j)=>n!==v[j]);
        if(i>=0)say(`${names[i]} 줄이 표보다 ${Math.abs(s.charted[i]-v[i])}칸 ${s.charted[i]>v[i]?'길어요':'짧아요'}. 끝 칸을 고쳐 보세요.`);
        else{s.verified=true;say('표와 그래프가 꼭 맞아요. 다음 활동에서 이 주문으로 짝에게 문제를 내세요.',true);}
        break;
      }
      case 'make':{
        const code=(s.verified?s.charted:[5,4,6]).join('')+value;
        s.shared=question(code)?code:'';
        if(!s.shared)say(place===4?'같은 수인 과일이 딱 두 종류일 때만 낼 수 있어요. 다른 질문을 골라요.':'답이 두 가지예요. 한 가지로 정해지는 질문을 골라요.');
        else say('짝에게 문제 번호를 알려 주세요. 짝이 알려 준 번호도 넣어 보세요.',true);
        break;
      }
      case 'self':s.peer=s.shared;break;
      case 'sample':s.peer='3523';break;
      case 'solve':break;
      case 'answer':{
        const q=question(s.solved);
        if(!q)break;
        s.choice=place;
        if(place===q.answer)say('맞아요. '+q.reason+' 짝에게 이유를 말해 주세요.',true);
        else say(['동그라미가 가장 멀리까지 간 줄을 찾아요.','동그라미가 가장 먼저 끝나는 줄을 찾아요.','사과와 포도를 하나씩 짝지어 남은 칸을 세어 보세요.','동그라미가 같은 곳에서 끝나는 두 줄을 찾아요.'][Number(s.solved[3])-1]);
        break;
      }
      case 'exit':
        s.exit=place===1;s.finished=false;
        if(s.exit)say('맞아요. 사과와 포도가 4개씩으로 공동 1등이에요. 내일 주문은 오늘 표만으로 알 수 없어요.',true);
        else say(place===0?'사과 줄과 포도 줄이 끝나는 곳을 비교해요.':'이 그림은 오늘 받은 주문만 보여 줘요. 내일도 같을까요?');
        break;
      case 'finish':
        if(!s.exit){say('오늘 주문에서 확실히 알 수 있는 사실을 먼저 골라요.');return;}
        if(!s.writing.trim()){say('어떤 점이 편했는지 적어 보세요. 짝에게 말한 뒤 아래 낱말을 골라도 좋아요.');return;}
        s.finished=true;say('기록을 완성했어요. 아래 문장을 읽고 짝의 생각과 비교해요.',true);break;
      case 'starter':s.writing=['같은 수인 두 줄이 한눈에 보여요.','어느 과일이 더 많은지 바로 보여요.'][place];s.finished=false;break;
    }
    if(['self','sample','solve'].includes(id)){
      s.solved='';s.choice=-1;
      const code=s.peer.trim();
      if(!question(code)){say('번호를 확인해요. 앞 세 자리는 1~6, 끝자리는 1~4예요. 답이 하나로 정해지는 문제인지 짝에게 물어보세요.');return;}
      s.solved=code;
    }
  }
  function summary(s){
    const parts=[];
    if(s.fixed)parts.push('지난 표에서 포도 4개와 바나나 6개를 확인했어요.');
    if(s.verified)parts.push('우리 가게 주문은 '+s.charted.map((n,i)=>names[i]+' '+n+'개').join(', ')+'예요.');
    if(s.shared)parts.push('내 문제 번호는 '+s.shared+'예요.');
    const q=question(s.solved);
    if(q&&s.choice===q.answer)parts.push(q.reason);
    if(s.exit)parts.push('새 가게에서는 사과와 포도가 4개씩으로 가장 많아요.');
    if(s.writing.trim())parts.push(s.writing.trim());
    return parts.join(' ');
  }
  const api={names,prompts,counts,question,fresh,act,summary,deck};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.FruitStudy=api;
})(globalThis);
