import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Keyboard } from "@capacitor/keyboard";

import { BottomNav, type TabId } from "../BottomNav/BottomNav";
import { Button } from "../Button/Button";
import { ShareRow } from "../ShareRow/ShareRow";

import montanas from "../../assets/figma/reflexion-montanas.svg";
import fotoPorDefecto from "../../assets/figma/reflexion-foto.png";
import flecha from "../../assets/figma/reflexion-flecha.svg";
import escribir from "../../assets/figma/reflexion-escribir.svg";
import tick from "../../assets/figma/reflexion-tick.svg";

import { obtenerEstadoNotificacionesSociales } from "../../services/amigos";
import styles from "./ReflectionScreen.module.css";

type ReflectionScreenProps = {
  photo: string;
  active: TabId;
  onTabChange: (tab: TabId) => void;
  onBack: () => void;
  onSave: (reflexion: string, compartir: boolean) => void;
};

export function ReflectionScreen({
  photo,
  active,
  onTabChange,
  onBack,
  onSave,
}: ReflectionScreenProps): ReactNode {
  const [reflexion, setReflexion] = useState("");
  const [shared, setShared] = useState(false);
  const [tecladoVisible, setTecladoVisible] = useState(false);
  const [proporcionFoto, setProporcionFoto] = useState(0.774);
  const [amigosConNovedad, setAmigosConNovedad] = useState(false);
  useEffect(() => {
    void obtenerEstadoNotificacionesSociales()
      .then((e) => setAmigosConNovedad(e.totalNovedadesMenu > 0))
      .catch(() => undefined);
  }, []);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const textoRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const origen = photo || fotoPorDefecto;
    const imagen = new Image();
    imagen.onload = () => {
      if (imagen.naturalWidth && imagen.naturalHeight) {
        setProporcionFoto(imagen.naturalWidth / imagen.naturalHeight);
      }
    };
    imagen.src = origen;
  }, [photo]);

  useEffect(() => {
    let montado = true;
    const listeners: Array<Awaited<ReturnType<typeof Keyboard.addListener>>> = [];

    void (async () => {
      const show = await Keyboard.addListener("keyboardWillShow", () => {
        setTecladoVisible(true);
        /* Con adjustResize la ventana ya se encogió: movemos solo el área
           desplazable para que el texto no quede tapado, sin mover la página. */
        requestAnimationFrame(() => {
          const area = scrollAreaRef.current;
          const texto = textoRef.current;
          if (!area || !texto) return;
          const areaRect = area.getBoundingClientRect();
          const textoRect = texto.getBoundingClientRect();
          const margen = 12;
          if (textoRect.top < areaRect.top + margen) {
            area.scrollTop -= areaRect.top + margen - textoRect.top;
          } else if (textoRect.bottom > areaRect.bottom - margen) {
            area.scrollTop += textoRect.bottom - (areaRect.bottom - margen);
          }
        });
      });
      const hide = await Keyboard.addListener("keyboardWillHide", () => setTecladoVisible(false));
      listeners.push(show, hide);
      if (!montado) listeners.forEach((listener) => listener.remove());
    })();

    return () => {
      montado = false;
      listeners.forEach((listener) => listener.remove());
    };
  }, []);

  return (
    <main className={styles.screen}>
      <img className={styles.montanas} src={montanas} alt="" aria-hidden="true" />

      {/* Zona desplazable: permite llegar a los botones sin que el menu los tape. */}
      <div className={styles.scrollArea} ref={scrollAreaRef}>
        {/* La flecha va con el contenido; con el teclado abierto se ancla arriba. */}
        <div
          className={`${styles.backWrapper} ${tecladoVisible ? styles.backWrapperFijo : ""}`}
        >
          <button type="button" className={styles.back} onClick={onBack} aria-label="Volver">
            <img src={flecha} alt="" aria-hidden="true" />
          </button>
        </div>

        <div className={styles.contenido}>
          <div
            className={styles.foto}
            style={{ "--proporcion-foto": proporcionFoto } as CSSProperties}
          >
            <img src={photo || fotoPorDefecto} alt="Tu foto del día" />
          </div>

          <div className={styles.cajaEditar}>
            <div className={styles.cajaReflexion}>
              <p>Tu reflexión del día</p>
              <textarea
                ref={textoRef}
                className={styles.texto}
                value={reflexion}
                onChange={(event) => setReflexion(event.target.value)}
                placeholder="¿Como te sientes hoy?"
                aria-label="Tu reflexión del día"
              />
              <img className={styles.iconoEscribir} src={escribir} alt="" aria-hidden="true" />
            </div>

            <ShareRow shared={shared} onChange={setShared} />

            <div className={styles.botones}>
              <Button variant="secondary" onClick={onBack}>
                Repetir
              </Button>
              <Button
                variant="primary"
                data-guia="guardar"
                onClick={() => onSave(reflexion, shared)}
              >
                <img src={tick} alt="" aria-hidden="true" />
                Guardar
              </Button>
            </div>
          </div>
        </div>
      </div>

      {!tecladoVisible && (
        <div className={styles.navWrapper}>
          <BottomNav active={active} onChange={onTabChange} amigosConNovedad={amigosConNovedad} />
        </div>
      )}
    </main>
  );
}
