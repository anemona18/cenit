import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { BottomNav, type TabId } from "../BottomNav/BottomNav";
import { guardarApodo, leerApodo, obtenerEstadoNotificacionesSociales } from "../../services/amigos";
import { obtenerTomas, urlDeToma, type TomaGuardada } from "../../services/guardado";
import {
  NOMBRE_POR_DEFECTO,
  avatarEnCache,
  inicialesDe,
  nombreCompleto,
  obtenerUsuario,
  urlDeAvatar,
  usuarioEnCache,
  type Usuario,
} from "../../services/usuario";

import ajustes from "../../assets/figma/perfil-ajustes.svg";
import lineaSeparacion from "../../assets/figma/perfil-linea-separacion.svg";
import flechaIzquierda from "../../assets/figma/perfil-flecha-izquierda.svg";
import flechaDerecha from "../../assets/figma/perfil-flecha-derecha.svg";
import lineaCalendario from "../../assets/figma/perfil-linea-calendario.svg";

import styles from "./PerfilScreen.module.css";

type PerfilScreenProps = {
  activo: TabId;
  onTabChange: (tab: TabId) => void;
  onAbrirToma: (toma: TomaGuardada) => void;
  onAbrirAjustes: () => void;
  version: number;
  datosVersion: number;
};

const DIAS_SEMANA = ["L", "M", "X", "J", "V", "S", "D"];

function claveDeFecha(fecha: Date): string {
  return [
    fecha.getFullYear(),
    String(fecha.getMonth() + 1).padStart(2, "0"),
    String(fecha.getDate()).padStart(2, "0"),
  ].join("-");
}

function claveDeToma(iso: string): string {
  return claveDeFecha(new Date(iso));
}

function formatearFecha(iso: string): string {
  const fecha = new Date(iso);
  const dia = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long" }).format(fecha);
  const hora = new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(fecha);
  return `${dia} • ${hora}`;
}

function etiquetaMes(fecha: Date): string {
  const nombre = new Intl.DateTimeFormat("es-ES", { month: "long" }).format(fecha);
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${fecha.getFullYear()}`;
}

/* Días seguidos hasta hoy; si hoy aún no hay toma, se cuenta hasta ayer. */
function calcularRacha(tomas: TomaGuardada[]): number {
  const dias = new Set(tomas.map((toma) => claveDeToma(toma.fecha)));
  const fecha = new Date();
  const dia = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());

  if (!dias.has(claveDeFecha(dia))) dia.setDate(dia.getDate() - 1);

  let racha = 0;
  while (dias.has(claveDeFecha(dia))) {
    racha += 1;
    dia.setDate(dia.getDate() - 1);
  }
  return racha;
}

/** Pantalla Perfil: frame 88:494 de Figma con datos reales de las tomas. */
export function PerfilScreen({
  activo,
  onTabChange,
  onAbrirToma,
  onAbrirAjustes,
  version,
  datosVersion,
}: PerfilScreenProps): ReactNode {
  const contenidoRef = useRef<HTMLDivElement>(null);
  const [tomas, setTomas] = useState<TomaGuardada[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [usuario, setUsuario] = useState<Usuario>(
    () => usuarioEnCache() ?? { nombre: NOMBRE_POR_DEFECTO },
  );
  const [avatarUrl, setAvatarUrl] = useState<string | null | undefined>(() => avatarEnCache());
  const [apodo, setApodo] = useState("");
  const [datosListos, setDatosListos] = useState(
    () => usuarioEnCache() !== null && avatarEnCache() !== undefined,
  );
  const [mes, setMes] = useState(() => {
    const hoy = new Date();
    return new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  });
  const [amigosConNovedad, setAmigosConNovedad] = useState(false);
  useEffect(() => {
    void obtenerEstadoNotificacionesSociales()
      .then((e) => setAmigosConNovedad(e.totalNovedadesMenu > 0))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let vivo = true;
    void leerApodo().then((valor) => {
      if (vivo) setApodo(valor);
    });
    return () => {
      vivo = false;
    };
  }, [version]);

  /* Al entrar o cambiar de pestaña, la pantalla debe empezar desde arriba. */
  useEffect(() => {
    contenidoRef.current?.scrollTo({ top: 0 });
  }, [activo, version]);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const [guardado, url] = await Promise.all([obtenerUsuario(), urlDeAvatar()]);
        if (vivo) {
          setUsuario(guardado);
          setAvatarUrl(url);
        }
      } catch (error) {
        console.error("[CENIT] no se pudo cargar el usuario:", error);
      } finally {
        if (vivo) setDatosListos(true);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [version]);

  useEffect(() => {
    let vivo = true;
    /*
     * Al entrar, la muesca del menu esta deslizandose. Preparar todas las fotos
     * a la vez bloquea el hilo principal y la animacion se ve entrecortada.
     * Esperamos un instante a que termine el recorrido y entonces las cargamos.
     */
    const temporizador = window.setTimeout(() => {
      void (async () => {
        try {
          const guardadas = await obtenerTomas();
          /* Las copias de fotos de amigos no son momentos propios: se ven en
           * "Tomas guardadas", nunca mezcladas con mi perfil ni mi calendario. */
          const ordenadas = guardadas
            .filter((toma) => !toma.origenCompartidaId)
            .sort((a, b) => b.fecha.localeCompare(a.fecha));
          /* Si una sola foto no se puede leer, las demás deben seguir
           * apareciendo. Antes un único fallo dejaba la pantalla vacía. */
          const resultados = await Promise.allSettled(
            ordenadas.map(async (toma): Promise<[string, string]> => [
              toma.id,
              await urlDeToma(toma.archivo),
            ]),
          );
          const pares: [string, string][] = [];
          for (const resultado of resultados) {
            if (resultado.status === "fulfilled") pares.push(resultado.value);
          }
          if (vivo) {
            setTomas(ordenadas);
            setUrls(Object.fromEntries(pares));
          }
        } catch (error) {
          console.error("[CENIT] no se pudieron cargar las tomas del perfil:", error);
        }
      })();
    }, 420);
    return () => {
      vivo = false;
      window.clearTimeout(temporizador);
    };
  }, [version, datosVersion]);

  /* Un día con toma abre su detalle. Si hay varias tomas ese día, las
     ordenadas dejan la más reciente como primera y es la que se abre. */
  const tomasPorDia = useMemo(() => {
    const mapa = new Map<string, TomaGuardada>();
    for (const toma of tomas) {
      const clave = claveDeToma(toma.fecha);
      if (!mapa.has(clave)) mapa.set(clave, toma);
    }
    return mapa;
  }, [tomas]);

  const lugares = useMemo(() => {
    const nombres = tomas
      .map((toma) => toma.lugar?.trim())
      .filter((lugar): lugar is string => Boolean(lugar) && lugar !== "Sin ubicación");
    return new Set(nombres).size;
  }, [tomas]);

  const escapadasEsteMes = useMemo(() => {
    const hoy = new Date();
    return new Set(
      tomas
        .filter((toma) => {
          const fecha = new Date(toma.fecha);
          return fecha.getFullYear() === hoy.getFullYear() && fecha.getMonth() === hoy.getMonth();
        })
        .map((toma) => claveDeToma(toma.fecha)),
    ).size;
  }, [tomas]);

  /* Mis momentos sigue al mes elegido en el calendario. */
  const tomasDelMes = useMemo(
    () =>
      tomas.filter((toma) => {
        const fecha = new Date(toma.fecha);
        return fecha.getFullYear() === mes.getFullYear() && fecha.getMonth() === mes.getMonth();
      }),
    [tomas, mes],
  );

  const desplazamiento = (new Date(mes.getFullYear(), mes.getMonth(), 1).getDay() + 6) % 7;
  const totalDias = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
  const numeroCeldas = Math.ceil((desplazamiento + totalDias) / 7) * 7;
  const celdas = Array.from({ length: numeroCeldas }, (_, indice) => {
    const numero = indice - desplazamiento + 1;
    if (numero < 1 || numero > totalDias) return null;
    const fecha = new Date(mes.getFullYear(), mes.getMonth(), numero);
    return { numero, clave: claveDeFecha(fecha) };
  });

  const cambiarMes = (paso: number) => {
    setMes((actual) => new Date(actual.getFullYear(), actual.getMonth() + paso, 1));
  };

  return (
    <main className={styles.screen}>
      <div ref={contenidoRef} className={styles.contenido}>
        <section
          className={styles.cabecera}
          aria-label="Datos del perfil"
          data-guia="perfil-cabecera"
        >
          <div className={styles.nombreFoto}>
            {avatarUrl ? (
              <img className={styles.avatar} src={avatarUrl} alt="" aria-hidden="true" />
            ) : (
              <span className={styles.avatarIniciales} aria-hidden="true">
                {datosListos ? inicialesDe(nombreCompleto(usuario)) : ""}
              </span>
            )}
            <div className={styles.nombre}>
              <h1>{datosListos ? nombreCompleto(usuario) : ""}</h1>
              <p>
                {escapadasEsteMes} {escapadasEsteMes === 1 ? "escapada" : "escapadas"} este mes
              </p>
              <input
                className={styles.apodo}
                value={apodo}
                maxLength={24}
                placeholder="Añade un apodo"
                aria-label="Apodo para que tus amigos te encuentren"
                onChange={(evento) => setApodo(evento.target.value)}
                onBlur={() => void guardarApodo(apodo)}
                onKeyDown={(evento) => {
                  if (evento.key === "Enter") evento.currentTarget.blur();
                }}
              />
            </div>
          </div>
          <button
            type="button"
            className={styles.botonAjustes}
            onClick={onAbrirAjustes}
            aria-label="Abrir ajustes"
          >
            <img className={styles.ajustes} src={ajustes} alt="" aria-hidden="true" />
          </button>
        </section>

        <section className={styles.tarjetas} aria-label="Resumen de tomas">
          <div className={styles.tarjeta}>
            <span className={styles.etiqueta}>Total</span>
            <strong className={styles.valor}>{tomas.length}</strong>
          </div>
          <div className={styles.tarjeta}>
            <span className={styles.etiqueta}>Lugares</span>
            <strong className={styles.valor}>{lugares}</strong>
          </div>
          <div className={styles.tarjeta}>
            <span className={styles.etiqueta}>Racha</span>
            <strong className={styles.valor}>{calcularRacha(tomas)}d</strong>
          </div>
        </section>

        <img className={styles.lineaSeparacion} src={lineaSeparacion} alt="" aria-hidden="true" />

        <section className={styles.bloque}>
          <h2 className={styles.tituloSeccion}>Calendario</h2>
          <div className={styles.calendario}>
            <div className={styles.cabeceraCalendario}>
              <button
                type="button"
                className={styles.flecha}
                onClick={() => cambiarMes(-1)}
                aria-label="Mes anterior"
              >
                <img src={flechaIzquierda} alt="" aria-hidden="true" />
              </button>
              <strong className={styles.mes}>{etiquetaMes(mes)}</strong>
              <button
                type="button"
                className={styles.flecha}
                onClick={() => cambiarMes(1)}
                aria-label="Mes siguiente"
              >
                <img src={flechaDerecha} alt="" aria-hidden="true" />
              </button>
            </div>
            <img className={styles.lineaCalendario} src={lineaCalendario} alt="" aria-hidden="true" />
            <div className={styles.semana} aria-hidden="true">
              {DIAS_SEMANA.map((dia) => (
                <span key={dia}>{dia}</span>
              ))}
            </div>
            <div className={styles.rejilla}>
              {celdas.map((celda, indice) => {
                if (!celda) return <span key={indice} className={styles.celda} />;

                const toma = tomasPorDia.get(celda.clave);
                if (toma) {
                  return (
                    <button
                      type="button"
                      key={indice}
                      className={`${styles.celda} ${styles.diaConToma}`}
                      onClick={() => onAbrirToma(toma)}
                      aria-label={`Abrir toma del ${formatearFecha(toma.fecha)}`}
                    >
                      {celda.numero}
                    </button>
                  );
                }

                return (
                  <span key={indice} className={`${styles.celda} ${styles.diaNormal}`}>
                    {celda.numero}
                  </span>
                );
              })}
            </div>
          </div>
        </section>

        <section className={styles.bloqueMomentos}>
          <h2 className={styles.tituloSeccion}>Mis momentos</h2>
          {tomasDelMes.length === 0 ? (
            <p className={styles.vacio}>No hay tomas en {etiquetaMes(mes)}.</p>
          ) : (
            <div className={styles.fotos}>
              {tomasDelMes.map((toma) => (
                <button
                  type="button"
                  className={styles.foto}
                  key={toma.id}
                  onClick={() => onAbrirToma(toma)}
                  aria-label={`Abrir toma del ${formatearFecha(toma.fecha)}`}
                >
                  {urls[toma.id] && (
                    <img className={styles.fotoImagen} src={urls[toma.id]} alt="Toma guardada" />
                  )}
                  <span className={styles.fotoDegradado} aria-hidden="true" />
                  <div className={styles.fotoDatos}>
                    <span>{formatearFecha(toma.fecha)}</span>
                    <strong>{toma.lugar?.trim() || "Sin ubicación"}</strong>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className={styles.navWrapper}>
        <BottomNav active={activo} onChange={onTabChange} amigosConNovedad={amigosConNovedad} />
      </div>
    </main>
  );
}
