---
name: CENIT commit y push
description: Hace commit y/o push seguro en el repo CENIT (main/origin) incluyendo solo los archivos indicados
---

# CENIT commit y push

Usa esta skill cuando el usuario pida commit, push o ambos en el repo de CENIT.

## Repo
- Ruta: `C:\Users\anafa\Documents\Proyecto predeterminado\cenit`
- Remoto: `origin` (`https://github.com/anemona18/cenit.git`)
- Rama: `main`

## Flujo
1. **Inspeccionar**
   - Ejecuta `git status` y `git diff --stat`.
   - Si el usuario pidió “solo cambios de esta tarea”, confirma qué archivos entran.
   - No incluyas secretos (`.env`, credenciales, tokens, keystores).

2. **Actualizar referencia remota**
   - Ejecuta `git fetch origin`.
   - Comprueba si `main` está por delante/detrás/divergida respecto a `origin/main`.
   - Si diverge o hay conflicto potencial, para y avisa (no fuerces).

3. **Stage selectivo**
   - Añade solo los archivos indicados: `git add <archivos...>`
   - Verifica con `git diff --staged --stat`.

4. **Commit** (si se pidió)
   - Usa mensaje claro (preferir español, coherente con el repo).
   - No mezcles archivos no relacionados.

5. **Push** (solo si se pidió)
   - `git push origin main`
   - Verifica con `git status -sb` y/o `git log --oneline -1`.

## Salida
Reporta:
- Archivos incluidos
- Hash y mensaje del commit (si hubo)
- Si se hizo push
- Qué quedó sin commitear (si hay algo)
