// Deliberately separate from the ChatGPT attachment allowlist.
// Only a temporary Vercel Sandbox HTTPS export with a high-entropy path
// and a declared SHA-256/byte count is supported. The calling MCP tool
// additionally checks the owner's existing vmv:produce OAuth permission.
const MAX_BYTES=50*1024*1024;
export function validateGeneratedImport(a){
 if(!a||typeof a.url!=="string"||a.url.length>300)throw Error("El enlace de Cartoon Lab no es válido");
 let url;
 try{url=new URL(a.url);}catch{throw Error("El enlace de Cartoon Lab no es válido");}
 if(url.protocol!=="https:"||url.username||url.password||url.port||url.search||url.hash||
    !/^sb-[a-z0-9]{8,64}\.vercel\.run$/.test(url.hostname)||
    !/^\/[a-z0-9_-]{0,64}[a-f0-9]{32}\.mp4$/.test(url.pathname)||
    a.url!==url.href)throw Error("El enlace debe ser una exportación temporal HTTPS de Cartoon Lab");
 if(typeof a.sha256!=="string"||!/^[a-f0-9]{64}$/.test(a.sha256)||
    !Number.isSafeInteger(a.bytes)||a.bytes<1024||a.bytes>MAX_BYTES)
    throw Error("El archivo requiere SHA-256 y tamaño exactos, hasta 50 MB");
 return {url,sha256:a.sha256,bytes:a.bytes};
}
export function assertGeneratedImport(expected,actual){
 if(expected.bytes!==actual.bytes||expected.sha256!==actual.sha256)throw Error("El archivo no coincide con el SHA-256 o tamaño del montaje original");
}
