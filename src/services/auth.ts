import { Preferences } from "@capacitor/preferences";

import { entrarConGoogleEnWeb, salirDeWeb, sesionWeb } from "./nube";
import { guardarEmail, guardarNombreDesdeCuenta } from "./usuario";
import { fijarUid } from "./cuenta";

const CLAVE_SESION = "cenit:sesion-iniciada";
const CLAVE_UID = "cenit:uid-activo";

/* Datos de la cuenta real que devuelve Firebase. Nada se inventa aquí. */
export type Sesion = {
  uid: string;
  email: string | null;
  nombre: string | null;
  foto: string | null;
};

async function recordarSesion(sesion: Sesion | null): Promise<void> {
  fijarUid(sesion?.uid ?? null);
  await Preferences.set({ key: CLAVE_SESION, value: sesion ? "true" : "false" });
  await Preferences.set({ key: CLAVE_UID, value: sesion?.uid ?? "" });
  if (sesion?.email) {
    try {
      await guardarEmail(sesion.email);
    } catch (error) {
      console.warn("[CENIT] no se pudo guardar el correo en el móvil:", error);
    }
  }
  if (sesion?.nombre) {
    try {
      await guardarNombreDesdeCuenta(sesion.nombre);
    } catch (error) {
      console.warn("[CENIT] no se pudo guardar el nombre de la cuenta:", error);
    }
  }
}

/* Solo lectura local para arrancar sin esperar a la red. Firebase se comprueba
 * después en segundo plano; hasta entonces ya sabemos de quién son los datos. */
export async function sesionRecordada(): Promise<{ uid: string | null; iniciada: boolean }> {
  const [sesion, uid] = await Promise.all([
    Preferences.get({ key: CLAVE_SESION }),
    Preferences.get({ key: CLAVE_UID }),
  ]);
  const uidValido = uid.value || null;
  fijarUid(uidValido);
  return { uid: uidValido, iniciada: sesion.value === "true" };
}

/*
 * La fuente de verdad es la sesión web de Firebase dentro de la WebView.
 * Así Firestore y Storage usan exactamente la misma cuenta que ve la app.
 */
export async function obtenerSesion(): Promise<Sesion | null> {
  try {
    const sesion = await sesionWeb();
    await recordarSesion(sesion);
    return sesion;
  } catch (error) {
    console.error("[CENIT] no se pudo comprobar la sesión:", error);
    await recordarSesion(null);
    return null;
  }
}

export async function iniciarSesionConGoogle(): Promise<Sesion> {
  /* Firebase abre Google dentro de la app y vuelve a ella con la sesión.
   * No usamos Play Services: en este móvil daba tiempo de espera. */
  await entrarConGoogleEnWeb();

  /* Cuando hay redirección, esta línea no llega a ejecutarse: la sesión se
   * recoge al volver, desde obtenerSesion(). Si no hubo redirección, lo
   * comprobamos aquí para no mostrar una pantalla falsa. */
  const sesion = await sesionWeb();
  if (!sesion) throw new Error("Google no devolvió una cuenta.");
  await recordarSesion(sesion);
  return sesion;
}

export async function cerrarSesion(): Promise<void> {
  await salirDeWeb();
  /* Limpieza de versiones anteriores que guardaban el token de Google. */
  await Preferences.remove({ key: "cenit:token-google" });
  await recordarSesion(null);
}

/* Mensajes honestos para la pantalla de acceso. */
export function mensajeDeErrorAcceso(error: unknown): string {
  const respuesta = error as { code?: unknown; message?: unknown } | null;
  const codigo = typeof respuesta?.code === "string" ? respuesta.code : "";
  const texto = error instanceof Error ? error.message : typeof respuesta?.message === "string" ? respuesta.message : "";
  const conjunto = `${codigo} ${texto}`.toLowerCase();

  if (conjunto.includes("cancel") || conjunto.includes("closed-by-user")) {
    return "Cancelaste el acceso con Google.";
  }
  if (conjunto.includes("unauthorized-domain")) {
    return "Firebase todavía no autoriza este acceso. Avísame y lo reviso.";
  }
  if (conjunto.includes("operation-not-allowed")) {
    return "Google no está activado en Firebase. Avísame y lo reviso.";
  }
  if (conjunto.includes("web-storage-unsupported")) {
    return "La app no puede guardar la sesión en este móvil.";
  }
  if (conjunto.includes("network") || conjunto.includes("internet") || conjunto.includes("offline")) {
    return "No hay conexión. Inténtalo cuando tengas internet.";
  }
  if (conjunto.includes("no credentials available") || conjunto.includes("timed out")) {
    return "Google no respondió a tiempo. Vuelve a pulsar el botón.";
  }
  if (conjunto.includes("reauth failed")) {
    return "Google no reconoce esta app todavía. Falta añadir la huella SHA-1 en Firebase.";
  }
  return "No se pudo entrar con Google. Inténtalo otra vez.";
}
