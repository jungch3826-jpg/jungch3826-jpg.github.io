/* ---------- 상태 ---------- */
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),now=()=>performance.now(),clamp=(v,a,b)=>Math.min(b,Math.max(a,Number(v)||0));
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const GUNS=[
 {k:'방울총',max:6,gap:450,dmg:1,pad:.0,d:'빠르게 여섯 번 쏴요. 맞히면 불을 하나 뺏어요.'},
 {k:'장독총',max:4,gap:600,hold:650,dmg:2,pad:-.16,d:'꾹 눌러 물을 모았다가 놓아요. 몸 한가운데를 맞혀야 하지만 한 번에 둘을 뺏어요.'},
 {k:'부채총',max:5,gap:600,dmg:1,wide:1,d:'물을 넓게 뿌려 가까이 있는 사람을 한꺼번에 맞혀요. 멀리는 닿지 않아요.'}];
const COUNT=8,FIRST=6,BACK=3,INV=1050;
let rid;try{rid=sessionStorage.getItem('kk-id')}catch{}if(!/^[a-z0-9]{10}$/.test(rid||'')){rid=Array.from(crypto.getRandomValues(new Uint8Array(10)),b=>(b%36).toString(36)).join('');try{sessionStorage.setItem('kk-id',rid)}catch{}}
const S={name:'',tag:0,team:0,gun:0,ammo:GUNS.map(g=>g.max),mode:null,phase:'lobby',em:FIRST,out:0,inv:0,m:{n:0,by:'',mode:'solo',dur:0,end:0},hits:[],acks:[],done:new Set,got:new Set,hid:Date.now()%1e9,looks:{},shoot4:null,scan4:null,seen:new Map,fx:[],last:0,hold:0,heat:0,heatAt:0,loadAt:0,final:null};
let store={};try{store=JSON.parse(localStorage.getItem('kkaebi')||'{}')}catch{}
S.name=String(store.name||'').slice(0,8);S.tag=clamp(store.tag,0,PLAYERS-1)|0;S.team=store.team?1:0;$('name').value=S.name;
const save=()=>{try{localStorage.setItem('kkaebi',JSON.stringify({name:S.name,tag:S.tag,team:S.team}))}catch{}};

/* ---------- 소리(모두 즉석 합성) ---------- */
let ac;const wake=()=>{try{ac??=new(window.AudioContext||window.webkitAudioContext)();ac.resume()}catch{}};
function tone(f0,f1,d,type='sine',v=.2,when=0){if(!ac)return;const t=ac.currentTime+when,o=ac.createOscillator(),a=ac.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+d);a.gain.setValueAtTime(v,t);a.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(a).connect(ac.destination);o.start(t);o.stop(t+d)}
let hiss;function spray(f0,f1,d,v=.4,when=0){if(!ac)return;if(!hiss){hiss=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const b=hiss.getChannelData(0);for(let i=0;i<b.length;i++)b[i]=Math.random()*2-1}const t=ac.currentTime+when,s=ac.createBufferSource(),f=ac.createBiquadFilter(),a=ac.createGain();s.buffer=hiss;f.type='bandpass';f.Q.value=1.1;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+d);a.gain.setValueAtTime(.001,t);a.gain.linearRampToValueAtTime(v,t+.02);a.gain.exponentialRampToValueAtTime(.001,t+d);s.connect(f).connect(a).connect(ac.destination);s.start(t,Math.random()*.5);s.stop(t+d)}
const drip=(n,w=0)=>{for(let i=0;i<n;i++)tone(500+i*170,1100+i*200,.07,'sine',.13,w+i*.055)};
const snd={shot:()=>[()=>spray(2600,1100,.16),()=>{spray(1500,350,.42,.7);tone(140,60,.25,'sine',.3)},()=>spray(3600,1700,.32,.45)][S.gun](),hit:()=>{spray(900,2400,.16,.35);drip(4,.05)},hurt:()=>{spray(700,240,.4,.6);tone(260,90,.3,'sine',.2)},dry:()=>drip(1),load:()=>{for(let i=0;i<5;i++)tone(180+i*50,260+i*70,.12,'sine',.16,i*.11)},bell:()=>{tone(587,580,1.1,'sine',.3);tone(1470,1450,.6,'sine',.08)}};
const buzz=p=>{try{navigator.vibrate?.(p)}catch{}};

/* ---------- 여러 명 연결: 각자 자기 상태만 알리고, 맞았는지는 맞은 쪽이 정한다 ---------- */
let room=null,net='',code='';
const clock=()=>room?room.clock():Date.now();
const others=()=>room?room.peers().filter(p=>p.presence.in):[];
const view=p=>({peer:p.peer,name:String(p.presence.name||'깨비').slice(0,8),tag:clamp(p.presence.tag,0,PLAYERS-1)|0,team:p.presence.team?1:0,em:clamp(p.presence.em,0,99)|0,out:!!p.presence.out,inv:!!p.presence.inv,m:p.presence.m||{}});
const same=m=>!!m&&m.n===S.m.n&&m.by===S.m.by&&m.n>0;
const good=m=>m&&Number.isInteger(m.n)&&m.n>0&&m.n<1e6&&typeof m.by==='string'&&Number.isFinite(m.end)&&m.end-clock()<300000;
function tell(){room?.presence({in:S.mode==='cam',name:S.name||'깨비',tag:S.tag,team:S.team,em:S.em,out:!!S.out,inv:now()<S.inv,m:S.m,h:S.hits.slice(0,24),a:S.acks.slice(0,40),k:S.looks})}
function hear(){if(!room||S.mode!=='cam')return;const ps=others();
 for(const p of ps){const v=view(p);if(v.tag===S.tag&&p.peer<rid){const used=new Set(ps.map(q=>view(q).tag)),f=[...Array(PLAYERS).keys()].find(i=>!used.has(i));if(f!==undefined){S.tag=f;save();drawTags();say(`${TAGS[f][0]} 깨비로 바꿨어요`,'같은 깨비를 고른 친구가 있어요',2200)}break}}
 for(const p of ps){const k=p.presence.k;if(k&&typeof k==='object')for(const[i,l]of Object.entries(k).slice(0,12))if(/^[a-z0-9]{6,20}$/.test(i)&&l&&Number.isFinite(l.t)&&l.t<clock()+5000&&Array.isArray(l.f)&&l.f.length===22&&!(S.looks[i]?.t>=l.t))S.looks[i]={t:l.t,f:l.f.map(x=>clamp(x,0,100))}}
 const here=new Set([rid,...ps.map(p=>p.peer)]);for(const i in S.looks)if(!here.has(i)&&clock()-S.looks[i].t>60000)delete S.looks[i];
 for(const p of ps){const m=p.presence.m;if(!good(m))continue;const l=(m.end-clock())/1000;
  if(l>3&&(m.n>S.m.n||m.n===S.m.n&&m.by>S.m.by))begin({n:m.n,by:m.by.slice(0,40),mode:m.mode==='team'?'team':'solo',dur:clamp(m.dur,60,300),end:m.end});
  else if(same(m)&&S.phase==='wait'&&l>0&&!S.final){S.phase='play';paint()}}
 for(const p of ps){const v=view(p);if(!same(p.presence.m))continue;const H=Array.isArray(p.presence.h)?p.presence.h.slice(0,24):[],A=Array.isArray(p.presence.a)?p.presence.a.slice(0,40):[];
  for(const h of H){if(!Array.isArray(h)||h[1]!==rid)continue;const key=p.peer+':'+h[0];if(S.done.has(key))continue;S.done.add(key);
   let took=0;if(S.phase==='play'&&!S.out&&now()>S.inv&&!(S.m.mode==='team'&&v.team===S.team)){took=Math.min(S.em,clamp(h[2],1,2)|0);S.em-=took;S.inv=now()+INV;ouch(v.name,took)}
   S.acks.push([p.peer,h[0],took]);tell()}
  /* 쏜 쪽이 답을 받아 목록에서 지운 뒤에야 답을 버린다. 그래야 잠깐 끊겨도 불이 사라지지 않는다 */
  const n0=S.acks.length;S.acks=S.acks.filter(a=>a[0]!==p.peer||H.some(h=>h?.[0]===a[1]));if(S.acks.length!==n0)tell();
  for(const a of A){if(!Array.isArray(a)||a[0]!==rid)continue;const i=S.hits.findIndex(h=>h[0]===a[1]&&h[1]===p.peer);if(i<0)continue;S.hits.splice(i,1);if(S.final)continue;const n=clamp(a[2],0,2)|0;if(n)win(v.name,n);else if(S.phase==='play')say('물막이에 막혔어요','방금 맞은 사람은 잠깐 안 맞아요',900);tell()}}
 const n1=S.hits.length;S.hits=S.hits.filter(h=>here.has(h[1]));if(n1!==S.hits.length)tell();
 paint()}
function connect(c){room?.close();code=c;net='방에 연결하는 중이에요.';room=makeRoom(c,rid,hear,(up,f)=>{net=up?'':f===-1?'방이 가득 찼어요. 여덟 명까지 들어올 수 있어요.':f>2?'연결이 잘 안 돼요. 모두 같은 와이파이에 연결해 보세요. 계속 다시 시도하고 있어요.':'방에 연결하는 중이에요.';if(up)tell();paint()})}
setInterval(()=>{if(S.mode==='cam')tell()},700);

/* ---------- 판 진행 ---------- */
const left=()=>S.phase==='play'||S.phase==='count'?Math.max(0,(S.m.end-clock())/1000):0;
function begin(m){S.m=m;S.final=null;S.phase=(m.end-clock())/1000>m.dur?'count':'play';S.em=FIRST;S.out=0;S.inv=0;S.hits=[];S.acks=[];S.done.clear();S.ammo=GUNS.map(g=>g.max);S.loadAt=0;S.hold=0;S.scan4=null;$('end').hidden=true;tell();paint()}
function start(){wake();if(S.mode==='sim'){bots=[1,3,6].map((t,i)=>({tag:t,name:TAGS[t][0]+' 깨비',em:FIRST,yaw:-.45+i*.5,dist:2.6+i*.9,turn:0,v:.12*(i%2?1:-1),out:0,inv:0,cast:0,next:4+i*2.5}));return begin({n:1,by:'sim',mode:'solo',dur:60,end:clock()+63000})}
 if(others().some(p=>good(p.presence.m)&&p.presence.m.end>clock()))return say('앞 판이 끝나는 중이에요','잠깐 뒤에 다시 눌러요');
 const n=Math.max(S.m.n,...others().map(p=>clamp(p.presence.m?.n,0,1e6)|0))+1,dur=+$('dur').value;begin({n,by:rid,mode:$('mode').value,dur,end:clock()+(dur+COUNT)*1000})}
function finish(){S.phase='end';S.hold=0;S.out=0;snd.bell();tell();const m=S.m;setTimeout(()=>{if(S.m!==m)return;S.final=table();if(S.phase==='end'){$('end').hidden=false;paint()}},1600)}
const table=()=>{const a=[{name:S.name||'나',tag:S.tag,team:S.team,em:S.em,me:1}];if(S.mode==='sim')a.push(...bots.map(b=>({...b})));else a.push(...others().map(view).filter(v=>same(v.m)));return a.sort((x,y)=>y.em-x.em)};
let sayT=0;function say(a,b='',ms=1400){$('msg').innerHTML=esc(a)+(b?`<small>${esc(b)}</small>`:'');sayT=now()+ms}
function ouch(who,n){$('hurt').classList.add('on');setTimeout(()=>$('hurt').classList.remove('on'),160);S.fx.push({t:now(),wet:Array.from({length:14},()=>[Math.random(),Math.random(),8+Math.random()*26])});snd.hurt();buzz([80,40,80]);if(S.em<=0){S.out=now()+10000;say('불이 다 꺼졌어요','곧 다시 붙어요',2200)}else say(`불 ${n}개를 뺏겼어요`,who)}
function win(who,n){S.em+=n;snd.hit();buzz(40);say(`불 ${n}개를 뺏었어요`,who)}

/* ---------- 누구인지 가리기 ---------- */
let targets=[];/* {x0,y0,x1,y1,who,f,t} 카메라 화면 좌표 */
const src={w:0,h:0};
function toScreen(x,y){const k=Math.max(innerWidth/src.w,innerHeight/src.h);return[(x-src.w/2)*k+innerWidth/2,(y-src.h/2)*k+innerHeight/2,k]}
const fresh=()=>[...S.seen.values()].filter(t=>now()-t.t<400);
function name(b){const all=others().map(view);const tag=fresh().find(t=>t.id<PLAYERS&&t.x>b.x0&&t.x<b.x1&&t.y>b.y0&&t.y<b.y1);if(tag){const o=all.find(v=>v.tag===tag.id);if(o)return o}
 if(all.length<2)return all[0]||null;
 const c=all.filter(v=>S.looks[v.peer]).map(v=>[differ(b.f,S.looks[v.peer].f),v]).sort((a,z)=>a[0]-z[0]);if(!c.length)return null;const d=c[0][0],e=c[1]?.[0]??1;return d<(c.length<all.length?.24:.42)&&e-d>.07?c[0][1]:null}
const iou=(a,b)=>{const w=Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0),h=Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0);if(w<=0||h<=0)return 0;const i=w*h;return i/((a.x1-a.x0)*(a.y1-a.y0)+(b.x1-b.x0)*(b.y1-b.y0)-i)};
function hittable(o){return S.mode==='sim'?!o.out:o&&same(o.m)&&!o.out&&!(S.m.mode==='team'&&o.team===S.team)}
function aimed(g){const cx=src.w/2,cy=src.h/2,sh=Math.min(src.w,src.h),dist=b=>Math.hypot((b.x0+b.x1)/2-cx,(b.y0+b.y1)/2-cy);
 const near=targets.filter(b=>now()-b.t<450).filter(b=>{const w=b.x1-b.x0,h=b.y1-b.y0;if(g.wide)return h>sh*.6&&b.x1>cx-sh*.32&&b.x0<cx+sh*.32&&b.y0<cy+sh*.3&&b.y1>cy-sh*.3;const p=Math.max(g.pad*w,g.pad?-99999:sh*.012);return cx>b.x0-p&&cx<b.x1+p&&cy>b.y0-p&&cy<b.y1+p}).sort((a,b)=>dist(a)-dist(b));return g.wide?near:near.slice(0,1)}

/* ---------- 영상에서 사람 찾기 ---------- */
const N=384,work=document.createElement('canvas');work.width=work.height=N;const wg=work.getContext('2d',{willReadFrequently:true});let turn=0,lookT=0,rate=0;
function crop(side){const v=$('cam'),x=(src.w-side)/2,y=(src.h-side)/2;wg.drawImage(v,x,y,side,side,0,0,N,N);return{px:wg.getImageData(0,0,N,N).data,x,y,k:side/N}}
function look(){const v=$('cam');if(S.mode!=='cam'||Eye.busy||!v.videoWidth||v.readyState<2)return;src.w=v.videoWidth;src.h=v.videoHeight;const sh=Math.min(src.w,src.h);
 /* 가운데에 사람이 없으면 번갈아 확대해서 멀리 있는 사람도 찾는다 */
 const mid=aimed(GUNS[0]).length>0,zoom=S.scan4?S.scan4.zoom:!mid&&++turn%2===0,shot=S.scan4;S.scan4=null;const c=shot?shot.c:crop(zoom?sh*.5:sh),t0=now();
 for(const d of detect(c.px,N,N))S.seen.set(d.id,{id:d.id,x:c.x+d.x*c.k,y:c.y+d.y*c.k,size:d.size*c.k,quad:d.quad.map(p=>[c.x+p[0]*c.k,c.y+p[1]*c.k]),t:t0});
 Eye.look(c.px,N,r=>{if(r.err||S.mode!=='cam'){if(shot)settle(shot);return}rate=now()-t0;const px=new Uint8ClampedArray(r.px),out=[];
  for(const b of r.boxes){const[x,y,w,h,s]=b;if(h<16||w<6||w>h*1.9)continue;const n={x0:c.x+x*c.k,y0:c.y+y*c.k,x1:c.x+(x+w)*c.k,y1:c.y+(y+h)*c.k,t:t0,s,f:clothes(px,N,b)};if(out.some(o=>iou(o,n)>.6))continue;
   n.raw=n.f;const o=targets.filter(o=>o.f).map(o=>[iou(o,n),o]).sort((a,z)=>z[0]-a[0])[0];if(o&&o[0]>.3)n.f=n.f.map((v,i)=>o[1].f[i]*.6+v*.4);n.who=name(n);out.push(n)}
  if(zoom&&!shot){targets=[...targets.filter(o=>now()-o.t<450&&!out.some(n=>iou(o,n)>.3)),...out]}else targets=out;
  if(shot)settle(shot);if(S.shoot4)learn()})}

/* ---------- 옷 색 찍기 ---------- */
function learn(){const L=S.shoot4,b=aimed({pad:0})[0];if(!b||b.y1-b.y0<Math.min(src.w,src.h)*.35){L.got=[];return say(`${L.name} 님을 가운데에 맞춰요`,b?'조금 더 가까이 가요':'머리부터 다리까지 보이게 서요',900)}
 L.got.push(b.raw);say(`${L.name} 님 옷 색을 찍는 중`,'그대로 있어요',900);if(L.got.length<6)return;
 S.looks[L.peer]={t:Math.round(clock()),f:L.got[0].map((_,i)=>Math.round(L.got.reduce((s,g)=>s+g[i],0)/L.got.length))};S.shoot4=null;drip(3);buzz(40);
 const who=[{peer:rid,name:S.name},...others().map(view)],near=who.find(w=>w.peer!==L.peer&&S.looks[w.peer]&&differ(S.looks[w.peer].f,S.looks[L.peer].f)<.16);say(near?`${near.name} 님과 옷 색이 비슷해요`:'다 찍었어요',near?'겉옷을 바꾸거나 종이 부적을 붙이면 정확해요':'',near?3500:1200);tell();paint()}

/* ---------- 발사 ---------- */
function shoot(){const g=GUNS[S.gun],t=now();if(S.phase!=='play'||S.out||S.loadAt||t-S.last<g.gap)return;if(S.ammo[S.gun]<1){snd.dry();return say('물이 없어요','물 채우기를 눌러요',900)}
 S.last=t;S.ammo[S.gun]--;snd.shot();$('art').classList.add('kick');setTimeout(()=>$('art').classList.remove('kick'),70);
 if(S.mode==='sim')return settle({g});
 /* 방아쇠를 당긴 순간의 화면으로 판정한다 */
 const sh=Math.min(src.w,src.h);if(!src.w)return;const b=aimed(GUNS[0])[0],zoom=!g.wide&&!(b&&b.y1-b.y0>sh*.42);S.scan4={g,zoom,c:crop(zoom?sh*.5:sh)};look();paint()}
function settle({g}){const t=now(),A=aimed(g),got=A.filter(b=>b.who&&hittable(b.who)),ends=(got.length?got:[null]).map(b=>b?toScreen(clamp(src.w/2,b.x0,b.x1),clamp(src.h/2,b.y0,b.y1)):[innerWidth/2,innerHeight/2]);
 for(const e of ends)S.fx.push({t,x:e[0],y:e[1],hit:got.length>0,big:g.hold,wide:g.wide});if(S.phase!=='play')return;
 for(const{who:o}of got){if(S.mode==='sim'){if(t<o.inv){say('물막이에 막혔어요','',700);continue}const n=Math.min(o.em,g.dmg);o.em-=n;o.inv=t+INV;o.cast=0;if(!o.em)o.out=t+6000;win(o.name,n)}else S.hits.push([S.hid++,o.peer,g.dmg])}
 if(!got.length&&A.length&&!A[0].who&&others().length)say('누구인지 헷갈려요','잠깐 더 겨누거나 옷을 다시 찍어요',1300);if(got.length)tell();paint()}
function press(){wake();const g=GUNS[S.gun];if(g.hold){if(S.phase==='play'&&!S.out&&!S.loadAt){if(S.ammo[S.gun]<1)return shoot();S.hold=now();tone(110,330,g.hold/1000,'sine',.12)}}else shoot()}
function release(){if(!S.hold)return;const ok=now()-S.hold>=GUNS[1].hold;S.hold=0;if(ok)shoot();else say('조금 더 모아요','',700)}
function reload(){if(S.loadAt||S.phase!=='play')return;S.loadAt=now()+1600;S.hold=0;snd.load();paint()}

/* ---------- 혼자 연습용 마당 ---------- */
let bots=[];const cam={yaw:0,pitch:0},FW=720,FH=1280,F=900;
function pr(x,y,z){const c=Math.cos(cam.yaw),s=Math.sin(cam.yaw),X=x*c-z*s,Z=x*s+z*c;return Z<.2?null:[world.width/2+X/Z*F,world.height/2+(cam.pitch*F)-y/Z*F,Z]}
const world=$('world');
function yard(dt){targets=[];const land=innerWidth>innerHeight,w=land?FH:FW,h=land?FW:FH;if(world.width!==w){world.width=w;world.height=h}const g=world.getContext('2d'),hz=h/2+cam.pitch*F;
 let s=g.createLinearGradient(0,hz-700,0,hz);s.addColorStop(0,'#3b1230');s.addColorStop(1,'#d9654a');g.fillStyle=s;g.fillRect(0,0,w,h);
 const moon=pr(-3,4.2,9);if(moon){g.fillStyle='#ffe9b0';g.beginPath();g.arc(moon[0],moon[1],74,0,7);g.fill()}
 for(let i=0;i<24;i++){const a=i/24*6.283,b=(i+1)/24*6.283,p=pr(Math.sin(a)*9,1.1,Math.cos(a)*9),q=pr(Math.sin(b)*9,1.1,Math.cos(b)*9);if(!p||!q)continue;const p2=pr(Math.sin(a)*9,-1.5,Math.cos(a)*9),q2=pr(Math.sin(b)*9,-1.5,Math.cos(b)*9);
  g.fillStyle='#e9c79c';g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(q[0]+1,q[1]);g.lineTo(q2[0]+1,q2[1]);g.lineTo(p2[0],p2[1]);g.fill();
  g.fillStyle='#4a2230';g.beginPath();g.moveTo(p[0]-14,p[1]);g.lineTo((p[0]+q[0])/2,p[1]-46);g.lineTo(q[0]+14,q[1]);g.fill();g.fillStyle='#8f2418';g.fillRect(p[0]-9,p[1],18,p2[1]-p[1]);
  if(i%3===0){g.fillStyle='#ffd23f';g.beginPath();g.ellipse(p[0],p[1]+54,17,24,0,0,7);g.fill()}}
 const fl=pr(Math.sin(cam.yaw)*9,-1.5,Math.cos(cam.yaw)*9);s=g.createLinearGradient(0,fl[1],0,h+200);s.addColorStop(0,'#a4553c');s.addColorStop(1,'#5a2430');g.fillStyle=s;g.fillRect(0,fl[1],w,h);
 const all=bots.map(b=>({b,yaw:b.yaw,d:b.dist})).sort((a,b)=>b.d-a.d);
 for(const o of all){const x=Math.sin(o.yaw)*o.d,z=Math.cos(o.yaw)*o.d,p=pr(x,0,z);if(!p)continue;const u=F/p[2],b=o.b;
  const t=now()/1000,bob=calm?0:Math.sin(t*3+b.tag)*.05,X=p[0],Y=p[1]-bob*u,col=TAGS[b.tag][1];g.globalAlpha=b.out?.25:1;
  g.fillStyle='#0004';g.beginPath();g.ellipse(X,p[1]+1.45*u,.45*u,.1*u,0,0,7);g.fill();
  g.fillStyle=col;g.beginPath();g.moveTo(X-.5*u,Y+1.2*u);g.bezierCurveTo(X-.75*u,Y-.1*u,X-.4*u,Y-.4*u,X-.32*u,Y-.75*u);g.quadraticCurveTo(X-.05*u,Y-.7*u,X+.02*u,Y-1.2*u);g.bezierCurveTo(X+.2*u,Y-.7*u,X+.75*u,Y-.3*u,X+.5*u,Y+1.2*u);g.quadraticCurveTo(X,Y+1.5*u,X-.5*u,Y+1.2*u);g.fill();
  g.fillStyle='#1f1418';for(const e of[-1,1]){g.beginPath();g.arc(X+e*.15*u,Y-.36*u,.055*u,0,7);g.fill()}g.beginPath();g.arc(X,Y-.23*u,.11*u,0,3.14);g.fill();g.globalAlpha=1;
  if(!b.out)targets.push({who:b,x0:X-.42*u,y0:Y-.75*u,x1:X+.42*u,y1:Y+1.2*u,t:now()});
  if(b.cast){g.strokeStyle='#2f8fe0';g.lineWidth=10;g.beginPath();g.arc(X,Y-.3*u,.62*u,-1.57,-1.57+6.283*Math.min(1,(now()-b.cast)/2200));g.stroke()}}
 if(S.phase==='play')for(const b of bots){b.yaw+=b.v*dt;b.turn=Math.sin(now()/1400+b.tag)*.5;b.next-=dt;if(b.yaw>1.1||b.yaw<-1.1)b.v=-Math.sign(b.yaw)*Math.abs(b.v);if(b.out){if(now()>b.out){b.out=0;b.em=3}continue}
  if(b.cast){if(now()-b.cast>2200){b.cast=0;if(!S.out&&now()>S.inv){S.em--;b.em++;S.inv=now()+1050;ouch(b.name,1)}}}else if(b.next<0){b.next=6+Math.random()*4;b.cast=now()}}}


/* ---------- 매 프레임 ---------- */
const fx=$('fx');let before=now(),painted=0;
function frame(){requestAnimationFrame(frame);if(!S.mode)return;const t=now(),dt=Math.min(.05,(t-before)/1000);before=t;
 if(S.mode==='sim'){yard(dt);src.w=world.width;src.h=world.height}else if(t-lookT>70||S.scan4){lookT=t;look()}
 if(S.phase==='count'&&left()<=S.m.dur){S.phase='play';snd.bell();say('뺏어라!')}
 if((S.phase==='play'||S.phase==='count')&&left()<=0)finish();
 if(S.loadAt&&t>S.loadAt){S.loadAt=0;S.ammo=GUNS.map(g=>g.max);paint()}
 if(S.phase==='play'){if(S.out&&t>S.out){S.out=0;S.em=Math.max(S.em,BACK);S.inv=t+3000;say('다시 불이 붙었어요');tell()}
  const c=Math.min(src.w,src.h)*.06;if(fresh().some(k=>k.id>=PLAYERS&&Math.hypot(k.x-src.w/2,k.y-src.h/2)<Math.max(k.size,c))){S.heat+=dt;if(S.heat>1&&t>S.heatAt){S.heatAt=t+12000;S.heat=0;S.ammo=GUNS.map(g=>g.max);S.loadAt=0;if(S.out)S.out=t;snd.load();say('화로에서 물을 데워 채웠어요')}}else S.heat=0}
 draw(t);if(t-painted>200)paint()}
function draw(t){const r=Math.min(2,devicePixelRatio||1),W=innerWidth,H=innerHeight;if(fx.width!==Math.round(W*r)||fx.height!==Math.round(H*r)){fx.width=Math.round(W*r);fx.height=Math.round(H*r)}const g=fx.getContext('2d');g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,W,H);if(!src.w)return;
 g.textAlign='center';g.lineJoin='round';const txt=(s,x,y,c,z)=>{g.font=`${z}px "Black Han Sans",sans-serif`;g.lineWidth=5;g.strokeStyle='#1f1418';g.strokeText(s,x,y);g.fillStyle=c;g.fillText(s,x,y)};
 for(const b of targets){if(t-b.t>450)continue;const p=toScreen(b.x0,b.y0),q=toScreen(b.x1,b.y1),cx=(p[0]+q[0])/2,w=q[0]-p[0],h=q[1]-p[1],o=b.who,col=o?TAGS[o.tag][1]:'#fff6e6',n=o?Math.min(o.em,12):0,safe=o&&(S.mode==='sim'?t<o.inv:o.inv);
  txt(o?o.name:others().length?'누구?':'사람',cx,Math.max(150,p[1]-16),'#fff6e6',22);
  if(safe){g.strokeStyle='#8fd0ff';g.lineWidth=5;g.setLineDash([14,10]);g.beginPath();g.ellipse(cx,p[1]+h/2,w*.62+10,h*.54+8,0,0,7);g.stroke();g.setLineDash([])}
  for(let i=0;i<n;i++){const a=i/n*6.283+(calm?0:t/900),z=Math.max(8,Math.min(20,h*.045));wisp(g,cx+Math.cos(a)*(w*.6+18),p[1]+h*.38+Math.sin(a)*(w*.18+10),z,col)}}
 for(const k of fresh()){if(S.mode!=='cam')break;const q=k.quad.map(p=>toScreen(...p));g.strokeStyle=TAGS[k.id][1];g.lineWidth=3;g.beginPath();q.forEach(p=>g.lineTo(p[0],p[1]));g.closePath();g.stroke();if(k.id>=PLAYERS){const c=toScreen(k.x,k.y);txt('화로',c[0],c[1]-k.size*c[2]*.75-8,TAGS[k.id][1],24)}}
 const gun=GUNS[S.gun],on=S.phase==='play'&&aimed(gun).some(k=>k.who&&hittable(k.who)),x=W/2,y=H/2,R=gun.wide?Math.min(W,H)*.32:28;g.strokeStyle=on?'#ffd23f':'#fff6e6';g.lineWidth=on?6:3;
 for(let i=0;i<3;i++){g.beginPath();g.arc(x,y,R,i*2.094-.55-1.57,i*2.094+.55-1.57);g.stroke()}g.fillStyle=g.strokeStyle;g.beginPath();g.arc(x,y,3,0,7);g.fill();
 const ring=(p,c)=>{g.strokeStyle=c;g.lineWidth=7;g.beginPath();g.arc(x,y,44,-1.57,-1.57+6.283*Math.min(1,p));g.stroke()};if(S.hold)ring((t-S.hold)/gun.hold,'#5bb8ff');if(S.shoot4)ring(S.shoot4.got.length/6,'#ffd23f');if(S.heat>.05&&t>S.heatAt)ring(S.heat,'#ffb02e');
 const art=$('art').getBoundingClientRect(),nx=W/2,ny=art.height?art.top+6:H-150;
 S.fx=S.fx.filter(e=>t-e.t<(e.wet?1500:620));
 for(const e of S.fx){const T=t-e.t;if(e.wet){g.globalAlpha=Math.max(0,1-T/1500);for(const[a,b,z]of e.wet)drop(g,a*W,b*H+(calm?0:T*.05),z);g.globalAlpha=1;continue}
  const lanes=e.wide?[-1,-.5,0,.5,1]:[0];for(const l of lanes)for(let i=0;i<16;i++){const p=T/230-i*.045;if(p<0||p>1)continue;const s=(e.big?17:e.wide?8:10)*(1.25-p*.6)*(1-i*.03);drop(g,nx+(e.x-nx)*p+l*p*Math.min(W,H)*.26+Math.sin(i*7+p*5)*3,ny+(e.y-ny)*p-Math.sin(p*3.14)*26,s)}
  if(e.hit&&T>200){const k=(T-200)/420;g.globalAlpha=Math.max(0,1-k);for(let i=0;i<12;i++){const a=i*.5236;drop(g,e.x+Math.cos(a)*k*95,e.y+Math.sin(a)*k*70+k*k*50,11*(1-k)+3)}wisp(g,e.x+(70-e.x)*k,e.y+(50-e.y)*k,15,'#ffd23f');g.globalAlpha=1}}
 if(S.out){g.fillStyle='#1f1418aa';g.fillRect(0,0,W,H)}
 if(S.phase==='count')txt(Math.ceil(left()-S.m.dur),W/2,H*.4,'#ffd23f',110)}
function drop(g,x,y,r){g.fillStyle='#5bb8ffdd';g.beginPath();g.arc(x,y,r,0,7);g.fill();g.fillStyle='#fffc';g.beginPath();g.arc(x-r*.3,y-r*.35,r*.28,0,7);g.fill()}
function wisp(g,x,y,r,c){g.fillStyle=c;g.beginPath();g.moveTo(x,y-r*1.9);g.quadraticCurveTo(x+r*1.2,y-r*.4,x+r*.9,y+r*.3);g.arc(x,y+r*.1,r*.92,.2,2.94);g.quadraticCurveTo(x-r*1.1,y-r*.5,x,y-r*1.9);g.fill();g.fillStyle='#fff6e6';g.beginPath();g.arc(x,y+r*.25,r*.42,0,7);g.fill()}

/* ---------- 물총 그림: 호리병, 장독, 접부채에서 따온 장난감 ---------- */
function gunArt(i,p,u){const id='c'+i+u,lv=(t,b)=>b-(b-t)*p,tank=(d,t,b)=>`<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="#dff6ff"/><g clip-path="url(#${id})"><rect x="0" y="${lv(t,b)}" width="170" height="200" fill="#5bb8ff"/><rect x="0" y="${lv(t,b)}" width="170" height="5" fill="#c9ecff"/></g><path d="${d}" fill="none" stroke="#1f1418" stroke-width="5"/>`,o='stroke="#1f1418" stroke-width="5" stroke-linejoin="round"';
 return`<svg viewBox="0 0 170 196" aria-hidden="true">${[
 `<path d="M62 150h46l10 46H52z" fill="#ff7a59" ${o}/>${tank('M85 48c20 0 26 14 22 26-3 8 0 12 8 18 22 16 18 66-30 66s-52-50-30-66c8-6 11-10 8-18-4-12 2-26 22-26z',50,156)}<path d="M74 22h22l5 30H69z" fill="#ffd23f" ${o}/><circle cx="85" cy="18" r="11" fill="#ff7a59" ${o}/><path d="M60 88q25 12 50 0" stroke="#ff7a59" stroke-width="9" fill="none"/>`,
 `<path d="M58 160h54l8 36H50z" fill="#6fe3e1" ${o}/><path d="M44 70h82c26 26 22 78-12 94H56C22 148 18 96 44 70z" fill="#a4553c" ${o}/>${tank('M85 86c20 0 30 13 30 32s-10 32-30 32-30-13-30-32 10-32 30-32z',88,148)}<path d="M36 58h98v16H36z" fill="#c97a54" ${o}/><path d="M66 24h38v34H66z" fill="#6fe3e1" ${o}/><path d="M60 6h50v20H60z" fill="#ffd23f" ${o}/>`,
 `<path d="M68 146h34l8 50H60z" fill="#ffd23f" ${o}/><path d="M85 128L16 42Q85-22 154 42z" fill="#ff8fc0" ${o}/><path d="M85 128L38 26M85 128L67 13M85 128L103 13M85 128L132 26" stroke="#1f1418" stroke-width="3"/><path d="M85 128L16 42Q85-22 154 42l-13 16Q85 8 29 58z" fill="#fff6e6" ${o}/>${tank('M85 96c22 0 34 13 34 30s-12 30-34 30-34-13-34-30 12-30 34-30z',98,154)}`][i]}</svg>`}

/* ---------- 화면 글자 ---------- */
const put=(e,h)=>{if(e._h!==h){e._h=h;e.innerHTML=h}};
function paint(){painted=now();if(!S.mode)return;const pl=S.phase==='play'||S.phase==='count',d=S.phase==='count'?S.m.dur:Math.ceil(left()),g=GUNS[S.gun];
 if(now()>sayT)$('msg').textContent=S.out?`${Math.ceil((S.out-now())/1000)}초 뒤 돌아와요`:'';
 $('embers').textContent=pl?`불 ${S.em}`:'';$('clock').textContent=pl?`${Math.floor(d/60)}:${String(d%60).padStart(2,'0')}`:'';$('ctl').hidden=!pl;$('wait').hidden=!(S.mode==='cam'&&S.phase==='wait'&&!S.shoot4);
 put($('art'),gunArt(S.gun,S.loadAt?0:S.ammo[S.gun]/g.max,'h'));put($('ammo'),S.loadAt?'…':`${S.ammo[S.gun]} / ${g.max}`);put($('guns'),GUNS.map((q,i)=>`<button data-g="${i}" aria-pressed="${i===S.gun}">${q.k}</button>`).join(''));
 const T=S.final||table();put($('rank'),pl?T.slice(0,4).map(p=>`${p.me?'나':esc(p.name)} ${p.em}`).join('<br>'):'');
 if(S.phase==='wait'){const o=others().map(view),need=o.length>1;$('net').textContent=net||(o.length?`${o.length+1}명이 모였어요. ${need?'옷을 한 번씩 찍은 뒤 ':''}한 사람만 시작을 눌러요.`:'친구에게 QR을 보여 주거나 링크를 보내요.');
  put($('who'),[{name:(S.name||'깨비')+' (나)',tag:S.tag,team:S.team,peer:rid,me:1},...o].map(p=>`<li><i style="background:${TAGS[p.tag][1]}"></i><span>${esc(p.name)}${$('mode').value==='team'?' · '+(p.team?'홍등':'청등'):''}</span>${need?p.me?(S.looks[rid]?'옷 찍음':'친구가 내 옷을 찍어요'):`<button data-look="${esc(p.peer)}">${S.looks[p.peer]?'다시 찍기':'옷 찍기'}</button>`:''}</li>`).join(''));
  const n=targets.filter(b=>now()-b.t<450);$('seen').textContent=n.length?`지금 보이는 사람: ${n.map(b=>b.who?.name||'누구?').join(', ')}`:'친구를 비추면 잘 알아보는지 볼 수 있어요.';$('team').textContent=S.team?'나는 홍등편':'나는 청등편'}
 if(S.phase==='end'){let h;if(S.m.mode==='team'&&S.mode==='cam'){const s=[0,0];T.forEach(p=>s[p.team]+=p.em);h=s[0]===s[1]?`비겼어요, ${s[0]} 대 ${s[1]}`:`${s[0]>s[1]?'청등':'홍등'}편이 이겼어요, ${Math.max(...s)} 대 ${Math.min(...s)}`}else h=T.length>1&&T[0].em===T[1].em?'비겼어요':T[0].me?'내가 이겼어요':`${T[0].name} 님이 이겼어요`;
  $('endt').textContent=h;put($('score'),T.map(p=>`<li><i style="background:${TAGS[p.tag][1]}"></i><span>${esc(p.name)}${p.me?' (나)':''}</span>불 ${p.em}개</li>`).join(''))}}
function drawTags(){const box=$('tags');if(!box.children.length)box.innerHTML=TAGS.slice(0,PLAYERS).map((t,i)=>`<button data-t="${i}"><svg viewBox="0 0 34 42" aria-hidden="true"><path d="M18 1c3 9 14 14 14 26a15 15 0 0 1-30 0c0-6 4-10 6-15 2 2 3 4 3 6 5-4 7-10 7-17z" fill="${t[1]}" stroke="#1f1418" stroke-width="1.5"/><circle cx="12" cy="27" r="2" fill="#1f1418"/><circle cx="22" cy="27" r="2" fill="#1f1418"/><path d="M13 32q4 4 8 0" stroke="#1f1418" stroke-width="2" fill="none"/></svg><span>${t[0]}</span></button>`).join('');[...box.children].forEach((b,i)=>b.setAttribute('aria-pressed',i===S.tag))}
$('gunhelp').innerHTML=GUNS.map((g,i)=>`<div class="gun">${gunArt(i,.7,'l')}<p><b>${g.k}</b>${g.d}</p></div>`).join('');drawTags();

/* ---------- 들어가기, 나가기 ---------- */
let stream=null,lock=null;const awake=()=>navigator.wakeLock?.request('screen').then(l=>lock=l,()=>{});
async function camera(){stream?.getTracks().forEach(t=>t.stop());const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30}}});stream=s;$('cam').srcObject=s;await $('cam').play()}
function open(mode){S.mode=mode;S.phase='wait';S.seen.clear();S.fx=[];S.shoot4=S.scan4=null;targets=[];src.w=0;$('lobby').hidden=true;$('stage').hidden=false;$('end').hidden=true;$('cam').hidden=mode==='sim';world.hidden=mode!=='sim';awake();paint()}
function leave(){stream?.getTracks().forEach(t=>t.stop());stream=null;$('cam').srcObject=null;lock?.release().catch(()=>{});lock=null;room?.close();room=null;S.mode=null;S.phase='lobby';S.hold=S.out=S.loadAt=0;S.shoot4=S.scan4=S.final=null;S.m={n:0,by:'',mode:'solo',dur:0,end:0};$('stage').hidden=true;$('lobby').hidden=false;drawTags()}
const fail=m=>{$('err').hidden=false;$('err').textContent=m;$('err').scrollIntoView({block:'center'})};
const ABC='ACDEFHJKLMNPRTUVWXY3479';const clean=s=>String(s).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5);
async function enter(c){wake();$('err').hidden=true;if(!S.name)return fail('이름을 먼저 적어 주세요.');if(c.length!==5)return fail('방 번호 다섯 자리를 적어 주세요.');$('enter').disabled=$('joinb').disabled=true;let step='cam';
 try{if(!navigator.mediaDevices?.getUserMedia)throw{name:'none'};await camera();step='eye';$('busy').hidden=false;await Eye.load(p=>{$('bar').style.width=p*100+'%';$('busyt').textContent=p<1?`${Math.round(p*100)}% 받는 중. 처음 한 번만 받아요.`:'거의 다 됐어요.'});
  history.replaceState(null,'','#'+c);qr(c);open('cam');connect(c);tell()}
 catch(e){stream?.getTracks().forEach(t=>t.stop());stream=null;fail(step==='eye'?'사람 찾는 기능을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.':e.name==='NotAllowedError'?'카메라 사용이 막혀 있어요. 주소창의 사이트 설정에서 카메라를 허용하고 다시 눌러 주세요.':e.name==='NotFoundError'?'이 기기에서 카메라를 찾지 못했어요.':e.name==='NotReadableError'?'다른 앱이 카메라를 쓰고 있어요. 그 앱을 닫고 다시 눌러 주세요.':'여기서는 카메라를 켤 수 없어요. 메신저 안에서 열렸다면 이 주소를 크롬이나 사파리에서 열어 주세요.')}
 $('busy').hidden=true;$('enter').disabled=$('joinb').disabled=false}
const link=()=>location.href.split('#')[0]+'#'+code;
function qr(c){code=c;$('roomno').textContent=c;const q=qrcode(0,'M');q.addData(link());q.make();const n=q.getModuleCount(),v=$('qr');v.width=v.height=(n+4)*4;const g=v.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,v.width,v.width);g.fillStyle='#000';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))g.fillRect((x+2)*4,(y+2)*4,4,4)}
$('share').onclick=async()=>{const url=link();try{if(navigator.share)return await navigator.share({title:'깨비불 뺏기',text:'물총 들고 들어와!',url});await navigator.clipboard.writeText(url);say('링크를 복사했어요')}catch(e){if(e.name!=='AbortError')say(code,'방 번호를 알려 주세요',4000)}};
const invited=()=>{const c=clean(location.hash.slice(1));if(c.length===5&&!S.mode){$('code').value=c;$('enter').textContent=`${c} 방에 들어가기`;$('enter').dataset.c=c;$('joinb').textContent='새 방 만들기'}};invited();addEventListener('hashchange',invited);
const fresh5=()=>Array.from(crypto.getRandomValues(new Uint8Array(5)),b=>ABC[b%ABC.length]).join('');
$('enter').onclick=()=>enter($('enter').dataset.c||fresh5());$('joinb').onclick=()=>{const typed=clean($('code').value);enter($('enter').dataset.c&&typed===$('enter').dataset.c?fresh5():typed)};
$('sim').onclick=()=>{wake();cam.yaw=cam.pitch=0;open('sim');start();say('화면을 끌어 겨눠요','파란 고리가 다 차기 전에 맞히면 물을 안 맞아요',3500)};
$('start').onclick=start;$('again').onclick=()=>{$('end').hidden=true;if(S.mode==='sim')start();else{S.phase='wait';paint()}};$('home').onclick=$('quit').onclick=()=>S.shoot4?(S.shoot4=null,paint()):leave();
$('name').oninput=e=>{S.name=e.target.value.trim().slice(0,8);save()};$('mode').onchange=paint;$('team').onclick=()=>{S.team^=1;save();tell();paint()};
$('tags').onclick=e=>{const b=e.target.closest('button');if(b){S.tag=+b.dataset.t;save();drawTags()}};
$('who').onclick=e=>{const b=e.target.closest('[data-look]');if(!b)return;const p=others().map(view).find(v=>v.peer===b.dataset.look);if(p){S.shoot4={peer:p.peer,name:p.name,got:[]};paint()}};
$('guns').onclick=e=>{const b=e.target.closest('button');if(b){S.gun=+b.dataset.g;S.hold=0;paint()}};$('load').onclick=reload;
let fireId=null;$('fire').onpointerdown=e=>{e.preventDefault();if(fireId!==null)return;fireId=e.pointerId;try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}press()};$('fire').onpointerup=e=>{if(e.pointerId===fireId){fireId=null;release()}};$('fire').onpointercancel=e=>{if(e.pointerId===fireId){fireId=null;S.hold=0}};$('fire').oncontextmenu=e=>e.preventDefault();
let drag=null;$('stage').onpointerdown=e=>{if(S.mode==='sim'&&!drag&&!e.target.closest('button,.panel'))drag=[e.clientX,e.clientY,e.pointerId]};addEventListener('pointermove',e=>{if(!drag||drag[2]!==e.pointerId)return;cam.yaw-=(e.clientX-drag[0])*.0032;cam.pitch=clamp(cam.pitch+(e.clientY-drag[1])*.0025,-.5,.5);drag=[e.clientX,e.clientY,e.pointerId]});for(const n of['pointerup','pointercancel'])addEventListener(n,e=>{if(drag?.[2]===e.pointerId)drag=null});
addEventListener('keydown',e=>{if(!S.mode||e.repeat&&e.code==='Space'||e.target.closest?.('.panel'))return;const k=e.code;if(k==='Space'){e.preventDefault();press()}else if(k==='KeyR')reload();else if(/^Digit[123]$/.test(k)){S.gun=+k[5]-1;S.hold=0;paint()}else if(S.mode==='sim'){if(k==='ArrowLeft')cam.yaw-=.08;if(k==='ArrowRight')cam.yaw+=.08;if(k==='ArrowUp')cam.pitch+=.05;if(k==='ArrowDown')cam.pitch-=.05}});addEventListener('keyup',e=>{if(e.code==='Space')release()});
document.addEventListener('visibilitychange',async()=>{if(document.hidden||!S.mode)return;ac?.resume().catch(()=>{});awake();if(S.mode!=='cam')return;const t=stream?.getVideoTracks()[0];try{if(!t||t.readyState==='ended'||t.muted)await camera();else await $('cam').play()}catch{leave();fail('카메라가 꺼졌어요. 다시 들어와 주세요.')}});
frame();
