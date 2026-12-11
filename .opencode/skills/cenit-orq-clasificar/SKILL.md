---
name: CENIT orquestador — clasificar tarea
description: Clasifica una tarea CENIT por tipo, riesgo y agente destino, y decide si hay que partirla en varios handoffs
---

# CENIT orquestador — clasificar tarea

Usa esta skill después de cerrar los requisitos y antes de escribir el handoff.

## Taxonomía

| Tipo | Señales | Agente destino |
|---|---|---|
| **UI / UX** | Pantallas, componentes, estilos, Figma, accesibilidad AA, textos, iconos, responsive | `cenit-ui` |
| **Datos / sync** | `src/services` (guardado, nube, amigos, perfil, auth/cuenta, avisos), Firestore/Storage, reglas Firebase acotadas al cambio de datos | `cenit-datos-exec` |
| **APIs externas / integraciones** | Geolocalización, mapa, geocoding/lugares, meteo, sol, endpoints externos, caché/rate-limit/fallback de API | `cenit-apis-exec` |
| **Firebase (infra mayor alcance)** | Reglas/índices/hosting/config Firebase de gran alcance no acotadas a un cambio de datos concreto | Sin agente dedicado (avisar; si es acotado, usar `cenit-datos-exec`) |
| **Android / nativo** | `android/`, Capacitor, permisos, manifest, icono, splash, versión | Sin agente dedicado por ahora (avisar al usuario) |
| **Release / repo / deploy web** | Commit, push, build APK, ADB, GitHub Release, deploy web Firebase Hosting | `cenit-github-apk` |
| **Mixta** | Toca dos o más dominios | Varios handoffs |
| **Investigación** | Solo hay que entender algo, sin cambiar código | `explore` + respuesta del orquestador |

## Niveles de riesgo

- **Bajo:** 1–2 archivos, sin datos persistidos, sin permisos, reversible.
- **Medio:** 3–5 archivos, afecta a un servicio o a una pantalla completa, o cambia comportamiento existente.
- **Alto:** reglas de Firebase, autenticación, migración de datos, permisos nativos, release, o cambios que afectan a usuarios reales.

El riesgo alto no bloquea la tarea, pero exige criterios de aceptación más estrictos y validación explícita.

## Catálogo abierto de agentes

| Agente | Estado | Dominio |
|---|---|---|
| `cenit-github-apk` | Existe | Git, APK, release y deploy web Firebase Hosting |
| `cenit-ui` | Existe | Componentes, estilos, assets, Figma→código y accesibilidad AA |
| `cenit-datos-exec` | Existe | Datos/sync, `src/services/**`, reglas Firebase acotadas al cambio |
| `cenit-apis-exec` | Existe | Integraciones API externas (mapa/geo/sol/meteo), fallback/caché/estados |

No hay agentes pendientes por ahora. Si aparece una necesidad nueva (p. ej. Android/nativo o Firebase de mayor alcance), se crea el agente y se actualiza este catálogo.

`cenit-ui` no lee código ni toca `src/services/`, `firebase/` ni `android/`. Su handoff debe incluir siempre pantalla, archivos, comportamiento y referencia Figma (si hay). Si la integración requiere `App.tsx` o `main.tsx`, pártela en otro handoff.
`cenit-datos-exec` no toca `src/components/**` ni `android/**`. `cenit-apis-exec` no toca `src/components/**`, `android/**` ni `firebase/**`.

Si el agente destino no existe, escribe `AGENTE PENDIENTE` en la clasificación y entrega igualmente el handoff. No inventes agentes ni los des por creados.

## Reglas para partir el trabajo

Parte en varios handoffs si:

- La tarea toca más de un dominio.
- Hay más de ~5 archivos o más de una pantalla.
- Hay una dependencia clara: primero datos, luego UI; primero reglas, luego servicios; primero implementación, luego release.
- El resultado de una parte condiciona los criterios de la siguiente.

Orden recomendado:

1. **Datos / sync** (`cenit-datos-exec`) o **APIs externas** (`cenit-apis-exec`) según el contrato (incluye reglas Firebase acotadas si aplica).
2. **UI** (consumo del contrato).
3. **Release / deploy web** (`cenit-github-apk`) al final, cuando el resto está validado.

Si aparece trabajo Android/nativo o Firebase de mayor alcance sin agente dedicado, parar y avisar al usuario antes de planificar ejecución.

Cada handoff debe poder validarse por separado.

## Formato de salida

```md
## Clasificación
- **Tipo**:
- **Dominio(s)**:
- **Alcance**:
- **Riesgo**: bajo / medio / alto — motivo
- **Agente(s) destino**:
- **¿Partir?**: sí/no
- **Orden de handoffs** (si aplica):
  1. ...
  2. ...
```

## Ejemplos

- "Cambiar el color del botón de guardar" → UI, riesgo bajo, `cenit-ui`.
- "Añadir un campo nuevo al perfil y mostrarlo" → mixto: servicios (modelo/guardado) + UI (pantalla), dos handoffs.
- "Cambiar quién puede leer las fotos" → Firebase, riesgo alto, `cenit-firebase`.
- "Actualizar la versión y publicar el APK" → Android + release, dos handoffs.
- "Investigar por qué no carga el mapa" → investigación, `explore`, sin handoff.
