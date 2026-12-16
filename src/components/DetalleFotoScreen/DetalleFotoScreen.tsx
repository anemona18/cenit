import { useEffect, useRef, useState, type ReactNode } from "react";

import { BottomNav, type TabId } from "../BottomNav/BottomNav";
import { IconoEditar } from "../IconoEditar/IconoEditar";
import type { FocoMapa } from "../MapaScreen/MapaScreen";
import { ShareRow } from "../ShareRow/ShareRow";
import {
  alternarMeGusta as alternarMeGustaCompartida,
  anadirComentario,
  apodoEnCache,
  autorComentario,
  fotoCompartidaEstaGuardada,
  guardarFotoCompartida,
  leerApodo,
  obtenerEstadoNotificacionesSociales,
  quitarFotoCompartida,
  type TomaCompartida,
} from "../../services/amigos";
import { buscarLugares, type ResultadoLugar } from "../../services/contexto";
import { nombreActual, uidActual } from "../../services/nube";
import {
  actualizarCompartir,
  actualizarDatosToma,
  actualizarReflexion,
  borrarToma,
  urlDeToma,
  type Comentario,
  type TomaGuardada,
} from "../../services/guardado";
import {
  avatarEnCache,
  inicialesDe,
  nombreCompleto,
  obtenerUsuario,
  urlDeAvatar,
  usuarioEnCache,
} from "../../services/usuario";

import camaraIcono from "../../assets/figma/detalle-camara.svg";
import corazonIcono from "../../assets/figma/amigo-corazon.svg";
import corazonIconoRelleno from "../../assets/figma/amigos-icono-corazon-tarjeta-relleno.svg";
import comentarioIcono from "../../assets/figma/amigo-comentario.svg";
import enviarIcono from "../../assets/figma/amigo-enviar.svg";
import guardarIcono from "../../assets/figma/amigo-guardar.svg";
import guardarIconoRelleno from "../../assets/figma/amigos-icono-guardar-relleno.svg";
import lineaIcono from "../../assets/figma/amigo-linea.svg";

import styles from "./DetalleFotoScreen.module.css";

type DetalleFotoScreenProps = {
  toma: TomaGuardada;
  activo: TabId;
  onBack: () => void;
  onTabChange: (tab: TabId) => void;
  onAbrirPerfil: () => void;
  onAbrirMapa: (foco: FocoMapa) => void;
  onLugarActualizado: () => void;
  /* Foto compartida por un amigo: se muestra en solo lectura con sus datos. */
  compartida?: TomaCompartida;
  /* Interacciones que han dejado tus amigos en esta foto tuya. */
  interacciones?: { likes: string[]; comentariosAmigos: Comentario[] };
};

type Exif = Record<string, unknown>;

/* Iconos en SVG inline para poder cambiar su color segun la foto. */
function IconoFlecha(): ReactNode {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M9.57 5.93L3.5 12L9.57 18.07"
        stroke="currentColor"
        strokeWidth="2"
        strokeMiterlimit="10"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20.5 12H3.67"
        stroke="currentColor"
        strokeWidth="2"
        strokeMiterlimit="10"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconoUbicacion(): ReactNode {
  return (
    <svg viewBox="0 0 18 17" fill="none" aria-hidden="true">
      <path
        d="M11.34 7.30292C11.34 8.52347 10.2923 9.51292 9 9.51292C7.70765 9.51292 6.66 8.52347 6.66 7.30292C6.66 6.08237 7.70765 5.09292 9 5.09292C10.2923 5.09292 11.34 6.08237 11.34 7.30292Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M2.715 6.01375C4.1925 -0.120416 13.815 -0.113333 15.285 6.02083C16.1475 9.61917 13.7775 12.665 11.7 14.5492C10.1925 15.9233 7.8075 15.9233 6.2925 14.5492C4.2225 12.665 1.8525 9.61208 2.715 6.01375Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function comoTexto(valor: unknown): string {
  if (valor === undefined || valor === null || valor === "") return "";
  return String(valor);
}

function comoNumero(valor: unknown): number | null {
  const texto = comoTexto(valor);
  if (!texto) return null;
  if (texto.includes("/")) {
    const [arriba, abajo] = texto.split("/").map(Number);
    return abajo ? arriba / abajo : null;
  }
  const numero = Number(texto);
  return Number.isFinite(numero) ? numero : null;
}

function conComa(numero: number, decimales = 1): string {
  return numero.toFixed(decimales).replace(".", ",");
}

function leerExif(toma: TomaGuardada): Exif {
  const dato: unknown = toma.exif;
  if (!dato) return {};
  if (typeof dato === "string") {
    try {
      const parseado: unknown = JSON.parse(dato);
      return typeof parseado === "object" && parseado !== null
        ? (parseado as Exif)
        : {};
    } catch {
      return {};
    }
  }
  return typeof dato === "object" ? (dato as Exif) : {};
}

function fechaCorta(iso: string): string {
  const fecha = new Date(iso);
  const dia = new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
  }).format(fecha);
  const hora = new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(fecha);
  return `${dia} • ${hora}`;
}

/** Pantalla de detalle: frame 67:5178 de Figma con datos reales de la toma. */
export function DetalleFotoScreen({
  toma,
  activo,
  onBack,
  onTabChange,
  onAbrirPerfil,
  onAbrirMapa,
  onLugarActualizado,
  compartida,
  interacciones,
}: DetalleFotoScreenProps): ReactNode {
  const [tomaActual, setTomaActual] = useState(toma);
  const [compartidaActual, setCompartidaActual] = useState(compartida);
  const [interaccionesActuales, setInteraccionesActuales] = useState(interacciones);
  const [guardadaCompartida, setGuardadaCompartida] = useState(false);
  const [url, setUrl] = useState("");
  const [editando, setEditando] = useState(false);
  const [consultaLugar, setConsultaLugar] = useState("");
  const [resultadosLugar, setResultadosLugar] = useState<ResultadoLugar[]>([]);
  const [buscandoLugar, setBuscandoLugar] = useState(false);
  const [lugarElegido, setLugarElegido] = useState<ResultadoLugar | null>(null);
  const [errorLugar, setErrorLugar] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [esHorizontal, setEsHorizontal] = useState(false);
  const [editandoReflexion, setEditandoReflexion] = useState(false);
  const [reflexionTexto, setReflexionTexto] = useState(toma.reflexion || "");
  const [comentarioTexto, setComentarioTexto] = useState("");
  const [confirmandoBorrar, setConfirmandoBorrar] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [apodo, setApodo] = useState(() => apodoEnCache());
  const [nombreUsuario, setNombreUsuario] = useState(() => {
    if (compartida) return compartida.autor;
    const guardado = usuarioEnCache();
    return apodoEnCache().trim() || (guardado ? nombreCompleto(guardado) : "");
  });
  const [avatarUrl, setAvatarUrl] = useState<string | null | undefined>(() =>
    compartida ? compartida.autorFotoUrl : avatarEnCache(),
  );
  const [datosListos, setDatosListos] = useState(
    () => Boolean(compartida) || (usuarioEnCache() !== null && avatarEnCache() !== undefined),
  );
  const [amigosConNovedad, setAmigosConNovedad] = useState(false);
  useEffect(() => {
    void obtenerEstadoNotificacionesSociales()
      .then((e) => setAmigosConNovedad(e.totalNovedadesMenu > 0))
      .catch(() => undefined);
  }, []);
  const reflexionRef = useRef<HTMLTextAreaElement | null>(null);
  const pantallaRef = useRef<HTMLElement | null>(null);
  const comentariosRef = useRef<HTMLElement | null>(null);

  /* El cuadro de edición crece con el texto, sin barra interna. */
  useEffect(() => {
    const area = reflexionRef.current;
    if (!area || !editandoReflexion) return;
    area.style.height = "auto";
    area.style.height = `${area.scrollHeight}px`;
  }, [reflexionTexto, editandoReflexion]);

  useEffect(() => {
    setCompartidaActual(compartida);
    setTomaActual(toma);
    setConsultaLugar("");
    setResultadosLugar([]);
    setBuscandoLugar(false);
    setLugarElegido(null);
    setErrorLugar("");
    setReflexionTexto(toma.reflexion || "");
    setEditando(false);
    setEditandoReflexion(false);
    setEsHorizontal(false);
    setConfirmandoBorrar(false);
  }, [toma, compartida]);

  /* Las interacciones llegan de la nube un poco después de abrir el detalle:
   * se copian a su estado sin reiniciar el resto de la pantalla. */
  useEffect(() => {
    setInteraccionesActuales(interacciones);
  }, [interacciones]);

  /* Si la publicación se refresca desde el original, su autor manda siempre. */
  useEffect(() => {
    if (!compartida) return;
    setNombreUsuario(compartida.autor);
    setAvatarUrl(compartida.autorFotoUrl);
    setDatosListos(true);
  }, [compartida]);

  /* Busca lugares reales mientras se escribe, con una pequeña espera para
   * no pedir a OpenStreetMap en cada tecla. */
  useEffect(() => {
    if (!editando) return;
    const texto = consultaLugar.trim();
    if (texto.length < 2 || lugarElegido) {
      setResultadosLugar([]);
      setBuscandoLugar(false);
      setErrorLugar("");
      return;
    }

    let vivo = true;
    setBuscandoLugar(true);
    setErrorLugar("");
    const temporizador = window.setTimeout(() => {
      void buscarLugares(texto)
        .then((resultados) => {
          if (!vivo) return;
          setResultadosLugar(resultados);
          if (resultados.length === 0) {
            setErrorLugar("No se encontró ese lugar. Prueba con otro nombre.");
          }
        })
        .catch((error) => {
          if (!vivo) return;
          console.error("[CENIT] no se pudo buscar el lugar:", error);
          setResultadosLugar([]);
          setErrorLugar("No se pudo buscar. Revisa tu conexión e inténtalo de nuevo.");
        })
        .finally(() => {
          if (vivo) setBuscandoLugar(false);
        });
    }, 350);

    return () => {
      vivo = false;
      window.clearTimeout(temporizador);
    };
  }, [consultaLugar, editando, lugarElegido]);

  useEffect(() => {
    if (compartida) return;
    if (tomaActual.origenCompartidaId) return;
    let vivo = true;
    void Promise.all([obtenerUsuario(), urlDeAvatar(), leerApodo()])
      .then(([usuario, urlAvatar, apodoLeido]) => {
        if (vivo) {
          setApodo(apodoLeido);
          setNombreUsuario(apodoLeido.trim() || nombreCompleto(usuario));
          setAvatarUrl(urlAvatar);
        }
      })
      .catch((error) => {
        console.error("[CENIT] no se pudo cargar el usuario del detalle:", error);
      })
      .finally(() => {
        if (vivo) setDatosListos(true);
      });
    return () => {
      vivo = false;
    };
  }, []);

  /* En una foto compartida el apodo también aparece en los comentarios. */
  useEffect(() => {
    if (!compartida) return;
    let vivo = true;
    void leerApodo()
      .then((valor) => {
        if (vivo) setApodo(valor);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [compartida]);

  useEffect(() => {
    let vivo = true;
    /* Una copia guardada tiene su propio archivo local; el enlace original
     * es solo el respaldo. Así se puede ver aunque no haya conexión. */
    if (compartida && !tomaActual.origenCompartidaId) {
      setUrl(compartida.url);
      return () => {
        vivo = false;
      };
    }
    void urlDeToma(tomaActual.archivo)
      .then((direccion) => {
        if (vivo) setUrl(direccion);
      })
      .catch((error) => {
        console.error("[CENIT] no se pudo abrir la foto del detalle:", error);
      });
    return () => {
      vivo = false;
    };
  }, [tomaActual.archivo, tomaActual.origenCompartidaId, compartida]);

  useEffect(() => {
    if (!compartida) return;
    void fotoCompartidaEstaGuardada(compartida.id)
      .then(setGuardadaCompartida)
      .catch((error) =>
        console.error("[CENIT] no se pudo comprobar la foto guardada:", error),
      );
  }, [compartida]);

  /* Se puede borrar lo que se ha publicado desde esta cuenta. Una copia
   * guardada de un amigo también es tuya si tú la has marcado como compartida;
   * si no lo está, se quita con el interruptor Guardar. */
  const esPropia =
    !compartida && (tomaActual.compartir || !tomaActual.origenCompartidaId);

  const exif = leerExif(tomaActual);
  const camara = [exif.Make, exif.Model].map(comoTexto).filter(Boolean).join(" ");
  const objetivoNumero = comoNumero(exif.FocalLength);
  const aperturaNumero = comoNumero(exif.FNumber ?? exif.ApertureValue);
  const exposicion = comoNumero(exif.ExposureTime);
  const iso = comoTexto(exif.PhotographicSensitivity ?? exif.ISOSpeedRatings);
  const resolucion =
    tomaActual.resolucion ??
    [exif.PixelXDimension, exif.PixelYDimension].map(comoTexto).filter(Boolean).join("x");

  const velocidad =
    exposicion === null
      ? "—"
      : exposicion > 0 && exposicion < 1
        ? `1/${Math.round(1 / exposicion)} s`
        : `${conComa(exposicion, 2)} s`;

  const objetivo =
    objetivoNumero === null
      ? "—"
      : `${conComa(objetivoNumero, objetivoNumero >= 10 ? 0 : 2)} mm`;

  const hora = new Date(tomaActual.fecha).getHours();
  const tipo = hora < 12 ? "Amanecer" : "Atardecer";
  const iniciales = datosListos ? inicialesDe(nombreUsuario) : "";

  const abrirMapa = () => {
    onAbrirMapa({ toma: tomaActual, fuente: compartidaActual ? "amigos" : "mias" });
  };

  /* Lleva la pantalla hasta los comentarios de verdad, dentro del mismo
   * contenedor que se desplaza (la sección está al final del detalle). */
  const irAComentarios = () => {
    const pantalla = pantallaRef.current;
    const comentarios = comentariosRef.current;
    if (!pantalla || !comentarios) return;
    const destino =
      comentarios.getBoundingClientRect().top -
      pantalla.getBoundingClientRect().top +
      pantalla.scrollTop -
      12;
    pantalla.scrollTo({ top: Math.max(0, destino), behavior: "smooth" });
  };

  const abrirEditorLugar = () => {
    setConsultaLugar("");
    setResultadosLugar([]);
    setBuscandoLugar(false);
    setLugarElegido(null);
    setErrorLugar("");
    setEditando(true);
  };

  const cerrarEditorLugar = () => {
    setEditando(false);
    setResultadosLugar([]);
    setBuscandoLugar(false);
    setLugarElegido(null);
    setErrorLugar("");
  };

  const elegirLugar = (resultado: ResultadoLugar) => {
    setLugarElegido(resultado);
    setConsultaLugar(resultado.nombre);
    setResultadosLugar([]);
    setErrorLugar("");
  };

  /* Sólo se guarda un lugar real elegido de la lista, con sus coordenadas,
   * para que la foto aparezca en el mapa en el sitio correcto. */
  const guardarLugar = async () => {
    if (!lugarElegido || guardando) return;
    setGuardando(true);
    try {
      const actualizada = await actualizarDatosToma(tomaActual.id, {
        lugar: lugarElegido.nombre,
        lat: lugarElegido.lat,
        lon: lugarElegido.lon,
      });
      if (actualizada) {
        setTomaActual(actualizada);
        onLugarActualizado();
      }
      cerrarEditorLugar();
    } catch (error) {
      console.error("[CENIT] no se pudo guardar el lugar:", error);
    } finally {
      setGuardando(false);
    }
  };

  const guardarReflexion = async () => {
    setGuardando(true);
    try {
      const actualizada = await actualizarReflexion(tomaActual.id, reflexionTexto);
      if (actualizada) {
        setTomaActual(actualizada);
        onLugarActualizado();
      }
      setEditandoReflexion(false);
    } catch (error) {
      console.error("[CENIT] no se pudo guardar la reflexión:", error);
    } finally {
      setGuardando(false);
    }
  };

  const cambiarCompartir = async (compartir: boolean) => {
    setGuardando(true);
    try {
      const actualizada = await actualizarCompartir(tomaActual.id, compartir);
      if (actualizada) {
        setTomaActual(actualizada);
        onLugarActualizado();
      }
    } catch (error) {
      console.error("[CENIT] no se pudo cambiar la privacidad:", error);
    } finally {
      setGuardando(false);
    }
  };

  const guardarCambio = (actualizada: TomaGuardada | null) => {
    if (!actualizada) return;
    setTomaActual(actualizada);
    onLugarActualizado();
  };

  const alternarMeGusta = async () => {
    setGuardando(true);
    try {
      guardarCambio(await actualizarDatosToma(tomaActual.id, { meGusta: !tomaActual.meGusta }));
    } catch (error) {
      console.error("[CENIT] no se pudo guardar el me gusta:", error);
    } finally {
      setGuardando(false);
    }
  };

  const alternarGuardado = async () => {
    setGuardando(true);
    try {
      guardarCambio(await actualizarDatosToma(tomaActual.id, { guardado: !tomaActual.guardado }));
    } catch (error) {
      console.error("[CENIT] no se pudo guardar el marcador:", error);
    } finally {
      setGuardando(false);
    }
  };

  const enviarComentario = async () => {
    const texto = comentarioTexto.trim();
    if (!texto) return;
    const comentario: Comentario = {
      id: `${Date.now()}`,
      autor: nombreUsuario || "Tú",
      texto,
      fecha: new Date().toISOString(),
    };
    setGuardando(true);
    try {
      guardarCambio(
        await actualizarDatosToma(tomaActual.id, {
          comentarios: [...(tomaActual.comentarios ?? []), comentario],
        }),
      );
      setComentarioTexto("");
    } catch (error) {
      console.error("[CENIT] no se pudo guardar el comentario:", error);
    } finally {
      setGuardando(false);
    }
  };

  const eliminarPublicacion = async () => {
    if (!esPropia || borrando) return;
    setBorrando(true);
    try {
      await borrarToma(tomaActual.id);
      onLugarActualizado();
      onBack();
    } catch (error) {
      console.error("[CENIT] no se pudo eliminar la publicación:", error);
      setConfirmandoBorrar(false);
      setBorrando(false);
    }
  };

  const comentariosPropios = tomaActual.comentarios ?? [];
  const comentariosDeAmigos = interaccionesActuales?.comentariosAmigos ?? [];
  const totalLikes = (tomaActual.meGusta ? 1 : 0) + (interaccionesActuales?.likes.length ?? 0);
  const comentariosVisibles = [
    ...comentariosPropios.map((comentario) => ({ comentario, deAmigo: false })),
    ...comentariosDeAmigos.map((comentario) => ({ comentario, deAmigo: true })),
  ].sort((a, b) => a.comentario.fecha.localeCompare(b.comentario.fecha));
  const comentariosAMostrar = compartidaActual
    ? compartidaActual.comentarios.map((comentario) => ({ comentario, deAmigo: true }))
    : comentariosVisibles;
  const meGustaCompartida = Boolean(
    compartidaActual && uidActual() && compartidaActual.likes.includes(uidActual() ?? ""),
  );

  const alternarGuardarCompartida = async () => {
    if (!compartidaActual || guardando) return;
    const yaGuardada = guardadaCompartida;
    setGuardadaCompartida(!yaGuardada);
    setGuardando(true);
    try {
      if (yaGuardada) {
        await quitarFotoCompartida(compartidaActual.id);
      } else {
        await guardarFotoCompartida(compartidaActual);
      }
    } catch (error) {
      console.error("[CENIT] no se pudo actualizar la foto guardada:", error);
      setGuardadaCompartida(yaGuardada);
    } finally {
      setGuardando(false);
    }
  };

  const alternarLikeCompartida = async () => {
    if (!compartidaActual) return;
    setGuardando(true);
    try {
      const puesto = await alternarMeGustaCompartida(compartidaActual);
      const uid = uidActual() ?? "";
      setCompartidaActual({
        ...compartidaActual,
        likes: puesto
          ? Array.from(new Set([...compartidaActual.likes, uid]))
          : compartidaActual.likes.filter((autor) => autor !== uid),
      });
    } catch (error) {
      console.error("[CENIT] no se pudo guardar el me gusta:", error);
    } finally {
      setGuardando(false);
    }
  };

  const enviarComentarioCompartida = async () => {
    const texto = comentarioTexto.trim();
    if (!texto || !compartidaActual) return;
    setGuardando(true);
    try {
      await anadirComentario(compartidaActual, texto);
      const autor = apodo.trim() || nombreActual() || "Tú";
      setCompartidaActual({
        ...compartidaActual,
        comentarios: [
          ...compartidaActual.comentarios,
          {
            id: `${Date.now()}`,
            autor,
            texto,
            fecha: new Date().toISOString(),
          },
        ],
      });
      setComentarioTexto("");
    } catch (error) {
      console.error("[CENIT] no se pudo guardar el comentario:", error);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <main ref={pantallaRef} className={styles.screen}>
      <div className={`${styles.fotoMarco} ${esHorizontal ? styles.fotoMarcoHorizontal : ""}`}>
        {url ? (
          <img
            className={styles.fotoPrincipal}
            src={url}
            alt="Foto guardada"
            onLoad={(evento) =>
              setEsHorizontal(
                evento.currentTarget.naturalWidth > evento.currentTarget.naturalHeight,
              )
            }
          />
        ) : (
          <span className={styles.fotoCargando}>Cargando foto…</span>
        )}
        <span className={styles.degradadoFoto} aria-hidden="true" />
      </div>

      <header className={styles.cabecera}>
        <button type="button" className={styles.atras} onClick={onBack} aria-label="Volver">
          <IconoFlecha />
        </button>
        <button
          type="button"
          className={styles.lugarCabecera}
          onClick={abrirMapa}
          aria-label="Ver la dirección en el mapa"
        >
          <IconoUbicacion />
          <span>{tomaActual.lugar?.trim() || "Sin ubicación"}</span>
        </button>
      </header>

      {editando && (
        <form
          className={styles.editor}
          onSubmit={(evento) => {
            evento.preventDefault();
            void guardarLugar();
          }}
        >
          <label htmlFor="lugar-toma">Buscar el lugar donde se tomó la foto</label>
          <input
            id="lugar-toma"
            value={consultaLugar}
            onChange={(evento) => {
              setConsultaLugar(evento.target.value);
              setLugarElegido(null);
              setErrorLugar("");
            }}
            placeholder="Escribe un lugar, por ejemplo «Plaza Mayor, Madrid»"
            autoComplete="off"
            autoFocus
          />
          <div className={styles.estadoLugar} aria-live="polite">
            {buscandoLugar && "Buscando lugares…"}
            {!buscandoLugar && errorLugar}
            {!buscandoLugar && !errorLugar && lugarElegido && (
              <>
                Se colocará en <strong>{lugarElegido.nombre}</strong>
              </>
            )}
          </div>
          {resultadosLugar.length > 0 && (
            <ul className={styles.resultadosLugar}>
              {resultadosLugar.map((resultado, indice) => (
                <li key={`${resultado.lat}-${resultado.lon}-${indice}`}>
                  <button type="button" onClick={() => elegirLugar(resultado)}>
                    <strong>{resultado.nombre}</strong>
                    {resultado.detalle && <span>{resultado.detalle}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className={styles.editorBotones}>
            <button type="submit" disabled={!lugarElegido || guardando}>
              Guardar
            </button>
            <button type="button" className={styles.cancelar} onClick={cerrarEditorLugar}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className={styles.contenido}>
        <section
          className={`${styles.tarjetaPerfil} ${tomaActual.compartir ? styles.tarjetaPerfilCompartida : ""} ${editandoReflexion ? styles.tarjetaEditando : ""}`}
          aria-label="Datos de la toma"
        >
          <div className={styles.datosPerfil}>
            <div
              className={`${styles.nombreIcono} ${compartida ? "" : styles.nombreIconoPropio}`}
            >
              {compartida ? (
                <>
                  {avatarUrl ? (
                    <img
                      className={`${styles.iniciales} ${styles.circuloFoto}`}
                      src={avatarUrl}
                      alt="Foto de perfil"
                    />
                  ) : (
                    <span className={styles.iniciales}>{iniciales}</span>
                  )}
                  <div className={styles.nombreBloque}>
                    <strong>{datosListos ? nombreUsuario : ""}</strong>
                    <button
                      type="button"
                      className={`${styles.lugarPerfil} ${styles.lugarPerfilBoton}`}
                      onClick={abrirMapa}
                      aria-label="Ver la dirección en el mapa"
                    >
                      <IconoUbicacion />
                      <span>{tomaActual.lugar?.trim() || "Sin ubicación"}</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className={styles.avatarPerfilBoton}
                    onClick={onAbrirPerfil}
                    aria-label="Abrir mi perfil"
                  >
                    {avatarUrl ? (
                      <img
                        className={`${styles.iniciales} ${styles.circuloFoto}`}
                        src={avatarUrl}
                        alt="Foto de perfil"
                      />
                    ) : (
                      <span className={styles.iniciales}>{iniciales}</span>
                    )}
                  </button>
                  <div className={styles.nombreColumna}>
                    <button
                      type="button"
                      className={styles.nombrePerfilBoton}
                      onClick={onAbrirPerfil}
                      aria-label="Abrir mi perfil"
                    >
                      <strong>{datosListos ? nombreUsuario : ""}</strong>
                    </button>
                    <div className={styles.lugarPerfil}>
                      <button
                        type="button"
                        className={styles.lugarPerfilBoton}
                        onClick={abrirMapa}
                        aria-label="Ver la dirección en el mapa"
                      >
                        <IconoUbicacion />
                        <span>{tomaActual.lugar?.trim() || "Sin ubicación"}</span>
                      </button>
                      <button
                        type="button"
                        className={styles.editarLugar}
                        onClick={abrirEditorLugar}
                        aria-label="Editar la dirección"
                      >
                        <IconoEditar />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
            {editandoReflexion ? (
              <form
                className={styles.editorReflexion}
                onSubmit={(evento) => {
                  evento.preventDefault();
                  void guardarReflexion();
                }}
              >
                <textarea
                  ref={reflexionRef}
                  aria-label="Reflexión"
                  value={reflexionTexto}
                  onChange={(evento) => setReflexionTexto(evento.target.value)}
                  rows={3}
                  autoFocus
                />
                <div className={styles.editorBotones}>
                  <button type="submit" disabled={guardando}>
                    Guardar
                  </button>
                  <button
                    type="button"
                    className={styles.cancelar}
                    onClick={() => setEditandoReflexion(false)}
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <div className={styles.reflexionBloque}>
                <p className={styles.reflexion}>“{tomaActual.reflexion || "Sin reflexión"}”</p>
                {!compartida && (
                  <button
                    type="button"
                    className={`${styles.editar} ${styles.editarReflexion}`}
                    onClick={() => setEditandoReflexion(true)}
                    aria-label="Editar reflexión"
                  >
                    <IconoEditar />
                  </button>
                )}
              </div>
            )}
          </div>
          <span className={styles.fecha}>{fechaCorta(tomaActual.fecha)}</span>

          {tomaActual.compartir && (
            <img
              className={styles.lineaSocial}
              src={lineaIcono}
              alt=""
              aria-hidden="true"
            />
          )}

          {tomaActual.compartir && (
            <div className={styles.social}>
              <button
                type="button"
                disabled={guardando}
                className={
                  compartida
                    ? meGustaCompartida
                      ? styles.socialActivo
                      : ""
                    : tomaActual.meGusta
                      ? styles.socialActivo
                      : ""
                }
                onClick={() => void (compartida ? alternarLikeCompartida() : alternarMeGusta())}
                aria-label="Me gusta"
                aria-pressed={compartida ? meGustaCompartida : Boolean(tomaActual.meGusta)}
              >
                <img
                  src={
                    (compartida ? meGustaCompartida : Boolean(tomaActual.meGusta))
                      ? corazonIconoRelleno
                      : corazonIcono
                  }
                  alt=""
                  aria-hidden="true"
                />
                <span>
                  {compartidaActual ? compartidaActual.likes.length : totalLikes}
                </span>
              </button>
              <button
                type="button"
                onClick={irAComentarios}
                aria-label="Ver comentarios"
              >
                <img src={comentarioIcono} alt="" aria-hidden="true" />
                <span>
                  {compartidaActual
                    ? compartidaActual.comentarios.length
                    : comentariosVisibles.length}
                </span>
              </button>
              <button
                type="button"
                disabled={guardando}
                className={
                  compartida
                    ? guardadaCompartida
                      ? styles.socialActivo
                      : ""
                    : tomaActual.guardado
                      ? styles.socialActivo
                      : ""
                }
                onClick={() => void (compartida ? alternarGuardarCompartida() : alternarGuardado())}
                aria-label={
                  (compartida ? guardadaCompartida : Boolean(tomaActual.guardado))
                    ? "Quitar foto de mis fotos guardadas"
                    : "Guardar foto en mis fotos"
                }
                aria-pressed={compartida ? guardadaCompartida : Boolean(tomaActual.guardado)}
              >
                <img
                  src={
                    (compartida ? guardadaCompartida : Boolean(tomaActual.guardado))
                      ? guardarIconoRelleno
                      : guardarIcono
                  }
                  alt=""
                  aria-hidden="true"
                />
              </button>
            </div>
          )}
        </section>

        <section className={styles.tarjetaDatos} aria-label="Datos técnicos">
          <h2 className={styles.titulo}>
            <img src={camaraIcono} alt="" aria-hidden="true" />
            Datos técnicos
          </h2>
          <div className={styles.rejillaDatos}>
            <div>
              <span>Cámara</span>
              <strong>{camara || "—"}</strong>
            </div>
            <div>
              <span>Objetivo</span>
              <strong>{objetivo}</strong>
            </div>
            <div>
              <span>ISO</span>
              <strong>{iso || "—"}</strong>
            </div>
            <div>
              <span>Apertura</span>
              <strong>{aperturaNumero === null ? "—" : `f/${conComa(aperturaNumero)}`}</strong>
            </div>
            <div>
              <span>Velocidad</span>
              <strong>{velocidad}</strong>
            </div>
            <div>
              <span>Tipo</span>
              <strong>{tipo}</strong>
            </div>
            <div>
              <span>Resolución</span>
              <strong>{resolucion || "—"}</strong>
            </div>
          </div>
        </section>

        {tomaActual.compartir && (
          <section
            ref={comentariosRef}
            className={styles.tarjetaComentarios}
            id="comentarios"
            aria-label="Comentarios"
          >
            <h2 className={styles.titulo}>
              <img src={comentarioIcono} alt="" aria-hidden="true" />
              Comentarios
            </h2>
            {comentariosAMostrar.length > 0 ? (
              <div className={styles.listaComentarios}>
                {comentariosAMostrar.map(({ comentario, deAmigo }) => (
                  <article className={styles.comentario} key={comentario.id}>
                    {!deAmigo && !compartida && avatarUrl ? (
                      <img
                        className={`${styles.avatarComentario} ${styles.circuloFoto}`}
                        src={avatarUrl}
                        alt="Foto de perfil"
                      />
                    ) : (
                      <span className={styles.avatarComentario}>
                        {deAmigo || compartida ? inicialesDe(autorComentario(comentario.autor, apodo)) : "TÚ"}
                      </span>
                    )}
                    <div>
                      <p className={styles.cabeceraComentario}>
                        <strong>{autorComentario(comentario.autor, apodo)}</strong>
                        <span>
                          {" "}
                          • {new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).format(new Date(comentario.fecha))}
                        </span>
                      </p>
                      <p className={styles.textoComentario}>{comentario.texto}</p>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className={styles.sinComentarios}>Todavía no hay comentarios.</p>
            )}
            <form
              className={styles.formularioComentario}
              onSubmit={(evento) => {
                evento.preventDefault();
                void (compartida ? enviarComentarioCompartida() : enviarComentario());
              }}
            >
              <input
                aria-label="Escribe un comentario"
                value={comentarioTexto}
                onChange={(evento) => setComentarioTexto(evento.target.value)}
                placeholder="Escribe un comentario..."
              />
              <button type="submit" disabled={guardando || !comentarioTexto.trim()}>
                <img src={enviarIcono} alt="" aria-hidden="true" />
              </button>
            </form>
          </section>
        )}

        {!compartida && (
          <div className={styles.compartirWrapper}>
            <ShareRow
              shared={tomaActual.compartir}
              onChange={(valor) => void cambiarCompartir(valor)}
              glass
            />
          </div>
        )}

        {esPropia && (
          <div className={styles.eliminarWrapper}>
            <button
              type="button"
              className={styles.eliminarBoton}
              onClick={() => setConfirmandoBorrar(true)}
            >
              Eliminar publicación
            </button>
          </div>
        )}
      </div>

      {confirmandoBorrar && esPropia && (
        <div
          className={styles.confirmacionFondo}
          onClick={() => {
            if (!borrando) setConfirmandoBorrar(false);
          }}
        >
          <div
            className={styles.confirmacion}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="titulo-eliminar"
            aria-describedby="texto-eliminar"
            onClick={(evento) => evento.stopPropagation()}
          >
            <h2 id="titulo-eliminar">¿Eliminar esta foto?</h2>
            <p id="texto-eliminar">
              Se borrará de tu perfil, del mapa y de la nube. No se puede deshacer.
            </p>
            <div className={styles.confirmacionBotones}>
              <button
                type="button"
                onClick={() => setConfirmandoBorrar(false)}
                disabled={borrando}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={styles.confirmarBorrar}
                onClick={() => void eliminarPublicacion()}
                disabled={borrando}
              >
                {borrando ? "Eliminando…" : "Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={styles.navWrapper}>
        <BottomNav active={activo} onChange={onTabChange} amigosConNovedad={amigosConNovedad} />
      </div>
    </main>
  );
}
