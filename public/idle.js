'use strict';
// Signs out after 5 minutes without a touch, click, key or scroll in any open tab of the dashboard.
// The server enforces it too (IDLE in src/auth.php), so a closed or sleeping page is covered.
{
const LIMIT=5*60e3,PING=60e3,KEY='dash-active';
const csrf=document.getElementById('state')?.dataset.csrf||document.querySelector('[name=csrf]')?.value;
let last=Date.now(),pinged=last,leaving=false;
const latest=()=>{let other=0;try{other=+localStorage.getItem(KEY)||0}catch{}return Math.max(last,Math.min(other,Date.now()))};
const mark=()=>{last=Date.now();try{localStorage.setItem(KEY,last)}catch{}};
const login=()=>location.replace('login.php?idle=1');
async function check(){
 if(leaving||Date.now()-latest()<LIMIT)return leaving;
 // the dashboard cancels this event while it holds a change that is not saved yet
 if(!dispatchEvent(new Event('idle',{cancelable:true})))return true;
 leaving=true;
 const body=new FormData();body.set('act','out');body.set('csrf',csrf);
 try{await fetch('settings.php',{method:'POST',body})}catch{}
 login();return true}
function active(){
 if(leaving||Date.now()-latest()>=LIMIT){check();return}
 if(Date.now()-last>1000)mark();
 if(Date.now()-pinged>PING){pinged=Date.now();fetch('api.php?ping').then(r=>{if(r.status===401)login()}).catch(()=>{})}}
mark();
for(const t of['pointerdown','pointermove','keydown','input','wheel','scroll','touchstart'])addEventListener(t,active,{capture:true,passive:true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
setInterval(check,1000);
}
