import { useRef, useState, type ReactNode } from "react";
import {
  Camera,
  EncodingType,
  MediaTypeSelection,
  type MediaResult,
} from "@capacitor/camera";

import { obtenerContexto } from "../../services/contexto";
import type { DatosExtraToma } from "../../services/guardado";

import flechaIcono from "../../assets/figma/reflexion-flecha.svg";
import camaraIcono from "../../assets/figma/amigos-icono-camara.svg";

import styles from "./CameraScreen.module.css";

type CameraScreenProps = {
  onBack: () => void;
  onOk: (photo: string, extra: DatosExtraToma) => void;
};

type Fuente = "camara" | "galeria";

/* La miniatura de la galería puede venir como base64 sin prefijo. */
function fuenteDe(foto: MediaResult): string | null {
  if (foto.webPath) return foto.webPath;
  if (!foto.thumbnail) return null;
  const formato = foto.metadata?.format?.toLowerCase();
  const mime = formato === "png" ? "image/png" : formato === "gif" ? "image/gif" : "image/jpeg";
  return `data:${mime};base64,${foto.thumbnail}`;
}

/* Icono de imagen para “Elegir de la galería”, en el trazo fino de CENIT. */
function IconoGaleria(): ReactNode {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true">
      <rect
        x="3.25"
        y="5.25"
        width="17.5"
        height="13.5"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="9" cy="10" r="1.6" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M4.6 17.4l4.3-4.3a1.6 1.6 0 0 1 2.26 0l4.2 4.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.4 15.1l1.6-1.6a1.6 1.6 0 0 1 2.26 0l2 2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Elige entre hacer la foto con la cámara o subirla desde la galería. */
export function CameraScreen({ onBack, onOk }: CameraScreenProps): ReactNode {
  const abriendo = useRef(false);
  const [cargando, setCargando] = useState<Fuente | null>(null);

  const terminar = () => {
    abriendo.current = false;
    setCargando(null);
  };

  const abrirCamara = async () => {
    if (abriendo.current) return;
    abriendo.current = true;
    setCargando("camara");

    try {
      const resultado = await Camera.takePhoto({
        quality: 85,
        encodingType: EncodingType.JPEG,
        correctOrientation: true,
        saveToGallery: false,
        editable: "no",
        includeMetadata: true,
      });
      const extra = await obtenerContexto(resultado.metadata, "actual");
      const fuente = fuenteDe(resultado);
      if (!fuente) {
        terminar();
        return;
      }
      onOk(fuente, extra);
    } catch {
      /* Cancelar la cámara no es un error: se vuelve a la elección. */
      terminar();
    }
  };

  const elegirGaleria = async () => {
    if (abriendo.current) return;
    abriendo.current = true;
    setCargando("galeria");

    try {
      const resultado = await Camera.chooseFromGallery({
        mediaType: MediaTypeSelection.Photo,
        allowMultipleSelection: false,
        limit: 1,
        includeMetadata: true,
        correctOrientation: true,
        quality: 90,
        editable: "no",
      });
      const foto = resultado.results?.[0];
      if (!foto) {
        terminar();
        return;
      }
      const fuente = fuenteDe(foto);
      if (!fuente) {
        terminar();
        return;
      }
      /* La ubicación sale del GPS de la propia foto; si no trae, queda sin ubicación. */
      const extra = await obtenerContexto(foto.metadata, "foto", fuente);
      onOk(fuente, extra);
    } catch {
      /* Cancelar la galería tampoco es un error. */
      terminar();
    }
  };

  return (
    <main className={styles.screen} aria-labelledby="crear-titulo">
      <button type="button" className={styles.back} onClick={onBack} aria-label="Volver">
        <img src={flechaIcono} alt="" aria-hidden="true" />
      </button>

      <div className={styles.contenido}>
        <div className={styles.cabecera}>
          <h1 id="crear-titulo" className={styles.titulo}>
            Añadir una foto
          </h1>
          <p className={styles.subtitulo}>
            Hazla ahora con la cámara o elige una que ya tengas en el móvil.
          </p>
        </div>

        <div className={styles.opciones} aria-busy={cargando !== null}>
          <button
            type="button"
            className={styles.opcion}
            onClick={() => void abrirCamara()}
            disabled={cargando !== null}
          >
            <span className={styles.iconoCaja}>
              <img src={camaraIcono} alt="" aria-hidden="true" />
            </span>
            <span className={styles.opcionTexto}>
              <strong>Hacer una foto</strong>
              <small>
                {cargando === "camara" ? "Abriendo la cámara…" : "Se abre la cámara del móvil"}
              </small>
            </span>
            <span className={styles.flecha} aria-hidden="true">
              ›
            </span>
          </button>

          <button
            type="button"
            className={styles.opcion}
            onClick={() => void elegirGaleria()}
            disabled={cargando !== null}
          >
            <span className={styles.iconoCaja}>
              <IconoGaleria />
            </span>
            <span className={styles.opcionTexto}>
              <strong>Elegir de la galería</strong>
              <small>
                {cargando === "galeria"
                  ? "Abriendo la galería…"
                  : "Sube una foto hecha con otra cámara"}
              </small>
            </span>
            <span className={styles.flecha} aria-hidden="true">
              ›
            </span>
          </button>
        </div>

        <p className={styles.nota}>
          Si la foto guarda su ubicación, el recuerdo aparecerá en el mapa donde se hizo.
        </p>
      </div>
    </main>
  );
}
