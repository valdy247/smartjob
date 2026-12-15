# Cartoon Lab — turno nocturno (20 videos)
Estado: implementación preparada en rama aislada, pruebas locales de política y manifiesto 7/7. NO desplegada, NO activada, NO se han enviado generaciones en este trabajo.
 
## Un worker, dos modos
El hook en vmv-overnight-runner.mjs se ejecuta entre trabajos, después de las notificaciones existentes. No modifica la selección/orden de los motores de día, ni sus archivos de render. Una tanda armada y dentro de starts_at/ends_at toma el turno; se usa el mismo tryCommercialSlot/releaseCommercialSlot del worker, nunca se termina un trabajo C/B/A activo. Al cerrar la ventana no empieza ningún clip ni montaje nocturno nuevo; los estados permanecen en la base. Una tanda terminada o pausada conserva el turno hasta el amanecer. Los demás servicios y colas de VMV no se reconfiguran. La habilitación requiere VMV_CARTOON_NIGHT_ENABLED=true y tablas previamente creadas. Cambiar el horario/armado después de desplegar puede hacerse en Supabase sin reiniciar.

## Plan de 20
El manifiesto contiene los cinco temas seleccionados primero y quince más (120 clips de 10 s). Conserva texto original, normalizando únicamente saltos de línea/espacios. Excluye ciudad submarina, Luna, fotos borradas (B) y supervivencia con dinosaurios (C); añade el guion previamente aprobado del túnel terrestre. Revisar colisiones contra otras colas y videos antes de armar. Las indicaciones visuales son nuevas, no garantías de consistencia. Mantener los scripts privados en la base al operacionalizar futuras tandas.

## Seguridad y costo
- Solo h3-minimax-t2v-fast. Prohibidos modelos de pago, mejoras automáticas, generación de audio, GPT y ElevenLabs. Local Piper es_ES-sharvard-medium; si no está disponible se pausa, no se usa una voz de pago.
- Verificar primero que la suscripción está activa y que un piloto no descuenta wallet; soporte confirmó el modelo rápido por correo. La información de catálogo público sobre variantes MiniMax no siempre coincide. No es posible garantizar un límite monetario si el proveedor no informa un cobro. billing_verified_at es una autorización explícita del operador después de verificar entitlement/consumo, no una marca automática.
- Máximo 120 solicitudes aceptadas/reservadas; una por escena. Inicialmente 1 simultánea, máximo 3 solo tras verificar capacidad y autorización de la cuenta. HTTP 429 sin id aplica backoff; un timeout ambiguo bloquea y conserva el estado sin reenviar; facturación o permisos bloquean. Los límites se comparten a nivel cuenta, considerar actividad ajena al worker. No se asume que 20 estén listos en 8 h.
- Sin publicaciones ni aprobaciones automáticas. Solo register_chat_video en biblioteca privada. MP4 720×1280, audio, duración y tamaño <=50 MiB; hashes, identificadores, estados y archivos de clips persistentes.
- Bucket privado separado para clips; prever almacenamiento y limpiar únicamente artefactos de trabajos ya confirmados conforme a política aprobada. La limpieza automática aún no está implementada.
- Dejar de enviar nuevos clips 30 minutos antes del final de la ventana. Si el proveedor sigue procesando al amanecer, se mantienen sus IDs y se necesita otra ventana/reconciliación; no repetir llamadas. La recuperación desde URLs caducadas no está validada. No hay SLA garantizado.

## Activación (pendiente)
1. Revisar estado real del trabajo Clase C y los demás motores; no desplegar mientras se esté renderizando. Reconciliar la rama con la release vigente para conservar las modificaciones de otros agentes.
2. Aplicar schema.sql revisado en el proyecto Supabase de VMV (nuevas tablas y bucket privados). Verificar RLS y permisos.
3. Usar seedSql de cartoon-night-seed.mjs con timestamps explícitos para una tanda draft. El horario propuesto 22:00 a 06:00 debe ajustarse al horario local elegido. No marcar armado ni iniciar generaciones aún.
4. Verificar titularidad de suscripción/consumo actual, ejecutar piloto acotado tras aprobación, comprobar voz Piper en Render, tiempo de clip y montaje, conexión real a ModelsLab y persistencia de archivo. Después autorizar billing_verified_at y estado armed, con concurrencia inicial 1.
5. Integrar con la rama release vigente y desplegar una sola vez, con el feature flag VMV_CARTOON_NIGHT_ENABLED=true, cuando los motores diurnos estén inactivos. No desplegar automáticamente una versión antigua o una rama que contenga cambios ajenos sin revisión. 
6. Validar un video completo en la galería con vmv_list_videos y reproducción real; revisar consumo y memoria. Aumentar la concurrencia solo si el piloto lo permite. 
7. Consultar estado de los 20 en Supabase: listos, bloqueados, pendientes. No regenerar clips exitosos ni publicar sin autorización.

Pruebas ejecutadas: node --check del runner, del dispatcher y seed; node --test cartoon-night-policy.test.mjs (7/7); seedSql generó 20 trabajos y 120 escenas en estado draft. No se ejecutó FFmpeg/voz real ni llamadas de generación en las pruebas de esta rama; la capacidad de Render de 0.5 vCPU/512 MB se debe validar con el piloto.