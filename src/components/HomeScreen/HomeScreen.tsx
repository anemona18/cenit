import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Geolocation } from "@capacitor/geolocation";

import { BottomNav, type TabId } from "../BottomNav/BottomNav";
import { Toggle } from "../Toggle/Toggle";
import { diasSinDatos, obtenerTiempo, type TiempoActual } from "../../services/tiempo";
import { lugarDe, type Lugar } from "../../services/contexto";
import { permisoUbicacion } from "../../services/ubicacion";
import { obtenerUsuario, usuarioEnCache } from "../../services/usuario";
import {
  apodoEnCache,
  leerApodo,
  obtenerAmigos,
  obtenerEstadoNotificacionesSociales,
  tomasCompartidasDe,
  type TomaCompartida,
} from "../../services/amigos";
import { obtenerTomas, type TomaGuardada } from "../../services/guardado";
import {
  compartidaAToma,
  type FocoMapa,
  type FuenteMapa,
} from "../MapaScreen/MapaScreen";
import {
  guardarNotificaciones,
  obtenerNotificaciones,
  type PreferenciasNotificaciones,
} from "../../services/notificaciones";
import { NotificationOverlay } from "../NotificationOverlay/NotificationOverlay";
import { sincronizarAvisos } from "../../services/avisos";

import fondo from "../../assets/figma/home-fondo.svg";
import montanas from "../../assets/figma/home-montanas.svg";
import sol from "../../assets/figma/home-sol.svg";
import flecha from "../../assets/figma/home-flecha.svg";
import ubicacion from "../../assets/figma/home-ubicacion.svg";
import flecha2 from "../../assets/figma/home-flecha2.svg";
import linea from "../../assets/figma/home-linea.svg";
import amanecer from "../../assets/figma/home-amanecer.svg";
import iconoAviso from "../../assets/figma/home-notificacion.svg";
import iconoAvisoRelleno from "../../assets/figma/home-notificacion-relleno.svg";
import luzDorada from "../../assets/figma/home-luz-dorada.svg";
import perfil from "../../assets/figma/home-perfil.svg";
import ubicacionTop from "../../assets/figma/home-ubicacion2.svg";
import campana from "../../assets/figma/home-campana.svg";

import styles from "./HomeScreen.module.css";

type HomeScreenProps = {
  active: TabId;
  datosVersion: number;
  onTabChange: (tab: TabId) => void;
  notificacion: boolean;
  onNotificacionCerrar: () => void;
  onAbrirAjustes: () => void;
  onAbrirPerfil: () => void;
  onAbrirMapa: () => void;
  onAbrirLugar: (foco: FocoMapa) => void;
  /** La guía avanza cuando la persona pulsa «Tarde» para ver el atardecer. */
  onGuiaTarde?: () => void;
};

type LugarReal = { nombre: string; datos: string; foco: FocoMapa };

/* Candidato real con la pestaña del mapa donde vive su marca. */
type CandidatoLugar = { toma: TomaGuardada; fuente: FuenteMapa };

/* Distancia real entre dos puntos, para elegir lugares cercanos. */
function distanciaKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const radio = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * radio * Math.asin(Math.sqrt(a));
}

function distanciaTexto(km: number): string {
  return km < 1 ? `${Math.max(1, Math.round(km * 1000))} m` : `${km.toFixed(1)} km`;
}

/* Minutos desde medianoche de una hora real "HH:mm"; null si no hay dato. */
function minutosDeHora(hora: string | undefined): number | null {
  const partes = /^(\d{1,2}):(\d{2})$/.exec(hora?.trim() ?? "");
  if (!partes) return null;
  const horas = Number(partes[1]);
  const minutos = Number(partes[2]);
  if (horas > 23 || minutos > 59) return null;
  return horas * 60 + minutos;
}

/* Día real devuelto por Open-Meteo: "Hoy" para el primero, después Lun, Mar... */
function nombreDia(fechaIso: string, indice: number): string {
  if (!fechaIso) return indice === 0 ? "Hoy" : "—";
  const hoy = new Date();
  const hoyIso =
    `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-` +
    String(hoy.getDate()).padStart(2, "0");
  if (fechaIso === hoyIso) return "Hoy";

  const fecha = new Date(`${fechaIso}T12:00:00`);
  if (Number.isNaN(fecha.getTime())) return "—";
  const corto = new Intl.DateTimeFormat("es-ES", { weekday: "short" })
    .format(fecha)
    .replace(/\./g, "");
  return corto.charAt(0).toUpperCase() + corto.slice(1);
}

export function HomeScreen({
  active,
  datosVersion,
  onTabChange,
  notificacion,
  onNotificacionCerrar,
  onAbrirAjustes,
  onAbrirPerfil,
  onAbrirMapa,
  onAbrirLugar,
  onGuiaTarde,
}: HomeScreenProps): ReactNode {
  const [periodo, setPeriodo] = useState<"manana" | "tarde">("manana");
  const [ahora, setAhora] = useState(() => new Date());
  const [tiempo, setTiempo] = useState<TiempoActual | null>(null);
  const [lugar, setLugar] = useState<Lugar | null>(null);
  const [nombre, setNombre] = useState(
    () => apodoEnCache().trim() || usuarioEnCache()?.nombre || "",
  );
  const [datosListos, setDatosListos] = useState(() => usuarioEnCache() !== null);
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [avisos, setAvisos] = useState<PreferenciasNotificaciones>({
    amanecer: false,
    luzDoradaManana: false,
    atardecer: false,
    luzDoradaTarde: false,
    comentarios: false,
  });
  const [lugaresReales, setLugaresReales] = useState<LugarReal[]>([]);
  const [candidatosLugares, setCandidatosLugares] = useState<CandidatoLugar[]>([]);
  const [posicion, setPosicion] = useState<{ lat: number; lon: number } | null>(null);
  const [estadoUbicacion, setEstadoUbicacion] = useState<"ubicando" | "con" | "sin">("ubicando");
  const [amigosConNovedad, setAmigosConNovedad] = useState(false);
  useEffect(() => {
    void obtenerEstadoNotificacionesSociales()
      .then((e) => setAmigosConNovedad(e.totalNovedadesMenu > 0))
      .catch(() => undefined);
  }, []);

  /* Evita actualizar la pantalla si la persona ya se ha ido a otra pestaña. */
  const montadoRef = useRef(true);
  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  /* Lugares reales: mis fotos del móvil y las que mis amigos han compartido.
   * Las copias guardadas de amigos se identifican con su publicación original
   * para que el mismo sitio no aparezca dos veces. */
  useEffect(() => {
    let vivo = true;
    void (async () => {
      const candidatos: CandidatoLugar[] = [];
      const vistos = new Set<string>();

      try {
        const tomas = await obtenerTomas();
        for (const toma of tomas) {
          if (typeof toma.lat !== "number" || typeof toma.lon !== "number") continue;
          const id = toma.origenCompartidaId ?? toma.id;
          if (vistos.has(id)) continue;
          vistos.add(id);
          candidatos.push({
            fuente: toma.origenCompartidaId ? "amigos" : "mias",
            toma: toma.origenCompartidaId ? { ...toma, id } : toma,
          });
        }
      } catch (error) {
        console.warn("[CENIT] mis lugares de la Home no disponibles:", error);
      }

      try {
        const amigos = await obtenerAmigos();
        const grupos = await Promise.all(
          amigos.map((amigo) =>
            tomasCompartidasDe(amigo).catch(() => [] as TomaCompartida[]),
          ),
        );
        for (const compartida of grupos.flat()) {
          if (typeof compartida.lat !== "number" || typeof compartida.lon !== "number") continue;
          if (vistos.has(compartida.id)) continue;
          vistos.add(compartida.id);
          candidatos.push({ fuente: "amigos", toma: compartidaAToma(compartida) });
        }
      } catch (error) {
        console.warn("[CENIT] lugares de amigos no disponibles:", error);
      }

      if (vivo) setCandidatosLugares(candidatos);
    })();
    return () => {
      vivo = false;
    };
  }, [datosVersion]);

  /* "Cerca de ti" es una distancia real: hasta 25 km desde tu posición.
   * Sin posición no se muestra ningún lugar lejano como si fuera cercano. */
  useEffect(() => {
    if (estadoUbicacion !== "con" || !posicion) {
      setLugaresReales([]);
      return;
    }
    const agrupados = new Map<string, CandidatoLugar & { cantidad: number; distancia: number }>();
    for (const candidato of candidatosLugares) {
      const { toma, fuente } = candidato;
      const nombre = toma.lugar?.trim();
      if (!nombre || nombre === "Sin ubicación") continue;
      if (/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(nombre)) continue;

      const distancia = posicion
        ? distanciaKm(posicion.lat, posicion.lon, toma.lat as number, toma.lon as number)
        : 0;
      if (posicion && distancia > 25) continue;

      const actual = agrupados.get(nombre);
      if (!actual) {
        agrupados.set(nombre, { toma, fuente, cantidad: 1, distancia });
      } else {
        actual.cantidad += 1;
        if (distancia < actual.distancia) {
          actual.toma = toma;
          actual.fuente = fuente;
          actual.distancia = distancia;
        }
      }
    }

    setLugaresReales(
      [...agrupados.values()]
        .sort((a, b) => a.distancia - b.distancia)
        .slice(0, 3)
        .map(({ toma, fuente, cantidad, distancia }) => ({
          nombre: toma.lugar ?? "",
          datos: posicion
            ? `${distanciaTexto(distancia)} • ${cantidad} ${cantidad === 1 ? "momento" : "momentos"}`
            : `${cantidad} ${cantidad === 1 ? "momento" : "momentos"}`,
          foco: { toma, fuente },
        })),
    );
  }, [candidatosLugares, posicion, estadoUbicacion]);

  /* La hora se refresca sola cada medio minuto, sin tocar nada mas. */
  useEffect(() => {
    const temporizador = window.setInterval(() => setAhora(new Date()), 30_000);
    return () => window.clearInterval(temporizador);
  }, []);

  /* El apodo se muestra en cuanto se abre la Home; si no hay, el nombre. */
  useEffect(() => {
    let vivo = true;
    void Promise.all([obtenerUsuario(), leerApodo()])
      .then(([usuario, apodo]) => {
        if (vivo) setNombre(apodo.trim() || usuario.nombre);
      })
      .catch((error) => {
        console.warn("[CENIT] nombre del usuario no disponible:", error);
      })
      .finally(() => {
        if (vivo) setDatosListos(true);
      });
    return () => {
      vivo = false;
    };
  }, []);

  /* Los avisos guardados se leen al entrar para que los mandos salgan encendidos. */
  useEffect(() => {
    let vivo = true;
    void obtenerNotificaciones()
      .then((guardadas) => {
        if (vivo) setAvisos(guardadas);
      })
      .catch((error) => {
        console.warn("[CENIT] avisos no disponibles:", error);
      });
    return () => {
      vivo = false;
    };
  }, []);

  /* Cada pestaña manda sobre dos avisos distintos: amanecer/luz de la mañana
   * y atardecer/luz del atardecer. Son cuatro preferencias independientes. */
  type ClaveAvisoLuz = "amanecer" | "luzDoradaManana" | "atardecer" | "luzDoradaTarde";

  const cambiarAviso = async (clave: ClaveAvisoLuz, valor: boolean) => {
    const nuevas = { ...avisos, [clave]: valor };
    try {
      /* Se guarda primero: la programación lee lo que hay en el móvil. */
      await guardarNotificaciones(nuevas);
      setAvisos(nuevas);
    } catch (error) {
      console.error("[CENIT] no se pudo guardar el aviso:", error);
    }
  };

  const avisoPrimero: ClaveAvisoLuz = periodo === "manana" ? "amanecer" : "atardecer";
  const avisoSegundo: ClaveAvisoLuz =
    periodo === "manana" ? "luzDoradaManana" : "luzDoradaTarde";

  /* La tarjeta de calidad muestra el momento elegido en las pestañas. */
  const calidad = periodo === "manana" ? tiempo?.manana : tiempo?.tarde;
  const momentoCalidad = periodo === "manana" ? "amanecer" : "atardecer";
  const diasProximos = tiempo?.proximosDias ?? diasSinDatos();

  /* La pestaña sigue al sol con las horas reales: "Tarde" entre amanecer y
   * atardecer; "Mañana" desde el atardecer hasta el siguiente amanecer. */
  const minutoActual = ahora.getHours() * 60 + ahora.getMinutes();
  const amanecerMinutos = minutosDeHora(tiempo?.amanecer);
  const atardecerMinutos = minutosDeHora(tiempo?.atardecer);
  const periodoAutomatico: "manana" | "tarde" =
    amanecerMinutos !== null &&
    atardecerMinutos !== null &&
    minutoActual >= amanecerMinutos &&
    minutoActual < atardecerMinutos
      ? "tarde"
      : "manana";

  useEffect(() => {
    setPeriodo(periodoAutomatico);
  }, [periodoAutomatico]);

  /*
   * Pide la ubicación real y con ella el tiempo de Open-Meteo.
   * En iPhone/iPad, Safari sólo enseña el aviso si la petición sale de un
   * toque de la persona; por eso también se llama desde el botón.
   */
  const pedirUbicacion = useCallback(async () => {
    if (!montadoRef.current) return;
    setEstadoUbicacion("ubicando");

    let conCoordenadas = false;
    try {
      if (!(await permisoUbicacion())) {
        if (montadoRef.current) {
          setLugar({ nombre: "Sin ubicación", ciudad: "" });
          setEstadoUbicacion("sin");
        }
        return;
      }

      const posicion = await Geolocation.getCurrentPosition({
        enableHighAccuracy: false,
        timeout: 12_000,
        maximumAge: 600_000,
      });
      if (!montadoRef.current) return;

      const lat = posicion.coords.latitude;
      const lon = posicion.coords.longitude;
      /* La posición se guarda antes de pedir el tiempo: si el tiempo falla,
       * los lugares cercanos siguen pudiendo filtrarse por distancia. */
      conCoordenadas = true;
      setPosicion({ lat, lon });
      setEstadoUbicacion("con");
      const [datos, nombreLugar] = await Promise.all([obtenerTiempo(lat, lon), lugarDe(lat, lon)]);
      if (montadoRef.current) {
        setTiempo(datos);
        setLugar(nombreLugar);
      }
    } catch (error) {
      if (montadoRef.current && !conCoordenadas) setEstadoUbicacion("sin");
      console.warn("[CENIT] tiempo real no disponible:", error);
    }
  }, []);

  useEffect(() => {
    void pedirUbicacion();
  }, [pedirUbicacion]);

  /* Con la ubicación real se programan los avisos en el propio móvil.
   * Se repite al cambiar un interruptor porque las horas son de Open-Meteo. */
  useEffect(() => {
    if (!posicion) return;
    void sincronizarAvisos(posicion).catch((error) => {
      console.warn("[CENIT] no se pudieron programar los avisos:", error);
    });
  }, [posicion, avisos]);

  const horaTexto = new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(ahora);
  const fechaTexto = new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "long",
  }).format(ahora);

  return (
    <main className={styles.screen}>
      <img className={styles.fondo} src={fondo} alt="" aria-hidden="true" />
      <img className={styles.montanas} src={montanas} alt="" aria-hidden="true" />

      <div className={styles.sol} aria-hidden="true">
        <img src={sol} alt="" />
      </div>

      <header className={styles.datosInicio}>
        <button
          type="button"
          className={styles.perfil}
          onClick={onAbrirPerfil}
          aria-label="Abrir mi perfil"
        >
          <img src={perfil} alt="" aria-hidden="true" />
          <span>{datosListos ? nombre : ""}</span>
        </button>
        <button
          type="button"
          className={styles.ubicacionTop}
          onClick={onAbrirMapa}
          aria-label="Ver mi ubicación en el mapa"
        >
          <img src={ubicacionTop} alt="" aria-hidden="true" />
          <span>
            <span className={styles.ubicacionCorta}>{lugar?.nombre ?? "Ubicando…"}</span>
            <span className={styles.ciudad}>{lugar?.ciudad ?? ""}</span>
          </span>
        </button>
        <button
          type="button"
          className={styles.campanaBoton}
          onClick={() => setPanelAbierto(true)}
          aria-label="Abrir avisos"
          aria-expanded={panelAbierto}
        >
          <img className={styles.campana} src={campana} alt="" aria-hidden="true" />
        </button>
      </header>

      <div className={styles.hora}>
        <p className={styles.horaGrande}>{horaTexto}</p>
        <p className={styles.fecha}>
          {fechaTexto}
          {tiempo ? ` · ${tiempo.descripcion}` : ""}
        </p>
      </div>

      <div className={styles.cajas}>
        <section className={styles.tarjetaHoras} aria-label="Horas de luz">
          <div className={styles.pestanas}>
            <button
              type="button"
              className={`${styles.pestana} ${periodo === "manana" ? `${styles.pestanaActiva} ${styles.glass}` : ""}`}
              onClick={() => setPeriodo("manana")}
            >
              Mañana
            </button>
            <button
              type="button"
              data-guia="tarde"
              className={`${styles.pestana} ${periodo === "tarde" ? `${styles.pestanaActiva} ${styles.glass}` : ""}`}
              onClick={() => {
                setPeriodo("tarde");
                onGuiaTarde?.();
              }}
            >
              Tarde
            </button>
          </div>

          <div className={`${styles.datosHoras} ${styles.glass}`}>
            <div className={styles.filaHora}>
              <img className={styles.iconoHora} src={periodo === "manana" ? amanecer : luzDorada} alt="" aria-hidden="true" />
              <div className={styles.textoHora}>
                <span>{periodo === "manana" ? "Amanecer" : "Atardecer"}</span>
                <strong>
                  {periodo === "manana" ? tiempo?.amanecer ?? "—" : tiempo?.atardecer ?? "—"}
                </strong>
              </div>
              <button
                type="button"
                className={styles.iconoAvisoBoton}
                onClick={() => void cambiarAviso(avisoPrimero, !avisos[avisoPrimero])}
                aria-pressed={avisos[avisoPrimero]}
                aria-label={
                  avisos[avisoPrimero]
                    ? `Quitar aviso de ${periodo === "manana" ? "amanecer" : "atardecer"}`
                    : `Avisarme de ${periodo === "manana" ? "amanecer" : "atardecer"}`
                }
              >
                <img
                  className={styles.iconoAviso}
                  src={avisos[avisoPrimero] ? iconoAvisoRelleno : iconoAviso}
                  alt=""
                  aria-hidden="true"
                />
              </button>
            </div>
            <div className={styles.filaHora}>
              <img className={styles.iconoHora} src={luzDorada} alt="" aria-hidden="true" />
              <div className={styles.textoHora}>
                <span>{periodo === "manana" ? "Luz dorada" : "Luz dorada (atardecer)"}</span>
                <strong>
                  {periodo === "manana"
                    ? tiempo?.luzDoradaManana ?? "—"
                    : tiempo?.luzDoradaTarde ?? "—"}
                </strong>
              </div>
              <button
                type="button"
                className={styles.iconoAvisoBoton}
                onClick={() => void cambiarAviso(avisoSegundo, !avisos[avisoSegundo])}
                aria-pressed={avisos[avisoSegundo]}
                aria-label={
                  avisos[avisoSegundo]
                    ? `Quitar aviso de la luz dorada de ${periodo === "manana" ? "la mañana" : "la tarde"}`
                    : `Avisarme de la luz dorada de ${periodo === "manana" ? "la mañana" : "la tarde"}`
                }
              >
                <img
                  className={styles.iconoAviso}
                  src={avisos[avisoSegundo] ? iconoAvisoRelleno : iconoAviso}
                  alt=""
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </section>

        <section
          className={`${styles.tarjetaCalidad} ${styles.glass}`}
          aria-label={`Calidad para fotografiar al ${momentoCalidad}`}
        >
          <div>
            <p className={styles.tituloCalidad}>Calidad del {momentoCalidad}</p>
            <p className={styles.valorCalidad}>
              <strong>{calidad?.calidad ?? "—"}</strong>
              <span>/ 100 • {calidad?.etiquetaCalidad ?? "sin datos"}</span>
            </p>
          </div>
          <div
            className={styles.lineaRelleno}
            role="meter"
            aria-label={`Calidad para fotografiar al ${momentoCalidad}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={calidad?.calidad ?? 0}
          >
            <span style={{ width: `${calidad?.calidad ?? 0}%` }} />
          </div>
          <div className={styles.tiempo}>
            <div>
              <span>Humedad</span>
              <span>{calidad ? `${calidad.humedad}%` : "—"}</span>
            </div>
            <div>
              <span>Nubes</span>
              <span>{calidad ? `${calidad.nubes}%` : "—"}</span>
            </div>
            <div>
              <span>Aire</span>
              <span>{calidad?.etiquetaAire ?? "—"}</span>
            </div>
          </div>
        </section>

        <section
          className={`${styles.tarjetaProximos} ${styles.glass}`}
          aria-label={`Calidad para fotografiar al ${momentoCalidad} en los próximos 7 días`}
        >
          <div className={styles.cabeceraProximos}>
            <strong>Próximos 7 días</strong>
            <span>{periodo === "manana" ? "Amanecer" : "Atardecer"}</span>
          </div>
          <div className={styles.columnasProximos}>
            {diasProximos.map((dia, indice) => {
              const esManana = periodo === "manana";
              const hora = esManana ? dia.amanecer : dia.atardecer;
              const datosDia = esManana ? dia.calidadManana : dia.calidadTarde;
              const nombre = nombreDia(dia.fecha, indice);
              return (
                <div className={styles.columnaProximos} key={`${dia.fecha || "dia"}-${indice}`}>
                  <span className={styles.horaProximos}>{hora}</span>
                  <div
                    className={styles.barraVertical}
                    role="meter"
                    aria-label={`Calidad al ${momentoCalidad} del ${nombre}: ${datosDia.calidad} de 100`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={datosDia.calidad}
                  >
                    <span style={{ height: `${datosDia.calidad}%` }} />
                  </div>
                  <span className={styles.diaProximos}>{nombre}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className={`${styles.cajaLugares} ${styles.glass}`} aria-label="Tus lugares">
          <div className={styles.cabeceraLugares}>
            <strong>Lugares cerca de ti</strong>
            <button type="button" className={styles.verMapa} onClick={onAbrirMapa}>
              Ver mapa <img src={flecha} alt="" aria-hidden="true" />
            </button>
          </div>
          {lugaresReales.length > 0 ? (
            <div className={styles.listaLugares}>
              {lugaresReales.map((lugar, index) => (
                <div key={lugar.nombre}>
                  <button
                    type="button"
                    className={styles.filaLugar}
                    onClick={() => onAbrirLugar(lugar.foco)}
                    aria-label={`Ir a la foto de ${lugar.nombre} en el mapa`}
                  >
                    <span className={styles.iconoLugar}>
                      <img src={ubicacion} alt="" aria-hidden="true" />
                    </span>
                    <span className={styles.textoLugar}>
                      <strong>{lugar.nombre}</strong>
                      <span>{lugar.datos}</span>
                    </span>
                    <img className={styles.flechaLugar} src={flecha2} alt="" aria-hidden="true" />
                  </button>
                  {index < lugaresReales.length - 1 && (
                    <img className={styles.lineaLugar} src={linea} alt="" aria-hidden="true" />
                  )}
                </div>
              ))}
            </div>
          ) : estadoUbicacion === "sin" ? (
            <button
              type="button"
              className={`${styles.sinLugares} ${styles.sinLugaresBoton}`}
              onClick={() => void pedirUbicacion()}
            >
              Sin ubicación. Toca para permitirla.
            </button>
          ) : (
            <p className={styles.sinLugares}>
              {estadoUbicacion === "ubicando"
                ? "Ubicando…"
                : "Cuando haya fotos cerca de ti, aparecerán aquí."}
            </p>
          )}
        </section>
      </div>

      {panelAbierto && (
        <>
          <button
            type="button"
            className={styles.panelFondo}
            aria-label="Cerrar avisos"
            onClick={() => setPanelAbierto(false)}
          />
          <section
            className={`${styles.panelAvisos} ${styles.glass}`}
            role="dialog"
            aria-modal="true"
            aria-label="Avisos"
          >
            <div className={styles.panelCabecera}>
              <strong>Avisos</strong>
              <button
                type="button"
                className={styles.panelCerrar}
                onClick={() => setPanelAbierto(false)}
                aria-label="Cerrar avisos"
              >
                ×
              </button>
            </div>

            <p className={styles.panelTexto}>
              Aún no hay avisos nuevos. Aquí aparecerán los avisos de tus fotos.
            </p>

            <div className={styles.panelFila}>
              <span>Aviso al amanecer</span>
              <Toggle
                checked={avisos.amanecer}
                onChange={(valor) => void cambiarAviso("amanecer", valor)}
                label="Aviso al amanecer"
              />
            </div>
            <div className={styles.panelFila}>
              <span>Luz dorada de la mañana</span>
              <Toggle
                checked={avisos.luzDoradaManana}
                onChange={(valor) => void cambiarAviso("luzDoradaManana", valor)}
                label="Luz dorada de la mañana"
              />
            </div>
            <div className={styles.panelFila}>
              <span>Aviso al atardecer</span>
              <Toggle
                checked={avisos.atardecer}
                onChange={(valor) => void cambiarAviso("atardecer", valor)}
                label="Aviso al atardecer"
              />
            </div>
            <div className={styles.panelFila}>
              <span>Luz dorada del atardecer</span>
              <Toggle
                checked={avisos.luzDoradaTarde}
                onChange={(valor) => void cambiarAviso("luzDoradaTarde", valor)}
                label="Luz dorada del atardecer"
              />
            </div>

            <button
              type="button"
              className={styles.panelEnlace}
              onClick={() => {
                setPanelAbierto(false);
                onAbrirAjustes();
              }}
            >
              Configurar avisos <img src={flecha} alt="" aria-hidden="true" />
            </button>
          </section>
        </>
      )}

      {notificacion && <NotificationOverlay onClose={onNotificacionCerrar} />}

      <div className={styles.navWrapper}>
        <BottomNav active={active} onChange={onTabChange} amigosConNovedad={amigosConNovedad} />
      </div>
    </main>
  );
}
