# Contrato de módulos internos

Actualizado: 2026-10-29. Implementado en src/platform/contracts/module.ts y ModuleHost.

src/app registra las herramientas distribuidas. Cada registro aporta manifest, canales invoke/message permitidos y una función load(context). context contiene dataRoot y broadcast. La implementación devuelve handlers, mensajes opcionales y dispose(). El host impide canales no declarados, comparte activaciones concurrentes y cierra los módulos al salir.

El catálogo se carga sin importar backends. El renderer registra vistas y overlay mediante lazy imports. Navegar no cancela la sesión. No hay marketplace, instalación de código de terceros ni SDK público.

ComponentManager pertenece a plataforma y recibe definiciones de cada herramienta: identidad, nombre, licencia y archivos con URL HTTPS, bytes y SHA-256. Administra descarga/reanudación, verificación, cancelación y eliminación. Los modelos concretos pertenecen al módulo que los utiliza.

Captura, sesiones, configuración, modelos, traducción y esquemas SQLite pertenecen a Transcriptor. No hay un motor global de audio/IA. Las futuras herramientas solo comparten infraestructura cuando exista una necesidad real.

La especificación canónica de cada herramienta vive junto a su código. docs/modules contiene entradas de catálogo o propuestas. Media Converter, OCR Inspector y System Automations siguen siendo propuestas independientes.
