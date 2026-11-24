import { useEffect, type ReactNode } from "react";

import tick from "../../assets/figma/notificacion-tick.svg";

import styles from "./NotificationOverlay.module.css";

type NotificationOverlayProps = {
  onClose: () => void;
};

/* Overlay "Notificación" del frame 93:855 de Figma. */
export function NotificationOverlay({ onClose }: NotificationOverlayProps): ReactNode {
  useEffect(() => {
    const temporizador = window.setTimeout(onClose, 3500);
    return () => window.clearTimeout(temporizador);
  }, [onClose]);

  return (
    <div className={styles.overlay} role="status" aria-live="polite">
      <img className={styles.icono} src={tick} alt="" aria-hidden="true" />
      <div className={styles.texto}>
        <p className={styles.titulo}>Toma guardada!</p>
        <p className={styles.detalle}>La encontrarás en tu perfil</p>
      </div>
    </div>
  );
}
