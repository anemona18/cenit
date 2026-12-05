import { Capacitor } from "@capacitor/core";

import { descargarAvatarPropio, leerPerfilPropio, uidActual } from "./nube";
import { guardarApodoLocal, leerApodo } from "./amigos";
import {
  NOMBRE_POR_DEFECTO,
  nombreCompleto,
  obtenerUsuario,
  restaurarAvatar,
  restaurarNombre,
  urlDeAvatar,
} from "./usuario";

/*
 * En un dispositivo nuevo (por ejemplo Safari en un iPad) no hay datos
 * guardados: el perfil salía vacío aunque la cuenta ya tuviera nombre, apodo
 * y foto. Esto los recupera de la nube antes de volver a publicar el perfil.
 * Nunca pisa un dato que ya exista en este dispositivo.
 */
export async function restaurarPerfilPropio(): Promise<void> {
  if (!uidActual()) return;

  const usuario = await obtenerUsuario();
  const apodo = await leerApodo();
  const nombreActualLocal = nombreCompleto(usuario).trim();
  const faltaNombre = !nombreActualLocal || nombreActualLocal === NOMBRE_POR_DEFECTO;
  const faltaApodo = !apodo.trim();

  let faltaAvatar = !usuario.avatarArchivo;
  if (!faltaAvatar) {
    /* La ficha puede decir que hay foto y el archivo haberse perdido. */
    const url = await urlDeAvatar().catch(() => null);
    faltaAvatar = !url;
  }

  if (!faltaNombre && !faltaApodo && !faltaAvatar) return;

  /* Si no se puede leer (sin red), se reintenta al volver a abrir la app. */
  const perfil = await leerPerfilPropio();
  if (!perfil) return;

  if (faltaNombre && perfil.nombre.trim()) {
    await restaurarNombre(perfil.nombre);
  }
  if (faltaApodo && perfil.apodo.trim()) {
    await guardarApodoLocal(perfil.apodo);
  }
  if (faltaAvatar && perfil.fotoUrl) {
    /* En la web no se copia la foto: urlDeAvatar() usará su enlace directo.
     * En el móvil se sigue guardando la copia local como siempre. */
    if (Capacitor.isNativePlatform()) {
      const avatar = await descargarAvatarPropio();
      if (avatar) await restaurarAvatar(avatar);
    }
  }
}
