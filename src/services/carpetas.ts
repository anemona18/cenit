import { Preferences } from "@capacitor/preferences";

import { claveMigracion, clavePorCuenta, uidDeCuenta } from "./cuenta";

/* Carpeta hecha por el usuario. Guarda los ids de las tomas que contiene. */
export type Carpeta = {
  id: string;
  nombre: string;
  tomas: string[];
};

const CLAVE_CARPETAS = "cenit:carpetas";

/* Igual que las fotos: cada cuenta ve solo sus carpetas. */
async function leerValorCarpetas(): Promise<string | null> {
  const clave = clavePorCuenta(CLAVE_CARPETAS);
  const { value } = await Preferences.get({ key: clave });
  if (value || !uidDeCuenta()) return value;

  const { value: migrado } = await Preferences.get({ key: claveMigracion(CLAVE_CARPETAS) });
  if (migrado === "true") return null;

  const anterior = await Preferences.get({ key: CLAVE_CARPETAS });
  if (!anterior.value) return null;
  await Preferences.set({ key: clave, value: anterior.value });
  await Preferences.set({ key: claveMigracion(CLAVE_CARPETAS), value: "true" });
  console.info("[CENIT] carpetas anteriores separadas por cuenta");
  return anterior.value;
}

export async function obtenerCarpetas(): Promise<Carpeta[]> {
  const value = await leerValorCarpetas();
  if (!value) return [];
  try {
    const datos: unknown = JSON.parse(value);
    if (!Array.isArray(datos)) return [];
    return datos.filter((carpeta): carpeta is Carpeta => {
      if (!carpeta || typeof carpeta !== "object") return false;
      const posible = carpeta as Partial<Carpeta>;
      return (
        typeof posible.id === "string" &&
        typeof posible.nombre === "string" &&
        Array.isArray(posible.tomas)
      );
    });
  } catch (error) {
    console.error("[CENIT] no se pudieron leer las carpetas:", error);
    return [];
  }
}

async function guardarCarpetas(carpetas: Carpeta[]): Promise<void> {
  await Preferences.set({ key: clavePorCuenta(CLAVE_CARPETAS), value: JSON.stringify(carpetas) });
  console.info("[CENIT] carpetas guardadas:", carpetas.length);
}

export async function crearCarpeta(nombre: string, tomas: string[] = []): Promise<Carpeta> {
  const carpeta: Carpeta = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    nombre: nombre.trim(),
    tomas: [...tomas],
  };
  const carpetas = await obtenerCarpetas();
  carpetas.push(carpeta);
  await guardarCarpetas(carpetas);
  return carpeta;
}

export async function renombrarCarpeta(id: string, nombre: string): Promise<void> {
  const carpetas = await obtenerCarpetas();
  const indice = carpetas.findIndex((carpeta) => carpeta.id === id);
  if (indice < 0) return;
  carpetas[indice] = { ...carpetas[indice], nombre: nombre.trim() || carpetas[indice].nombre };
  await guardarCarpetas(carpetas);
}

export async function borrarCarpeta(id: string): Promise<void> {
  const carpetas = await obtenerCarpetas();
  await guardarCarpetas(carpetas.filter((carpeta) => carpeta.id !== id));
}

/* Añade o quita una toma de una carpeta, sin tocar las fotos. */
export async function alternarTomaEnCarpeta(idCarpeta: string, idToma: string): Promise<void> {
  const carpetas = await obtenerCarpetas();
  const indice = carpetas.findIndex((carpeta) => carpeta.id === idCarpeta);
  if (indice < 0) return;
  const tomas = carpetas[indice].tomas;
  carpetas[indice] = {
    ...carpetas[indice],
    tomas: tomas.includes(idToma) ? tomas.filter((id) => id !== idToma) : [...tomas, idToma],
  };
  await guardarCarpetas(carpetas);
}

/* Añade varias tomas de una vez, sin quitar las que ya estuvieran. */
export async function anadirTomasACarpeta(idCarpeta: string, idsTomas: string[]): Promise<void> {
  const carpetas = await obtenerCarpetas();
  const indice = carpetas.findIndex((carpeta) => carpeta.id === idCarpeta);
  if (indice < 0) return;
  const tomas = carpetas[indice].tomas;
  carpetas[indice] = {
    ...carpetas[indice],
    tomas: [...new Set([...tomas, ...idsTomas])],
  };
  await guardarCarpetas(carpetas);
}
