import { useState, type ReactNode } from "react";

import { mensajeDeErrorAcceso } from "../../services/auth";
import google from "../../assets/figma/google-icono.png";

import styles from "./Inicio0Screen.module.css";

type Inicio0ScreenProps = {
  onIniciarSesion: () => Promise<void>;
};

/** Pantalla "Inicio 0" de Figma: acceso real con Google antes de la animación. */
export function Inicio0Screen({ onIniciarSesion }: Inicio0ScreenProps): ReactNode {
  const [mensaje, setMensaje] = useState("");
  const [entrando, setEntrando] = useState(false);

  const entrar = async () => {
    if (entrando) return;
    setEntrando(true);
    setMensaje("Abriendo Google…");
    try {
      await onIniciarSesion();
    } catch (error) {
      console.error("[CENIT] error al iniciar sesión:", error);
      setMensaje(mensajeDeErrorAcceso(error));
      setEntrando(false);
    }
  };

  return (
    <main className={styles.pantalla}>
      <div className={styles.destello} aria-hidden="true" />
      <div className={styles.arco} aria-hidden="true" />
      <div className={styles.sol} aria-hidden="true">
        <span className={styles.punto} />
      </div>

      <button
        type="button"
        className={styles.botonGoogle}
        onClick={() => void entrar()}
        disabled={entrando}
        aria-busy={entrando}
      >
        <img src={google} alt="" className={styles.iconoGoogle} />
        <span className={styles.textoBoton}>Iniciar sesión con Google</span>
      </button>

      <button
        type="button"
        className={styles.registro}
        onClick={() => void entrar()}
        disabled={entrando}
      >
        ¿Nuevo en Cenit? Regístrate
      </button>

      <p className={styles.mensaje} role="status" aria-live="polite">
        {mensaje}
      </p>
    </main>
  );
}
