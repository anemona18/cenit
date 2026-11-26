import { useState, type CSSProperties } from "react";

import styles from "./OnboardingScreen.module.css";

import fondo1 from "../../assets/figma/onboarding-fondo-1.png";
import fondo2 from "../../assets/figma/onboarding-fondo-2.png";
import fondo3 from "../../assets/figma/onboarding-fondo-3.png";
import iconoSol from "../../assets/figma/onboarding-icono-sol.png";
import iconoCamara from "../../assets/figma/onboarding-icono-camara.png";
import iconoAmigos from "../../assets/figma/onboarding-icono-amigos.png";

type OnboardingScreenProps = {
  onFinish: () => void;
};

/* Textos e iconos de los frames "Onboarding 1-3" de Figma. */
const TARJETAS = [
  {
    titulo: "Vuelve a conectar",
    texto: "Descubre cuándo ver el mejor amanecer o atardecer cerca de ti.",
    icono: "sol",
    oscura: true,
  },
  {
    titulo: "Captura el instante",
    texto: "Fotografía el momento y guárdalo con su lugar y su hora.",
    icono: "camara",
    oscura: false,
  },
  {
    titulo: "Hazlo tuyo",
    texto: "Escribe lo que sientes y decide si quieres compartirlo.",
    icono: "amigos",
    oscura: true,
  },
] as const;

const FONDOS = [fondo1, fondo2, fondo3];
/* Iconos exportados tal cual de los componentes de Figma. */
const ICONOS = { sol: iconoSol, camara: iconoCamara, amigos: iconoAmigos };

/* Los círculos no cambian de sitio de golpe: recorren el arco de Figma.
 * Ángulos medidos desde lo alto de la elipse (izquierda, centro, derecha). */
const ANGULOS = [-25, 0, 25];

function posicionEnOrbita(grados: number): CSSProperties {
  const radianes = (grados * Math.PI) / 180;
  const x = Math.sin(radianes);
  const y = Math.cos(radianes);
  return {
    left: `calc(49.89cqw + 81.25cqw * ${x.toFixed(4)})`,
    /* Se mide desde el borde superior del arco (22.28%), no desde una
     * proporción fija de altura: así el centro cae sobre la circunferencia
     * aunque el móvil tenga otra proporción de pantalla. */
    top: `calc(22.28% + 115.9cqw * ${(1 - y).toFixed(4)})`,
  };
}

export function OnboardingScreen({ onFinish }: OnboardingScreenProps) {
  const [paso, setPaso] = useState(0);

  return (
    <main className={styles.pantalla}>
      {/* Los tres fondos se funden unos con otros en vez de cambiar de frame. */}
      {FONDOS.map((fondo, indice) => (
        <div
          key={fondo}
          className={`${styles.fondo} ${indice === paso ? styles.fondoVisible : ""}`}
          style={{ backgroundImage: `url(${fondo})` }}
          aria-hidden="true"
        />
      ))}

      {/* Arco grande de Figma ("Ellipse del fondo on"). */}
      <div className={styles.arco} aria-hidden="true" />

      <div className={styles.orbita} aria-hidden="true">
        <div
          className={styles.resplandor}
          style={posicionEnOrbita(ANGULOS[paso])}
        />
        <div className={styles.solDecorativo} style={posicionEnOrbita(ANGULOS[paso])}>
          <div className={styles.puntoSol} />
        </div>
      </div>

      <button
        type="button"
        className={`${styles.saltar} ${paso === 1 ? styles.saltarOscuro : ""}`}
        onClick={onFinish}
      >
        Saltar
      </button>

      <div className={styles.carrusel}>
        {TARJETAS.map((tarjeta, indice) => (
          <section
            key={tarjeta.titulo}
            className={`${styles.tarjeta} ${tarjeta.oscura ? styles.tarjetaOscura : styles.tarjetaClara} ${indice === paso ? styles.tarjetaActiva : ""}`}
            style={{ left: `calc(50% + ${(indice - paso) * 92.3}cqw)` }}
            aria-hidden={indice !== paso}
          >
            <div className={styles.icono}>
              <img src={ICONOS[tarjeta.icono]} alt="" className={styles.iconoImagen} />
            </div>
            <h1 className={styles.titulo}>{tarjeta.titulo}</h1>
            <p className={styles.texto}>{tarjeta.texto}</p>
          </section>
        ))}
      </div>

      <div className={styles.puntos} aria-label={`Paso ${paso + 1} de 3`}>
        {TARJETAS.map((tarjeta, indice) => (
          <span
            key={tarjeta.titulo}
            className={`${styles.punto} ${indice === paso ? styles.puntoActivo : ""}`}
          />
        ))}
      </div>

      <button
        type="button"
        className={`${styles.continuar} ${paso === 2 ? styles.empezar : ""}`}
        onClick={() => (paso === 2 ? onFinish() : setPaso(paso + 1))}
      >
        {paso === 2 ? "Empezar" : "Continuar"}
      </button>

      {paso > 0 && (
        <button type="button" className={styles.volver} onClick={() => setPaso(paso - 1)}>
          Volver
        </button>
      )}
    </main>
  );
}
