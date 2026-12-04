# Decisiones técnicas

Actualizado: 2026-11-02. Selección cerrada; no seguir comparando motores sin una necesidad demostrada.

## Plataforma

Conservar Electron/React/TypeScript y separar plataforma, composición y herramientas. Electron actualizado de 34 a 45.1.0; SQLite de 11 a 13.0.3, que usa Node-API y elimina las copias personales por ABI de Electron. Vitest 5.0.5. package-lock.json fija la instalación; npm audit informó cero vulnerabilidades tras actualizar.

## Reconocimiento

Nemotron 3.5 ASR Streaming 0.6B Q8_0 con NeMo-Speech.cpp v0.2.0 Vulkan. Proceso C++ separado para captura WASAPI e inferencia. Modelo fijado a revisión ea30d66debe3740a08b573244286791d423d6b3e; 742090464 bytes, SHA-256 en main/components/assets.ts. No usa Whisper, Python, CUDA Toolkit ni cables virtuales.

Probados reconocimiento en español/inglés, parciales, finales y captura por árbol de proceso en la GTX 1660 Super. El adaptador solicita GPU explícitamente y la preparación comprueba Vulkan. No ofrece respaldo silencioso a CPU.

Fuentes: [modelo NVIDIA](https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b), [runtime NVIDIA](https://github.com/NVIDIA/NeMo-Speech.cpp).

## Traducción

OPUS-MT en-es/es-en mediante exportaciones ONNX de Xenova, Transformers.js 4.3.2 y ONNX Runtime DirectML. Worker separado. GPU DirectML predeterminada con pesos FP32 y pausas cooperativas entre tokens para compartir recursos; modo máximo opcional. CPU alternativa con dos hilos: permite reutilizar FP32 o descargar Q8 compacto. Cada paquete agrupa español ↔ inglés en una sola instalación: aproximadamente 905 MB completo y 239 MB compacto. Solo se carga la dirección elegida; no se duplican pesos en memoria por idioma.

Los pesos OPUS-MT son anteriores a 2026: se eligieron por tamaño y uso local en este equipo, no se presentan como un modelo nuevo. El runtime GPU sí está actualizado. TranslateGemma 4B Q4 es una alternativa GPU opcional desde 2.4; OPUS-MT se conserva como predeterminado. Cada traductor se carga bajo demanda de forma serializada. Las pruebas reales conservan ambas oraciones; se traduce por frases para evitar terminaciones anticipadas del modelo.

La traducción no es perfecta ni sustituye una evaluación lingüística amplia. Se limita de forma explícita a español ↔ inglés. Revisiones y SHA-256 fijados en main/components/translation-assets.ts. Sin descargas automáticas de la biblioteca durante inferencia.

Fuentes: [ONNX en-es](https://huggingface.co/Xenova/opus-mt-en-es), [ONNX es-en](https://huggingface.co/Xenova/opus-mt-es-en), [modelo/licencia en-es](https://huggingface.co/Helsinki-NLP/opus-mt-en-es), [modelo/licencia es-en](https://huggingface.co/Helsinki-NLP/opus-mt-es-en).

## Alternativas cerradas

Moonshine quedó en laboratorio porque el SDK evaluado distribuía CPU. Sherpa vacío, diccionario/prefijos, Groq y worker Python se retiraron del producto. El archivo histórico no es otra implementación soportada.

## Medición

Ryzen 5 5600X, aproximadamente 16 GB de RAM y GTX 1660 Super de 6 GB. Captura/control/decodificación usan CPU; reconocimiento usa Vulkan y traducción DirectML. No se promete CPU cero ni exactitud del 99 %.

En la prueba nativa de un minuto con dos procesos de audio: captura inicializada en 1,01 s, RSS máximo observado de 294 MiB, VRAM total del equipo de 1284 a 2219 MiB. El incremento observado fue 935 MiB; no equivale a un presupuesto garantizado y no incluye una medición conjunta completa de UI y traducción. El texto ajeno no apareció. Primera parcial a los 10,64 s desde lanzamiento, con reproducción programada después de ocho segundos: no es una medición pura de latencia.

## Recursos y dos entradas

La recomendación usa la GPU, VRAM total/disponible y RAM detectadas por doctor. Es una foto al comprobar, no un monitor de uso ni una garantía de rendimiento con otros programas. No cambia silenciosamente el dispositivo seleccionado.

Micrófono opcional junto al audio externo: un proceso y un reconocedor comparten los pesos entre dos streams con estado propio. La inferencia Vulkan se serializa; no se usa batching concurrente en este backend. Prueba con dos muestras públicas de 16 s: ambos textos, una carga de pesos y 13,13 s de proceso total. No demuestra captura simultánea del micrófono físico durante horas.

El modo GPU compartido limita el ritmo de generación, no fija un porcentaje de GPU. La cola de traducción es acotada; errores se pueden reintentar. El worker se termina al acabar la operación o elegir original, liberando sus modelos.

## Revisión 2.2

GPU FP16 opcional, del mismo OPUS-MT: verificado en ambas direcciones en labs/transcriptor/results/translation-light-profiles.json. Se ofrece por memoria, no por mejora de velocidad. Traducción progresiva mediante TextStreamer, con preview separado del resultado final persistido.

Perfiles ASR usan rnnt_right_context 3/6/13 (320/560/1120 ms). Menor latencia de bloque no implica mayor throughput; se conservan 560 ms para directo equilibrado. Referencia primaria: [modelo y tamaños de bloque](https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b). No se añaden otros motores.

## 2.4.0 — GPU avanzada y latencia (2026-10-30)

Modelos y rendimiento incorpora el perfil opcional GPU avanzada · TranslateGemma. Usa TranslateGemma 4B Q4_K_M con llama.cpp b12000 Vulkan; ambos idiomas comparten una descarga de 2.49 GB desde Preparación. Conserva OPUS-MT GPU como predeterminado y CPU como alternativa. Se comprueban al menos 6 GB de VRAM total y 4 GB libres antes de preparar el perfil avanzado. Los binarios están incluidos; no requiere comandos. En 2.4 el traductor se calentaba antes de capturar audio; desde 2.8 se prepara bajo demanda sin retrasar el reconocimiento. Su proceso queda dentro de un Job Object para terminar también si falla el proceso padre.

Los borradores se agrupan cada 500 ms y conservan únicamente el más reciente mientras el traductor trabaja; los finales tienen prioridad. Columnas recibe traducción progresiva y evita recalcular párrafos por eventos de volumen. El perfil GPU con más contexto ofrece bloques de 1120 ms; más contexto mejora el rendimiento por bloque, pero puede aumentar la espera inicial.

Mediciones locales con muestras públicas, no garantías: OPUS-MT GPU FP32 rápido dio primera salida en 1167 ms; TranslateGemma ya caliente, 229–239 ms en dos frases y final en 490–716 ms. La carga inicial del modelo avanzado tardó unos 25 s, más calentamiento. Puede parafrasear. La reproducción pública de 16 s con reconocimiento y traducción juntos produjo 6 segmentos; primer texto reconocido a 6401 ms y primera traducción a 6716 ms; columnas pintó 30 ms después del evento. No se ha medido calidad con corpus amplio ni rendimiento en otra PC.

Evidencias: labs/transcriptor/native-translation-trial/result.json, labs/advanced-integration/result.json, labs/advanced-integration/live-latency.json y labs/transcriptor/results/owned-host.json. Los registros de rendimiento no guardan texto ni audio del usuario. El portable incluye splash nativo anterior a la extracción; la ventana Electron de carga pinta antes de cargar el renderer principal. Para el arranque habitual se recomienda el instalador.


## Sesión dinámica (2.8.0)

Se conserva el motor elegido. Idioma automático por entrada con evidencia de frases y voz; continuo experimental. El SDK entrega etiquetas, no probabilidades. Un modelo ASR, estados de streaming independientes y actualización controlada por stdin evitan duplicar pesos para micrófono/salida. Traducciones antiguas conservan su destino; SQLite migra por columnas aditivas. Traducción se carga después del comienzo del reconocimiento; cambiar modelo exige pausar entradas. El calentamiento sintético ASR se realiza antes de abrir captura, para evitar que la primera compilación Vulkan llene su cola.
