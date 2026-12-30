/* 저장 연동: 사무실 자료(office/, 원가 포함)는 편집 권한이 있는 사람만, 인솔자용 사본(field/, 원가 없음)은 볼 수 있는 모두가 읽는다.
   core.js처럼 화면과 node 시험이 함께 쓴다. 화면을 직접 만지지 않고 ui로만 알린다 */
const SYNC=(()=>{
/* 열쇠 순서와 무관한 비교용 글자 */
const canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x=='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(y=>[y,x[y]])):x);
const eq=(a,b)=>canon(a)===canon(b),obj=x=>x&&typeof x=='object'&&!Array.isArray(x),ided=a=>Array.isArray(a)&&a.length&&a.every(x=>obj(x)&&x.id);
/* 셋 비교 합치기: 한쪽만 고친 곳은 고친 쪽, 둘 다 고친 같은 칸은 내 것 */
const merge=(b,l,r)=>{if(eq(l,r)||eq(r,b))return l;if(eq(l,b))return r;
if(obj(l)&&obj(r)){const o={},B=obj(b)?b:{};for(const k of new Set([...Object.keys(l),...Object.keys(r)])){const v=merge(B[k],l[k],r[k]);if(v!==undefined)o[k]=v}return o}
if(ided(l)&&ided(r)){const B=new Map((ided(b)?b:[]).map(x=>[x.id,x])),L=new Map(l.map(x=>[x.id,x])),R=new Map(r.map(x=>[x.id,x]));return[...new Set([...L.keys(),...R.keys()])].map(id=>merge(B.get(id),L.get(id),R.get(id))).filter(x=>x!==undefined)}
if(Array.isArray(l)&&Array.isArray(r)&&Array.isArray(b)&&l.length==r.length&&b.length==l.length)return l.map((x,i)=>merge(b[i],x,r[i]));return l};
/* 인솔자용 사본에 담는 것. 여기 없는 값(예산, 견적, 메모)은 나가지 않는다 */
const KEEP=['id','title','dest','start','people','tz','hotel','contacts','emergency'],ITEM=['id','s','e','type','name','desc','place','meet','ja','via','st'],pick=(o,K)=>Object.fromEntries(K.filter(k=>o[k]!==undefined).map(k=>[k,o[k]]));
const strip=t=>({...pick(t,KEEP),budget:[],todo:[],hotels:(t.hotels||[]).filter(x=>x.name==t.hotel).map(x=>pick(x,['name','ja','tel'])),backups:(t.backups||[]).map(b=>({...pick(b,['day','when','tip','replace','name','place','desc','ja']),...b.orig?{orig:pick(b.orig,ITEM)}:{}})),days:t.days.map(d=>({title:d.title,items:d.items.map(x=>pick(x,ITEM))}))});
/* 인솔자에게 알릴 바뀐 점 */
const diff=(a,b)=>{const o=[],f=t=>new Map(t.days.flatMap((d,i)=>d.items.map(x=>[x.id,{...x,d:i+1}]))),A=f(a),B=f(b);if(a.start!=b.start)o.push(`출발일: ${a.start} → ${b.start}`);
for(const[id,x]of B){const y=A.get(id);if(!y)o.push(`${x.d}일차 ${x.s} ${x.name}: 새 일정`);else{const c=[];if(y.d!=x.d||y.s!=x.s||y.e!=x.e)c.push(`${y.d!=x.d?y.d+'일차 ':''}${y.s}–${y.e} → ${y.d!=x.d?x.d+'일차 ':''}${x.s}–${x.e}`);if(y.name!=x.name)c.push(`‘${y.name}’에서 바뀜`);if((y.place||'')!=(x.place||''))c.push('장소 '+(x.place||'없음'));if((y.meet||'')!=(x.meet||''))c.push('집합 '+(x.meet||'없음'));if((y.via||'')!=(x.via||''))c.push('이동 수단 '+(x.via||'없음'));if(c.length)o.push(`${x.d}일차 ${x.name}: ${c.join(', ')}`)}}
for(const[id,y]of A)if(!B.has(id))o.push(`${y.d}일차 ${y.s} ${y.name}: 취소`);if((a.hotel||'')!=(b.hotel||''))o.push(`호텔: ${b.hotel||'미정'}`);if(!eq(a.contacts||[],b.contacts||[]))o.push('연락처가 바뀌었습니다');return o};
/* 사무실 쪽 연결. st={trips,base}: base는 서버와 마지막으로 맞춘 모습이고 기기에 함께 저장해, 끊긴 동안 고친 것도 나중에 합친다 */
const office=(db,st,ui,{wait=800,fill=x=>x}={})=>{let ready=false,busy=false,timer,last,dead=false,F={};const gone={},touched=new Set(),own=id=>st.trips()[id]&&canon(st.trips()[id]);
const dirty=()=>{const B=st.base();return[...new Set([...Object.keys(st.trips()),...Object.keys(B)])].filter(id=>own(id)!==B[id]?.c)};
const take=docs=>{const B=st.base(),T=st.trips(),R={};let ch=false;for(const d of docs){const x=d.data();if(!x?.t?.days||x.v<=(gone[d.id]||0))continue;const t=fill(structuredClone(x.t));R[d.id]={t,v:x.v||0}}
for(const id of new Set([...Object.keys(B),...Object.keys(R)])){const r=R[id],b=B[id],l=own(id);
if(!r){if(!b?.s)continue;if(l===b.c){delete T[id];ch=true}delete B[id];continue}
const c=canon(r.t);if(b&&r.v<b.v)continue;if(b&&c===b.c){b.s=1;b.v=r.v;continue}
if(l===undefined||b&&l===b.c)T[id]=r.t;else if(l!==c)T[id]=fill(merge(b?JSON.parse(b.c):undefined,T[id],r.t));
B[id]={c,v:r.v,s:1};if(l!==own(id))ch=true}return ch};
const settle=()=>{if(!last||busy)return;const d=last;last=null;const first=!ready;ready=true;const ch=take(d);st.keep();if(ch||first)ui.changed(first);dirty().length||touched.size?kick(0):ui.status('ok')};
const push=async()=>{if(!ready||busy||dead)return;busy=true;let bad;try{for(const id of dirty()){ui.status('saving');const B=st.base(),l=own(id),doc=db.doc('office/'+id);
if(l===undefined){const v=Math.max(Date.now(),(B[id]?.v||0)+1);await doc.delete();gone[id]=v;delete B[id]}else{const v=Math.max(Date.now(),(B[id]?.v||0)+1);await doc.set({v,t:JSON.parse(l)});B[id]={c:l,v,s:B[id]?.s}}touched.add(id);st.keep()}
for(const id of[...touched]){const t=st.trips()[id],want=t?.live?strip(t):null,c=want&&canon(want);if((F[id]??null)!==c){ui.status('saving');if(want)await db.doc('field/'+id).set({at:Date.now(),t:JSON.parse(c)});else await db.doc('field/'+id).delete();F[id]=c}touched.delete(id)}}catch(e){bad=e}
busy=false;if(bad){const k=bad.code;if(['revoked','not_granted','capability_disabled','capability_removed'].includes(k)){dead=true;return ui.status('lost')}ui.status(k=='quota_exceeded'?'full':k=='invalid_argument'?'denied':'retry');if(k!='quota_exceeded'&&k!='invalid_argument')timer=setTimeout(push,4000+Math.random()*3000);return}
if(last)settle();dirty().length?kick():ui.status('ok')};
const kick=(ms=wait)=>{if(dead)return;clearTimeout(timer);if(ready&&dirty().length)ui.status('saving');timer=setTimeout(push,ms)};
const end=e=>{dead=true;clearTimeout(timer);ui.status('lost',e)};
/* 인솔자용 사본의 지금 모습을 먼저 읽어야 바뀐 것만 다시 쓴다 */
const un=[];db.collection('field').get().then(q=>{q.docs.forEach(d=>{const x=d.data();if(x?.t)F[d.id]=canon(x.t)})}).catch(()=>{}).then(()=>{if(dead)return;un.push(db.collection('office').onSnapshot(q=>{if(q.metadata.fromCache||q.metadata.hasPendingWrites)return;if(!ready)new Set([...q.docs.map(d=>d.id),...Object.keys(F)]).forEach(id=>touched.add(id));last=q.docs;settle()},end))});
return{kick,dirty,get ready(){return ready},stop:()=>{dead=true;clearTimeout(timer);un.forEach(f=>f())}}};
return{canon,merge,strip,diff,office}})();
if(typeof module!='undefined')module.exports=SYNC;
