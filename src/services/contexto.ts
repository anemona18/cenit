import type { MediaMetadata } from "@capacitor/camera";
import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";

import type { DatosExtraToma } from "./guardado";
import { permisoUbicacion } from "./ubicacion";

const SIN_UBICACION = "Sin ubicación";

/*
 * De dónde sale la ubicación de la toma:
 * - "actual": donde está el móvil ahora (foto hecha con la cámara).
 * - "foto": el GPS guardado dentro de la imagen (foto elegida de la galería).
 *   Si la imagen no trae GPS, se deja "Sin ubicación" en vez de suponer.
 */
export type OrigenUbicacion = "actual" | "foto";

function comoCoordenadas(lat: number, lon: number): string {
  return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
}

export type Lugar = { nombre: string; ciudad: string };

/* Un lugar real encontrado en OpenStreetMap, con sus coordenadas. */
export type ResultadoLugar = {
  nombre: string;
  detalle: string;
  lat: number;
  lon: number;
};

/* El nombre visible del lugar, sin repetir toda la dirección. */
function nombreCorto(item: Record<string, unknown>, display: string): string {
  if (typeof item.name === "string" && item.name.trim()) return item.name.trim();
  return display.split(",")[0]?.trim() || "Lugar";
}

/* La dirección que acompaña al nombre, sin volver a poner el nombre. */
function detalleDelLugar(display: string, nombre: string): string {
  const partes = display
    .split(",")
    .map((parte) => parte.trim())
    .filter(Boolean);
  if (partes[0]?.toLowerCase() === nombre.toLowerCase()) partes.shift();
  return partes.join(", ");
}

/*
 * Busca lugares de verdad por su nombre en OpenStreetMap.
 * Devuelve sólo resultados con coordenadas válidas; si algo falla, avisa
 * con un error para que la pantalla no invente ningún lugar.
 */
export async function buscarLugares(consulta: string): Promise<ResultadoLugar[]> {
  const texto = consulta.trim();
  if (texto.length < 2) return [];

  const control = new AbortController();
  const temporizador = window.setTimeout(() => control.abort(), 8000);

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("q", texto);
    url.searchParams.set("limit", "6");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "es");

    const respuesta = await fetch(url, { signal: control.signal });
    if (!respuesta.ok) throw new Error(`OpenStreetMap respondió ${respuesta.status}`);

    const datos: unknown = await respuesta.json();
    if (!Array.isArray(datos)) throw new Error("Respuesta no válida");

    const resultados: ResultadoLugar[] = [];
    for (const dato of datos) {
      if (typeof dato !== "object" || dato === null) continue;
      const item = dato as Record<string, unknown>;
      const lat = Number(item.lat);
      const lon = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      if (lat < -90 || lat > 90 || lon < -180 || lon > 180) continue;

      const display = typeof item.display_name === "string" ? item.display_name.trim() : "";
      const nombre = nombreCorto(item, display);
      resultados.push({
        nombre,
        detalle: detalleDelLugar(display, nombre),
        lat,
        lon,
      });
    }

    return resultados;
  } finally {
    window.clearTimeout(temporizador);
  }
}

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

/* Si no se puede resolver el nombre, al menos quedan las coordenadas reales. */
async function nombreSeguro(lat: number, lon: number): Promise<string> {
  try {
    return await nombreDelLugar(lat, lon);
  } catch (error) {
    console.warn("[CENIT] nombre de lugar no disponible:", error);
    return comoCoordenadas(lat, lon);
  }
}

/* El EXIF puede venir como objeto o como texto JSON, y sus campos a veces
 * traen el valor dentro de "description". */
function textoExif(valor: unknown): string {
  if (typeof valor === "string") return valor.trim();
  if (typeof valor === "number" && Number.isFinite(valor)) return String(valor);
  if (Array.isArray(valor)) return valor.map(textoExif).filter(Boolean).join(",");
  if (valor && typeof valor === "object" && "description" in valor) {
    return textoExif((valor as { description: unknown }).description);
  }
  return "";
}

/* Convierte "40/1", "26/1" o "15.5" en un número. */
function numeroDeRacional(texto: string): number | null {
  const limpio = texto.trim();
  if (!limpio) return null;
  const [arriba, abajo] = limpio.split("/");
  const numero = Number(arriba);
  const divisor = abajo === undefined ? 1 : Number(abajo);
  if (!Number.isFinite(numero) || !Number.isFinite(divisor) || divisor === 0) return null;
  return numero / divisor;
}

/* Acepta grados decimales o el formato grados/minutos/segundos del EXIF. */
function gradosDesdeExif(valor: unknown, referencia: unknown): number | null {
  const texto = textoExif(valor);
  if (!texto) return null;

  const partes = texto.split(/[,\s]+/).filter(Boolean);
  const numeros = partes.map(numeroDeRacional);
  if (numeros.length === 0 || numeros.some((numero) => numero === null)) return null;

  const grados = numeros as number[];
  let total: number;
  if (grados.length === 1) total = grados[0];
  else if (grados.length === 2) total = grados[0] + grados[1] / 60;
  else total = grados[0] + grados[1] / 60 + grados[2] / 3600;

  if (!Number.isFinite(total)) return null;

  const direccion = textoExif(referencia).toUpperCase();
  if (direccion.startsWith("S") || direccion.startsWith("W")) total = -Math.abs(total);
  return total;
}

function leerExif(metadata?: MediaMetadata): Record<string, unknown> | null {
  let dato: unknown = metadata?.exif;
  if (typeof dato === "string") {
    try {
      dato = JSON.parse(dato);
    } catch {
      return null;
    }
  }
  if (!dato || typeof dato !== "object") return null;
  return dato as Record<string, unknown>;
}

/*
 * Coordenadas reales guardadas en la foto. Android las pone planas
 * (GPSLatitude / GPSLatitudeRef) e iOS dentro de un objeto GPS.
 */
function coordenadasExif(metadata?: MediaMetadata): { lat: number; lon: number } | null {
  const exif = leerExif(metadata);
  if (!exif) return null;

  const gps =
    exif.GPS && typeof exif.GPS === "object"
      ? (exif.GPS as Record<string, unknown>)
      : {};

  const lat = gradosDesdeExif(
    exif.GPSLatitude ?? gps.Latitude,
    exif.GPSLatitudeRef ?? gps.LatitudeRef,
  );
  const lon = gradosDesdeExif(
    exif.GPSLongitude ?? gps.Longitude,
    exif.GPSLongitudeRef ?? gps.LongitudeRef,
  );

  if (lat === null || lon === null) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  /* 0,0 es el "null island": casi siempre significa que no hay GPS real. */
  if (lat === 0 && lon === 0) return null;

  return { lat, lon };
}

/* En el navegador la cámara no entrega el EXIF dentro de metadata: se lee
 * directamente del archivo de la foto elegida. En el móvil no hace falta
 * porque Android e iOS ya lo mandan en metadata. */
async function coordenadasDeImagen(fuente?: string): Promise<{ lat: number; lon: number } | null> {
  if (!fuente || Capacitor.isNativePlatform()) return null;

  try {
    const { gps } = await import("exifr");
    const datos = await gps(fuente);
    if (!datos) return null;

    const lat = Number(datos.latitude);
    const lon = Number(datos.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    if (lat === 0 && lon === 0) return null;

    return { lat, lon };
  } catch (error) {
    console.warn("[CENIT] la foto no trae GPS legible:", error);
    return null;
  }
}

/* Datos técnicos que no dependen de cómo se eligió la foto. */
function datosTecnicos(metadata?: MediaMetadata): DatosExtraToma {
  const extra: DatosExtraToma = {};
  if (metadata?.resolution) extra.resolucion = metadata.resolution;
  if (metadata?.format) extra.formato = metadata.format;
  if (metadata?.exif) extra.exif = metadata.exif as DatosExtraToma["exif"];
  return extra;
}

/* Recoge datos técnicos de la cámara y el lugar donde se hizo la foto.
 * "fuente" es la imagen elegida (webPath) y sólo se usa en el navegador para
 * leer su GPS, porque allí la cámara no entrega el EXIF en metadata. */
export async function obtenerContexto(
  metadata?: MediaMetadata,
  origen: OrigenUbicacion = "actual",
  fuente?: string,
): Promise<DatosExtraToma> {
  const extra = datosTecnicos(metadata);

  /* Foto de la galería: sólo usamos la ubicación que traiga la propia foto. */
  if (origen === "foto") {
    const coordenadas = coordenadasExif(metadata) ?? (await coordenadasDeImagen(fuente));
    if (!coordenadas) {
      extra.lugar = SIN_UBICACION;
      return extra;
    }

    extra.lat = coordenadas.lat;
    extra.lon = coordenadas.lon;
    extra.lugar = await nombreSeguro(coordenadas.lat, coordenadas.lon);
    return extra;
  }

  try {
    if (!(await permisoUbicacion())) {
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
    extra.lugar = await nombreSeguro(extra.lat, extra.lon);
  } catch (error) {
    console.warn("[CENIT] ubicación no disponible:", error);
    extra.lugar =
      extra.lat !== undefined && extra.lon !== undefined
        ? comoCoordenadas(extra.lat, extra.lon)
        : SIN_UBICACION;
  }

  return extra;
}
