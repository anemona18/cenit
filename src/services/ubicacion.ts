import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";

/*
 * Pide permiso de ubicación de forma válida en cada plataforma.
 * En el móvil se puede preguntar antes de leer la posición; en el navegador
 * no existe requestPermissions, así que se deja que getCurrentPosition muestre
 * el aviso del propio navegador. Si la persona lo rechaza, la lectura falla y
 * cada pantalla muestra "Sin ubicación" sin inventar nada.
 */
export async function permisoUbicacion(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return true;

  try {
    const actual = await Geolocation.checkPermissions();
    if (actual.location === "granted") return true;
    const pedido = await Geolocation.requestPermissions({ permissions: ["location"] });
    return pedido.location === "granted";
  } catch (error) {
    console.warn("[CENIT] no se pudo pedir el permiso de ubicación:", error);
    return false;
  }
}
