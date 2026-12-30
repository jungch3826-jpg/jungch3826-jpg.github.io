/* 카메라 화면에서 사람의 위치만 찾는다. 모든 계산은 이 휴대폰 안에서 한다.
   blob 워커는 페이지의 보안 규칙을 물려받아, 워커에서도 허용하지 않은 곳으로는 통신할 수 없다. */
const Eye={ready:null,busy:false,w:null,cb:null,
 load(onPart){return this.ready??=(async()=>{const at=n=>new URL('vendor/'+n,location.href).href,files=[['vision_wasm_internal.wasm',13793926],['person.tflite',4602795]],got=[0,0],total=18396721;
   const grab=async([n],i)=>{const r=await fetch(at(n));if(!r.ok)throw Error(n);const rd=r.body.getReader(),parts=[];for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);got[i]+=value.length;onPart((got[0]+got[1])/total)}return new Uint8Array(await new Blob(parts).arrayBuffer())};
   const[wasm,model]=await Promise.all(files.map(grab));
   const code=`self.exports={};self.module={exports:self.exports};importScripts(${JSON.stringify(at('vision.js'))});const KV=module.exports.ObjectDetector?module.exports:exports;let det;
onmessage=async e=>{const d=e.data;try{if(d.wasm){const u=URL.createObjectURL(new Blob([d.wasm],{type:'application/wasm'}));det=await KV.ObjectDetector.createFromOptions({wasmLoaderPath:${JSON.stringify(at('vision_wasm_internal.js'))},wasmBinaryPath:u},{baseOptions:{modelAssetBuffer:d.model,delegate:'CPU'},runningMode:'IMAGE',scoreThreshold:.38,maxResults:10,categoryAllowlist:['person']});postMessage({ok:1});return}
const r=det.detect(new ImageData(new Uint8ClampedArray(d.px),d.n,d.n));postMessage({px:d.px,boxes:r.detections.map(q=>[q.boundingBox.originX,q.boundingBox.originY,q.boundingBox.width,q.boundingBox.height,q.categories[0].score])},[d.px])}catch(x){postMessage({err:String(x&&x.message||x)})}}`;
   const w=this.w=new Worker(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));
   await new Promise((yes,no)=>{w.onmessage=e=>e.data.ok?yes():no(Error(e.data.err));w.onerror=e=>no(Error(e.message||'worker'));w.postMessage({wasm,model},[wasm.buffer,model.buffer])});
   w.onmessage=e=>{const c=this.cb;this.cb=null;this.busy=false;c&&c(e.data)}})().catch(e=>{this.ready=null;throw e})},
 look(px,n,cb){this.busy=true;this.cb=cb;this.w.postMessage({px:px.buffer,n},[px.buffer])}};

/* 옷 색: 윗옷과 아래옷을 각각 11칸(검정, 회색, 하양, 색상 8칸)의 비율로 나타낸다 */
function clothes(d,n,b){const[x,y,w,h]=b,out=new Array(22).fill(0);
 for(const[k,a,c]of[[0,.24,.46],[11,.56,.76]]){let s=0;const x0=Math.max(0,x+w*.33),x1=Math.min(n,x+w*.67),y0=Math.max(0,y+h*a),y1=Math.min(n,y+h*c),sx=Math.max(1,(x1-x0)/24),sy=Math.max(1,(y1-y0)/24);
  for(let v=y0;v<y1;v+=sy)for(let u=x0;u<x1;u+=sx){const i=((v|0)*n+(u|0))*4,r=d[i],g=d[i+1],l=d[i+2],M=Math.max(r,g,l),m=Math.min(r,g,l),D=M-m,sat=M?D/M:0,c1=Math.min(1,Math.max(0,(sat-.16)/.22))*Math.min(1,M/55),g1=1-c1,L=M/255;
   if(g1>0){const p=Math.min(2,Math.max(0,(L-.2)/.3)),q=Math.min(1,p|0);out[k+q]+=g1*(1-(p-q));out[k+q+1]+=g1*(p-q)}
   if(c1>0){const H=((M===r?(g-l)/D:M===g?2+(l-r)/D:4+(r-g)/D)+6)%6/6*8,q=H|0,f=H-q;out[k+3+q%8]+=c1*(1-f);out[k+3+(q+1)%8]+=c1*f}s++}
  for(let i=0;i<11;i++)out[k+i]=s?Math.round(out[k+i]/s*100):0}
 return out}
/* 0이면 같은 색, 1이면 전혀 다른 색. 이웃한 색끼리는 덜 다르게 센다 */
function differ(a,b){let t=0;for(const[k,w]of[[0,.6],[11,.4]]){const soft=v=>{const o=[];for(let i=0;i<3;i++)o.push(v[k+i]*.7+(i?v[k+i-1]*.15:v[k]*.15)+(i<2?v[k+i+1]*.15:v[k+2]*.15));for(let i=0;i<8;i++)o.push(v[k+3+i]*.6+v[k+3+(i+1)%8]*.2+v[k+3+(i+7)%8]*.2);return o},A=soft(a),B=soft(b);let s=0;for(let i=0;i<11;i++)s+=Math.abs(A[i]-B[i]);t+=w*s/200}return t}
