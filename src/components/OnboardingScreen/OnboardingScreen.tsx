import { useState } from "react";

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
/* Posiciones del sol en cada frame (sobre 440 x 956). */
const SOLES = [
  { left: "6.14%", top: "22.9%" },
  { left: "40.23%", top: "17.9%" },
  { left: "73.18%", top: "22.6%" },
];

export function OnboardingScreen({ onFinish }: OnboardingScreenProps) {
  const [paso, setPaso] = useState(0);

  return (
    <main
      className={styles.pantalla}
      style={{ backgroundImage: `url(${FONDOS[paso]})` }}
    >
      {/* Arco grande y sol de los frames de Figma ("Ellipse del fondo on"). */}
      <div className={styles.arco} aria-hidden="true" />

      <div className={styles.solDecorativo} style={SOLES[paso]} aria-hidden="true">
        <div className={styles.puntoSol} />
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
            className={`${styles.tarjeta} ${tarjeta.oscura ? styles.tarjetaOscura : styles.tarjetaClara}`}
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
