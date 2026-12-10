---
name: CENIT actualizar APK
description: Compila el APK de CENIT, lo instala en el móvil autorizado y actualiza/crea el release en GitHub
---

# CENIT actualizar APK

Usa esta skill cuando el usuario pida compilar/actualizar el APK de CENIT, instalarlo en el móvil o publicar el APK en GitHub Releases.

## Contexto
- Repo: `C:\Users\anafa\Documents\Proyecto predeterminado\cenit`
- Android: `C:\Users\anafa\Documents\Proyecto predeterminado\cenit\android`
- APK generado: `android/app/build/outputs/apk/debug/app-debug.apk`
- APK temporal: `C:\Users\anafa\AppData\Local\Temp\opencode\cenit-debug.apk`
- Verificación: `C:\Users\anafa\AppData\Local\Temp\opencode\ver-apk.ps1`
- Script release v1.0.1 (actualizar asset): `C:\Users\anafa\AppData\Local\Temp\opencode\reemplazar-release-v101.ps1`
- ADB: `C:\Users\anafa\AppData\Local\Android\Sdk\platform-tools\adb.exe`
- Dispositivo permitido: `37291FDJH009QL` (único)

## Inputs necesarios
- Release destino: tag (ej. `v1.0.1`) 
- Modo: **actualizar release existente** o **crear release nuevo**
- Si se instala en móvil: por defecto **sí**
- Si hay cambio de versión: `versionName`/`versionCode` (solo cuando corresponda)

## Flujo
1. **Preparar build**
   - En `cenit/`: `npm run build`
   - `npx cap sync android`

2. **Compilar APK**
   - En `cenit/android`: `.\gradlew.bat assembleDebug`
   - Confirmar salida exitosa.

3. **Verificar APK**
   - Copiar APK a `C:\Users\anafa\AppData\Local\Temp\opencode\cenit-debug.apk`.
   - Ejecutar `ver-apk.ps1`.
   - Comprobar: `versionName`, `versionCode`, bundle JS esperado y señales relevantes.

4. **Instalar en móvil (por defecto)**
   - Comprobar dispositivo: `adb devices`.
   - Instalar solo en `37291FDJH009QL`: `adb -s 37291FDJH009QL install -r <apk>`.
   - Nunca borrar datos ni cambiar ajustes del móvil.

5. **Publicar en GitHub Release**
   - **Actualizar existente** (ej. `v1.0.1`): usar `reemplazar-release-v101.ps1` si el destino es v1.0.1; si es otro tag, adaptar el flujo con la API de GitHub usando credencial de `git credential fill` (sin exponer token).
   - **Crear nuevo**: crear tag/release (según instrucciones) y subir `cenit-debug.apk` como asset. No adivinar versión/tag.
   - Confirmar URL final del release/asset.

## Reglas
- No toques código de producto (`src/components`, `src/services`, `firebase`).
- No uses otros dispositivos ADB.
- No publiques si la verificación del APK falla.
- Si falta el tag/release destino o el modo (actualizar/crear), pregunta antes.

## Salida
Reporta:
- VersionName / versionCode
- Bundle JS incluido
- Tamaño APK
- Instalación en `37291FDJH009QL`: OK/fallo
- Release/tag actualizado o creado + URL
