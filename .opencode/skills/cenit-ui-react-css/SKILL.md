---
name: CENIT UI — React y CSS Modules
description: Convenciones de implementación de CENIT con React 19, TypeScript, CSS Modules, tokens de diseño, assets de Figma y verificación
---

# CENIT UI — React y CSS Modules

Usa esta skill para escribir la implementación una vez extraído el diseño. El objetivo es que el código sea consistente con CENIT, legible y fácil de validar.

## Stack

- **React 19** + **TypeScript**.
- **Vite 8**.
- **CSS Modules** por componente + tokens globales en `src/styles/tokens.css`.
- **Capacitor 8** para Android.
- **Lint:** `oxlint` (`npm run lint`).
- **Build:** `tsc -b && vite build` (`npm run build`).

## Estructura de archivos

```text
src/
  components/
    <Nombre>/
      <Nombre>.tsx
      <Nombre>.module.css
  styles/
    tokens.css        # solo lectura
    global.css
  assets/
    figma/
      <asset>.svg
      <asset>.png
```

Reglas:

- Un componente por carpeta.
- El nombre de la carpeta, el `.tsx` y el `.module.css` coinciden.
- Export nombrado: `export function Nombre(...)`.
- No crear `index.ts` intermedios salvo que el handoff lo pida.
- No tocar `src/App.tsx` ni `src/main.tsx`: la integración se reporta como pendiente.

## Plantilla de componente

```tsx
import type { ReactNode } from "react";
import styles from "./TarjetaLugar.module.css";

type TarjetaLugarProps = {
  titulo: string;
  detalle: string;
  icono?: ReactNode;
  seleccionada?: boolean;
  onClick?: () => void;
};

export function TarjetaLugar({
  titulo,
  detalle,
  icono,
  seleccionada = false,
  onClick,
}: TarjetaLugarProps) {
  return (
    <button
      type="button"
      className={`${styles.tarjeta} ${seleccionada ? styles.seleccionada : ""}`}
      aria-pressed={seleccionada}
      onClick={onClick}
    >
      {icono ? (
        <span className={styles.icono} aria-hidden="true">
          {icono}
        </span>
      ) : null}
      <span className={styles.textos}>
        <span className={styles.titulo}>{titulo}</span>
        <span className={styles.detalle}>{detalle}</span>
      </span>
    </button>
  );
}
```

```css
.tarjeta {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 44px;
  padding: 12px 16px;
  border: 1px solid var(--color-borde-sutil);
  border-radius: var(--radius-card);
  background: var(--color-tarjeta-fondo);
  color: var(--color-blanco);
  text-align: left;
  transition: background 120ms ease, transform 120ms ease;
}

.tarjeta:active {
  transform: scale(0.99);
}

.tarjeta:focus-visible {
  outline: 2px solid var(--color-beige);
  outline-offset: 3px;
}

.seleccionada {
  border-color: var(--color-calendario-naranja);
  background: var(--color-azul-3);
}

.icono {
  display: inline-flex;
  flex: 0 0 auto;
}

.textos {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.titulo {
  font: var(--fw-semibold) var(--fs-reflexion) / 1.2 var(--font-body);
}

.detalle {
  font: var(--fw-regular) var(--fs-cuerpo) / 1.35 var(--font-body);
  color: var(--color-azul-claro);
  overflow-wrap: anywhere;
}

@media (prefers-reduced-motion: reduce) {
  .tarjeta {
    transition: none;
  }
}
```

## Tokens de CENIT

Consulta siempre `src/styles/tokens.css` antes de inventar un valor. Los principales:

### Color

| Token | Uso |
|---|---|
| `--color-azul-fondo` | Fondo base de la app. |
| `--color-azul-profundo` | Fondos profundos y degradados. |
| `--color-azul-2`, `--color-azul-3` | Superficies y tarjetas. |
| `--color-burdeos-oscuro`, `--color-destacado-oscuro` | Acentos oscuros. |
| `--color-beige` | Texto principal sobre azul. |
| `--color-azul-claro` | Texto secundario. |
| `--color-blanco`, `--color-gris-claro` | Texto y bordes claros. |
| `--color-calendario-morado`, `--color-calendario-naranja` | Acentos de calendario y selección. |
| `--color-borde-sutil` | Bordes y separadores. |
| `--color-tarjeta-fondo` | Fondo de tarjetas. |

Degradados: `--gradient-foto-oscuro`, `--gradient-calendario-atardecer`, `--gradient-perfil`, `--gradient-amigos`, `--gradient-amigos-avatar`.

### Tipografía

| Token | Valor |
|---|---|
| `--font-body` | Inter. |
| `--font-display` | Lora. |
| `--font-aboreto` | Aboreto. |
| `--fw-light` … `--fw-bold` | 300, 400, 500, 600, 700. |
| `--fs-titulo-grande` | 75 px. |
| `--fs-titulo-seccion` | 24 px. |
| `--fs-titulo-calendario` | 20 px. |
| `--fs-caption`, `--fs-caption-small` | 20 px, 17 px. |
| `--fs-reflexion`, `--fs-lugar`, `--fs-cuerpo` | 16 px, 15 px, 14 px. |
| `--fs-camara`, `--fs-nubes`, `--fs-fecha` | 15 px, 13 px, 11 px. |

Clases de texto listas para usar: `.text-titulo-grande`, `.text-titulo-seccion`, `.text-caption`, `.text-reflexion`, `.text-lugar`, `.text-cuerpo`, `.text-cuerpo-light`, `.text-camara`, `.text-nubes`, `.text-fecha`.

### Medidas

- `--radius-card: 10px`.
- `--shadow-sutil`.
- `--glass-blur: 4px`.
- `--screen-width: 440px`, `--screen-height: 956px`.

## Patrones CSS

### Layout

- Usa `display: flex` o `display: grid`; evita `position: absolute` para el flujo normal.
- Para pantallas de app: `width: 100%`, `max-width: var(--screen-width)`, `min-height: 100%`.
- Usa `gap` en lugar de márgenes entre hermanos.
- Para que un hijo no desborde: `min-width: 0` en contenedores flex.
- Para texto largo: `overflow-wrap: anywhere` o `text-overflow: ellipsis` con `white-space: nowrap`.
- Para imágenes: `width: 100%`, `height: auto`, `display: block`.

### Estados

- `:hover` solo si el diseño lo define; no lo inventes.
- `:focus-visible` siempre visible y con contraste.
- `:active` con feedback sutil.
- `:disabled` con `cursor: not-allowed` y opacidad, pero manteniendo legibilidad.
- `[aria-pressed="true"]`, `[aria-selected="true"]` o `[aria-expanded="true"]` si aplica.

### Responsive

- Mobile-first. Referencia de diseño: 440×956 px.
- Comprueba 390 px y 320 px.
- Usa `max-width`, `min-width`, `flex`, `aspect-ratio` y `clamp()` cuando aporte.
- No uses media queries de escritorio si la app es solo móvil.
- Respeta safe areas:

```css
.pantalla {
  padding-top: env(safe-area-inset-top);
  padding-bottom: env(safe-area-inset-bottom);
}
```

### Movimiento

- Anima solo `transform` y `opacity` cuando sea posible.
- Duraciones cortas: 120–220 ms.
- Siempre respeta `prefers-reduced-motion: reduce`.
- No uses animaciones esenciales para entender el contenido.

### Estilos dinámicos

Los estilos inline solo se permiten para valores calculados:

```tsx
import type { CSSProperties } from "react";

const estilo = { "--progreso": `${progreso}%` } as CSSProperties;

<div className={styles.barra} style={estilo} />
```

## Assets

- Importa desde `src/assets/figma/`:

```tsx
import fondo from "../../assets/figma/home-fondo.svg";
import avatar from "../../assets/figma/perfil-avatar.png";

<img src={fondo} alt="" />
<img src={avatar} alt={`Foto de ${nombre}`} />
```

- SVG decorativo → `alt=""`.
- Icono con significado → `alt` descriptivo o `aria-label` en el control.
- No inventes rutas: si el asset no existe, pide que se exporte y guárdalo en `src/assets/figma/`.
- Nombres descriptivos: `home-notificacion-relleno.svg`, no `image-3.svg`.

## Componentes y props

- Props tipadas, sin `any`.
- Valores por defecto explícitos.
- Variantes como unión de strings: `variant?: "primary" | "secondary"`.
- No uses `React.FC`.
- No uses `default export`.
- No dupliques lógica de presentación: extrae subcomponentes solo cuando el handoff lo justifique.
- No metas lógica de datos ni llamadas a servicios: eso pertenece a `cenit-servicios`.

## Accesibilidad

Aplica `cenit-ui-accesibilidad` en paralelo. Como mínimo:

- Control nativo (`button`, `a`, `input`, `select`, `textarea`).
- `type="button"` en botones que no envían formularios.
- `aria-label` cuando el texto visible no describe la acción.
- `aria-hidden="true"` en iconos decorativos.
- `aria-live` para mensajes que aparecen sin recargar.
- No uses `onClick` en `div`/`span`.
- Mantén el orden de tabulación lógico.

## Prohibiciones

- Añadir dependencias.
- Cambiar `package.json`, `vite.config.ts`, `tsconfig*.json` o `index.html`.
- Editar `src/styles/tokens.css`.
- Editar `src/services/`, `firebase/` o `android/`.
- Editar `src/App.tsx` o `src/main.tsx`.
- Usar `!important` sin justificación.
- Usar estilos inline para todo.
- Copiar Tailwind o HTML de Figma sin adaptar.
- Introducir textos en inglés si el diseño está en español.

## Verificación

Ejecuta y reporta:

```powershell
npm run lint
npm run build
```

Si el build falla por un error preexistente ajeno al cambio, no lo arregles fuera de alcance: repórtalo con el mensaje exacto y marca la tarea como pendiente de validación.
