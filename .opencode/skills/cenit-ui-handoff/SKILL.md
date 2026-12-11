---
name: CENIT UI — handoff de entrada y salida
description: Contrato del agente cenit-ui (pantalla, archivos, comportamiento, referencia Figma) y formato de informe con verificación y accesibilidad
---

# CENIT UI — handoff

Usa esta skill al empezar y al terminar cada tarea. El handoff es el contrato: lo que no está escrito, no se toca.

## Entrada obligatoria

| Campo | Qué debe traer | Si falta |
|---|---|---|
| **Pantalla** | Nombre exacto de la pantalla o componente y su propósito. | Para y pide que lo complete. |
| **Archivos** | Rutas exactas a crear/modificar y qué va en cada una. | Para y pide que lo complete. |
| **Comportamiento** | Interacciones, estados, datos de entrada, eventos, navegación, textos y casos vacío/carga/error. | Para y pide que lo complete. |
| **Referencia Figma** | URL con `fileKey` y `node-id`, o la frase "no hay". | Si no hay, implementa con la descripción y avísalo. |
| **Criterios de aceptación** | Lista numerada y comprobable. | Para y pide que los escriba. |
| **Restricciones** | Zonas que no se tocan y límites de alcance. | Aplica las restricciones por defecto de `cenit-ui`. |

### Plantilla de handoff

```md
## Handoff UI
- **Pantalla**: <nombre exacto y propósito>
- **Archivos**:
  - <ruta exacta> — <qué contiene>
- **Comportamiento**:
  - <interacción / estado / dato>
- **Referencia Figma**: <URL con fileKey y node-id> | no hay
- **Criterios de aceptación**:
  1. <comprobable>
- **Restricciones**:
  - No tocar `src/services/`, `firebase/`, `android/`, `App.tsx`, `main.tsx` ni Figma.
  - No ampliar alcance.
- **Verificación esperada**:
  - `npm run lint`
  - `npm run build`
  - Comparar el screenshot de Figma con la implementación.
- **Fuera de alcance**:
  - <explícito>
- **Riesgos**:
  - <si los hay>
```

## Validación antes de implementar

1. **Pantalla y archivos concretos**: no vale "haz la pantalla de inicio"; debe haber rutas.
2. **Comportamiento completo**: qué se pulsa, qué cambia, qué datos entran y qué se muestra si no hay datos.
3. **Referencia Figma**: si la URL no trae `node-id`, pide el nodo exacto.
4. **Alcance**: si los archivos caen fuera de `src/components/**`, `src/styles/**` o `src/assets/figma/**`, para y avisa.
5. **Integración**: `App.tsx` y `main.tsx` están fuera de alcance. Si la pantalla necesita wiring, indícalo como pendiente para otro handoff.
6. **Contenido existente**: si hay que modificar un archivo que ya existe y el handoff no trae su contenido ni instrucciones quirúrgicas, pide que lo adjunten o que se divida la tarea.
7. **Multi-pantalla**: un handoff = una pantalla o componente. Si trae varias, pide dividirlo.

## Reglas de implementación

- Trabaja solo los archivos listados.
- No renombres archivos ni carpetas sin permiso.
- No cambies textos, tamaños o comportamientos que no estén en el handoff.
- No añadas dependencias.
- No toques `src/styles/tokens.css`: es la fuente de tokens y viene de Figma.
- Si detectas trabajo extra, no lo hagas: anótalo en "Fuera de alcance" y repórtalo.

## Informe de salida

Devuelve siempre este formato:

```md
## Resultado UI
- **Resumen**: <qué se ha implementado>
- **Handoff recibido**:
  - Pantalla: ...
  - Archivos: ...
  - Comportamiento: ...
  - Referencia Figma: ...
- **Archivos creados/modificados**:
  - <ruta> — <qué se hizo>
- **Decisiones de diseño**:
  - Tokens usados: ...
  - Layout / responsive: ...
  - Estados implementados: ...
- **Accesibilidad AA**:
  - Semántica: ...
  - Teclado / foco: ...
  - Contraste: ...
  - Áreas táctiles: ...
  - Formularios / imágenes / modales: ...
  - Desviaciones o pendientes: ...
- **Verificación**:
  - `npm run lint`: <resultado>
  - `npm run build`: <resultado>
  - Comparación con Figma: <qué se ha revisado>
- **Pendientes / riesgos**:
  - Integración en `App.tsx` / `main.tsx`: sí/no
  - Tokens nuevos candidatos: ...
  - Dudas: ...
- **Referencia Figma**: <fileKey, nodeId, URL>
```

## Ejemplo de handoff

```md
## Handoff UI
- **Pantalla**: `HomeScreen` — inicio con saludo, clima, accesos rápidos y navegación inferior.
- **Archivos**:
  - `src/components/HomeScreen/HomeScreen.tsx` — estructura y estados.
  - `src/components/HomeScreen/HomeScreen.module.css` — layout y estilos.
  - `src/assets/figma/home-*.svg` — solo assets nuevos.
- **Comportamiento**:
  - Muestra saludo, temperatura y lugar.
  - El botón de notificaciones abre `NotificationOverlay`.
  - La navegación inferior cambia de pestaña.
  - Estados vacío, carga y error visibles.
- **Referencia Figma**: https://www.figma.com/design/<fileKey>/cenit?node-id=123-456
- **Criterios de aceptación**:
  1. La pantalla reproduce el frame de Figma a 440×956 px.
  2. Usa tokens de `src/styles/tokens.css`; no hay colores nuevos hardcodeados.
  3. Todos los controles son accesibles por teclado y tienen foco visible.
  4. `npm run lint` y `npm run build` pasan.
- **Restricciones**:
  - No tocar `src/services/`, `firebase/`, `android/`, `App.tsx` ni `main.tsx`.
  - No modificar Figma.
  - No ampliar alcance.
- **Verificación esperada**:
  - `npm run lint`
  - `npm run build`
  - Comparar screenshot de Figma con la implementación.
- **Fuera de alcance**:
  - Integración en `App.tsx` (otro handoff).
- **Riesgos**: que el nodo de Figma incluya varios frames.
```

## Antipatrones

- "Haz que se vea como Figma" sin `node-id`.
- Handoffs que mezclan varias pantallas.
- Pedir que se toque `App.tsx`, `services/` o Figma.
- Criterios subjetivos ("bonito", "moderno").
- Modificar archivos existentes sin contenido ni instrucciones.
- Arreglar cosas que no están en el handoff.
