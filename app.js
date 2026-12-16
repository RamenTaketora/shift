/* 麺屋武虎 シフト希望の入力ページ（GitHub Pages に置く版）
 * このページは、見た目と動きだけ。回答は、下の API（Google Apps Script）へ送られ、非公開のスプレッドシートに入る。
 * ここには、名前・回答・パスワードなどは置かない。 */
(function(){
'use strict';
var API='https://script.google.com/macros/s/AKfycbynH1ktZEIvqPZaOXfI1zh62NhMLqaxNJd6_DnHVggEkJ5UuG7NaUyQAsv16qJcUrWmEg/exec';
var KEY=(function(){var m=(location.hash||'').match(/[#&]k=([A-Za-z0-9_-]{1,64})/); return m?m[1]:'';})();
var $=function(id){return document.getElementById(id);};
// 運搬の人だけに送る専用のリンク（末尾が #unpan）のときだけ、「運搬」のボタンを出す
// 末尾が #unpan-now のときは、運搬の「追加の月」（例：今月の残り）を入れるページになる
var EXTRA=/(^#|&)unpan-now(&|$)/.test(location.hash||'');
var HAUL=EXTRA||/(^#|&)unpan(&|$)/.test(location.hash||'');
var K_NAME='taketora.shift.name', K_MAIL='taketora.shift.mail';

/* API を呼ぶ。失敗のうち、利用者に見せてよい文は err.shown=true にする */
function api(method,data){
  var ctl=('AbortController' in window)?new AbortController():null;
  var timer=setTimeout(function(){ if(ctl) ctl.abort(); },30000);
  var url=API+(method==='GET'?'?api=config'+(KEY?'&k='+encodeURIComponent(KEY):''):'');
  var opt={method:method,redirect:'follow',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'};
  if(ctl) opt.signal=ctl.signal;
  if(method==='POST'){opt.headers={'Content-Type':'text/plain;charset=utf-8'}; opt.body=JSON.stringify(data);}
  return fetch(url,opt).then(function(r){
    if(!r.ok) throw new Error('http '+r.status);
    return r.json();
  }).then(function(j){
    clearTimeout(timer);
    if(!j||j.ok!==true){var e=new Error((j&&typeof j.error==='string')?j.error.slice(0,200):''); e.shown=!!(j&&j.error); throw e;}
    return j;
  },function(e){clearTimeout(timer); throw e;});
}

function boot(){
  var msg=$('boot-msg'), retry=$('boot-retry');
  msg.className='band load'; msg.textContent='読み込んでいます…'; retry.hidden=true;
  api('GET').then(function(j){
    $('boot').hidden=true; $('app').hidden=false; start(j.config);
  },function(err){
    msg.className='band fail';
    msg.textContent=(err&&err.shown)?err.message:'ページを読み込めませんでした。電波のよい所で、もう一度お試しください。';
    retry.hidden=false;
  });
}
$('boot-retry').addEventListener('click',boot);

function start(CFG){
  var EX=(EXTRA&&CFG.extra&&CFG.extra.year&&CFG.extra.month)?CFG.extra:null;
  var YEAR=EX?EX.year:CFG.year, MONTH=EX?EX.month:CFG.month;
  var DAYS=new Date(YEAR,MONTH,0).getDate();
  var HOL=EX?{}:(CFG.holidays||{});
  var DEADLINE=EX?(EX.deadline||''):CFG.deadline;
  // 追加の月が今月のとき、きょうより前の日は押せない
  var TODAY=(function(){var n=new Date(); return (EX&&n.getFullYear()===YEAR&&n.getMonth()+1===MONTH)?n.getDate():1;})();
  var WD=['日','月','火','水','木','金','土'];
  var SHIFTS=[
    {code:'ALL',show:'全',short:'全',label:'全時間帯',time:'いつでも',band:'all'},
    {code:'A',show:'A',label:'A',time:'10〜19時',band:'day'},
    {code:'A#',show:'A#',label:'A#',time:'11〜15時',band:'day'},
    {code:'B',show:'B',label:'B',time:'15〜24時',band:'eve'},
    {code:'B#',show:'B#',label:'B#',time:'15〜19時',band:'eve'},
    {code:'C',show:'C',label:'C',time:'19〜4時',band:'night'},
    {code:'C#',show:'C#',label:'C#',time:'19〜24時',band:'night'},
    {code:'D',show:'D',label:'D',time:'24〜4時',band:'late'},
    {code:'UNPAN',show:'運搬',short:'運搬',label:'運搬',time:'日にちだけ',full:'ストック運搬・時間は問いません',band:'haul'}
  ];
  var ORDER=SHIFTS.map(function(s){return s.code;});
  var BY={}; SHIFTS.forEach(function(s){BY[s.code]=s;});
  var STORES={both:'両店舗',awase:'泡瀬店のみ',yonabaru:'与那原店のみ'};
  var MARK={both:'両',awase:'泡',yonabaru:'与'};
  var state={base:'both',brush:HAUL?['UNPAN']:[],erase:false,bstore:'base',days:{},wd:{},sending:false};
  function wdOf(d){return new Date(YEAR,MONTH-1,d).getDay();}
  function effStore(e){return e.store==='base'?state.base:e.store;}
  function sorted(a){return ORDER.filter(function(c){return a.indexOf(c)>=0;});}
  function same(a,b){return sorted(a).join('|')===sorted(b).join('|');}
  function names(a){return sorted(a).map(function(c){return BY[c].label;}).join('・');}
  function bandOf(a){var b=BY[a[0]].band; for(var i=1;i<a.length;i++){if(BY[a[i]].band!==b) return 'mix';} return b;}

  // 見出し
  $('title').textContent=YEAR+'年'+MONTH+'月のシフト希望'+(HAUL?'（ストック運搬）':'');
  if(HAUL){['field-base','row-bstore','hint-normal','cal-note'].forEach(function(id){$(id).hidden=true;}); $('hint-haul').hidden=false;}
  document.title='麺屋武虎 シフト希望（'+YEAR+'年'+MONTH+'月）';
  if(DEADLINE){['deadline'].forEach(function(id){
    var p=$(id); p.textContent='';
    var k=document.createElement('span'); k.className='k'; k.textContent='提出の締切';
    var v=document.createElement('span'); v.className='v'; v.textContent=DEADLINE+' まで';
    p.appendChild(k); p.appendChild(v); p.hidden=false;
  });}
  if(CFG.mode!=='本番') $('band-test').hidden=false;
  var NOEXTRA=EXTRA&&!EX;
  if(CFG.open===false||CFG.keyOk===false||NOEXTRA){$('band-closed').hidden=false; $('btn-send').disabled=true;}
  if(NOEXTRA) $('band-closed').textContent='このリンクは、今は使えません。';
  if(CFG.keyOk===false) $('band-closed').textContent='このリンクからは送れません。Discordの募集のリンクから開き直してください。';
  if(CFG.rules){
    // 「【NG…】」の見出しから、次の空行（または次の【】）までを、赤い太字にする
    var rt=$('rules-text'); rt.textContent=''; var ng=false;
    String(CFG.rules).split('\n').forEach(function(line,i,arr){
      var s=line.trim();
      if(/^【/.test(s)) ng=/NG|ＮＧ|禁止/.test(s);
      else if(!s) ng=false;
      var node;
      if(ng&&s){node=document.createElement('strong'); node.className='ng'; node.textContent=line;}
      else node=document.createTextNode(line);
      rt.appendChild(node);
      if(i<arr.length-1) rt.appendChild(document.createTextNode('\n'));
    });
  }
  $('cnt-all').textContent='／'+DAYS+'日';
  var hk=Object.keys(HOL).map(Number).sort(function(a,b){return a-b;});
  (function(){
    var box=$('cal-note'); box.textContent='';
    function block(title,rows){var dl=document.createElement('dl'); var dt=document.createElement('dt'); dt.textContent=title; dl.appendChild(dt);
      rows.forEach(function(r){var dd=document.createElement('dd'); if(r[0]){var b=document.createElement('b'); b.textContent=r[0]; dd.appendChild(b);} dd.appendChild(document.createTextNode(r[1])); dl.appendChild(dd);});
      box.appendChild(dl);}
    block('日にちの右上の小さな字（基本とちがう店舗のとき）',[['泡','＝ 泡瀬店のみ'],['与','＝ 与那原店のみ'],['両','＝ 両店舗']]);
  })();

  // 時間帯（いくつでも選べる）
  var brushes=$('brushes');
  SHIFTS.filter(function(s){return HAUL?s.code==='UNPAN':s.code!=='UNPAN';}).concat([{code:'ERASE',label:'消す',time:'出勤不可',band:'erase'}]).forEach(function(s){
    var b=document.createElement('button'); b.type='button'; b.className='brush b-'+s.band; b.dataset.code=s.code;
    var t=document.createElement('b'); t.textContent=s.short||s.label; var sm=document.createElement('small'); sm.textContent=s.time;
    b.appendChild(t); b.appendChild(sm);
    b.setAttribute('aria-label',s.label+'（'+(s.full||s.time)+'）');
    b.addEventListener('click',function(){
      if(s.code==='ERASE'){state.erase=!state.erase;}
      else{
        if(state.erase){state.erase=false; state.brush=[s.code];}
        else if(s.code==='ALL'){
          // 「全」は店の時間帯ぜんぶ。運搬は別なので、そのまま残す
          var haul=state.brush.indexOf('UNPAN')>=0?['UNPAN']:[];
          state.brush=sorted((state.brush.indexOf('ALL')>=0?[]:['ALL']).concat(haul));
        }
        else{
          var cur=state.brush.filter(function(c){return s.code==='UNPAN'||c!=='ALL';});
          var i=cur.indexOf(s.code);
          if(i>=0) cur.splice(i,1); else cur.push(s.code);
          state.brush=sorted(cur);
        }
      }
      renderBrush();
    });
    brushes.appendChild(b);
  });
  function renderBrush(){
    Array.prototype.forEach.call(brushes.children,function(b){
      var on=state.erase?(b.dataset.code==='ERASE'):(state.brush.indexOf(b.dataset.code)>=0);
      b.setAttribute('aria-pressed',on?'true':'false');
    });
    var now=$('now'); now.textContent=''; now.className='now';
    var st=document.createElement('strong');
    if(state.erase){st.textContent='消す（出勤不可に戻す）';}
    else if(!state.brush.length){now.className='now none'; st.textContent=HAUL?'まだ選んでいません（上の「運搬」を押してください）':'まだ選んでいません（上から時間帯を選んでください）';}
    else{
      var store=state.bstore==='base'?STORES[state.base]+'（基本）':STORES[state.bstore];
      st.textContent=HAUL?'運搬（時間は問いません）':names(state.brush)+'　'+store;
    }
    now.appendChild(document.createTextNode('いま入れるもの：')); now.appendChild(st);
    $('f-bstore').disabled=state.erase;
  }
  $('f-bstore').addEventListener('change',function(e){state.bstore=e.target.value; renderBrush();});

  // 基本の店舗
  Array.prototype.forEach.call($('seg-base').children,function(b){
    b.addEventListener('click',function(){state.base=b.dataset.base;
      Array.prototype.forEach.call($('seg-base').children,function(x){x.setAttribute('aria-pressed',x===b?'true':'false');});
      renderBrush(); renderCal(); renderSum();});
  });

  // 曜日でまとめて
  var wdchips=$('wdchips');
  WD.forEach(function(w,i){var b=document.createElement('button'); b.type='button'; b.textContent=w; b.setAttribute('aria-pressed','false'); b.setAttribute('aria-label',w+'曜日');
    b.addEventListener('click',function(){state.wd[i]=!state.wd[i]; b.setAttribute('aria-pressed',state.wd[i]?'true':'false');});
    wdchips.appendChild(b);});
  $('btn-wd').addEventListener('click',function(){
    if(!ready()) return;
    var any=false; for(var d=TODAY;d<=DAYS;d++){ if(state.wd[wdOf(d)]){any=true; put(d,true);} }
    if(any){touched(); renderCal(); renderSum();}
  });

  function ready(){
    if(state.erase||state.brush.length) return true;
    var now=$('now'); now.className='now warn'; now.textContent=HAUL?'先に、上の「運搬」を押してください。':'先に、上の時間帯を選んでください（A・B・C など）。';
    brushes.classList.remove('nudge'); void brushes.offsetWidth; brushes.classList.add('nudge');
    if(brushes.getBoundingClientRect().top<0||brushes.getBoundingClientRect().bottom>window.innerHeight) brushes.scrollIntoView({block:'start'});
    return false;
  }
  function put(d,bulk){
    if(state.erase){delete state.days[d]; return;}
    if(!state.brush.length) return;
    var cur=state.days[d];
    if(!bulk && cur && same(cur.shifts,state.brush) && cur.store===state.bstore){delete state.days[d]; return;}
    state.days[d]={shifts:state.brush.slice(),store:state.bstore};
  }
  function touched(){ $('result').hidden=true; $('e-send').textContent=''; }

  // カレンダー
  var cal=$('cal');
  function renderCal(){
    cal.textContent='';
    var first=wdOf(1);
    for(var i=0;i<first;i++){var bl=document.createElement('div'); bl.className='blank'; cal.appendChild(bl);}
    for(var d=1;d<=DAYS;d++){(function(d){
      var e=state.days[d], w=wdOf(d);
      var b=document.createElement('button'); b.type='button'; b.dataset.d=d;
      var cls='day'+(w===0?' sun':'')+(w===6?' sat':'')+(HOL[d]?' hol':'');
      var num=document.createElement('span'); num.className='num'; num.textContent=d; b.appendChild(num);
      var code=document.createElement('span'); code.className='code';
      var label=MONTH+'月'+d+'日（'+WD[w]+'）'+(HOL[d]?HOL[d]+' ':'');
      if(e){
        var list=sorted(e.shifts);
        var text=list.map(function(c){return BY[c].show;}).join(' ');
        cls+=' on b-'+bandOf(list); code.textContent=text;
        if(list.length>=3||text.length>6) code.className='code sm'; else if(text.length>2) code.className='code md';
        var es=effStore(e); if(!HAUL&&es!==state.base){var st=document.createElement('span'); st.className='st'; st.textContent=MARK[es]; b.appendChild(st);}
        label+=names(list)+(HAUL?'':' '+STORES[es]);
      } else {cls+=' off'; code.textContent='–'; label+='出勤不可';}
      if(d<TODAY){cls+=' past'; b.disabled=true; label+='（過ぎた日）';}
      b.className=cls; b.appendChild(code); b.setAttribute('aria-label',label);
      b.addEventListener('click',function(){if(!ready()) return; put(d,false); touched(); renderCal(); renderSum();
        var again=cal.querySelector('[data-d="'+d+'"]'); if(again) again.focus({preventScroll:true});});
      cal.appendChild(b);
    })(d);}
    $('cnt').textContent=Object.keys(state.days).length;
  }
  $('btn-clear').addEventListener('click',function(){state.days={}; touched(); renderCal(); renderSum();});

  // 確かめ
  function renderSum(){
    var ul=$('sum'); ul.textContent='';
    var keys=Object.keys(state.days).map(Number).sort(function(a,b){return a-b;});
    $('sum-empty').hidden=keys.length>0;
    keys.forEach(function(d){var e=state.days[d], list=sorted(e.shifts);
      var li=document.createElement('li');
      var a=document.createElement('span'); a.textContent=MONTH+'月'+d+'日（'+WD[wdOf(d)]+'）';
      var b=document.createElement('b'); b.textContent=names(list);
      var c=document.createElement('span'); c.className='s';
      c.textContent=HAUL?'時間は問いません':(list.length===1?(BY[list[0]].full||BY[list[0]].time)+'・':'')+STORES[effStore(e)];
      li.appendChild(a); li.appendChild(b); li.appendChild(c); ul.appendChild(li);});
  }

  // 送る
  function setSending(on){state.sending=on; var b=$('btn-send'); b.disabled=on||CFG.open===false||CFG.keyOk===false||NOEXTRA; b.textContent=on?'送っています…':'この内容で送る';}
  $('btn-send').addEventListener('click',function(){
    if(state.sending) return;
    var name=$('f-name').value.trim(), mail=$('f-mail').value.trim();
    $('e-name').textContent=''; $('e-mail').textContent=''; $('e-send').textContent='';
    if(!name){$('e-name').textContent='フルネームを入れてください。'; $('e-send').textContent='フルネームが入っていません。上の「1 あなたのこと」に入れてください。'; $('f-name').focus(); return;}
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)){$('e-mail').textContent='メールアドレスを確かめてください。'; $('e-send').textContent='メールアドレスが正しく入っていません。上の「1 あなたのこと」を確かめてください。'; $('f-mail').focus(); return;}
    var days={}; Object.keys(state.days).forEach(function(d){var e=state.days[d]; days[d]={shifts:sorted(e.shifts),store:effStore(e)};});
    var payload={name:name,mail:mail,note:$('f-note').value,base:state.base,days:days,key:KEY};
    if(EX) payload.target='extra';
    setSending(true);
    api('POST',payload).then(function(res){
      setSending(false);
      try{localStorage.setItem(K_NAME,name); localStorage.setItem(K_MAIL,mail);}catch(e){}
      $('r-title').textContent=(res.mode==='本番')?'送信しました':'テストとして受け取りました';
      $('r-head').textContent=name+' さん｜'+YEAR+'年'+MONTH+'月｜出られる日 '+res.days+'日'+(res.at?'｜受付 '+res.at:'');
      var r=$('result'); r.hidden=false; r.focus({preventScroll:true}); r.scrollIntoView({behavior:'smooth',block:'center'});
    },function(err){
      setSending(false);
      $('e-send').textContent='送れませんでした。'+((err&&err.shown)?err.message+' ':'')+'少し待って、もう一度「この内容で送る」を押してください。入れた内容は残っています。';
    });
  });
  $('f-name').addEventListener('input',function(){$('e-name').textContent='';});
  $('f-mail').addEventListener('input',function(){$('e-mail').textContent='';});

  // 名前とメールを、この端末に覚える（本人の端末の中だけ。送り先には送らない）
  try{
    var sn=localStorage.getItem(K_NAME)||'', sm=localStorage.getItem(K_MAIL)||'';
    if(sn||sm){$('f-name').value=sn.slice(0,60); $('f-mail').value=sm.slice(0,120); $('remembered').hidden=false; $('remember-note').hidden=true;}
  }catch(e){}
  $('btn-forget').addEventListener('click',function(){
    try{localStorage.removeItem(K_NAME); localStorage.removeItem(K_MAIL);}catch(e){}
    $('f-name').value=''; $('f-mail').value=''; $('remembered').hidden=true; $('remember-note').hidden=false; $('f-name').focus();
  });

  renderBrush(); renderCal(); renderSum();
}

boot();
})();
