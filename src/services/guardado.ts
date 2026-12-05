import { Capacitor } from "@capacitor/core";
import { FileTransfer } from "@capacitor/file-transfer";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Preferences } from "@capacitor/preferences";

import { claveMigracion, clavePorCuenta, uidDeCuenta } from "./cuenta";

/* Datos que se recogen al hacer la foto. Las tomas antiguas no los tienen. */
export type DatosExtraToma = {
  lat?: number;
  lon?: number;
  lugar?: string;
  resolucion?: string;
  formato?: string;
  exif?: string | Record<string, unknown>;
};

export type Comentario = {
  id: string;
  autor: string;
  texto: string;
  fecha: string;
};

export type TomaGuardada = {
  id: string;
  archivo: string;
  reflexion: string;
  compartir: boolean;
  fecha: string;
  meGusta?: boolean;
  guardado?: boolean;
  comentarios?: Comentario[];
  /* Si viene de Amigos, guardamos de qué publicación salió para no repetirla. */
  origenCompartidaId?: string;
} & DatosExtraToma;

const CLAVE_TOMAS = "cenit:tomas";
const CARPETA = "tomas";

/* Las fotos siguen en la misma carpeta del móvil, pero la lista de cada
 * cuenta se guarda aparte para que no se suban a la cuenta equivocada. */
async function leerValorTomas(): Promise<string | null> {
  const clave = clavePorCuenta(CLAVE_TOMAS);
  const { value } = await Preferences.get({ key: clave });
  if (value || !uidDeCuenta()) return value;

  const { value: migrado } = await Preferences.get({ key: claveMigracion(CLAVE_TOMAS) });
  if (migrado === "true") return null;

  const anterior = await Preferences.get({ key: CLAVE_TOMAS });
  if (!anterior.value) return null;
  await Preferences.set({ key: clave, value: anterior.value });
  await Preferences.set({ key: claveMigracion(CLAVE_TOMAS), value: "true" });
  return anterior.value;
}

/* La foto puede llegar como data:image o como ruta local de Capacitor. */
export async function aBase64(origen: string): Promise<string> {
  if (origen.startsWith("data:")) {
    const coma = origen.indexOf(",");
    if (coma === -1) throw new Error("Imagen no válida");
    return origen.slice(coma + 1);
  }

  /* En el móvil se descarga de forma nativa: Firebase Storage no manda CORS
   * para el WebView y un fetch normal daría "Failed to fetch".
   * La cámara devuelve https://localhost/_capacitor_file_/..., que es un
   * archivo del propio WebView y debe leerse con fetch, no descargarse. */
  const archivoDelWebview = /^https?:\/\/localhost\//.test(origen);
  if (
    Capacitor.isNativePlatform() &&
    /^https?:\/\//.test(origen) &&
    !archivoDelWebview
  ) {
    const temporal = `descarga-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    const ruta = `${CARPETA}/${temporal}`;
    /* En Android 8 de Capacitor mkdir falla si la carpeta ya está creada. */
    await Filesystem.mkdir({ path: CARPETA, directory: Directory.Data, recursive: true }).catch(
      () => undefined,
    );
    const { uri } = await Filesystem.getUri({ path: ruta, directory: Directory.Data });
    try {
      await FileTransfer.downloadFile({
        url: origen,
        path: uri,
        shouldEncodeUrlParams: false,
      });
      const leido = await Filesystem.readFile({
        path: ruta,
        directory: Directory.Data,
      });
      if (typeof leido.data !== "string") {
        throw new Error("No se pudo leer la foto descargada");
      }
      return leido.data;
    } finally {
      await Filesystem.deleteFile({ path: ruta, directory: Directory.Data }).catch(
        () => undefined,
      );
    }
  }

  const respuesta = await fetch(origen);
  if (!respuesta.ok) throw new Error(`No se pudo leer la imagen (${respuesta.status})`);
  const blob = await respuesta.blob();

  return await new Promise<string>((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => {
      const resultado = lector.result;
      if (typeof resultado === "string") {
        resolver(resultado.split(",")[1] ?? "");
      } else {
        rechazar(new Error("No se pudo convertir la imagen"));
      }
    };
    lector.onerror = () => rechazar(new Error("No se pudo convertir la imagen"));
    lector.readAsDataURL(blob);
  });
}

/* Para futuras fases: devuelve todas las tomas guardadas. */
export async function obtenerTomas(): Promise<TomaGuardada[]> {
  const value = await leerValorTomas();
  if (!value) return [];
  try {
    const datos: unknown = JSON.parse(value);
    return Array.isArray(datos) ? (datos as TomaGuardada[]) : [];
  } catch {
    return [];
  }
}

/* Devuelve la foto privada lista para mostrar en un <img>. */
export async function urlDeToma(archivo: string): Promise<string> {
  try {
    const { data } = await Filesystem.readFile({
      path: `${CARPETA}/${archivo}`,
      directory: Directory.Data,
    });
    return `data:image/jpeg;base64,${data}`;
  } catch (error) {
    /* En Safari el almacenamiento interno puede fallar. En la web pedimos a
     * Firebase un enlace directo a la foto; Android sigue igual que siempre. */
    if (Capacitor.isNativePlatform()) throw error;
    const { enlaceDeToma } = await import("./nube");
    const enlace = await enlaceDeToma(archivo);
    if (enlace) return enlace;
    throw error;
  }
}

/* Actualiza cualquier dato editable de una toma ya guardada. */
export async function actualizarDatosToma(
  id: string,
  cambios: Partial<TomaGuardada>,
): Promise<TomaGuardada | null> {
  const tomas = await obtenerTomas();
  const indice = tomas.findIndex((toma) => toma.id === id);
  if (indice < 0) return null;

  const actualizada: TomaGuardada = { ...tomas[indice], ...cambios };
  tomas[indice] = actualizada;
  await Preferences.set({ key: clavePorCuenta(CLAVE_TOMAS), value: JSON.stringify(tomas) });

  /* El cambio tambien se refleja en la nube. Si no hay internet, la copia
   * local sigue siendo la correcta y se subira en la proxima sincronizacion. */
  try {
    const { actualizarTomaEnNube } = await import("./nube");
    void actualizarTomaEnNube(actualizada);
  } catch (error) {
    console.warn("[CENIT] no se pudo actualizar en la nube:", error);
  }

  return actualizada;
}

/* Permite corregir el lugar de una toma, también de las antiguas. */
export async function actualizarLugar(id: string, lugar: string): Promise<TomaGuardada | null> {
  return actualizarDatosToma(id, { lugar: lugar.trim() || "Sin ubicación" });
}

/* Permite volver a escribir la reflexión después de guardar la foto. */
export async function actualizarReflexion(
  id: string,
  reflexion: string,
): Promise<TomaGuardada | null> {
  return actualizarDatosToma(id, { reflexion: reflexion.trim() });
}

/* Permite cambiar una foto privada a compartida y al revés. */
export async function actualizarCompartir(
  id: string,
  compartir: boolean,
): Promise<TomaGuardada | null> {
  return actualizarDatosToma(id, { compartir });
}

/* Guarda la foto en archivos privados y el resto de datos en preferencias. */
export async function guardarToma(
  foto: string,
  reflexion: string,
  compartir: boolean,
  extra: DatosExtraToma = {},
): Promise<TomaGuardada> {
  const base64 = await aBase64(foto);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const archivo = `${id}.jpg`;

  await Filesystem.writeFile({
    path: `${CARPETA}/${archivo}`,
    data: base64,
    directory: Directory.Data,
    recursive: true,
  });

  const nueva: TomaGuardada = {
    id,
    archivo,
    reflexion,
    compartir,
    fecha: new Date().toISOString(),
    ...extra,
  };
  const tomas = await obtenerTomas();
  tomas.push(nueva);
  await Preferences.set({ key: clavePorCuenta(CLAVE_TOMAS), value: JSON.stringify(tomas) });

  /* La foto ya está a salvo en el móvil: la subida va en segundo plano para
   * que el botón de Guardar responda al instante. */
  void import("./nube")
    .then(({ subirToma }) => subirToma(nueva, base64))
    .catch((error) =>
      console.warn("[CENIT] la toma se guardó en el móvil pero no se pudo subir:", error),
    );

  return nueva;
}

/* Quita una foto de "Mis fotos guardadas", también su archivo privado. */
export async function borrarToma(id: string): Promise<void> {
  const tomas = await obtenerTomas();
  const borrada = tomas.find((toma) => toma.id === id);
  if (!borrada) return;

  await Preferences.set({
    key: clavePorCuenta(CLAVE_TOMAS),
    value: JSON.stringify(tomas.filter((toma) => toma.id !== id)),
  });
  await Filesystem.deleteFile({
    path: `${CARPETA}/${borrada.archivo}`,
    directory: Directory.Data,
  }).catch(() => undefined);

  /* Esperamos a la nube antes de cerrar el detalle: así la publicación ya no
   * aparece para los amigos cuando la pantalla vuelve a cargar sus fotos. */
  try {
    const { borrarTomaDeNube } = await import("./nube");
    await borrarTomaDeNube(borrada);
  } catch (error) {
    console.warn("[CENIT] no se pudo borrar la copia de la nube:", error);
  }

}
