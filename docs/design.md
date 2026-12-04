# Diseño e interacción

Estado: interacción implementada y guía para ampliaciones. Fecha: 2026-10-29.

## Base visual

Fondos oscuros monocromáticos, acento menta solo en acciones y estados. Sin degradados entre colores ni bordes unilaterales. Catálogo sin sidebar; navegación lateral dentro de cada módulo. Fuente de tokens implementados: [obsidian.css](../src/platform/renderer/styles/obsidian.css); no mantener otra paleta divergente.

Texto legible/seleccionable, foco visible, controles etiquetados y estados con texto además de color. Las fuentes declaradas en CSS no equivalen a fuentes empaquetadas. Evitar badges de implementación como sustituto de información útil.

## Catálogo y preparación

Disponibilidad real de herramientas. Transcriptor sin componentes abre: detección → recomendación → tamaño/propósito de descarga → instalación/verificación → prueba de audio → listo.

Cancelar, reintentar y reparar desde la app. Informar falta de espacio, desconexión o incompatibilidad. Una descarga corrupta no está preparada. El usuario no necesita conocer runtimes.

## Tres elecciones independientes

1. Reconocer: fuente e idioma de audio.
2. Traducir: activar y elegir destino.
3. Mostrar, guardar y exportar: original, traducción o ambos.

Por petición del usuario, elegir «Solo original» desactiva la traducción y libera su worker sin detener la captura; la política de historial elegida se conserva, y solo se guardan traducciones cuando existen. El historial previo conserva sus traducciones. Explicar cambios que requieran reiniciar captura; cambiar de pestaña no altera la sesión.

## Variantes

Overlay transparente, zona de arrastre, tamaño de texto, fondo/contraste, opacidad, redimensionado y bloqueo recuperable desde atajo/ventana principal. No prometer overlay sobre toda pantalla completa exclusiva sin pruebas.

Registro en párrafos legibles con original/traducción alineados y una marca de tiempo al comenzar cada párrafo. Seguimiento automático opcional para leer sin perder nuevo contenido.

## Estados

Preparando, escuchando, procesando, deteniendo, detenido y error según corresponda. No indicar escucha hasta confirmar captura y motor.

Errores accionables; ningún éxito aparente por una falla silenciada. Exportación se anuncia guardada después de escritura satisfactoria y respeta cancelación.


Historial por fecha con filtros desde/hasta y páginas de 20 sesiones; la búsqueda se aplica en SQLite antes de paginar. Lectura con botón de cierre y Escape. Configuración condicional y desplazamiento dentro del área del módulo. Vista previa bilingüe incluso antes de escuchar. Colores por idioma, tipografía, alineación, contorno, fondo, opacidad y tamaño del overlay configurables.

## Ajustes 2.2

La rueda dentada del título abre preferencias generales de TYN, independientes de módulos: claro/oscuro/sistema, escala, densidad y movimiento reducido. Preferencias locales persistentes. El overlay conserva sus colores propios y tamaño de texto.

Modelos y rendimiento es una sección visible del módulo con acceso desde cada inspector; Preparación solo descarga/verifica/elimina. Perfiles separados para directo y archivos. El subtítulo reserva la barra de controles al reducir altura: el contenido puede desplazarse dentro del espacio restante.


En directo, idioma, traducción/destino y micrófono pertenecen a controles rápidos, visibles fuera del desplegable de dispositivos. Las entradas tienen estado independiente, detección, reconexión y pausa. Los cambios se aplican a nuevos fragmentos sin reescribir resultados anteriores. Se distingue configuración solicitada de captura confirmada: el cambio de modelo requiere pausa confirmada. Solo contexto ASR e historial requieren finalizar la sesión. Continuo lleva la etiqueta experimental; no se presentan porcentajes de confianza inexistentes.
