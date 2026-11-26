import { useEffect, useState, type ReactNode } from "react";

import google from "../../assets/figma/google-icono.png";

import styles from "./TransicionRegistroScreen.module.css";

type TransicionRegistroScreenProps = {
  onFinish: () => void;
};

/* Duración del viaje de los círculos desde Inicio 0 hasta Inicio 1. */
const DURACION_MS = 1200;

/**
 * Escena que solo se ve después de entrar con Google desde Inicio 0.
 * No dibuja círculos nuevos: usa los mismos de Inicio 0 y los desplaza
 * hasta las posiciones de Inicio 1 antes de dejar paso a la animación.
 */
export function TransicionRegistroScreen({ onFinish }: TransicionRegistroScreenProps): ReactNode {
  const [movido, setMovido] = useState(false);

  useEffect(() => {
    /* Un frame después para que el navegador pinte primero la posición inicial
     * y así la transición se vea en vez de saltar directamente al final. */
    const frame = window.requestAnimationFrame(() => setMovido(true));
    const temporizador = window.setTimeout(onFinish, DURACION_MS);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(temporizador);
    };
  }, [onFinish]);

  return (
    <main className={styles.pantalla}>
      <div className={`${styles.destello} ${movido ? styles.movido : ""}`} aria-hidden="true" />
      <div className={`${styles.arco} ${movido ? styles.movido : ""}`} aria-hidden="true" />
      <div className={`${styles.sol} ${movido ? styles.movido : ""}`} aria-hidden="true">
        <span className={styles.punto} />
      </div>

      {/* Los botones se quedan un instante mientras los círculos empiezan a moverse. */}
      <button
        type="button"
        className={`${styles.botonGoogle} ${movido ? styles.oculto : ""}`}
        tabIndex={-1}
        aria-hidden="true"
      >
        <img src={google} alt="" className={styles.iconoGoogle} />
        <span className={styles.textoBoton}>Iniciar sesión con Google</span>
      </button>
      <button
        type="button"
        className={`${styles.registro} ${movido ? styles.oculto : ""}`}
        tabIndex={-1}
        aria-hidden="true"
      >
        ¿Nuevo en Cenit? Regístrate
      </button>
    </main>
  );
}
