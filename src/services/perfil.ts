import { Capacitor } from "@capacitor/core";

import { descargarAvatarPropio, leerPerfilPropio, nombreActual, uidActual } from "./nube";
import { guardarApodoLocal, leerApodo, normalizarTexto } from "./amigos";
import {
  NOMBRE_POR_DEFECTO,
  hayAvatarLocal,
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
  const nombreLocal = nombreCompleto(usuario).trim();
  const nombreGoogle = (nombreActual() ?? "").trim();
  /* Si el nombre del dispositivo es el de ejemplo, o es el que Google puso
   * automáticamente al entrar, no lo consideramos elegido por la persona: el
   * nombre publicado en la app puede sustituirlo. */
  const nombreAutomatico =
    !usuario.nombreManual &&
    Boolean(nombreGoogle) &&
    normalizarTexto(nombreLocal) === normalizarTexto(nombreGoogle);
  const faltaNombre = !nombreLocal || nombreLocal === NOMBRE_POR_DEFECTO || nombreAutomatico;
  const faltaApodo = !apodo.trim();

  /* La ficha puede decir que hay foto y el archivo haberse perdido: se mira el
   * archivo de verdad. En la web no hay copia local, así que basta con que se
   * pueda resolver el enlace publicado. */
  const hayFotoLocal = await hayAvatarLocal();
  const faltaAvatar = hayFotoLocal
    ? false
    : Capacitor.isNativePlatform()
      ? true
      : !(await urlDeAvatar().catch(() => null));

  if (!faltaNombre && !faltaApodo && !faltaAvatar) return;

  /* Si no se puede leer (sin red), se reintenta al volver a abrir la app. */
  const perfil = await leerPerfilPropio();
  if (!perfil) return;

  if (faltaNombre && perfil.nombre.trim()) {
    const nombreNube = perfil.nombre.trim();
    /* Si solo cambia una tilde, es el mismo nombre: no se toca. */
    if (normalizarTexto(nombreNube) !== normalizarTexto(nombreLocal)) {
      await restaurarNombre(nombreNube, true);
    }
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
