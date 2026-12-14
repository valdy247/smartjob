// Isolated lab: identical comparison fixture, review gates, bounded remote adapter. No automatic paid execution.
export const fixture={
  "revision": "vmv-lab/1",
  "id": "electricity-01",
  "title": "El viaje de la electricidad",
  "duration": 20,
  "aspect": "9:16",
  "style": "2D vectorial luminoso y corte científico 2.5D; contornos definidos, sombras, profundidad por capas, sin texto ni logotipos",
  "shots": [
    {
      "id": "s1",
      "seconds": 5,
      "narration": "En un generador, el movimiento de un imán respecto a una bobina induce una corriente eléctrica.",
      "environment": "Interior de un generador, cobre y acero",
      "elements": [
        "rotor magnético",
        "bobina de cobre",
        "eje",
        "señal luminosa"
      ],
      "action": "Rotor gira, el campo magnético cambia y la señal luminosa aparece en las bobinas.",
      "camera": "Acercamiento al rotor y desplazamiento hasta el cable de salida.",
      "continuityOut": "Señal luminosa azul dorada sale a la derecha.",
      "methodC": "vector"
    },
    {
      "id": "s2",
      "seconds": 5,
      "narration": "La energía se transmite por los cables de la red. No es un electrón viajando a esa velocidad.",
      "environment": "Corte longitudinal de un cable y paisaje exterior",
      "elements": [
        "cubierta aislante",
        "conductor de cobre",
        "señal luminosa",
        "postes"
      ],
      "action": "La señal avanza por el conductor; las capas del cable quedan visibles.",
      "camera": "Seguimiento lateral continuo de la señal, cable fijo con paralaje.",
      "continuityIn": "Señal luminosa azul dorada entra por la izquierda.",
      "continuityOut": "Señal entra al transformador.",
      "methodC": "image-video"
    },
    {
      "id": "s3",
      "seconds": 5,
      "narration": "Los transformadores cambian la tensión para transportar y distribuir la energía.",
      "environment": "Subestación, corte interno del transformador",
      "elements": [
        "núcleo de hierro",
        "bobinados",
        "aisladores",
        "señal luminosa"
      ],
      "action": "Se ve la transferencia electromagnética entre bobinados sin dibujar un contacto eléctrico directo.",
      "camera": "Plano general, acercamiento al corte interno y salida hacia el cable.",
      "continuityIn": "Señal entra al transformador.",
      "continuityOut": "Señal de distribución sale hacia la vivienda.",
      "methodC": "vector"
    },
    {
      "id": "s4",
      "seconds": 5,
      "narration": "El tablero de protección distribuye los circuitos de la casa, y una lámpara convierte energía eléctrica en luz.",
      "environment": "Casa en corte transversal, tablero y sala",
      "elements": [
        "breaker",
        "cables",
        "lámpara",
        "paredes"
      ],
      "action": "La señal llega al tablero, continúa por el circuito y se enciende la lámpara.",
      "camera": "Seguimiento por el cable hasta el tablero, después plano abierto de la sala.",
      "continuityIn": "Señal de distribución llega a la vivienda.",
      "methodC": "vector"
    }
  ]
};
export function validateFixture(f){if(f.aspect!=="9:16"||f.shots.length<3||f.shots.length>12)throw Error("Invalid benchmark");if(f.shots.reduce((a,s)=>a+s.seconds,0)!==f.duration)throw Error("Duration mismatch");if(new Set(f.shots.map(s=>s.id)).size!==f.shots.length||new Set(f.shots.map(s=>s.environment)).size!==f.shots.length)throw Error("Duplicate shot or environment");for(const s of f.shots){for(const k of ["narration","environment","action","camera"])if(typeof s[k]!=="string"||s[k].length<10)throw Error("Missing "+k);if(s.elements.length<3||!["vector","image-video"].includes(s.methodC)||s.seconds<3||s.seconds>8)throw Error("Invalid shot");}return f;}

export function scoreReview(review){const dimensions={fidelity:25,art:20,motion:20,continuity:20,composition:15};let score=0;for(const [k,w] of Object.entries(dimensions)){const v=review[k];if(!Number.isFinite(v)||v<0||v>5)throw Error("Missing or invalid visual rating "+k);score+=w*v/5;}if(!Array.isArray(review.blockers))throw Error("Missing blockers");return {score:Math.round(score*10)/10,pass:score>=80&&review.blockers.length===0};}

export function progressOf(evidence){const weights={brief:10,isolation:5,protocol:10,vectorProof:15,modelsLabProof:15,hybridProof:15,privateIntegration:15,threeCompleteVideos:15};let pct=0;for(const [k,w] of Object.entries(weights))if(evidence[k]===true)pct+=w;return pct;}

export function classifyGeneration(data){if(data?.status==="error"||data?.status==="failed")return {state:"failed"};const url=Array.isArray(data?.output)?data.output[0]:null;if(typeof url==="string"&&/^https:\/\/[^/\s]+\/.+$/.test(url))return {state:"ready",url};const id=String(data?.id??"");if(/^[a-zA-Z0-9_-]{1,100}$/.test(id)&&["processing","pending","queued"].includes(data.status))return {state:"processing",id};return {state:"unresolved"};}

export async function modelsLabStep({receipt,key,modelId,imageUrl,prompt,allowPaid=false,save,fetcher,approvedReserveCents}){
 if(!receipt||typeof save!=="function"||typeof fetcher!=="function"||!key)throw Error("Invalid adapter config");
 if(receipt.state==="ready"||receipt.state==="failed")return receipt;
 if(receipt.state==="reserved"||receipt.state==="unresolved")throw Error("Ambiguous submission; never resubmit");
 if(receipt.state!=="new"&&receipt.state!=="processing")throw Error("Invalid receipt state");
 const headers={"Content-Type":"application/json",key};
 let endpoint,body;
 if(receipt.state==="new"){
  if(!allowPaid||!Number.isInteger(approvedReserveCents)||approvedReserveCents<=0)throw Error("Paid test not authorized");
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(modelId)||typeof imageUrl!=="string"||!imageUrl.startsWith("https://")||typeof prompt!=="string"||prompt.length<20||prompt.length>1800)throw Error("Invalid clip input");
  await save({...receipt,state:"reserved",modelId,reservedCents:approvedReserveCents});
  endpoint="https://modelslab.com/api/v7/video-fusion/image-to-video";body=JSON.stringify({model_id:modelId,prompt,init_image:[imageUrl]});
 }else{
  if(!/^[a-zA-Z0-9_-]{1,100}$/.test(receipt.id))throw Error("Invalid provider ID");
  endpoint="https://modelslab.com/api/v7/video-fusion/fetch/"+encodeURIComponent(receipt.id);
 }
 const response=await fetcher(endpoint,{method:"POST",headers,body,redirect:"error"});
 if(!response.ok)throw Error("Provider HTTP "+response.status);
 const result=classifyGeneration(await response.json());
 // Preserve reservation and remote ID; a poll timeout must not become a fresh submission.
 const next={...receipt,...(receipt.state==="new"?{modelId,reservedCents:approvedReserveCents}:{}),...result};
 await save(next);return next;
}
