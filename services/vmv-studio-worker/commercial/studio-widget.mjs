import {App} from "@modelcontextprotocol/ext-apps";
const $=id=>document.getElementById(id);
const app=new App({name:"VMV Viral Studio",version:"0.1.0"},{availableDisplayModes:["inline"]});
let current=null,busy=false;
function options(id,values,selected,labels={}){
 const el=$(id);el.replaceChildren();for(const value of values){const o=document.createElement("option");o.value=String(value);o.textContent=labels[value]??String(value);el.append(o);}if(values.map(String).includes(String(selected)))el.value=String(selected);
}
function render(result){
 const data=result?.structuredContent??result;
 if(data?.kind!=="draft"||!data.draft||!data.capability)return;
 const {draft:d,capability:c}=data;current=data;
 $("heading").textContent=d.title;$("script").value=d.script;
 options("duration",c.durations,d.duration, Object.fromEntries(c.durations.map(n=>[n,n+" s"])));
 options("format",c.formats,d.format,{"9:16":"Vertical 9:16","16:9":"Horizontal 16:9","1:1":"Cuadrado 1:1"});
 options("voice",c.voices,d.voice,{silent:"Sin narración",male:"Masculina",female:"Femenina"});
 options("language",c.languages,d.language,{es:"Español",en:"Inglés",pt:"Portugués",fr:"Francés"});
 $("form").hidden=false;$("status").textContent="Ajusta el guion y las opciones disponibles.";
 $("next").disabled=false;window.openai?.notifyIntrinsicHeight?.();
}
app.ontoolresult=render;
$("form").addEventListener("submit",async e=>{
 e.preventDefault();if(!current||busy)return;const script=$("script").value.trim();if(!script||script.length>6000)return;
 busy=true;$("next").disabled=true;
 const draft={engine:current.draft.engine,title:current.draft.title,script,duration:Number($("duration").value),format:$("format").value,voice:$("voice").value,language:$("language").value};
 const text="VMV Viral: prepara la dirección de escenas y una cotización real para este borrador editado. No inicies producción hasta que apruebe la cotización exacta. "+JSON.stringify(draft);
 try{if(window.openai?.sendFollowUpMessage)await window.openai.sendFollowUpMessage({prompt:text});else await app.sendMessage({role:"user",content:[{type:"text",text}]});$("status").textContent="Borrador enviado para cotización.";}
 catch{$("status").textContent="No se pudo enviar. Inténtalo otra vez.";}finally{busy=false;$("next").disabled=false;}
});
window.addEventListener("openai:set_globals",()=>render(window.openai?.toolOutput));
try{await app.connect();if(window.openai?.toolOutput)render(window.openai.toolOutput);}catch{if(window.openai?.toolOutput)render(window.openai.toolOutput);else $("status").textContent="Interfaz no disponible en este cliente. Continúa mediante el chat.";}
