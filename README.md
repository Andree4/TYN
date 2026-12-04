# TYN — Tools You Need

Suite modular de escritorio para Windows. Transcriptor es la primera herramienta; las demás entradas del catálogo son propuestas independientes.

Estado al 2026-11-02: reconocimiento local GPU integrado, traducción local español ↔ inglés, subtítulos flotantes, registro en columnas, archivos, historial y exportación. Probados con audio real en una GTX 1660 Super. Ver límites y evidencia en [estado](docs/status.md).

## Usar la aplicación

Para uso habitual instala dist/TYN Setup 2.8.0.exe y abre TYN desde su acceso directo. También está el portable dist/TYN 2.8.0.exe: extrae sus archivos antes de arrancar Electron en cada ejecución. El portable muestra una pantalla mínima durante la extracción y otra al iniciar Electron. El instalador evita la extracción en cada arranque. En Transcriptor, abre Preparación y descarga reconocimiento (743 MB); añade traducción español ↔ inglés en un solo paquete (905 MB completo, 459 MB ligero GPU o 239 MB compacto CPU opcional). Después funciona sin conexión. El programa incluye captura, motor y decodificador; el destinatario no necesita Python, Node, CUDA, compiladores ni terminal.

El controlador gráfico de Windows debe proporcionar Vulkan/DirectML. La app detecta la GPU y enlaza el instalador oficial NVIDIA cuando hace falta. No instala controladores de kernel silenciosamente.

Elige sistema, aplicación con audio o micrófono; configura idioma, traducción y contenido mostrado/guardado/exportado. Usa Subtítulos, Registro en columnas o Archivos. Alt+Shift+O desbloquea o bloquea el overlay. Ocultarlo no detiene la sesión. Cerrar la ventana principal termina captura y overlay. El micrófono se puede añadir explícitamente al audio externo; no se usa por defecto. GPU predeterminada y CPU alternativa con recomendaciones según el equipo. Modelos y perfiles de directo/archivos en Transcriptor → Modelos y rendimiento; apariencia en el engranaje general de TYN.

En directo puedes cambiar idioma, destino, traducción, fuentes y micrófono sin terminar la reunión. El modo automático estable observa varias frases antes de fijar el idioma; continuo permite cambios sostenidos y es experimental. Cada entrada detecta por separado. Las traducciones previas se conservan; traducir texto anterior requiere pulsar su acción explícita. Pausa las entradas para cambiar el modelo de traducción sin perder la sesión.

## Documentación

- [Índice](docs/README.md), [arquitectura](docs/architecture.md) y [contrato de módulos](docs/modules.md).
- [Decisiones técnicas](docs/decisions.md), [estado verificado](docs/status.md) y [trabajo restante](docs/progress/roadmap.md).
- [Requisitos del Transcriptor](src/modules/transcriptor/README.md).

## Desarrollo

El repositorio contiene código, pruebas y documentación. `.gitignore` excluye dependencias, `labs`, datos de usuario, modelos y binarios locales, además de `out` y `dist`. Los ejecutables mencionados arriba se generan localmente; no están incluidos en el código clonado. Para compilar o empaquetar se debe preparar `resources/transcriptor/bin` con el runtime nativo y sus dependencias; `scripts/copy-runtime.mjs` comprueba su presencia. El CMake de `native/transcriptor-engine` requiere Windows x64 y `NEMO_ROOT` apuntando al SDK Vulkan NeMo-Speech.cpp v0.2.0. Las pruebas de integración de `scripts` también requieren sus muestras públicas y componentes de laboratorio locales.

npm ci, npm run dev, npm test, npm run build y npm run dist:win son comandos del desarrollador. Los binarios nativos verificados están en resources/transcriptor/bin. El origen propio está en native/transcriptor-engine; usa el SDK fijado NeMo-Speech.cpp v0.2.0 para recompilarlo. No se recompila en el equipo del destinatario.

El backend anterior y sus pruebas de contratos retirados están en archive/transcriptor-legacy: excluidos del código activo, pruebas actuales y distribución. TYN-OLD no se modificó. No hay inicialización de Git ni cambios de ramas.
