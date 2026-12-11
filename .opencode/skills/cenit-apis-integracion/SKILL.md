---
name: CENIT APIs integración
description: Patrón seguro para integrar APIs externas en CENIT (contrato, claves/env, estados, caché/rate-limit y fallback)
---

# CENIT APIs integración

Usa esta skill cuando la tarea toque una API externa (HTTP, SDK, geocoding, meteo, mapas).

## Contrato primero
- Confirmar en el handoff: endpoint/servicio, método, params, headers, forma de respuesta, errores esperados.
- No inventar campos. Mapear solo los campos necesarios.
- Tipar la respuesta mínima que usa CENIT; tolerar campos ausentes.

## Claves y configuración
- Nunca hardcodear claves, tokens o secretos.
- Usar variables de entorno/configuración existente del proyecto.
- Si falta una clave/config, no inventar: reportar "bloqueado: falta definición/config X".
- No registrar secretos en logs.

## Estados y UX técnica
- Exponer estados claros: `loading`, `ok`, `error`, `empty`/sin datos según aplique.
- Errores deben ser capturables por la UI (mensaje/código estable, no stack crudo).
- Timeout/abort cuando la plataforma lo permita; evitar llamadas colgadas.

## Caché y rate-limit básico
- Reusar resultado reciente si el dato no cambia (ej. misma coordenada/ventana de tiempo).
- Evitar reintentos en bucle; backoff simple o un solo reintento seguro si el handoff lo pide.
- No hacer polling agresivo.

## Fallback / degradación elegante
- Si la API falla: mantener flujo principal funcionando con datos locales/parciales.
- No lanzar errores no manejados que rompan pantalla.
- Devolver valor seguro (`null`/estado error) y dejar que la UI decida.
- No borrar datos existentes por una respuesta vacía o fallida.

## Checklist antes de cerrar
- ¿Falla la API y la app sigue usable? Debe ser SÍ.
- ¿Hay clave/token en código? Debe ser NO.
- ¿Se manejan carga/error/sin datos? Debe ser SÍ.
- ¿Se evita llamada repetida innecesaria? Debe ser SÍ cuando aplique.