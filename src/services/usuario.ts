import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Preferences } from "@capacitor/preferences";

import { aBase64 } from "./guardado";
import { claveMigracion, clavePorCuenta, uidDeCuenta } from "./cuenta";

export type Sexo = "mujer" | "hombre" | "otro" | "prefiero-no-decirlo";

/* Datos del usuario que se muestran en Perfil y en el detalle de cada foto. */
export type Usuario = {
  nombre: string;
  apellidos?: string;
  sexo?: Sexo;
  email?: string;
  avatarArchivo?: string;
  /* true solo cuando la persona escribió su nombre en Ajustes. Así se puede
   * distinguir de un nombre puesto automáticamente desde Google. */
  nombreManual?: boolean;
};

const CLAVE_USUARIO = "cenit:usuario";
const CARPETA_AVATAR = "avatar";
const ARCHIVO_AVATAR = "avatar.jpg";
/* Marca de la foto elegida aquí que todavía no se ha publicado en la nube. */
const CLAVE_AVATAR_PENDIENTE = "cenit:avatar-pendiente";

/*
 * En la web el almacenamiento no separa los archivos por cuenta. Para que la
 * foto de una cuenta no se cuele en otra, cada cuenta usa su propia carpeta
 * (por uid). En Android se mantiene la carpeta de siempre.
 */
function carpetaAvatar(): string {
  if (Capacitor.isNativePlatform()) return CARPETA_AVATAR;
  const uid = uidDeCuenta();
  return uid ? `${CARPETA_AVATAR}/${uid}` : CARPETA_AVATAR;
}

export const NOMBRE_POR_DEFECTO = "Lucas Díaz";
export const SEXO_POR_DEFECTO: Sexo = "prefiero-no-decirlo";

/*
 * Copia en memoria de lo ultimo que se leyo o guardo. Asi las pantallas pueden
 * mostrar los datos reales desde el primer instante, sin enseñar los viejos
 * mientras se lee el telefono (que tarda unas decimas de segundo).
 */
let usuarioEnMemoria: Usuario | null = null;
let usuarioUid: string | null = null;
let avatarEnMemoria: string | null | undefined;
let avatarUid: string | null = null;

/* Las copias en memoria son de una cuenta concreta: al cambiar de cuenta no
 * deben reutilizarse los datos (ni el avatar) de la anterior. */
export function usuarioEnCache(): Usuario | null {
  return usuarioUid === uidDeCuenta() ? usuarioEnMemoria : null;
}

export function avatarEnCache(): string | null | undefined {
  return avatarUid === uidDeCuenta() ? avatarEnMemoria : undefined;
}

function recordarAvatar(valor: string | null | undefined): string | null {
  avatarEnMemoria = valor ?? null;
  avatarUid = uidDeCuenta();
  return avatarEnMemoria;
}

function recordarUsuario(usuario: Usuario): Usuario {
  usuarioEnMemoria = usuario;
  usuarioUid = uidDeCuenta();
  return usuario;
}

export const ETIQUETAS_SEXO: Record<Sexo, string> = {
  mujer: "Mujer",
  hombre: "Hombre",
  otro: "Otro",
  "prefiero-no-decirlo": "Prefiero no decirlo",
};

/* Los datos personales también van por cuenta, para no mezclar perfiles. */
async function leerValorUsuario(): Promise<string | null> {
  const clave = clavePorCuenta(CLAVE_USUARIO);
  const { value } = await Preferences.get({ key: clave });
  if (value || !uidDeCuenta()) return value;

  const { value: migrado } = await Preferences.get({ key: claveMigracion(CLAVE_USUARIO) });
  if (migrado === "true") return null;

  const anterior = await Preferences.get({ key: CLAVE_USUARIO });
  if (!anterior.value) return null;
  await Preferences.set({ key: clave, value: anterior.value });
  await Preferences.set({ key: claveMigracion(CLAVE_USUARIO), value: "true" });
  return anterior.value;
}

/* Nombre completo tal como se muestra en Perfil y en el detalle. */
export function nombreCompleto(usuario: Usuario): string {
  return [usuario.nombre.trim(), usuario.apellidos?.trim()].filter(Boolean).join(" ");
}

/* Devuelve el usuario guardado, o los datos de ejemplo si aún no se cambiaron. */
export async function obtenerUsuario(): Promise<Usuario> {
  const value = await leerValorUsuario();
  if (!value) return recordarUsuario({ nombre: NOMBRE_POR_DEFECTO });

  try {
    const datos: unknown = JSON.parse(value);
    if (datos && typeof datos === "object") {
      const guardado = datos as Partial<Usuario>;
      const nombreGuardado =
        typeof guardado.nombre === "string" && guardado.nombre.trim()
          ? guardado.nombre.trim()
          : NOMBRE_POR_DEFECTO;
      const texto = (clave: keyof Usuario): string | undefined =>
        typeof guardado[clave] === "string" && String(guardado[clave]).trim()
          ? String(guardado[clave]).trim()
          : undefined;
      let nombre = nombreGuardado;
      let apellidos = texto("apellidos");
      /* Los datos antiguos guardaban nombre y apellidos juntos en un solo campo. */
      if (!apellidos && nombreGuardado.includes(" ")) {
        const partes = nombreGuardado.split(/\s+/);
        nombre = partes.shift() ?? nombreGuardado;
        apellidos = partes.join(" ");
      }
      const sexo = guardado.sexo && guardado.sexo in ETIQUETAS_SEXO ? guardado.sexo : undefined;
      return recordarUsuario({
        nombre,
        ...(apellidos ? { apellidos } : {}),
        ...(sexo ? { sexo } : {}),
        ...(texto("email") ? { email: texto("email") } : {}),
        ...(texto("avatarArchivo") ? { avatarArchivo: texto("avatarArchivo") } : {}),
        ...(guardado.nombreManual === true ? { nombreManual: true } : {}),
      });
    }
  } catch (error) {
    console.error("[CENIT] no se pudo leer el usuario:", error);
  }

  return recordarUsuario({ nombre: NOMBRE_POR_DEFECTO });
}

/* Dos primeras letras del nombre y los apellidos, para el círculo del detalle. */
export function inicialesDe(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return "LD";
  if (palabras.length === 1) return palabras[0].slice(0, 2).toUpperCase();
  return `${palabras[0][0]}${palabras[palabras.length - 1][0]}`.toUpperCase();
}

async function guardarUsuario(usuario: Usuario): Promise<void> {
  recordarUsuario(usuario);
  await Preferences.set({ key: clavePorCuenta(CLAVE_USUARIO), value: JSON.stringify(usuario) });
}

/* Guarda nombre, apellidos y sexo, conservando avatar y correo. */
export async function guardarDatosPersonales(datos: {
  nombre: string;
  apellidos: string;
  sexo: Sexo;
}): Promise<Usuario> {
  const actual = await obtenerUsuario();
  const nuevo: Usuario = {
    ...actual,
    nombre: datos.nombre.trim() || NOMBRE_POR_DEFECTO,
    apellidos: datos.apellidos.trim() || undefined,
    sexo: datos.sexo,
    nombreManual: true,
  };
  await guardarUsuario(nuevo);
  return nuevo;
}

/* Guarda el correo. La contraseña se deja para cuando haya servidor. */
export async function guardarEmail(email: string): Promise<Usuario> {
  const actual = await obtenerUsuario();
  const nuevo: Usuario = {
    ...actual,
    email: email.trim() || undefined,
  };
  await guardarUsuario(nuevo);
  return nuevo;
}

/* Si la cuenta de Google trae nombre y el perfil aún tiene el de ejemplo,
 * lo guardamos para que la app muestre datos reales desde el principio. */
export async function guardarNombreDesdeCuenta(nombre: string): Promise<Usuario> {
  const actual = await obtenerUsuario();
  const limpio = nombre.trim();
  if (!limpio) return actual;
  const nombreActualCompleto = nombreCompleto(actual);
  if (nombreActualCompleto !== NOMBRE_POR_DEFECTO) return actual;
  const partes = limpio.split(/\s+/);
  const nuevo: Usuario = {
    ...actual,
    nombre: partes.shift() ?? limpio,
    apellidos: partes.join(" ") || undefined,
  };
  await guardarUsuario(nuevo);
  return nuevo;
}

/* Recupera el nombre publicado en la nube. Por defecto sólo sustituye el
 * nombre de ejemplo; con `forzar` también corrige un nombre que se había
 * puesto automáticamente desde Google. */
export async function restaurarNombre(nombre: string, forzar = false): Promise<Usuario> {
  const limpio = nombre.trim();
  if (!limpio) return obtenerUsuario();
  const actual = await obtenerUsuario();
  if (!forzar && nombreCompleto(actual) !== NOMBRE_POR_DEFECTO) return actual;
  const partes = limpio.split(/\s+/);
  const nuevo: Usuario = {
    ...actual,
    nombre: partes.shift() ?? limpio,
    apellidos: partes.join(" ") || undefined,
    nombreManual: false,
  };
  await guardarUsuario(nuevo);
  return nuevo;
}

/* Guarda la foto elegida dentro de la app, nunca en la galería del sistema. */
export async function guardarAvatar(origen: string): Promise<Usuario> {
  const base64 = await aBase64(origen);
  await Filesystem.writeFile({
    path: `${carpetaAvatar()}/${ARCHIVO_AVATAR}`,
    data: base64,
    directory: Directory.Data,
    recursive: true,
  });

  const actual = await obtenerUsuario();
  const nuevo: Usuario = { ...actual, avatarArchivo: ARCHIVO_AVATAR };
  await guardarUsuario(nuevo);
  /* Esta foto es nueva en este dispositivo: hay que publicarla. Se marca antes
   * de publicar para que, si falla la subida, se reintente en la siguiente
   * sincronización y nunca se confunda con la que ya está en la nube. */
  await Preferences.set({ key: clavePorCuenta(CLAVE_AVATAR_PENDIENTE), value: "true" });
  return nuevo;
}

/*
 * Foto elegida en este dispositivo que todavía no está publicada. Si es false,
 * la que hay en la nube es la buena y no hay que subir nada (así una copia
 * local antigua no pisa la foto que se cambió desde otro dispositivo).
 */
export async function avatarPendienteDePublicar(): Promise<boolean> {
  const { value } = await Preferences.get({ key: clavePorCuenta(CLAVE_AVATAR_PENDIENTE) });
  return value === "true";
}

/** La foto ya está en la nube: no hay que volver a subirla. */
export async function marcarAvatarPublicado(): Promise<void> {
  await Preferences.set({ key: clavePorCuenta(CLAVE_AVATAR_PENDIENTE), value: "false" });
}

/** Comprueba que la foto de perfil existe de verdad en este dispositivo. */
export async function hayAvatarLocal(): Promise<boolean> {
  const { avatarArchivo } = await obtenerUsuario();
  if (!avatarArchivo) return false;
  try {
    await Filesystem.stat({
      path: `${carpetaAvatar()}/${avatarArchivo}`,
      directory: Directory.Data,
    });
    return true;
  } catch {
    return false;
  }
}

/* Devuelve el avatar listo para un <img>. Nunca inventa una imagen: si no hay
 * copia local ni foto publicada, devuelve null y la pantalla usa iniciales. */
export async function urlDeAvatar(): Promise<string | null> {
  const { avatarArchivo } = await obtenerUsuario();
  if (avatarArchivo) {
    try {
      const { data } = await Filesystem.readFile({
        path: `${carpetaAvatar()}/${avatarArchivo}`,
        directory: Directory.Data,
      });
      return recordarAvatar(`data:image/jpeg;base64,${data}`);
    } catch (error) {
      /* El archivo local puede haberse perdido (Safari al liberar espacio, o
       * el sistema al limpiar la app). No se deja el perfil en iniciales: se
       * usa la foto ya publicada; en el móvil el archivo se vuelve a bajar al
       * abrir la app mediante restaurarPerfilPropio(). */
      console.warn("[CENIT] no se pudo leer el avatar guardado:", error);
    }
  }

  /* Sin copia local utilizable se muestra la foto publicada con su enlace
   * directo. Las reglas de Storage permiten leer el perfil de la propia cuenta. */
  try {
    const { enlaceDeAvatar } = await import("./nube");
    const enlace = await enlaceDeAvatar();
    if (enlace) return recordarAvatar(enlace);
  } catch (error) {
    console.warn("[CENIT] no se pudo obtener el enlace del avatar:", error);
  }

  return recordarAvatar(null);
}

/*
 * Recupera la foto de perfil publicada cuando este dispositivo todavía no
 * tiene una. Si ya hay una foto local, no se pisa.
 */
export async function restaurarAvatar(base64: string): Promise<Usuario> {
  const limpio = base64.trim();
  if (!limpio) return obtenerUsuario();

  const actual = await obtenerUsuario();
  if (actual.avatarArchivo) {
    try {
      await Filesystem.readFile({
        path: `${carpetaAvatar()}/${actual.avatarArchivo}`,
        directory: Directory.Data,
      });
      return actual;
    } catch {
      /* La ficha dice que hay foto, pero el archivo no está: se recupera. */
    }
  }

  await Filesystem.writeFile({
    path: `${carpetaAvatar()}/${ARCHIVO_AVATAR}`,
    data: limpio,
    directory: Directory.Data,
    recursive: true,
  });
  recordarAvatar(`data:image/jpeg;base64,${limpio}`);
  const nuevo: Usuario = { ...actual, avatarArchivo: ARCHIVO_AVATAR };
  await guardarUsuario(nuevo);
  return nuevo;
}
