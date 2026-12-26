'use strict';
/* Makes a simple A4 PDF in the browser: a title, some details and one table. No library, nothing leaves the device.
   d = {title, right:[lines], info:[[label,value]], cols:[{t:heading,w:width,a:'l'|'c'|'r'}], rows:[[...]], total:[...], sign:[...], stamp, name} */
const PDFW=[
 '278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584',
 '278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584'].map(s=>s.split(',').map(Number));
const pdfText=v=>String(v??'').replace(/[–—−]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g,' ').trim().toUpperCase();
/* the built-in PDF letters cover English and western European text only */
const pdfCan=d=>!/[^\x20-\x7e\xa0-\xff]/.test([d.title,...d.right,...d.info.flat(),...d.cols.map(c=>c.t),...d.rows.flat(),...(d.total||[]),d.stamp].map(pdfText).join(''));
function makePdf(d){
 const W=595,H=842,M=40,pages=[];let out,y;
 const n=v=>+v.toFixed(2),wide=(s,z,b)=>[...s].reduce((a,c)=>a+(PDFW[+!!b][c.charCodeAt(0)-32]??667),0)*z/1000;
 const text=(s,x,yy,z,b,a='l',w=0)=>{s=pdfText(s);if(!s)return;if(a==='r')x+=w-wide(s,z,b);if(a==='c')x+=(w-wide(s,z,b))/2;out.push(`BT /F${b?2:1} ${z} Tf ${n(x)} ${n(H-yy)} Td (${s.replace(/[\\()]/g,'\\$&')}) Tj ET`)};
 const line=(x1,y1,x2,y2,t=.5)=>out.push(`${t} w ${n(x1)} ${n(H-y1)} m ${n(x2)} ${n(H-y2)} l S`);
 const wrap=(s,w,z,b)=>{const L=[''];for(let word of pdfText(s).split(' ')){const t=L[L.length-1];if(!t||wide(t+' '+word,z,b)<=w)L[L.length-1]=t?t+' '+word:word;else L.push(word);
   while(wide(L[L.length-1],z,b)>w){let k=L[L.length-1],i=k.length;while(i>1&&wide(k.slice(0,i),z,b)>w)i--;L[L.length-1]=k.slice(0,i);L.push(k.slice(i))}}return L};
 const full=W-2*M,unit=full/d.cols.reduce((a,c)=>a+c.w,0),X=[M];for(const c of d.cols)X.push(X[X.length-1]+c.w*unit);
 const row=(cells,b,z=9)=>{const L=cells.map((v,i)=>wrap(v,X[i+1]-X[i]-10,z,b||d.cols[i].b)),h=Math.max(...L.map(l=>l.length))*(z+2.5)+5.5;return{h,draw(){L.forEach((l,i)=>l.forEach((s,k)=>text(s,X[i]+5,y+z+2.5+k*(z+2.5),z,b||d.cols[i].b,d.cols[i].a,X[i+1]-X[i]-10)));X.forEach(x=>line(x,y,x,y+h));line(M,y,W-M,y);line(M,y+h,W-M,y+h);y+=h}}};
 const head=()=>{const r=row(d.cols.map(c=>c.t),true,8);out.push(`.9 g ${M} ${n(H-y-r.h)} ${full} ${n(r.h)} re f 0 g`);r.draw()};
 const page=first=>{pages.push(out=[]);y=M;if(first){if(d.stamp){text(d.stamp,M,y+10,11,true);y+=20}
   text(d.title,M,y+15,16,true);d.right.forEach((s,i)=>text(s,M,y+11+i*13,i?9:11,!i,'r',full));y+=Math.max(24,8+d.right.length*13);line(M,y,W-M,y,1.5);y+=8;
   const I=d.info.filter(x=>pdfText(x[1])),cw=full/3;for(let i=0;i<I.length;i+=3){const C=I.slice(i,i+3).map(x=>wrap(x[1],cw-10,10,true));C.forEach((l,k)=>{text(I[i+k][0],M+k*cw,y+9,8);l.forEach((s,j)=>text(s,M+k*cw,y+21+j*12,10,true))});y+=Math.max(...C.map(l=>l.length))*12+16}}
  else{text(d.title+(d.right[0]?', '+d.right[0]:''),M,y+9,9,true);y+=16}head()};
 page(true);
 for(const r of d.rows){const x=row(r);if(y+x.h>H-M-16)page();x.draw()}
 if(d.total){const x=row(d.total,true);if(y+x.h>H-M-16)page();x.draw()}
 if(d.sign){if(y+85>H-M-16){pages.push(out=[]);y=M}y+=70;d.sign.forEach((s,i)=>{const w=150,x=i?W-M-w:M;line(x,y,x+w,y);text(s,x,y+12,9,false,'c',w)})}
 pages.forEach((p,i)=>{out=p;text(`Page ${i+1} of ${pages.length}`,M,H-M+8,8,false,'r',full)});
 const objs=['<</Type/Catalog/Pages 2 0 R>>',`<</Type/Pages/Kids[${pages.map((_,i)=>`${5+2*i} 0 R`).join(' ')}]/Count ${pages.length}>>`,...['Helvetica','Helvetica-Bold'].map(f=>`<</Type/Font/Subtype/Type1/BaseFont/${f}/Encoding/WinAnsiEncoding>>`)];
 pages.forEach((p,i)=>{const s=p.join('\n');objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${6+2*i} 0 R>>`,`<</Length ${s.length}>>\nstream\n${s}\nendstream`)});
 let f='%PDF-1.4\n';const at=objs.map((o,i)=>{const p=f.length;f+=`${i+1} 0 obj\n${o}\nendobj\n`;return p}),x=f.length;
 f+=`xref\n0 ${objs.length+1}\n0000000000 65535 f \n${at.map(p=>String(p).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<</Size ${objs.length+1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
 return Uint8Array.from(f,c=>c.charCodeAt(0))}
function savePdf(d){const u=URL.createObjectURL(new Blob([makePdf(d)],{type:'application/pdf'})),a=document.createElement('a');a.href=u;a.download=d.name+'.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
