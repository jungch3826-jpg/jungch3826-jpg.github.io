/* ---------- 부적: 6x6 칸(검은 테두리 1칸 + 안쪽 4x4), 바깥 흰 여백 1칸 ---------- */
const CODES=[50494,27562,2653,63272,33506,60177,31234,38232,59124,9631];
const TAGS=[['솥','#ff7a59'],['빗자루','#ffd23f'],['방망이','#6fe3e1'],['짚신','#c9a0ff'],['부채','#ff8fc0'],['항아리','#8fd16a'],['북','#5fa8ff'],['등잔','#ffffff'],['화로 가','#ffb02e'],['화로 나','#ffb02e']];
const PLAYERS=8,bit=(c,i)=>c>>(15-i)&1;
const tagBlack=(id,x,y)=>x<0||y<0||x>5||y>5?0:x===0||y===0||x===5||y===5?1:bit(CODES[id],(y-1)*4+x-1);
function rot(c){let r=0;for(let y=0;y<4;y++)for(let x=0;x<4;x++)r=r<<1|bit(c,(3-x)*4+y);return r}
const ROT=CODES.map(c=>{const o=[c];for(let i=0;i<3;i++)o.push(rot(o[i]));return o});
const pop=n=>{let k=0;while(n){n&=n-1;k++}return k};
function drawTag(g,id,x,y,s){const c=s/8;g.fillStyle='#fff';g.fillRect(x,y,s,s);g.fillStyle='#000';for(let j=0;j<6;j++)for(let i=0;i<6;i++)if(tagBlack(id,i,j))g.fillRect(x+(i+1)*c-.3,y+(j+1)*c-.3,c+.6,c+.6)}
/* 단위 정사각형 -> 사각형 투영 */
function homo(q){const[[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q,dx1=x1-x2,dx2=x3-x2,sx=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,sy=y0-y1+y2-y3,d=dx1*dy2-dx2*dy1;
 const g=(sx*dy2-dx2*sy)/d,h=(dx1*sy-sx*dy1)/d,a=x1-x0+g*x1,b=x3-x0+h*x3,e=y1-y0+g*y1,f=y3-y0+h*y3;
 return(u,v)=>{const w=g*u+h*v+1;return[(a*u+b*v+x0)/w,(e*u+f*v+y0)/w]}}
/* 회색 영상에서 부적 찾기 */
const buf={n:0};
function detect(px,W,H){const N=W*H;
 if(buf.n!==N)Object.assign(buf,{n:N,g:new Uint8Array(N),s:new Uint32Array((W+1)*(H+1)),b:new Uint8Array(N),q:new Int32Array(N)});
 const{g,s,b,q}=buf,W1=W+1;
 for(let y=0,i=0;y<H;y++){let r=0;for(let x=0;x<W;x++,i++){const p=i*4;g[i]=(px[p]*77+px[p+1]*150+px[p+2]*29)>>8;r+=g[i];s[(y+1)*W1+x+1]=s[y*W1+x+1]+r}}
 const R=Math.round(W/12);
 for(let y=0,i=0;y<H;y++){const a=Math.max(0,y-R),c=Math.min(H,y+R+1);for(let x=0;x<W;x++,i++){const l=Math.max(0,x-R),r=Math.min(W,x+R+1),m=(s[c*W1+r]-s[a*W1+r]-s[c*W1+l]+s[a*W1+l])/((c-a)*(r-l));b[i]=g[i]<m-6&&g[i]<m*.93||g[i]<28?1:0}}
 const out=[];
 for(let i=0;i<N;i++){if(b[i]!==1)continue;let h=0,t=0,x0=W,x1=0,y0=H,y1=0,sx=0,sy=0;q[t++]=i;b[i]=2;
  while(h<t){const k=q[h++],x=k%W,y=(k-x)/W;sx+=x;sy+=y;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
   if(x>0&&b[k-1]===1){b[k-1]=2;q[t++]=k-1}if(x<W-1&&b[k+1]===1){b[k+1]=2;q[t++]=k+1}if(y>0&&b[k-W]===1){b[k-W]=2;q[t++]=k-W}if(y<H-1&&b[k+W]===1){b[k+W]=2;q[t++]=k+W}}
  const w=x1-x0+1,hh=y1-y0+1;if(w<13||hh<13||w>3.2*hh||hh>3.2*w||x0<2||y0<2||x1>W-3||y1>H-3||t<w*hh*.2)continue;
  const far=f=>{let m=-1e9,z=0;for(let j=0;j<t;j++){const k=q[j],x=k%W,v=f(x,(k-x)/W);if(v>m){m=v;z=k}}return[z%W,Math.floor(z/W),m]};
  const cx=sx/t,cy=sy/t,A=far((x,y)=>(x-cx)**2+(y-cy)**2),C=far((x,y)=>(x-A[0])**2+(y-A[1])**2),ux=C[0]-A[0],uy=C[1]-A[1],
   L=(x,y)=>ux*(y-A[1])-uy*(x-A[0]),B=far((x,y)=>-L(x,y)),D=far(L),len=ux*ux+uy*uy;
  if(B[2]<len*.12||D[2]<len*.12)continue;
  const mx=(A[0]+B[0]+C[0]+D[0])/4,my=(A[1]+B[1]+C[1]+D[1])/4,quad=[A,B,C,D].map(p=>{const dx=p[0]-mx,dy=p[1]-my,l=Math.hypot(dx,dy)||1;return[p[0]+.5+dx/l*.5,p[1]+.5+dy/l*.5]});
  const r=read(g,W,H,quad);if(r)out.push(r)}
 return out}
function read(g,W,H,quad){const P=homo(quad),at=(u,v)=>{const[x,y]=P(u,v),X=x-.5,Y=y-.5,i=Math.floor(X),j=Math.floor(Y);if(!(i>=0&&j>=0&&i<W-1&&j<H-1))return-1;const a=X-i,c=Y-j,k=j*W+i;return(g[k]*(1-a)+g[k+1]*a)*(1-c)+(g[k+W]*(1-a)+g[k+W+1]*a)*c};
 const cell=(i,j)=>{let s=0;for(const[a,c]of[[.5,.5],[.3,.5],[.7,.5],[.5,.3],[.5,.7]]){const v=at((i+a)/6,(j+c)/6);if(v<0)return-1;s+=v}return s/5};
 const bd=[],ring=[],inn=[];
 for(let k=0;k<6;k++){bd.push(cell(k,0),cell(k,5));if(k&&k<5)bd.push(cell(0,k),cell(5,k));for(const p of[[(k+.5)/6,-.1],[(k+.5)/6,1.1],[-.1,(k+.5)/6],[1.1,(k+.5)/6]])ring.push(at(...p))}
 const avg=a=>a.reduce((x,y)=>x+y,0)/a.length,dk=avg(bd),lt=avg(ring);if(lt-dk<28)return null;const th=dk+(lt-dk)*.5;
 if(bd.filter(v=>v>th).length>1||ring.filter(v=>v<th).length>3)return null;
 let code=0;for(let j=0;j<4;j++)for(let i=0;i<4;i++)code=code<<1|(cell(i+1,j+1)<th?1:0);
 for(let id=0;id<CODES.length;id++)for(let r=0;r<4;r++)if(pop(ROT[id][r]^code)<=1){const c=P(.5,.5);return{id,quad,x:c[0],y:c[1],size:(Math.hypot(quad[0][0]-quad[2][0],quad[0][1]-quad[2][1])+Math.hypot(quad[1][0]-quad[3][0],quad[1][1]-quad[3][1]))/2/1.414}}
 return null}

