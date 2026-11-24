import { useEffect, useRef, type ReactNode } from "react";
import { Camera, EncodingType } from "@capacitor/camera";

import { obtenerContexto } from "../../services/contexto";
import type { DatosExtraToma } from "../../services/guardado";

import styles from "./CameraScreen.module.css";

type CameraScreenProps = {
  onBack: () => void;
  onOk: (photo: string, extra: DatosExtraToma) => void;
};

/** Abre la camara nativa en cuanto se entra, sin interfaz intermedia. */
export function CameraScreen({ onBack, onOk }: CameraScreenProps): ReactNode {
  const launched = useRef(false);

  useEffect(() => {
    if (launched.current) return;
    launched.current = true;

    const openCamera = async () => {
      try {
        const result = await Camera.takePhoto({
          quality: 85,
          encodingType: EncodingType.JPEG,
          correctOrientation: true,
          saveToGallery: false,
          editable: "no",
          includeMetadata: true,
        });
        const extra = await obtenerContexto(result.metadata);
        const source = result.webPath
          ?? (result.thumbnail ? `data:image/jpeg;base64,${result.thumbnail}` : null);
        if (source) onOk(source, extra);
        else onBack();
      } catch {
        onBack();
      }
    };

    void openCamera();
  }, [onBack, onOk]);

  return <main className={styles.screen} aria-label="Abriendo la cámara" />;
}
