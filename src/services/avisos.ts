import { Geolocation } from "@capacitor/geolocation";
import {
  LocalNotifications,
  type LocalNotificationSchema,
} from "@capacitor/local-notifications";
import { Preferences } from "@capacitor/preferences";

import { obtenerNotificaciones, type PreferenciasNotificaciones } from "./notificaciones";
import { horasSolProximosDias } from "./tiempo";

export type Coordenadas = { lat: number; lon: number };

export type EstadoAvisos = {
  permiso: boolean;
  programados: number;
  sinUbicacion: boolean;
};

const CANAL = "cenit-luz";
const ID_BASE = 7000;
const ID_PRUEBA = 7999;
const CLAVE_UBICACION = "cenit:avisos-ubicacion";

type ClaveLuz = Extract<
  keyof PreferenciasNotificaciones,
  "amanecer" | "luzDoradaManana" | "atardecer" | "luzDoradaTarde"
>;

type TipoAviso = {
  clave: ClaveLuz;
  momento: "amanecer" | "atardecer";
  minutos: number;
  titulo: string;
  cuerpo: string;
};

/*
 * Horas elegidas con Ana: salida y puesta de sol a la hora real, y los avisos
 * de luz dorada en la mitad de esa franja (30 min después / 30 min antes).
 */
const AVISOS: TipoAviso[] = [
  {
    clave: "amanecer",
    momento: "amanecer",
    minutos: 0,
    titulo: "Aviso al amanecer",
    cuerpo: "Sale el sol. Es momento de fotografiar.",
  },
  {
    clave: "luzDoradaManana",
    momento: "amanecer",
    minutos: 30,
    titulo: "Luz dorada de la mañana",
    cuerpo: "La luz está en su punto. Haz tu foto.",
  },
  {
    clave: "atardecer",
    momento: "atardecer",
    minutos: 0,
    titulo: "Aviso al atardecer",
    cuerpo: "El sol se pone. Busca tu momento.",
  },
  {
    clave: "luzDoradaTarde",
    momento: "atardecer",
    minutos: -30,
    titulo: "Luz dorada del atardecer",
    cuerpo: "La luz está en su punto. Haz tu foto.",
  },
];

async function crearCanal(): Promise<void> {
  try {
    await LocalNotifications.createChannel({
      id: CANAL,
      name: "Avisos de luz",
      description: "Amanecer, atardecer y luz dorada",
      importance: 4,
      visibility: 1,
      vibration: true,
    });
  } catch (error) {
    console.warn("[CENIT] canal de avisos no disponible:", error);
  }
}

export type EstadoPermisoAvisos =
  | "granted"
  | "denied"
  | "prompt"
  | "prompt-with-rationale"
  | "sin-plugin";

/* Sólo mira el permiso, sin preguntar nada al abrir Ajustes. */
export async function estadoPermisoAvisos(): Promise<EstadoPermisoAvisos> {
  try {
    return (await LocalNotifications.checkPermissions()).display;
  } catch (error) {
    console.warn("[CENIT] permiso de notificaciones no disponible:", error);
    return "sin-plugin";
  }
}

/* Pide permiso al sistema sólo cuando se activa un aviso, nunca al abrir la app. */
export async function permisoAvisos(): Promise<boolean> {
  try {
    const actual = await LocalNotifications.checkPermissions();
    if (actual.display === "granted") return true;
    if (actual.display === "denied") return false;
    const pedido = await LocalNotifications.requestPermissions();
    return pedido.display === "granted";
  } catch (error) {
    console.warn("[CENIT] permiso de notificaciones no disponible:", error);
    return false;
  }
}

/* Quita sólo los avisos creados por CENIT, no otros del teléfono. */
export async function cancelarAvisos(): Promise<void> {
  try {
    const pendientes = await LocalNotifications.getPending();
    const propios = pendientes.notifications.filter(
      (notificacion) =>
        notificacion.id >= ID_BASE && notificacion.id <= ID_PRUEBA,
    );
    if (propios.length > 0) {
      await LocalNotifications.cancel({
        notifications: propios.map((notificacion) => ({ id: notificacion.id })),
      });
    }
  } catch (error) {
    console.warn("[CENIT] no se pudieron quitar los avisos:", error);
  }
}

/* Distancia real para saber si la persona se ha cambiado de sitio. */
function distanciaKm(a: Coordenadas, b: Coordenadas): number {
  const radio = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const valor =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * radio * Math.asin(Math.sqrt(valor));
}

async function ubicacionGuardada(): Promise<Coordenadas | null> {
  try {
    const { value } = await Preferences.get({ key: CLAVE_UBICACION });
    if (!value) return null;
    const datos: unknown = JSON.parse(value);
    if (datos && typeof datos === "object") {
      const guardada = datos as Partial<Coordenadas>;
      if (typeof guardada.lat === "number" && typeof guardada.lon === "number") {
        return { lat: guardada.lat, lon: guardada.lon };
      }
    }
  } catch (error) {
    console.warn("[CENIT] ubicación anterior de los avisos no disponible:", error);
  }
  return null;
}

async function ubicacionActual(coords?: Coordenadas): Promise<Coordenadas | null> {
  if (coords) return coords;
  try {
    const actual = await Geolocation.checkPermissions();
    const permiso =
      actual.location === "granted"
        ? actual
        : await Geolocation.requestPermissions({ permissions: ["location"] });
    if (permiso.location !== "granted") return null;

    const posicion = await Geolocation.getCurrentPosition({
      enableHighAccuracy: false,
      timeout: 12_000,
      maximumAge: 600_000,
    });
    return { lat: posicion.coords.latitude, lon: posicion.coords.longitude };
  } catch (error) {
    console.warn("[CENIT] ubicación de los avisos no disponible:", error);
    return null;
  }
}

/*
 * Vuelve a programar los avisos con las horas reales de los próximos 3 meses.
 * Se llama al abrir la Home o Ajustes (que detecta si cambiaste de sitio) y al
 * cambiar un interruptor.
 */
export async function sincronizarAvisos(coords?: Coordenadas): Promise<EstadoAvisos> {
  await crearCanal();
  const preferencias = await obtenerNotificaciones();
  await cancelarAvisos();

  const activos = AVISOS.filter((aviso) => preferencias[aviso.clave]);
  if (activos.length === 0) {
    return { permiso: false, programados: 0, sinUbicacion: false };
  }

  const permiso = await permisoAvisos();
  if (!permiso) {
    return { permiso: false, programados: 0, sinUbicacion: false };
  }

  const ubicacion = await ubicacionActual(coords);
  if (!ubicacion) {
    return { permiso: true, programados: 0, sinUbicacion: true };
  }

  const anterior = await ubicacionGuardada();
  if (anterior && distanciaKm(anterior, ubicacion) > 25) {
    console.info("[CENIT] ubicación cambiada: avisos reprogramados para el sitio nuevo");
  }

  let horas;
  try {
    horas = await horasSolProximosDias(ubicacion.lat, ubicacion.lon);
  } catch (error) {
    console.warn("[CENIT] horas de los avisos no disponibles:", error);
    return { permiso: true, programados: 0, sinUbicacion: false };
  }

  /* Se descartan las horas que ya pasaron hoy (margen de 1 minuto). */
  const desde = Date.now() + 60_000;
  const notificaciones: LocalNotificationSchema[] = [];
  horas.forEach((dia, indiceDia) => {
    activos.forEach((aviso, indiceAviso) => {
      const base = new Date(dia[aviso.momento]);
      if (Number.isNaN(base.getTime())) return;
      const at = new Date(base.getTime() + aviso.minutos * 60_000);
      if (at.getTime() < desde) return;
      notificaciones.push({
        id: ID_BASE + indiceDia * 10 + indiceAviso,
        title: aviso.titulo,
        body: aviso.cuerpo,
        schedule: { at },
        /* Sin alarma exacta: evita pedir ajustes especiales del móvil. */
        isExactNotification: false,
        channelId: CANAL,
      });
    });
  });

  if (notificaciones.length === 0) {
    return { permiso: true, programados: 0, sinUbicacion: false };
  }

  try {
    await LocalNotifications.schedule({ notifications: notificaciones });
  } catch (error) {
    console.error("[CENIT] no se pudieron programar los avisos:", error);
    return { permiso: true, programados: 0, sinUbicacion: false };
  }

  try {
    await Preferences.set({
      key: CLAVE_UBICACION,
      value: JSON.stringify(ubicacion),
    });
  } catch (error) {
    console.warn("[CENIT] no se pudo recordar la ubicación de los avisos:", error);
  }

  console.info("[CENIT] avisos programados:", notificaciones.length);
  return { permiso: true, programados: notificaciones.length, sinUbicacion: false };
}

/*
 * Prueba con el texto de un aviso que esté realmente activado, para ver hoy
 * cómo se verá. Si no hay ninguno activo, no se envía nada.
 */
export async function probarAviso(): Promise<boolean> {
  await crearCanal();
  const permiso = await permisoAvisos();
  if (!permiso) return false;

  const preferencias = await obtenerNotificaciones();
  const esManana = new Date().getHours() < 12;
  const orden: ClaveLuz[] = esManana
    ? ["luzDoradaManana", "amanecer", "luzDoradaTarde", "atardecer"]
    : ["luzDoradaTarde", "atardecer", "luzDoradaManana", "amanecer"];

  let elegido: TipoAviso | undefined;
  for (const clave of orden) {
    if (!preferencias[clave]) continue;
    elegido = AVISOS.find((aviso) => aviso.clave === clave);
    if (elegido) break;
  }
  if (!elegido) return false;

  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: ID_PRUEBA,
          title: elegido.titulo,
          body: elegido.cuerpo,
          schedule: { at: new Date(Date.now() + 3000) },
          isExactNotification: false,
          /* Para que se vea aunque la app esté abierta mientras lo probamos. */
          foreground: true,
          channelId: CANAL,
        },
      ],
    });
    return true;
  } catch (error) {
    console.error("[CENIT] no se pudo mostrar el aviso de prueba:", error);
    return false;
  }
}
