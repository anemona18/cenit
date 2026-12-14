import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Preferences } from "@capacitor/preferences";
import { getApp, getApps, initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  browserPopupRedirectResolver,
  getAuth,
  getRedirectResult,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut as signOutWeb,
  type Auth,
  type User,
} from "firebase/auth";
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from "firebase/firestore";
import { getFirestore, initializeFirestore } from "firebase/firestore";
import { deleteObject, getBytes, getDownloadURL, getStorage, ref, uploadString } from "firebase/storage";

import { obtenerCarpetas, type Carpeta } from "./carpetas";
import { clavePorCuenta } from "./cuenta";
import { aBase64, obtenerTomas, urlDeToma, type TomaGuardada } from "./guardado";
import { urlDeAvatar, avatarPendienteDePublicar, marcarAvatarPublicado } from "./usuario";

/*
 * Datos publicos del proyecto Firebase (no son secretos: ya estan dentro del
 * google-services.json que lleva la app). Firestore y Storage usan reglas
 * privadas por uid, asi que otra cuenta no puede leer nada de aqui.
 */
const configuracion = {
  apiKey: "AIzaSyBr1jzILrr_cTp6WT8ZiTnvxPpMDvshMJ4",
  authDomain: "cenit-a95e4.firebaseapp.com",
  projectId: "cenit-a95e4",
  storageBucket: "cenit-a95e4.firebasestorage.app",
  messagingSenderId: "609342395959",
  appId: "1:609342395959:android:2fd2cc478503be4b9891b2",
};

const app = getApps().length ? getApp() : initializeApp(configuracion);

/*
 * En Safari/iPad (sobre todo iOS 26) el transporte por defecto de Firestore
 * (WebChannel con streaming) puede quedarse esperando para siempre y entonces
 * no llegan ni el perfil ni las fotos. El sondeo largo es más lento en teoría,
 * pero es el transporte que funciona de forma fiable en Safari. Android sigue
 * usando exactamente el mismo transporte de siempre.
 */
function crearBaseDatos() {
  if (Capacitor.isNativePlatform()) return getFirestore(app);
  try {
    return initializeFirestore(app, { experimentalForceLongPolling: true });
  } catch {
    return getFirestore(app);
  }
}

export const baseDatos = crearBaseDatos();
const almacen = getStorage(app);

let authWeb: Auth | null = null;

/* En el movil hace falta IndexedDB para no perder la sesion web al cerrar. */
function auth(): Auth {
  if (!authWeb) {
    authWeb = Capacitor.isNativePlatform()
      ? initializeAuth(app, {
          persistence: indexedDBLocalPersistence,
          popupRedirectResolver: browserPopupRedirectResolver,
        })
      : getAuth(app);
  }
  return authWeb;
}

export function sesionWebActiva(): boolean {
  return Boolean(auth().currentUser);
}

/* Datos reales de la cuenta web. photoURL lleva mayúscula en el SDK web. */
function aSesionWeb(user: User | null | undefined): SesionWeb | null {
  if (!user?.uid) return null;
  return {
    uid: user.uid,
    email: user.email ?? null,
    nombre: user.displayName ?? null,
    foto: user.photoURL ?? null,
  };
}

export type SesionWeb = {
  uid: string;
  email: string | null;
  nombre: string | null;
  foto: string | null;
};

/* Espera a que Firebase termine de leer la sesión guardada en IndexedDB. */
function esperarEstadoInicial(a: Auth): Promise<User | null> {
  return new Promise((resolve) => {
    const dejarDeEscuchar = onAuthStateChanged(
      a,
      (user) => {
        dejarDeEscuchar();
        resolve(user);
      },
      (error) => {
        console.warn("[CENIT] error al leer el estado de Firebase:", error);
        dejarDeEscuchar();
        resolve(null);
      },
    );
  });
}

/*
 * En el móvil usamos el acceso de Google del propio sistema. Google bloquea el
 * inicio de sesión dentro de la WebView en algunos dispositivos y se queda
 * cargando sin volver.
 * En el navegador se abre la ventana de Google: en Safari/iPad la redirección
 * pierde la sesión al volver (bloqueo de almacenamiento de terceros), mientras
 * que la ventana se queda en la misma pestaña y sí la conserva. Si el navegador
 * bloquea la ventana, se usa la redirección como respaldo.
 */
export async function entrarConGoogle(): Promise<SesionWeb | null> {
  if (!Capacitor.isNativePlatform()) {
    const proveedor = new GoogleAuthProvider();
    /* Safari e iPad recuerdan la última cuenta de Google. Si no se pide el
     * selector, la app puede entrar con otra cuenta distinta a la del móvil
     * y parece que las fotos y el perfil no se han sincronizado. */
    proveedor.setCustomParameters({ prompt: "select_account" });
    try {
      const resultado = await signInWithPopup(auth(), proveedor);
      return aSesionWeb(resultado.user);
    } catch (error) {
      const codigo = (error as { code?: string } | null)?.code ?? "";
      const sinVentana =
        codigo === "auth/popup-blocked" ||
        codigo === "auth/operation-not-supported-in-this-environment";
      if (!sinVentana) throw error;

      await signInWithRedirect(auth(), proveedor);
      return null;
    }
  }

  const resultado = await FirebaseAuthentication.signInWithGoogle();
  const idToken = resultado.credential?.idToken;
  if (!idToken) throw new Error("Google no devolvió una cuenta.");
  const credencial = GoogleAuthProvider.credential(idToken);
  await signInWithCredential(auth(), credencial);
  return aSesionWeb(auth().currentUser);
}

export async function sesionWeb(): Promise<SesionWeb | null> {
  const a = auth();
  try {
    /* Si Safari deja esta espera colgada, no puede bloquear el arranque:
     * seguimos con el usuario que Firebase ya tenga restaurado en memoria. */
    const resultado = await conTiempoLimite(getRedirectResult(a), 8000);
    if (resultado?.user) {
      return aSesionWeb(resultado.user);
    }
  } catch (error) {
    console.warn("[CENIT] no se pudo recoger la vuelta de Google:", error);
  }

  const usuario =
    a.currentUser ??
    (await conTiempoLimite(esperarEstadoInicial(a), 8000).catch(() => null));
  return aSesionWeb(usuario);
}

export async function salirDeWeb(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch (error) {
      console.warn("[CENIT] no se pudo cerrar Google en el móvil:", error);
    }
  }
  await signOutWeb(auth());
}

export function uidActual(): string | null {
  return auth().currentUser?.uid ?? null;
}

/* Datos reales de la sesión, necesarios para invitar por correo. */
export function correoActual(): string | null {
  const correo = auth().currentUser?.email;
  return correo ? correo.trim().toLowerCase() : null;
}

export function nombreActual(): string | null {
  return auth().currentUser?.displayName ?? null;
}

function rutaArchivo(uid: string, archivo: string): string {
  return `usuarios/${uid}/tomas/${archivo}`;
}

/*
 * En la web (Safari/iPad) el almacenamiento interno del navegador puede
 * rechazar los archivos. En ese caso no hace falta copiar la foto: se pide a
 * Firebase un enlace directo y el <img> la carga desde ahí. Estos enlaces se
 * recuerdan en memoria para no pedirlos dos veces en la misma sesión.
 */
/* Las claves llevan el uid: al cambiar de cuenta no se reutiliza nada de la
 * anterior (era lo que hacía aparecer la foto de gmail en la cuenta de alumnos). */
const enlacesTomas = new Map<string, string>();

/*
 * Enlaces de las fotos de perfil. No se guardan como definitivos: el enlace de
 * Firebase cambia cuando se sube una foto nueva, así que se pide el actual
 * (una sola vez por uid a la vez) y solo se recuerda el fallo, que se puede
 * reintentar al rato. Antes bastaba un fallo puntual para que el amigo se
 * quedara con las iniciales toda la sesión.
 */
const avataresEnCurso = new Map<string, Promise<string | null>>();
const avataresSinEnlace = new Map<string, number>();
const REINTENTO_AVATAR_MS = 60000;

function rutaAvatar(uid: string): string {
  return `usuarios/${uid}/perfil/avatar.jpg`;
}

/** Comprueba que un valor guardado sirve como enlace de imagen. */
export function esEnlaceDeFoto(valor: unknown): valor is string {
  if (typeof valor !== "string") return false;
  const limpio = valor.trim();
  return /^https?:\/\//i.test(limpio) || limpio.startsWith("data:image/");
}

/** True si el enlace es la foto de perfil publicada de esa misma cuenta. */
function apuntaAlPerfilDe(url: string, uid: string): boolean {
  const ruta = rutaAvatar(uid);
  return url.includes(ruta) || url.includes(encodeURIComponent(ruta));
}

/*
 * Enlace de una foto de perfil publicada. Las reglas de Storage permiten leer
 * usuarios/{uid}/perfil/** a cualquier usuario con sesión, así que se puede
 * recuperar el enlace incluso si el perfil no lo tiene guardado.
 * Esto NO se puede hacer con las tomas (usuarios/{uid}/tomas/**): esas solo
 * las puede leer su dueño.
 */
export function enlaceDeAvatarDe(uid: string): Promise<string | null> {
  if (!uid) return Promise.resolve(null);
  const ultimoFallo = avataresSinEnlace.get(uid);
  if (ultimoFallo && Date.now() - ultimoFallo < REINTENTO_AVATAR_MS) return Promise.resolve(null);
  const enCurso = avataresEnCurso.get(uid);
  if (enCurso) return enCurso;

  const promesa = (async () => {
    try {
      const url = await conTiempoLimite(getDownloadURL(ref(almacen, rutaAvatar(uid))), 15000);
      avataresSinEnlace.delete(uid);
      return url;
    } catch (error) {
      console.warn("[CENIT] no se pudo obtener el enlace del avatar:", uid, error);
      avataresSinEnlace.set(uid, Date.now());
      return null;
    } finally {
      avataresEnCurso.delete(uid);
    }
  })();
  avataresEnCurso.set(uid, promesa);
  return promesa;
}

/*
 * Foto de perfil lista para el avatar: se usa la publicada en el perfil y, si
 * falta o no es un enlace válido, se resuelve desde la ruta de perfil conocida.
 * Cuando el enlace guardado es la propia foto de perfil de esa cuenta se pide
 * el actual, porque al subir una foto nueva el anterior deja de valer.
 */
export async function resolverFotoDePerfil(
  uid: string,
  fotoUrlGuardada?: unknown,
): Promise<string | null> {
  if (!uid) return null;
  if (!esEnlaceDeFoto(fotoUrlGuardada)) return enlaceDeAvatarDe(uid);
  const guardada = fotoUrlGuardada.trim();
  if (!apuntaAlPerfilDe(guardada, uid)) return guardada;
  const actual = await enlaceDeAvatarDe(uid);
  return actual ?? guardada;
}

export async function enlaceDeToma(archivo: string): Promise<string | null> {
  const uid = uidActual();
  if (!uid) return null;
  const clave = `${uid}:${archivo}`;
  const recordado = enlacesTomas.get(clave);
  if (recordado) return recordado;
  try {
    const url = await conTiempoLimite(
      getDownloadURL(ref(almacen, rutaArchivo(uid, archivo))),
      15000,
    );
    enlacesTomas.set(clave, url);
    return url;
  } catch (error) {
    console.warn("[CENIT] no se pudo obtener el enlace de la toma:", archivo, error);
    return null;
  }
}

export async function enlaceDeAvatar(): Promise<string | null> {
  const uid = uidActual();
  if (!uid) return null;
  return enlaceDeAvatarDe(uid);
}

/* Evita que una bajada lenta deje la sincronización esperando para siempre. */
function conTiempoLimite<T>(promesa: Promise<T>, milisegundos: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const temporizador = setTimeout(() => reject(new Error("Tiempo de espera agotado")), milisegundos);
    promesa.then(
      (valor) => {
        clearTimeout(temporizador);
        resolve(valor);
      },
      (error: unknown) => {
        clearTimeout(temporizador);
        reject(error);
      },
    );
  });
}

function bytesABase64(bytes: ArrayBuffer | Uint8Array): string {
  const octetos = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binario = "";
  const tamano = 0x8000;
  for (let i = 0; i < octetos.length; i += tamano) {
    binario += String.fromCharCode(...octetos.subarray(i, i + tamano));
  }
  return btoa(binario);
}

export function datosAToma(id: string, datos: Record<string, unknown>): TomaGuardada {
  return {
    id,
    archivo: String(datos.archivo ?? `${id}.jpg`),
    reflexion: typeof datos.reflexion === "string" ? datos.reflexion : "",
    compartir: datos.compartir === true,
    fecha: typeof datos.fecha === "string" ? datos.fecha : new Date().toISOString(),
    ...(typeof datos.lugar === "string" ? { lugar: datos.lugar } : {}),
    ...(typeof datos.lat === "number" ? { lat: datos.lat } : {}),
    ...(typeof datos.lon === "number" ? { lon: datos.lon } : {}),
    ...(typeof datos.resolucion === "string" ? { resolucion: datos.resolucion } : {}),
    ...(typeof datos.formato === "string" ? { formato: datos.formato } : {}),
    ...(datos.exif != null ? { exif: datos.exif as TomaGuardada["exif"] } : {}),
    ...(datos.meGusta === true ? { meGusta: true } : {}),
    ...(datos.guardado === true ? { guardado: true } : {}),
    ...(Array.isArray(datos.comentarios) ? { comentarios: datos.comentarios as TomaGuardada["comentarios"] } : {}),
    ...(typeof datos.origenCompartidaId === "string"
      ? { origenCompartidaId: datos.origenCompartidaId }
      : {}),
    ...(typeof datos.urlOrigen === "string" ? { urlOrigen: datos.urlOrigen } : {}),
    ...(typeof datos.origenAutorUid === "string"
      ? { origenAutorUid: datos.origenAutorUid }
      : {}),
    ...(typeof datos.origenAutorNombre === "string"
      ? { origenAutorNombre: datos.origenAutorNombre }
      : {}),
    ...(typeof datos.origenAutorFotoUrl === "string"
      ? { origenAutorFotoUrl: datos.origenAutorFotoUrl }
      : {}),
  };
}

async function escribirDocumento(uid: string, toma: TomaGuardada): Promise<void> {
  /* Solo se prepara el enlace cuando la usuaria marca la foto como compartida.
   * El enlace va en un documento que solo pueden leer sus amigos confirmados. */
  let enlace: string | null | undefined = toma.compartir ? undefined : null;
  if (toma.compartir) {
    /* El amigo no puede regenerar este enlace por su cuenta: las reglas de
     * Storage solo dejan leer las tomas a su dueño. Si se queda vacío, la foto
     * no se ve, así que se reintenta una vez antes de darse por vencido. */
    for (let intento = 1; intento <= 2 && !enlace; intento += 1) {
      try {
        enlace = await conTiempoLimite(
          getDownloadURL(ref(almacen, rutaArchivo(uid, toma.archivo))),
          8000,
        );
        enlacesTomas.set(`${uid}:${toma.archivo}`, enlace);
      } catch (error) {
        /* Si falla, no borramos el enlace que ya pudiera estar guardado. */
        console.warn(
          "[CENIT] no se pudo preparar el enlace compartido:",
          toma.id,
          intento,
          error,
        );
        if (intento < 2) await new Promise((resolver) => setTimeout(resolver, 800));
      }
    }
  }

  /* Con merge se conservan los "me gusta" y comentarios que hayan dejado los
   * amigos en una foto compartida cuando la usuaria edita sus propios datos. */
  const datos: Record<string, unknown> = {
    archivo: toma.archivo,
    reflexion: toma.reflexion,
    compartir: toma.compartir,
    fecha: toma.fecha,
    lugar: toma.lugar ?? null,
    lat: toma.lat ?? null,
    lon: toma.lon ?? null,
    resolucion: toma.resolucion ?? null,
    formato: toma.formato ?? null,
    exif: toma.exif ?? null,
    meGusta: toma.meGusta ?? false,
    guardado: toma.guardado ?? false,
    comentarios: toma.comentarios ?? [],
    actualizado: serverTimestamp(),
  };
  if (enlace !== undefined) datos.url = enlace;
  /* Las copias de fotos ajenas se sincronizan solo como referencia. No se
   * guarda aquí ningún archivo ni enlace "de los nuestros". */
  if (toma.origenCompartidaId) datos.origenCompartidaId = toma.origenCompartidaId;
  if (toma.urlOrigen) datos.urlOrigen = toma.urlOrigen;
  if (toma.origenAutorUid) datos.origenAutorUid = toma.origenAutorUid;
  if (toma.origenAutorNombre) datos.origenAutorNombre = toma.origenAutorNombre;
  if (toma.origenAutorFotoUrl) datos.origenAutorFotoUrl = toma.origenAutorFotoUrl;

  await setDoc(doc(baseDatos, "usuarios", uid, "tomas", toma.id), datos, {
    merge: true,
  });
}

/* Sube una foto nueva (o actualiza sus datos) a la nube privada de la cuenta. */
export async function subirToma(toma: TomaGuardada, base64?: string): Promise<void> {
  const uid = uidActual();
  if (!uid) return;
  const datos = base64 ?? (await aBase64(await urlDeToma(toma.archivo)));

  /* Si el móvil se queda sin red un momento, se vuelve a intentar sola. */
  let ultimoError: unknown = null;
  for (let intento = 1; intento <= 3; intento += 1) {
    try {
      await conTiempoLimite(
        uploadString(ref(almacen, rutaArchivo(uid, toma.archivo)), datos, "base64", {
          contentType: "image/jpeg",
        }),
        25000,
      );
      ultimoError = null;
      break;
    } catch (error) {
      ultimoError = error;
      console.warn("[CENIT] intento de subida", intento, "falló:", toma.archivo);
      if (intento < 3) {
        await new Promise((resolver) => setTimeout(resolver, 1500 * intento));
      }
    }
  }
  if (ultimoError) throw ultimoError;

  await conTiempoLimite(escribirDocumento(uid, toma), 20000);
}

/* Actualiza solo los datos editables sin volver a subir el archivo. */
export async function actualizarTomaEnNube(toma: TomaGuardada): Promise<void> {
  const uid = uidActual();
  if (!uid) return;
  try {
    await escribirDocumento(uid, toma);
  } catch (error) {
    console.warn("[CENIT] no se pudo actualizar la toma en la nube:", error);
  }
}

/* Guarda o quita únicamente la referencia a una foto que compartió un amigo.
 * Nunca se escribe ni se borra nada en la carpeta de fotos de esa persona. */
export async function guardarReferenciaCompartida(toma: TomaGuardada): Promise<void> {
  const uid = uidActual();
  if (!uid || !toma.origenCompartidaId) return;
  await conTiempoLimite(escribirDocumento(uid, toma), 15000);
}

export async function borrarReferenciaCompartida(toma: TomaGuardada): Promise<void> {
  const uid = uidActual();
  if (!uid || !toma.origenCompartidaId) return;
  try {
    await conTiempoLimite(
      deleteDoc(doc(baseDatos, "usuarios", uid, "tomas", toma.id)),
      15000,
    );
  } catch (error) {
    console.warn("[CENIT] no se pudo quitar la referencia compartida:", error);
  }
}

/* Borra la foto de la nube y de todos los dispositivos que sincronicen. */
export async function borrarTomaDeNube(toma: TomaGuardada): Promise<void> {
  const uid = uidActual();
  if (!uid) return;
  try {
    await deleteObject(ref(almacen, rutaArchivo(uid, toma.archivo)));
  } catch (error) {
    console.warn("[CENIT] no se pudo borrar el archivo de la nube:", error);
  }
  try {
    await deleteDoc(doc(baseDatos, "usuarios", uid, "tomas", toma.id));
  } catch (error) {
    console.warn("[CENIT] no se pudo borrar el dato de la nube:", error);
  }
}

/* Sube la foto de perfil para que los amigos la vean dentro de la app. */
export async function subirAvatarPerfil(): Promise<string | null> {
  const uid = uidActual();
  if (!uid) return null;
  const ruta = rutaAvatar(uid);

  /*
   * Si en este dispositivo no se ha elegido una foto nueva, se reutiliza la que
   * ya está publicada. Se pide su enlace ACTUAL en vez de devolver uno guardado
   * en caché: así, cuando la foto se cambia desde otro móvil, este dispositivo
   * devuelve el enlace nuevo y no pisa el perfil con una URL obsoleta.
   */
  if (!(await avatarPendienteDePublicar())) {
    try {
      const publicado = await conTiempoLimite(getDownloadURL(ref(almacen, ruta)), 10000);
      avataresSinEnlace.delete(uid);
      return publicado;
    } catch (error) {
      /* Sin red (o sin permiso) no se intenta subir: se reintenta al abrir la
       * app. Solo se sigue adelante cuando la foto todavía no está publicada. */
      if (!esObjetoInexistente(error)) {
        console.warn("[CENIT] no se pudo comprobar la foto de perfil publicada:", error);
        return null;
      }
    }
  }

  const origenAvatar = await urlDeAvatar();
  if (!origenAvatar) return null;
  /* urlDeAvatar puede devolver una imagen local (data:) o un enlace de
   * Firebase (https:). En los dos casos hay que convertirla a base64 antes de
   * subirla; si no, se subiría el texto del enlace como si fuera la foto. */
  let base64: string;
  try {
    base64 = await aBase64(origenAvatar);
  } catch (error) {
    console.warn("[CENIT] no se pudo leer la foto de perfil para subirla:", error);
    return null;
  }
  if (!base64) return null;

  await conTiempoLimite(
    uploadString(ref(almacen, ruta), base64, "base64", { contentType: "image/jpeg" }),
    20000,
  );
  const url = await conTiempoLimite(getDownloadURL(ref(almacen, ruta)), 10000);
  avataresSinEnlace.delete(uid);
  /* Esta foto ya está en la nube: no hay que volver a subirla en cada apertura. */
  await marcarAvatarPublicado();
  return url;
}

/** Error de Firebase cuando el archivo todavía no existe en Storage. */
function esObjetoInexistente(error: unknown): boolean {
  const codigo = String((error as { code?: unknown } | null)?.code ?? "");
  return codigo.includes("object-not-found") || codigo.includes("not-found");
}

/* Perfil propio publicado: lo que verán los amigos dentro de la app. */
export type PerfilNube = {
  nombre: string;
  apodo: string;
  fotoUrl: string | null;
};

/*
 * Lee el perfil propio de la nube para recuperarlo en un dispositivo nuevo.
 * `null` = la cuenta todavía no tiene perfil publicado.
 * `undefined` = no se pudo leer (sin red): se volverá a intentar al abrir.
 */
export async function leerPerfilPropio(): Promise<PerfilNube | null | undefined> {
  const uid = uidActual();
  if (!uid) return null;

  try {
    const documento = await conTiempoLimite(getDoc(doc(baseDatos, "perfiles", uid)), 12000);
    if (!documento.exists()) return null;
    const datos = documento.data();
    return {
      nombre: typeof datos.nombre === "string" ? datos.nombre : "",
      apodo: typeof datos.apodo === "string" ? datos.apodo : "",
      fotoUrl: typeof datos.fotoUrl === "string" ? datos.fotoUrl : null,
    };
  } catch (error) {
    console.warn("[CENIT] no se pudo leer el perfil propio:", error);
    return undefined;
  }
}

/* Baja la foto de perfil publicada para verla en un dispositivo nuevo. */
export async function descargarAvatarPropio(): Promise<string | null> {
  const uid = uidActual();
  if (!uid) return null;

  try {
    const bytes = await conTiempoLimite(
      getBytes(ref(almacen, `usuarios/${uid}/perfil/avatar.jpg`)),
      20000,
    );
    return bytesABase64(bytes);
  } catch (error) {
    console.warn("[CENIT] no se pudo descargar la foto de perfil:", error);
    return null;
  }
}

async function sincronizarCarpetas(): Promise<void> {
  const uid = uidActual();
  if (!uid) return;
  const instantanea = await getDocs(collection(baseDatos, "usuarios", uid, "carpetas"));
  const locales = await obtenerCarpetas();
  const ids = new Set(locales.map((carpeta) => carpeta.id));
  const resultado: Carpeta[] = [...locales];

  instantanea.forEach((documento) => {
    if (ids.has(documento.id)) return;
    const datos = documento.data();
    if (typeof datos.nombre !== "string" || !Array.isArray(datos.tomas)) return;
    resultado.push({
      id: documento.id,
      nombre: datos.nombre,
      tomas: datos.tomas.filter((id): id is string => typeof id === "string"),
    });
  });

  await Preferences.set({
    key: clavePorCuenta("cenit:carpetas"),
    value: JSON.stringify(resultado),
  });
  for (const carpeta of resultado) {
    await setDoc(doc(baseDatos, "usuarios", uid, "carpetas", carpeta.id), {
      nombre: carpeta.nombre,
      tomas: carpeta.tomas,
      actualizado: serverTimestamp(),
    });
  }
}

/*
 * Una foto guardada de un amigo no es una copia independiente: sigue siendo
 * su publicación. Si el autor la borra o deja de compartirla, desaparece también
 * de aquí. Solo se LEE el documento ajeno; nunca se escribe en su cuenta.
 */
function autorDeReferencia(toma: TomaGuardada): string | null {
  if (toma.origenAutorUid) return toma.origenAutorUid;
  /* Las copias antiguas no guardaban el autor, pero se puede sacar del enlace. */
  if (!toma.urlOrigen) return null;
  try {
    const descodificado = decodeURIComponent(toma.urlOrigen);
    return descodificado.match(/\/usuarios\/([^/]+)\/tomas\//)?.[1] ?? null;
  } catch {
    return null;
  }
}

async function publicacionSigueDisponible(toma: TomaGuardada): Promise<boolean> {
  const autorUid = autorDeReferencia(toma);
  if (!autorUid || !toma.origenCompartidaId) return true;
  try {
    const publicacion = await conTiempoLimite(
      getDoc(doc(baseDatos, "usuarios", autorUid, "tomas", toma.origenCompartidaId)),
      10000,
    );
    return publicacion.exists() && publicacion.data()?.compartir === true;
  } catch (error) {
    const codigo = (error as { code?: string } | null)?.code;
    /* Sin red no se decide nada: se vuelve a mirar al abrir la app. */
    if (codigo === "permission-denied" || codigo === "not-found") return false;
    console.warn("[CENIT] no se pudo comprobar una publicación compartida:", error);
    return true;
  }
}

async function quitarCopiaAjena(toma: TomaGuardada): Promise<void> {
  const uid = uidActual();
  if (!uid) return;
  const actuales = await obtenerTomas();
  await Preferences.set({
    key: clavePorCuenta("cenit:tomas"),
    value: JSON.stringify(actuales.filter((actual) => actual.id !== toma.id)),
  });
  await Filesystem.deleteFile({
    path: `tomas/${toma.archivo}`,
    directory: Directory.Data,
  }).catch(() => undefined);
  await borrarReferenciaCompartida(toma);
  /* El mapa de enlaces de origen se reconstruye con la lista ya limpia. */
  await obtenerTomas();
}

/*
 * Comprobaciones de enlace compartido ya hechas en esta sesión (por uid y toma).
 * Si el archivo se vuelve a subir, Firebase genera un token nuevo y el enlace
 * anterior deja de valer; se detecta porque getDownloadURL devuelve otro.
 */
const enlacesCompartidosRevisados = new Set<string>();

/* ¿El enlace guardado en la nube sirve para esta toma propia? Un enlace válido
 * de Firebase apunta al archivo de esta misma cuenta. Hay documentos antiguos
 * sin "url" (o con la de otra foto) y el amigo no puede regenerarlo: las reglas
 * de Storage solo dejan leer las tomas a su dueño. */
function enlaceSirveParaToma(url: unknown, uid: string, archivo: string): boolean {
  if (!esEnlaceDeFoto(url)) return false;
  const limpio = url.trim();
  /* Un data: URL solo existe en el dispositivo del autor: no sirve para el
   * documento compartido, que tienen que poder abrir los amigos. */
  if (!/^https?:\/\//i.test(limpio)) return false;
  const ruta = rutaArchivo(uid, archivo);
  return limpio.includes(ruta) || limpio.includes(encodeURIComponent(ruta));
}

/*
 * Asegura que una toma propia compartida tenga en la nube un enlace de descarga
 * válido. Solo se toca la nube de la cuenta actual (nunca la de un amigo) y
 * solo el campo "url" con merge: ni el archivo ni el resto de datos cambian.
 */
async function repararEnlaceCompartido(
  uid: string,
  toma: TomaGuardada,
  guardado: unknown,
): Promise<"reparado" | "igual" | "fallo"> {
  const clave = `${uid}:${toma.id}`;
  const sirve = enlaceSirveParaToma(guardado, uid, toma.archivo);
  /* Ya se comprobó en esta sesión: no se repite en cada sincronización. */
  if (sirve && enlacesCompartidosRevisados.has(clave)) return "igual";
  try {
    const actual = await conTiempoLimite(
      getDownloadURL(ref(almacen, rutaArchivo(uid, toma.archivo))),
      8000,
    );
    enlacesTomas.set(`${uid}:${toma.archivo}`, actual);
    if (sirve && actual === String(guardado).trim()) {
      enlacesCompartidosRevisados.add(clave);
      return "igual";
    }
    await conTiempoLimite(
      setDoc(
        doc(baseDatos, "usuarios", uid, "tomas", toma.id),
        { url: actual },
        { merge: true },
      ),
      15000,
    );
    enlacesCompartidosRevisados.add(clave);
    return "reparado";
  } catch (error) {
    /* Se reintentará en la próxima sincronización: no se da por comprobado. */
    console.warn("[CENIT] no se pudo reparar el enlace compartido:", toma.id, error);
    return "fallo";
  }
}

/*
 * Sube lo que solo esta en el movil y baja lo que solo esta en la nube.
 * La copia local se conserva siempre para poder ver las fotos sin internet.
 */
type ResultadoSincronizacion = {
  subidas: number;
  bajadas: number;
  eliminadas: number;
};

/* Evita dos sincronizaciones a la vez al abrir la app. */
let sincronizando: Promise<ResultadoSincronizacion> | null = null;

export function sincronizarConNube(): Promise<ResultadoSincronizacion> {
  if (sincronizando) return sincronizando;
  sincronizando = sincronizar().finally(() => {
    sincronizando = null;
  });
  return sincronizando;
}

/* Comprueba si la foto está de verdad en este dispositivo. La lista guardada
 * puede existir aunque el navegador haya borrado los archivos (por ejemplo,
 * Safari al liberar espacio); en ese caso hay que volver a bajarla. */
async function existeArchivo(archivo: string): Promise<boolean> {
  /* En la web la lista guardada es la fuente de verdad: las fotos se ven con
   * su enlace de Firebase y no dependen del almacenamiento del navegador. */
  if (!Capacitor.isNativePlatform()) return true;
  try {
    await Filesystem.stat({ path: `tomas/${archivo}`, directory: Directory.Data });
    return true;
  } catch {
    return false;
  }
}

/* Baja una foto de la nube y la guarda en el dispositivo. En Safari se
 * reintenta una vez porque la escritura en IndexedDB puede fallar al abrir
 * la base de datos por primera vez. */
async function bajarToma(
  uid: string,
  id: string,
  datos: Record<string, unknown>,
): Promise<TomaGuardada | null> {
  const archivo = String(datos.archivo);
  /* Una copia de otra persona no tiene archivo en nuestra nube: solo viaja
   * su referencia, para que aparezca también en otros dispositivos. */
  if (typeof datos.origenCompartidaId === "string") return datosAToma(id, datos);
  /* En la web no se copian los archivos: la foto se mostrará con su enlace
   * directo de Firebase. Así Safari no depende de IndexedDB para ver nada. */
  if (!Capacitor.isNativePlatform()) return datosAToma(id, datos);
  try {
    const bytes = await conTiempoLimite(
      getBytes(ref(almacen, rutaArchivo(uid, archivo))),
      20000,
    );
    const base64 = bytesABase64(bytes);
    for (let intento = 1; intento <= 2; intento += 1) {
      try {
        await Filesystem.writeFile({
          path: `tomas/${archivo}`,
          data: base64,
          directory: Directory.Data,
          recursive: true,
        });
        return datosAToma(id, datos);
      } catch (error) {
        console.warn("[CENIT] intento de guardado local", intento, "falló:", archivo, error);
        if (intento < 2) await new Promise((resolver) => setTimeout(resolver, 800));
      }
    }
    return null;
  } catch (error) {
    console.warn("[CENIT] no se pudo bajar una toma de la nube:", id, error);
    return null;
  }
}

/* Lee la lista de tomas con límite de tiempo y un reintento. Sin esto, una
 * conexión que se queda a medias en Safari bloqueaba la sincronización para
 * siempre (la promesa nunca terminaba y no se volvía a intentar). */
async function leerTomasDeNube(uid: string) {
  const referencia = collection(baseDatos, "usuarios", uid, "tomas");
  for (let intento = 1; intento <= 2; intento += 1) {
    try {
      return await conTiempoLimite(getDocs(referencia), 20000);
    } catch (error) {
      console.warn("[CENIT] no se pudo leer la lista de tomas, intento", intento, error);
      if (intento === 2) throw error;
      await new Promise((resolver) => setTimeout(resolver, 1200));
    }
  }
  throw new Error("No se pudo leer la lista de tomas");
}

async function sincronizar(): Promise<ResultadoSincronizacion> {
  const uid = uidActual();
  if (!uid) return { subidas: 0, bajadas: 0, eliminadas: 0 };

  const instantanea = await leerTomasDeNube(uid);
  const enNube = new Map<string, Record<string, unknown>>();
  instantanea.forEach((documento) => enNube.set(documento.id, documento.data()));

  const locales = await obtenerTomas();
  /* Una copia guardada depende de la publicación original. Si su autor la
   * borró o dejó de compartirla, se quita de aquí y de nuestra referencia. */
  const vigentes: TomaGuardada[] = [];
  let eliminadas = 0;
  for (const toma of locales) {
    if (toma.origenCompartidaId && !(await publicacionSigueDisponible(toma))) {
      await quitarCopiaAjena(toma);
      eliminadas += 1;
      continue;
    }
    vigentes.push(toma);
  }

  /* Se conservan todos los datos locales, pero solo se consideran completos
   * los que tienen su archivo. Así una lista antigua sin fotos se repara
   * bajando de nuevo los archivos que falten. */
  const conArchivo: TomaGuardada[] = [];
  for (const toma of vigentes) {
    /* Las copias ajenas no tienen archivo nuestro: su referencia basta. */
    if (toma.origenCompartidaId || (await existeArchivo(toma.archivo))) conArchivo.push(toma);
  }

  const resultado = new Map<string, TomaGuardada>(vigentes.map((toma) => [toma.id, toma]));
  let subidas = 0;
  let bajadas = 0;

  for (const toma of conArchivo) {
    /* Nunca se sube como propia una copia guardada de otra persona. Si una
     * versión antigua subió la imagen, se quita y queda solo la referencia. */
    if (toma.origenCompartidaId) {
      const remota = enNube.get(toma.id);
      try {
        if (remota && !remota.origenCompartidaId) await borrarTomaDeNube(toma);
        if (!remota || !remota.origenCompartidaId) {
          await guardarReferenciaCompartida(toma);
          subidas += 1;
        }
      } catch (error) {
        console.warn("[CENIT] no se pudo sincronizar la referencia compartida:", error);
      }
      continue;
    }
    if (enNube.has(toma.id)) continue;
    try {
      await subirToma(toma);
      subidas += 1;
    } catch (error) {
      console.warn("[CENIT] no se pudo subir una toma antigua:", toma.id, error);
    }
  }

  const idsLocales = new Set(conArchivo.map((toma) => toma.id));
  const porBajar = [...enNube].filter(
    ([id, datos]) => !idsLocales.has(id) && typeof datos.archivo === "string",
  );

  /* En el ordenador/iPad se baja de una en una: Safari puede fallar si abre
   * IndexedDB con varias escrituras a la vez. En el móvil, de 4 en 4. */
  const tamanoLote = Capacitor.isNativePlatform() ? 4 : 1;
  for (let inicio = 0; inicio < porBajar.length; inicio += tamanoLote) {
    const lote = porBajar.slice(inicio, inicio + tamanoLote);
    const descargadas = await Promise.all(
      lote.map(([id, datos]) => bajarToma(uid, id, datos)),
    );
    for (const toma of descargadas) {
      if (!toma) continue;
      resultado.set(toma.id, toma);
      bajadas += 1;
    }
  }

  /* Repara el enlace de las tomas propias ya compartidas. Un documento antiguo
   * pudo quedarse sin "url" (o con un enlace caducado tras volver a subir la
   * foto) y entonces el amigo no ve la imagen. Solo el autor puede regenerarlo,
   * así que se hace aquí, en su cuenta y sin tocar la de nadie más. */
  const paraEnlace: Array<[TomaGuardada, Record<string, unknown>]> = [];
  for (const toma of resultado.values()) {
    /* Las copias de fotos ajenas no llevan enlace nuestro. */
    if (toma.origenCompartidaId || !toma.compartir) continue;
    const remota = enNube.get(toma.id);
    /* Solo si la publicación está realmente compartida en la nube. */
    if (!remota || remota.origenCompartidaId || remota.compartir !== true) continue;
    paraEnlace.push([toma, remota]);
  }
  let reparados = 0;
  for (let inicio = 0; inicio < paraEnlace.length; inicio += 4) {
    const lote = paraEnlace.slice(inicio, inicio + 4);
    const estados = await Promise.all(
      lote.map(([toma, remota]) => repararEnlaceCompartido(uid, toma, remota.url)),
    );
    for (const estado of estados) {
      if (estado !== "reparado") continue;
      reparados += 1;
      subidas += 1;
    }
  }

  if (subidas || bajadas || eliminadas) {
    await Preferences.set({
      key: clavePorCuenta("cenit:tomas"),
      value: JSON.stringify([...resultado.values()]),
    });
  }
  console.info("[CENIT] sincronización:", {
    enNube: enNube.size,
    locales: conArchivo.length,
    subidas,
    bajadas,
    eliminadas,
    enlacesReparados: reparados,
  });
  try {
    await conTiempoLimite(sincronizarCarpetas(), 20000);
  } catch (error) {
    console.warn("[CENIT] no se pudieron sincronizar las carpetas:", error);
  }

  return { subidas, bajadas, eliminadas };
}

/*
 * Diagnóstico temporal (se puede quitar cuando todo funcione): comprueba una a
 * una las piezas que usan las fotos, sin enseñar datos privados. Sirve para
 * saber qué falla exactamente en Safari en lugar de adivinar.
 */
export async function diagnosticarNube(): Promise<string[]> {
  const lineas: string[] = [];
  const anotar = (texto: string) => lineas.push(texto);
  const codigo = (error: unknown): string => {
    const datos = error as { code?: string; message?: string } | null;
    return datos?.code ?? datos?.message ?? String(error);
  };

  const a = auth();
  const uid = a.currentUser?.uid;
  anotar(`Plataforma: ${Capacitor.getPlatform()}`);
  anotar(`Cuenta: ${a.currentUser?.email ?? "sin sesión"}`);
  anotar(`uid: ${uid ?? "—"}`);
  if (!uid) {
    anotar("Sin sesión no se puede comprobar la nube.");
    return lineas;
  }

  /* 1. Preferencias: donde se guarda el nombre y la lista de fotos. */
  try {
    await Preferences.set({ key: "cenit:diagnostico", value: "ok" });
    const { value } = await Preferences.get({ key: "cenit:diagnostico" });
    anotar(`Preferencias: ${value === "ok" ? "ok" : "no lee"}`);
  } catch (error) {
    anotar(`Preferencias: ERROR ${codigo(error)}`);
  }

  /* 2. Lista de fotos en Firestore. */
  let primerArchivo: string | null = null;
  try {
    const instantanea = await conTiempoLimite(
      getDocs(collection(baseDatos, "usuarios", uid, "tomas")),
      15000,
    );
    anotar(`Firestore tomas: ${instantanea.size}`);
    for (const documento of instantanea.docs) {
      const archivo = documento.data().archivo;
      if (typeof archivo === "string") {
        primerArchivo = archivo;
        break;
      }
    }
  } catch (error) {
    anotar(`Firestore tomas: ERROR ${codigo(error)}`);
  }

  /* 3. Archivo de la primera foto en Storage y su enlace directo. */
  if (primerArchivo) {
    try {
      const bytes = await conTiempoLimite(
        getBytes(ref(almacen, rutaArchivo(uid, primerArchivo))),
        20000,
      );
      anotar(`Storage bytes: ${bytes.byteLength} B`);
    } catch (error) {
      anotar(`Storage bytes: ERROR ${codigo(error)}`);
    }
    try {
      const enlace = await enlaceDeToma(primerArchivo);
      anotar(`Enlace de foto: ${enlace ? "sí" : "no"}`);
    } catch (error) {
      anotar(`Enlace de foto: ERROR ${codigo(error)}`);
    }
  } else {
    anotar("No hay ninguna foto que probar.");
  }

  /* 4. Carpeta interna del navegador (IndexedDB). */
  try {
    await Filesystem.writeFile({
      path: "diagnostico/prueba.txt",
      data: "ok",
      directory: Directory.Data,
      recursive: true,
    });
    const leido = await Filesystem.readFile({
      path: "diagnostico/prueba.txt",
      directory: Directory.Data,
    });
    anotar(`Archivos internos: ${typeof leido.data === "string" ? "ok" : "ok (bytes)"}`);
    await Filesystem.deleteFile({ path: "diagnostico/prueba.txt", directory: Directory.Data });
  } catch (error) {
    anotar(`Archivos internos: ERROR ${codigo(error)}`);
  }

  /* 5. Perfil propio y enlace del avatar. */
  try {
    const perfil = await conTiempoLimite(getDoc(doc(baseDatos, "perfiles", uid)), 12000);
    anotar(`Perfil: ${perfil.exists() ? "existe" : "no existe"}`);
  } catch (error) {
    anotar(`Perfil: ERROR ${codigo(error)}`);
  }
  try {
    const avatar = await enlaceDeAvatar();
    anotar(`Enlace de avatar: ${avatar ? "sí" : "no"}`);
  } catch (error) {
    anotar(`Enlace de avatar: ERROR ${codigo(error)}`);
  }

  return lineas;
}
