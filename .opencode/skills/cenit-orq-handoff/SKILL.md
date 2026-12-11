---
name: CENIT orquestador — handoff
description: Plantilla canónica del handoff de CENIT (petición, criterios de aceptación, restricciones, archivos y verificación)
---

# CENIT orquestador — handoff

Usa esta skill para redactar el contrato que recibe el agente ejecutor. El handoff es la única fuente de verdad de la tarea.

## Principios

- **Verificable:** cada criterio de aceptación se puede comprobar sin ambigüedad.
- **Acotado:** el alcance está escrito; lo que no aparece, no se toca.
- **Explícito:** las restricciones y los "no tocar" no se sobreentienden.
- **Completo:** incluye contexto, archivos probables y verificación esperada.
- **Sin ejecución:** el orquestador escribe el handoff, no lo implementa.

## Plantilla

```md
## Handoff
- **Agente destino**:
- **Nivel**:
- **Petición**: <qué hay que hacer, en una frase>
- **Contexto**: <por qué y qué se ha investigado>
- **Criterios de aceptación**:
  1. <comprobable>
  2. <comprobable>
- **Restricciones**:
  - <archivos que no tocar>
  - <comportamiento que no cambiar>
  - <sin ampliar alcance>
- **Archivos / zonas probables**:
  - <ruta>
- **Verificación esperada**:
  - <comando o comprobación>
- **Fuera de alcance**:
  - <explícito>
- **Riesgos**:
  - <si los hay>
```

## Reglas por campo

- **Agente destino:** un solo agente por handoff. Si hay varios, parte la tarea.
- **Petición:** una frase, en imperativo, sin mezclar objetivos.
- **Contexto:** solo lo necesario para entender; cita archivos concretos.
- **Criterios:** numerados, observables y comprobables. Evita "que quede bien".
- **Restricciones:** incluye siempre "no ampliar alcance" y los archivos que no se deben tocar.
- **Archivos probables:** rutas reales del repo; si no estás seguro, marca "por confirmar".
- **Verificación:** comandos que el ejecutor debe ejecutar y reportar (`npm run lint`, `npm run build`, etc.).
- **Fuera de alcance:** lo que se ha detectado pero no entra en esta tarea.
- **Riesgos:** datos existentes, permisos, compatibilidad, dependencias.
- **Destino `cenit-ui`:** añade siempre **Pantalla**, **Archivos**, **Comportamiento** y **Referencia Figma** (o "no hay"). `cenit-ui` no lee código: incluye en el handoff la estructura y el contenido necesario; si hay que modificar un archivo existente, adjunta su contenido actual o parte la tarea.

## Ejemplo: UI

```md
## Handoff
- Agente destino: cenit-ui
- Nivel: 2
- Pantalla: `HomeScreen` — inicio con saludo, clima, accesos rápidos y navegación inferior.
- Archivos:
  - `src/components/HomeScreen/HomeScreen.tsx` — estructura y estados.
  - `src/components/HomeScreen/HomeScreen.module.css` — layout y estilos.
  - `src/assets/figma/home-*.svg` — solo assets nuevos.
- Comportamiento:
  - Muestra saludo, temperatura y lugar.
  - El botón de notificaciones abre `NotificationOverlay`.
  - La navegación inferior cambia de pestaña.
  - Estados vacío, carga y error visibles.
- Referencia Figma: https://www.figma.com/design/<fileKey>/cenit?node-id=123-456
- Criterios de aceptación:
  1. La pantalla reproduce el frame de Figma a 440×956 px.
  2. Usa tokens de `src/styles/tokens.css`; no hay colores nuevos hardcodeados.
  3. Todos los controles son accesibles por teclado y tienen foco visible.
  4. `npm run lint` y `npm run build` pasan.
- Restricciones:
  - No tocar `src/services/`, `firebase/`, `android/`, `App.tsx` ni `main.tsx`.
  - No modificar Figma.
  - No ampliar alcance.
- Verificación esperada:
  - `npm run lint`
  - `npm run build`
  - Comparar el screenshot de Figma con la implementación.
- Fuera de alcance:
  - Integración en `App.tsx` (otro handoff).
- Riesgos: que el nodo de Figma incluya varios frames.
```

## Ejemplo: release

```md
## Handoff
- Agente destino: cenit-github-apk
- Nivel: 2
- Petición: Compilar el APK, instalarlo en el móvil y actualizar el release v1.0.1.
- Contexto: Los cambios de UI ya están validados en local.
- Criterios de aceptación:
  1. `npm run build` termina sin errores.
  2. El APK compilado tiene `versionName 1.0.1` y `versionCode 2`.
  3. Se instala en el dispositivo 37291FDJH009QL conservando datos.
  4. El asset del release v1.0.1 queda actualizado.
- Restricciones:
  - No cambiar `versionName` ni `versionCode`.
  - No tocar código de `src/` ni `firebase/`.
  - No ampliar alcance.
- Archivos / zonas probables:
  - `android/app/build/outputs/apk/debug/app-debug.apk`
- Verificación esperada:
  - `npm run build`
  - `npx cap sync android`
  - `.\gradlew.bat assembleDebug`
  - `adb -s 37291FDJH009QL install -r <apk>`
- Fuera de alcance:
  - Crear un release nuevo.
- Riesgos: que el dispositivo no esté conectado.
```

## Antipatrones

- Criterios subjetivos.
- Handoffs que mezclan UI, datos y release.
- "Arregla lo que veas" o "haz lo que sea necesario".
- Restricciones implícitas.
- Pedir al ejecutor que decida el alcance.
