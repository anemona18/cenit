---
name: CENIT orquestador — mapa del proyecto
description: Mapa del proyecto CENIT y enrutado de archivos por zona (UI, servicios, Firebase, Android y release)
---

# CENIT orquestador — mapa del proyecto

Usa esta skill para saber qué zonas y archivos están implicados en una tarea, y para decidir qué agente debe tocarlos.

## Stack

- **Frontend:** React 19 + TypeScript + Vite 8.
- **Estilos:** CSS Modules por componente + tokens globales.
- **App móvil:** Capacitor 8 + proyecto Android nativo.
- **Backend:** Firebase 12 (Auth, Firestore, Storage, Hosting).
- **Mapas:** Leaflet.
- **Lint:** oxlint.
- **Build web:** `tsc -b && vite build`.

## Mapa de directorios

| Zona | Contenido | Agente natural |
|---|---|---|
| `src/components/<Pantalla>/` | Pantalla `.tsx` + `.module.css` | `cenit-ui` |
| `src/components/Button`, `Toggle`, `BottomNav`, `ShareRow`, `NotificationOverlay`, `IconoEditar` | Componentes compartidos | `cenit-ui` |
| `src/styles/tokens.css`, `src/styles/global.css` | Tokens (solo lectura) y estilos globales | `cenit-ui` (`global.css` con handoff; `tokens.css` no se edita) |
| `src/assets/figma/` | Iconos, fondos e imágenes exportadas de Figma | `cenit-ui` |
| `src/services/` (datos/sync: guardado, nube, amigos, perfil, auth/cuenta, avisos, notificaciones, carpetas, usuario) | Lógica de datos y sincronización | `cenit-datos-exec` |
| `src/services/ubicacion.ts`, `src/services/sol.ts`, `src/services/tiempo.ts`, `src/services/contexto.ts` | Integraciones externas (geo/mapa/meteo/sol) | `cenit-apis-exec` |
| `firebase/firestore.rules`, `firebase/storage.rules` | Reglas de seguridad | `cenit-datos-exec` (cambio acotado); si es de mayor alcance, avisar (sin agente dedicado) |
| `firebase.json` | Hosting, rewrites y cabeceras | Sin agente dedicado por ahora (avisar al usuario) |
| `android/` | Proyecto Android de Capacitor | Sin agente dedicado por ahora (avisar al usuario) |
| `android/app/build.gradle` | `applicationId`, `versionCode`, `versionName` | Sin agente dedicado por ahora (avisar al usuario) |
| `capacitor.config.ts` | `appId`, `appName`, plugins y navegación | Sin agente dedicado por ahora (avisar al usuario) |
| `scripts/` | Scripts de utilidades (p. ej. `generar-icono.mjs`) | Sin agente dedicado por ahora (avisar al usuario) |
| `public/` | Assets estáticos servidos por Vite | `cenit-ui` solo con handoff explícito |
| `dist/` | Build de producción (generado) | No editar a mano |
| `src/App.tsx`, `src/main.tsx` | Integración, rutas y arranque | Fuera de `cenit-ui`; handoff específico |
| `src/App.module.css` | Estilos del shell de la app | `cenit-ui` |
| `index.html`, `vite.config.ts`, `tsconfig*.json` | Configuración del frontend | Fuera de `cenit-ui`; handoff específico |
| `.opencode/agents/` | Definiciones de agentes | `cenit-orquestador` (catálogo) |
| `.opencode/skills/` | Skills del proyecto | Agente dueño de la skill |

### Servicios existentes

`src/services/`: `auth.ts`, `amigos.ts`, `avisos.ts`, `carpetas.ts`, `contexto.ts`, `cuenta.ts`, `guardado.ts`, `notificaciones.ts`, `nube.ts`, `perfil.ts`, `sol.ts`, `tiempo.ts`, `ubicacion.ts`, `usuario.ts`.

## Comandos de referencia

```powershell
# Desarrollo web
npm run dev

# Build web (TypeScript + Vite)
npm run build

# Lint
npm run lint

# Sincronizar la build web con Android
npx cap sync android

# Compilar APK debug (desde android/)
.\gradlew.bat assembleDebug
```

- APK generado: `android/app/build/outputs/apk/debug/app-debug.apk`.
- Paquete Android: `com.anafernandez.cenit`.
- El build web sale a `dist/`, que es lo que publica Firebase Hosting y copia Capacitor.

## Heurísticas de enrutado

- Si el cambio se ve en pantalla → `cenit-ui` (componente, CSS, assets).
- Si el cambio es Figma→código, el handoff debe traer el `node-id` exacto y los assets necesarios.
- Si el cambio es de datos/sync, autenticación, guardado local, nube, amigos o reglas Firebase acotadas → `cenit-datos-exec`.
- Si el cambio es una integración API externa (mapa, geolocalización, geocoding/lugares, sol, meteo), caché/rate-limit o fallback de API → `cenit-apis-exec`.
- Si el cambio es una regla/índice/config de Firebase de mayor alcance sin agente dedicado → parar y avisar al usuario (no inventar agente).
- Si el cambio es nativo Android/Capacitor (permisos, icono, splash, versión, manifest) sin agente dedicado → parar y avisar al usuario.
- Si el cambio es commit, push, build del APK, instalación, release o deploy web Firebase Hosting → `cenit-github-apk`.
- Si una tarea mezcla UI + servicios, se parte en dos handoffs: primero el contrato de datos/API, después la UI.
- Si una tarea mezcla reglas de Firebase + servicios, primero las reglas, después el servicio.
- El release/deploy web siempre va al final, cuando el resto está validado.

## Convenciones que el orquestador debe recordar

- Cada pantalla vive en su carpeta con su CSS Module; no se meten estilos sueltos en `global.css` salvo tokens o base.
- Los textos de UI están en español.
- Los assets de Figma ya están exportados en `src/assets/figma/`; no se inventan rutas.
- Los secretos no se leen ni se copian. Si una tarea los necesita, se para y se pregunta.
- `dist/` y `android/app/build/` son artefactos: no se editan a mano.
- `cenit-ui` no lee código: su handoff debe traer pantalla, archivos, comportamiento y referencia Figma. El orquestador investiga el contexto con `explore` y lo incluye.
- `cenit-ui` no toca `src/services/`, `firebase/`, `android/`, `App.tsx`, `main.tsx`, `tokens.css` ni Figma.
- Si una tarea necesita integrar la pantalla en `App.tsx`/`main.tsx`, se parte en otro handoff.

## Mantenimiento

Actualiza este mapa cuando:
- se cree un agente nuevo en `.opencode/agents/`;
- se añada una zona nueva al proyecto;
- cambien los comandos de build o release.
