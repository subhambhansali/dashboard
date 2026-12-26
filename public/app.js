'use strict';
{

const $=i=>document.getElementById(i);
const e=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const rs=n=>(n<0?'−':'')+'₹'+Math.abs(n).toLocaleString('en-IN',{maximumFractionDigits:2});
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const dt=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const today=()=>iso(new Date());
const plus=(s,n)=>{const d=dt(s);d.setDate(d.getDate()+n);return iso(d)};
const days=(a,b)=>Math.round((dt(b)-dt(a))/864e5);
const addM=(s,n,day)=>{const d=dt(s),t=new Date(d.getFullYear(),d.getMonth()+n,1);t.setDate(Math.min(day||d.getDate(),new Date(t.getFullYear(),t.getMonth()+1,0).getDate()));return iso(t)};
const nice=s=>dt(s).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:s.slice(0,4)===today().slice(0,4)?undefined:'numeric'});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const r2=n=>Math.round(n*100)/100;

const CATS={personal:['Groceries','Fuel','Food','Household','Medical','Shopping','Travel','Bills','Other'],business:['Freight','Packing','Labour','Office','Fuel','Travel','Bills','Other']};
/* 'all' is the Overall view. Nothing is ever saved under it: every record stays personal or business. */
CATS.all=[...new Set([...CATS.personal,...CATS.business].filter(c=>c!=='Bills'&&c!=='Other')),'Bills','Other'];
const BTYPE=['Electricity','Mobile','Insurance','GMC','Gas booking','Transport','Other'];
const RTYPE=['GSTR-1','GSTR-3B','IFF','PMT-06','CMP-08','GSTR-4','GSTR-9','GSTR-9C','Other'],REVERY=[['m1','Every month'],['m3','Every 3 months'],['m12','Every year'],['0','One time']];
const GRATE=[5,18,40,3,0.25,12,28];
const EVERY=[['m1','Every month'],['m2','Every 2 months'],['m3','Every 3 months'],['m6','Every 6 months'],['m12','Every year'],['d30','Every 30 days'],['d45','Every 45 days'],['0','One time']];
const REM=[['0','On the due date'],['1','1 day before'],['3','3 days before'],['7','7 days before'],['15','15 days before'],['30','30 days before']];
const ST=['Pending','Received','Sent to party','Delivered'];
const VIEWS={business:[['today','Today'],['consignment','Consignment'],['stock','Stock'],['bills','Bills'],['gst','GST'],['power','Electricity'],['cash','Cash'],['bank','Bank'],['todo','To do']]};
VIEWS.personal=VIEWS.business.filter(v=>!['consignment','stock','gst'].includes(v[0]));
const OLD={bilty:'consignment',money:'cash'}; // earlier addresses, so saved links still open
VIEWS.all=VIEWS.business;
const SCOPES=[['all','Overall'],['personal','Personal'],['business','Business']],SIDES=SCOPES.slice(1);

/* ---- saving: the page changes S, then sync() sends whatever differs from the last saved copy ---- */
const TABLES=['accounts','txns','bills','todos','bilties','meters','mlog','mbills','returns','memos','items','challans','moves'],SETTINGS=['lowBal','lowDays','cover'];
const csrf=$('state').dataset.csrf;
let S=JSON.parse($('state').textContent),saved=copy(S),sending=false;
function copy(s){const m={};for(const t of TABLES)m[t]=new Map(s[t].map(r=>[r.id,JSON.stringify(r)]));for(const k of SETTINGS)m[k]=s[k];return m}
function changes(){const out=[],now=copy(S);
 for(const t of TABLES){for(const r of S[t])if(saved[t].get(r.id)!==now[t].get(r.id))out.push(['put',t,r]);for(const id of saved[t].keys())if(!now[t].has(id))out.push(['del',t,id])}
 for(const k of SETTINGS)if(saved[k]!==S[k])out.push(['set',k,S[k]]);
 return{out,now}}
function offline(msg){$('offmsg').textContent=msg||'';$('offline').hidden=!msg}
async function sync(){
 if(sending)return;const{out,now}=changes();if(!out.length)return offline('');
 sending=true;let again=true;
 try{const r=await fetch('api.php',{method:'POST',headers:{'Content-Type':'application/json','X-Csrf':csrf},body:JSON.stringify(out)});
  if(r.ok){saved=now;offline('')}
  else if(r.status===401){again=false;offline('You are signed out, so your last change is not saved. Sign in again in another tab, then reload this page.')}
  else if(r.status===422){again=false;const m=(await r.json()).error;await refresh(true);toast('Not saved: '+m)}
  else throw 0}
 catch{again=false;offline('Your last change is not saved yet. Check your connection.')}
 sending=false;if(again)sync()}
async function refresh(force){
 if(!force&&(ui.me!=null||sending||open||$('dlg').open||undo&&!$('toast').hidden||changes().out.length))return;
 const r=await fetch('api.php');if(r.status===401)return location.href='login.php';if(!r.ok)return;
 const s=await r.json();if(!force&&(sending||open||changes().out.length))return;
 S=s;saved=copy(s);undo=null;render()}
addEventListener('beforeunload',ev=>{if(changes().out.length)ev.preventDefault()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh().catch(()=>{})});
addEventListener('online',()=>sync());

let ws='all',view='today',ui={side:'personal',month:today().slice(0,7),q:'',cat:'',bst:'Open',bq:'',sg:'all',sq:'',ga:'',gr:'18',gm:'add',ct:'all',cq:'',draft:{}},undo=null,open=null,tm;
const has=w=>ws==='all'||w===ws;
const mine=k=>{const L=S[k].filter(x=>has(x.ws));return k==='meters'||k==='accounts'?L.sort((a,b)=>(a.prio||1e9)-(b.prio||1e9)):L};
const home=()=>ws==='all'?'personal':ws;
const firstAcc=w=>(S.accounts.find(a=>a.ws===w)||S.accounts[0])?.id;
/* the Personal or Business mark, only needed when both are on screen */
const mark=w=>ws==='all'?`<span class="mark ${w}">${SIDES.find(x=>x[0]===w)?.[1]||''}</span> `:'';
const acc=id=>S.accounts.find(a=>a.id===id);
const wsOf=t=>acc(t.account)?.ws;
const bal=id=>r2(S.txns.reduce((n,t)=>n+(t.account===id?(t.kind==='expense'||t.kind==='transfer'?-t.amount:t.amount):0)+(t.kind==='transfer'&&t.to===id?t.amount:0),acc(id).opening));
function commit(msg,fn,ms){undo=JSON.stringify(S);fn();sync();render();toast(msg,true,ms)}
function toast(m,u,ms=7000){($('dlg').open?$('dlg'):document.body).append($('toast')); // a message behind an open window could not be clicked
 $('toast').innerHTML=`<span>${e(m)}</span>${u?'<button class="t" data-act="undo">Undo</button>':''}`;$('toast').hidden=false;clearTimeout(tm);tm=setTimeout(()=>$('toast').hidden=true,ms)}
const opts=(a,v)=>a.map(o=>{const[k,l]=Array.isArray(o)?o:[o,o];return`<option value="${e(k)}"${String(v)===String(k)?' selected':''}>${e(l)}</option>`}).join('');
const cnt=d=>{const n=days(today(),d);return`<div class="n">${Math.abs(n)}<span>${n<0?(n===-1?'day late':'days late'):n===0?'due today':n===1?'day':'days'}</span></div>`};
const late=d=>d&&d<today()?' late':'';
const every=k=>EVERY.find(x=>x[0]===k)?.[1]||'';
const btn=(act,id,label,c='')=>`<button class="${c}" data-act="${act}" data-id="${e(id)}">${e(label)}</button>`;
const ed=(type,id,label)=>`<button class="edit" data-act="edit" data-type="${type}" data-id="${e(id)}">${e(label)}</button>`;
const none=t=>`<p class="empty">${t}</p>`;

/* ---- calculations ---- */
/* bills for a meter, oldest first: [month, units, cost, days, recharge, exported, banked] */
const billsOf=m=>S.mbills.filter(b=>b.meter===m.id).sort((a,b)=>a.month<b.month?-1:1).map(b=>[b.month,b.units,b.cost,b.days,b.recharge,b.exported,b.banked]);
const recent=m=>billsOf(m).filter(x=>x[3]>0).filter(x=>x[0]>=(m.from||'')).slice(-12);
/* cost per day for a date, from the latest bill for that calendar month */
function season(m){const B=recent(m);if(!B.length)return null;const avg=B.reduce((n,x)=>n+x[2],0)/B.reduce((n,x)=>n+x[3],0),by={};for(const x of B)by[+x[0].slice(5)]=x[2]/x[3];return d=>by[d.getMonth()+1]??avg}
const MARGIN=1.1;
function peak(m){const B=recent(m);let p=null;if(B.length===1){const c=B[0][2]/B[0][3]*61;return{one:1,c,a:B[0][0],want:Math.ceil(c*MARGIN/100)*100}}for(let i=1;i<B.length;i++){const c=B[i-1][2]+B[i][2];if(!p||c>p.c)p={c,a:B[i-1][0],b:B[i][0]}}return p&&{...p,want:Math.ceil(p.c*MARGIN/100)*100}}
const APDCL='https://www.apdcl.org/website/SmartPrepaidBalance',APDCL_PAY='https://www.apdcl.org/website/RechargePrepaid';
/* a link to an APDCL page. Browsers do not let one site fill in another, so the click copies the number for pasting. */
const apdcl=(url,x,label,c='')=>`<a class="b ${c}" href="${url}" target="_blank" rel="noopener noreferrer" data-act="apdcl" data-id="${e(x.m.no)}" aria-label="${label} ${e(x.m.name)}, opens APDCL"${url===APDCL?` data-box="nb_${e(x.m.id)}"`:''}>${label}</a>`;
/* copies straight away, before the new tab takes over */
function copyNow(text){const i=document.createElement('textarea');i.value=text;i.style.cssText='position:fixed;opacity:0';document.body.append(i);i.select();let ok=false;try{ok=document.execCommand('copy')}catch{}i.remove();return ok}
const logs=id=>S.mlog.filter(x=>x.meter===id).sort((a,b)=>a.at-b.at);
function meter(m){
 const L=logs(m.id);let bal=null,last=null,add=0,used=0,d=0,rose=false;const iv=[];
 for(const x of L){if(x.kind==='recharge'){add+=x.amount;if(bal!==null)bal+=x.amount;continue}
  if(last){const u=last.amount+add-x.amount;rose=u<-0.01;if(!rose)iv.push([u,(x.at-last.at)/864e5])}
  last=x;bal=x.amount;add=0}
 for(const[u,n]of iv.slice(-6)){used+=u;d+=n}
 let rate=d>=.5?used/d:0;const age=last?(Date.now()-last.at)/864e5:null,se=season(m);
 let now=bal===null?null:bal-rate*age,left=rate>0&&now!==null?Math.max(0,Math.floor(now/rate)):null,want=rate>0?Math.max(0,Math.ceil((rate*S.cover-now)/100)*100):0;
 if(se){const day=n=>{const x=new Date();x.setDate(x.getDate()+n);return se(x)},f=d>=7&&rate>0?rate/day(0):1,cost=(a,b)=>{let c=0;for(let n=a;n<b;n++)c+=day(n)*f;return c};
  rate=day(0)*f;if(bal!==null){now=bal-cost(-Math.round(age),0);left=0;let c=now;while(left<400&&(c-=day(left)*f)>=0)left++}
  want=Math.max(0,Math.ceil((cost(0,S.cover)*MARGIN-(age>30?Math.max(0,now):now||0))/100)*100)}
 const low=m.low||S.lowBal;
 const st=bal===null?'none':now<=low||(left!==null&&left<=S.lowDays)?'now':age>3?'old':'ok';
 return{m,bal:bal===null?null:r2(bal),rate,age,left,low,st,rose,last,want,est:now!==null&&age>=1&&rate>0?Math.round(now):null}}
const MST={now:'Recharge now',none:'Not checked',old:'Check again',ok:'Enough'};
const ago=t=>{const n=days(iso(new Date(t)),today());return n<=0?'today':n===1?'yesterday':n+' days ago'};
function nextDue(b){return b.every==='0'?b.due:b.every[0]==='m'?addM(b.due,+b.every.slice(1),b.day):plus(b.due,+b.every.slice(1))}

function pay(b,amount,account,date){
 const prev=b.due;if(b.every==='0')b.done=true;else b.due=nextDue(b);
 S.txns.push({id:uid(),date,kind:'expense',amount,category:'Bills',account,to:'',note:b.name,bill:b.id,prev,next:b.due,principal:0})}
function dropTxn(id){S.mlog=S.mlog.filter(x=>x.txn!==id);const t=S.txns.find(x=>x.id===id),b=t.bill&&S.bills.find(x=>x.id===t.bill);
 if(b){b.outstanding=r2(b.outstanding+(t.principal||0));if(b.due===t.next){b.due=t.prev;b.done=false}}
 S.txns=S.txns.filter(x=>x.id!==id)}
function quick(t){
 const m=t.match(/\d[\d,]*(\.\d+)?/);if(!m)return null;const amount=+m[0].replace(/,/g,'');if(!(amount>0))return null;
 let rest=t.replace(m[0],' ').replace(/₹|\brs\.?(?=\s|$)/ig,' '),date=today();
 if(/\byesterday\b/i.test(rest)){date=plus(date,-1);rest=rest.replace(/\byesterday\b/i,' ')}
 const w=ws==='all'?ui.side:ws,A=S.accounts.filter(x=>x.ws===w);let a=null;
 for(const x of A){const k=[...x.name.toLowerCase().split(/\W+/),x.type.toLowerCase()].filter(k=>k.length>2&&!['account','hand','office'].includes(k)).find(k=>new RegExp('\\b'+k+'\\b','i').test(rest));if(k){a=x;rest=rest.replace(new RegExp('\\b'+k+'\\b','i'),' ');break}}
 a=a||A.find(x=>x.type==='Cash')||A[0];if(!a)return null;
 const K={Fuel:/petrol|diesel|fuel|cng/i,Groceries:/grocer|milk|vegetable|kirana|fruit/i,Food:/lunch|dinner|tea|coffee|food|snack|breakfast/i,Medical:/medic|doctor|chemist/i,Travel:/taxi|cab|auto|train|flight|hotel|toll/i,Shopping:/cloth|shoe|shopping/i,Household:/plumb|electrician|repair|maid/i,Freight:/freight|tempo|transport/i,Packing:/carton|tape|pack/i,Labour:/labou?r|loading/i,Office:/station|print|courier|office/i};
 return{amount,date,account:a.id,category:CATS[w].find(c=>K[c]?.test(t))||'Other',note:rest.replace(/\s+/g,' ').trim()}}

/* ---- screens ---- */
const memo=t=>t?`<p class="memo">${e(t)}</p>`:'';
const monthName=m=>dt(m+'-01').toLocaleDateString('en-IN',{month:'long',year:'numeric'});
/* notes: one a line in memos.text, and a ticked one starts with "[x] ". ui.me is the line being edited. */
const noteLines=()=>(S.memos.find(m=>m.id==='gst')?.text||'').split('\n').filter(l=>l.trim());
function setNotes(L){const text=L.join('\n');if(text.length>5000)return toast('The notes are full. Remove some old ones first.'),false;let m=S.memos.find(x=>x.id==='gst');if(!m)S.memos.push(m={id:'gst',text});m.text=text;return true}
function notesView(){const N=noteLines().map((l,n)=>{const done=l.startsWith('[x] ');return{n,done,text:done?l.slice(4):l}}).sort((a,b)=>a.done-b.done||a.n-b.n);
 return`${N.map(x=>`<div class="row td nt${x.done?' done':''}"><button class="chk" data-act="ntick" data-id="${x.n}" aria-label="${x.done?'Reopen':'Finish'} ${e(x.text)}">${x.done?'✓':''}</button><div>${ui.me===x.n?`<form id="nef"><input id="ne" aria-label="Change note" maxlength="500" autocomplete="off" value="${e(x.text)}"></form>`:`<button class="edit" data-act="nedit" data-id="${x.n}">${e(x.text)}</button>`}</div><button class="t nx" data-act="ndel" data-id="${x.n}" aria-label="Delete note ${e(x.text)}" title="Delete">✕</button></div>`).join('')}<form id="nf" class="nf"><input id="nn" maxlength="500" autocomplete="off" placeholder="Type a note" value="${e(ui.nn||'')}"><button class="plus" aria-label="Add note" title="Add note">+</button></form>`}
/* leaving the box keeps the change; the redraw waits a moment so a click on another button is not lost */
function endNote(){const n=ui.me,v=$('ne')?.value.trim().replace(/\s+/g,' ');if(n==null)return;ui.me=null;const L=noteLines(),d=L[n]?.startsWith('[x] ')?'[x] ':'';
 if(v&&L[n]!=null&&d+v!==L[n]){undo=JSON.stringify(S);L[n]=d+v;if(setNotes(L)){sync();toast('Note changed',true)}}setTimeout(render,200)}
const retRow=r=>`<div class="row${late(r.filed?'':r.due)}">${r.filed?'<div class="n">✓<span>filed</span></div>':cnt(r.due)}<div>${ed('ret',r.id,r.name)}<br><small>For ${monthName(r.month)}, ${r.filed?`filed ${nice(r.filed)}${r.ref?`, ARN ${e(r.ref)}`:''}`:`due ${nice(r.due)}`}</small>${memo(r.note)}</div><div class="end">${r.filed?(r.amount?rs(r.amount):''):btn('file',r.id,'Mark filed')}</div></div>`;
const billRow=b=>`<div class="row${b.done?' done':late(b.due)}">${b.done?'<div class="n">✓<span>paid</span></div>':cnt(b.due)}<div>${ed('bill',b.id,b.name)}<br><small>${mark(b.ws)}${nice(b.due)}, ${every(b.every).toLowerCase()}</small>${memo(b.note)}</div><div class="end">${rs(b.amount)}${b.done?'':btn('pay',b.id,'Pay')}</div></div>`;
const todoRow=t=>`<div class="row td${t.done?' done':''}"><button class="chk" data-act="tick" data-id="${e(t.id)}" aria-label="${t.done?'Reopen':'Finish'} ${e(t.text)}">${t.done?'✓':''}</button><div>${ed('todo',t.id,t.text)}</div></div>`;
const biltyRow=b=>{const i=ST.indexOf(b.status);return`<div class="row pl"><div>${ed('bilty',b.id,`${b.party}, ${b.from} to ${b.to}`)}<br><small>${e(b.lr||'LR number awaited')} · ${e(b.transporter)} · ${e(b.invoice)} · ${e(b.packages)} pkgs · ${nice(b.date)}<br>Freight ${rs(b.freight)}, ${e(b.terms.toLowerCase())}</small></div><div class="end"><span class="tag${i?'':' r'}">${e(b.status)}</span>${i<3?btn('step',b.id,'Mark '+ST[i+1].toLowerCase()):''}</div></div>`};
const txRow=(t,here)=>{const inn=t.kind==='income'||(t.kind==='adjust'&&t.amount>0),tr=t.kind==='transfer',from=tr&&here(acc(t.account)),into=tr&&here(acc(t.to));return`<div class="row pl"><div>${ed('txn',t.id,t.note||t.category||(t.kind==='transfer'?'Transfer':t.kind==='income'?'Money in':'Entry'))}<br><small>${mark(wsOf(t))}${nice(t.date)} · ${tr?`${e(accName(acc(t.account)))} to ${e(accName(acc(t.to)))}`:`${e(t.kind==='adjust'?'Balance correction':t.kind==='income'?'Money in':t.category)} · ${e(accName(acc(t.account)))}`}</small></div><div class="end">${tr?(from===into?'':into?'+':'−'):inn?'+':'−'}${rs(Math.abs(t.amount))}<span class="ed"><button class="t" data-act="edit" data-type="txn" data-id="${e(t.id)}" aria-label="Edit ${e(t.note||t.category||'entry')}, ${nice(t.date)}">Edit</button><button class="t" data-act="txdel" data-id="${e(t.id)}" aria-label="Delete ${e(t.note||t.category||'entry')}, ${nice(t.date)}">Delete</button></span></div></div>`};
const spend=m=>S.txns.filter(t=>t.kind==='expense'&&has(wsOf(t))&&t.date.startsWith(m));
const sum=a=>r2(a.reduce((n,t)=>n+t.amount,0));
const accName=a=>a?a.name+(a.bank?`, ${a.bank}${a.no?' '+a.no.slice(-4):''}`:''):'';
const bankText=a=>[['ACCOUNT NAME',a.name],['BANK NAME',a.bank],['ACCOUNT NUMBER',a.no],['BRANCH NAME',a.branch],['IFSC CODE',a.ifsc],['ACCOUNT TYPE',a.kind]].filter(x=>x[1]).map(([k,v])=>`${k} – ${v.toUpperCase()}`).join('\n');
const accRow=a=>`<div class="row pl"><div>${ed('account',a.id,a.name)}<br><small>${e(a.bank||a.type)}</small></div><div class="end">${rs(bal(a.id))}${view==='cash'||view==='bank'?btn('fix',a.id,'Update balance'):''}${view==='bank'?`<span class="cp">${a.no?btn('copybank',a.id,'Copy bank details','t'):''}</span>`:''}</div></div>`;

const total=A=>r2(A.reduce((n,a)=>n+bal(a.id),0));
/* accounts, under a Personal and a Business subtotal in Overall */
const accList=(A=mine('accounts'))=>{return ws!=='all'?A.map(accRow).join(''):SIDES.map(([w,l])=>{const X=A.filter(a=>a.ws===w);return X.length?`<div class="sub"><h3>${l}</h3><span>${rs(total(X))}</span></div>${X.map(accRow).join('')}`:''}).join('')};
/* Overall only: both sides next to each other */
function glance(){
 const T=today(),m=T.slice(0,7),rows=[
  ['Cash',w=>total(S.accounts.filter(a=>a.ws===w&&kindOf(a)==='cash'))],
  ['Bank',w=>total(S.accounts.filter(a=>a.ws===w&&kindOf(a)==='bank'))],
  ['Bills due, 30 days',w=>sum(S.bills.filter(b=>b.ws===w&&!b.done&&days(T,b.due)<=30))],
  ['Spent this month',w=>sum(spend(m).filter(t=>wsOf(t)===w))],
  ['Meters to recharge',w=>S.meters.filter(x=>x.ws===w&&!x.off&&meter(x).st==='now').length,1]];
 return`<section class="gl"><table><caption class="vh">Personal and business side by side</caption><thead><tr><td></td>${SIDES.map(([w,l])=>`<th scope="col"><a href="#${w}-today">${l}</a></th>`).join('')}<th scope="col">Total</th></tr></thead><tbody>${rows.map(([l,f,n])=>{const a=f('personal'),b=f('business'),x=v=>n?v:rs(Math.round(v));return`<tr><th scope="row">${l}</th><td>${x(a)}</td><td>${x(b)}</td><td><b>${x(a+b)}</b></td></tr>`}).join('')}</tbody></table></section>`}

/* the Cash and Bank screens: same layout, different accounts */
const kindOf=a=>a.type==='Cash'?'cash':'bank';
function book(kind,title){
 const here=a=>!!a&&has(a.ws)&&kindOf(a)===kind,A=mine('accounts').filter(here);
 const all=S.txns.filter(t=>here(acc(t.account))||here(acc(t.to))),months=[...new Set([today().slice(0,7),ui.month,...all.map(t=>t.date.slice(0,7))])].sort().reverse();
 const L=all.filter(t=>t.date.startsWith(ui.month)&&(!ui.cat||t.category===ui.cat)&&(!ui.q||(t.note+' '+t.category+' '+t.amount).toLowerCase().includes(ui.q.toLowerCase()))).reverse().sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0);
 const mn=m=>dt(m+'-01').toLocaleDateString('en-IN',{month:'long',year:'numeric'});
 return`<div class="top"><h1>${title}</h1><div class="btns">${btn('add','txn','Add entry','go')}${btn('add','account','Add account')}</div></div>
 <section><h2>${kind==='cash'?'Cash in hand':'Bank balance'}</h2><div class="big">${rs(total(A))}</div>${accList(A)||none(kind==='cash'?'No cash account yet.':'No bank account yet.')}</section>
 <section><h2 style="margin-bottom:12px">Entries</h2><div class="f"><select id="month" aria-label="Month">${opts(months.map(m=>[m,mn(m)]),ui.month)}</select><select id="cat" aria-label="Category">${opts([['','All categories'],...CATS[ws]],ui.cat)}</select><input id="q" type="search" aria-label="Search entries" placeholder="Search" value="${e(ui.q)}"></div>${L.map(t=>txRow(t,here)).join('')||none('No entries match.')}</section>`}

const V={
today(){
 const T=today(),items=mine('bills').filter(b=>!b.done&&days(T,b.due)<=30).map(b=>({d:b.due,h:billRow(b)})),R=ws==='personal'?[]:S.returns.filter(r=>!r.filed);
 for(const r of R)if(days(T,r.due)<=30)items.push({d:r.due,h:retRow(r)});

 {const Q=mine('meters').filter(m=>!m.off).map(meter),c=Q.filter(x=>x.st==='none'||x.st==='old').length;
  Q.filter(x=>x.st==='now').forEach(x=>items.push({d:T,h:`<div class="row late"><div class="n">${x.left??'!'}<span>${x.left===null?'low':x.left===1?'day left':'days left'}</span></div><div>${ed('meter',x.m.id,'Recharge '+x.m.name)}<br><small>${mark(x.m.ws)}Electricity ${e(x.m.no)}</small></div><div class="end">${rs(x.est??x.bal)}${btn('recharge',x.m.id,'Recharge')}</div></div>`}));
  if(c)items.push({d:T,h:`<div class="row"><div class="n">${c}<span>${c===1?'meter':'meters'}</span></div><div><b>Check electricity balance</b><br><small>No balance in the last 3 days</small></div><div class="end">${btn('go','power','Open')}</div></div>`})}
 items.sort((a,b)=>a.d<b.d?-1:1);
 const pend=mine('bilties').filter(b=>b.status==='Pending').length,ring=[...mine('bills').filter(b=>!b.done),...R].filter(b=>days(T,b.due)<=+b.remind);
 return`<div class="top"><div><h1>Today</h1><p class="m" style="margin-top:8px">${ring.length?`Reminders today: ${ring.map(b=>e(b.name)).join(', ')}`:'No reminders today'}</p></div></div>
 ${ws==='all'?glance():''}<div class="two"><section><div class="sh"><h2>Next 30 days</h2>${btn('add','bill','Add bill')}</div>${items.map(x=>x.h).join('')||none('Nothing due. Add a bill and it appears here.')}</section>
 <div><section><h2>Add an expense</h2><p class="m" style="margin:4px 0 8px">Type it the way you say it</p>${ws==='all'?`<div class="seg small" role="group" aria-label="Expense for" style="--n:2;--i:${ui.side==='business'?1:0}"><i></i>${SIDES.map(([w,l])=>`<button data-act="side" data-id="${w}" aria-pressed="${ui.side===w}">${l}</button>`).join('')}</div>`:''}<form class="quick" id="qf"><input id="qi" aria-label="Quick expense" autocomplete="off" placeholder="${(ws==='all'?ui.side:ws)==='personal'?'450 petrol cash':'2800 tempo cash'}" value="${e(ui.quick)}"><button class="go">Add</button></form><p class="m" id="qp" style="margin-top:8px;min-height:1.5em"></p></section>
 <section><h2>Cash and bank</h2><div class="big">${rs(total(mine('accounts')))}</div>${accList()}</section>
 ${ws!=='personal'?`<section><div class="sh"><h2>Consignments awaited</h2><button data-act="go" data-id="consignment">Open list</button></div><div class="big">${pend}</div></section>`:''}</div></div>`},
bills(){const B=mine('bills').sort((a,b)=>a.done-b.done||(a.due<b.due?-1:1)),m=today().slice(0,7),D=B.filter(b=>!b.done&&b.due.slice(0,7)<=m);
 return`<div class="top"><div><h1>Bills and renewals</h1><p class="m" style="margin-top:8px">${rs(sum(D))} still to pay by the end of this month${ws==='all'?`: personal ${rs(sum(D.filter(b=>b.ws==='personal')))}, business ${rs(sum(D.filter(b=>b.ws==='business')))}`:''}</p></div>${btn('add','bill','Add bill','go')}</div><section>${B.map(billRow).join('')||none('No bills yet. Add one with its due date and how often it repeats.')}</section>`},
cash(){return book('cash','Cash')},
bank(){return book('bank','Bank')},
power(){
 const Q=mine('meters').filter(m=>!m.off).map(meter),n=k=>Q.filter(x=>x.st===k).length;
 const H=['Meter','Last balance','Per day usage / days left','How long it will last','Recharge now','Check balance','Bill history','Update new balance','Record recharge'];
 const lasts=x=>x.left===null?'–':x.left<1?'Finished':x.left>=400?'More than a year':'Until '+nice(plus(today(),x.left));
 const row=x=>`<div class="mt${x.st==='now'?' late':''}"><div class="who">${x.m.prio?`<span class="pr" title="Priority ${x.m.prio}">${x.m.prio}</span> `:''}${ed('meter',x.m.id,x.m.name)} ${mark(x.m.ws)}${x.m.holder?`<br><span class="hn">${e(x.m.holder)}</span>`:''}<br><small>Consumer no. ${e(x.m.no)}</small> <button class="t" data-act="copy" data-id="${e(x.m.no)}" aria-label="Copy ${e(x.m.no)}">Copy</button>${x.m.mno||x.m.load?`<br><small>${[x.m.mno&&'Meter no. '+e(x.m.mno),x.m.load&&e(x.m.load)+' kW'].filter(Boolean).join(' · ')}</small>`:''}${x.m.solar?`<br><small>Solar since ${nice(x.m.solar)}${billsOf(x.m).at(-1)?.[6]?`, ${Math.round(billsOf(x.m).at(-1)[6]).toLocaleString('en-IN')} units banked`:''}</small>`:''}${x.m.holder&&x.m.mno&&x.m.load?'':`<br><button class="t" style="padding:0;font-size:12px" data-act="edit" data-type="meter" data-id="${e(x.m.id)}">Add ${[!x.m.holder&&'name',!x.m.mno&&'meter number',!x.m.load&&'load'].filter(Boolean).join(', ')}</button>`}</div>
 <div class="bl" data-l="${H[1]}"><b>${x.bal===null?'–':rs(x.bal)}</b><br><small>${x.last?'Checked '+ago(x.last.at):'No balance yet'}${x.est!==null?`<br>About ${rs(x.est)} now`:''}</small></div>
 <div class="us" data-l="${H[2]}"><b>${x.rate?rs(Math.round(x.rate))+' a day':'–'}</b><br><small>${x.left!==null?`About ${x.left} ${x.left===1?'day':'days'} left`:x.last?'Needs a later check':''}</small></div>
 <div class="sg" data-l="${H[3]}"><b>${lasts(x)}</b><br><span class="tag${x.st==='now'?' r':''}">${MST[x.st]}</span>${x.want?`<br><small>Add ${rs(x.want)} to last ${e(S.cover)} days</small>`:''}${x.m.alert&&x.last?.id?.startsWith('st')?`<br><small>${e(x.m.alert)}</small>`:''}${x.rose?`<br><small>${x.m.solar?'Balance rose. Solar credit, or a recharge to add?':'Balance rose. Add the recharge.'}</small>`:''}</div>
 <div class="rc" data-l="${H[4]}">${apdcl(APDCL_PAY,x,'Recharge',x.st==='now'?'go':'')}</div>
 <div class="rc" data-l="${H[5]}">${apdcl(APDCL,x,'Check')}</div>
 <div class="rc" data-l="${H[6]}"><button class="b" data-act="hist" data-id="${e(x.m.id)}" aria-label="Bill history of ${e(x.m.name)}">View</button></div>
 <form class="quick nb" data-l="${H[7]}" data-meter="${e(x.m.id)}"><input id="nb_${e(x.m.id)}" inputmode="decimal" autocomplete="off" placeholder="Balance" aria-label="New balance for ${e(x.m.name)} ${e(x.m.no)}" value="${e(ui.draft[x.m.id])}"><button>Save</button></form>
 <div class="rc rr" data-l="${H[8]}"><button class="b" data-act="recharge" data-id="${e(x.m.id)}" aria-label="Record recharge of ${e(x.m.name)}">Record</button></div></div>`;
 return`<div class="top"><div><h1>Electricity</h1><p style="margin-top:8px">${n('now')} to recharge, ${n('none')+n('old')} to check, ${n('ok')} with enough balance</p>${Q.some(x=>x.want)?`<p class="m">Adding ${rs(Q.reduce((a,x)=>a+x.want,0))} in total would keep these meters going for ${e(S.cover)} days. Update old balances first.</p>`:''}</div>${btn('add','meter','Add meter')}</div>
 <section class="ml">${Q.length?`<div class="mh" aria-hidden="true">${H.map(h=>`<span>${h}</span>`).join('')}</div>`:''}${Q.map(row).join('')||none('No meters here.')}${mine('meters').filter(m=>m.off).map(m=>`<div class="row pl"><small>${mark(m.ws)}${e(m.name)} (${e(m.no)}) is hidden</small>${btn('track',m.id,'Show again','t')}</div>`).join('')}</section>
 `},
gst(){
 const P=S.returns.filter(r=>!r.filed).sort((a,b)=>a.due<b.due?-1:1),D=S.returns.filter(r=>r.filed).sort((a,b)=>a.filed<b.filed?1:a.filed>b.filed?-1:0);
 return`<div class="top"><h1>GST</h1>${btn('add','ret','Add return','go')}</div>
 <div class="two"><section><h2 style="margin-bottom:12px">Returns to file</h2>${P.map(retRow).join('')||none('No returns to file.')}${S.returns.length?'':`<p class="m" style="margin-bottom:10px">File every month? This adds GSTR-1, due on the 11th, and GSTR-3B, due on the 20th. You can change the dates.</p>${btn('gststart','','Add monthly GSTR-1 and GSTR-3B')}`}</section>
 <section><h2 style="margin-bottom:12px"><label for="nn">Notes to remember</label></h2>${notesView()}
 <h2 style="margin:26px 0 12px;border-top:3px solid;padding-top:14px">GST calculator</h2><div class="f"><label>Amount (₹)<input id="ga" inputmode="decimal" autocomplete="off" value="${e(ui.ga)}"></label><label>GST rate<select id="gr">${opts(GRATE.map(r=>[r,r+'%']),ui.gr)}</select></label><label>The amount is<select id="gm">${opts([['add','Without GST'],['in','With GST included']],ui.gm)}</select></label></div><div id="go" role="status">${gstOut()}</div></section></div>
 <section><h2 style="margin-bottom:12px">Filed</h2>${D.map(retRow).join('')||none('Nothing filed yet.')}</section>`},
stock(){return stockView()},
consignment(){
 const q=ui.bq.toLowerCase(),B=mine('bilties').filter(b=>(ui.bst==='All'||(ui.bst==='Open'?b.status!=='Delivered':b.status===ui.bst))&&(!q||[b.lr,b.party,b.transporter,b.invoice,b.from,b.to].join(' ').toLowerCase().includes(q))).sort((a,b)=>ST.indexOf(a.status)-ST.indexOf(b.status)||(a.date<b.date?-1:1)),n=mine('bilties').filter(b=>b.status==='Pending').length;
 return`<div class="top"><div><h1>Consignments</h1><p class="m" style="margin-top:8px">${n} awaited from transporters</p></div>${btn('add','bilty','Add consignment','go')}</div><section><div class="f"><select id="bst" aria-label="Status">${opts([['Open','All not delivered'],...ST,['All','Everything']],ui.bst)}</select><input id="bq" type="search" aria-label="Search consignments" placeholder="Party, LR, invoice or city" value="${e(ui.bq)}"></div>${B.map(biltyRow).join('')||none('No consignments match.')}</section>`},
todo(){
 const D=mine('todos').sort((a,b)=>a.done-b.done),rows=w=>D.filter(t=>t.ws===w).map(todoRow).join('')||none('Nothing to do.');
 return`<div class="top"><h1>To do</h1>${btn('add','todo','Add to-do','go')}</div><section>${ws==='all'?`<div class="cols"><div><h2>Business</h2>${rows('business')}</div><div><h2>Personal</h2>${rows('personal')}</div></div>`:rows(ws)}</section>`}};

function render(){
 const f=document.activeElement?.id,ss=document.activeElement?.selectionStart;
 if(!$('ws').firstChild)$('ws').innerHTML='<i></i>'+SCOPES.map(([w,l])=>`<a data-ws="${w}">${l}</a>`).join('');
 $('ws').style.setProperty('--i',SCOPES.findIndex(x=>x[0]===ws));
 for(const a of $('ws').querySelectorAll('a')){const w=a.dataset.ws;a.href=`#${w}-${VIEWS[w].some(v=>v[0]===view)?view:'today'}`;w===ws?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current')}
 $('nav').innerHTML=VIEWS[ws].map(([k,l])=>`<a href="#${ws}-${k}"${k===view?' aria-current="page"':''}>${l}</a>`).join('');
 $('main').innerHTML=V[view]();for(const x of document.querySelectorAll('.big'))x.style.setProperty('--c',Math.max(8,x.textContent.length));preview();
 const el=f&&$('main').contains($(f))&&$(f);if(el){el.focus();try{el.setSelectionRange(ss,ss)}catch{}}}
function gstOut(){const raw=ui.ga.replace(/[₹,\s]/g,''),a=Number(raw),r=+ui.gr;if(!raw)return'<p class="m">Type an amount to see the GST.</p>';if(!isFinite(a)||a<0)return'<p class="err">Type the amount as a number, for example 1500</p>';
 const base=ui.gm==='in'?r2(a/(1+r/100)):r2(a),tax=ui.gm==='in'?r2(a-base):r2(a*r/100),c=r2(tax/2),l=(k,v,b)=>`<div class="row pl"><span>${k}</span><span class="end">${b?`<b>${rs(v)}</b>`:rs(v)}</span></div>`;
 return l('Without GST',base)+l(`GST ${r}%`,tax)+l('With GST',r2(base+tax),1)+`<p class="m">Same state: CGST ${rs(c)} and SGST ${rs(r2(tax-c))}. Another state: IGST ${rs(tax)}.</p>`}
function preview(){const i=$('qi');if(!i)return;const x=quick(i.value);$('qp').textContent=!i.value?'':x?`${rs(x.amount)}, ${x.category}, from ${acc(x.account).name}${x.date===today()?'':', yesterday'}`:'Include an amount, for example 450'}
const LAST='dash-view';
function route(){let last='';try{last=localStorage.getItem(LAST)||''}catch{}
 const m=(location.hash.slice(1)||last).split('-'),was=ws,seen=view;m[1]=OLD[m[1]]||m[1];if(VIEWS[m[0]]){if(m[0]!==ws){ui.cat='';ui.q='';ui.quick=''}ws=m[0];view=VIEWS[ws].some(v=>v[0]===m[1])?m[1]:'today';if(view!==seen){ui.cat='';ui.q=''}}try{localStorage.setItem(LAST,ws)}catch{}
 render();if(was===ws||view==='today')scrollTo(0,0)}

/* ---- forms: [field, label, type, options, required] ---- */
const accs=all=>S.accounts.filter(a=>all||a.ws===ws).sort((a,b)=>(a.prio||1e9)-(b.prio||1e9)).map(a=>[a.id,accName(a)+(all?`, ${a.ws}`:'')]);
const side=()=>ws==='all'?[['ws','Belongs to','select',SIDES]]:[];
/* start a new entry from an account on the screen being viewed */
function pair(){const A=mine('accounts'),a=A.find(x=>kindOf(x)===view)||A[0];return{account:a?.id,to:A.find(x=>x!==a&&x.ws===a.ws)?.id}}
const F={
item:{t:'item',k:'items',f:()=>[['name','Item name and size','text',0,1],['pkts','Packets in one bag, 0 if not known yet','number'],['kg','Kg in one bag, 0 if not known yet','number']],d:()=>({name:'',pkts:0,kg:0})},
count:{f:()=>[['godown','Godown','select',GOD.map(g=>[g[0],g[1]])],['actual','Bags actually there','number',0,1],['note','Reason','text']],d:()=>({godown:ui.sg==='all'?'main':ui.sg,actual:'',note:''})},
bill:{t:'bill',k:'bills',f:()=>{const b=open?.id&&S.bills.find(x=>x.id===open.id);return[['name','Name','text',0,1],...side(),['type','Type','select',!b||BTYPE.includes(b.type)?BTYPE:[b.type,...BTYPE]],['amount','Amount (₹)','number',0,1],['due','Next due date','date',0,1],['every','Repeats','select',EVERY],['remind','Start reminding','select',REM],['ref','Consumer or policy number','text'],...(b?.note?[['note','Notes','area']]:[])]},d:()=>({type:'Other',due:today(),every:'m1',remind:3,outstanding:0,rate:0,done:false,note:'',ws:home()})},
ret:{t:'GST return',k:'returns',f:()=>{const r=open?.id&&S.returns.find(x=>x.id===open.id);return[['name','Return','select',RTYPE],['month','For the month, or last month of the period','month',0,1],['due','Due date','date',0,1],...(r?[['day','Usual due day, for the next ones','number',0,1]]:[]),['every','Repeats','select',REVERY],['remind','Start reminding','select',REM],...(r?.filed?[['filed','Filed on','date'],['amount','Tax paid (₹)','number'],['ref','ARN','text']]:[]),['note','Notes','area']]},d:()=>({name:'GSTR-1',month:addM(today().slice(0,8)+'01',-1).slice(0,7),due:'',every:'m1',remind:3,filed:'',amount:0,ref:'',note:''})},
file:{f:()=>[['filed','Filed on','date',0,1],['amount','Tax paid (₹), if any','number'],['ref','ARN','text'],['note','Notes','area']]},
txn:{t:'entry',k:'txns',f:()=>[['kind','Kind','select',[['expense','Expense'],['income','Money in'],['transfer','Transfer between accounts']]],['amount','Amount (₹)','number',0,1],['account','Account','select',accs(1)],['to','Transfer to','select',accs(1)],['category','Category','select',CATS.all],['date','Date','date',0,1],['note','Note','text']],d:()=>({kind:'expense',...pair(),date:today(),category:CATS[home()][0]})},
/* an entry made by a bill, a recharge or a balance correction: what it belongs to stays fixed */
fixed:{t:'entry',k:'txns',f:()=>[['amount',S.txns.find(t=>t.id===open.id)?.kind==='adjust'?'Amount (₹), with a minus if the balance went down':'Amount (₹)','number',0,1],['account','Account','select',accs(1)],['date','Date','date',0,1],['note','Note','text']]},
account:{t:'account',k:'accounts',f:()=>[['name','Name','text',0,1],...side(),['type','Type','select',['Cash','Bank','Other']],['opening','Opening balance (₹)','number'],['bank','Bank name','text'],['no','Account number','text'],['branch','Branch name','text'],['ifsc','IFSC code','text'],['kind','Account type','select',[['','Not given'],'Savings account','Current account','Overdraft','Cash credit','Other']],['prio','Place in the list, 1 is first, 0 for none','number']],d:()=>({type:view==='cash'?'Cash':'Bank',opening:0,bank:'',no:'',branch:'',ifsc:'',kind:'',prio:0,ws:home()})},
todo:{t:'to-do',k:'todos',f:()=>[['text','What needs doing','text',0,1],...side()],d:()=>({list:'General',done:false,ws:home()})},
bilty:{t:'consignment',k:'bilties',f:()=>[['party','Party','text',0,1],['transporter','Transporter','text',0,1],['lr','LR number','text'],['date','Dispatch date','date',0,1],['from','From','text'],['to','To','text'],['invoice','Invoice','text'],['packages','Packages','number'],['freight','Freight (₹)','number'],['terms','Freight terms','select',['To pay','Paid']],['status','Status','select',ST]],d:()=>({date:today(),packages:1,freight:0,terms:'To pay',status:'Pending',ws:'business'})},
meter:{t:'meter',k:'meters',f:()=>[['name','Nickname','text',0,1],['holder','Name on the connection','text'],['no','Consumer number','text',0,1],['mno','Meter number','text'],['load','Contracted load (kW)','number'],['solar','Solar installed on','date'],['ws','Belongs to','select',[['personal','Personal'],['business','Business']]],['prio','Priority, 1 is first, 0 for none','number'],['low','Own alert level (₹), 0 uses the shared one','number']],d:()=>({low:0,prio:0,load:0,holder:'',mno:'',solar:'',off:false,from:'',why:'',note:'',alert:'',ws:home()})},
recharge:{f:()=>[['amount','Amount (₹)','number',0,1],['account','Paid from','select',accs(1)],['date','Date','date',0,1],['inc','Is it in the balance shown?','select',[['no','No, add it'],['yes','Yes, already included']]]]},
mbill:{f:()=>[['month','Bill month','month',0,1],['cost','Bill amount (₹)','number',0,1],['units','Units used','number'],['days','Number of days','number',0,1],['recharge','Recharged that month (₹)','number'],['close','Final balance on the statement (₹)','number'],['exported','Solar units sent to grid','number'],['banked','Solar units left over','number']]},
pay:{f:()=>[['amount','Amount paid (₹)','number',0,1],['account','Paid from','select',accs(1)],['date','Date paid','date',0,1]]},
fix:{f:()=>[['amount','Actual balance now (₹)','number',0,1]]}};
const monthDays=k=>new Date(+k.slice(0,4),+k.slice(5),0).getDate();
function form(type,id,vals){
 const c=F[type],rec=id&&c.k?S[c.k].find(x=>x.id===id):null;if(id&&c.k&&!rec)return;
 if(type==='txn'&&rec&&(rec.bill||rec.meter||rec.kind==='adjust'))return form('fixed',id);
 const lock=type==='fixed';
 const b=type==='pay'&&S.bills.find(x=>x.id===id),a=type==='fix'&&acc(id),rx=type==='file'&&S.returns.find(x=>x.id===id);
 const mr=type==='recharge'&&meter(S.meters.find(x=>x.id===id));
 const lm=addM(today().slice(0,8)+'01',-1).slice(0,7);
 const v=vals||rec||(rx?{...rx,filed:today(),amount:rx.amount||''}:type==='mbill'?{month:lm,days:monthDays(lm)}:mr?{amount:mr.want||'',account:firstAcc(mr.m.ws),date:today(),inc:mr.rose?'yes':'no'}:b?{amount:b.amount,account:firstAcc(b.ws),date:today()}:a?{amount:bal(id)}:c.d());
 open={type,id};
 const bm=type==='mbill'&&S.meters.find(x=>x.id===id);
 const h=rx?`${rx.name} for ${monthName(rx.month)} filed`:type==='count'?`Correct count: ${item(id).name}`:bm?`${bm.name}: add a month`:mr?`Recharge ${mr.m.name}, ${mr.m.no}`:b?`Pay ${b.name}`:a?`Update balance: ${accName(a)}`:(id?'Edit ':'Add ')+c.t;
 $('frm').innerHTML=`<h2 id="dh">${e(h)}</h2>`+(lock?`<p>${rec.meter?'This is an electricity recharge. A new amount also changes the meter balance, and deleting it takes it off the meter.':rec.bill?'This is a bill payment. Deleting it marks that bill unpaid again.':'This is a balance correction. Deleting it restores the earlier balance.'}</p>`:'')+c.f().map(([k,l,t,o])=>`<label id="l_${k}"${t==='area'?' class="full"':''}>${l}${t==='area'?`<textarea id="f_${k}" rows="3" maxlength="1000">${e(v[k])}</textarea>`:t==='select'?`<select id="f_${k}">${opts(o,v[k])}</select>`:`<input id="f_${k}" type="${t}"${t==='number'?' step="any" inputmode="decimal"':''} value="${e(v[k])}" autocomplete="off">`}</label>`).join('')+
 (mr?'<p class="m">This records a recharge you have already made. It does not pay APDCL.</p>':'')+
 (rx&&rx.every!=='0'?'<p class="m">The next one is added for you.</p>':'')+
 (type==='meter'&&id&&logs(id).length?`<div class="full"><b>History</b>${logs(id).reverse().slice(0,8).map(x=>`<div class="row pl"><span>${nice(iso(new Date(x.at)))}, ${x.kind==='check'?'balance':'recharge'}</span><span class="end">${rs(x.amount)}<button type="button" class="t" data-act="dellog" data-id="${e(x.id)}">Remove</button></span></div>`).join('')}</div>`:'')+
 `<p class="err" id="fe" role="alert"></p><div class="btns full"><button class="go">${b?'Mark paid':mr?'Record recharge':rx?'Mark filed':'Save'}</button>${rec?`<button type="button" class="t" data-act="del">Delete</button>`:''}${type==='meter'&&rec?'<button type="button" class="t" data-act="hide">Hide</button>':''}</div>`;
 shape();if(!$('dlg').open)$('dlg').showModal()}
/* ---- stock ----
   Every change is a challan with one move per item, and stock is the sum of the moves.
   An entry can be edited, deleted, or cancelled so that it stays in the history without counting. */
const UNDO=15000;
const GOD=[['main','Main godown','Main'],['dubai','Dubai godown','Dubai'],['store','Store godown','Store']];
const gn=g=>GOD.find(x=>x[0]===g)?.[1]||'';
const item=id=>S.items.find(x=>x.id===id);
const same=(a,b)=>a.trim().replace(/\s+/g,' ').toLowerCase()===b.trim().replace(/\s+/g,' ').toLowerCase();
const bags=n=>n.toLocaleString('en-IN')+(Math.abs(n)===1?' bag':' bags');
const kgs=n=>n.toLocaleString('en-IN',{maximumFractionDigits:2});
const KIND={received:'Goods received',sent:'Goods sent',transfer:'Stock transfer',opening:'Opening stock',count:'Count corrected'};
const chNo=c=>c.no?`Challan ${c.no}`:KIND[c.type];
const longDay=d=>dt(d).toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'});
const linesOf=c=>S.moves.filter(m=>m.challan===c.id);
const byName=(a,b)=>a.name.localeCompare(b.name,'en',{numeric:true});
const byTime=(a,b)=>a.date<b.date?-1:a.date>b.date?1:a.at-b.at;
function stockNow(skip){const C=new Map(S.challans.filter(c=>!c.off&&c.id!==skip).map(c=>[c.id,c])),q={};for(const i of S.items)q[i.id]={main:0,dubai:0,store:0};
 for(const m of S.moves){const c=C.get(m.challan),r=q[m.item];if(!c||!r)continue;if(c.to&&!c.past)r[c.to]+=m.qty;if(c.from)r[c.from]-=m.qty}return q}
/* the first day on which a godown would go below zero, or null */
function shortage(challans,moves){const C=new Map(challans.filter(c=>!c.off).map(c=>[c.id,c])),day={};
 for(const m of moves){const c=C.get(m.challan);if(!c)continue;for(const[g,s]of[[c.past?'':c.to,1],[c.from,-1]])if(g){const k=m.item+'|'+g;day[k]??={};day[k][c.date]=(day[k][c.date]||0)+s*m.qty}}
 for(const k in day){let n=0;for(const d of Object.keys(day[k]).sort()){const was=n;n+=day[k][d];if(n<0){const[i,g]=k.split('|');return{i,g,d,n,was}}}}return null}
const path=c=>c.type==='received'?`${c.party?e(c.party)+' to ':'Into '}${gn(c.to)}`:c.type==='sent'?`${gn(c.from)} to ${e(c.party)}`:c.type==='transfer'?`${gn(c.from)} to ${gn(c.to)}`:gn(c.to);
let zero='no';try{zero=localStorage.getItem('stock-zero')==='yes'?'yes':'no'}catch{} // whether items with no bags are listed, remembered on this device
/* the items on the list, after the godown, search and zero choices */
function stockList(){
 const q=stockNow(),all=S.items.map(i=>({i,q:q[i.id],t:q[i.id].main+q[i.id].dubai+q[i.id].store})),sumOf=f=>all.reduce((n,x)=>n+f(x),0),g=ui.sg;
 const found=all.filter(x=>ui.sq.toLowerCase().split(/\s+/).every(w=>x.i.name.toLowerCase().includes(w))).sort((a,b)=>byName(a.i,b.i)),L=found.filter(x=>zero==='yes'||(g==='all'?GOD.some(([k])=>x.q[k]):x.q[g])),hid=found.length-L.length;
 return{all,found,L,hid,g,sumOf}}
function stockView(){
 const{all,L,hid,g,sumOf}=stockList();
 const per=v=>`<td>${v?kgs(v):'<span class="z">–</span>'}</td>`;
 const n=v=>v?v.toLocaleString('en-IN'):'<span class="z">0</span>';
 const words=ui.cq.toLowerCase().split(/\s+/),H=S.challans.filter(c=>(ui.ct==='all'||c.type===ui.ct)&&(!ui.cq||words.every(w=>[c.no&&'challan '+c.no,longDay(c.date),c.party,c.transporter,c.lr,c.vehicle,c.driver,c.assistant,c.note,gn(c.from),gn(c.to),...linesOf(c).map(m=>item(m.item)?.name)].join(' ').toLowerCase().includes(w)))).sort((a,b)=>byTime(b,a));
 return`<div class="top"><div><h1>Stock</h1><p style="margin-top:8px">${GOD.map(([k,,s])=>`${s} ${bags(sumOf(x=>x.q[k]))}`).join(', ')}</p></div><div class="btns">${btn('stockpdf','','Stock PDF')}${btn('challan','transfer','Create challan','go')}</div></div>
 <section><div class="sh"><h2>Stock in hand</h2>${btn('add','item','Add item')}</div>
 <div class="f"><select id="sg" aria-label="Godown">${opts([['all','All godowns'],...GOD.map(x=>[x[0],x[1]])],g)}</select><input id="sq" type="search" aria-label="Search items" placeholder="Search item or size" value="${e(ui.sq)}"><label class="tk"><input id="sz" type="checkbox"${zero==='yes'?' checked':''}>Show zero quantity</label></div>
 ${L.length?`<table class="sk"><thead><tr><th scope="col">Item</th><th scope="col">Pkt in a bag</th><th scope="col">Kgs in a bag</th>${GOD.map(x=>`<th scope="col">${x[2]}</th>`).join('')}<th scope="col">Total</th></tr></thead><tbody>${L.map(x=>`<tr><th scope="row"><button class="edit" data-act="item" data-id="${e(x.i.id)}">${e(x.i.name)}</button></th>${per(x.i.pkts)}${per(x.i.kg)}${GOD.map(([k])=>`<td${g===k?' class="on"':''}>${n(x.q[k])}</td>`).join('')}<td><b>${x.t.toLocaleString('en-IN')}</b></td></tr>`).join('')}</tbody><tfoot><tr><th scope="row">${L.length} ${L.length===1?'item':'items'}</th><td></td><td></td>${GOD.map(([k])=>`<td>${L.reduce((a,x)=>a+x.q[k],0).toLocaleString('en-IN')}</td>`).join('')}<td>${L.reduce((a,x)=>a+x.t,0).toLocaleString('en-IN')}</td></tr></tfoot></table>`:none(hid?'No items with stock here.':S.items.length?'No items match.':'No items yet. Load your stock list from Settings, or add an item.')}${hid?`<p class="m" style="margin-top:10px">${hid} ${hid===1?'item':'items'} with zero quantity not shown.</p>`:''}</section>
 <section><h2 style="margin-bottom:12px">Challans and history</h2><div class="f"><select id="ct" aria-label="Kind">${opts([['all','Everything'],...Object.entries(KIND)],ui.ct)}</select><input id="cq" type="search" aria-label="Search challans" placeholder="Search item, party, LR or date" value="${e(ui.cq)}"></div>
 ${H.length?`<table class="hs"><thead><tr>${['Date','Challan no.','Total bags','From','To','Items','PDF','Edit','Delete'].map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${H.slice(0,100).map((c,n)=>{const l=linesOf(c),t=l.reduce((a,m)=>a+m.qty,0),v=x=>`<button class="edit" data-act="view" data-id="${e(c.id)}" aria-label="Open ${chNo(c)}, ${nice(c.date)}">${x}</button>`,b=(a,x)=>`<button class="t" data-act="${a}" data-id="${e(c.id)}" aria-label="${x} ${chNo(c)}, ${nice(c.date)}">${x}</button>`,sh=k=>GOD.find(x=>x[0]===k)?.[2];
  return`<tr class="${c.off?'done':''}${n&&H[n-1].date.slice(0,7)!==c.date.slice(0,7)?' mo':''}"><td>${v(nice(c.date))}</td><td>${c.no?v(c.no):'–'}</td><td><b>${c.type==='count'&&t>0?'+':''}${t.toLocaleString('en-IN')}</b></td><td>${c.from?sh(c.from):e(c.type==='received'&&c.party||KIND[c.type])}</td><td>${c.to?sh(c.to):e(c.party)}</td><td>${l.length}</td><td>${b('chpdf','PDF')}</td><td>${c.off?'<span class="tag r">Cancelled</span>':b('chedit','Edit')}</td><td>${b('chdel','Delete')}</td></tr>`}).join('')}</tbody></table>`:none('Nothing here yet.')}${H.length>100?`<p class="m" style="margin-top:10px">Showing the latest 100 of ${H.length}. Search to find older ones.</p>`:''}</section>`}
function show(html,wide){open=null;$('dlg').className=wide?'wide':'';$('frm').innerHTML=html;if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0}
/* a PDF file; text it cannot write, such as Hindi or Assamese, goes to the print window, which can also save a PDF */
function pdfOut(d){if(pdfCan(d)){savePdf(d);return toast(`${d.name}.pdf saved`)}
 const tr=(r,t)=>`<tr>${r.map(x=>`<${t}>${e(x)}</${t}>`).join('')}</tr>`;$('print').innerHTML=`<div class="ch">${d.stamp?`<p class="void">${e(d.stamp)}</p>`:''}<div class="cht"><strong>${e(d.title)}</strong><div>${d.right.map(e).join('<br>')}</div></div><div class="chi">${d.info.filter(x=>x[1]).map(([k,v])=>`<div><span>${e(k)}</span><b>${e(v)}</b></div>`).join('')}</div><table class="any"><thead>${tr(d.cols.map(c=>c.t),'th')}</thead><tbody>${d.rows.map(r=>tr(r,'td')).join('')}</tbody><tfoot>${tr(d.total,'td')}</tfoot></table></div>`;window.print()}
const num=v=>v.toLocaleString('en-IN');
function challanPdf(id){const c=S.challans.find(x=>x.id===id),l=linesOf(c),W=l.map(m=>r2((item(m.item)?.kg||0)*m.qty)),kg=W.some(Boolean),add=a=>a.reduce((x,y)=>x+y,0);
 pdfOut({name:`${c.no?`challan-${c.no}`:KIND[c.type].toLowerCase().replace(/ /g,'-')}-${c.date}`,title:c.no?KIND[c.type]+' challan':KIND[c.type],right:[...(c.no?[`Challan no. ${c.no}`]:[]),longDay(c.date)],stamp:c.off?`CANCELLED on ${longDay(iso(new Date(c.off)))}`:'',
  info:[['From',c.type==='received'?c.party:gn(c.from)],[c.from||c.type==='received'?'To':'Godown',c.type==='sent'?c.party:gn(c.to)],['Transporter',c.transporter],['LR number',c.lr],['Vehicle number',c.vehicle],['Driver',c.driver],['Assistant',c.assistant],['Note',c.note]],
  cols:[{t:'No.',w:8,a:'r'},{t:'Item',w:64},{t:'Bags',w:13,a:'r'},...(kg?[{t:'Kg',w:15,a:'r'}]:[])],rows:l.map((m,n)=>[n+1,item(m.item)?.name,num(m.qty),...(kg?[W[n]?kgs(W[n]):'']:[])]),
  total:['','Total',num(add(l.map(m=>m.qty))),...(kg?[W.every(Boolean)?kgs(r2(add(W))):'']:[])],sign:c.no?['Prepared by','Received by']:null})}
/* exactly the items listed on the screen */
function stockPdf(){const{L,g}=stockList(),G=g==='all'?GOD:GOD.filter(x=>x[0]===g),pk=L.some(x=>x.i.pkts),kg=L.some(x=>x.i.kg),sum=k=>num(L.reduce((a,x)=>a+(k?x.q[k]:x.t),0));
 if(!L.length)return toast('There are no items to put in the PDF');
 pdfOut({name:`stock-${g==='all'?'':g+'-'}${today()}`,title:'Stock in hand',right:[longDay(today()),new Date().toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'})],
  info:[['Godown',g==='all'?'All godowns':gn(g)],['Items',num(L.length)],['Total bags',sum(g==='all'?'':g)],['Search',ui.sq]],
  cols:[{t:'No.',w:7,a:'r'},{t:'Item',w:52},...(pk?[{t:'Pkt in a bag',w:9,a:'c'}]:[]),...(kg?[{t:'Kgs in a bag',w:9,a:'c'}]:[]),...G.map(x=>({t:g==='all'?x[2]:'Bags',w:9,a:'r'})),...(g==='all'?[{t:'Total',w:10,a:'r',b:1}]:[])],
  rows:L.map((x,n)=>[n+1,x.i.name,...(pk?[x.i.pkts?kgs(x.i.pkts):'']:[]),...(kg?[x.i.kg?kgs(x.i.kg):'']:[]),...G.map(([k])=>num(x.q[k])),...(g==='all'?[num(x.t)]:[])]),
  total:['','Total',...(pk?['']:[]),...(kg?['']:[]),...G.map(([k])=>sum(k)),...(g==='all'?[sum()]:[])]})}
/* one item: what is where, and every movement with the balance after it */
function itemView(id){const i=item(id),q=stockNow()[id],bal={main:0,dubai:0,store:0},R=[];
 for(const c of S.challans.filter(c=>linesOf(c).some(m=>m.item===id)).sort(byTime)){const k=linesOf(c).filter(m=>m.item===id).reduce((a,m)=>a+m.qty,0);
  if(!c.off){if(c.to&&!c.past)bal[c.to]+=k;if(c.from)bal[c.from]-=k}
  R.push(`<div class="row pl${c.off?' done':''}"><div><button type="button" class="edit" data-act="view" data-id="${e(c.id)}">${chNo(c)}, ${nice(c.date)}</button><br><small>${c.no?KIND[c.type]+' · ':''}${path(c)}</small></div><div class="end"><span>${c.off?'<span class="tag r">Cancelled</span>':`${c.type==='transfer'&&!c.past?'':c.from||k<0?'−':'+'}${Math.abs(k)}<br><small>${[c.from,c.past?'':c.to].filter(Boolean).map(g=>`${GOD.find(x=>x[0]===g)[2]} ${bal[g]}`).join(', ')}</small>`}</span></div></div>`)}
 show(`<h2 id="dh" tabindex="-1" autofocus style="outline:0">${e(i.name)}</h2><p>${GOD.map(([k,,s])=>`${s} ${q[k]}`).join(', ')}. ${i.pkts?`${kgs(i.pkts)} ${i.pkts===1?'packet':'packets'} a bag. `:''}${i.kg?`${kgs(i.kg)} kg a bag, ${kgs((q.main+q.dubai+q.store)*i.kg)} kg in all.`:'Weight not added yet.'}</p><div class="btns full"><button type="button" data-act="itemedit" data-id="${e(id)}">Edit name, packets or kg</button><button type="button" data-act="count" data-id="${e(id)}">Correct count</button></div><div class="full"><b>History, latest first</b>${R.reverse().join('')||none('No movements yet.')}</div>`)}
/* the printed copy, also shown on screen */
function sheet(c){const l=linesOf(c),t=l.reduce((a,m)=>a+m.qty,0),W=l.map(m=>(item(m.item)?.kg||0)*m.qty),row=(k,v)=>v?`<div><span>${k}</span><b>${e(v)}</b></div>`:'';
 return`<div class="ch">${c.off?`<p class="void">CANCELLED on ${longDay(iso(new Date(c.off)))}</p>`:''}<div class="cht"><strong>${c.no?KIND[c.type]+' challan':KIND[c.type]}</strong><div>${c.no?`<b>Challan no. ${c.no}</b><br>`:''}${longDay(c.date)}</div></div>
 <div class="chi">${row('From',c.type==='received'?c.party:gn(c.from))}${row(c.from||c.type==='received'?'To':'Godown',c.type==='sent'?c.party:gn(c.to))}${row('Transporter',c.transporter)}${row('LR number',c.lr)}${row('Vehicle number',c.vehicle)}${row('Driver',c.driver)}${row('Assistant',c.assistant)}${row('Note',c.note)}</div>
 <table><thead><tr><th>No.</th><th>Item</th><th>Bags</th><th>Kg</th></tr></thead><tbody>${l.map((m,n)=>`<tr><td>${n+1}</td><td>${e(item(m.item)?.name)}</td><td>${m.qty}</td><td>${W[n]?kgs(W[n]):''}</td></tr>`).join('')}</tbody><tfoot><tr><td></td><td>Total</td><td>${t}</td><td>${W.length&&W.every(Boolean)?kgs(r2(W.reduce((a,b)=>a+b,0))):''}</td></tr></tfoot></table>
 ${c.no?'<div class="sig"><span>Prepared by</span><span>Received by</span></div>':''}</div>`}
function challanView(id,ask){const c=S.challans.find(x=>x.id===id);
 show(`<h2 id="dh" tabindex="-1" autofocus style="outline:0">${chNo(c)}</h2><div class="full">${sheet(c)}</div>${c.past?`<p class="m full">Old challan. These bags left ${gn(c.from)}, but were not added to ${gn(c.to)}.</p>`:''}<p class="err" id="fe" role="alert">${ask?'Cancel this? The stock goes back to what it was, and the entry stays in the history.':''}</p><div class="btns full">${ask?`<button type="button" class="go" data-act="void" data-id="${e(id)}">Yes, cancel it</button><button type="button" data-act="view" data-id="${e(id)}">Keep it</button>`:`<button type="button" class="go" data-act="print" data-id="${e(id)}">Print</button><button type="button" data-act="chpdf" data-id="${e(id)}">Download PDF</button>${c.off?'':`<button type="button" class="t" data-act="chedit" data-id="${e(id)}">Edit</button>`}<button type="button" class="t" data-act="chdel" data-id="${e(id)}">Delete</button>${c.off||c.type==='opening'?'':`<button type="button" class="t" data-act="askvoid" data-id="${e(id)}">Cancel this ${c.no?'challan':'entry'}</button>`}`}</div>`,1)}
const lineRow=(name='',qty='')=>`<div class="ln"><input class="li" list="dl_i" placeholder="Item" aria-label="Item" autocomplete="off" value="${e(name)}"><input class="lq" type="number" step="1" placeholder="Bags" aria-label="Bags" value="${e(qty)}"><button type="button" class="t" data-act="lnx" aria-label="Remove this item">✕</button><small class="lh"></small></div>`;
/* a new challan, or an existing one (c) to edit. d is what was typed before the kind was changed */
function challanForm(type,c,d){
 const val=k=>c||d?.[k]?`value="${e((c||d)[k])}" `:'';
 const list=(id,a)=>`<datalist id="${id}">${[...new Set(a.filter(Boolean))].sort().map(x=>`<option value="${e(x)}"></option>`).join('')}</datalist>`,g=(k,l,o,v)=>`<label>${l}<select id="s_${k}">${opts([...(v?[]:[['','Choose godown']]),...GOD.filter(x=>o.includes(x[0])).map(x=>[x[0],x[1]])],v)}</select></label>`,t=(k,l,x='')=>`<label>${l}<input id="s_${k}" autocomplete="off" ${val(k)}${x}></label>`,any=['main','dubai','store'];
 show(`<h2 id="dh">${c?`Edit ${chNo(c).toLowerCase()}, ${nice(c.date)}`:'Create challan'}</h2>${c?'':`<label class="full">Kind of challan<select id="s_kind">${opts(['transfer','received','sent'].map(k=>[k,KIND[k]]),type)}</select></label>`}<label>Date<input id="s_date" type="date" value="${c?c.date:d?d.date:today()}" max="${today()}"></label>${type==='received'?g('to','Received at',any,c?.to):type==='sent'?g('from','Sent from',['main','store'],c?.from):type==='transfer'?g('from','From',any,c?c.from:'dubai')+g('to','To',any,c?c.to:'main'):g('to','Godown',any,c?.to)}
 ${type==='received'?t('party','Received from','list="dl_p"'):type==='sent'?t('party','Sent to','list="dl_p"'):''}${type!=='received'&&type!=='sent'?'':t('transporter','Transporter','list="dl_t"')+t('lr','LR number')}${type==='opening'||type==='count'?'':t('vehicle','Vehicle number','list="dl_v"')}${type==='transfer'?t('driver','Driver name','list="dl_d"')+t('assistant','Assistant name','list="dl_a"'):''}${t('note','Note','maxlength="250"')}
 <div class="full" id="lines"><b>${type==='count'?'Items, with the bags added or, with a minus sign, taken off':'Items'}</b>${c?linesOf(c).map(m=>lineRow(item(m.item)?.name,m.qty)).join(''):d?d.lines.map(x=>lineRow(...x)).join(''):lineRow()}</div><div class="btns full"><button type="button" class="plus" data-act="lna" aria-label="Add another item" title="Add another item">+</button><b id="lt" style="align-self:center"></b></div>
 ${['vehicle','driver','assistant'].map(k=>list('dl_'+k[0],S.challans.map(c=>c[k]))).join('')}${list('dl_i',S.items.map(i=>i.name))}${list('dl_p',S.challans.filter(c=>c.type===type).map(c=>c.party))}${list('dl_t',[...S.challans,...S.bilties].map(c=>c.transporter))}
 <p class="err" id="fe" role="alert"></p><div class="btns full"><button class="go">${c?'Save changes':'Save challan'}</button></div>`,1);
 open={type:'challan',id:type,edit:c?.id};if(c||d)hints()}
/* another kind was picked: show its boxes and keep what was typed */
function switchKind(){const d={lines:formLines().map(x=>[x.name,x.raw])};for(const k of['date','party','transporter','lr','vehicle','driver','assistant','note'])d[k]=$('s_'+k)?.value??open.kept?.[k];
 const was=open.id,type=$('s_kind').value;if(was!==type&&(was==='received'||was==='sent'))d.party='';challanForm(type,null,d);open.kept=d;$('s_kind').focus()}
const addsItems=t=>t==='received'||t==='opening';
const formLines=()=>[...document.querySelectorAll('.ln')].map(d=>({d,name:d.querySelector('.li').value.trim().replace(/\s+/g,' '),raw:d.querySelector('.lq').value,qty:+d.querySelector('.lq').value}));
function hints(){const q=stockNow(open.edit),from=$('s_from')?.value,L=formLines();for(const x of L){const i=x.name&&S.items.find(i=>same(i.name,x.name)),h=x.d.querySelector('.lh');
  h.textContent=!x.name?'':!i?(addsItems(open.id)?'New item, it will be added':'Not on the list'):from?`${bags(q[i.id][from])} in ${gn(from)}`:'';h.classList.toggle('err',!!x.name&&(!i&&!addsItems(open.id)||!!i&&!!from&&x.qty>q[i.id][from]))}
 const t=L.reduce((a,x)=>a+(x.name&&x.qty?x.qty:0),0);$('lt').textContent=t?`Total ${bags(t)}`:''}
function saveChallan(){
 const type=open.id,old=S.challans.find(x=>x.id===open.edit),v=k=>$('s_'+k)?.value.trim()||'',err=m=>{$('fe').textContent=m};
 const c={id:old?.id||uid(),type,no:old?.no||0,date:v('date'),from:v('from'),to:v('to'),party:v('party'),transporter:v('transporter'),lr:v('lr'),vehicle:v('vehicle'),driver:v('driver'),assistant:v('assistant'),note:v('note'),at:old?.at||Date.now(),off:0,past:!!old?.past};
 if(!c.date||c.date>today())return err('Choose a date, today or earlier.');
 if(type!=='sent'&&!c.to||(type==='sent'||type==='transfer')&&!c.from)return err('Choose the godown.');
 if(type==='transfer'&&c.from===c.to)return err('Choose two different godowns.');
 if(type==='sent'&&!c.party)return err('Type who the goods are sent to.');
 const L=formLines().filter(x=>x.name||x.raw),add=[],mv=[];if(!L.length)return err('Add at least one item.');
 for(const x of L){if(!x.name)return err('One line has bags but no item.');if(!(type==='count'?x.qty:x.qty>0)||x.qty%1||Math.abs(x.qty)>1e6)return err(`Type whole bags for ${x.name}.`);
  let i=[...S.items,...add].find(i=>same(i.name,x.name));if(!i){if(!addsItems(type))return err(`${x.name} is not on the item list. Pick a name from the list.`);i={id:uid(),name:x.name,pkts:0,kg:0};add.push(i)}
  if(mv.some(m=>m.item===i.id))return err(`${i.name} is there twice. Put it on one line.`);mv.push({id:uid(),challan:c.id,item:i.id,qty:x.qty})}
 const C=S.challans.filter(x=>x.id!==c.id),M=S.moves.filter(m=>m.challan!==c.id),s=shortage([...C,c],[...M,...mv]);
 if(s&&s.g===c.from)s.was=s.n+(mv.find(m=>m.item===s.i)?.qty||0); // what was there that day without this challan
 if(s)return err(s.was<0||!mv.some(m=>m.item===s.i)||old&&c.from!==s.g?usedText(s):shortText(s,stockNow(old?.id)));
 if(!old)c.no=1+Math.max(0,...C.map(x=>x.no)); // one series, never restarted
 commit(old?'Changes saved':`Challan ${c.no} saved`,()=>{S.items.push(...add);if(old)S.challans[S.challans.indexOf(old)]=c;else S.challans.push(c);S.moves=[...M,...mv]},UNDO);challanView(c.id)}
const usedText=s=>`Later entries have already used this stock: ${item(s.i).name} in ${gn(s.g)} would be ${bags(-s.n)} short.`;
function deleteChallan(id){const c=S.challans.find(x=>x.id===id),s=shortage(S.challans.filter(x=>x!==c),S.moves);
 if(s){const m='This cannot be deleted. '+usedText(s);if($('dlg').open&&$('fe'))$('fe').textContent=m;else toast(m,false,UNDO);return}
 if($('dlg').open)close();commit(`${chNo(c)} deleted`,()=>{S.challans=S.challans.filter(x=>x!==c);S.moves=S.moves.filter(m=>m.challan!==id)},UNDO)}
const shortText=(s,q)=>s.was<=q[s.i][s.g]&&s.d>=today()||s.was===q[s.i][s.g]?`Only ${bags(s.was)} of ${item(s.i).name} in ${gn(s.g)}.`:`On ${longDay(s.d)} there were only ${bags(s.was)} of ${item(s.i).name} in ${gn(s.g)}.`;
function saveCount(id,o){const d=o.actual-stockNow()[id][o.godown];close();if(!d)return toast('The count already matches');
 const c={id:uid(),type:'count',no:0,date:today(),from:'',to:o.godown,party:'',transporter:'',lr:'',vehicle:'',driver:'',assistant:'',note:o.note,at:Date.now(),off:0,past:false};
 commit('Count corrected',()=>{S.challans.push(c);S.moves.push({id:uid(),challan:c.id,item:id,qty:d})},UNDO)}
function voidChallan(id){const s=shortage(S.challans.map(c=>c.id===id?{...c,off:1}:c),S.moves);
 if(s){challanView(id);return $('fe').textContent='This cannot be cancelled. '+usedText(s)}
 commit('Cancelled',()=>S.challans.find(c=>c.id===id).off=Date.now(),UNDO);challanView(id)}
/* the buttons of the stock screens; returns false when the button is not one of them */
function stockAct(act,id,b){
 if(act==='challan')challanForm(id);else if(act==='item')itemView(id);else if(act==='view')challanView(id);
 else if(act==='itemedit'){$('dlg').className='';form('item',id)}else if(act==='count'){$('dlg').className='';form('count',id)}
 else if(act==='chedit'){const c=S.challans.find(x=>x.id===id);challanForm(c.type,c)}else if(act==='chdel')deleteChallan(id);
 else if(act==='askvoid')challanView(id,1);else if(act==='void')voidChallan(id);
 else if(act==='chpdf')challanPdf(id);else if(act==='stockpdf')stockPdf();
 else if(act==='print'){$('print').innerHTML=sheet(S.challans.find(c=>c.id===id));window.print()}
 else if(act==='lna'){$('lines').insertAdjacentHTML('beforeend',lineRow());$('lines').lastElementChild.querySelector('input').focus()}
 else if(act==='lnx'){const d=b.closest('.ln');if(document.querySelectorAll('.ln').length>1)d.remove();else d.querySelectorAll('input').forEach(x=>x.value='');hints()}
 else return false;return true}
$('frm').addEventListener('input',()=>open?.type==='challan'&&hints());
/* Enter moves along the lines instead of saving a half-typed challan */
$('frm').addEventListener('keydown',ev=>{const d=ev.target.closest?.('.ln');if(ev.key!=='Enter'||!d||ev.target.tagName!=='INPUT')return;ev.preventDefault();
 if(ev.target.classList.contains('li'))d.querySelector('.lq').focus();else if(d.nextElementSibling)d.nextElementSibling.querySelector('input').focus();else stockAct('lna')});
function hist(id){const m=S.meters.find(x=>x.id===id),B=billsOf(m),p=peak(m),mx=Math.max(...B.map(x=>x[2])),mn=k=>dt(k+'-01').toLocaleDateString('en-IN',{month:'short',year:'numeric'});open=null;
 $('frm').innerHTML=`<h2 id="dh" tabindex="-1" autofocus style="outline:0">${e(m.name)} bills</h2><p>${!p?'No bills yet. Add one from the monthly statement.':p.one?`About ${rs(p.want)} for two months. This is a first estimate from one bill, ${mn(p.a)}, plus 10%. Summer use may be higher.`:`${rs(p.want)} covers any two months, based on ${recent(m).length} bills${m.from?` since ${mn(m.from)}, ${e(m.why)}`:''}. The dearest two in a row were ${mn(p.a)} and ${mn(p.b)}, at ${rs(Math.round(p.c))}. The suggestion adds 10% for safety.`}</p>${m.note?`<p>${e(m.note)}</p>`:''}<div class="full">${[...B].reverse().map(x=>`<div class="bar"><span>${mn(x[0])}<br><small>${x[1]} units${x[5]?`<br>${x[5]} sent to grid`:''}</small></span><i style="width:${x[2]/mx*100}%"></i><span>${rs(Math.round(x[2]))}</span></div>`).join('')}</div><div class="btns full"><button type="button" class="go" data-act="mbill" data-id="${e(id)}">Add a month</button></div>`;
 $('dlg').showModal()}
/* categories differ by side, so offer only the ones that fit */
function fit(el,list){const v=el.value;el.innerHTML=opts(list,list.includes(v)?v:list[0])}
function shape(){
 if(open.type==='challan')return $('s_kind')&&$('s_kind').value!==open.id?switchKind():hints();
 if(open.type==='account')for(const k of['bank','no','branch','ifsc','kind'])$('l_'+k).style.display=$('f_type').value==='Bank'?'':'none';
 if($('f_category'))fit($('f_category'),CATS[acc($('f_account').value)?.ws||home()]);
 if(open.type==='txn'&&$('f_kind')){const k=$('f_kind').value;$('l_to').hidden=k!=='transfer';$('l_category').hidden=k!=='expense';$('l_to').style.display=k==='transfer'?'':'none';$('l_category').style.display=k==='expense'?'':'none'}}
function read(){const o={};for(const[k,,t]of F[open.type].f()){const el=$('f_'+k);if(el)o[k]=t==='number'?(el.value===''?'':+el.value):el.value.trim()}return o}
$('frm').addEventListener('submit',ev=>{ev.preventDefault();if(!open)return;if(open.type==='challan')return saveChallan();
 const{type,id}=open,c=F[type],noClose=type==='mbill'&&$('f_close').value==='',o=read(),err=m=>$('fe').textContent=m;
 for(const[k,l,t,,q]of c.f()){if(q&&o[k]==='')return err(l+' is needed.');if(t==='number'){if(o[k]==='')o[k]=0;if(o[k]<0&&!['fix','check'].includes(type)&&k!=='opening'&&k!=='close'&&type!=='fixed')return err(l+' cannot be negative.')}}
 if(['pay','txn','recharge'].includes(type)&&!(o.amount>0))return err('Enter an amount above zero.');
 if(['pay','txn','recharge'].includes(type)&&!o.account)return err('Add an account first.');
 if(type==='txn'){if(o.kind==='transfer'&&(!o.to||o.to===o.account))return err('Choose two different accounts.');if(o.kind!=='transfer')o.to='';if(o.kind!=='expense')o.category=''}

 if(type==='item'){if(o.pkts%1)return err('Type whole packets in one bag.');o.name=o.name.replace(/\s+/g,' ');if(S.items.some(x=>x.id!==id&&same(x.name,o.name)))return err('This item is already on the list.')}
 if(type==='count'&&o.actual%1)return err('Type whole bags.');
 if(type==='mbill'){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(o.month))return err('Type the month like 2026-12.');if(!(o.days>=1&&o.days<=100)||o.days%1)return err('Number of days should be a whole number from 1 to 100.')}
 if(type==='meter'){if(o.prio%1)return err('Priority should be a whole number.');o.no=o.no.replace(/[\s-]/g,'');if(!/^\d{1,12}$/.test(o.no))return err('The consumer number should have up to 12 digits.');o.no=o.no.padStart(12,'0');if(S.meters.some(x=>x.no===o.no&&x.id!==id))return err('This number is already on the list.')}
 if(type==='bill'){o.remind=+o.remind;o.day=dt(o.due).getDate();const old=S.bills.find(x=>x.id===id);if(old){if(old.due===o.due)o.day=old.day;else o.done=false}}
 if(type==='fixed'){const t=S.txns.find(x=>x.id===id);if(t.kind==='adjust'?!o.amount:!(o.amount>0))return err('Enter an amount'+(t.kind==='adjust'?'.':' above zero.'));if(o.date>today()&&o.date!==t.date)return err('Choose a date, today or earlier.');
  close();return commit('Saved',()=>{const l=S.mlog.find(x=>x.txn===id);if(l){l.amount=o.amount;if(o.date!==t.date)l.at=Math.min(Date.now(),dt(o.date).getTime()+432e5)}Object.assign(t,o)})}
 if(type==='account'){if(o.prio%1)return err('The place in the list should be a whole number.');if(o.type!=='Bank')for(const k of['bank','no','branch','ifsc','kind'])o[k]='';o.no=o.no.replace(/[\s-]/g,'');o.ifsc=o.ifsc.replace(/\s/g,'').toUpperCase();if(o.no&&!/^[A-Za-z0-9]{5,30}$/.test(o.no))return err('Check the account number.');if(o.ifsc&&!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(o.ifsc))return err('The IFSC code should be 11 characters, like ABCD0123456.')}
 if(type==='ret'){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(o.month))return err('Type the month like 2026-12.');if(S.returns.some(x=>x.id!==id&&x.name===o.name&&x.month===o.month&&o.name!=='Other'))return err('This return is already on the list.');
  o.remind=+o.remind;if(!id)o.day=dt(o.due).getDate();else if(!(o.day>=1&&o.day<=31)||o.day%1)return err('The usual due day should be from 1 to 31.')}
 if((type==='ret'||type==='file')&&o.filed>today())return err('Choose a filing date, today or earlier.');
 if(type==='file'){const r=S.returns.find(x=>x.id===id);close();return commit(r.name+' filed',()=>{Object.assign(r,o);if(r.every==='0')return;const n=+r.every.slice(1),month=addM(r.month+'-01',n).slice(0,7);
  if(!S.returns.some(x=>x.name===r.name&&x.month===month))S.returns.push({...r,id:uid(),month,due:addM(r.due,n,r.day),filed:'',amount:0,ref:'',note:''})})}
 close();
 if(type==='recharge'){const x=meter(S.meters.find(m=>m.id===id)),t=uid();let at=o.date===today()?Date.now():dt(o.date).getTime()+432e5;if(x.last)at=o.inc==='yes'?Math.min(at,x.last.at-1):Math.max(at,x.last.at+1);
  return commit('Recharge recorded',()=>{S.txns.push({id:t,date:o.date,kind:'expense',amount:o.amount,category:'Bills',account:o.account,to:'',note:'Electricity recharge, '+x.m.name,meter:id});S.mlog.push({id:uid(),meter:id,at,kind:'recharge',amount:o.amount,txn:t})})}
 if(type==='count')return saveCount(id,o);
 if(type==='mbill')return commit('Bill saved',()=>{const{close:end,...b}=o,m=S.meters.find(x=>x.id===id),bid='b'+id.slice(0,30)+o.month,date=o.month+'-'+monthDays(o.month),old=S.mbills.find(x=>x.meter===id&&x.month===o.month);
  if(old)Object.assign(old,b);else S.mbills.push({id:bid,meter:id,...b});m.alert='';
  if(!noClose){const cid=('st'+m.no+date),row={id:cid,meter:id,at:dt(date).getTime()+86399e3,kind:'check',amount:end,txn:''};S.mlog=S.mlog.filter(x=>x.id!==cid);S.mlog.push(row)}});
 if(type==='pay')return commit('Marked paid',()=>pay(S.bills.find(b=>b.id===id),o.amount,o.account,o.date));
 if(type==='fix'){const d=r2(o.amount-bal(id));return d?commit('Balance corrected',()=>S.txns.push({id:uid(),date:today(),kind:'adjust',amount:d,category:'',account:id,to:'',note:'Balance correction'})):toast('Balance already matches')}
 if(type==='txn'&&!id)ui.month=o.date.slice(0,7);
 commit('Saved',()=>{if(id)Object.assign(S[c.k].find(x=>x.id===id),o);else S[c.k].push({...c.d(),...o,id:uid()})})});
function close(){$('dlg').close();open=null}
$('dlg').addEventListener('close',()=>{open=null;$('dlg').className='';document.body.append($('toast'))});
$('dlg').addEventListener('change',()=>open&&shape());
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-act]');if(!b)return;const{act,id,type}=b.dataset;
 if(act==='add')form(id);
 else if(act==='edit')form(type,id);
 else if(act==='hist')hist(id);
 else if(act==='mbill')form('mbill',id);
 else if(['pay','fix','recharge','file'].includes(act))form(act,id);
 else if(act==='copybank'){const no=()=>toast('Could not copy the bank details');try{navigator.clipboard.writeText(bankText(acc(id))).then(()=>toast('Bank details copied'),no)}catch{no()}}
 else if(act==='txdel')commit('Entry deleted',()=>dropTxn(id),UNDO);
 else if(act==='gststart')commit('Two returns added',()=>{for(const[name,day]of[['GSTR-1',11],['GSTR-3B',20]]){let due=today().slice(0,8)+day;if(due<today())due=addM(due,1);S.returns.push({id:uid(),name,month:addM(due,-1).slice(0,7),due,day,every:'m1',remind:3,filed:'',amount:0,ref:'',note:''})}});
 else if(act==='close')close();
 else if(act==='apdcl'){const ok=copyNow(id);if(b.dataset.box)$(b.dataset.box)?.focus();toast(ok?`Consumer number ${id} copied. Paste it on the APDCL page.`:`Could not copy. The consumer number is ${id}`)}
 else if(act==='copy'){const no=()=>toast('Could not copy. The number is '+id);try{navigator.clipboard.writeText(id).then(()=>toast('Copied '+id),no)}catch{no()}}
 else if(act==='track')commit('Shown again',()=>S.meters.find(x=>x.id===id).off=false);
 else if(act==='hide'){const m=S.meters.find(x=>x.id===open.id);close();commit(m.name+' hidden',()=>m.off=true)}
 else if(act==='dellog'){const x=S.mlog.find(x=>x.id===id);close();commit('Removed',()=>{if(x.txn)dropTxn(x.txn);else S.mlog=S.mlog.filter(y=>y.id!==id)})}
 else if(act==='side'){ui.side=id;render();$('qi').focus()}
 else if(act==='go')location.hash=ws+'-'+id;
 else if(act==='del'){const{type,id}=open;
  if(type==='item'&&S.moves.some(m=>m.item===id))return $('fe').textContent='This item has stock entries, so it cannot be deleted.';
  if(type==='account'&&S.txns.some(t=>t.account===id||t.to===id))return $('fe').textContent='This account has entries, so it cannot be deleted.';
  close();commit('Deleted',()=>{if(type==='txn'||type==='fixed')dropTxn(id);else if(type==='meter'){S.meters=S.meters.filter(x=>x.id!==id);S.mlog=S.mlog.filter(x=>x.meter!==id);S.mbills=S.mbills.filter(x=>x.meter!==id)}else S[F[type].k]=S[F[type].k].filter(x=>x.id!==id)})}
 else if(act==='nedit'){ui.me=+id;render();const x=$('ne');x.focus();x.setSelectionRange(x.value.length,x.value.length)}
 else if(act==='ntick'){const L=noteLines(),d=L[id].startsWith('[x] ');L[id]=d?L[id].slice(4):'[x] '+L[id];commit(d?'Reopened':'Done',()=>setNotes(L))}
 else if(act==='ndel'){const L=noteLines();L.splice(id,1);commit('Note deleted',()=>setNotes(L))}
 else if(act==='tick'){const t=S.todos.find(x=>x.id===id);commit(t.done?'Reopened':'Done',()=>t.done=!t.done)}
 else if(stockAct(act,id,b));
 else if(act==='step'){const x=S.bilties.find(x=>x.id===id),n=ST[ST.indexOf(x.status)+1];if(n==='Received'&&!x.lr){form('bilty',id,{...x,status:n});$('fe').textContent='Add the LR number, then save.';$('f_lr').focus();return}commit('Marked '+n.toLowerCase(),()=>x.status=n)}
 else if(act==='undo'&&undo){if($('dlg').open)close();S=JSON.parse(undo);undo=null;sync();render();toast('Undone')}
 else if(act==='retry')sync()});
document.addEventListener('submit',ev=>{const id=ev.target.dataset.meter;if(!id)return;ev.preventDefault();
 const raw=$('nb_'+id).value.replace(/[₹,\s]/g,''),v=Number(raw);if(raw===''||!isFinite(v))return toast('Type the balance as a number, for example 878.2');
 const F=[...document.querySelectorAll('[data-meter]')].map(x=>x.dataset.meter),nx=F[F.indexOf(id)+1];delete ui.draft[id];
 commit('Balance saved',()=>S.mlog.push({id:uid(),meter:id,at:Date.now(),kind:'check',amount:r2(v)}));(nx&&$('nb_'+nx)||$('nb_'+id))?.focus()});
document.addEventListener('submit',ev=>{if(ev.target.id!=='qf')return;ev.preventDefault();const x=quick($('qi').value);if(!x)return preview(),$('qi').value||($('qp').textContent='Include an amount, for example 450');ui.quick='';commit(`Added ${rs(x.amount)} to ${x.category}`,()=>S.txns.push({id:uid(),kind:'expense',to:'',...x}))});
$('main').addEventListener('focusout',ev=>{if(ev.target.id==='ne')endNote()});
$('main').addEventListener('keydown',ev=>{if(ev.key==='Escape'&&ev.target.id==='ne'){ui.me=null;render()}});
document.addEventListener('submit',ev=>{const f=ev.target.id;if(f!=='nf'&&f!=='nef')return;ev.preventDefault();if(f==='nef')return endNote();
 const v=$('nn').value.trim().replace(/\s+/g,' ').replace(/^(\[x\] )+/,'');if(!v)return $('nn').focus();const L=[...noteLines(),v];if(L.join('\n').length>5000)return setNotes(L);ui.nn='';commit('Note added',()=>setNotes(L));$('nn').focus()});
$('main').addEventListener('input',ev=>{const i=ev.target.id,v=ev.target.value;if(i==='nn'){ui.nn=v;return}if(i.startsWith('nb_'))ui.draft[i.slice(3)]=v;else if(i==='ga'){ui.ga=v;$('go').innerHTML=gstOut()}else if(i==='qi'){ui.quick=v;preview()}else if(['q','bq','sq','cq'].includes(i)){ui[i]=v;render()}});
$('main').addEventListener('change',ev=>{const i=ev.target.id,v=ev.target.value;if(i==='sz'){zero=ev.target.checked?'yes':'no';try{localStorage.setItem('stock-zero',zero)}catch{}render()}if(['month','cat','bst','gr','gm','sg','ct'].includes(i)){ui[i]=v;render()}});
/* date and clock in the top bar; the screens are redrawn when the day changes */
let shownDay=today();
function tick(){const d=new Date(),[s,b]=$('now').children,t=d.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true}).toUpperCase(),part=o=>d.toLocaleDateString('en-IN',o),day=[d.getDate(),part({month:'long'}),d.getFullYear(),part({weekday:'long'})].join(' ');
 if(b.textContent!==t)b.textContent=t;if(s.textContent!==day)s.textContent=day;
 if(shownDay!==today()&&!$('dlg').open){shownDay=today();render()}}
tick();setInterval(tick,1000);
addEventListener('hashchange',route);
ui.quick='';route();
}
