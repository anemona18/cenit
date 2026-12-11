---
name: CENIT datos ownership
description: Reglas para distinguir fotos propias y copias de amigos en CENIT (solo lectura, no mezcla, no subida propia)
---

# CENIT datos ownership

Usa esta skill cuando la tarea toque guardado, detalle, sync o compartición de fotos.

## Regla principal
- `origenCompartidaId` (o referencia de origen equivalente) = copia de foto de amigo.
- Copia de amigo != foto propia.

## Comportamiento obligatorio
- Nunca subir una copia de amigo a la nube/carpeta propia como si fuera del usuario.
- Nunca mezclar copias de amigos con tomas propias en perfil/calendario/mapa propio.
- "Tomas guardadas" muestra solo fotos guardadas voluntariamente (`guardado === true` o copia guardada de amigo).
- Una copia guardada de amigo se abre en solo lectura, con autor original visible.
- El autor original no se sustituye por el usuario actual.
- Acciones prohibidas en copia de amigo: editar, cambiar lugar/reflexión propia, publicar como propia, borrar la publicación original.

## Web/Android
- Web: evitar descargar imagen remota de Firebase Storage con fetch si falla por CORS; guardar referencia.
- Android: puede conservar copia local, pero sigue siendo referencia ajena.
- La vista debe poder usar archivo local cuando exista, pero sin cambiar ownership.

## Checklist antes de cerrar
- ¿Una copia de amigo puede acabar en `subirToma`? Debe ser NO.
- ¿Se abre por la ruta de detalle propia? Debe ser NO.
- ¿El nombre/foto del autor viene del original? Debe ser SÍ.
- ¿Desaparece si el original se borra/deja de compartirse? Debe ser SÍ.