// Word-level alignment of a complete narration. No estimated sentence lengths.
const normalize=s=>String(s??"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
export function alignNarration(parts,words,total,silences=[]){
  if(!Array.isArray(parts)||parts.length<2||!Array.isArray(words)||!Number.isFinite(total)||total<=0)throw Error("Narración o transcripción inválida");
  const expected=[],ranges=[];
  for(const part of parts){const begin=expected.length;expected.push(...normalize(part));if(expected.length===begin)throw Error("Sección sin palabras");ranges.push([begin,expected.length]);}
  const heard=[];
  for(const [source,w] of words.entries()){if(w.type&&w.type!=="word")continue;if(/^\s*\[[^\]]+\]\s*$/.test(w.text||""))continue;const start=Number(w.start),end=Number(w.end);if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<start||end>total+.25)throw Error("Marca temporal fuera de audio");for(const token of normalize(w.text))heard.push({token,start,end,source});}
  const n=expected.length,m=heard.length;if(!n||!m||n>2000||m>2400)throw Error("Longitud de narración no admitida");
  const cols=m+1,dp=new Uint16Array((n+1)*cols),back=new Uint8Array(dp.length);
  for(let i=1;i<=n;i++){dp[i*cols]=i;back[i*cols]=1;}
  for(let j=1;j<=m;j++){dp[j]=j;back[j]=2;}
  for(let i=1;i<=n;i++)for(let j=1;j<=m;j++){const k=i*cols+j,d=dp[k-cols-1]+(expected[i-1]===heard[j-1].token?0:1),a=dp[k-cols]+1,b=dp[k-1]+1;if(d<=a&&d<=b){dp[k]=d;back[k]=0;}else if(a<=b){dp[k]=a;back[k]=1;}else{dp[k]=b;back[k]=2;}}
  if(dp[n*cols+m]/Math.max(n,m)>.12)throw Error("La voz no coincide suficientemente con el guion");
  const map=new Int32Array(n);map.fill(-1);let i=n,j=m;
  while(i||j){const b=back[i*cols+j];if(i&&j&&b===0){if(expected[i-1]===heard[j-1].token)map[i-1]=j-1;i--;j--;}else if(i&&(b===1||!j))i--;else j--;}
  const cuts=[0],details=[];
  for(const [begin,end] of ranges){let matches=0;for(let k=begin;k<end;k++)if(map[k]>=0)matches++;if(matches/(end-begin)<.8||map[begin]<0||map[end-1]<0)throw Error("Sección no alineada por completo");}
  for(let r=1;r<ranges.length;r++){const e=ranges[r][0],li=map[e-1],ri=map[e];if(ri!==li+1||heard[li].source===heard[ri].source)throw Error("No se pudo confirmar el límite entre frases");const left=heard[li].end,right=heard[ri].start;if(right<left-.035)throw Error("Marcas de voz superpuestas");let cut=(left+right)/2;
    const candidates=silences.filter(s=>Array.isArray(s)&&Number.isFinite(s[0])&&Number.isFinite(s[1])&&s[1]>s[0]&&s[0]<=right+.08&&s[1]>=left-.08&&Math.abs((s[0]+s[1])/2-cut)<=.2);
    let realSilence=false;if(candidates.length){const s=candidates.sort((a,b)=>Math.abs((a[0]+a[1])/2-cut)-Math.abs((b[0]+b[1])/2-cut))[0];cut=(Math.max(s[0],left-.05)+Math.min(s[1],right+.05))/2;realSilence=true;}
    if(cut<=cuts.at(-1)||cut>=total)throw Error("Corte de voz fuera de orden");cuts.push(cut);details.push({boundary:r,left,right,cut,realSilence});
  }
  cuts.push(total);return {cuts,details,editRatio:dp[n*cols+m]/Math.max(n,m)};
}
