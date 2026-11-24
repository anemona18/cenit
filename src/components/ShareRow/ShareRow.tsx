import { Toggle } from "../Toggle/Toggle";
import shareIcon from "../../assets/figma/icon-compartir-amigos.svg";
import styles from "./ShareRow.module.css";

type ShareRowProps = {
  shared: boolean;
  onChange: (value: boolean) => void;
  glass?: boolean;
};

export function ShareRow({ shared, onChange, glass = false }: ShareRowProps) {
  return (
    <div className={`${styles.row} ${glass ? styles.rowGlass : ""}`}>
      <img className={styles.icon} src={shareIcon} alt="" aria-hidden="true" />
      <div className={styles.copy}>
        <span className={styles.title}>
          {shared ? "Dejar de compartir" : "Compartir con amigos"}
        </span>
        <span className={styles.subtitle}>{shared ? "Visible para tus amigos" : "Solo en tu perfil"}</span>
      </div>
      <Toggle checked={shared} onChange={onChange} label="Compartir con amigos" />
    </div>
  );
}
