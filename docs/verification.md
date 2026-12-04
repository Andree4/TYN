# Verificación del Transcriptor

Fecha: 2026-10-29. Windows, Ryzen 5 5600X, 16 GB RAM y GTX 1660 Super de 6 GB.

## Automatizada

127 pruebas de la revisión UX pasan. Incluyen límites de módulos, IPC/preload, EPIPE, configuración, política de no guardar, guardado solo traducido, restauración de traducciones incompletas, búsqueda de historial completo, descarga reanudable/corrupta/cancelada, UI y exportadores. TypeScript de main/renderer y build pasan. npm audit informó cero vulnerabilidades tras la actualización.

Informe: [ux-test-results.json](../labs/ux-test-results.json).

Las pruebas del backend retirado permanecen en archive/transcriptor-legacy y están excluidas de esta cifra.

## Ejecución real

- Reconocimiento inglés y español mediante proceso nativo y Vulkan0.
- Traducción DirectML en ambas direcciones, manteniendo las dos oraciones de prueba.
- Un minuto de captura por proceso con otra aplicación emitiendo voz; el texto del otro proceso no apareció. La cola no desbordó y el proceso terminó correctamente.
- Prueba real de Electron 45: bienvenida persistida, catálogo sin backend activo y activación al abrir Transcriptor; captura visual de la preparación.
- Prueba de los recursos empaquetados de la distribución: seis finales originales y traducidos, historial, SRT ambos, TXT original y JSON únicamente traducido. Cancelación efectiva de un segundo trabajo y ausencia del WAV temporal después.

Resultado del paquete: [result.json](../labs/integration-transcriptor/result.json). Exportaciones: [SRT](../labs/integration-transcriptor/export-both.srt), [TXT](../labs/integration-transcriptor/transcripcion.txt), [JSON](../labs/integration-transcriptor/transcripcion.json). Captura/recursos: [live-process.json](../labs/transcriptor/results/live-process.json).

La comprobación del paquete usa Electron 45 con app.asar y recursos de dist/win-unpacked, bajo rutas y estado de empaquetado; los modelos y datos de prueba están aislados en labs. No modifica preferencias ni historial reales del usuario.

## Límites

No se verificó una segunda computadora limpia ni sesiones de varias horas. No hay corpus amplio de exactitud, ensayo de todos los programas ni medición conjunta de cada variante con otras aplicaciones. No se promete 99 % de ausencia de fallos. Los modelos se preparan desde la app; el controlador gráfico compatible sigue siendo requisito del sistema, con ayuda enlazada desde Preparación.

Al guardar solo traducción, el original no se escribe en el historial. Si falta una traducción y tampoco existe su original guardado, se informa que hay que volver a procesar el audio de origen.

## Revisión 2.1

Dos entradas públicas de 16 s comparten una carga del modelo ASR y producen textos propios: labs/transcriptor/results/shared-inputs.json. Motor detenido al perder su padre: labs/transcriptor/results/owner-exit.json.

Traducción GPU FP32 compartida y CPU Q8 en ambas direcciones, dos oraciones por prueba: labs/transcriptor/results/translation-profiles.json. Tiempos de proceso incluyendo carga: GPU 12,53 s y 6,42 s; CPU Q8 1,95 s y 1,80 s. Son cuatro muestras cortas, no una comparación general de calidad/velocidad ni una medición con todas las aplicaciones del usuario. La selección GPU predeterminada se mantiene por petición del usuario.

Cierre real de Electron con overlay abierto y un motor activo: labs/shutdown-integration/result.json registra cero motores y cero ventanas después de cerrar la principal; ocultar desde el overlay notificó al renderer principal. Se usó un archivo público, no se capturó micrófono/sistema ni se controló la pantalla del usuario.

Portable 2.1.0 generado en dist/TYN 2.1.0.exe. La prueba de recursos empaquetados de esta versión está en labs/ux-integration/result.json (packaged: true): seis finales traducidos, historial, SRT ambos, TXT original, JSON traducido, cancelación y limpieza del temporal. No equivale a instalar en una segunda computadora limpia.

## Revisión 2.2

Verificación de bloques ASR 320/1120 ms en labs/transcriptor/results/asr-profiles.json con muestra pública de 16 s. FP16 GPU en ambas direcciones en labs/transcriptor/results/translation-light-profiles.json. Ambas oraciones conservaron su contenido; FP16 se ofrece por memoria, sin prometer más velocidad. Las mediciones incluyen carga y no representan un benchmark con otras aplicaciones.

Pruebas de preferencias comprueban persistencia/aplicación inmediata de tema/densidad. La prueba del perfil rápido comprueba borradores no persistidos como finales. El flujo real de Electron exige recibir previews de traducción antes del final y comprueba exportaciones completas. No se utilizó control de pantalla.

Entrega 2.2: 128 pruebas automatizadas pasan y TypeScript main/renderer pasa. El flujo real recibió 112 previews de traducción antes de los resultados finales; las exportaciones usan finales completos. Validación de UI por código y pruebas, sin control de pantalla ni captura de audio privado.

## Revisión 2.3 — 2026-10-30

133 pruebas pasan. Regresiones específicas de columnas con preview, conservación del cuadro anterior, tiempo mínimo desde la primera traducción y limpieza al cambiar sesión. Los presets se comprueban sin alterar consentimiento de captura/guardado.

Smoke oculto de escritorio satisfactorio: onboarding, catálogo con backend inactivo y activación del módulo. Prueba en perfil nuevo: rendererReadyMs 13937 en labs/smoke; no mide la extracción previa del portable ni demuestra una reducción equivalente del tiempo de apertura. El JS inicial pasó aproximadamente de 685 a 247 kB con minificación. No se ha controlado la pantalla.

## 2.4.0 — GPU avanzada y latencia (2026-10-30)

Modelos y rendimiento incorpora el perfil opcional GPU avanzada · TranslateGemma. Usa TranslateGemma 4B Q4_K_M con llama.cpp b12000 Vulkan; ambos idiomas comparten una descarga de 2.49 GB desde Preparación. Conserva OPUS-MT GPU como predeterminado y CPU como alternativa. Se comprueban al menos 6 GB de VRAM total y 4 GB libres antes de preparar el perfil avanzado. Los binarios están incluidos; no requiere comandos. El modelo se calienta antes de capturar audio. Su proceso queda dentro de un Job Object para terminar también si falla el proceso padre.

Los borradores se agrupan cada 500 ms y conservan únicamente el más reciente mientras el traductor trabaja; los finales tienen prioridad. Columnas recibe traducción progresiva y evita recalcular párrafos por eventos de volumen. El perfil GPU con más contexto ofrece bloques de 1120 ms; más contexto mejora el rendimiento por bloque, pero puede aumentar la espera inicial.

Mediciones locales con muestras públicas, no garantías: OPUS-MT GPU FP32 rápido dio primera salida en 1167 ms; TranslateGemma ya caliente, 229–239 ms en dos frases y final en 490–716 ms. La carga inicial del modelo avanzado tardó unos 25 s, más calentamiento. Puede parafrasear. La reproducción pública de 16 s con reconocimiento y traducción juntos produjo 6 segmentos; primer texto reconocido a 6401 ms y primera traducción a 6716 ms; columnas pintó 30 ms después del evento. No se ha medido calidad con corpus amplio ni rendimiento en otra PC.

Evidencias: labs/transcriptor/native-translation-trial/result.json, labs/advanced-integration/result.json, labs/advanced-integration/live-latency.json y labs/transcriptor/results/owned-host.json. Los registros de rendimiento no guardan texto ni audio del usuario. El portable incluye splash nativo anterior a la extracción; la ventana Electron de carga pinta antes de cargar el renderer principal. Para el arranque habitual se recomienda el instalador.

Validación final de fuente 2.4.0: 136 pruebas en 29 archivos y TypeScript main/renderer satisfactorios. El smoke adicional del orden de ventanas no se ejecutó: autorización rechazada. La prueba integrada avanzada y la reproducción pública sí finalizaron correctamente antes del empaquetado.

Distribución 2.4.0: npm run dist:win finalizó con código 0; generados instalador NSIS y portable. Recursos nativos avanzados y licencias presentes en win-unpacked. No se repitió la inferencia desde el paquete final ni se ejecutó visualmente el splash portable.

2.4.1: 136 pruebas existentes satisfactorias; la regresión nueva de fuente obsoleta pasó al repetir el archivo (14/14) tras completar los datos del fixture. Total vigente: 137 pruebas. TypeScript main y renderer satisfactorios. Compilación nativa de captura y splash satisfactoria. No se controló pantalla ni se capturó audio privado para esta revisión.

Empaquetado final 2.4.1 satisfactorio (salida 0), instalador y portable generados. Primer intento portable falló por separadores de ruta NSIS; ruta corregida y segunda generación completa. No se verificó visualmente la ventana nativa. La plantilla original de electron-builder se restauró al terminar.

2.5.0: suite de 140 pruebas satisfactoria (30 archivos); regresiones adicionales de overlay/navegación comprobadas en ejecución dirigida junto a controlador e incremental (19 pruebas). TypeScript main y renderer satisfactorios. Pruebas cubren prefijos preservados, solo fragmentos añadidos, corrección final única, espera de fragmento en curso, alternancia de vista sin start/stop, overlay bilingüe y pausa del seguimiento al usar rueda. No se ha validado audio bilingüe alternado ni se lo anuncia como implementado.

Regresión adicional de intercambio de idiomas satisfactoria. Conteo vigente: 143 pruebas en 31 archivos (140 de suite general, más 3 de superficies de lectura en ejecución dirigida). No se repitió inferencia con modelos reales en esta revisión: el cambio se validó con traductor controlado, eventos de reconocimiento, UI en jsdom, tipos y build; no equivale a una medición de calidad lingüística ni latencia real del nuevo corte incremental.

Distribución final 2.5.0: npm run dist:win completó con código 0. Generados instalador y portable. No se controló pantalla ni se hizo una nueva prueba de captura privada para esta revisión.

2.6.0: 145 pruebas de suite general satisfactorias y dos regresiones nuevas de UI en ejecución dirigida satisfactoria (21 pruebas en controlador/UI). Total vigente 147. TypeScript main/renderer correcto. Detección real del motor GPU comprobada secuencialmente con dos WAV públicos (en-US y es-ES), sin capturas de audio privado ni control de pantalla.

Distribución final 2.6.0: empaquetado NSIS y portable finalizado con código 0. Ejecutables generados; no se controló pantalla. La prueba real de detección usó únicamente los WAV públicos ya presentes en labs/transcriptor/samples.

2.7.0: suite completa, 151 pruebas en 31 archivos satisfactorias. TypeScript main/renderer y compilación C++ satisfactorios. Las pruebas comprueban exportación a TXT temporal con fuentes reales, nombre sugerido fechado, medidores por fuente y prueba de audio sin crear sesión ni texto. El modo nativo de prueba no se verificó con dispositivos privados; no se abrió el micrófono del usuario ni se hizo control de pantalla.

Distribución final 2.7.0: npm run dist:win completó con código 0; instalador NSIS y portable generados. No se probó captura de dispositivos privados desde los ejecutables; se verificaron lógica de eventos, exportación a archivo temporal, UI y compilación nativa.

## 2.8.0 — Verificación dinámica (2026-11-02)

Compilación nativa satisfactoria. Reproducciones públicas: labs/transcriptor/results/dynamic-fixed-inputs.json y dynamic-auto-inputs.json comprobaron micrófono apagado/reconectado sin cortar salida, IDs únicos y una sola carga ASR. live-language-switch.json comprobó inglés → español con el mismo modelo: cinco finales y calentamiento de 7874 ms en esta ejecución; no es una garantía de arranque.

Integración Electron oculta con archivos públicos sustituyendo ambas capturas: scripts/smoke-live-dynamic.cjs, resultado labs/dynamic-live-integration/result.json. Una sesión, una carga ASR, siete fragmentos, fuentes separadas, inglés y español, destinos ES/EN, micro sin nuevas palabras tras apagar, traducciones anteriores inmutables, recuperación explícita, exportación JSON fechada y metadatos SQLite. No prueba dispositivos privados, calidad universal, cambio dentro de una palabra ni una PC limpia.

Suite vigente: 163 pruebas en 36 archivos satisfactorias. TypeScript main/renderer y build satisfactorios. Cierre durante reproducción dinámica pública: scripts/smoke-dynamic-shutdown.cjs; labs/dynamic-shutdown-integration/result.json confirma cero motores restantes, cero ventanas y sincronización de ocultar overlay. El cierre se probó con ASR activo; no abrió dispositivos personales.

Distribución final 2.8.0: npm run dist:win finalizó con código 0; instalador NSIS y portable generados. SHA-256 del motor incluido coincide con el binario probado. La plantilla portable de electron-builder se restauró. No se ejecutó una instalación en una PC limpia ni captura de dispositivos personales desde los ejecutables finales.
