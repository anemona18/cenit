import { useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react";

import styles from "./GuiaPrimeraVezScreen.module.css";

/** Pasos de la guía interactiva. Cada uno señala un control que ya existe. */
export type PasoGuia =
  | "atardecer"
  | "camara"
  | "reflexion"
  | "mapa"
  | "amigos"
  | "perfil-final";

type Paso = {
  selector: string;
  texto: string;
  /** El último paso señala primero la pestaña y, ya en Perfil, la cabecera. */
  selectorPerfil?: string;
  textoPerfil?: string;
  final?: boolean;
};

const PASOS: Record<PasoGuia, Paso> = {
  atardecer: {
    selector: '[data-guia="tarde"]',
    texto: "Aquí puedes ver la hora del atardecer. Pulsa «Tarde» para mostrarla.",
  },
  camara: {
    selector: '[data-guia="nav-crear"]',
    texto: "Pulsa el botón del centro, «Crear», para hacer tu foto. La cámara se abre sola.",
  },
  reflexion: {
    selector: '[data-guia="guardar"]',
    texto: "Escribe tu reflexión del día y pulsa «Guardar» para conservar la toma.",
  },
  mapa: {
    selector: '[data-guia="nav-mapa"]',
    texto: "Pulsa «Mapa» para ver tus momentos y los lugares reales cerca de ti.",
  },
  amigos: {
    selector: '[data-guia="nav-amigos"]',
    texto: "Pulsa «Amigos» para ver sus fotos, enviar el corazón y guardar las que quieras.",
  },
  "perfil-final": {
    selector: '[data-guia="nav-perfil"]',
    texto: "Pulsa «Perfil» para ver tu foto y tu apodo.",
    selectorPerfil: '[data-guia="perfil-cabecera"]',
    textoPerfil: "Aquí está tu perfil: tu foto y tu apodo. Ya puedes seguir explorando CENIT.",
    final: true,
  },
};

const ORDEN: PasoGuia[] = [
  "atardecer",
  "camara",
  "reflexion",
  "mapa",
  "amigos",
  "perfil-final",
];

type GuiaInteractivaProps = {
  paso: PasoGuia;
  /** Pantalla actual, para volver a medir cuando cambia el botón señalado. */
  pantalla: string;
  onFinalizar: () => void;
};

/**
 * Bocadillo pequeño anclado al control real. No hay fondo oscuro ni bloqueo:
 * la persona toca el botón señalado y la guía avanza con esa acción.
 */
export function GuiaInteractiva({
  paso,
  pantalla,
  onFinalizar,
}: GuiaInteractivaProps): ReactNode {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const actual = PASOS[paso];
  const indice = ORDEN.indexOf(paso);
  const enPerfil = pantalla === "perfil";
  const selector = enPerfil && actual.selectorPerfil ? actual.selectorPerfil : actual.selector;
  const texto = enPerfil && actual.textoPerfil ? actual.textoPerfil : actual.texto;

  useLayoutEffect(() => {
    let vivo = true;
    let observado: Element | null = null;
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => medir()) : null;

    function medir() {
      if (!vivo) return;
      const elemento = document.querySelector<HTMLElement>(selector);
      if (!elemento) {
        setRect(null);
        return;
      }
      if (elemento !== observado) {
        observado = elemento;
        observer?.disconnect();
        observer?.observe(elemento);
      }
      setRect(elemento.getBoundingClientRect());
    }

    medir();
    const fotograma = requestAnimationFrame(medir);
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);

    return () => {
      vivo = false;
      cancelAnimationFrame(fotograma);
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
      observer?.disconnect();
    };
  }, [selector, pantalla]);

  const ancho = Math.min(280, Math.max(200, window.innerWidth - 24));
  const centro = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const izquierda = rect
    ? Math.max(12, Math.min(centro - ancho / 2, window.innerWidth - ancho - 12))
    : 12;
  const flechaX = Math.max(18, Math.min(centro - izquierda, ancho - 18));
  const arriba = rect ? rect.top > 150 : false;

  const estiloGlobo = {
    left: izquierda,
    width: ancho,
    ...(rect
      ? {
          top: arriba ? rect.top - 10 : rect.bottom + 10,
          transform: arriba ? "translateY(-100%)" : undefined,
          "--flecha-x": `${flechaX}px`,
        }
      : { bottom: 84 }),
  } as CSSProperties;

  return (
    <div className={styles.raiz}>
      {rect && (
        <div
          className={styles.foco}
          aria-hidden="true"
          style={{
            left: rect.left - 5,
            top: rect.top - 5,
            width: rect.width + 10,
            height: rect.height + 10,
          }}
        />
      )}
      <div
        className={`${styles.globo} ${arriba ? styles.arriba : styles.abajo}`}
        style={estiloGlobo}
        role="group"
        aria-label="Guía interactiva de CENIT"
        aria-live="polite"
      >
        <div className={styles.cabecera}>
          <span className={styles.contador}>
            Paso {indice + 1} de {ORDEN.length}
          </span>
          <button type="button" className={styles.saltar} onClick={onFinalizar}>
            Saltar
          </button>
        </div>
        <p className={styles.texto}>{texto}</p>
        {actual.final && enPerfil && (
          <button type="button" className={styles.listo} onClick={onFinalizar}>
            Listo
          </button>
        )}
      </div>
    </div>
  );
}
