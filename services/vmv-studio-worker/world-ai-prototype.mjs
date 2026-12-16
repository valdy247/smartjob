// VMV World AI isolated prototype. No live adapter, deployment, or production imports.
export async function runWorldJob({job, lease, gpu, generator, storage, report, now=Date.now, sleep=ms=>new Promise(r=>setTimeout(r,ms))}) {
  if (!job || typeof job.id!=="string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(job.id) || typeof job.prompt!=="string" || !job.prompt.trim() || job.prompt.length>2000) throw Error("invalid_job");
  if (job.style!=="2.5D" || job.seconds!==5 || job.width!==576 || job.height!==1024) throw Error("unsupported_pilot_settings");
  if (!(await storage.ready())) throw Error("storage_not_configured");
  if (!(await lease.acquire(job.id))) throw Error("gpu_busy");
  let started=false, armed=false, result, failure, shutdownError;
  try {
    const state=await gpu.status();
    if (state!=="EXITED" && state!=="ERROR") throw Error("gpu_not_idle");
    await report("starting");
    started=true; // uncertain start must also be reconciled
    await gpu.start();
    const deadline=now()+15*60*1000;
    await gpu.armStop(deadline); armed=true;
    await generator.waitReady({deadline});
    await report("generating");
    const file=await generator.render(job,{deadline});
    await report("saving");
    result=await storage.saveAndVerify(job.id,file,{deadline});
    if (!result?.verified || !result?.key) throw Error("storage_unverified");
  } catch(e) { failure=e; }
  finally {
    if(started) {
      try {
        for(let i=0;i<3;i++){
          const state=await gpu.status();
          if(state==="EXITED"||state==="ERROR") break;
          await gpu.stop();
          await sleep(1000);
        }
        const state=await gpu.status();
        if(state!=="EXITED"&&state!=="ERROR") throw Error("gpu_shutdown_unverified");
      }catch(e){shutdownError=e;}
    }
    // A failed stop keeps the lease held for external reconciliation.
    if(!shutdownError) await lease.release(job.id);
  }
  if(shutdownError){await report("shutdown_attention",{autoStopArmed:armed});throw shutdownError;}
  if(failure){await report("failed");throw failure;}
  await report("ready",{key:result.key});
  return result;
}

export function buildWorldWorkflow(job) {
  const style="Cinematic 2.5D animated illustration, dimensional graphic forms, hand-painted textures, soft cel shading, layered backgrounds, atmospheric perspective, expressive character design, coherent continuous motion.";
  const negative="photorealism, live action, flat vector, shiny plastic CGI, stick figure, extra limbs, missing limbs, warped anatomy, flicker, morphing, text, watermark";
  const nodes={
    "1":{class_type:"UNETLoader",inputs:{unet_name:"wan2.2_ti2v_5B_fp16.safetensors",weight_dtype:"default"}},
    "2":{class_type:"CLIPLoader",inputs:{clip_name:"umt5_xxl_fp8_e4m3fn_scaled.safetensors",type:"wan",device:"default"}},
    "3":{class_type:"VAELoader",inputs:{vae_name:"wan2.2_vae.safetensors"}},
    "4":{class_type:"CLIPTextEncode",inputs:{clip:["2",0],text:style+" "+job.prompt}},
    "5":{class_type:"CLIPTextEncode",inputs:{clip:["2",0],text:negative}},
    "6":{class_type:"Wan22ImageToVideoLatent",inputs:{vae:["3",0],width:576,height:1024,length:121,batch_size:1}},
    "7":{class_type:"ModelSamplingSD3",inputs:{model:["1",0],shift:8}},
    "8":{class_type:"KSampler",inputs:{model:["7",0],positive:["4",0],negative:["5",0],latent_image:["6",0],seed:job.seed??0,steps:30,cfg:5,sampler_name:"uni_pc",scheduler:"simple",denoise:1}},
    "9":{class_type:"VAEDecode",inputs:{samples:["8",0],vae:["3",0]}},
    "10":{class_type:"CreateVideo",inputs:{images:["9",0],fps:24}},
    "11":{class_type:"SaveVideo",inputs:{video:["10",0],filename_prefix:"VMV-World-AI/"+job.id,format:"mp4",codec:"h264"}}
  };
  if(job.referenceImage){nodes["12"]={class_type:"LoadImage",inputs:{image:job.referenceImage}};nodes["6"].inputs.start_image=["12",0];}
  return nodes;
}
