# VMV Viral — producción 2D (dirección del propietario, 2026-12-14)

## Misión
Un guion entra en una cola y el agente produce un MP4 vertical de calidad sin intervención durante la noche. Producción privada; nunca publicar ni programar sin autorización del propietario. No convertir el objetivo en un proyecto de investigación de motores. 3D excluido de la producción de esta fase; se conserva el historial únicamente para respaldo.

## Referencias visuales aprobadas por Valdy
- Principal: ¿Puede nuestro cabello salvar los océanos? — Montaje final, 88.376 s, id 119a3f86-d9e6-4ae5-9e83-51678a216cf6, producido con Piper y 24 fps. Barco, océano azul, petróleo, corte de cabello, cabello cayendo, camión que recoge el tanque, vertedero.
- Uñas: 47a76840-9d87-4d63-9fda-52eb1cd66150.
- Saliva V2: 7e6d035c-5d4c-4d46-bb8b-e1d5142a1f7c, buena referencia con mejoras pendientes.
- Cabello V2: 64532861-1603-4112-ab18-1088945853ce; sangre: 77ec5a34-67b9-4fb9-8b4e-6f43b83d7d62.
- Stickman Cinema 4.0: La pregunta, La sinceridad, Tenemos que ahorrar. Expresiones faciales, gestos y diálogo; segundo estilo, no reemplazar por los personajes de curiosidades.

## Base de código verificable
Referencia inmutable del documental: commit 699f8fc971802271d0955ed06825ede20f2792e5, directorio services/vmv-studio-worker. vmv-documentary-fullscreen.mjs, vmv-narrative-renderer.mjs, vmv-narrative-character.mjs, vmv-documentary-final.mjs. Conservar dibujo y rig original. Colores vivos, azules, amarillos, crema y verdes, sombras y detalles. Objetos interactúan físicamente: recoger, caer, abrir, volcar, caminar. Cámara sigue protagonista cuando corresponde, no en todas las escenas; continuidad visual con cambios de acción y composición. No carrusel de iconos. Solo subtítulos en nueva producción. No cambiar guion aprobado. Piper es_ES-sharvard-medium para pruebas, Brian C (ElevenLabs) para versión definitiva solamente después de revisión. No sustituir voces o guiones sin autorización.

## Implementación actual
vmv-2d-scene.mjs: capas de dibujos vectoriales definidos por caminos SVG limitados, reutilización de props y rig articulado, jerarquía padre-hijo, keyframes y cámara de seguimiento. vmv-2d-director.mjs: diseña una escena por fragmento; ve muestras reales de referencia; compara fotogramas renderizados, rechaza escenas repetidas, estáticas o no pertinentes, permite una corrección, conserva recibos de solicitudes y resultados de auditoría en la fila de cola. vmv-overnight-runner.mjs usa esta ruta en vez de V4/3D. Piloto limitado a c1-15, c1-16, c1-17. No se reactiva c1-12 a c1-14 ni se modifica su historial. Si falla un video piloto, se detiene el lote. No afirmar recuperación automática completa: una interrupción de proceso deja checkpoint, requiere inspección segura antes de reanudar. Coste de API OpenAI por dirección/revisión, no ElevenLabs en prueba; límite de cuatro llamadas por plano y de 24 planos por video (no equivale a un techo monetario garantizado).
 
## Criterio de aceptación
Build con pruebas de SVG, movimiento, cobertura exacta del guion, rechazo de markup, raster de referencia y auditoría bloqueante. Luego video completo con audio y subtítulos comprobados, revisión visual humana de tres videos consecutivos antes de ampliar cola. No asumir calidad por un resultado de auditoría automática. Nunca promover un cambio experimental solo porque produce MP4. Revisar este documento, referencias y estado real de Render/DB al retomar. No aumentar capacidad del servidor, ni comprar servicios, ni cambiar arquitectura otra vez sin hablar con el propietario.
