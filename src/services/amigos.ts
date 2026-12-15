import { Preferences } from "@capacitor/preferences";
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";

import {
  baseDatos,
  datosAToma,
  leerPerfilPropio,
  nombreActual,
  resolverFotoDePerfil,
  subirAvatarPerfil,
  uidActual,
} from "./nube";
import {
  NOMBRE_POR_DEFECTO,
  nombreCompleto,
  obtenerUsuario,
  restaurarNombre,
  usuarioEnCache,
} from "./usuario";
import { clavePorCuenta, uidDeCuenta } from "./cuenta";
import {
  actualizarDatosToma,
  borrarToma,
  guardarToma,
  obtenerTomas,
  type Comentario,
  type TomaGuardada,
} from "./guardado";

/*
 * Buscar personas, invitar por nombre o apodo y compartir fotos.
 * Solo se muestran datos reales de Firebase. Nunca se inventa una persona,
 * una foto, un "me gusta" ni un comentario.
 */

export type Perfil = {
  uid: string;
  nombre: string;
  apodo: string;
  fotoUrl: string | null;
};

export type Invitacion = {
  id: string;
  deUid: string;
  deNombre: string;
  deApodo: string;
  paraUid: string;
  paraNombre: string;
  paraApodo: string;
  estado: "pendiente" | "aceptada" | "rechazada";
};

export type Amigo = {
  uid: string;
  nombre: string;
  apodo: string;
  fotoUrl: string | null;
};

export type TomaCompartida = {
  id: string;
  autorUid: string;
  autor: string;
  autorFotoUrl: string | null;
  url: string;
  reflexion: string;
  lugar: string | null;
  fecha: string;
  lat: number | null;
  lon: number | null;
  resolucion: string | null;
  formato: string | null;
  exif: string | Record<string, unknown> | null;
  likes: string[];
  comentarios: Comentario[];
};

const CLAVE_APODO = "cenit:apodo";

function texto(valor: unknown, porDefecto = ""): string {
  return typeof valor === "string" ? valor : porDefecto;
}

/* Quita mayúsculas y acentos para que "Ana" y "ana" encuentren lo mismo. */
export function normalizarTexto(valor: string): string {
  return valor
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function idInvitacion(deUid: string, paraUid: string): string {
  return `${deUid}_${paraUid}`;
}

function idAmistad(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}_${uidB}` : `${uidB}_${uidA}`;
}

function listaTextos(valor: unknown): string[] {
  return Array.isArray(valor) ? valor.filter((item): item is string => typeof item === "string") : [];
}

function listaComentarios(valor: unknown): Comentario[] {
  if (!Array.isArray(valor)) return [];
  return valor.filter((item): item is Comentario => {
    if (!item || typeof item !== "object") return false;
    const dato = item as Record<string, unknown>;
    return typeof dato.texto === "string" && typeof dato.autor === "string";
  });
}

/* Copia en memoria, separada por cuenta, para mostrar el apodo desde el
 * primer instante mientras se lee del móvil. */
let apodoEnMemoria: { uid: string | null; valor: string } | null = null;

/** Apodo ya leído, para las pantallas que se dibujan antes de leer preferencias. */
export function apodoEnCache(): string {
  return apodoEnMemoria?.uid === uidDeCuenta() ? apodoEnMemoria.valor : "";
}

/** Reconoce los comentarios que escribió la usuaria con cualquier nombre usado antes. */
function esMio(autor: string): boolean {
  const normalizado = normalizarTexto(autor);
  return [nombreActual(), usuarioEnCache()?.nombre, apodoEnCache(), "Tú"]
    .filter((nombre): nombre is string => Boolean(nombre))
    .some((nombre) => normalizarTexto(nombre) === normalizado);
}

/** Muestra el apodo en los comentarios escritos antes de tener apodo. */
export function autorComentario(autor: string, apodo: string): string {
  const elegido = apodo.trim();
  return elegido && esMio(autor) ? elegido : autor;
}

/** El apodo se guarda también en el móvil para que se vea sin internet. */
export async function leerApodo(): Promise<string> {
  const { value } = await Preferences.get({ key: clavePorCuenta(CLAVE_APODO) });
  const limpio = value ?? "";
  apodoEnMemoria = { uid: uidDeCuenta(), valor: limpio };
  return limpio;
}

/** Guarda el apodo en el móvil sin publicarlo todavía. */
export async function guardarApodoLocal(apodo: string): Promise<string> {
  const limpio = apodo.trim().slice(0, 24);
  apodoEnMemoria = { uid: uidDeCuenta(), valor: limpio };
  await Preferences.set({ key: clavePorCuenta(CLAVE_APODO), value: limpio });
  return limpio;
}

/** Guarda el apodo elegido en Perfil y lo publica para que puedan buscarlo. */
export async function guardarApodo(apodo: string): Promise<string> {
  const limpio = await guardarApodoLocal(apodo);
  /* Aquí sí se permite dejarlo vacío: la persona lo borró a propósito. */
  await sincronizarPerfil(true);
  return limpio;
}

/** Publica nombre, apodo y foto de perfil, sin correos ni otros datos privados. */
export async function sincronizarPerfil(apodoVacioPermitido = false): Promise<void> {
  const uid = uidActual();
  if (!uid) return;
  let apodo = await leerApodo();
  const local = await obtenerUsuario();
  const nombreLocal = nombreCompleto(local).trim();
  const nombreGoogle = (nombreActual() ?? "").trim();
  /* El nombre que la persona puso en la app manda siempre. El de Google solo
   * se usa como punto de partida la primera vez. */
  const elegido = Boolean(nombreLocal) && nombreLocal !== NOMBRE_POR_DEFECTO;
  let nombre = (elegido ? nombreLocal : nombreGoogle).trim();
  const vieneDeGoogle =
    !local.nombreManual &&
    Boolean(nombreGoogle) &&
    normalizarTexto(nombre) === normalizarTexto(nombreGoogle);

  /*
   * En un dispositivo nuevo el apodo local está vacío. Antes de publicar se
   * lee el de la nube: así no se borra el que ya tenía la cuenta al entrar
   * desde otro móvil o desde Safari. Si el nombre viene de Google, se lee
   * también el perfil publicado para no sobrescribir el nombre elegido.
   */
  const necesitaPerfil =
    (!apodo && !apodoVacioPermitido) || (vieneDeGoogle && Boolean(nombreGoogle));
  const remoto = necesitaPerfil ? await leerPerfilPropio() : null;

  if (remoto?.apodo && !apodo && !apodoVacioPermitido) {
    apodo = await guardarApodoLocal(remoto.apodo);
  }

  if (vieneDeGoogle) {
    if (remoto?.nombre?.trim()) {
      /* El nombre publicado en la app gana al de Google también aquí. */
      nombre = remoto.nombre.trim();
      await restaurarNombre(nombre, true);
    } else if (remoto === undefined) {
      /* No se pudo leer: no publicamos el de Google para no borrar el bueno. */
      nombre = "";
    }
  }

  let fotoUrl: string | null = null;
  try {
    fotoUrl = await subirAvatarPerfil();
  } catch (error) {
    console.warn("[CENIT] no se pudo subir la foto de perfil:", error);
  }
  const datos: Record<string, unknown> = {
    uid,
    apodo,
    apodoBusqueda: normalizarTexto(apodo),
    actualizado: serverTimestamp(),
  };
  /* Si la sesión no trae nombre, no se borra el que ya está publicado. */
  if (nombre) {
    datos.nombre = nombre;
    datos.nombreBusqueda = normalizarTexto(nombre);
  }
  if (fotoUrl) datos.fotoUrl = fotoUrl;
  await setDoc(doc(baseDatos, "perfiles", uid), datos, { merge: true });
}

function perfilDesdeDocumento(id: string, datos: Record<string, unknown>): Perfil {
  return {
    uid: texto(datos.uid) || id,
    nombre: texto(datos.nombre, "Sin nombre"),
    apodo: texto(datos.apodo),
    fotoUrl: typeof datos.fotoUrl === "string" ? datos.fotoUrl : null,
  };
}

/** Busca por nombre o apodo. Hace falta escribir al menos dos letras. */
export async function buscarPersonas(termino: string): Promise<Perfil[]> {
  const busqueda = normalizarTexto(termino);
  if (busqueda.length < 2) return [];
  const limite = `${busqueda}\uf8ff`;
  const [porNombre, porApodo] = await Promise.all([
    getDocs(
      query(
        collection(baseDatos, "perfiles"),
        where("nombreBusqueda", ">=", busqueda),
        where("nombreBusqueda", "<=", limite),
      ),
    ),
    getDocs(
      query(
        collection(baseDatos, "perfiles"),
        where("apodoBusqueda", ">=", busqueda),
        where("apodoBusqueda", "<=", limite),
      ),
    ),
  ]);

  const encontrados = new Map<string, Perfil>();
  for (const documento of [...porNombre.docs, ...porApodo.docs]) {
    const perfil = perfilDesdeDocumento(documento.id, documento.data());
    encontrados.set(perfil.uid, perfil);
  }
  const yo = uidActual();
  if (yo) encontrados.delete(yo);
  const amigos = await obtenerAmigos();
  for (const amigo of amigos) encontrados.delete(amigo.uid);
  return [...encontrados.values()].slice(0, 20);
}

/** Envía una invitación. Si ya estaba pendiente, no la repite. */
export async function invitarPorPerfil(
  persona: Perfil,
): Promise<"enviada" | "duplicada" | "ya-amigos"> {
  const deUid = uidActual();
  if (!deUid) throw new Error("Inicia sesión para añadir amigos");
  if (persona.uid === deUid) throw new Error("No puedes invitarte a ti mismo");

  const referencia = doc(baseDatos, "invitaciones", idInvitacion(deUid, persona.uid));
  const anterior = await getDoc(referencia);
  if (anterior.exists()) {
    const estado = anterior.data().estado;
    if (estado === "pendiente") return "duplicada";
    if (estado === "aceptada") return "ya-amigos";
  }

  const deApodo = await leerApodo();
  await setDoc(referencia, {
    deUid,
    deNombre: nombreActual() ?? "",
    deApodo,
    paraUid: persona.uid,
    paraNombre: persona.nombre,
    paraApodo: persona.apodo,
    estado: "pendiente",
    creado: serverTimestamp(),
  });
  return "enviada";
}

function invitacionDesdeDocumento(id: string, datos: Record<string, unknown>): Invitacion {
  const estado = datos.estado;
  return {
    id,
    deUid: texto(datos.deUid),
    deNombre: texto(datos.deNombre, "Sin nombre"),
    deApodo: texto(datos.deApodo),
    paraUid: texto(datos.paraUid),
    paraNombre: texto(datos.paraNombre),
    paraApodo: texto(datos.paraApodo),
    estado: estado === "aceptada" || estado === "rechazada" ? estado : "pendiente",
  };
}

/** Invitaciones pendientes que ha recibido la usuaria actual. */
export async function invitacionesRecibidas(): Promise<Invitacion[]> {
  const uid = uidActual();
  if (!uid) return [];
  const instantanea = await getDocs(
    query(
      collection(baseDatos, "invitaciones"),
      where("paraUid", "==", uid),
      where("estado", "==", "pendiente"),
    ),
  );
  return instantanea.docs.map((documento) =>
    invitacionDesdeDocumento(documento.id, documento.data()),
  );
}

/** Aceptar crea la amistad y cierra la invitación. */
export async function aceptarInvitacion(invitacion: Invitacion): Promise<void> {
  const uid = uidActual();
  if (!uid) throw new Error("Inicia sesión para aceptar la invitación");
  if (invitacion.paraUid !== uid) throw new Error("Esta invitación no es para tu cuenta");
  if (!invitacion.deUid) throw new Error("La invitación no es válida");

  const [uidA, uidB] = [uid, invitacion.deUid].sort();
  const soyA = uidA === uid;
  const nombreA = soyA ? nombreActual() ?? "" : invitacion.deNombre;
  const nombreB = !soyA ? nombreActual() ?? "" : invitacion.deNombre;
  const apodoA = soyA ? await leerApodo() : invitacion.deApodo;
  const apodoB = !soyA ? await leerApodo() : invitacion.deApodo;

  await setDoc(doc(baseDatos, "amistades", idAmistad(uidA, uidB)), {
    uidA,
    uidB,
    nombreA,
    nombreB,
    apodoA,
    apodoB,
    invitacionId: invitacion.id,
    creado: serverTimestamp(),
  });
  await updateDoc(doc(baseDatos, "invitaciones", invitacion.id), {
    estado: "aceptada",
    actualizado: serverTimestamp(),
  });
}

export async function rechazarInvitacion(invitacion: Invitacion): Promise<void> {
  const uid = uidActual();
  if (!uid || invitacion.paraUid !== uid) {
    throw new Error("Esta invitación no es para tu cuenta");
  }
  await updateDoc(doc(baseDatos, "invitaciones", invitacion.id), {
    estado: "rechazada",
    actualizado: serverTimestamp(),
  });
}

/** Amigos confirmados, con los nombres y apodos que cada uno publicó. */
export async function obtenerAmigos(): Promise<Amigo[]> {
  const uid = uidActual();
  if (!uid) return [];
  const [comoA, comoB] = await Promise.all([
    getDocs(query(collection(baseDatos, "amistades"), where("uidA", "==", uid))),
    getDocs(query(collection(baseDatos, "amistades"), where("uidB", "==", uid))),
  ]);

  const amigos = new Map<string, Amigo>();
  const añadir = (documento: (typeof comoA.docs)[number]) => {
    const datos = documento.data();
    const otroUid = texto(datos.uidA) === uid ? texto(datos.uidB) : texto(datos.uidA);
    if (!otroUid || otroUid === uid) return;
    const esA = texto(datos.uidA) === otroUid;
    amigos.set(otroUid, {
      uid: otroUid,
      nombre: texto(esA ? datos.nombreA : datos.nombreB, "Sin nombre"),
      apodo: texto(esA ? datos.apodoA : datos.apodoB),
      fotoUrl: null,
    });
  };
  comoA.docs.forEach(añadir);
  comoB.docs.forEach(añadir);
  await Promise.all(
    [...amigos.values()].map(async (amigo) => {
      let fotoGuardada: unknown = null;
      try {
        const perfil = await getDoc(doc(baseDatos, "perfiles", amigo.uid));
        if (perfil.exists()) {
          const datos = perfil.data();
          fotoGuardada = datos.fotoUrl;
          /* El apodo del perfil manda: el de la amistad puede ser antiguo
           * si el amigo lo cambió después de aceptar la invitación. */
          const apodoPerfil = texto(datos.apodo);
          if (apodoPerfil) amigo.apodo = apodoPerfil;
        }
      } catch (error) {
        console.warn("[CENIT] no se pudo leer el perfil del amigo:", error);
      }
      /* Si el perfil no tiene guardado un enlace válido, se resuelve desde la
       * ruta conocida de su foto de perfil (las reglas de Storage permiten
       * leerla a cualquier usuario con sesión). Así el avatar no se queda en
       * iniciales por un dato antiguo o por un fallo anterior. */
      amigo.fotoUrl = await resolverFotoDePerfil(amigo.uid, fotoGuardada);
    }),
  );
  return [...amigos.values()].sort((a, b) =>
    (a.apodo || a.nombre).localeCompare(b.apodo || b.nombre),
  );
}

export async function eliminarAmigo(amigo: Amigo): Promise<void> {
  const uid = uidActual();
  if (!uid) throw new Error("Inicia sesión para quitar amigos");
  await deleteDoc(doc(baseDatos, "amistades", idAmistad(uid, amigo.uid)));
  for (const id of [idInvitacion(uid, amigo.uid), idInvitacion(amigo.uid, uid)]) {
    try {
      await deleteDoc(doc(baseDatos, "invitaciones", id));
    } catch (error) {
      console.warn("[CENIT] no se pudo retirar la invitación:", error);
    }
  }
}

/** Fotos que un amigo ha marcado como compartidas, sin datos de ejemplo. */
export async function tomasCompartidasDe(
  amigo: Amigo,
): Promise<TomaCompartida[]> {
  const instantanea = await getDocs(
    query(
      collection(baseDatos, "usuarios", amigo.uid, "tomas"),
      where("compartir", "==", true),
    ),
  );
  const autor = amigo.apodo || amigo.nombre;
  const resultado: TomaCompartida[] = instantanea.docs.map((documento) => {
    const datos = documento.data();
    return {
      id: documento.id,
      autorUid: amigo.uid,
      autor,
      autorFotoUrl: amigo.fotoUrl,
      /* El enlace de la foto ajena solo puede venir del documento compartido:
       * las reglas de Storage dejan leer usuarios/{uid}/tomas/** únicamente a
       * su dueño, así que el visor no puede regenerarlo. Se genera al
       * compartir (nube.ts escribirDocumento) y se conserva si falla. */
      url: texto(datos.url),
      reflexion: texto(datos.reflexion),
      lugar: typeof datos.lugar === "string" ? datos.lugar : null,
      fecha: texto(datos.fecha),
      lat: typeof datos.lat === "number" ? datos.lat : null,
      lon: typeof datos.lon === "number" ? datos.lon : null,
      resolucion: typeof datos.resolucion === "string" ? datos.resolucion : null,
      formato: typeof datos.formato === "string" ? datos.formato : null,
      exif: datos.exif ?? null,
      likes: listaTextos(datos.likes),
      comentarios: [
        ...listaComentarios(datos.comentarios),
        ...listaComentarios(datos.comentariosAmigos),
      ],
    };
  });
  return resultado.sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export type ActividadItem = {
  id: string;
  texto: string;
  toma: TomaGuardada;
};

const CLAVE_ACTIVIDAD_LEIDA = "cenit:actividad-leida";

/** Avisos ya abiertos, para que el corazón deje de avisar. */
export async function idsActividadLeida(): Promise<string[]> {
  const { value } = await Preferences.get({
    key: clavePorCuenta(CLAVE_ACTIVIDAD_LEIDA),
  });
  if (!value) return [];
  try {
    const datos: unknown = JSON.parse(value);
    return Array.isArray(datos)
      ? datos.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

export async function marcarActividadLeida(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const anteriores = await idsActividadLeida();
  const todos = Array.from(new Set([...anteriores, ...ids])).slice(-200);
  await Preferences.set({
    key: clavePorCuenta(CLAVE_ACTIVIDAD_LEIDA),
    value: JSON.stringify(todos),
  });
}

/** Me gusta y comentarios reales de otras personas en mis fotos compartidas. */
export async function actividadEnMisFotos(): Promise<ActividadItem[]> {
  const uid = uidActual();
  if (!uid) return [];
  const instantanea = await getDocs(
    query(
      collection(baseDatos, "usuarios", uid, "tomas"),
      where("compartir", "==", true),
    ),
  );
  const resultados: ActividadItem[] = [];

  for (const documento of instantanea.docs) {
    const datos = documento.data();
    const toma = datosAToma(documento.id, datos);
    const comentarios = [
      ...listaComentarios(datos.comentarios),
      ...listaComentarios(datos.comentariosAmigos),
    ];
    toma.comentarios = comentarios;

    const likes = listaTextos(datos.likes).filter((autorUid) => autorUid !== uid);
    const nombres = await Promise.all(
      likes.map(async (autorUid) => {
        try {
          const perfil = await getDoc(doc(baseDatos, "perfiles", autorUid));
          if (perfil.exists()) {
            const datosPerfil = perfil.data();
            return texto(datosPerfil.apodo) || texto(datosPerfil.nombre, "—");
          }
        } catch (error) {
          console.warn("[CENIT] no se pudo leer el nombre de quien dio me gusta:", error);
        }
        return "—";
      }),
    );
    likes.forEach((autorUid, indice) => {
      resultados.push({
        id: `${documento.id}-like-${autorUid}`,
        texto: `A ${nombres[indice]} le gustó tu foto.`,
        toma,
      });
    });

    for (const comentario of comentarios.filter((item) => !esMio(item.autor))) {
      resultados.push({
        id: `${documento.id}-comentario-${comentario.id || comentario.fecha}`,
        texto: `${comentario.autor}: ${comentario.texto}`,
        toma,
      });
    }
  }
  return resultados;
}

export type InteraccionesToma = {
  likes: string[];
  comentariosAmigos: Comentario[];
};

/** Likes y comentarios que han dejado tus amigos en una foto tuya. */
export async function interaccionesDeMiToma(tomaId: string): Promise<InteraccionesToma> {
  const vacio: InteraccionesToma = { likes: [], comentariosAmigos: [] };
  const uid = uidActual();
  if (!uid || !tomaId) return vacio;
  try {
    const instantanea = await getDoc(doc(baseDatos, "usuarios", uid, "tomas", tomaId));
    if (!instantanea.exists()) return vacio;
    const datos = instantanea.data();
    return {
      likes: listaTextos(datos.likes).filter((autorUid) => autorUid !== uid),
      comentariosAmigos: listaComentarios(datos.comentariosAmigos),
    };
  } catch (error) {
    console.warn("[CENIT] no se pudieron leer las interacciones de la foto:", error);
    return vacio;
  }
}

/** Botón real de "me gusta": guarda o quita tu uid en Firebase. */
export async function alternarMeGusta(toma: TomaCompartida): Promise<boolean> {
  const uid = uidActual();
  if (!uid) throw new Error("Inicia sesión para dar me gusta");
  const referencia = doc(baseDatos, "usuarios", toma.autorUid, "tomas", toma.id);
  const yaLeGusta = toma.likes.includes(uid);
  await updateDoc(
    referencia,
    yaLeGusta ? { likes: arrayRemove(uid) } : { likes: arrayUnion(uid) },
  );
  return !yaLeGusta;
}

/** Comentario real con autor y fecha, guardado dentro de la foto compartida. */
export async function anadirComentario(toma: TomaCompartida, textoComentario: string): Promise<void> {
  const contenido = textoComentario.trim();
  if (!contenido) return;
  const autor = apodoEnCache().trim() || (await leerApodo()).trim() || nombreActual() || "Tú";
  const comentario: Comentario = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    autor,
    texto: contenido,
    fecha: new Date().toISOString(),
  };
  await updateDoc(doc(baseDatos, "usuarios", toma.autorUid, "tomas", toma.id), {
    comentariosAmigos: arrayUnion(comentario),
  });
}

/** True cuando esa publicación ya está en "Mis fotos guardadas". */
export async function fotoCompartidaEstaGuardada(id: string): Promise<boolean> {
  const tomas = await obtenerTomas();
  const encontrada = tomas.some((toma) => toma.origenCompartidaId === id);
  return encontrada;
}

/**
 * Vista de solo lectura de una copia guardada. Nunca se usa como una toma
 * propia: conserva el autor original y no permite editar ni publicar nada.
 */
export function copiaGuardadaComoCompartida(toma: TomaGuardada): TomaCompartida {
  return {
    id: toma.origenCompartidaId ?? toma.id,
    autorUid: toma.origenAutorUid ?? "",
    autor: toma.origenAutorNombre ?? "Amigo",
    autorFotoUrl: toma.origenAutorFotoUrl ?? null,
    url: toma.urlOrigen ?? "",
    reflexion: toma.reflexion,
    lugar: toma.lugar ?? null,
    fecha: toma.fecha,
    lat: toma.lat ?? null,
    lon: toma.lon ?? null,
    resolucion: toma.resolucion ?? null,
    formato: toma.formato ?? null,
    exif: toma.exif ?? null,
    likes: [],
    comentarios: toma.comentarios ?? [],
  };
}

/**
 * Lee la publicación original para mostrar el nombre, la foto y los datos
 * actuales de su autor. Si ya no existe o no se puede leer, se mantiene la
 * vista local de solo lectura.
 */
export async function refrescarTomaCompartida(
  toma: TomaGuardada,
): Promise<TomaCompartida | null> {
  const autorUid = toma.origenAutorUid;
  const tomaId = toma.origenCompartidaId;
  if (!autorUid || !tomaId) return null;
  try {
    const documento = await getDoc(
      doc(baseDatos, "usuarios", autorUid, "tomas", tomaId),
    );
    if (!documento.exists()) return null;
    const datos = documento.data();
    if (datos.compartir !== true) return null;

    let autor = toma.origenAutorNombre ?? "Amigo";
    let fotoGuardada: unknown = toma.origenAutorFotoUrl ?? null;
    try {
      const perfil = await getDoc(doc(baseDatos, "perfiles", autorUid));
      if (perfil.exists()) {
        const datosPerfil = perfil.data();
        autor = texto(datosPerfil.apodo) || texto(datosPerfil.nombre) || autor;
        fotoGuardada = datosPerfil.fotoUrl;
      }
    } catch (error) {
      console.warn("[CENIT] no se pudo leer el perfil del autor:", error);
    }
    const autorFotoUrl = await resolverFotoDePerfil(autorUid, fotoGuardada);

    return {
      id: tomaId,
      autorUid,
      autor,
      autorFotoUrl,
      url: texto(datos.url) || toma.urlOrigen || "",
      reflexion: texto(datos.reflexion),
      lugar: typeof datos.lugar === "string" ? datos.lugar : null,
      fecha: texto(datos.fecha),
      lat: typeof datos.lat === "number" ? datos.lat : null,
      lon: typeof datos.lon === "number" ? datos.lon : null,
      resolucion: typeof datos.resolucion === "string" ? datos.resolucion : null,
      formato: typeof datos.formato === "string" ? datos.formato : null,
      exif: datos.exif ?? null,
      likes: listaTextos(datos.likes),
      comentarios: [
        ...listaComentarios(datos.comentarios),
        ...listaComentarios(datos.comentariosAmigos),
      ],
    };
  } catch (error) {
    console.warn("[CENIT] no se pudo leer la publicación guardada:", error);
    return null;
  }
}

/**
 * Guarda una foto compartida en los archivos privados de la app y la añade a
 * "Tomas guardadas", para que aparezca en Ajustes como una foto más.
 */
export async function guardarFotoCompartida(toma: TomaCompartida): Promise<void> {
  if (await fotoCompartidaEstaGuardada(toma.id)) return;

  /* Foto ajena: se guarda solo como copia local para verla sin internet.
   * El último parámetro evita que se suba a nuestra carpeta de la nube. */
  const nueva = await guardarToma(
    toma.url,
    toma.reflexion,
    false,
    {
      lat: toma.lat ?? undefined,
      lon: toma.lon ?? undefined,
      lugar: toma.lugar ?? undefined,
      resolucion: toma.resolucion ?? undefined,
      formato: toma.formato ?? undefined,
      exif: toma.exif ?? undefined,
      urlOrigen: toma.url,
      origenAutorUid: toma.autorUid,
      origenAutorNombre: toma.autor,
      origenAutorFotoUrl: toma.autorFotoUrl,
    },
    false,
  );
  await actualizarDatosToma(nueva.id, {
    fecha: toma.fecha,
    origenCompartidaId: toma.id,
    /* Las fotos de amigos sí entran en la colección voluntaria al guardarlas. */
    guardado: true,
  });
}

/** Quita la copia guardada de una publicación compartida. */
export async function quitarFotoCompartida(id: string): Promise<void> {
  const tomas = await obtenerTomas();
  const copia = tomas.find((toma) => toma.origenCompartidaId === id);
  if (!copia) return;
  await borrarToma(copia.id);
}
