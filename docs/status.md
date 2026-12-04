# Estado verificado

Revisión: 2026-10-29. Transcriptor integrado en la arquitectura modular.

## Implementado

| Área | Comportamiento |
| --- | --- |
| Arquitectura | Plataforma y herramientas separadas, activación bajo demanda, canales declarados y cierre |
| Reconocimiento | Nemotron 3.5 Q8_0 con NeMo-Speech.cpp Vulkan en proceso separado |
| Captura | WASAPI: entrada, salida o árbol del proceso seleccionado; sin driver virtual |
| Traducción | Español ↔ inglés, DirectML predeterminado o CPU/Q8 alternativo, cola y reintento de errores |
| Preparación | Descarga/reanudación, cancelación, espacio libre, SHA-256, reintento y eliminación desde UI |
| Subtítulos | Original/traducción/ambos, overlay transparente, movible, redimensionable y bloqueable |
| Registro | Texto acumulado, párrafos original/traducción alineados y seguimiento opcional |
| Archivos | Selección/arrastre, FFmpeg temporal, cola secuencial, cancelación y reintento |
| Historial | Política de guardado independiente, búsqueda, fechas, paginación, lectura cerrable y eliminación confirmada |
| Exportación | TXT/SRT/VTT/JSON con contenido y destino elegidos |
| Persistencia | Preferencias, posición del overlay y base existente tyn-v2.db |
| Distribución | Binarios y DLL incluidos; modelos bajo demanda, sin Python/Node/CUDA instalados por el usuario |

Traducción disponible solo para español/inglés. Otros idiomas del menú de reconocimiento no tienen la misma validación. Doble significa original/traducción. Se puede incluir explícitamente el micrófono además del audio externo con fuentes etiquetadas. No se anuncia grabación ni diarización.

## Evidencia real

- Inferencia nativa con audio inglés y español en GTX 1660 Super; stderr confirma backend Vulkan0.
- Traducción DirectML en ambas direcciones con texto de dos oraciones, preservadas en salida.
- Prueba completa de Electron: archivo inglés, seis finales traducidos, historial y exportación SRT con ambos idiomas.
- Captura nativa de un minuto por proceso con otro programa emitiendo voz a la vez: texto ajeno excluido, sin desbordamiento y cierre correcto.
- Electron 45: bienvenida, catálogo sin módulo activo, activación al abrir y captura visual de la preparación.
- Las pruebas de la entrega anterior fueron 115 en 24 archivos; la revisión UX y sus regresiones se registran en labs/ux-test-results.json. TypeScript de main/renderer y build satisfactorios. Informe: labs/module-test-results.json. Los contratos antiguos archivados no se cuentan como verificación del motor nuevo.
- Cero vulnerabilidades informadas por npm audit al actualizar dependencias.

Resultados reproducibles y muestras públicas bajo labs/transcriptor y labs/integration-transcriptor. Scripts de verificación bajo scripts. Ninguna prueba de micrófono privado se ha guardado como muestra.

## Límites que siguen requiriendo aceptación

No se ha probado una segunda computadora limpia ni una sesión de varias horas. La medición de recursos disponible es preliminar y la calidad no tiene WER/BLEU de un corpus amplio. La prueba de aislamiento usa dos procesos controlados, no todas las aplicaciones posibles. El acceso por aplicación depende del soporte de Windows y permisos del proceso. No se puede garantizar 99 % de ausencia de fallos.

Prueba de recursos empaquetados satisfactoria: app.asar, worker y DLL de la distribución ejecutaron reconocimiento/traducción, guardado, SRT con ambos idiomas, TXT original y JSON solo traducido. Cancelación real del segundo trabajo y limpieza del temporal verificadas. No equivale a una segunda PC limpia. Ver [verificación](verification.md) y [roadmap](progress/roadmap.md).


Revisión 2.1: catálogo sin sidebar, scroll acotado, controles condicionales, fondos neutros, estilos y tamaño del overlay, lectura en párrafos, fechas/páginas del historial y sincronización de ocultar. Traducción GPU compartida y CPU Q8 verificadas en ambos idiomas con dos oraciones públicas; resultados en labs/transcriptor/results/translation-profiles.json. La prueba corta no representa un benchmark amplio ni garantiza evitar saturación con cualquier carga externa.

Revisión 2.2: Modelos y rendimiento agrupa selección y perfiles; Preparación gestiona componentes. FP16 GPU opcional verificado para ambas direcciones. Directo usa bloques 320/560 ms y archivos 320/560/1120 ms, con el mismo Nemotron Q8. Traducción progresiva y borradores de directo rápido sin persistencia provisional. Ajustes generales de apariencia pertenecen a plataforma; controles del overlay reservan altura. 128 pruebas pasan.

Revisión 2.3 (2026-10-30): perfiles de un clic, columnas con traducción progresiva, subtítulos que retienen el último cuadro traducido y mínimo de lectura de 1,8 s. Ventana mínima de carga y renderer minificado. Se distribuye instalador Windows además de portable; la extracción del portable sucede antes de iniciar Electron. 133 pruebas pasan.

## 2.4.0 — GPU avanzada y latencia (2026-10-30)

Modelos y rendimiento incorpora el perfil opcional GPU avanzada · TranslateGemma. Usa TranslateGemma 4B Q4_K_M con llama.cpp b12000 Vulkan; ambos idiomas comparten una descarga de 2.49 GB desde Preparación. Conserva OPUS-MT GPU como predeterminado y CPU como alternativa. Se comprueban al menos 6 GB de VRAM total y 4 GB libres antes de preparar el perfil avanzado. Los binarios están incluidos; no requiere comandos. En 2.4 el traductor se calentaba antes de capturar audio; desde 2.8 se prepara bajo demanda sin retrasar el reconocimiento. Su proceso queda dentro de un Job Object para terminar también si falla el proceso padre.

Los borradores se agrupan cada 500 ms y conservan únicamente el más reciente mientras el traductor trabaja; los finales tienen prioridad. Columnas recibe traducción progresiva y evita recalcular párrafos por eventos de volumen. El perfil GPU con más contexto ofrece bloques de 1120 ms; más contexto mejora el rendimiento por bloque, pero puede aumentar la espera inicial.

Mediciones locales con muestras públicas, no garantías: OPUS-MT GPU FP32 rápido dio primera salida en 1167 ms; TranslateGemma ya caliente, 229–239 ms en dos frases y final en 490–716 ms. La carga inicial del modelo avanzado tardó unos 25 s, más calentamiento. Puede parafrasear. La reproducción pública de 16 s con reconocimiento y traducción juntos produjo 6 segmentos; primer texto reconocido a 6401 ms y primera traducción a 6716 ms; columnas pintó 30 ms después del evento. No se ha medido calidad con corpus amplio ni rendimiento en otra PC.

Evidencias: labs/transcriptor/native-translation-trial/result.json, labs/advanced-integration/result.json, labs/advanced-integration/live-latency.json y labs/transcriptor/results/owned-host.json. Los registros de rendimiento no guardan texto ni audio del usuario. El portable incluye splash nativo anterior a la extracción; la ventana Electron de carga pinta antes de cargar el renderer principal. Para el arranque habitual se recomienda el instalador.

## 2.5.0 — Lectura estable y overlay de columnas

La traducción de directo confirma fragmentos de fuente una vez y traduce solo el tramo añadido. Espera puntuación o 18 palabras (confirma 12 y conserva contexto pendiente), sin reiniciar una generación visible por cada borrador. Si ASR corrige la fuente ya confirmada, mantiene el texto y lo corrige una sola vez al finalizar. Archivos conserva la traducción con el contexto completo. Cierre y exportación esperan las tareas finales, incluso si dependían de una traducción provisional en curso.

Subtítulos y Lectura en columnas se alternan durante la misma captura, sin reiniciar motor ni sesión. Archivos e Historial siguen bloqueados mientras hay una operación. Lectura ofrece Overlay en columnas: acumulado, scroll, seguimiento opcional, desbloqueado al abrir para poder interactuar. La rueda o desplazarse hacia atrás pausa seguimiento. Comparte estilos, opacidad, fuente, colores y dimensiones con subtítulos; mover/bloquear/ocultar y el atajo de bloqueo siguen disponibles. Bloquear activa el paso de clics; desbloquear permite scroll. La configuración de estilo está también en Lectura.

Intercambiar idiomas está en Configuración y requiere detener la sesión, porque cambia la dirección del reconocimiento/traductor. No reinicia la captura al cambiar solo de vista.

Mezcla de idiomas dentro de una frase: pendiente. El reconocimiento actual recibe un idioma guía; la opción auto/default del SDK no demuestra detección fiable por fragmento. El modelo es multilingüe condicionado por idioma (https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b), pero no se anuncia conmutación bilingüe validada ni se cambia silenciosamente el idioma o la columna de palabras. Requiere prueba pública de audio alternado y una política de reconocimiento que preserve ambas lenguas, sin duplicar automáticamente la carga GPU.

## 2.6.0 — Limpieza y lotes con detección por archivo

Limpiar transcripción vacía la sesión visible (incluido overlay), con captura detenida; no borra historial ni resultados de la cola. El backend también impide limpiar mientras hay operación activa.

Archivos oculta Guardar en historial: cada resultado conserva original y, si se solicita, traducción, sin heredar la política de guardado de directo. Los audios originales no se copian; WAV de trabajo se elimina al finalizar/cancelar. Se puede eliminar un resultado desde Historial.

Idioma del lote ofrece Usar el idioma elegido o Detectar idioma por archivo. fileLanguage y fileTargetLanguage son preferencias exclusivas de archivos; la detección no modifica el idioma de directo. En automático el reconocimiento usa auto, guarda el original, obtiene idioma del resultado y luego prepara la dirección de traducción para ese archivo. Si ya coincide con destino conserva el texto sin llamar al traductor. Idioma detectado se muestra por trabajo y se persiste en la sesión para lectura/reintento posterior. Falta de detección o idioma no soportado por traducción genera error recuperable conservando el original.

Soporte auto documentado en el SDK fijado: https://github.com/NVIDIA/NeMo-Speech.cpp/blob/v0.2.0/docs/asr/models.md . Prueba nativa local con archivos públicos: inglés -> en-US (4 segmentos), español -> es-ES (1 segmento), sin nuevos modelos. Evidencia: labs/transcriptor/results/file-language-detection.json. Esto no valida alternancia de idiomas dentro de una frase.

## 2.7.0 — Fuentes, medidores y exportación

Se corrige la exportación de TXT/SRT/VTT, que reasignaba SYSTEM a todas las entradas. Conserva TÚ para mic/TÚ y BATCH para archivo/BATCH; el guardado al reintentar traducciones también conserva esas etiquetas. La salida conserva SYSTEM; no se atribuyen identidades a personas remotas. Exportación ordenada por inicio y fin, con nombre sugerido transcripcion_YYYY-MM-DD_HH-mm-ss.ext en hora local al abrir Guardar. JSON conserva su fuente original.

Columnas muestra siempre la etiqueta de fuente, incluso cuando solo una entrada tiene frases. Medidores de salida y micrófono con niveles por fuente independientes, sin usar el máximo combinado para las barras. Un evento sin fuente en captura dual no se reasigna silenciosamente a la salida: genera aviso.

Configuración de entradas ofrece Probar entradas y Probar micrófono, con ocho segundos de nivel, cancelación desde Detener, sin ASR, GPU/modelos ni guardado de audio. El segundo permite verificar el micrófono seleccionado aunque todavía no haya una aplicación de salida elegida. No modifica las preferencias de captura ni vacía transcripciones. Native WASAPI abre las entradas solicitadas y calcula RMS en ventanas de 80 ms; el cierre de la app conserva la gestión del proceso.

Verificación: pruebas de exportación real a TXT temporal con TÚ/SYSTEM y nombre fechado; eventos con dos niveles distintos, UI con barras separadas y etiqueta de micrófono aun con una sola fuente de texto; prueba de entradas no crea frases ni sesión guardada. Compilación C++ del nuevo modo de niveles satisfactoria. No se accedió al micrófono ni se capturó audio privado durante la verificación del agente.

## Actualización 2.8.0 — 2026-11-02

Sesión dinámica implementada: idioma fijo/estable/continuo, traducción y destino en vivo, micrófono y fuentes independientes, pausa/reanudación y reconexión por entrada. SQLite conserva idiomas/destinos por fragmento; no se reescriben traducciones anteriores. Continuo es experimental. El calentamiento ASR ocurre antes de abrir captura; el traductor se prepara bajo demanda para no retrasar el comienzo del reconocimiento. GPU sigue predeterminada y CPU alternativa explícita. La evidencia vigente de sesión bilingüe y límites está en [verificación](verification.md), y las reglas completas en [requisitos](../src/modules/transcriptor/README.md).
