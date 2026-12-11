---
name: CENIT datos sync
description: Flujo seguro para cambios de guardado local y sincronización Firebase en CENIT
---

# CENIT datos sync

Usa esta skill cuando la tarea toque `guardado.ts`, `nube.ts`, sincronización o reglas Firebase.

## Flujo seguro
1. Identifica si el dato es:
   - toma propia
   - copia/referencia de foto de amigo
   - perfil/amistad/publicación
2. Revisa lectura local, escritura local, subida nube, bajada nube y borrado.
3. Mantén compatibilidad con datos existentes (campos opcionales, valores antiguos).
4. No borres datos reales del usuario; ante duda, conserva referencia.

## Reglas de sync
- Propias: se guardan localmente y se sincronizan con la nube de la cuenta.
- Copias de amigo: se sincronizan como referencia; no se sube archivo propio.
- Al sincronizar copia de amigo, comprobar publicación original:
  - existe y compartida => mantener/actualizar referencia
  - no existe o no compartida => eliminar copia guardada local/nube-referencia
- Evitar duplicados: misma `origenCompartidaId` no debe guardarse dos veces.

## Firebase
- Cambios en reglas: mínimos, explícitos y alineados con aislamiento por uid.
- No abrir permisos de más.
- Si se toca Firestore/Storage rules, indicar riesgo y prueba manual.

## Pruebas mínimas a reportar
- Web: guardar foto de amigo (no debe fallar por CORS).
- Android: guardar foto de amigo y verla sin conexión si aplica.
- Abrir copia guardada: autor original, solo lectura.
- Borrar/quitar compartición original: copia desaparece al sincronizar.
- Toma propia: sigue editable y sincroniza normal.