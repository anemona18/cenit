---
name: CENIT deploy web
description: Compila y despliega la web de CENIT en Firebase Hosting (cenit-a95e4) y verifica el bundle publicado
---

# CENIT deploy web

Usa esta skill cuando el usuario pida desplegar/publicar la web de CENIT.

## Contexto
- Repo: `C:\Users\anafa\Documents\Proyecto predeterminado\cenit`
- Proyecto Firebase Hosting: `cenit-a95e4`
- URL: `https://cenit-a95e4.web.app`
- Config: `cenit/firebase.json` (public: dist)

## Flujo
1. Confirmar que el proyecto es `cenit-a95e4` y revisar `git status` si es relevante.
2. Ejecutar en `cenit/`: `npm run build`.
3. Verificar build OK y localizar bundle `dist/assets/index-*.js`.
4. Ejecutar en `cenit/`: `firebase deploy --only hosting --project cenit-a95e4`.
5. Confirmar salida OK del deploy y URL final.

## Reglas
- No uses otro proyecto Firebase.
- No hagas commit/push/APK/ADB salvo que se pida.
- No edites código de producto.
- Si el build o deploy falla, reporta el error y no des por publicado.

## Salida
- URL publicada
- Bundle desplegado
- Resultado del deploy
- Pendientes/riesgos