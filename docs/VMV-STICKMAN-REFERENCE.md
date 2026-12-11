# VMV Viral — referencia Stickman de animación real

## Qué se preserva

- Código existente del motor vectorial: [lib/vmv-stickman-engine.ts](../lib/vmv-stickman-engine.ts).
- Laboratorio asociado: [Stickman Lab](../app/vista-app/vmv-pilot/stickman-lab/page.tsx).
- Snapshot del repositorio: c938ad3e09ab4136597c50c6e7c0a3a28b368046.
- Referencia audiovisual del propietario: **Stickman — ¿Y si todos fuéramos millonarios?**, disponible en la biblioteca privada de VMV Viral (61.5 segundos según su registro).
- Otra versión local conservada: Stickman_V2_Final.mp4, 71.666667 s, 720×1280, H.264 30 FPS, AAC estéreo 48 kHz, 9,534,025 bytes; SHA-256 d616c5bae9895bc5dcbefe599d081b5764faf55380622b74ea27df11a8dd38a6. No asumir que es el mismo archivo que el de 61.5 s.

## Alcance y procedencia

El archivo TypeScript es un motor real de Canvas 2D existente en el repositorio, con personajes articulados, movimiento dependiente del tiempo, vehículos y ruedas animadas, figuras geométricas y cámara. Su plantilla actual usa 540×960 y tres escenas de cinco segundos. También contiene una ruta opcional de imágenes con cámara; esa ruta NO satisface el estándar Stickman.

No se ha localizado el script Python exacto que produjo el MP4 de los millonarios. Este snapshot no se presenta como ese script original ni como una reconstrucción idéntica. El ZIP VMV_Master_Chat.zip contiene el renderer de trivia Cartoon, no dicho script. Los MP4 permanecen en las bibliotecas privadas; no se suben binarios ni credenciales al repositorio.

## Contrato de calidad para futuras producciones Stickman

1. Animación real de personajes y objetos por fotograma: poses articuladas, pasos, gestos y acciones independientes. El zoom o paneo es complementario, nunca sustituto.
2. Storyboard específico para el guion, con acciones y elementos visuales que expliquen la narración; no reutilizar una escena genérica para todos los temas.
3. Estilo visual coherente con el video de los millonarios. Conservar proporciones y diseño de personajes entre planos.
4. Voz Brian C en español; tiempos obtenidos de la narración real. Subtítulos dinámicos, legibles, separados de la cámara y sin superposiciones.
5. Salida objetivo: 720×1280, 30 FPS de animación, H.264/AAC estéreo, faststart. Verificar duración, decodificación y presencia de audio.
6. Comprobar movimiento independiente del personaje y objetos incluso con cámara fija. Revisar fotogramas y secuencias antes de entregar. No declarar aprobación visual si no se ha comprobado.
7. Reutilizar el backend, almacenamiento y presupuesto existentes. Mantener separadas las rutas de ilustraciones y Stickman. No programar ni publicar automáticamente.

## Próximo trabajo técnico

Recuperar el script exacto si aparece, o adaptar explícitamente el motor vectorial existente a escenas de duración variable, nuevos personajes/objetos y renderizado de servidor con la voz y las marcas temporales del sistema dirigido. Verificar primero un clip corto con movimiento corporal real. No cambiar producción solo por este respaldo.

Este archivo documenta el estándar y el snapshot; no modifica Autopilot ni activa ningún renderizado.
