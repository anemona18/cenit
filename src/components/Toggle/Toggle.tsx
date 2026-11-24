import styles from "./Toggle.module.css";
import offIcon from "../../assets/figma/toggle-off.svg";
import onIcon from "../../assets/figma/toggle-on.svg";

type ToggleProps = {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
};

export function Toggle({ checked, onChange, label }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={styles.toggle}
      onClick={() => onChange(!checked)}
    >
      <img src={checked ? onIcon : offIcon} alt="" aria-hidden="true" />
    </button>
  );
}
