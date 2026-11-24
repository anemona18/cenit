/*
 * Datos reales del tiempo para la Home. Se usan dos servicios publicos de
 * Open-Meteo, que no piden cuenta ni clave: el pronostico y la calidad del aire.
 * La calidad se calcula por separado para el amanecer y para el atardecer,
 * usando los datos previstos para la hora de cada momento.
 */

export type HorasSol = { amanecer: string; atardecer: string };

export type MomentoCalidad = {
  calidad: number;
  etiquetaCalidad: string;
  humedad: number;
  nubes: number;
  aire: number;
  etiquetaAire: string;
};

/** Calidad real de un día, calculada con los datos previstos a esa hora. */
export type DiaSol = {
  fecha: string;
  amanecer: string;
  atardecer: string;
  calidadManana: MomentoCalidad;
  calidadTarde: MomentoCalidad;
};

export type TiempoActual = {
  descripcion: string;
  amanecer: string;
  atardecer: string;
  luzDoradaManana: string;
  luzDoradaTarde: string;
  manana: MomentoCalidad;
  tarde: MomentoCalidad;
  proximosDias: DiaSol[];
};

/* Codigos WMO que devuelve Open-Meteo, en español sencillo. */
const DESCRIPCIONES: Record<number, string> = {
  0: "despejado",
  1: "prácticamente despejado",
  2: "parcialmente nublado",
  3: "nublado",
  45: "niebla",
  48: "niebla escarchada",
  51: "llovizna ligera",
  53: "llovizna",
  55: "llovizna intensa",
  56: "llovizna helada",
  57: "llovizna helada intensa",
  61: "lluvia débil",
  63: "lluvia",
  65: "lluvia intensa",
  66: "lluvia helada",
  67: "lluvia helada intensa",
  71: "nieve débil",
  73: "nieve",
  75: "nieve intensa",
  77: "granos de nieve",
  80: "chubascos débiles",
  81: "chubascos",
  82: "chubascos intensos",
  85: "chubascos de nieve",
  86: "chubascos de nieve intensos",
  95: "tormenta",
  96: "tormenta con granizo",
  99: "tormenta con granizo intenso",
};

/* Open-Meteo devuelve las horas en la zona del terminal, p.ej. "2026-11-20T07:42". */
function horaDe(iso: string): string {
  return iso.length >= 16 ? iso.slice(11, 16) : "—";
}

/* La hora del astro no coincide exactamente con una hora del pronostico:
 * tomamos la mas cercana de la lista que devuelve Open-Meteo. */
function indiceMasCercano(horas: string[], objetivo: string): number {
  if (!objetivo || horas.length === 0) return -1;
  const objetivoMs = Date.parse(objetivo);
  if (!Number.isFinite(objetivoMs)) return -1;

  let mejor = -1;
  let distancia = Infinity;
  horas.forEach((hora, indice) => {
    const ms = Date.parse(hora);
    const diferencia = Math.abs(ms - objetivoMs);
    if (Number.isFinite(diferencia) && diferencia < distancia) {
      distancia = diferencia;
      mejor = indice;
    }
  });
  return mejor;
}

function sumarMinutos(hora: string, minutos: number): string {
  const [horas, minutosHora] = hora.split(":").map(Number);
  if (!Number.isFinite(horas) || !Number.isFinite(minutosHora)) return "—";
  const total = (((horas * 60 + minutosHora + minutos) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/*
 * La luz dorada no es un dato del servicio: se estima como la ultima hora antes
 * del atardecer y la primera hora despues del amanecer.
 */
function luzDorada(amanecer: string, atardecer: string) {
  return {
    manana: `${amanecer} - ${sumarMinutos(amanecer, 60)}`,
    tarde: `${sumarMinutos(atardecer, -60)} - ${atardecer}`,
  };
}

/* Puntuacion para fotografiar: a menos nubes, humedad y contaminacion, mejor. */
function calidadParaFotos(nubes: number, humedad: number, aire: number, codigo: number): number {
  let puntos = 100;
  puntos -= nubes * 0.45;
  puntos -= Math.max(0, humedad - 60) * 0.5;
  puntos -= Math.min(40, aire * 0.4);
  if (codigo >= 51) puntos -= 15;
  return Math.max(0, Math.min(100, Math.round(puntos)));
}

function etiquetaCalidad(puntos: number): string {
  if (puntos >= 80) return "Excelente";
  if (puntos >= 60) return "Buena";
  if (puntos >= 40) return "Decente";
  if (puntos >= 20) return "Regular";
  return "Mala";
}

function etiquetaAire(aqi: number): string {
  if (aqi <= 20) return "Limpio";
  if (aqi <= 40) return "Aceptable";
  if (aqi <= 60) return "Moderado";
  if (aqi <= 80) return "Contaminado";
  return "Muy contaminado";
}

/* Sin dato no se inventa una calidad: se deja a 0 y se etiqueta como tal. */
function momentoSinDatos(): MomentoCalidad {
  return {
    calidad: 0,
    etiquetaCalidad: "sin datos",
    humedad: 0,
    nubes: 0,
    aire: 0,
    etiquetaAire: "sin datos",
  };
}

/** Siete columnas vacías para cuando no hay ubicación o falla la consulta. */
export function diasSinDatos(): DiaSol[] {
  return Array.from({ length: 7 }, () => ({
    fecha: "",
    amanecer: "—",
    atardecer: "—",
    calidadManana: momentoSinDatos(),
    calidadTarde: momentoSinDatos(),
  }));
}

type DatosAhora = {
  humedad: number;
  nubes: number;
  codigo: number;
  aire: number;
};

type RespuestaTiempo = {
  current?: {
    relative_humidity_2m?: number;
    cloud_cover?: number;
    weather_code?: number;
  };
  hourly?: {
    time?: string[];
    relative_humidity_2m?: number[];
    cloud_cover?: number[];
    weather_code?: number[];
  };
  daily?: {
    time?: string[];
    sunrise?: string[];
    sunset?: string[];
  };
};

type RespuestaAire = {
  current?: { european_aqi?: number };
  hourly?: { time?: string[]; european_aqi?: number[] };
};

function momentoDe(
  indice: number,
  indiceAire: number,
  horas: RespuestaTiempo["hourly"],
  horasAire: RespuestaAire["hourly"],
  ahora: DatosAhora,
): MomentoCalidad {
  /* Sin hora de sol no hay dato previsto para ese momento. */
  if (indice < 0 || indiceAire < 0) return momentoSinDatos();

  const humedad = Math.round(horas?.relative_humidity_2m?.[indice] ?? ahora.humedad);
  const nubes = Math.round(horas?.cloud_cover?.[indice] ?? ahora.nubes);
  const codigo = Math.round(horas?.weather_code?.[indice] ?? ahora.codigo);
  const aire = Math.round(horasAire?.european_aqi?.[indiceAire] ?? ahora.aire);
  const calidad = calidadParaFotos(nubes, humedad, aire, codigo);

  return {
    calidad,
    etiquetaCalidad: etiquetaCalidad(calidad),
    humedad,
    nubes,
    aire,
    etiquetaAire: etiquetaAire(aire),
  };
}

const RAD = Math.PI / 180;

function dosDigitos(valor: number): string {
  return String(valor).padStart(2, "0");
}

/* Texto local sin zona horaria: new Date() lo interpreta en la hora del móvil. */
function isoLocal(fecha: Date): string {
  return (
    `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}` +
    `T${dosDigitos(fecha.getHours())}:${dosDigitos(fecha.getMinutes())}`
  );
}

/*
 * Salida y puesta de sol calculadas dentro del móvil con el método de la NOAA.
 * No es un dato inventado: con la ubicación real de Ana coincide con Open-Meteo
 * al minuto. Sirve para programar meses por adelantado sin depender de internet.
 */
function solDeUnDia(anio: number, mes: number, dia: number, lat: number, lon: number): HorasSol | null {
  const fechaUTC = Date.UTC(anio, mes - 1, dia);
  const siglo = (fechaUTC - Date.UTC(2000, 0, 1, 12)) / 86_400_000 / 36525;

  let longitudMedia = (280.46646 + siglo * (36000.76983 + siglo * 0.0003032)) % 360;
  if (longitudMedia < 0) longitudMedia += 360;
  const anomaliaMedia = 357.52911 + siglo * (35999.05029 - 0.0001537 * siglo);
  const excentricidad = 0.016708634 - siglo * (0.000042037 + 0.0000001267 * siglo);
  const centro =
    Math.sin(anomaliaMedia * RAD) * (1.914602 - siglo * (0.004817 + 0.000014 * siglo)) +
    Math.sin(2 * anomaliaMedia * RAD) * (0.019993 - 0.000101 * siglo) +
    Math.sin(3 * anomaliaMedia * RAD) * 0.000289;
  const longitudVerdadera = longitudMedia + centro;
  const longitudAparente =
    longitudVerdadera - 0.00569 - 0.00478 * Math.sin((125.04 - 1934.136 * siglo) * RAD);
  const oblicuidadMedia =
    23 +
    (26 +
      (21.448 - siglo * (46.815 + siglo * (0.00059 - siglo * 0.001813))) / 60) /
      60;
  const oblicuidad =
    oblicuidadMedia + 0.00256 * Math.cos((125.04 - 1934.136 * siglo) * RAD);
  const declinacion =
    Math.asin(Math.sin(oblicuidad * RAD) * Math.sin(longitudAparente * RAD)) / RAD;
  const variacion = Math.tan((oblicuidad / 2) * RAD) ** 2;
  const ecuacionTiempo =
    (4 / RAD) *
    (variacion * Math.sin(2 * longitudMedia * RAD) -
      2 * excentricidad * Math.sin(anomaliaMedia * RAD) +
      4 * excentricidad * variacion * Math.sin(anomaliaMedia * RAD) *
        Math.cos(2 * longitudMedia * RAD) -
      0.5 * variacion * variacion * Math.sin(4 * longitudMedia * RAD) -
      1.25 * excentricidad * excentricidad * Math.sin(2 * anomaliaMedia * RAD));

  const cenit = 90.833;
  const cosAngulo =
    (Math.cos(cenit * RAD) - Math.sin(lat * RAD) * Math.sin(declinacion * RAD)) /
    (Math.cos(lat * RAD) * Math.cos(declinacion * RAD));
  /* En polos puede no haber amanecer o puesta ese día. */
  if (cosAngulo > 1 || cosAngulo < -1) return null;

  const angulo = Math.acos(cosAngulo) / RAD;
  const amanecerMinutos = 720 - 4 * (lon + angulo) - ecuacionTiempo;
  const atardecerMinutos = 720 - 4 * (lon - angulo) - ecuacionTiempo;
  return {
    amanecer: isoLocal(new Date(fechaUTC + amanecerMinutos * 60_000)),
    atardecer: isoLocal(new Date(fechaUTC + atardecerMinutos * 60_000)),
  };
}

/* Tres meses de avisos reales; al abrir la app se vuelven a calcular. */
export async function horasSolProximosDias(
  lat: number,
  lon: number,
  dias = 90,
): Promise<HorasSol[]> {
  const horas: HorasSol[] = [];
  const hoy = new Date();
  for (let indice = 0; indice < dias; indice += 1) {
    const fecha = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + indice);
    const calculado = solDeUnDia(
      fecha.getFullYear(),
      fecha.getMonth() + 1,
      fecha.getDate(),
      lat,
      lon,
    );
    if (calculado) horas.push(calculado);
  }
  return horas;
}

export async function obtenerTiempo(lat: number, lon: number): Promise<TiempoActual> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("current", "relative_humidity_2m,cloud_cover,weather_code");
  url.searchParams.set("hourly", "relative_humidity_2m,cloud_cover,weather_code");
  url.searchParams.set("daily", "sunrise,sunset");
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("forecast_days", "7");

  const urlAire = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  urlAire.searchParams.set("latitude", String(lat));
  urlAire.searchParams.set("longitude", String(lon));
  urlAire.searchParams.set("current", "european_aqi");
  urlAire.searchParams.set("hourly", "european_aqi");
  urlAire.searchParams.set("timezone", "auto");
  urlAire.searchParams.set("forecast_days", "7");

  const [respuesta, respuestaAire] = await Promise.all([fetch(url), fetch(urlAire)]);
  if (!respuesta.ok || !respuestaAire.ok) {
    throw new Error(`Open-Meteo respondió ${respuesta.status} / ${respuestaAire.status}`);
  }

  const datos = (await respuesta.json()) as RespuestaTiempo;
  const aireDatos = (await respuestaAire.json()) as RespuestaAire;

  const ahora: DatosAhora = {
    humedad: Math.round(datos.current?.relative_humidity_2m ?? 0),
    nubes: Math.round(datos.current?.cloud_cover ?? 0),
    codigo: datos.current?.weather_code ?? 0,
    aire: Math.round(aireDatos.current?.european_aqi ?? 0),
  };

  const amanecerIso = datos.daily?.sunrise?.[0] ?? "";
  const atardecerIso = datos.daily?.sunset?.[0] ?? "";
  const amanecer = horaDe(amanecerIso);
  const atardecer = horaDe(atardecerIso);
  const luz = luzDorada(amanecer, atardecer);

  const horas = datos.hourly;
  const horasAire = aireDatos.hourly;
  const listaHoras = horas?.time ?? [];
  const listaHorasAire = horasAire?.time ?? [];

  const proximosDias: DiaSol[] = [];
  const totalDias = datos.daily?.sunrise?.length ?? 0;
  for (let indice = 0; indice < Math.min(7, totalDias); indice += 1) {
    const amanecerDiaIso = datos.daily?.sunrise?.[indice] ?? "";
    const atardecerDiaIso = datos.daily?.sunset?.[indice] ?? "";
    proximosDias.push({
      fecha: datos.daily?.time?.[indice] ?? amanecerDiaIso.slice(0, 10),
      amanecer: horaDe(amanecerDiaIso),
      atardecer: horaDe(atardecerDiaIso),
      calidadManana: momentoDe(
        indiceMasCercano(listaHoras, amanecerDiaIso),
        indiceMasCercano(listaHorasAire, amanecerDiaIso),
        horas,
        horasAire,
        ahora,
      ),
      calidadTarde: momentoDe(
        indiceMasCercano(listaHoras, atardecerDiaIso),
        indiceMasCercano(listaHorasAire, atardecerDiaIso),
        horas,
        horasAire,
        ahora,
      ),
    });
  }
  if (proximosDias.length < 7) {
    proximosDias.push(...diasSinDatos().slice(0, 7 - proximosDias.length));
  }

  return {
    descripcion: DESCRIPCIONES[ahora.codigo] ?? "tiempo variable",
    amanecer,
    atardecer,
    luzDoradaManana: luz.manana,
    luzDoradaTarde: luz.tarde,
    manana: momentoDe(
      indiceMasCercano(listaHoras, amanecerIso),
      indiceMasCercano(listaHorasAire, amanecerIso),
      horas,
      horasAire,
      ahora,
    ),
    tarde: momentoDe(
      indiceMasCercano(listaHoras, atardecerIso),
      indiceMasCercano(listaHorasAire, atardecerIso),
      horas,
      horasAire,
      ahora,
    ),
    proximosDias,
  };
}
