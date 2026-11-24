import type { MediaMetadata } from "@capacitor/camera";
import { Geolocation } from "@capacitor/geolocation";

import type { DatosExtraToma } from "./guardado";

const SIN_UBICACION = "Sin ubicación";

function comoCoordenadas(lat: number, lon: number): string {
  return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
}

export type Lugar = { nombre: string; ciudad: string };

/* Busca el nombre de la calle o zona y la ciudad en OpenStreetMap. */
export async function lugarDe(lat: number, lon: number): Promise<Lugar> {
  const control = new AbortController();
  const temporizador = window.setTimeout(() => control.abort(), 7000);

  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lon));
    url.searchParams.set("zoom", "18");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "es");

    const respuesta = await fetch(url, { signal: control.signal });
    if (!respuesta.ok) throw new Error(`OpenStreetMap respondió ${respuesta.status}`);

    const datos: unknown = await respuesta.json();
    if (typeof datos !== "object" || datos === null) throw new Error("Respuesta no válida");

    const info = datos as { address?: Record<string, string>; display_name?: string };
    const direccion = info.address ?? {};
    const nombre =
      direccion.road ??
      direccion.pedestrian ??
      direccion.footway ??
      direccion.suburb ??
      direccion.neighbourhood ??
      direccion.city ??
      direccion.town ??
      direccion.village ??
      direccion.municipality ??
      direccion.county;
    const ciudad =
      direccion.city ?? direccion.town ?? direccion.village ?? direccion.municipality ?? "";

    return {
      nombre: nombre?.trim() || info.display_name?.split(",")[0]?.trim() || comoCoordenadas(lat, lon),
      ciudad: ciudad.trim(),
    };
  } finally {
    window.clearTimeout(temporizador);
  }
}

/* Las tomas siguen guardando un solo texto con el nombre del lugar. */
async function nombreDelLugar(lat: number, lon: number): Promise<string> {
  return (await lugarDe(lat, lon)).nombre;
}

/* Recoge datos técnicos de la cámara y el lugar donde se hizo la foto. */
export async function obtenerContexto(metadata?: MediaMetadata): Promise<DatosExtraToma> {
  const extra: DatosExtraToma = {};

  if (metadata?.resolution) extra.resolucion = metadata.resolution;
  if (metadata?.format) extra.formato = metadata.format;
  if (metadata?.exif) extra.exif = metadata.exif;
  console.info(
    "[CENIT] metadatos cámara:",
    extra.resolucion ?? "desconocida",
    extra.formato ?? "desconocido",
    "exif:",
    Boolean(extra.exif),
  );

  try {
    const actual = await Geolocation.checkPermissions();
    const permiso =
      actual.location === "granted"
        ? actual
        : await Geolocation.requestPermissions({ permissions: ["location"] });

    if (permiso.location !== "granted") {
      extra.lugar = SIN_UBICACION;
      return extra;
    }

    const posicion = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 0,
    });

    extra.lat = posicion.coords.latitude;
    extra.lon = posicion.coords.longitude;

    try {
      extra.lugar = await nombreDelLugar(extra.lat, extra.lon);
    } catch (error) {
      console.warn("[CENIT] nombre de lugar no disponible:", error);
      extra.lugar = comoCoordenadas(extra.lat, extra.lon);
    }

    console.info("[CENIT] lugar registrado:", extra.lugar, extra.lat, extra.lon);
  } catch (error) {
    console.warn("[CENIT] ubicación no disponible:", error);
    extra.lugar =
      extra.lat !== undefined && extra.lon !== undefined
        ? comoCoordenadas(extra.lat, extra.lon)
        : SIN_UBICACION;
  }

  return extra;
}
