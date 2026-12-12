import {build} from "esbuild";import {readFile,writeFile} from "node:fs/promises";
const entry=new URL("./studio-widget.mjs",import.meta.url),html=new URL("./studio-widget.html",import.meta.url);
const r=await build({entryPoints:[entry.pathname],bundle:true,write:false,format:"esm",platform:"browser",target:["es2022"],minify:true,legalComments:"none"});
const js=r.outputFiles[0].text.replace(/<\/script/gi,"<\\/script");
await writeFile(new URL("./studio-widget.dist.html",import.meta.url),(await readFile(html,"utf8")).replace("<!-- VMV_BUNDLE -->",'<script type="module">'+js+'</script>'));
