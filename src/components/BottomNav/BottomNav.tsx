import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

import homeIcon from "../../assets/figma/nav-home.svg";
import mapIcon from "../../assets/figma/nav-mapa.svg";
import createIcon from "../../assets/figma/nav-crear.svg";
import friendsIcon from "../../assets/figma/nav-amigos.svg";
import profileIcon from "../../assets/figma/nav-perfil.svg";

import styles from "./BottomNav.module.css";

export type TabId = "home" | "mapa" | "crear" | "amigos" | "perfil";

type BottomNavProps = {
  active: TabId;
  onChange: (tab: TabId) => void;
};

type TabConfig = {
  label: string;
  icon: string;
  /* Centro de la muesca y del icono activo, en coordenadas de Figma. */
  notchX: number;
  dx: number;
  dy: number;
  scale: number;
  labelX: number;
  labelY: number;
};

/* Medido del componente "Menú" del UI Kit (barra de 412.061 x 106.071). */
const tabs: Record<TabId, TabConfig> = {
  home: {
    label: "Inicio",
    icon: homeIcon,
    notchX: 57.5,
    dx: 2.5,
    dy: -19.24,
    scale: 1.284,
    labelX: 27.88,
    labelY: 34.06,
  },
  mapa: {
    label: "Mapa",
    icon: mapIcon,
    notchX: 128,
    dx: -3.5,
    dy: -23.3,
    scale: 1.18,
    labelX: 97.19,
    labelY: 31.34,
  },
  crear: {
    label: "Crear",
    icon: createIcon,
    notchX: 205.9,
    dx: -0.84,
    dy: -21.04,
    scale: 1.352,
    labelX: 175.26,
    labelY: 34.61,
  },
  amigos: {
    label: "Amigos",
    icon: friendsIcon,
    notchX: 285.4,
    dx: 3.07,
    dy: -21.33,
    scale: 1.287,
    labelX: 254.32,
    labelY: 33.98,
  },
  perfil: {
    label: "Perfil",
    icon: profileIcon,
    notchX: 358,
    dx: 0,
    dy: -12.69,
    scale: 1.287,
    labelX: 327.16,
    labelY: 41.31,
  },
};

const order: TabId[] = ["home", "mapa", "crear", "amigos", "perfil"];

const BAR_WIDTH = 412.061;
const BAR_TOP = 21.5824;
const BAR_LEFT_CORNER = 24;
const BAR_RIGHT_CORNER = 388.061;
/* La muesca conserva siempre este tamano, como en el diseno de Figma. */
const BUMP_HALF = 54.108;

/*
 * Cada pantalla monta su propio menu, asi que el enganche de animacion se crea
 * de nuevo al cambiar de pagina. Guardamos la posicion de la muesca fuera del
 * componente para que la nueva barra siga desde donde estaba y no salte.
 */
let posicionMuesca: number | null = null;

/** Curva suave que interpola la posición actual hacia la destino. */
function useSmoothValue(target: number, duration: number) {
  const inicial = posicionMuesca ?? target;
  const [value, setValue] = useState(inicial);
  const current = useRef(inicial);

  useEffect(() => {
    const from = current.current;
    const delta = target - from;

    if (Math.abs(delta) < 0.01 || duration === 0) {
      current.current = target;
      posicionMuesca = target;
      setValue(target);
      return;
    }

    /* Los saltos cortos son rapidos; los largos (hasta Perfil) no se arrastran. */
    const duracion = Math.min(duration, 220 + Math.abs(delta) * 0.5);
    const start = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duracion);
      /* Arranca rapido y termina suave, sin la pausa inicial del cubico. */
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + delta * eased;
      current.current = next;
      posicionMuesca = next;
      setValue(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}

/** Barra de Figma con la muesca original, sin cambiar su tamano al desplazarse. */
function buildBarPath(notchX: number) {
  const n = (value: number) => Math.round(value * 100) / 100;
  const bumpLeft = notchX - BUMP_HALF;
  const bumpRight = notchX + BUMP_HALF;

  /* Si la muesca llega a un extremo, se adapta la esquina, no la muesca. */
  const leftAnchor = Math.min(BAR_LEFT_CORNER, bumpLeft);
  const rightAnchor = Math.max(BAR_RIGHT_CORNER, bumpRight);
  const leftScale = leftAnchor / BAR_LEFT_CORNER;
  const rightScale = (BAR_WIDTH - rightAnchor) / (BAR_WIDTH - BAR_RIGHT_CORNER);
  const leftControl = leftAnchor - 13.2548 * leftScale;
  const rightControl = rightAnchor + 13.2548 * rightScale;

  return [
    "M0 45.5824",
    `C0 32.3276 ${n(leftControl)} ${n(BAR_TOP)} ${n(leftAnchor)} ${n(BAR_TOP)}`,
    `H${n(bumpLeft)}`,
    /* Curva de la muesca copiada del SVG de Figma (variante Crear). */
    `C${n(notchX - 45.839)} ${n(BAR_TOP)} ${n(notchX - 38.437)} 16.9335 ${n(notchX - 32.112)} 11.6074`,
    `C${n(notchX - 14.664)} -3.08526 ${n(notchX + 13.94)} -4.4864 ${n(notchX + 31.865)} 11.1892`,
    `C${n(notchX + 38.207)} 16.7355 ${n(notchX + 45.683)} ${n(BAR_TOP)} ${n(notchX + 54.108)} ${n(BAR_TOP)}`,
    `H${n(rightAnchor)}`,
    `C${n(rightControl)} ${n(BAR_TOP)} ${BAR_WIDTH} 32.3276 ${BAR_WIDTH} 45.5824`,
    "V82.0714",
    `C${BAR_WIDTH} 95.3263 ${n(BAR_RIGHT_CORNER + 13.255)} 106.071 ${BAR_RIGHT_CORNER} 106.071`,
    "H24",
    "C10.7452 106.071 0 95.3262 0 82.0714",
    "V45.5824",
    "Z",
  ].join(" ");
}

export function BottomNav({ active, onChange }: BottomNavProps): ReactNode {
  const gradientId = useId();
  const baseGradientId = useId();
  const reduceMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const notchX = useSmoothValue(tabs[active].notchX, reduceMotion ? 0 : 380);
  const barPath = buildBarPath(notchX);

  /* La mascara sigue la muesca para que el cristal no corte en linea recta. */
  const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 412.061 106.071" preserveAspectRatio="none"><path d="${barPath}" fill="white"/></svg>`;
  const glassMask = `url("data:image/svg+xml,${encodeURIComponent(maskSvg)}")`;

  return (
    <nav className={styles.nav} aria-label="Navegación principal">
      <div
        className={styles.glass}
        aria-hidden="true"
        style={{
          maskImage: glassMask,
          WebkitMaskImage: glassMask,
          maskSize: "100% 100%",
          WebkitMaskSize: "100% 100%",
          maskRepeat: "no-repeat",
          WebkitMaskRepeat: "no-repeat",
        }}
      />
      <svg
        className={styles.background}
        viewBox="0 0 412.061 106.071"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id={gradientId}
            x1="0"
            y1="53.0357"
            x2="412.061"
            y2="53.0357"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="white" />
            <stop offset="1" stopColor="#999999" />
          </linearGradient>
          <linearGradient
            id={baseGradientId}
            x1="0"
            y1="0"
            x2="412.061"
            y2="106.071"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#763b53" />
            <stop offset="1" stopColor="#222255" />
          </linearGradient>
        </defs>
        {/* Base burdeos del UI Kit + degradado blanco del diseno. */}
        <path d={barPath} fill={`url(#${baseGradientId})`} fillOpacity="0.18" />
        <path d={barPath} fill={`url(#${gradientId})`} fillOpacity="0.18" />
        <path d={barPath} fill="none" stroke="white" strokeWidth="1" />
      </svg>

      <div className={styles.items}>
        {order.map((id) => {
          const tab = tabs[id];
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              className={`${styles.item} ${isActive ? styles.active : ""}`}
              style={
                isActive
                  ? ({
                      "--dx": `${tab.dx}px`,
                      "--dy": `${tab.dy}px`,
                      "--scale": tab.scale,
                    } as CSSProperties)
                  : undefined
              }
              data-guia={`nav-${id}`}
              onClick={() => onChange(id)}
              aria-label={tab.label}
              aria-current={isActive ? "page" : undefined}
            >
              <img src={tab.icon} alt="" aria-hidden="true" />
            </button>
          );
        })}

        <div className={styles.labels} aria-hidden="true">
          {order.map((id) => (
            <span
              key={id}
              className={`${styles.label} ${active === id ? styles.labelActive : ""}`}
              style={{ left: tabs[id].labelX, top: tabs[id].labelY }}
            >
              {tabs[id].label}
            </span>
          ))}
        </div>
      </div>
    </nav>
  );
}
