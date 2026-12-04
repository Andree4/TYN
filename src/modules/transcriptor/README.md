# Transcriptor — requisitos del módulo

Estado: núcleo integrado y probado con audio real; aceptación de equipo limpio y sesiones prolongadas pendiente. Actualizado: 2026-10-29.

Primera herramienta de TYN. Reemplazar la experiencia antigua de Scripts/Transcriptor: abrir y usar rápido, sin comandos, cables virtuales, rutas personales ni APIs de pago.

El módulo posee captura, reconocimiento, traducción, sesiones, archivos e historial. Las variantes comparten un núcleo. Usa servicios generales de TYN para componentes, trabajos, ventanas y persistencia.

## Preparación dentro de TYN

- Detectar CPU, RAM, GPU, dispositivos y compatibilidad.
- Recomendar perfil moderado y explicar componentes, idiomas, tamaño, licencia y espacio requerido.
- Pedir/iniciar descargas desde la app, con progreso, cancelación, reintento e integridad.
- Ejecutables incluidos en distribución; modelos/idiomas bajo demanda, sin instalaciones manuales.
- Prueba de audio guiada, preferencias persistentes y recuperación de permisos.
- Reparar, cambiar y eliminar paquetes desde ajustes.
- Funcionar sin conexión tras preparar reconocimiento y traducción.

Equipo confirmado: Ryzen 5 5600X, 15,9 GB de RAM utilizable y GTX 1660 Super de 6 GB. La inferencia debe priorizar GPU con consumo moderado; CPU solo como alternativa explícita, sin respaldo silencioso. Motor integrado y mediciones preliminares en [decisiones](../../../docs/decisions.md). No prometer recursos ni latencias sin medir.

## Opciones comunes

| Opción     | Requisito                                                                                             |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| Fuente     | Micrófono/dispositivo, sistema o programa compatible; elegir y probar                                 |
| Origen     | Idioma explícito; autodetección solo si el motor la soporta                                           |
| Traducción | Activar/desactivar y destino compatible instalado                                                     |
| Mostrar    | Solo original, solo traducción o ambos                                                                |
| Guardar    | Sin historial, original, traducción o ambos                                                           |
| Exportar   | Contenido elegido y TXT/SRT/VTT/JSON                                                                  |
| Ejecución  | GPU Vulkan para reconocimiento; DirectML predeterminado para traducción; CPU y Q8 compacto opcionales |

Mostrar, guardar y exportar tienen controles separados. Excepción solicitada: elegir Solo original apaga la traducción, cancela su trabajo y conserva la captura; si se guardaba historial, pasa a guardar original. Sin traducción no permitir guardar solo traducción en una nueva sesión. Mostrar/exportar traducción de un historial previo sigue siendo posible si ese contenido existe. El original puede existir temporalmente para traducir sin persistirse. Si faltan traducciones, ofrecer reintento o advertir salida incompleta; nunca descartar texto silenciosamente.

Captura por programa debe aislarlo realmente. Si no es compatible, informar y ofrecer otra fuente; nunca capturar todo el sistema fingiendo respetar el PID. Dispositivo desconectado o proceso cerrado necesita recuperación visible.

## 1. Subtítulos en vivo

- Fuente, origen, traducción y original/traducción/ambos configurables.
- Iniciar/detener reconocimiento; abrir overlay no significa estar escuchando.
- Parciales actualizables y finales sin duplicación.
- Overlay transparente, movible con mouse por una zona identificada y redimensionable.
- Bloquear movimiento/interacción y permitir clics hacia la app inferior.
- Recuperar controles desde atajo y ventana principal.
- Tamaño de letra, contraste/fondo, opacidad y posición recordada sin salir de pantalla.
- Frases recientes se reemplazan en esta vista sin borrar registro si se eligió guardarlo.
- Cerrar/ocultar overlay y detener captura son acciones distinguibles; informar sesión activa.

## 2. Transcripción continua en dos columnas

«Doble» significa original y traducción, no un chat de dos personas.

- Texto completo acumulativo, sin borrar frases anteriores.
- Columna original y columna traducida, filas del mismo segmento.
- Ambas columnas o solo una; uso sin traducción.
- Desplazamiento sincronizado, seguimiento automático opcional y copiar/seleccionar.
- Guardar/exportar original, traducción o ambos con tiempos coherentes.
- Nueva sesión explícita; detener sin perder la última frase pendiente.
- Overlay opcional de la misma sesión, sin otra captura ni motor.

Micrófono y sistema simultáneos son una capacidad adicional por validar. Etiquetas por fuente no identifican a cada participante remoto. No se promete grabación de audio.

## 3. Archivos y lotes

- Elegir/arrastrar uno o varios audios/videos con rutas válidas.
- Idiomas, traducción y salida configurables como en vivo.
- Trabajo individual o cola; progreso real, estado y error por archivo.
- Cancelación interrumpe y libera recursos; reintento de fallidos.
- Exportar original/traducción/ambos por archivo.
- Tiempos relativos a cada archivo para subtítulos válidos.
- Memoria limitada; no cargar siempre el archivo largo entero ni decodificar dos veces.
- Sin voz es un resultado explicado; fallo del motor es error, no éxito vacío.
- Conservar original durante procesamiento/traducción.
- Resolver conflicto con sesión en vivo mediante cola o aviso, sin degradación oculta.

## Historial y privacidad

Historial es servicio del módulo: listar, abrir, buscar, eliminar y exportar según política de guardado. Sesiones independientes; jamás guardar en «la última encontrada».

No persistir audio por defecto ni enviar audio/texto a terceros. Una futura grabación de audio requiere especificación y opción propia.

## IDs actuales y migración

| ID existente | Destino                                                                               |
| ------------ | ------------------------------------------------------------------------------------- |
| ghost        | Subtítulos                                                                            |
| persistent   | Registro en columnas                                                                  |
| dual_meeting | ID histórico compatible; navegación redirigida a registro en columnas, fuera del menú |
| batch_files  | Archivos/lotes                                                                        |
| history      | Historial                                                                             |

El código y este README ya viven en src/modules/transcriptor. Se conserva la ubicación anterior de tyn-v2.db para no perder historial. La navegación y esquema de datos posteriores requieren migraciones compatibles.

## Aceptación y evidencia

- Preparar otra computadora desde TYN sin comandos ni dependencias personales.
- Usar sin red tras preparar paquetes, sin cuentas ni API de pago.
- Probar aislamiento con dos programas sonando simultáneamente.
- Verificar las combinaciones de mostrar/guardar/exportar y traducir/no traducir en las tres variantes.
- Cambiar pestañas y abrir overlay sin perder ni duplicar segmentos.
- Detener/cancelar/cerrar sin procesos huérfanos ni resultados cruzados o perdidos.
- Exportar archivos reales comprobando contenido, formato y tiempos.
- Medir CPU/RAM/VRAM/latencia con otras aplicaciones abiertas.
- Probar modelos ausentes/corruptos, falta de espacio, dispositivos y errores de traducción.

La captura aislada con dos procesos, inferencia GPU español/inglés, traducción en ambas direcciones y archivo traducido con historial/exportación tienen evidencia real. Las políticas de guardado, configuración, descargas y UI tienen pruebas automatizadas. Otra PC limpia, sesiones largas, corpus de calidad y recursos conjuntos siguen pendientes. Ver docs/status.md; no considerar esta lista completa solo por pasar pruebas con dobles.

## Ajustes de UX y recursos — 2.1

- Micrófono apagado por defecto; opción exclusiva o adicional a sistema/aplicación. Mostrar nombre del dispositivo y origen de cada párrafo. Idioma original común para ambas entradas; no se anuncia identificación de personas.
- Overlay: ocultar sincroniza el botón principal; ancho y alto, posición, colores por idioma, fondo/opacidad, fuente, peso, alineación y contorno. Vista previa respeta original/traducción/ambos.
- Cerrar TYN termina overlay, captura, decodificador y traductor. El motor administrado se detiene si pierde stdin del padre.
- Historial ordenado por fecha, filtros desde/hasta, 20 por página. Lectura cerrable y exportable.
- Archivos requieren el botón Transcribir archivos tras añadirlos; estados en español, progreso y acciones de resultado/reintento visibles.
- GPU predeterminada, uso compartido o máximo; CPU explícita con modelo completo o compacto Q8 descargable desde Preparación. Recomendación basada en recursos detectados, sin selección silenciosa.
- Traducción en-es/es-en es una sola instalación por variante; se reutiliza el paquete completo instalado. Compacto requiere su propia descarga, no se convierte el modelo en la máquina del usuario.
- Registro operativo acotado en transcriptor/activity.jsonl: estados y fallos sin audio ni texto reconocido.

## 2.2 — Modelos y rendimiento

Sección propia en la navegación y acceso directo desde el inspector. Preparación administra descargas; los ajustes de audio/idioma siguen junto a cada variante.

GPU es predeterminada. Traducción: completo FP32 (~905 MB), ligero GPU FP16 (~459 MB) o compacto CPU Q8 (~239 MB); cada paquete incluye español ↔ inglés. FP16 reduce memoria de pesos; no promete más rapidez. CPU completa reutiliza el paquete existente. Solo se carga una dirección.

El reconocimiento conserva Nemotron 0.6B Q8 (742 MB). El paquete oficial no ofrece otro tamaño menor listo para este runtime. Perfiles: directo con bloques de 320 o 560 ms; archivos con 320/560/1120 ms. Estos son ajustes de contexto del mismo modelo, no modelos de calidades inventadas. Bloques cortos esperan menos audio pero requieren más llamadas; contexto amplio puede mejorar errores sin garantizarlo. No se anuncia un respaldo ASR CPU nuevo.

El traductor envía texto progresivamente; previews parciales no se guardan ni exportan como traducción final. El modo directo rápido elimina las pausas voluntarias de GPU y puede aumentar consumo. Persisten los modos compartido/máximo.

Overlay: sus controles reservan altura y solo se encoge el área de subtítulos, que permite desplazamiento. Apariencia global de TYN pertenece a la plataforma, no a Transcriptor.

## 2.3 — Continuidad y perfiles rápidos

- Perfiles de un clic: Directo con GPU, Directo y multitarea (ASR GPU + traducción CPU Q8), Menos memoria GPU y Archivos con más contexto. Aplicación atómica de parámetros; sin cambiar fuente, guardar ni activar traducción. Descarga requerida visible fuera de ajustes avanzados.
- Lectura en columnas muestra translationPreview y conserva las frases completas anteriores. Los previews siguen sin persistirse como resultados finales.
- Subtítulos: original/traducción del mismo cuadro; mantener el último cuadro traducido cuando el nuevo aún no tiene texto traducido. Tiempo de lectura mínimo de 1,8 s desde que aparece traducción; los avances de una misma frase siguen actualizándose. El cambio de sesión limpia el cuadro.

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

## 2.8.0 — Sesiones dinámicas (2026-11-02)

Controles de sesión visibles en Subtítulos y Lectura: idioma fijo, automático estable recomendado y automático continuo experimental; traducción y destino, micrófono y pausa sin cerrar la reunión. Cada entrada mantiene detección propia: dos frases finales, al menos ocho segundos de voz y diez palabras consistentes para confirmar un cambio sostenido. No se publica una probabilidad que el motor no ofrece. Continuo reevalúa por frases, sin prometer detectar cualquier palabra extranjera ni cambios dentro de una frase.

La salida y el micrófono tienen captura y estado independientes, comparten un único modelo ASR GPU. Apagar el micro cierra su captura y descarta audio pendiente; conserva únicamente texto ya visible. Cambiar idioma recrea el estado de esa entrada en un límite de frase, silencio o espera acotada; no recarga los pesos ni borra la reunión. Se puede reconectar una entrada fallida sin detener la otra.

Activar traducción afecta a lo nuevo. Los fragmentos conservan idioma, destino y configuración propios, y las traducciones terminadas no se reescriben por cambiar el destino. Traducir anteriores es una acción explícita, hasta cien fragmentos pendientes por pulsación. Fuente ya en el idioma de destino conserva su texto. Traducción local soportada español ↔ inglés; otros idiomas conservan el original y avisan. La cola está limitada a 32 trabajos/64 000 caracteres y comparte el ciclo de vida del traductor. Los errores de traducción no detienen reconocimiento.

Pausar entradas permite cambiar modelo/dispositivo de traducción cuando ambas capturas confirman apagado; continuar conserva la sesión. Los perfiles de contexto ASR y la política de historial se eligen antes de iniciar. Descargas de traducción permitidas durante una reunión; reconocimiento y eliminación de componentes siguen protegidos. El modelo ASR realiza calentamiento sintético antes de abrir capturas: el arranque no pierde audio por compilar kernels con la cola ya abierta.

SQLite migra sin borrar filas: idioma, destino y metadatos por fragmento, con lectura compatible del historial anterior. Lectura separa párrafos al cambiar idioma/destino. Micrófono sigue siendo TÚ y audio externo SYSTEM; no equivale a identificar personas remotas ni a diarización.
