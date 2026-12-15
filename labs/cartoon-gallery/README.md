# Cartoon Lab — importación independiente (activa 2026-12-14)

No desplegar la modificación experimental de chatgpt-mcp.mjs para usar este flujo. La integración activa usa Supabase MCP + Edge Function, no un nuevo MCP público ni un nuevo servicio Render. El servicio existente y sus despliegues permanecen intactos.

Proyecto Supabase: sxwxxnkjvtrscslcpudy. Edge Function: vmv-cartoon-lab-import (v1). Bucket privado existente: vmv-viral-media. Tabla aislada: vmv_viral.cartoon_lab_import_tickets. La función valida un ticket aleatorio de un solo uso, con expiración, hash SHA-256, tamaño, título, duración y dimensiones. No admite URL arbitrarias, redirecciones, archivos mayores de 50 MiB ni publicación social. No exponer claves de servicio.

## Flujo de trabajo desde ChatGPT
1. Generar narración con ElevenLabs MCP y escenas con ModelsLab MCP. Guardar los identificadores de generación. Montar con FFmpeg en sandbox temporal de Vercel; obtener tamaño exacto, SHA-256 y metadatos con ffprobe.
2. Exponer temporalmente el MP4 en un sandbox con puerto 8080, URL HTTPS sb-<id>.vercel.run/cartoon-<32 hex aleatorios>.mp4, sin listados ni otras rutas. Usar un servidor HTTP que solo acepte GET/HEAD para ese archivo. Mantenerlo activo durante la llamada de importación.
3. Mediante Supabase MCP execute_sql, crear un ticket con un token de 64 hex generado por dos gen_random_uuid() sin guiones; guardar únicamente encode(sha256(convert_to(token,'UTF8')),'hex') en token_hash, expires_at=now()+interval '5 minutes', source_url, sha256, bytes, title, caption, duration, width, height. Retornar el token solo al flujo de herramientas, nunca al usuario ni al repositorio.
4. Desde el mismo sandbox, llamar POST https://sxwxxnkjvtrscslcpudy.supabase.co/functions/v1/vmv-cartoon-lab-import con X-Cartoon-Ticket en una variable de entorno temporal. Ejecutar el servidor HTTP y la llamada POST en el mismo comando, con trap para terminar el servidor al salir. Confirmar HTTP 200, ok=true e id. Si el ticket falla, emitir otro solo tras verificar el estado; no regenerar contenido.
5. Verificar con VMV Viral MCP vmv_list_videos y, si es necesario, consultar vmv_viral.videos y storage.objects. Detener el sandbox. No aprobar ni publicar.

Prueba real: ciudad submarina, 66.834 s, 720x1280, 45019043 bytes, id 9ccb49b9-e0f4-439c-b909-51f094caa8b9, estado ready, objeto presente y visible en biblioteca. Petición sin ticket: 401. RLS activa, anon/authenticated sin acceso a tickets. La reproducción visual no se verificó en esta prueba.

La función se autentica por ticket propio, por lo que verify_jwt=false se aplica exclusivamente a esta función. No cambiar la autenticación de otros servicios. Los tickets consumidos se eliminan atómicamente; los expirados pueden limpiarse mediante SQL de administración.
