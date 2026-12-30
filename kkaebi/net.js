/* 휴대폰끼리 직접 연결한다. 방을 먼저 연 사람이 중계하고, 그 사람이 나가면 남은 사람이 이어받는다. */
function makeRoom(code,id,onChange,onState){
 const PRE='kkaebibul-ar-v1-',MAX=8,P=new Map,conns=new Map,cfg=window.KK_PEER||{};let me={},host=false,peer=null,conn=null,last=0,off=0,best=1e9,closed=false,timer=0,dirty=false,fails=0,gen=0,since=0;
 const ok=(i,p)=>typeof i==='string'&&/^[a-z0-9]{6,20}$/.test(i)&&p&&typeof p==='object'&&JSON.stringify(p).length<6000;
 const change=()=>queueMicrotask(()=>!closed&&onChange());
 const flush=()=>{if(host){const all={[id]:me};for(const[i,p]of P)all[i]=p;const m={t:Date.now(),all};for(const c of conns.values())if(c.conn.open)c.conn.send(m)}else if(conn?.open)conn.send({id,p:me,t:Date.now()});dirty=false};
 const retry=ms=>{if(closed)return;clearTimeout(timer);const g=++gen;try{peer?.destroy()}catch{}peer=conn=null;host=false;conns.clear();onState(false,fails);timer=setTimeout(()=>g===gen&&claim(),ms)};
 function claim(){if(closed)return;const g=gen,p=peer=new Peer(PRE+code,cfg);let up=false;
  p.on('open',()=>{if(g!==gen)return;up=host=true;since=Date.now();off=0;fails=0;onState(true,0);change()});
  p.on('connection',c=>{c.on('data',d=>{if(g!==gen||!d||!ok(d.id,d.p)||d.id===id)return;const k=conns.get(d.id);if(!k){if(conns.size>=MAX-1){c.send({full:1});return setTimeout(()=>c.close(),500)}}else if(k.conn!==c){if(c.kk)return;k.conn.close()}if(c.kk&&c.kk!==d.id)return;c.kk=d.id;conns.set(d.id,{conn:c,t:Date.now()});P.set(d.id,d.p);dirty=true;change()});
   c.on('close',()=>{if(c.kk&&conns.get(c.kk)?.conn===c){conns.delete(c.kk);P.delete(c.kk);dirty=true;change()}})});
  p.on('disconnected',()=>{if(g===gen&&up)setTimeout(()=>{try{!p.destroyed&&p.disconnected&&p.reconnect()}catch{}},1500)});
  p.on('error',e=>{if(g!==gen)return;if(e.type==='unavailable-id'&&!up)return attach();if(!up||e.type==='unavailable-id'){fails++;retry(2500)}})}
 function attach(){const g=++gen;try{peer?.destroy()}catch{}const p=peer=new Peer(undefined,cfg);last=Date.now();
  p.on('open',()=>{if(g!==gen)return;const c=conn=p.connect(PRE+code,{reliable:true,serialization:'json'});c.on('open',()=>{last=Date.now();fails=0;flush();onState(true,0)});
   c.on('data',d=>{if(g!==gen||!d)return;if(d.full){closed=true;p.destroy();return onState(false,-1)}if(typeof d.t!=='number'||!d.all||typeof d.all!=='object')return;last=Date.now();const o=d.t-last;if(Math.abs(o-off)>400||best===1e9){off=o;best=0}else off+=(o-off)*.1;P.clear();for(const[i,q]of Object.entries(d.all).slice(0,MAX))if(i!==id&&ok(i,q))P.set(i,q);change()});
   c.on('close',()=>g===gen&&retry(400+Math.random()*1500))});
  p.on('error',()=>{if(g===gen){fails++;retry(800+Math.random()*2000)}})}
 const beat=setInterval(()=>{const t=Date.now();if(host){if(t-since>7000)for(const i of P.keys())if(!conns.has(i)){P.delete(i);dirty=true;change()}for(const[i,c]of conns)if(t-c.t>6000){conns.delete(i);P.delete(i);c.conn.close();dirty=true;change()}}else if(peer&&!host&&last&&t-last>9000){last=0;fails++;retry(500+Math.random()*2000)}if(dirty)flush()},90);
 claim();
 return{id,clock:()=>Date.now()+off,isHost:()=>host,peers:()=>[...P].map(([peer,presence])=>({peer,presence})),presence:p=>{me=p;dirty=true},close(){me={in:false};try{flush()}catch{}closed=true;clearInterval(beat);clearTimeout(timer);gen++;const p=peer;setTimeout(()=>{try{p?.destroy()}catch{}},250)}}}
