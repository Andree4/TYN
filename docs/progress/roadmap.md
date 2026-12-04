# Continuación y aceptación

Actualizado: 2026-10-29.

## Implementado y comprobado

- Separación modular, catálogo sin inferencia y activación del backend bajo demanda.
- Motor elegido integrado: Nemotron 3.5/Vulkan, con pruebas reales en español/inglés.
- Captura por dispositivo/sistema/proceso; aislamiento ensayado con dos procesos de audio.
- Traducción local DirectML español ↔ inglés, con prueba real en ambos sentidos.
- Preparación de modelos desde UI con integridad y recuperación de descargas.
- Subtítulos flotantes, registro acumulativo y archivos, con configuración compartida.
- Historial/exportación con políticas por sesión y prueba completa de archivo traducido.
- Electron/SQLite actualizados y backend anterior fuera del producto.

## Aceptación restante

1. Repetir preparación y uso sin conexión en otra PC limpia con GPU/Windows compatibles; verificar permisos y driver desde el enlace de la app.
2. Sesiones prolongadas con otras aplicaciones abiertas; medir recursos conjuntos y recuperación frente a suspensión, cambios de salida o desconexiones.
3. Ampliar corpus de español/inglés, ruido y acentos; medir calidad y latencia de voz real, sin prometer 99 % de exactitud o disponibilidad.
4. Ensayar archivos de horas, discos llenos y redes interrumpidas en condiciones reales, además de las pruebas de contratos.
5. Validar cada idioma adicional antes de considerarlo soportado con la misma garantía que español/inglés.

Dos entradas simultáneas están implementadas. Diarización, grabación de audio y traducción a más idiomas requieren una especificación aparte. No bloquear la primera herramienta implementando OCR, conversor o automatizaciones.

La entrega registra por separado pruebas automatizadas, audio real, recursos empaquetados e instalación limpia. No se marca una aceptación de equipo limpio sin ejecutarla.
