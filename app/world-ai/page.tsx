"use client";
import {useState} from "react";
import {ArrowUpRight,Film,ImagePlus,Power,Sparkles,Clapperboard,History} from "lucide-react";
import css from "./world-ai.module.css";

export default function WorldAIPage(){
 const [prompt,setPrompt]=useState("");
 const [tab,setTab]=useState<"create"|"history">("create");
 const [reference,setReference]=useState("");
 const [notice,setNotice]=useState(false);
 return <main className={css.shell}>
  <header className={css.header}><span className={css.brand}><Sparkles size={20}/> VMV <strong>WORLD AI</strong></span><span className={css.status}><Power size={13}/> GPU desconectada del panel</span></header>
  <nav className={css.tabs} aria-label="World AI"><button aria-pressed={tab==="create"} onClick={()=>setTab("create")}><Clapperboard size={16}/> Crear</button><button aria-pressed={tab==="history"} onClick={()=>setTab("history")}><History size={16}/> Historial</button></nav>
  {tab==="create"?<section className={css.content}>
   <div className={css.eyebrow}>ESTUDIO DE ANIMACIÓN · 2.5D</div>
   <h1>Tu imaginación.<br/>En movimiento.</h1>
   <p className={css.subtitle}>Personajes, animales y mundos. Una escena a la vez.</p>
   <form className={css.panel} onSubmit={e=>{e.preventDefault();setNotice(true);}}>
    <label htmlFor="world-prompt">Describe tu escena</label>
    <textarea id="world-prompt" value={prompt} onChange={e=>{setPrompt(e.target.value);setNotice(false);}} maxLength={2000} placeholder="Un perro corre por un parque iluminado por el sol, estilo cinematográfico 2.5D..." rows={5} required/>
    <div className={css.tools}><label className={css.upload}><ImagePlus size={18}/> {reference||"Imagen de referencia (opcional)"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setReference(e.target.files?.[0]?.name||"")}/></label><small>{prompt.length}/2000</small></div>
    <div className={css.settings}><div><small>Estilo</small><strong>2.5D</strong></div><div><small>Duración</small><strong>5 s</strong></div><div><small>Formato</small><strong>9:16</strong></div></div>
    <button className={css.generate} disabled={!prompt.trim()} type="submit"><Sparkles size={19}/> Generar video <ArrowUpRight size={18}/></button>
    <div className={css.disclaimer}>Vista previa · La generación real aún no está conectada. Cómputo estimado: $0.04 por clip, sin arranque ni reintentos.</div>
    {notice&&<p role="status" className={css.notice}>Prompt preparado. La conexión de almacenamiento y el controlador de GPU aún están pendientes. No se ha iniciado ningún trabajo ni cobro.</p>}
   </form>
  </section>:<section className={css.content}><h1>Mis generaciones</h1><div className={css.empty}><Film size={38}/><h2>Tus videos vivirán aquí</h2><p>La biblioteca real se conectará cuando esté listo el almacenamiento privado.</p><button onClick={()=>setTab("create")}>Crear una escena</button></div></section>}
 </main>
}
