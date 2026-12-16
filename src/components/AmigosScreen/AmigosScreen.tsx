import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import { BottomNav, type TabId } from "../BottomNav/BottomNav";
import type { FocoMapa } from "../MapaScreen/MapaScreen";
import {
  aceptarInvitacion,
  alternarMeGusta,
  anadirComentario,
  apodoEnCache,
  autorComentario,
  buscarPersonas,
  consumirNotificacionSocial,
  guardarFotoCompartida,
  invitarPorPerfil,
  invitacionesRecibidas,
  leerApodo,
  marcarCorazonSocialVisto,
  marcarMenuSocialVisto,
  obtenerAmigos,
  obtenerEstadoNotificacionesSociales,
  quitarFotoCompartida,
  rechazarInvitacion,
  sincronizarPerfil,
  tomasCompartidasDe,
  type Amigo,
  type Invitacion,
  type NotificacionSocial,
  type Perfil,
  type TomaCompartida,
} from "../../services/amigos";
import { obtenerTomas, type TomaGuardada } from "../../services/guardado";
import { nombreActual, uidActual } from "../../services/nube";
import { obtenerUsuario, urlDeAvatar, usuarioEnCache } from "../../services/usuario";

import corazonCabeceraIcono from "../../assets/figma/amigos-icono-corazon-cabecera.svg";
import corazonTarjetaIcono from "../../assets/figma/amigos-icono-corazon-tarjeta.svg";
import corazonTarjetaRellenoIcono from "../../assets/figma/amigos-icono-corazon-tarjeta-relleno.svg";
import comentarioIcono from "../../assets/figma/amigos-icono-comentario.svg";
import ubicacionIcono from "../../assets/figma/amigos-icono-ubicacion.svg";
import camaraIcono from "../../assets/figma/amigos-icono-camara.svg";
import flechaIcono from "../../assets/figma/amigos-icono-flecha.svg";
import lupaIcono from "../../assets/figma/amigos-icono-lupa.svg";
import lineaIcono from "../../assets/figma/amigos-linea-separacion.svg";
import guardarIcono from "../../assets/figma/amigos-icono-guardar.svg";
import guardarIconoRelleno from "../../assets/figma/amigos-icono-guardar-relleno.svg";

import styles from "./AmigosScreen.module.css";

type AmigosScreenProps = {
  activo: TabId;
  onTabChange: (tab: TabId) => void;
  onAbrirPerfil: () => void;
  onAbrirLugar: (foco: FocoMapa) => void;
  onAbrirFoto: (toma: TomaCompartida) => void;
  onAbrirTomaPropia: (toma: TomaGuardada) => void;
};

function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((palabra) => palabra.charAt(0).toUpperCase())
    .join("");
}

function fechaCorta(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "—";
  return new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "short" })
    .format(fecha)
    .replace(".", "");
}

type ExifDatos = {
  Make?: unknown;
  Model?: unknown;
  FocalLength?: unknown;
  FNumber?: unknown;
  ApertureValue?: unknown;
  PhotographicSensitivity?: unknown;
  ISOSpeedRatings?: unknown;
};

function textoExif(valor: unknown): string {
  if (typeof valor === "string") return valor.trim();
  if (typeof valor === "number" && Number.isFinite(valor)) return String(valor);
  if (Array.isArray(valor)) return valor.map(textoExif).filter(Boolean).join(" ");
  return "";
}

function numeroExif(valor: unknown): number | null {
  const texto = textoExif(valor);
  if (!texto) return null;
  if (texto.includes("/")) {
    const [arriba, abajo] = texto.split("/").map(Number);
    return abajo ? arriba / abajo : null;
  }
  const numero = Number(texto);
  return Number.isFinite(numero) ? numero : null;
}

/* Solo datos EXIF reales de la foto; si no los hay, se muestra "—". */
function datosCamara(toma: TomaCompartida) {
  let dato: unknown = toma.exif;
  if (typeof dato === "string") {
    try {
      dato = JSON.parse(dato);
    } catch {
      dato = null;
    }
  }
  const exif: ExifDatos = dato && typeof dato === "object" ? (dato as ExifDatos) : {};
  const camara = [exif.Make, exif.Model].map(textoExif).filter(Boolean).join(" ");
  const objetivo = numeroExif(exif.FocalLength);
  const apertura = numeroExif(exif.FNumber ?? exif.ApertureValue);
  const iso = textoExif(exif.PhotographicSensitivity ?? exif.ISOSpeedRatings);
  return {
    camara: camara || "—",
    objetivo:
      objetivo === null
        ? "—"
        : `${objetivo.toFixed(objetivo >= 10 ? 0 : 1).replace(".", ",")} mm`,
    iso: iso || "—",
    apertura: apertura === null ? "—" : `f/${apertura.toFixed(1).replace(".", ",")}`,
  };
}

/** Pantalla Amigos: feed real con fotos que otros han marcado como compartidas. */
export function AmigosScreen({
  activo,
  onTabChange,
  onAbrirPerfil,
  onAbrirLugar,
  onAbrirFoto,
  onAbrirTomaPropia,
}: AmigosScreenProps): ReactNode {
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [amigos, setAmigos] = useState<Amigo[]>([]);
  const [invitaciones, setInvitaciones] = useState<Invitacion[]>([]);
  const [fotos, setFotos] = useState<TomaCompartida[]>([]);
  const [buscado, setBuscado] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [termino, setTermino] = useState("");
  const [resultados, setResultados] = useState<Perfil[]>([]);
  const [mensaje, setMensaje] = useState("");
  const temporizadorBusqueda = useRef<number | null>(null);
  const idBusqueda = useRef(0);
  const [estadosInvitacion, setEstadosInvitacion] = useState<
    Record<string, "enviando" | "enviada" | "duplicada" | "ya-amigos">
  >({});
  const [comentariosAbiertos, setComentariosAbiertos] = useState<string | null>(null);
  const [comentario, setComentario] = useState("");
  const [notificaciones, setNotificaciones] = useState<NotificacionSocial[]>([]);
  const [novedadesCorazon, setNovedadesCorazon] = useState(0);
  const [actividadAbierta, setActividadAbierta] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null | undefined>(undefined);
  const [apodo, setApodo] = useState(() => apodoEnCache());
  const [nombreGuardado, setNombreGuardado] = useState(() => usuarioEnCache()?.nombre ?? "");
  const [guardadas, setGuardadas] = useState<string[]>([]);
  const [guardandoFoto, setGuardandoFoto] = useState("");

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    /* Publicar el perfil puede subir la foto: va en paralelo y no retrasa
     * que aparezcan los amigos y sus publicaciones. */
    void sincronizarPerfil().catch((fallo) =>
      console.warn("[CENIT] perfil no publicado:", fallo),
    );
    try {
      const [listaAmigos, listaInvitaciones, estadoSocial] =
        await Promise.all([
          obtenerAmigos(),
          invitacionesRecibidas(),
          obtenerEstadoNotificacionesSociales().catch((fallo) => {
            console.warn("[CENIT] no se pudo cargar notificaciones sociales:", fallo);
            return {
              notificaciones: [] as NotificacionSocial[],
              novedadesMenu: [] as NotificacionSocial[],
              novedadesCorazon: [] as NotificacionSocial[],
              totalNovedadesMenu: 0,
              totalNovedadesCorazon: 0,
            };
          }),
        ]);

      /* Los amigos y las invitaciones se muestran en cuanto llegan. Las fotos
       * compartidas se piden después: antes la lista entera esperaba a todas
       * las fotos y el amigo tardaba mucho en aparecer. */
      setAmigos(listaAmigos);
      setInvitaciones(listaInvitaciones);
      setNotificaciones(estadoSocial.notificaciones);
      setNovedadesCorazon(estadoSocial.totalNovedadesCorazon);

      const grupos = await Promise.all(
        listaAmigos.map((amigo) => tomasCompartidasDe(amigo).catch(() => [])),
      );
      setFotos(grupos.flat().sort((a, b) => b.fecha.localeCompare(a.fecha)));
    } catch (fallo) {
      console.error("[CENIT] no se pudo cargar Amigos:", fallo);
      setError("No se han podido cargar los datos. Comprueba tu conexión.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useEffect(() => {
    void marcarMenuSocialVisto().catch(() => undefined);
  }, []);

  useEffect(() => {
    void urlDeAvatar().then(setAvatarUrl).catch(() => setAvatarUrl(null));
    void leerApodo().then(setApodo).catch(() => setApodo(""));
    void obtenerUsuario()
      .then((usuario) => setNombreGuardado(usuario.nombre))
      .catch(() => undefined);

    const tomas = async () => {
      /* Una sola lectura local en vez de una por foto: antes cada tarjeta
       * abría las preferencias y la pantalla tardaba mucho en aparecer. */
      const lista = await obtenerTomas();
      const origenes = new Set(
        lista
          .map((toma) => toma.origenCompartidaId)
          .filter((id): id is string => Boolean(id)),
      );
      setGuardadas(
        fotos.filter((toma) => origenes.has(toma.id)).map((toma) => toma.id),
      );
    };
    void tomas();
  }, [fotos]);

  const alternarGuardarFoto = async (toma: TomaCompartida) => {
    if (guardandoFoto === toma.id) return;
    const yaGuardada = guardadas.includes(toma.id);

    /* El icono responde al instante; la descarga y la subida van después. */
    setGuardadas((lista) =>
      yaGuardada
        ? lista.filter((id) => id !== toma.id)
        : Array.from(new Set([...lista, toma.id])),
    );
    setGuardandoFoto(toma.id);
    try {
      if (yaGuardada) {
        await quitarFotoCompartida(toma.id);
      } else {
        await guardarFotoCompartida(toma);
      }
    } catch (fallo) {
      console.error("[CENIT] no se pudo actualizar la foto guardada:", fallo);
      setGuardadas((lista) =>
        yaGuardada
          ? Array.from(new Set([...lista, toma.id]))
          : lista.filter((id) => id !== toma.id),
      );
      setMensaje("No se pudo actualizar la foto. Comprueba tu conexión.");
    } finally {
      setGuardandoFoto("");
    }
  };

  const buscarTexto = async (texto: string) => {
    const limpio = texto.trim();
    const id = ++idBusqueda.current;
    setMensaje("");
    if (limpio.length < 2) {
      setBuscado(false);
      setBuscando(false);
      setResultados([]);
      return;
    }
    setBuscado(true);
    setBuscando(true);
    setResultados([]);
    try {
      const personas = await buscarPersonas(limpio);
      if (id !== idBusqueda.current) return;
      setResultados(personas);
    } catch (fallo) {
      if (id !== idBusqueda.current) return;
      console.error("[CENIT] búsqueda no disponible:", fallo);
      setMensaje("No se ha podido buscar. Inténtalo de nuevo.");
    } finally {
      if (id === idBusqueda.current) setBuscando(false);
    }
  };

  const buscar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (temporizadorBusqueda.current !== null) {
      window.clearTimeout(temporizadorBusqueda.current);
      temporizadorBusqueda.current = null;
    }
    void buscarTexto(termino);
  };

  /* Mientras se escribe, la búsqueda sale sola tras una pausa muy corta. */
  const alEscribir = (texto: string) => {
    setTermino(texto);
    setMensaje("");
    if (temporizadorBusqueda.current !== null) {
      window.clearTimeout(temporizadorBusqueda.current);
      temporizadorBusqueda.current = null;
    }
    const limpio = texto.trim();
    if (limpio.length < 2) {
      setBuscado(false);
      setBuscando(false);
      setResultados([]);
      return;
    }
    setBuscado(true);
    setBuscando(true);
    setResultados([]);
    temporizadorBusqueda.current = window.setTimeout(() => {
      temporizadorBusqueda.current = null;
      void buscarTexto(texto);
    }, 350);
  };

  useEffect(() => {
    return () => {
      if (temporizadorBusqueda.current !== null) window.clearTimeout(temporizadorBusqueda.current);
    };
  }, []);

  const invitar = async (persona: Perfil) => {
    setMensaje("");
    setEstadosInvitacion((estados) => ({ ...estados, [persona.uid]: "enviando" }));
    try {
      const resultado = await invitarPorPerfil(persona);
      setEstadosInvitacion((estados) => ({ ...estados, [persona.uid]: resultado }));
      setMensaje(
        resultado === "enviada"
          ? `Invitación enviada a ${persona.apodo || persona.nombre}.`
          : resultado === "duplicada"
            ? "Ya había una invitación pendiente."
            : "Ya sois amigos.",
      );
    } catch (fallo) {
      setEstadosInvitacion((estados) => {
        const siguientes = { ...estados };
        delete siguientes[persona.uid];
        return siguientes;
      });
      setMensaje(fallo instanceof Error ? fallo.message : "No se pudo enviar la invitación.");
    }
  };

  const aceptar = async (invitacion: Invitacion) => {
    try {
      await aceptarInvitacion(invitacion);
      void consumirNotificacionSocial(`invitacion-${invitacion.id}`).catch(() => undefined);
      await cargar();
    } catch (fallo) {
      setMensaje(fallo instanceof Error ? fallo.message : "No se pudo aceptar.");
    }
  };

  const rechazar = async (invitacion: Invitacion) => {
    try {
      await rechazarInvitacion(invitacion);
      void consumirNotificacionSocial(`invitacion-${invitacion.id}`).catch(() => undefined);
      await cargar();
    } catch (fallo) {
      setMensaje(fallo instanceof Error ? fallo.message : "No se pudo rechazar.");
    }
  };

  const darMeGusta = async (toma: TomaCompartida) => {
    try {
      await alternarMeGusta(toma);
      await cargar();
    } catch (fallo) {
      console.warn("[CENIT] no se pudo guardar el me gusta:", fallo);
      setMensaje("No se pudo guardar tu me gusta. Inténtalo de nuevo.");
    }
  };

  const enviarComentario = async (toma: TomaCompartida) => {
    if (!comentario.trim()) return;
    try {
      await anadirComentario(toma, comentario);
      setComentario("");
      await cargar();
    } catch (fallo) {
      console.warn("[CENIT] no se pudo guardar el comentario:", fallo);
    }
  };

  const abrirMapa = (toma: TomaCompartida) => {
    const comoToma: TomaGuardada = {
      id: toma.id,
      archivo: "",
      reflexion: toma.reflexion,
      compartir: true,
      fecha: toma.fecha,
      ...(typeof toma.lat === "number" ? { lat: toma.lat } : {}),
      ...(typeof toma.lon === "number" ? { lon: toma.lon } : {}),
      lugar: toma.lugar ?? undefined,
    };
    onAbrirLugar({ toma: comoToma, fuente: "amigos" });
  };

  const nombreCabecera = apodo.trim() || nombreGuardado.trim() || nombreActual() || "—";

  const abrirActividad = () => {
    if (!actividadAbierta && novedadesCorazon > 0) {
      setNovedadesCorazon(0);
      void marcarCorazonSocialVisto().catch((fallo) =>
        console.warn("[CENIT] no se pudo guardar la lectura de avisos:", fallo),
      );
    }
    setActividadAbierta((abierta) => !abierta);
  };

  const abrirNotificacion = (item: NotificacionSocial) => {
    setNotificaciones((lista) => lista.filter((n) => n.id !== item.id));
    void consumirNotificacionSocial(item.id).catch((fallo) =>
      console.warn("[CENIT] no se pudo consumir la notificación:", fallo),
    );
    setActividadAbierta(false);
    if (item.toma) onAbrirTomaPropia(item.toma);
  };

  return (
    <main className={styles.screen}>
      <div className={styles.contenido}>
        <header className={styles.cabecera}>
          <button
            type="button"
            className={styles.perfilCabeceraBoton}
            onClick={onAbrirPerfil}
            aria-label="Abrir mi perfil"
          >
            {avatarUrl ? (
              <img className={styles.avatarCabecera} src={avatarUrl} alt="" aria-hidden="true" />
            ) : (
              <span className={styles.avatarIniciales}>{iniciales(nombreCabecera)}</span>
            )}
            <h1 className={styles.nombre}>{nombreCabecera}</h1>
          </button>
          <button
            type="button"
            className={`${styles.corazonCabeceraBoton} ${
              novedadesCorazon > 0 ? styles.corazonConActividad : ""
            }`}
            onClick={abrirActividad}
            aria-label={
              novedadesCorazon > 0
                ? "Actividad en tus fotos: novedades nuevas"
                : "Actividad en tus fotos: sin avisos nuevos"
            }
            aria-expanded={actividadAbierta}
          >
            <img
              className={styles.corazonCabecera}
              src={corazonCabeceraIcono}
              alt=""
              aria-hidden="true"
            />
            {novedadesCorazon > 0 && (
              <span className={styles.contadorActividad} aria-hidden="true" />
            )}
          </button>
        </header>

        {actividadAbierta && (
          <section className={styles.actividad} aria-label="Actividad en tus fotos">
            <h2>Actividad en tus fotos</h2>
            {notificaciones.length === 0 ? (
              <p className={styles.vacio}>No tienes notificaciones nuevas.</p>
            ) : (
              notificaciones.map((item) => (
                <button
                  type="button"
                  className={styles.actividadItem}
                  key={item.id}
                  onClick={() => abrirNotificacion(item)}
                >
                  {item.texto}
                </button>
              ))
            )}
          </section>
        )}

        <p className={styles.frase}>Inspírate y planea tu próximo atardecer.</p>

        <form
          className={styles.buscarCabecera}
          onSubmit={(evento) => void buscar(evento)}
          role="search"
        >
          <button type="submit" className={styles.buscarBoton} aria-label="Buscar amigos">
            <img className={styles.iconoLupa} src={lupaIcono} alt="" aria-hidden="true" />
          </button>
          <input
            id="buscar-amigos"
            className={styles.buscarInput}
            value={termino}
            onChange={(evento) => alEscribir(evento.target.value)}
            placeholder="Busca amigos"
            aria-label="Busca amigos"
            autoComplete="off"
          />
        </form>
        <img className={styles.lineaSeparacion} src={lineaIcono} alt="" aria-hidden="true" />

        <section className={styles.feed} aria-label="Feed de amigos">
          {buscado && (
            <div className={styles.resultados} aria-label="Resultados de búsqueda">
              {resultados.map((persona) => {
                const estado = estadosInvitacion[persona.uid];
                const etiqueta =
                  estado === "enviando"
                    ? "Enviando…"
                    : estado === "enviada"
                      ? "Enviada ✓"
                      : estado === "duplicada"
                        ? "Pendiente"
                        : estado === "ya-amigos"
                          ? "Amigos"
                          : "Invitar";
                return (
                  <div className={styles.resultado} key={persona.uid}>
                    <span>
                      <strong>{persona.apodo || persona.nombre}</strong>
                      {persona.apodo && <small>{persona.nombre}</small>}
                    </span>
                    <button
                      type="button"
                      className={estado === "enviada" ? styles.invitarEnviada : undefined}
                      disabled={estado !== undefined}
                      onClick={() => void invitar(persona)}
                      aria-label={`${etiqueta} a ${persona.apodo || persona.nombre}`}
                    >
                      {etiqueta}
                    </button>
                  </div>
                );
              })}
              {buscando && <p className={styles.vacio}>Buscando…</p>}
              {!buscando && resultados.length === 0 && !mensaje && (
                <p className={styles.vacio}>No aparece nadie con ese nombre o apodo.</p>
              )}
              {mensaje && (
                <p className={styles.mensaje} role="status" aria-live="polite">
                  {mensaje}
                </p>
              )}
            </div>
          )}

          {invitaciones.length > 0 && (
            <section className={styles.invitaciones} aria-label="Invitaciones recibidas">
              <h2 className={styles.tituloInvitaciones}>Invitaciones</h2>
              {invitaciones.map((invitacion) => (
                <div className={styles.invitacion} key={invitacion.id}>
                  <span className={styles.invitacionNombre}>
                    {invitacion.deApodo || invitacion.deNombre}
                  </span>
                  <div className={styles.invitacionBotones}>
                    <button type="button" onClick={() => void aceptar(invitacion)}>
                      Aceptar
                    </button>
                    <button type="button" onClick={() => void rechazar(invitacion)}>
                      Rechazar
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {error && <p className={styles.error}>{error}</p>}
          {cargando && <p className={styles.vacio}>Cargando…</p>}
          {!cargando && amigos.length === 0 && (
            <p className={styles.vacio}>Aún no tienes amigos. Busca a alguien en la barra “Busca amigos”.</p>
          )}
          {!cargando && amigos.length > 0 && fotos.length === 0 && (
            <p className={styles.vacio}>Tus amigos aún no han compartido ninguna foto.</p>
          )}

          {fotos.map((toma) => {
            const abierto = comentariosAbiertos === `${toma.autorUid}-${toma.id}`;
            const miUid = uidActual();
            const meGusta = Boolean(miUid && toma.likes.includes(miUid));
            const exif = datosCamara(toma);
            return (
              <article className={styles.tarjeta} key={`${toma.autorUid}-${toma.id}`}>
                <header className={styles.tarjetaCabecera}>
                  {toma.autorFotoUrl ? (
                    <img
                      className={styles.avatarFoto}
                      src={toma.autorFotoUrl}
                      alt=""
                      aria-hidden="true"
                    />
                  ) : (
                    <span className={styles.avatar}>{iniciales(toma.autor)}</span>
                  )}
                  <span className={styles.datosAutor}>
                    <strong>{toma.autor}</strong>
                    <button
                      type="button"
                      className={styles.lugar}
                      onClick={() => abrirMapa(toma)}
                      aria-label={`Ver ${toma.lugar?.trim() || "Sin ubicación"} en el mapa`}
                    >
                      <img src={ubicacionIcono} alt="" aria-hidden="true" />
                      {toma.lugar?.trim() || "Sin ubicación"}
                    </button>
                  </span>
                  <time className={styles.fecha} dateTime={toma.fecha}>
                    {fechaCorta(toma.fecha)}
                  </time>
                </header>

                {toma.url ? (
                  <button
                    type="button"
                    className={styles.fotoBoton}
                    onClick={() => onAbrirFoto(toma)}
                    aria-label={`Ver detalle de la foto de ${toma.autor}`}
                  >
                    <img className={styles.foto} src={toma.url} alt={`Foto de ${toma.autor}`} />
                  </button>
                ) : (
                  <p className={styles.vacio}>Esta foto ya no está disponible.</p>
                )}

                {toma.reflexion && <p className={styles.reflexion}>{toma.reflexion}</p>}

                <div className={styles.acciones}>
                  <button
                    type="button"
                    className={styles.accion}
                    onClick={() => void darMeGusta(toma)}
                    aria-label="Me gusta"
                    aria-pressed={meGusta}
                  >
                    <img
                      className={styles.iconoCorazon}
                      src={meGusta ? corazonTarjetaRellenoIcono : corazonTarjetaIcono}
                      alt=""
                      aria-hidden="true"
                    />
                    <span className={styles.numeroSocial}>{toma.likes.length}</span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.accion} ${styles.accionComentario}`}
                    onClick={() =>
                      setComentariosAbiertos(abierto ? null : `${toma.autorUid}-${toma.id}`)
                    }
                    aria-label="Ver comentarios"
                    aria-expanded={abierto}
                  >
                    <img
                      className={styles.iconoComentario}
                      src={comentarioIcono}
                      alt=""
                      aria-hidden="true"
                    />
                    <span className={styles.numeroComentarios}>{toma.comentarios.length}</span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.accion} ${styles.accionGuardar} ${
                      guardadas.includes(toma.id) ? styles.accionGuardada : ""
                    }`}
                    onClick={() => void alternarGuardarFoto(toma)}
                    disabled={guardandoFoto === toma.id}
                    aria-label={
                      guardadas.includes(toma.id)
                        ? "Quitar foto de mis fotos guardadas"
                        : "Guardar foto en mis fotos"
                    }
                    aria-pressed={guardadas.includes(toma.id)}
                  >
                    <img
                      className={styles.iconoGuardar}
                      src={guardadas.includes(toma.id) ? guardarIconoRelleno : guardarIcono}
                      alt=""
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {abierto && (
                  <section className={styles.comentarios} aria-label="Comentarios">
                    {toma.comentarios.length === 0 && (
                      <p className={styles.vacio}>Todavía no hay comentarios.</p>
                    )}
                    {toma.comentarios.map((comentarioItem) => (
                      <p className={styles.comentario} key={comentarioItem.id}>
                        <strong>{autorComentario(comentarioItem.autor, apodo)}:</strong>{" "}
                        {comentarioItem.texto}
                      </p>
                    ))}
                    <div className={styles.escribirComentario}>
                      <input
                        value={comentario}
                        onChange={(evento) => setComentario(evento.target.value)}
                        placeholder="Escribe un comentario"
                        aria-label="Escribe un comentario"
                      />
                      <button type="button" onClick={() => void enviarComentario(toma)}>
                        Enviar
                      </button>
                    </div>
                  </section>
                )}

                <section className={styles.recrear} aria-label="Para recrearla">
                  <h3>
                    <img src={camaraIcono} alt="" aria-hidden="true" />
                    Para recrearla
                  </h3>
                  <div className={styles.datosCamara}>
                    <span className={styles.datoCamara}>
                      <span>Cámara</span>
                      <strong>{exif.camara}</strong>
                    </span>
                    <span className={styles.datoCamara}>
                      <span>Objetivo</span>
                      <strong>{exif.objetivo}</strong>
                    </span>
                    <span className={styles.datoCamara}>
                      <span>ISO</span>
                      <strong>{exif.iso}</strong>
                    </span>
                    <span className={styles.datoCamara}>
                      <span>Apertura</span>
                      <strong>{exif.apertura}</strong>
                    </span>
                  </div>
                </section>

                <button
                  type="button"
                  className={styles.verMapa}
                  onClick={() => abrirMapa(toma)}
                  disabled={typeof toma.lat !== "number" || typeof toma.lon !== "number"}
                >
                  <span>Ver en el mapa</span>
                  <img src={flechaIcono} alt="" aria-hidden="true" />
                </button>
              </article>
            );
          })}
        </section>
      </div>

      <div className={styles.navWrapper}>
        <BottomNav active={activo} onChange={onTabChange} amigosConNovedad={false} />
      </div>
    </main>
  );
}
