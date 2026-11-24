import { useEffect } from "react";

import styles from "./AnimacionInicioScreen.module.css";

type AnimacionInicioScreenProps = {
  onFinish: () => void;
};

/* Una vuelta lenta al círculo grande y una pausa muy breve antes de la Home. */
const DURACION_MS = 3500;

export function AnimacionInicioScreen({ onFinish }: AnimacionInicioScreenProps) {
  useEffect(() => {
    const temporizador = window.setTimeout(onFinish, DURACION_MS);
    return () => window.clearTimeout(temporizador);
  }, [onFinish]);

  return (
    <main className={styles.pantalla}>
      <div className={styles.escena}>
        <div className={styles.centro}>
          <div className={styles.arcoGrande} aria-hidden="true" />

          <div className={styles.orbita} aria-hidden="true">
            <div className={styles.giroResplandor}>
              <div className={styles.resplandor} />
            </div>
            <div className={styles.giroSol}>
              <div className={styles.sol}>
                <div className={styles.punto} />
              </div>
            </div>
          </div>

          <span className={styles.titulo}>CENIT</span>
        </div>
      </div>
    </main>
  );
}
