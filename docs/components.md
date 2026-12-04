# Componentes de interfaz

Actualizado: 2026-10-29.

La plataforma conserva controles genéricos y el shell en src/platform/renderer. Transcriptor posee sus controles en src/modules/transcriptor/renderer.

- PreparationPanel: estado real de GPU, componentes, tamaño/licencia, progreso y recuperación de descargas.
- ConfigurationPanel: fuentes con nombre de micrófono, idioma, traducción GPU/CPU, recomendación de recursos, contenido mostrado y guardado; controles condicionales.
- TranscriptPanel: párrafos alineados, parciales reemplazables, texto seleccionable y una zona de desplazamiento.
- TranscriptorView: navegación y coordinación de acciones de las variantes, archivos e historial.
- SubtitleBlock y SubtitleStylePanel: preview bilingüe compartida, colores, fuente, peso, contorno, fondo y tamaño del overlay.
- GhostOverlayView: ventana transparente suscrita a la sesión; controles de movimiento/bloqueo y tamaño/fondo configurables.
- GeneralSettings (plataforma): apariencia clara/oscura/Windows, escala, densidad y animaciones, persistentes en el perfil local.
- ModelSettingsPanel (módulo): reconocimiento, traducción, GPU/CPU, variantes instaladas y perfiles separados de directo/archivos.

Abrir overlay no inicia captura. El indicador Escuchando depende de la confirmación nativa. Las acciones fallidas muestran errores; no simulan éxito en navegador.

Ver [diseño](design.md) y [requisitos del módulo](../src/modules/transcriptor/README.md).

Controles de sesión dinámica: LiveControlsPanel agrupa idioma, traducción/destino, micrófono, pausa, reconexión y estados por entrada. ConfigurationPanel mantiene detalles de dispositivos y política de guardado. ModelSettingsPanel permite cambiar traductor con pausa confirmada; los perfiles ASR permanecen previos a iniciar. LiveSession, LiveLanguageTracker y TranslationWorkQueue separan captura/control, evidencia de idioma y ciclo de vida del traductor.
