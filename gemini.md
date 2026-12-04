# Contexto de trabajo de TYN

Actualizado: 2026-10-29. Leer [estado](docs/status.md), [arquitectura](docs/architecture.md) y [requisitos del Transcriptor](src/modules/transcriptor/README.md).

- TYN es plataforma modular de herramientas; Transcriptor es la primera.
- Ignorar TYN-OLD. Scripts/Transcriptor es referencia antigua, no dependencia del producto.
- Mantener descargas/modelos en la app y ejecutables en la distribución; ningún comando para el destinatario.
- Reconocimiento Nemotron 3.5 Q8_0/NeMo-Speech.cpp v0.2.0/Vulkan. Elección cerrada: no volver a comparar motores sin necesidad demostrada.
- Traducción local opcional OPUS-MT español ↔ inglés/Transformers.js 4.3.2/DirectML. No presentar sus pesos antiguos como nuevos. Sin API de pago, diccionario ni nube automática.
- Equipo de referencia: Ryzen 5 5600X, 16 GB RAM, GTX 1660 Super 6 GB. La inferencia GPU se ha probado; no prometer recursos o exactitud del 99 %.
- Electron 45.1 y SQLite 13 Node-API. Respetar los límites de plataforma/herramientas.
- Código anterior y pruebas de contratos retirados en archive/transcriptor-legacy: no compilar, ejecutar ni distribuir.
- No inicializar Git, crear commits ni cambiar ramas sin autorización explícita.
- Conservar tyn-v2.db y distinguir pruebas reales de dobles; no inventar validación de otra PC.
