# Cambios

## 2026-10-29 — Reorganización documental

- README raíz e índice como entrada.
- Arquitectura, módulos, decisiones, estado y diseño separados.
- Requisitos del Transcriptor junto a src/tools/transcriptor.
- Tres variantes configurables y preparación guiada local sin APIs de pago.
- Moonshine/Nemotron documentados como candidatos sin integrar; Whisper deja de ser destino principal.
- Roadmap reemplazado por trabajo pendiente y criterios verificables.
- Herramientas futuras reducidas a propuestas.
- Retirados architectural-mandate-and-audit.md, technical-decisions-and-solutions.md y tools-plugin-system-and-sdk.md.
- Entradas raíz simplificadas; comprobación documental actualizada para enlaces y rutas, sin exigir tecnologías descartadas.

La bitácora anterior presentaba motores, traducción y distribución como completos sin evidencia suficiente. No se conserva como historial de releases verificadas. Ver [estado observado](../status.md).

Esta revisión cambia documentación y su verificación. No instala motores, implementa el asistente ni migra código. No declara una nueva versión del producto.

## 2026-10-29 — Separación base en código

- 62 archivos trasladados a plataforma, módulo y composición; imports y pruebas actualizados.
- main/index.ts reducido al arranque; handlers repartidos por responsabilidad.
- ModuleHost con carga bajo demanda, activación compartida y cierre.
- Renderer del módulo en chunks separados; preload compone su API.
- Onboarding general sin iniciar micrófono ni seleccionar motor de voz.
- Configuración de bienvenida persistida. Catálogo identifica propuestas y reconstrucción.
- Conservada tyn-v2.db y corregida la ubicación de recursos ante code splitting.
- El motor anterior queda encapsulado; Nemotron GPU y asistente de componentes siguen pendientes.

Validación de la separación: 395 pruebas en 37 archivos, TypeScript y build satisfactorios. Smoke real de Electron con ventanas ocultas: módulo inactivo al inicio y activo al seleccionarlo; bienvenida persistida. Corregido EPIPE al perder la consola del lanzador, con prueba de regresión.

## 2026-10-29 — Transcriptor GPU integrado

- Sustitución del backend anterior por proceso C++ WASAPI + Nemotron 3.5/NeMo-Speech.cpp Vulkan.
- Traducción local español ↔ inglés con worker ONNX Runtime DirectML.
- Gestor reutilizable de componentes, revisiones/hashes fijados y preparación desde UI.
- Tres variantes reconstruidas, configuración compartida, overlay recuperable y registro alineado.
- Cola de archivos con decodificación temporal, cancelación, historial y exportación seleccionable.
- Electron 45.1, SQLite 13 Node-API y Vitest 5; npm audit sin vulnerabilidades informadas.
- Backend anterior y pruebas de contratos retirados archivados fuera de src y de la distribución; el recuento anterior de 395 no se presenta como prueba del motor nuevo.
- Evidencia real: ASR español/inglés, traducción en ambos sentidos, archivo completo con historial/SRT y captura aislada con dos programas emitiendo audio.

Las entradas anteriores describen fases previas. El estado actual y los límites están en [estado](../status.md).

## 2026-10-29 — 2.1 UX y recursos

Rediseño monocromático de catálogo y Transcriptor, inicio sin sidebar, scroll corregido, configuración condicional, preview bilingüe, estilos del subtítulo y tamaño del overlay. Registro en párrafos; historial con fechas y páginas de 20. Ocultar overlay sincronizado y cierre de la ventana principal termina todo el módulo. Micrófono exclusivo/opcional junto a una aplicación o sistema con un solo modelo ASR compartido. Traducción GPU predeterminada con ritmo compartido, CPU alternativa y paquete compacto Q8 opcional; instalación conjunta de ambos idiomas. Elegir original libera traducción sin detener audio. Registro operativo sin contenido de voz y feedback explícito para reintentos.

## 2026-10-29 — 2.2 Ajustes y latencia

Modelos y rendimiento como sección propia; Preparación reservada a componentes. Variante GPU FP16 opcional y perfiles de contexto para directo/archivos. Traducción progresiva en pantalla, con finales completos para guardar/exportar. Controles del overlay fuera del área que se reduce. Configuración general propiedad de plataforma: tema claro/oscuro/Windows, escala de interfaz, densidad y reducción de animaciones.

## 2026-10-30 — 2.3 Continuidad y arranque

Perfiles automáticos de rendimiento y ajustes avanzados plegados. Columnas incluyen traducción progresiva, que antes ignoraban. Overlay y preview comparten retención del último cuadro traducido y tiempo mínimo de lectura. Ventana de carga nativa pequeña, cierre unido a la principal; minificación del renderer. Instalador Windows además de portable para evitar extracción en cada ejecución.

## 2.4.1 — Correcciones de fuente y carga
- Fuente por aplicación validada antes de preparar modelos; sesiones de procesos cerrados o inaccesibles excluidas del selector nativo.
- Selección obsoleta muestra un aviso, sin aparentar otra aplicación seleccionada.
- Modos deshabilitados durante la sesión, con cursor de bloqueo y motivo.
- Portable: ventana Win32 redondeada y puntos animados durante extracción; cierre ligado al proceso padre. Electron conserva transparencia real y puntos escalonados.
- Empaquetado adapta temporalmente la plantilla portable de electron-builder 26, con guardas y restauración en finally; compresión normal.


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

## 2026-11-02 — 2.8.0 · Sesiones dinámicas

- Modos fijo, automático estable y continuo experimental por entrada.
- Idioma, traducción, destino, micrófono y fuentes cambiables en vivo sin reiniciar la reunión.
- Pausa/reanudación, reconexión independiente, descargas de traducción durante captura y cambio de traductor con pausa confirmada.
- Un modelo ASR compartido, calentamiento previo, colas acotadas y descarte de audio al apagar el micro.
- Traducciones anteriores preservadas y recuperación explícita del texto sin traducir.
- Migración aditiva de historial con idioma, destino y configuración por fragmento.
- Verificación con WAV públicos; sin captura de audio personal ni control de pantalla. Ver evidencia en verification.md.
