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
  /* Enlace de una publicación de otra persona guardada solo como copia local. */
  urlOrigen?: string;
  /* Quién publicó la foto, para comprobar si sigue disponible. */
  origenAutorUid?: string;
  /* Nombre y foto del autor original, para no mostrarla nunca como propia. */
  origenAutorNombre?: string;
  origenAutorFotoUrl?: string | null;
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
  /* Enlace de la publicación ajena. Sirve para ver la copia aunque se pierda
   * el archivo local, sin volver a subirla nunca como si fuera nuestra. */
  urlOrigen?: string;
} & DatosExtraToma;

const CLAVE_TOMAS = "cenit:tomas";
const CARPETA = "tomas";

/* Enlaces de fotos guardadas de otros usuarios, por nombre de archivo local. */
const urlsOrigen = new Map<string, string>();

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
    if (!Array.isArray(datos)) return [];
    const tomas = datos as TomaGuardada[];
    urlsOrigen.clear();
    for (const toma of tomas) {
      if (toma.origenCompartidaId && toma.urlOrigen) {
        urlsOrigen.set(toma.archivo, toma.urlOrigen);
      }
    }
    return tomas;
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
    /* Una copia guardada de otra persona se ve con el enlace de su
     * publicación, nunca con un archivo de nuestra carpeta. */
    const guardadas = await obtenerTomas().catch(() => []);
    const copia = guardadas.find((toma) => toma.archivo === archivo);
    if (copia?.urlOrigen) return copia.urlOrigen;
    if (copia?.origenCompartidaId) {
      /* Las copias antiguas se subieron por error a nuestra nube. Aunque el
       * archivo local falte, esa foto ajena no se muestra como propia. */
      throw error;
    }
    const original = urlsOrigen.get(archivo);
    if (original) return original;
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

  /* Una copia de otra persona nunca se publica como nuestra; de ella solo se
   * actualiza la referencia para verse igual en todos los dispositivos. */
  if (actualizada.origenCompartidaId) {
    try {
      const { guardarReferenciaCompartida } = await import("./nube");
      void guardarReferenciaCompartida(actualizada);
    } catch (error) {
      console.warn("[CENIT] no se pudo actualizar la referencia compartida:", error);
    }
    return actualizada;
  }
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
  subirNube = true,
): Promise<TomaGuardada> {
  /* En la web (iOS/Safari) una foto de otra persona se guarda como referencia:
   * intentar descargarla con fetch falla por CORS. En Android sí se conserva
   * una copia local para verla sin conexión. */
  const descargarCopia = !extra.urlOrigen || Capacitor.isNativePlatform();
  const base64 = descargarCopia || subirNube ? await aBase64(foto) : null;
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const archivo = `${id}.jpg`;

  if (descargarCopia && base64 !== null) {
    try {
      await Filesystem.writeFile({
        path: `${CARPETA}/${archivo}`,
        data: base64,
        directory: Directory.Data,
        recursive: true,
      });
    } catch (error) {
      /* En Safari la carpeta interna puede fallar; la foto sigue a salvo en la
       * nube y se verá con su enlace. En Android se mantiene el comportamiento
       * de siempre: si no se puede guardar, no se da por guardada. */
      if (Capacitor.isNativePlatform()) throw error;
      console.warn("[CENIT] no se pudo hacer la copia local; se usará la nube:", error);
    }
  }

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

  /* Solo se suben las fotos creadas por esta cuenta. Las copias de fotos de
   * otras personas se quedan aquí, nunca en nuestra carpeta de la nube. */
  if (subirNube && !nueva.origenCompartidaId && base64 !== null) {
    void import("./nube")
      .then(({ subirToma }) => subirToma(nueva, base64))
      .catch((error) =>
        console.warn("[CENIT] la toma se guardó pero no se pudo subir:", error),
      );
  }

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

  /* De una copia ajena se quita solo nuestra referencia: nunca se borra la
   * foto del amigo ni se publica como si fuera nuestra. */
  if (borrada.origenCompartidaId) {
    try {
      const { borrarReferenciaCompartida } = await import("./nube");
      await borrarReferenciaCompartida(borrada);
    } catch (error) {
      console.warn("[CENIT] no se pudo quitar la referencia compartida:", error);
    }
    return;
  }

  /* Esperamos a la nube antes de cerrar el detalle: así la publicación ya no
   * aparece para los amigos cuando la pantalla vuelve a cargar sus fotos. */
  try {
    const { borrarTomaDeNube } = await import("./nube");
    await borrarTomaDeNube(borrada);
  } catch (error) {
    console.warn("[CENIT] no se pudo borrar la copia de la nube:", error);
  }

}
