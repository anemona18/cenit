import { useEffect } from "react";

import logo from "../../assets/figma/logo-cenit.svg";

import styles from "./SplashScreen.module.css";

type SplashScreenProps = {
  onFinish: () => void;
};

/* El frame "Logo" de Figma pasa al onboarding a los 0,95 s. */
const DURACION_MS = 950;

export function SplashScreen({ onFinish }: SplashScreenProps) {
  useEffect(() => {
    const temporizador = window.setTimeout(onFinish, DURACION_MS);
    return () => window.clearTimeout(temporizador);
  }, [onFinish]);

  return (
    <main className={styles.splash}>
      <img className={styles.logo} src={logo} alt="CENIT" />
    </main>
  );
}
