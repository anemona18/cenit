import { useEffect, useState, type ReactNode } from "react";
import { Camera } from "@capacitor/camera";

import { Toggle } from "../Toggle/Toggle";
import { IconoEditar } from "../IconoEditar/IconoEditar";
import {
  estadoPermisoAvisos,
  probarAviso,
  sincronizarAvisos,
  type EstadoAvisos,
  type EstadoPermisoAvisos,
} from "../../services/avisos";
import {
  obtenerNotificaciones,
  guardarNotificaciones,
  type PreferenciasNotificaciones,
} from "../../services/notificaciones";
import { sincronizarPerfil } from "../../services/amigos";
import { diagnosticarNube } from "../../services/nube";
import {
  ETIQUETAS_SEXO,
  NOMBRE_POR_DEFECTO,
  SEXO_POR_DEFECTO,
  avatarEnCache,
  guardarAvatar,
  guardarDatosPersonales,
  guardarEmail,
  inicialesDe,
  obtenerUsuario,
  urlDeAvatar,
  usuarioEnCache,
  type Sexo,
} from "../../services/usuario";
import { obtenerTomas, urlDeToma, type TomaGuardada } from "../../services/guardado";
import {
  anadirTomasACarpeta,
  borrarCarpeta,
  crearCarpeta,
  obtenerCarpetas,
  renombrarCarpeta,
  type Carpeta,
} from "../../services/carpetas";

import styles from "./AjustesScreen.module.css";

type AjustesScreenProps = {
  onBack: () => void;
  onGuardado: () => void;
  onAbrirToma: (toma: TomaGuardada) => void;
  verTomasAlEntrar: boolean;
  onReverOnboarding: () => void;
  onCerrarSesion: () => Promise<void>;
};

const OPCIONES_SEXO: Sexo[] = ["mujer", "hombre", "otro", "prefiero-no-decirlo"];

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

/** Ajustes del usuario: datos, cuenta, notificaciones y tomas guardadas. */
export function AjustesScreen({
  onBack,
  onGuardado,
  onAbrirToma,
  verTomasAlEntrar,
  onReverOnboarding,
  onCerrarSesion,
}: AjustesScreenProps): ReactNode {
  const [nombre, setNombre] = useState(() => usuarioEnCache()?.nombre ?? "");
  const [apellidos, setApellidos] = useState(() => usuarioEnCache()?.apellidos ?? "");
  const [sexo, setSexo] = useState<Sexo>(() => usuarioEnCache()?.sexo ?? SEXO_POR_DEFECTO);
  const [email, setEmail] = useState(() => usuarioEnCache()?.email ?? "");
  const [avatarUrl, setAvatarUrl] = useState<string | null | undefined>(() => avatarEnCache());
  const [datosListos, setDatosListos] = useState(
    () => usuarioEnCache() !== null && avatarEnCache() !== undefined,
  );
  const [notificaciones, setNotificaciones] = useState<PreferenciasNotificaciones>({
    amanecer: false,
    luzDoradaManana: false,
    atardecer: false,
    luzDoradaTarde: false,
    comentarios: false,
  });
  const [mensaje, setMensaje] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [cerrandoSesion, setCerrandoSesion] = useState(false);
  const [estadoAvisos, setEstadoAvisos] = useState<EstadoAvisos | null>(null);
  const [permisoAvisos, setPermisoAvisos] =
    useState<EstadoPermisoAvisos>("prompt");
  const [probandoAviso, setProbandoAviso] = useState(false);
  const [diagnostico, setDiagnostico] = useState<string[]>([]);
  const [comprobandoNube, setComprobandoNube] = useState(false);

  const hayAvisosLuz = (
    ["amanecer", "luzDoradaManana", "atardecer", "luzDoradaTarde"] as const
  ).some((clave) => notificaciones[clave]);

  const [verTomas, setVerTomas] = useState(verTomasAlEntrar);
  const [carpetaActiva, setCarpetaActiva] = useState("todas");
  const [carpetas, setCarpetas] = useState<Carpeta[]>([]);
  const [tomas, setTomas] = useState<TomaGuardada[]>([]);
  const [urlsTomas, setUrlsTomas] = useState<Record<string, string>>({});

  const [creandoCarpeta, setCreandoCarpeta] = useState(false);
  const [nombreCarpeta, setNombreCarpeta] = useState("");
  const [seleccionCarpeta, setSeleccionCarpeta] = useState<string[]>([]);
  const [editandoCarpeta, setEditandoCarpeta] = useState<string | null>(null);
  const [nombreEditado, setNombreEditado] = useState("");
  const [anadiendoACarpeta, setAnadiendoACarpeta] = useState(false);

  const cargarTomas = async () => {
    try {
      /* "Fotos guardadas" es una colección voluntaria: tus propias tomas solo
       * aparecen si las has guardado. Las copias de amigos cuentan como
       * guardadas al añadirlas, aunque vengan de versiones anteriores. */
      const todas = await obtenerTomas();
      const guardadas = todas.filter(
        (toma) => toma.guardado === true || Boolean(toma.origenCompartidaId),
      );
      const ordenadas = [...guardadas].sort((a, b) => b.fecha.localeCompare(a.fecha));
      /* Una foto ilegible no debe ocultar el resto de la lista. */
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
      setTomas(ordenadas);
      setUrlsTomas(Object.fromEntries(pares));
    } catch (error) {
      console.error("[CENIT] no se pudieron cargar las tomas guardadas:", error);
    }
  };

  const cargarCarpetas = async () => {
    try {
      setCarpetas(await obtenerCarpetas());
    } catch (error) {
      console.error("[CENIT] no se pudieron cargar las carpetas:", error);
    }
  };

  /* Reprograma los avisos y luego dice honestamente cómo están. */
  const actualizarAvisos = async () => {
    try {
      setEstadoAvisos(await sincronizarAvisos());
      setPermisoAvisos(await estadoPermisoAvisos());
    } catch (error) {
      console.warn("[CENIT] estado de los avisos no disponible:", error);
    }
  };

  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const [usuario, avatar, avisos] = await Promise.all([
          obtenerUsuario(),
          urlDeAvatar(),
          obtenerNotificaciones(),
        ]);
        if (vivo) {
          setNombre(usuario.nombre || NOMBRE_POR_DEFECTO);
          setApellidos(usuario.apellidos ?? "");
          setSexo(usuario.sexo ?? SEXO_POR_DEFECTO);
          setEmail(usuario.email ?? "");
          setAvatarUrl(avatar);
          setNotificaciones(avisos);
          void actualizarAvisos();
        }
      } catch (error) {
        console.error("[CENIT] no se pudieron cargar los ajustes:", error);
      } finally {
        if (vivo) setDatosListos(true);
      }
      await Promise.all([cargarTomas(), cargarCarpetas()]);
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const guardarDatos = async () => {
    if (guardando) return;
    setGuardando(true);
    try {
      await guardarDatosPersonales({ nombre, apellidos, sexo });
      setMensaje("Datos guardados");
      /* Publicar enseguida el nombre elegido aquí, para que otro dispositivo
       * no recupere el nombre antiguo que había en la nube. */
      void sincronizarPerfil().catch((error) => {
        console.warn("[CENIT] no se pudo publicar el nombre:", error);
      });
      onGuardado();
    } catch (error) {
      console.error("[CENIT] no se pudieron guardar los datos:", error);
      setMensaje("No se pudieron guardar los datos");
    } finally {
      setGuardando(false);
    }
  };

  const guardarCorreo = async () => {
    if (guardando) return;
    setGuardando(true);
    try {
      await guardarEmail(email);
      setMensaje("Correo guardado en este móvil");
    } catch (error) {
      console.error("[CENIT] no se pudo guardar el correo:", error);
      setMensaje("No se pudo guardar el correo");
    } finally {
      setGuardando(false);
    }
  };

  const salir = async () => {
    if (cerrandoSesion) return;
    setCerrandoSesion(true);
    try {
      await onCerrarSesion();
    } catch (error) {
      console.error("[CENIT] no se pudo cerrar la sesión:", error);
      setMensaje("No se pudo cerrar la sesión");
      setCerrandoSesion(false);
    }
  };

  const cambioAvatar = async () => {
    if (guardando) return;
    setGuardando(true);
    try {
      /* Elegir de la galería no añade nada a la galería; luego se copia a archivos privados. */
      const resultado = await Camera.pickImages({ quality: 85, limit: 1 });
      const origen = resultado.photos[0]?.webPath ?? null;
      if (origen) {
        await guardarAvatar(origen);
        setAvatarUrl(await urlDeAvatar());
        void sincronizarPerfil().catch((error) => {
          console.warn("[CENIT] no se pudo subir la foto de perfil:", error);
        });
        setMensaje("Foto guardada en la app");
        onGuardado();
      }
    } catch (error) {
      console.error("[CENIT] no se pudo cambiar el avatar:", error);
      setMensaje("No se pudo cambiar la foto");
    } finally {
      setGuardando(false);
    }
  };

  const cambiarNotificacion = async (clave: keyof PreferenciasNotificaciones, valor: boolean) => {
    const nuevas = { ...notificaciones, [clave]: valor };
    try {
      /* Primero se guarda; después se programa con lo que ya está guardado. */
      await guardarNotificaciones(nuevas);
      setNotificaciones(nuevas);
      await actualizarAvisos();
    } catch (error) {
      console.error("[CENIT] no se pudo guardar la notificación:", error);
      setMensaje("No se pudo guardar el aviso");
    }
  };

  const probar = async () => {
    if (probandoAviso) return;
    if (!hayAvisosLuz) {
      setMensaje("Activa un aviso para probarlo.");
      return;
    }
    setProbandoAviso(true);
    setMensaje("");
    try {
      const enviado = await probarAviso();
      setPermisoAvisos(await estadoPermisoAvisos());
      setMensaje(
        enviado
          ? "Aviso de prueba programado. Llegará en unos segundos."
          : "El móvil no permite notificaciones de CENIT.",
      );
    } catch (error) {
      console.error("[CENIT] no se pudo probar el aviso:", error);
      setMensaje("No se pudo mostrar el aviso de prueba");
    } finally {
      setProbandoAviso(false);
    }
  };

  const comprobarNube = async () => {
    if (comprobandoNube) return;
    setComprobandoNube(true);
    setDiagnostico(["Comprobando…"]);
    try {
      setDiagnostico(await diagnosticarNube());
    } catch (error) {
      console.error("[CENIT] no se pudo completar el diagnóstico:", error);
      setDiagnostico([`No se pudo comprobar: ${String(error)}`]);
    } finally {
      setComprobandoNube(false);
    }
  };

  const crear = async () => {
    if (!nombreCarpeta.trim()) return;
    await crearCarpeta(nombreCarpeta, seleccionCarpeta);
    setNombreCarpeta("");
    setSeleccionCarpeta([]);
    setCreandoCarpeta(false);
    await cargarCarpetas();
  };

  const guardarEdicion = async () => {
    if (!editandoCarpeta) return;
    await renombrarCarpeta(editandoCarpeta, nombreEditado);
    setEditandoCarpeta(null);
    await cargarCarpetas();
  };

  const borrar = async () => {
    if (!editandoCarpeta) return;
    await borrarCarpeta(editandoCarpeta);
    if (carpetaActiva === editandoCarpeta) setCarpetaActiva("todas");
    setEditandoCarpeta(null);
    await cargarCarpetas();
  };

  const anadirFotos = async () => {
    if (carpetaActiva === "todas") return;
    await anadirTomasACarpeta(carpetaActiva, seleccionCarpeta);
    setSeleccionCarpeta([]);
    setAnadiendoACarpeta(false);
    await cargarCarpetas();
  };

  const carpetaActual = carpetas.find((carpeta) => carpeta.id === carpetaActiva);
  const idsGuardados = new Set(tomas.map((toma) => toma.id));
  const tomasVisibles =
    carpetaActiva === "todas"
      ? tomas
      : tomas.filter((toma) => carpetaActual?.tomas.includes(toma.id));

  if (verTomas) {
    return (
      <main className={styles.screen}>
        <div className={styles.contenido}>
          <header className={styles.cabecera}>
            <button
              type="button"
              className={styles.atras}
              onClick={() => setVerTomas(false)}
              aria-label="Volver a ajustes"
            >
              <IconoFlecha />
            </button>
            <h1 className={styles.titulo}>Tomas guardadas</h1>
          </header>

          <div className={styles.chipsCarpetas}>
            <button
              type="button"
              className={carpetaActiva === "todas" ? styles.chipActivo : styles.chipCarpeta}
              onClick={() => setCarpetaActiva("todas")}
            >
              Todas ({tomas.length})
            </button>
            {carpetas.map((carpeta) => (
              <div className={styles.chipConEditar} key={carpeta.id}>
                <button
                  type="button"
                  className={carpetaActiva === carpeta.id ? styles.chipActivo : styles.chipCarpeta}
                  onClick={() => setCarpetaActiva(carpeta.id)}
                >
                  {carpeta.nombre} ({carpeta.tomas.filter((id) => idsGuardados.has(id)).length})
                </button>
                <button
                  type="button"
                  className={styles.botonEditarChip}
                  aria-label={`Editar carpeta ${carpeta.nombre}`}
                  onClick={() => {
                    setEditandoCarpeta(carpeta.id);
                    setNombreEditado(carpeta.nombre);
                    setCreandoCarpeta(false);
                  }}
                >
                  <IconoEditar />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            className={styles.botonCambiar}
            onClick={() => {
              setCreandoCarpeta(true);
              setEditandoCarpeta(null);
              setAnadiendoACarpeta(false);
              setSeleccionCarpeta([]);
              setNombreCarpeta("");
            }}
          >
            + Nueva carpeta
          </button>

          {creandoCarpeta && (
            <section className={styles.tarjeta} aria-label="Nueva carpeta">
              <label className={styles.campo} htmlFor="nombre-carpeta">
                Nombre de la carpeta
              </label>
              <input
                id="nombre-carpeta"
                className={styles.input}
                type="text"
                value={nombreCarpeta}
                placeholder="Por ejemplo: Atardeceres"
                onChange={(evento) => setNombreCarpeta(evento.target.value)}
              />
              <span className={styles.campo}>Elige las fotos que quieres meter</span>
              <div className={styles.listaSeleccion}>
                {tomas.map((toma) => (
                  <button
                    type="button"
                    key={toma.id}
                    className={
                      seleccionCarpeta.includes(toma.id)
                        ? styles.seleccionActiva
                        : styles.seleccion
                    }
                    onClick={() =>
                      setSeleccionCarpeta((actual) =>
                        actual.includes(toma.id)
                          ? actual.filter((id) => id !== toma.id)
                          : [...actual, toma.id],
                      )
                    }
                  >
                    <img src={urlsTomas[toma.id]} alt="" />
                  </button>
                ))}
              </div>
              <div className={styles.acciones}>
                <button type="button" className={styles.botonGuardar} onClick={() => void crear()}>
                  Crear carpeta
                </button>
                <button
                  type="button"
                  className={styles.cancelar}
                  onClick={() => setCreandoCarpeta(false)}
                >
                  Cancelar
                </button>
              </div>
            </section>
          )}

          {editandoCarpeta && (
            <section className={styles.tarjeta} aria-label="Editar carpeta">
              <label className={styles.campo} htmlFor="editar-carpeta">
                Nombre de la carpeta
              </label>
              <input
                id="editar-carpeta"
                className={styles.input}
                type="text"
                value={nombreEditado}
                onChange={(evento) => setNombreEditado(evento.target.value)}
              />
              <div className={styles.acciones}>
                <button
                  type="button"
                  className={styles.botonGuardar}
                  onClick={() => void guardarEdicion()}
                >
                  Guardar
                </button>
                <button type="button" className={styles.botonPeligro} onClick={() => void borrar()}>
                  Borrar carpeta
                </button>
                <button
                  type="button"
                  className={styles.cancelar}
                  onClick={() => setEditandoCarpeta(null)}
                >
                  Cancelar
                </button>
              </div>
            </section>
          )}

          {carpetaActiva !== "todas" && !anadiendoACarpeta && (
            <button
              type="button"
              className={styles.botonCambiar}
              onClick={() => {
                setAnadiendoACarpeta(true);
                setCreandoCarpeta(false);
                setEditandoCarpeta(null);
                setSeleccionCarpeta([]);
              }}
            >
              + Añadir a la carpeta
            </button>
          )}

          {anadiendoACarpeta && (
            <section className={styles.tarjeta} aria-label="Añadir a la carpeta">
              <h2 className={styles.tituloSeccion}>Añadir a la carpeta</h2>
              <span className={styles.campo}>Elige las fotos que quieres meter</span>
              <div className={styles.listaSeleccion}>
                {tomas.map((toma) => (
                  <button
                    type="button"
                    key={toma.id}
                    className={
                      seleccionCarpeta.includes(toma.id) ? styles.seleccionActiva : styles.seleccion
                    }
                    onClick={() =>
                      setSeleccionCarpeta((actual) =>
                        actual.includes(toma.id)
                          ? actual.filter((id) => id !== toma.id)
                          : [...actual, toma.id],
                      )
                    }
                  >
                    <img src={urlsTomas[toma.id]} alt="" />
                  </button>
                ))}
              </div>
              <div className={styles.acciones}>
                <button
                  type="button"
                  className={styles.botonGuardar}
                  onClick={() => void anadirFotos()}
                >
                  Añadir
                </button>
                <button
                  type="button"
                  className={styles.cancelar}
                  onClick={() => setAnadiendoACarpeta(false)}
                >
                  Cancelar
                </button>
              </div>
            </section>
          )}

          {tomasVisibles.length > 0 ? (
            <div className={styles.fotos}>
              {tomasVisibles.map((toma) => (
                <div className={styles.foto} key={toma.id}>
                  <button
                    type="button"
                    className={styles.fotoAbrir}
                    onClick={() => onAbrirToma(toma)}
                    aria-label="Abrir foto"
                  >
                    <img className={styles.fotoImagen} src={urlsTomas[toma.id]} alt="" />
                    <span className={styles.fotoFecha}>
                      {new Intl.DateTimeFormat("es-ES", {
                        day: "numeric",
                        month: "short",
                      }).format(new Date(toma.fecha))}
                    </span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className={styles.vacio}>
              {carpetaActiva === "todas"
                ? "Todavía no tienes tomas guardadas."
                : " Esta carpeta está vacía. Pulsa '+ Añadir a la carpeta'."}
            </p>
          )}
        </div>
      </main>
    );
  }

  const textoAvisos = !hayAvisosLuz
    ? "Activa un aviso para que el móvil te avise a la hora real."
    : permisoAvisos === "denied"
      ? "El móvil no permite notificaciones de CENIT."
      : permisoAvisos === "prompt" || permisoAvisos === "prompt-with-rationale"
        ? "Cuando el móvil te pregunte, elige Permitir para recibir los avisos."
        : permisoAvisos === "granted"
          ? estadoAvisos?.sinUbicacion
            ? "Permiso concedido, pero falta la ubicación para calcular la hora."
            : estadoAvisos?.programados
              ? `Avisos listos: ${estadoAvisos.programados} notificaciones para tu ubicación actual.`
              : "Permiso concedido. Ahora mismo no hay horas nuevas que programar."
          : "Este móvil no permite comprobar el permiso de notificaciones.";

  return (
    <main className={styles.screen}>
      <div className={styles.contenido}>
        <header className={styles.cabecera}>
          <button type="button" className={styles.atras} onClick={onBack} aria-label="Volver">
            <IconoFlecha />
          </button>
          <h1 className={styles.titulo}>Ajustes</h1>
        </header>

        <section className={styles.tarjeta} aria-label="Datos personales">
          <h2 className={styles.tituloSeccion}>Datos personales</h2>

          <div className={styles.avatarBloque}>
            {avatarUrl ? (
              <img className={styles.avatar} src={avatarUrl} alt="Foto de perfil" />
            ) : (
              <span className={styles.avatarIniciales} aria-hidden="true">
                {datosListos ? inicialesDe([nombre, apellidos].filter(Boolean).join(" ")) : ""}
              </span>
            )}
            <button
              type="button"
              className={styles.botonCambiar}
              onClick={() => void cambioAvatar()}
              disabled={guardando}
            >
              Cambiar foto
            </button>
          </div>

          <label className={styles.campo} htmlFor="nombre-usuario">
            Nombre
          </label>
          <input
            id="nombre-usuario"
            className={styles.input}
            type="text"
            value={nombre}
            maxLength={40}
            autoComplete="off"
            onChange={(evento) => {
              setNombre(evento.target.value);
              setMensaje("");
            }}
          />

          <label className={styles.campo} htmlFor="apellidos-usuario">
            Apellidos
          </label>
          <input
            id="apellidos-usuario"
            className={styles.input}
            type="text"
            value={apellidos}
            maxLength={80}
            autoComplete="off"
            onChange={(evento) => {
              setApellidos(evento.target.value);
              setMensaje("");
            }}
          />

          <span className={styles.campo}>Sexo</span>
          <div className={styles.opcionesSexo}>
            {OPCIONES_SEXO.map((opcion) => (
              <button
                type="button"
                key={opcion}
                className={`${styles.opcionSexo} ${sexo === opcion ? styles.opcionActiva : ""}`}
                aria-pressed={sexo === opcion}
                onClick={() => setSexo(opcion)}
              >
                {ETIQUETAS_SEXO[opcion]}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={styles.botonGuardar}
            onClick={() => void guardarDatos()}
            disabled={guardando || !nombre.trim()}
          >
            Guardar datos
          </button>

          {mensaje && <p className={styles.mensaje}>{mensaje}</p>}
        </section>

        <section className={styles.tarjeta} aria-label="Cuenta">
          <h2 className={styles.tituloSeccion}>Cuenta</h2>

          <label className={styles.campo} htmlFor="email-usuario">
            Correo electrónico
          </label>
          <input
            id="email-usuario"
            className={styles.input}
            type="email"
            value={email}
            placeholder="tu@correo.com"
            autoComplete="off"
            onChange={(evento) => setEmail(evento.target.value)}
          />
          <button
            type="button"
            className={styles.botonGuardar}
            onClick={() => void guardarCorreo()}
            disabled={guardando}
          >
            Guardar correo
          </button>

          <div className={styles.fila}>
            <div>
              <strong className={styles.nombreFila}>Cambiar contraseña</strong>
              <p className={styles.subtituloFila}>Se activará cuando haya cuenta con contraseña.</p>
            </div>
            <button type="button" className={styles.botonPendiente} disabled>
              Próximamente
            </button>
          </div>

          <div className={styles.fila}>
            <div>
              <strong className={styles.nombreFila}>Cerrar sesión</strong>
              <p className={styles.subtituloFila}>Volver a la pantalla de acceso con Google.</p>
            </div>
            <button
              type="button"
              className={styles.botonCambiar}
              onClick={() => void salir()}
              disabled={cerrandoSesion}
            >
              {cerrandoSesion ? "Saliendo…" : "Cerrar sesión"}
            </button>
          </div>

          {mensaje && <p className={styles.mensaje}>{mensaje}</p>}
        </section>

        <section className={styles.tarjeta} aria-label="Notificaciones">
          <h2 className={styles.tituloSeccion}>Notificaciones</h2>

          <div className={styles.fila}>
            <div>
              <strong className={styles.nombreFila}>Aviso al amanecer</strong>
              <p className={styles.subtituloFila}>Cuando empiece a salir el sol.</p>
            </div>
            <Toggle
              checked={notificaciones.amanecer}
              onChange={(valor) => void cambiarNotificacion("amanecer", valor)}
              label="Aviso al amanecer"
            />
          </div>

          <div className={styles.fila}>
            <div>
              <strong className={styles.nombreFila}>Luz dorada de la mañana</strong>
              <p className={styles.subtituloFila}>Justo después del amanecer.</p>
            </div>
            <Toggle
              checked={notificaciones.luzDoradaManana}
              onChange={(valor) => void cambiarNotificacion("luzDoradaManana", valor)}
              label="Luz dorada de la mañana"
            />
          </div>

          <div className={styles.fila}>
            <div>
              <strong className={styles.nombreFila}>Aviso al atardecer</strong>
              <p className={styles.subtituloFila}>Cuando el cielo esté a punto de caer.</p>
            </div>
            <Toggle
              checked={notificaciones.atardecer}
              onChange={(valor) => void cambiarNotificacion("atardecer", valor)}
              label="Aviso al atardecer"
            />
          </div>

          <div className={styles.fila}>
            <div>
              <strong className={styles.nombreFila}>Luz dorada del atardecer</strong>
              <p className={styles.subtituloFila}>Antes de que se ponga el sol.</p>
            </div>
            <Toggle
              checked={notificaciones.luzDoradaTarde}
              onChange={(valor) => void cambiarNotificacion("luzDoradaTarde", valor)}
              label="Luz dorada del atardecer"
            />
          </div>

          <div className={styles.fila}>
            <div>
              <strong className={styles.nombreFila}>Comentarios en tus fotos</strong>
              <p className={styles.subtituloFila}>Cuando alguien comente una de tus tomas.</p>
            </div>
            <Toggle
              checked={notificaciones.comentarios}
              onChange={(valor) => void cambiarNotificacion("comentarios", valor)}
              label="Comentarios en tus fotos"
            />
          </div>

          <p className={styles.nota}>{textoAvisos}</p>
          <button
            type="button"
            className={styles.botonProbarAviso}
            onClick={() => void probar()}
            disabled={probandoAviso || !hayAvisosLuz}
          >
            {probandoAviso ? "Preparando aviso…" : "Probar aviso"}
          </button>
        </section>

        <section className={styles.tarjeta} aria-label="Tomas guardadas">
          <div className={styles.cabeceraTarjeta}>
            <h2 className={styles.tituloSeccion}>Tomas guardadas</h2>
            <div className={styles.stackFotos} aria-hidden="true">
              {tomas.slice(0, 3).map((toma) => (
                <img key={toma.id} className={styles.circuloFoto} src={urlsTomas[toma.id]} alt="" />
              ))}
              {tomas.length === 0 &&
                [0, 1, 2].map((indice) => (
                  <span key={indice} className={`${styles.circuloFoto} ${styles.circuloVacio}`} />
                ))}
            </div>
          </div>
          <div className={styles.fila}>
            <div>
              <strong className={styles.nombreFila}>Ver mis fotos guardadas</strong>
              <p className={styles.subtituloFila}>Organízalas en carpetas cuando quieras.</p>
            </div>
            <button
              type="button"
              className={styles.botonCambiar}
              onClick={() => setVerTomas(true)}
            >
              Ver
            </button>
          </div>
        </section>

        <section className={styles.tarjeta} aria-label="Comprobar la nube">
          <h2 className={styles.tituloSeccion}>Comprobar la nube</h2>
          <p className={styles.subtituloFila}>
            Si las fotos no aparecen, pulsa aquí y lee el resultado.
          </p>
          <button
            type="button"
            className={styles.botonGuardar}
            onClick={() => void comprobarNube()}
            disabled={comprobandoNube}
          >
            {comprobandoNube ? "Comprobando…" : "Probar conexión a la nube"}
          </button>
          {diagnostico.length > 0 && (
            <pre
              style={{
                margin: "12px 0 0",
                padding: "12px",
                borderRadius: "12px",
                background: "rgba(0, 0, 0, 0.06)",
                color: "inherit",
                fontFamily: "monospace",
                fontSize: "12px",
                lineHeight: 1.5,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                userSelect: "text",
              }}
            >
              {diagnostico.join("\n")}
            </pre>
          )}
        </section>

        <section className={styles.tarjeta} aria-label="Prueba de bienvenida">
          <h2 className={styles.tituloSeccion}>Prueba</h2>
          <div className={styles.fila}>
            <div>
              <strong className={styles.nombreFila}>Ver el onboarding otra vez</strong>
              <p className={styles.subtituloFila}>Para comprobar los iconos y los textos.</p>
            </div>
            <button type="button" className={styles.botonCambiar} onClick={onReverOnboarding}>
              Ver
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
