---
name: CENIT UI — accesibilidad AA y UX
description: Checklist WCAG 2.2 AA y buenas prácticas UX para implementar y revisar pantallas CENIT en React + CSS
---

# CENIT UI — accesibilidad AA y UX

Usa esta skill al diseñar la estructura y al revisar la implementación. La accesibilidad no es una fase final: se decide en el HTML, el foco, el contraste y los estados.

## Principios

1. **Perceptible**: todo se puede ver o escuchar.
2. **Operable**: todo se puede usar con teclado, tacto y lector de pantalla.
3. **Comprensible**: el comportamiento es predecible y los errores se explican.
4. **Robusto**: usa HTML nativo y ARIA solo cuando haga falta.

## Checklist WCAG 2.2 AA

### 1. Contenido perceptible

- [ ] **1.1.1** Imágenes con `alt` útil; decorativas con `alt=""`.
- [ ] **1.3.1** Estructura semántica: `header`, `nav`, `main`, `section`, `footer`, listas y encabezados.
- [ ] **1.3.2** El orden del DOM coincide con el orden visual.
- [ ] **1.3.4** La orientación no está bloqueada.
- [ ] **1.3.5** Los campos de formulario declaran su propósito (`autocomplete`, `type`, `inputMode`).
- [ ] **1.4.1** El color no es el único medio para transmitir información.
- [ ] **1.4.3** Contraste mínimo:
  - 4.5:1 en texto normal.
  - 3:1 en texto grande (≥24 px o ≥18.66 px en negrita).
- [ ] **1.4.4** El texto se puede ampliar al 200% sin pérdida de contenido.
- [ ] **1.4.5** No uses imágenes de texto para contenido esencial.
- [ ] **1.4.10** Reflow a 320 px de ancho sin scroll horizontal.
- [ ] **1.4.11** Componentes y gráficos con 3:1 contra su fondo.
- [ ] **1.4.12** El texto soporta espaciado ampliado sin recortes.
- [ ] **1.4.13** Tooltips y popovers se pueden descartar, mantener y recorrer.

### 2. Operable

- [ ] **2.1.1** Todo se puede hacer con teclado.
- [ ] **2.1.2** No hay trampas de teclado.
- [ ] **2.1.4** No hay atajos de una sola tecla que interfieran.
- [ ] **2.2.1** Si hay límites de tiempo, se pueden ampliar o desactivar.
- [ ] **2.2.2** El movimiento automático se puede pausar, detener u ocultar.
- [ ] **2.3.1** Nada parpadea más de tres veces por segundo.
- [ ] **2.4.3** El orden de foco es lógico.
- [ ] **2.4.7** El foco es visible en todos los controles.
- [ ] **2.4.11** El foco no queda oculto por cabeceras, banners o overlays.
- [ ] **2.5.8** Áreas táctiles de al menos 24×24 CSS px; recomendado 44×44 px.
- [ ] **2.5.1** No hay gestos de varios puntos imprescindibles.
- [ ] **2.5.2** Los clics no se disparan al soltar en otro elemento.
- [ ] **2.5.3** La etiqueta visible forma parte del nombre accesible.
- [ ] **2.5.4** El movimiento del dispositivo se puede desactivar si se usa.

### 3. Comprensible

- [ ] **3.1.1** `lang="es"` en el documento.
- [ ] **3.1.2** Los cambios de idioma están marcados.
- [ ] **3.2.1** El foco no cambia el contexto por sí solo.
- [ ] **3.2.2** Cambiar un valor no envía el formulario sin avisar.
- [ ] **3.2.3** La navegación es consistente entre pantallas.
- [ ] **3.2.4** Los componentes con la misma función se identifican igual.
- [ ] **3.2.6** La ayuda está en una posición consistente.
- [ ] **3.3.1** Los errores se identifican y se describen.
- [ ] **3.3.2** Hay etiquetas e instrucciones antes de interactuar.
- [ ] **3.3.3** Se sugiere cómo corregir el error.
- [ ] **3.3.4** Se confirma o se permite revertir en acciones importantes.
- [ ] **3.3.7** No se pide dos veces la misma información.
- [ ] **3.3.8** No hay pruebas cognitivas para autenticarse; se permite pegar y usar gestores de contraseñas.

### 4. Robusto

- [ ] **4.1.2** Todo control tiene nombre, rol y valor accesibles.
- [ ] **4.1.3** Los mensajes de estado se anuncian con `aria-live` o equivalente.
- [ ] ARIA solo cuando el HTML nativo no basta.
- [ ] No hay `role` redundante ni `aria-*` inválidos.

## Implementación en React

### Semántica

```tsx
<main>
  <h1>Mi lugar</h1>
  <section aria-labelledby="clima-titulo">
    <h2 id="clima-titulo">Clima</h2>
    <p>{temperatura}°</p>
  </section>
</main>
```

- Un solo `h1` por pantalla.
- No saltes niveles de encabezado.
- Usa `button` para acciones y `a` para navegación.
- No uses `div` con `onClick`.

### Botones e iconos

```tsx
<button type="button" aria-label="Cerrar notificaciones" onClick={cerrar}>
  <img src={cerrarIcono} alt="" />
</button>
```

- Icono decorativo: `alt=""` + `aria-hidden="true"` si es SVG inline.
- Icono con significado: texto visible o `aria-label`.
- `aria-pressed` para botones de alternancia.
- `aria-expanded` + `aria-controls` para desplegables.

### Formularios

```tsx
<label htmlFor="nombre">Nombre</label>
<input
  id="nombre"
  name="nombre"
  type="text"
  autoComplete="given-name"
  aria-describedby="nombre-ayuda nombre-error"
  aria-invalid={error ? "true" : undefined}
/>
<p id="nombre-ayuda">Tal como quieres que aparezca.</p>
{error ? <p id="nombre-error" role="alert">{error}</p> : null}
```

- `label` siempre visible; el placeholder no es una etiqueta.
- Errores junto al campo y anunciados.
- No bloquees el pegado.
- Usa `inputMode` y `autoComplete` adecuados.

### Modales y overlays

- `role="dialog"` + `aria-modal="true"` + `aria-labelledby`.
- Foco inicial dentro del diálogo.
- Foco atrapado mientras está abierto.
- `Esc` cierra.
- Al cerrar, devuelve el foco al elemento que lo abrió.
- Bloquea el scroll del fondo.
- En móvil, respeta el botón/gesto atrás.

### Mensajes de estado

```tsx
<p role="status" aria-live="polite">{mensaje}</p>
```

- `polite` para información no urgente.
- `assertive` solo para errores críticos.
- No anuncies cambios de decoración.

### Movimiento

```css
@media (prefers-reduced-motion: reduce) {
  .elemento {
    animation: none;
    transition: none;
    scroll-behavior: auto;
  }
}
```

- Nada esencial depende de una animación.
- Evita parallax y autoplay.
- Si hay vídeo/audio automático, ofrece pausa.

### Foco

```css
.control:focus-visible {
  outline: 2px solid var(--color-beige);
  outline-offset: 3px;
}
```

- Nunca `outline: none` sin sustituto visible.
- El foco debe contrastar con el fondo.
- No muevas el foco sin acción del usuario.

## UX móvil

- **Jerarquía**: una acción principal por pantalla; el resto, secundarias.
- **Zona del pulgar**: acciones frecuentes en la mitad inferior.
- **Áreas táctiles**: mínimo 44×44 px, separadas al menos 8 px.
- **Feedback inmediato**: todo toque produce un cambio visible en <100 ms.
- **Estados**: vacío, carga, error y éxito siempre diseñados.
- **Consistencia**: mismos patrones, mismos nombres, mismas posiciones.
- **Prevención de errores**: confirma acciones destructivas y ofrece deshacer.
- **Carga cognitiva**: no más de 5–7 opciones por grupo; agrupa y jerarquiza.
- **Microcopy**: verbos concretos, sin jerga, en español.
- **Safe areas**: `env(safe-area-inset-top/bottom/left/right)`.
- **Teclado móvil**: evita campos tapados; prueba con el teclado abierto.
- **Gestos**: no sustituyas botones por gestos ocultos.
- **Rendimiento percibido**: skeletons solo si el contenido tarda; no bloquees la interacción.

## Contraste: cómo comprobarlo

1. Identifica el color de texto y el fondo real (incluidos degradados y opacidades).
2. Calcula el ratio o usa una herramienta de contraste.
3. Ajusta el token o añade una capa de fondo si no llega.
4. No confíes en el ojo: 4.5:1 es un mínimo, no un objetivo estético.

Pares habituales de CENIT:

- `--color-beige` sobre `--color-azul-fondo`: comprobar.
- `--color-blanco` sobre `--color-azul-2` / `--color-azul-3`: comprobar.
- `--color-azul-claro` sobre `--color-azul-fondo`: suele ser texto secundario; comprobar.
- Texto sobre degradados: comprobar el extremo más claro y el más oscuro.

## Revisión final

Antes de cerrar la tarea, recorre:

- [ ] ¿Se puede usar todo con teclado?
- [ ] ¿El foco se ve y no queda oculto?
- [ ] ¿Los contrastes llegan a AA?
- [ ] ¿Las áreas táctiles son suficientes?
- [ ] ¿Los formularios tienen etiqueta, ayuda y error?
- [ ] ¿Las imágenes tienen `alt` correcto?
- [ ] ¿Los modales atrapan y devuelven el foco?
- [ ] ¿Los mensajes de estado se anuncian?
- [ ] ¿Se respeta `prefers-reduced-motion`?
- [ ] ¿Funciona a 320 px y con zoom 200%?
- [ ] ¿Los estados vacío/carga/error existen?
- [ ] ¿El color no es el único indicador?

Si algo no se puede verificar sin ejecutar la app, dilo en el informe y explica qué falta. No afirmes que cumple AA sin evidencia.
