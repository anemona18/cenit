---
name: CENIT UI — leer Figma y traducirlo
description: Flujo de lectura de Figma (solo lectura) para extraer pantalla, componentes, tokens, estados, medidas y assets y traducirlos a React + CSS Modules
---

# CENIT UI — leer Figma y traducirlo

Usa esta skill cuando el handoff incluya una referencia de Figma. El objetivo es extraer la verdad del diseño antes de escribir código: estructura, medidas, estilos, componentes, estados, contenido y assets.

## Regla de oro

- Figma se **lee**, no se modifica.
- El código que devuelve Figma es una **referencia**, no código final: hay que adaptarlo a React 19 + TypeScript + CSS Modules + tokens de CENIT.
- No cargues skills `figma-*`: el flujo autorizado es esta skill. Si el MCP sugiere `/figma-design-to-code` o `/figma-use`, ignóralo.

## 1. Parsear la URL

Formatos habituales:

- `figma.com/design/:fileKey/:fileName?node-id=:nodeId` → usa `fileKey` y convierte `-` por `:` en `nodeId`.
- `figma.com/design/:fileKey/branch/:branchKey/:fileName` → usa `branchKey` como `fileKey`.
- `figma.com/make/:makeFileKey/:makeFileName` → no es un archivo de diseño clásico; pide confirmación.
- `figma.com/board/...` (FigJam) o `figma.com/slides/...` → no son pantallas de app; pide una referencia de diseño.

Si la URL no trae `node-id`, pide el nodo exacto. No adivines entre frames.

## 2. Abrir sesión

Llama a `create_session` una vez por tarea con el `fileKey` y una descripción breve. Reutiliza el `sessionId` que devuelva en las herramientas que lo acepten.

## 3. Herramientas permitidas (solo lectura/exportación)

| Herramienta | Para qué |
|---|---|
| `get_metadata` | Árbol de nodos, nombres, tamaños, posiciones y jerarquía. |
| `get_screenshot` | Referencia visual del frame o nodo. |
| `get_design_context` | Contexto de código, estilos, layout y hints de implementación. |
| `get_variable_defs` | Variables y tokens del archivo. |
| `search_design_system` | Buscar componentes, variables y estilos existentes. |
| `get_libraries` | Librerías y componentes disponibles. |
| `get_interaction_context` | Prototipo, navegación y comportamientos. |
| `get_motion_context` | Animaciones, transiciones y duraciones. |
| `get_comments` | Notas y decisiones del diseño. |
| `download_assets` | Exportar iconos, imágenes y vectores. |
| `get_code_connect_map` / `get_code_connect_suggestions` / `get_context_for_code_connect` | Mapeos existentes entre Figma y código. |
| `get_figjam` | Solo si el handoff lo pide explícitamente. |
| `whoami` | Comprobar la sesión. |

Prohibidas: `use_figma`, `generate_figma_design`, `create_new_file`, `create_branch`, `upload_assets`, `add_code_connect_map`, `send_code_connect_mappings`, `send_code_to_figma`, `generate_diagram`, `create_generative_plugin`, `update_generative_plugin`, `create_shader`, `update_shader`, `send_feedback` y cualquier herramienta que escriba en Figma.

## 4. Secuencia de extracción

1. **`get_metadata`** del `nodeId`: identifica el frame principal, sus secciones y si contiene varios frames.
2. **`get_screenshot`** del frame completo: guárdalo como referencia visual.
3. **`get_design_context`** del frame o de cada sección: extrae layout, estilos y estructura.
4. **`get_variable_defs`**: obtén variables de color, tipografía, espaciado y radios.
5. **`search_design_system`** y **`get_libraries`**: busca componentes y estilos reutilizables antes de crear nada.
6. **`get_interaction_context`** y **`get_motion_context`** si hay prototipo, navegación o animaciones.
7. **`download_assets`** para iconos e imágenes, guardándolos en `src/assets/figma/` con nombres descriptivos.

Si el nodo es demasiado grande, divídelo por secciones o frames y procesa uno a uno. No pidas el archivo entero si solo necesitas una pantalla.

## 5. Qué extraer (checklist)

### Layout
- Dimensiones del frame y de cada sección.
- Auto-layout: dirección, `gap`, padding, alineación, wrap y distribución.
- Posicionamiento absoluto real (solo si es imprescindible).
- Márgenes y anchos relativos.
- Comportamiento responsive: qué se estira, qué se fija, qué se oculta.

### Tipografía
- Familia, tamaño, peso, interlineado, tracking y color.
- Estilos de texto con nombre (mapear a `.text-*` de `tokens.css`).
- Jerarquía de encabezados y textos.
- Truncados, saltos de línea y alineación.

### Color y efectos
- Colores de fondo, texto, borde, iconos y estados.
- Degradados, opacidades y capas.
- Radios, sombras, `backdrop-filter`, `blur` y bordes.
- Modo claro/oscuro si existe.

### Componentes
- Instancias y variantes: tamaño, estado, color, icono, densidad.
- Props implícitas: `variant`, `size`, `disabled`, `selected`, `loading`, `error`.
- Componentes de librería que deban reutilizarse.
- Componentes que se repiten y conviene extraer.

### Contenido
- Textos exactos, incluidos títulos, botones, placeholders y mensajes.
- Iconos y su significado (nombre accesible).
- Imágenes y relación de aspecto.
- Orden de lectura y jerarquía semántica.

### Estados y comportamiento
- Default, hover, focus, active, disabled, seleccionado.
- Vacío, carga, error y éxito.
- Modales, menús, overlays y navegación.
- Validaciones y mensajes.
- Animaciones y transiciones (duración, easing, trigger).

## 6. Traducción a React + CSS Modules

- **Auto-layout horizontal** → `display: flex; flex-direction: row;` con `gap`, `padding` y `align-items`.
- **Auto-layout vertical** → `display: flex; flex-direction: column;`.
- **Grid de tarjetas** → `display: grid; grid-template-columns: repeat(...)`.
- **Posicionamiento absoluto de Figma** → úsalo solo para capas decorativas; para el flujo normal, usa flex/grid.
- **Estilos de texto de Figma** → tokens `.text-*` o variables `--fs-*`, `--fw-*`, `--font-*`.
- **Colores de Figma** → tokens `--color-*`. Si no hay token, usa el hex exacto y anótalo como candidato.
- **Efectos** → `box-shadow`, `filter`, `backdrop-filter` con los valores exactos.
- **Variantes de componente** → props de React y clases CSS (`styles.primary`, `styles.disabled`, etc.).
- **Instancias con contenido distinto** → props o `children`.
- **Constraints de Figma** → `min-width`, `max-width`, `flex`, `aspect-ratio`, media queries.
- **Booleanos y swaps** → renderizado condicional.
- **Assets** → `import` desde `src/assets/figma/`; los SVG como URL, las imágenes con `alt`.

No pegues Tailwind ni HTML de Figma tal cual. Traduce cada decisión a la pila del proyecto.

## 7. Fidelidad: cómo comprobar

1. Compara el screenshot de Figma con la estructura implementada:
   - orden de bloques;
   - alineaciones y espaciados;
   - tamaños y proporciones;
   - tipografía y colores;
   - iconos y assets.
2. Revisa los estados uno a uno.
3. Revisa el responsive a 440 px (referencia), 390 px y 320 px.
4. Revisa la accesibilidad con `cenit-ui-accesibilidad`.
5. Si algo no se puede reproducir con exactitud, anótalo con el motivo y la alternativa aplicada.

## 8. Errores frecuentes

- Copiar el código de Figma con Tailwind o estilos inline.
- Inventar textos que no están en el frame.
- Usar colores hardcodeados aunque exista un token.
- Ignorar estados de hover/focus/disabled.
- Tratar un frame con varias pantallas como una sola.
- Exportar assets con nombres genéricos (`image-1.png`).
- Modificar el archivo de Figma para "arreglar" el diseño.
- Implementar animaciones sin comprobar `prefers-reduced-motion`.

## 9. Salida de esta fase

Antes de escribir código, ten claro:

- frame y `nodeId` usados;
- screenshot de referencia;
- mapa de secciones y componentes;
- tokens y valores exactos;
- assets exportados;
- estados y comportamientos;
- dudas o decisiones pendientes.

Si falta algo, pide el nodo o la aclaración antes de implementar.
