---
name: CENIT APIs mapa y meteo
description: Patrones de CENIT para geolocalización, mapa, sol y meteo con compatibilidad web/Android y fallbacks
---

# CENIT APIs mapa y meteo

Usa esta skill cuando la tarea toque `ubicacion.ts`, `sol.ts`, `tiempo.ts`, `contexto.ts` o integraciones de mapa/geocoding/meteo.

## Mapa de servicios (estado actual)
- `src/services/ubicacion.ts`: geolocalización/permisos/coords.
- `src/services/sol.ts`: datos solares (amanecer/atardecer/posición según implementación actual).
- `src/services/tiempo.ts`: meteorología.
- `src/services/contexto.ts`: combina contexto (ubicación/sol/tiempo) para la app.
- UI de mapa vive en `src/components/MapaScreen/**` (normalmente la toca `cenit-ui`; este agente solo avisa si hace falta cableado).

## Geolocalización
- Pedir permisos de forma compatible con web y Android (Capacitor cuando aplique).
- Manejar: permiso denegado, GPS apagado, timeout, ubicación imprecisa.
- No bloquear la app si no hay ubicación; usar último valor conocido o estado sin ubicación.

## Sol / meteo
- Separar obtención de datos (servicio) de presentación (UI).
- Si falta ubicación, devolver estado "sin ubicación" en vez de llamar API inválida.
- Cachear por coordenada aproximada + ventana de tiempo razonable.
- Si el proveedor falla, conservar último dato válido si es reciente y marcar estado de error/stale.

## Mapa / geocoding / lugares
- No asumir que existe `mapa.ts`; confirmar archivo real antes de editar.
- Geocoding/lugares: normalizar resultado a un tipo interno mínimo (nombre, lat, lon, fuente).
- Si el proveedor de búsqueda falla, permitir seguir con coordenadas manuales/actuales cuando exista ese flujo.
- Respetar rate-limit del proveedor; debounce en búsquedas si el handoff incluye UI.

## Compatibilidad y seguridad
- Web y Android: comprobar diferencias de permisos, CORS/fetch y disponibilidad de APIs.
- No exponer claves en cliente si el proveedor exige proxy/backend; en ese caso bloquear y pedir definición.
- No tocar Firebase salvo necesidad clara.

## Pruebas mínimas a reportar
- Con ubicación permitida: datos cargan.
- Permiso denegado/timeout: app sigue usable, estado claro.
- API meteo/sol caída: fallback visible, sin crash.
- Sin red: no rompe flujo; usa caché/último dato si existe.
- Web y Android: revisar diferencias de permisos/red.