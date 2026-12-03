/*
 * Cálculo real del sol para la guía sobre el mapa. Usa suncalc: sólo
 * matemáticas locales con la ubicación y la hora reales, sin API ni datos
 * inventados. Los ángulos vienen en grados y el acimut desde el norte en
 * sentido horario (0 = norte, 90 = este, 180 = sur, 270 = oeste).
 */

import * as SunCalc from "suncalc";

export type PosicionSol = {
  /** Altura del sol sobre el horizonte, en grados. Negativa = bajo el horizonte. */
  altitudGrados: number;
  /** Dirección real en grados desde el norte, en sentido horario. */
  acimutGrados: number;
};

export type GuiaSol = {
  /** Dirección del amanecer de hoy; null si ese día no amanece. */
  amanecerAcimut: number | null;
  /** Dirección del atardecer de hoy; null si ese día no atardece. */
  atardecerAcimut: number | null;
  /** Hora local del amanecer de hoy, en minutos desde medianoche. */
  amanecerMinuto: number | null;
  /** Hora local del atardecer de hoy, en minutos desde medianoche. */
  atardecerMinuto: number | null;
  /** Sol a la hora elegida; null cuando está bajo el horizonte (noche). */
  sol: PosicionSol | null;
  /** Dirección de la sombra, opuesta al sol; null de noche. */
  sombraAcimut: number | null;
  /** true mientras el sol está sobre el horizonte a la hora elegida. */
  esDeDia: boolean;
  /** true desde el atardecer hasta el amanecer: ya es de noche. */
  esDeNoche: boolean;
};

function fechaValida(fecha: Date | null | undefined): fecha is Date {
  return fecha instanceof Date && Number.isFinite(fecha.getTime());
}

/** Deja cualquier ángulo dentro de 0–360 grados. */
function normalizarAcimut(grados: number): number {
  return ((grados % 360) + 360) % 360;
}

function posicionEn(fecha: Date, lat: number, lon: number): PosicionSol {
  /* SunCalc v2 devuelve los ángulos ya en grados, no en radianes. */
  const pos = SunCalc.getPosition(fecha, lat, lon);
  return {
    altitudGrados: pos.altitude,
    acimutGrados: normalizarAcimut(pos.azimuth),
  };
}

/** Dirección del sol en el instante exacto de un amanecer o atardecer. */
function acimutEn(
  fecha: Date | null | undefined,
  lat: number,
  lon: number,
): number | null {
  if (!fechaValida(fecha)) return null;
  return posicionEn(fecha, lat, lon).acimutGrados;
}

/** Minuto local del día (0–1439) de una hora del amanecer o atardecer. */
function minutoLocal(fecha: Date | null | undefined): number | null {
  if (!fechaValida(fecha)) return null;
  return fecha.getHours() * 60 + fecha.getMinutes();
}

/**
 * Direcciones reales del sol para una ubicación y una hora concretas.
 * El amanecer y el atardecer son siempre los de hoy; la posición del sol y
 * la sombra cambian con la hora elegida en la barra.
 */
export function obtenerGuiaSol(
  lat: number,
  lon: number,
  fecha: Date = new Date(),
): GuiaSol {
  /* El desfase del móvil hace que el día sea el civil ("hoy"), no el solar. */
  const desfaseMinutos = -fecha.getTimezoneOffset();
  const tiempos = SunCalc.getTimes(fecha, lat, lon, undefined, desfaseMinutos);
  const posicion = posicionEn(fecha, lat, lon);
  const esDeDia = posicion.altitudGrados > 0;
  const sol = esDeDia ? posicion : null;
  const amanecerMinuto = minutoLocal(tiempos.sunrise);
  const atardecerMinuto = minutoLocal(tiempos.sunset);

  /* De noche se cuenta desde el atardecer; así el amanecer aún no lo es. */
  const minutoAhora = fecha.getHours() * 60 + fecha.getMinutes();
  const esDeNoche =
    amanecerMinuto !== null && atardecerMinuto !== null
      ? minutoAhora < amanecerMinuto || minutoAhora >= atardecerMinuto
      : !esDeDia;

  return {
    amanecerAcimut: acimutEn(tiempos.sunrise, lat, lon),
    atardecerAcimut: acimutEn(tiempos.sunset, lat, lon),
    amanecerMinuto,
    atardecerMinuto,
    sol,
    sombraAcimut: sol ? normalizarAcimut(sol.acimutGrados + 180) : null,
    esDeDia,
    esDeNoche,
  };
}
