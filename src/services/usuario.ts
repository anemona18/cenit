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
};

const CLAVE_USUARIO = "cenit:usuario";
const CARPETA_AVATAR = "avatar";
const ARCHIVO_AVATAR = "avatar.jpg";

export const NOMBRE_POR_DEFECTO = "Lucas Díaz";
export const SEXO_POR_DEFECTO: Sexo = "prefiero-no-decirlo";

/*
 * Copia en memoria de lo ultimo que se leyo o guardo. Asi las pantallas pueden
 * mostrar los datos reales desde el primer instante, sin enseñar los viejos
 * mientras se lee el telefono (que tarda unas decimas de segundo).
 */
let usuarioEnMemoria: Usuario | null = null;
let avatarEnMemoria: string | null | undefined;

export function usuarioEnCache(): Usuario | null {
  return usuarioEnMemoria;
}

export function avatarEnCache(): string | null | undefined {
  return avatarEnMemoria;
}

function recordarUsuario(usuario: Usuario): Usuario {
  usuarioEnMemoria = usuario;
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
  usuarioEnMemoria = usuario;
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

/* Recupera el nombre publicado en la nube sólo si este dispositivo aún tiene
 * el nombre de ejemplo. Si la persona ya lo cambió aquí, no se toca. */
export async function restaurarNombre(nombre: string): Promise<Usuario> {
  const limpio = nombre.trim();
  if (!limpio) return obtenerUsuario();
  const actual = await obtenerUsuario();
  if (nombreCompleto(actual) !== NOMBRE_POR_DEFECTO) return actual;
  const partes = limpio.split(/\s+/);
  const nuevo: Usuario = {
    ...actual,
    nombre: partes.shift() ?? limpio,
    apellidos: partes.join(" ") || undefined,
  };
  await guardarUsuario(nuevo);
  return nuevo;
}

/* Guarda la foto elegida dentro de la app, nunca en la galería del sistema. */
export async function guardarAvatar(origen: string): Promise<Usuario> {
  const base64 = await aBase64(origen);
  await Filesystem.writeFile({
    path: `${CARPETA_AVATAR}/${ARCHIVO_AVATAR}`,
    data: base64,
    directory: Directory.Data,
    recursive: true,
  });

  const actual = await obtenerUsuario();
  const nuevo: Usuario = { ...actual, avatarArchivo: ARCHIVO_AVATAR };
  await guardarUsuario(nuevo);
  return nuevo;
}

/* Devuelve el avatar privado listo para un <img>, o null si no hay uno propio. */
export async function urlDeAvatar(): Promise<string | null> {
  const { avatarArchivo } = await obtenerUsuario();
  if (avatarArchivo) {
    try {
      const { data } = await Filesystem.readFile({
        path: `${CARPETA_AVATAR}/${avatarArchivo}`,
        directory: Directory.Data,
      });
      avatarEnMemoria = `data:image/jpeg;base64,${data}`;
      return avatarEnMemoria;
    } catch (error) {
      /* En Safari el archivo local puede haberse perdido; se intenta el enlace
       * directo de Firebase unas líneas más abajo. En Android no se cambia. */
      if (Capacitor.isNativePlatform()) {
        console.error("[CENIT] no se pudo leer el avatar:", error);
        avatarEnMemoria = null;
        return null;
      }
    }
  }

  /* En la web, si no hay copia local, se muestra la foto publicada con su
   * enlace directo. Así el perfil no se queda con las iniciales. */
  if (!Capacitor.isNativePlatform()) {
    try {
      const { enlaceDeAvatar } = await import("./nube");
      const enlace = await enlaceDeAvatar();
      if (enlace) {
        avatarEnMemoria = enlace;
        return enlace;
      }
    } catch (error) {
      console.warn("[CENIT] no se pudo obtener el enlace del avatar:", error);
    }
  }

  avatarEnMemoria = null;
  return null;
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
        path: `${CARPETA_AVATAR}/${actual.avatarArchivo}`,
        directory: Directory.Data,
      });
      return actual;
    } catch {
      /* La ficha dice que hay foto, pero el archivo no está: se recupera. */
    }
  }

  await Filesystem.writeFile({
    path: `${CARPETA_AVATAR}/${ARCHIVO_AVATAR}`,
    data: limpio,
    directory: Directory.Data,
    recursive: true,
  });
  avatarEnMemoria = `data:image/jpeg;base64,${limpio}`;
  const nuevo: Usuario = { ...actual, avatarArchivo: ARCHIVO_AVATAR };
  await guardarUsuario(nuevo);
  return nuevo;
}
