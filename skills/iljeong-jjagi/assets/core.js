/* 화면(template.html)과 한글 생성(hwp.cjs), 점검(build.py)이 함께 쓰는 계산. 여기만 고치면 셋이 같이 바뀐다 */
const CORE=(()=>{
const m=t=>{const[a,b]=t.split(':');return a*60+ +b},hm=n=>String(n/60|0).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const sort=d=>[...d.items].sort((a,b)=>m(a.s)-m(b.s));
const rooms=t=>Math.ceil(t.people/2);
const line=(t,b)=>b.price*(b.cur!='KRW'?t.rate:1)*b.qty*(b.per=='p'?t.people:b.per=='r'?rooms(t):1);
/* 원가(예비비 5% 포함)와 견적가. 견적가는 마진을 더해 round 단위로 올린다 */
const price=t=>{const q=t.quote||{},cost=t.budget.filter(b=>b.on!==false).reduce((s,b)=>s+line(t,b),0)*1.05,u=+q.round||10000;
const per=+q.per>0?+q.per:Math.ceil(cost*(1+(+q.margin||0)/100)/t.people/u-1e-9)*u;return{cost,per,total:per*t.people,profit:per*t.people-cost}};

/* 호텔을 바꾸면 체크인 장소, 이동 시간(leg), 이어진 조식·저녁, 객실·조식 요금을 함께 고친다. 모르는 값은 이름을 돌려준다 */
const setHotel=(t,name)=>{const H=(t.hotels||[]).find(x=>x.name==name),miss=[];if(!H)return[name];t.hotel=name;
t.days.forEach(d=>{const L=sort(d);L.forEach((x,i)=>{if(x.type=='stay')x.place=name;
if(x.type=='meal'&&/조식|아침/.test(x.name)){if(H.breakfastFrom)x.open=H.breakfastFrom;else delete x.open}
if(!x.leg)return;const g=H.legs?.[x.leg];if(!g){miss.push(x.name);x.st='tbd';return}
if(x.type=='move')x.st='ok';if(g.via)x.via=g.via;if(g.desc)x.desc=g.desc;const len=g.min+(x.pad||0),s=m(x.s),e=m(x.e);let k,at;
const move=(y,by)=>{const a=m(y.s)+by,b=m(y.e)+by;if(a>=0&&b<1440){y.s=hm(a);y.e=hm(b)}};
if(x.dir=='out'){const by=e-len-s;for(k=i-1,at=s;k>=0&&m(L[k].e)==at;k--){at=m(L[k].s);move(L[k],by)}x.s=hm(e-len)}
else{const by=s+len-e;for(k=i+1,at=e;k<L.length&&m(L[k].s)==at;k++){at=m(L[k].e);move(L[k],by)}x.e=hm(s+len)}})});
const cur=H.cur||t.currency?.code||'KRW';
t.budget.forEach(b=>{if(b.hotel=='room'){if(H.price>0){b.price=H.price;b.cur=cur;b.name=/^인솔자/.test(b.name)?`인솔자 호텔 (${name})`:`호텔 객실 (${name}, 2인 1실)`}else miss.push('객실 요금')}
if(b.hotel=='breakfast'){if(H.breakfast==null)miss.push('조식 요금');else{b.price=H.breakfast;b.cur=cur;b.on=H.breakfast>0}}});return miss};

const find=(t,day,name)=>t.days[day-1]?.items.find(x=>x.name.startsWith(name));
/* 비교안: 기본 일정에 바꿀 점만 얹는다 */
const applyAlt=(base,a,i)=>{const t=structuredClone(base);delete t.alts;t.id=base.id+'-'+(i+2);t.group=base.group||base.id;t.label=a.label;t.note=a.note||'';const miss=a.hotel?setHotel(t,a.hotel):[];
(a.remove||[]).forEach(r=>{const x=find(t,r.day,r.name);if(x)t.days[r.day-1].items=t.days[r.day-1].items.filter(y=>y!=x);else miss.push(r.name)});
(a.set||[]).forEach(({day,name,...o})=>{const x=find(t,day,name);if(x)Object.assign(x,o,o.rename?{name:o.rename}:{});else miss.push(name)});
(a.add||[]).forEach(({day,...o})=>t.days[day-1].items.push({desc:'',place:'',closed:'',st:'ok',...o}));
Object.entries(a.budget||{}).forEach(([k,o])=>{const b=t.budget.find(x=>x.name.startsWith(k));if(b)Object.assign(b,o);else t.budget.push({name:k,cur:'KRW',per:'p',qty:1,on:true,...o})});return{t,miss}};
/* 비상 계획: 한 번 누르면 바꾸고, 다시 누르면 되돌린다 */
const swap=(t,b)=>{const d=t.days[b.day-1];if(b.orig){const i=d.items.findIndex(x=>x.id==b.newId);if(i>=0)d.items[i]=b.orig;else d.items.push(b.orig);delete b.orig;delete b.newId;return true}
const i=d.items.findIndex(x=>x.name.startsWith(b.replace));if(i<0)return false;const o=d.items[i],{day,when,replace,tip,orig,newId,...n}=b;
b.newId='b'+Math.random().toString(36).slice(2,9);b.orig=o;d.items[i]={type:o.type,desc:'',place:'',closed:'',st:'ok',s:o.s,e:o.e,...n,id:b.newId};return true};

const WD='일월화수목금토';
const quoteDoc=(t,co={})=>{const q=t.quote||{},P=price(t),[y,mo,da]=t.start.split('-').map(Number),n=t.days.length,A=new Date(y,mo-1,da),Z=new Date(y,mo-1,da+n-1),f=d=>`${d.getMonth()+1}월 ${d.getDate()}일(${WD[d.getDay()]})`;
const on=t.budget.filter(b=>b.on!==false&&b.price>0&&b.qty>0),has=r=>on.some(b=>r.test(b.name)),all=t.days.flatMap(d=>d.items),r=rooms(t),odd=t.people%2,cn=t.currency?.name||'원',u=t.currency?.unit||1,W=v=>Math.round(v).toLocaleString('ko-KR');
const loc=[[/호텔|숙박|객실/,'호텔'],[/버스|차량/,'차량'],[/점심|저녁|중식|석식|식사|식비|조식/,'식사'],[/입장|체험|카페|뮤지엄|박물관|관람/,'입장료']].filter(x=>has(x[0])).map(x=>x[1]),guide=on.find(b=>/가이드|안내원|통역/.test(b.name)),bus=on.find(b=>/버스|차량/.test(b.name));
const inc=[has(/항공/)&&'국제선 운임 및 각종 TAX',loc.length&&`현지행사비(${loc.join(', ')} 등)`,guide&&guide.name,has(/보험/)&&'해외여행자 보험'].filter(Boolean),exc=['개인경비','싱글차지',!has(/항공/)&&'국제선 운임',!has(/보험/)&&'해외여행자 보험'].filter(Boolean).join(', ');
const meal=(re,l)=>{const b=on.find(b=>re.test(b.name));return b&&`${l} ${b.qty}회 ${W(b.price)}${b.cur=='KRW'?'원':cn}`},ask=all.filter(x=>x.st=='ask').map(x=>x.name),fx=on.some(b=>b.cur!='KRW')&&`${u>1?u:1}${cn}=${W(t.rate*u)}원`;
const base=[meal(/점심|중식/,'중식'),meal(/저녁|석식/,'석식'),bus&&`${bus.name} ${bus.qty}일`,fx].filter(Boolean);
const notes=['하기 일정은 국제선 및 현지사정에 따라 변경될 수 있습니다.','인원변동 환율변동 및 현지사정에 의해 입금가가 변경될 수 있습니다.','단독행사 견적이므로, 취소시에는 팩키지 상품의 표준약관이 적용되지 않습니다.'+(co.terms?'\n'+co.terms:''),
!q.confirmed&&'단가 확정 전의 추정 견적입니다.'+(all.some(x=>x.type=='stay'&&x.st!='ok')?' 호텔과 항공은 미확정입니다.':''),ask.length&&`협의 중인 일정: ${ask.join(', ')}`,base.length&&base.join(', ')+' 기준 견적입니다.'].filter(Boolean);
return{to:q.to||'담당자님',from:q.from||co.from||'',date:q.date||'',project:q.project||t.title,period:`${f(A)} ~ ${f(Z)} ${n-1}박${n}일`,
rooms:q.rooms||[`${t.people}명${guide?' + 현지 안내원':''}`,...(n>1?[`2인1실 ${r-odd}실`,odd&&'1인실 1실'].filter(Boolean):[])],head:`${t.people}명 단독일정 `,cost:`1인당 ${W(P.per)}원 (VAT ${q.vat||'포함'})`,include:q.include||inc,exclude:q.exclude||exc,notes:q.notes||notes}};
return{m,hm,sort,rooms,line,price,setHotel,applyAlt,swap,quoteDoc,find}})();
if(typeof module!='undefined')module.exports=CORE;
