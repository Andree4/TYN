# Arquitectura de TYN

Actualizado: 2026-10-29. Plataforma modular implementada y Transcriptor nativo integrado.

## Límites

TYN contiene herramientas independientes. src/app compone el catálogo, registros de backend y vistas. src/platform no importa implementaciones de herramientas. Abrir el catálogo no abre bases de datos del Transcriptor, modelos ni captura.

ModuleHost registra metadatos y canales permitidos, activa cada módulo bajo demanda con una única promesa concurrente y libera sus recursos al salir. Cambiar de pantalla conserva la sesión de la herramienta. No hay marketplace ni código de terceros cargado dinámicamente.

## Código activo

- src/main/index.ts: guardia de tuberías de consola y arranque.
- src/platform/main: host, ventanas generales, IPC de plataforma y ComponentManager reutilizable.
- src/platform/renderer: shell, catálogo, bienvenida y componentes generales.
- src/app: composición de herramientas y propuestas futuras.
- src/modules/transcriptor/shared: configuración validada, sesiones, trabajos, eventos y API.
- src/modules/transcriptor/main/controller.ts: coordinación de sesión/cola y políticas de persistencia; no ejecuta redes neuronales.
- main/engine: proceso nativo administrado y protocolo NDJSON.
- main/translation: worker independiente con ONNX Runtime/DirectML y cola acotada.
- main/database: SQLite y formatos de exportación.
- main/components: manifiestos con revisiones, tamaños y SHA-256 fijados.
- renderer/components/workspace: preparación, configuración y registro alineado.
- renderer/views: composición de variantes y overlay suscrito a la misma sesión.
- native/transcriptor-engine: captura C++ WASAPI, conversión PCM y streaming GPU con NeMo-Speech.cpp.

El código anterior no se importa ni distribuye; se conserva fuera de src en archive/transcriptor-legacy.

## Procesos y datos

Renderer → preload tipado → rutas declaradas → controlador → proceso ASR o worker de traducción → eventos tipados. No se envía PCM desde React ni se cargan modelos en el renderer.

Un proceso de reconocimiento a la vez. WASAPI admite dispositivo de entrada, salida o árbol del proceso seleccionado. La cola de captura permite hasta cinco segundos; si la GPU no sigue el ritmo, informa el fallo. No sustituye captura por proceso con captura global. El cierre del proceso/dispositivo provoca un error recuperable.

Parciales reemplazan el mismo ID; finales se conservan. La traducción actualiza ese ID. Sesiones con UUID propio; tiempos relativos en segundos. El overlay recibe snapshot al abrirse y eventos posteriores, sin abrir otro motor. El registro comparte una sola zona de desplazamiento para alinear columnas.

SQLite conserva userData/tyn-v2.db. Guardar nada/original/traducción/ambos se elige al iniciar. Elegir Solo original durante captura desactiva traducción y pasa a guardado original si estaba habilitado. En traducción sola, el original se conserva temporalmente para inferencia, pero no se escribe en SQLite. No se guarda audio. Exportar valida que el contenido solicitado exista.

Archivos: FFmpeg decodifica una vez a WAV temporal en disco y el motor lo lee en bloques. Cola secuencial, cancelación de procesos y limpieza del temporal. No se carga todo el audio en RAM. Un archivo sin frases tiene aviso propio.

## Preparación y distribución

Electron 45.1, React 19, TypeScript, SQLite 13 Node-API. Reconocimiento Nemotron 3.5 Q8_0/Vulkan; traducción opcional español ↔ inglés con Transformers.js 4.3.2/ONNX Runtime: DirectML predeterminado, CPU alternativa y Q8 compacto bajo demanda. No hay proveedor de nube ni respaldo ASR silencioso a CPU.

ComponentManager descarga archivos HTTPS con reanudación, espacio libre, SHA-256 y publicación atómica. Las preferencias usan escritura temporal y sustitución serializada. Los ejecutables/DLL se incluyen en el paquete; los modelos quedan en userData y se solicitan desde la app.

Al cerrar se cancelan captura, decodificación y workers, se libera SQLite y se destruye el overlay. EPIPE de una consola cerrada no debe cerrar TYN.

Ver [estado verificado](status.md) y [límites de aceptación](progress/roadmap.md).

## Sesión dinámica — 2.8.0

LiveSession coordina entrada salida/mic con versiones de configuración, compuertas para rechazar eventos tardíos y detectores independientes. Un proceso nativo carga un modelo ASR Vulkan y dos estados de streaming; protocolo stdin acotado con comandos coalescidos por entrada. Las capturas se abren tras ready usando la configuración vigente. El cierre por EOF, cancelación o salida del padre termina sus trabajadores.

TranslationWorkQueue serializa preparación, traducción y cancelación para evitar modelos simultáneos involuntarios. Los fragmentos congelan su política de idioma/destino; la persistencia usa metadatos por fila y migración aditiva. Cambiar modelo de traducción exige pausa confirmada de las entradas; cambiar contexto ASR exige terminar sesión. No se añade dependencia de nube.
