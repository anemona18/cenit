import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { App as AppNative } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import type { PluginListenerHandle } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

import { AmigosScreen } from "./components/AmigosScreen/AmigosScreen";
import { AjustesScreen } from "./components/AjustesScreen/AjustesScreen";
import { Button } from "./components/Button/Button";
import { ShareRow } from "./components/ShareRow/ShareRow";
import { BottomNav, type TabId } from "./components/BottomNav/BottomNav";
import { CameraScreen } from "./components/CameraScreen/CameraScreen";
import { DetalleFotoScreen } from "./components/DetalleFotoScreen/DetalleFotoScreen";
import { HomeScreen } from "./components/HomeScreen/HomeScreen";
import { MapaScreen, type FocoMapa } from "./components/MapaScreen/MapaScreen";
import { PerfilScreen } from "./components/PerfilScreen/PerfilScreen";
import { ReflectionScreen } from "./components/ReflectionScreen/ReflectionScreen";
import { AnimacionInicioScreen } from "./components/AnimacionInicioScreen/AnimacionInicioScreen";
import { Inicio0Screen } from "./components/Inicio0Screen/Inicio0Screen";
import { OnboardingScreen } from "./components/OnboardingScreen/OnboardingScreen";
import { SplashScreen } from "./components/SplashScreen/SplashScreen";
import { TransicionRegistroScreen } from "./components/TransicionRegistroScreen/TransicionRegistroScreen";
import {
  cerrarSesion,
  iniciarSesionConGoogle,
  obtenerSesion,
  sesionRecordada,
} from "./services/auth";
import type { InteraccionesToma, TomaCompartida } from "./services/amigos";
import {
  copiaGuardadaComoCompartida,
  interaccionesDeMiToma,
  refrescarTomaCompartida,
  sincronizarPerfil,
} from "./services/amigos";
import { guardarToma, type DatosExtraToma, type TomaGuardada } from "./services/guardado";
import { sincronizarConNube } from "./services/nube";
import { restaurarPerfilPropio } from "./services/perfil";
import styles from "./App.module.css";

type Entrada =
  | "comprobando"
  | "logo"
  | "onboarding"
  | "inicio0"
  | "transicion"
  | "animacion"
  | "lista";

/* En el móvil, el gesto «atrás» puede cerrar CENIT. En el navegador esa salida
 * no existe: cerrar la pestaña lo decide siempre la persona. */
function salirDeLaApp(): void {
  if (Capacitor.isNativePlatform()) void AppNative.exitApp();
}

type Screen =
  | "home"
  | "mapa"
  | "camara"
  | "reflexion"
  | "perfil"
  | "amigos"
  | "detalle"
  | "ajustes"
  | "muestra";

export default function App() {
  const [tab, setTab] = useState<TabId>("home");
  const [screen, setScreen] = useState<Screen>("home");
  const [photo, setPhoto] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  const [notificacion, setNotificacion] = useState(false);
  const [extraToma, setExtraToma] = useState<DatosExtraToma>({});
  const [versionPerfil, setVersionPerfil] = useState(0);
  const [versionDatos, setVersionDatos] = useState(0);
  const [tomaDetalle, setTomaDetalle] = useState<TomaGuardada | null>(null);
  const [detalleCompartida, setDetalleCompartida] = useState<TomaCompartida | undefined>(undefined);
  const [detalleInteracciones, setDetalleInteracciones] = useState<InteraccionesToma | undefined>(
    undefined,
  );
  const [tomaFocoMapa, setTomaFocoMapa] = useState<FocoMapa | null>(null);
  const [detalleVuelveA, setDetalleVuelveA] = useState<Screen>("perfil");
  const [ajustesEnTomas, setAjustesEnTomas] = useState(false);
  const [entrada, setEntrada] = useState<Entrada>("comprobando");
  const guardandoRef = useRef(false);
  const volverRef = useRef<() => void>(() => {});
  /* Identifica qué foto tiene el detalle abierto ahora mismo, para descartar
   * respuestas de interacciones que lleguen tarde de una foto anterior. */
  const detalleIdRef = useRef<string | null>(null);

  /* La nube puede traer fotos nuevas (por ejemplo, al entrar desde otro
   * dispositivo). Al terminar, subimos la versión de datos para que las
   * pantallas que ya están abiertas vuelvan a leerlas. */
  const sincronizarNube = useCallback(() => {
    void sincronizarConNube()
      .then((resultado) => {
        if (resultado.bajadas > 0 || resultado.subidas > 0 || resultado.eliminadas > 0) {
          setVersionDatos((version) => version + 1);
        }
      })
      .catch((error) => console.warn("[CENIT] no se pudo sincronizar:", error));
  }, []);

  /*
   * Antes de publicar el perfil se recupera el que ya existe en la nube.
   * En un dispositivo nuevo el nombre, el apodo y la foto están vacíos; sin
   * esto el perfil se veía vacío y el apodo publicado se borraba.
   */
  const prepararPerfil = useCallback(() => {
    void (async () => {
      try {
        await restaurarPerfilPropio();
      } catch (error) {
        console.warn("[CENIT] no se pudo recuperar el perfil:", error);
      }
      try {
        await sincronizarPerfil();
      } catch (error) {
        console.warn("[CENIT] no se pudo publicar el perfil:", error);
      }
      setVersionPerfil((version) => version + 1);
      setVersionDatos((version) => version + 1);
    })();
  }, []);

  /* Primera vez: logo -> onboarding -> Inicio 0. Sin sesión real de Firebase,
   * Inicio 0 aparece en cada apertura; con sesión, se salta a la animación.
   * Aunque no haya sesión recordada hay que preguntar a Firebase igualmente:
   * al volver de Google en la web la sesión llega en ese momento, y si no se
   * recoge, la pantalla vuelve a pedir acceso una y otra vez. */
  useEffect(() => {
    let activo = true;
    void (async () => {
      try {
        const [visto, recordada] = await Promise.all([
          Preferences.get({ key: "cenit:onboarding-visto" }),
          sesionRecordada(),
        ]);
        if (!activo) return;
        if (visto.value !== "true") {
          setEntrada("logo");
          return;
        }

        /* En el móvil, sin sesión recordada se entra directo a Inicio 0 como
         * siempre. En la web no se puede decidir aún: al volver de Google la
         * sesión llega en este momento y hay que recogerla. */
        if (Capacitor.isNativePlatform() && !recordada.iniciada) {
          setEntrada("inicio0");
          return;
        }

        /* Con la sesión guardada ya sabemos de quién son los datos del móvil:
         * la animación aparece al instante y Firebase se comprueba después. */
        if (recordada.iniciada && recordada.uid) setEntrada("animacion");
        void obtenerSesion()
          .then((sesion) => {
            if (!activo) return;
            if (!sesion) {
              setEntrada("inicio0");
              return;
            }
            if (!recordada.iniciada || !recordada.uid) setEntrada("animacion");
            sincronizarNube();
            prepararPerfil();
          })
          .catch((error) => {
            console.warn("[CENIT] no se pudo comprobar la sesión al entrar:", error);
            if (activo) setEntrada("inicio0");
          });
      } catch {
        if (activo) setEntrada("inicio0");
      }
    })();
    return () => {
      activo = false;
    };
  }, [sincronizarNube, prepararPerfil]);

  /* Al volver a la app desde segundo plano se reintenta la sincronización. */
  useEffect(() => {
    let manejador: PluginListenerHandle | undefined;
    void AppNative.addListener("appStateChange", ({ isActive }) => {
      if (!isActive) return;
      sincronizarNube();
    }).then((handle) => {
      manejador = handle;
    });
    return () => {
      void manejador?.remove();
    };
  }, [sincronizarNube]);

  /* Botón/gesto «atrás» del móvil: vuelve a la pantalla anterior de CENIT.
   * Escuchar este evento desactiva la salida automática de Android, así que
   * desde la pantalla principal cerramos la app de forma explícita. */
  useEffect(() => {
    let manejador: PluginListenerHandle | undefined;
    void AppNative.addListener("backButton", () => volverRef.current()).then(
      (handle) => {
        manejador = handle;
      },
    );
    return () => {
      void manejador?.remove();
    };
  }, []);

  useEffect(() => {
    volverRef.current = () => {
      if (notificacion) {
        setNotificacion(false);
        return;
      }
      if (entrada !== "lista") {
        /* Durante la animación y la transición de registro no hacemos nada;
         * en Inicio 0 sí sale de la app. */
        if (entrada !== "animacion" && entrada !== "transicion") {
          salirDeLaApp();
        }
        return;
      }
      if (screen === "detalle") {
        setTomaDetalle(null);
        setDetalleCompartida(undefined);
        if (detalleVuelveA === "home" || detalleVuelveA === "mapa" || detalleVuelveA === "amigos" || detalleVuelveA === "perfil") {
          setTab(detalleVuelveA);
        } else {
          setTab("perfil");
        }
        setScreen(detalleVuelveA);
        return;
      }
      if (screen === "reflexion") {
        setScreen("camara");
        return;
      }
      if (screen === "camara") {
        goHome();
        return;
      }
      if (screen === "ajustes") {
        setAjustesEnTomas(false);
        setTab("perfil");
        setScreen("perfil");
        return;
      }
      if (screen === "muestra") {
        goHome();
        return;
      }
      /* Ya estamos en una pestaña principal: el móvil sale de la app. */
      salirDeLaApp();
    };
  });

  const cerrarNotificacion = useCallback(() => setNotificacion(false), []);
  const terminarLogo = useCallback(() => setEntrada("onboarding"), []);
  const terminarOnboarding = useCallback(() => {
    void Preferences.set({ key: "cenit:onboarding-visto", value: "true" });
    setEntrada("inicio0");
  }, []);
  const terminarAnimacion = useCallback(() => setEntrada("lista"), []);
  const terminarTransicion = useCallback(() => setEntrada("animacion"), []);
  const iniciarSesion = useCallback(async () => {
    await iniciarSesionConGoogle();
    /* Solo después de registrarnos hacemos viajar los círculos de Inicio 0
     * hasta Inicio 1. Al arrancar con sesión guardada se va directo animacion. */
    setEntrada("transicion");
    sincronizarNube();
    prepararPerfil();
  }, [sincronizarNube, prepararPerfil]);
  const cerrarSesionDeApp = useCallback(async () => {
    await cerrarSesion();
    setAjustesEnTomas(false);
    setTab("home");
    setScreen("home");
    setEntrada("inicio0");
  }, []);
  const reverOnboarding = useCallback(() => {
    void Preferences.set({ key: "cenit:onboarding-visto", value: "false" });
    setTab("home");
    setScreen("home");
    setEntrada("logo");
  }, []);

  const handleTab = (next: TabId) => {
    setTab(next);
    if (next === "home") setScreen("home");
    else if (next === "mapa") {
      setTomaFocoMapa(null);
      setScreen("mapa");
    }
    else if (next === "crear") setScreen("camara");
    else if (next === "perfil") setScreen("perfil");
    else if (next === "amigos") setScreen("amigos");
    else setScreen("muestra");
  };

  const goHome = () => {
    setScreen("home");
    setTab("home");
  };

  /* Al tocar nuestro propio perfil en cualquier pantalla se abre Perfil. */
  const abrirPerfil = useCallback(() => {
    setTab("perfil");
    setScreen("perfil");
  }, []);

  /* Al tocar una direccion en el detalle se abre el mapa centrado en esa foto. */
  const abrirMapaDesdeDetalle = useCallback((foco: FocoMapa) => {
    setTomaFocoMapa(foco);
    setTab("mapa");
    setScreen("mapa");
  }, []);

  const abrirFotoCompartida = (toma: TomaCompartida, vuelveA: Screen) => {
    /* Foto ajena: no hay interacciones propias que leer. */
    setDetalleInteracciones(undefined);
    detalleIdRef.current = toma.id;
    setDetalleCompartida(toma);
    setTomaDetalle({
      id: toma.id,
      archivo: toma.url,
      reflexion: toma.reflexion,
      compartir: true,
      fecha: toma.fecha,
      lat: toma.lat ?? undefined,
      lon: toma.lon ?? undefined,
      lugar: toma.lugar ?? undefined,
      resolucion: toma.resolucion ?? undefined,
      formato: toma.formato ?? undefined,
      exif: toma.exif ?? undefined,
    });
    setDetalleVuelveA(vuelveA);
    setScreen("detalle");
  };

  /* Una copia guardada de un amigo se abre como su publicación, en solo
   * lectura: nunca con el perfil ni los controles de la cuenta que la guardó. */
  const abrirCopiaGuardada = (toma: TomaGuardada) => {
    /* Copia de amigo: solo lectura, sin interacciones propias. */
    setDetalleInteracciones(undefined);
    detalleIdRef.current = null;
    const copia = copiaGuardadaComoCompartida(toma);
    setDetalleCompartida(copia);
    setTomaDetalle({ ...toma, id: copia.id, compartir: true });
    setScreen("detalle");
    void refrescarTomaCompartida(toma)
      .then((actual) => {
        if (!actual) return;
        setDetalleCompartida(actual);
        setTomaDetalle({
          ...toma,
          id: actual.id,
          reflexion: actual.reflexion,
          fecha: actual.fecha,
          lat: actual.lat ?? undefined,
          lon: actual.lon ?? undefined,
          lugar: actual.lugar ?? undefined,
          resolucion: actual.resolucion ?? undefined,
          formato: actual.formato ?? undefined,
          exif: actual.exif ?? undefined,
          compartir: true,
        });
      })
      .catch((error) =>
        console.warn("[CENIT] no se pudo actualizar la copia guardada:", error),
      );
  };

  /* Punto único de apertura: una toma ajena nunca se abre como propia. */
  const abrirToma = (toma: TomaGuardada, vuelveA: Screen) => {
    setDetalleVuelveA(vuelveA);
    if (toma.origenCompartidaId) {
      abrirCopiaGuardada(toma);
      return;
    }
    setDetalleCompartida(undefined);
    setTomaDetalle(toma);
    setScreen("detalle");
    /* Solo una foto propia lee sus interacciones (likes y comentarios de amigos).
     * Se guarda el id pedido para ignorar respuestas que lleguen tarde de otra foto. */
    setDetalleInteracciones(undefined);
    detalleIdRef.current = toma.id;
    const idPedido = toma.id;
    void interaccionesDeMiToma(idPedido)
      .then((interacciones) => {
        if (detalleIdRef.current === idPedido) setDetalleInteracciones(interacciones);
      })
      .catch((error) =>
        console.warn("[CENIT] no se pudieron leer las interacciones de la foto:", error),
      );
  };

  if (entrada === "comprobando") {
    return <div className={styles.cargando} />;
  }
  if (entrada === "logo") {
    return <SplashScreen onFinish={terminarLogo} />;
  }
  if (entrada === "onboarding") {
    return <OnboardingScreen onFinish={terminarOnboarding} />;
  }
  if (entrada === "inicio0") {
    return <Inicio0Screen onIniciarSesion={iniciarSesion} />;
  }
  if (entrada === "transicion") {
    return <TransicionRegistroScreen onFinish={terminarTransicion} />;
  }
  if (entrada === "animacion") {
    return <AnimacionInicioScreen onFinish={terminarAnimacion} />;
  }

  let pantalla: ReactNode = null;

  if (screen === "home") {
    pantalla = (
      <HomeScreen
        active={tab}
        datosVersion={versionDatos}
        onTabChange={handleTab}
        onAbrirPerfil={abrirPerfil}
        notificacion={notificacion}
        onNotificacionCerrar={cerrarNotificacion}
        onAbrirAjustes={() => {
          setAjustesEnTomas(false);
          setScreen("ajustes");
        }}
        onAbrirMapa={() => {
          setTomaFocoMapa(null);
          setTab("mapa");
          setScreen("mapa");
        }}
        onAbrirLugar={(toma) => {
          setTomaFocoMapa(toma);
          setTab("mapa");
          setScreen("mapa");
        }}
      />
    );
  } else if (screen === "mapa") {
    pantalla = (
      <MapaScreen
        active={tab}
        datosVersion={versionDatos}
        onTabChange={handleTab}
        foco={tomaFocoMapa}
        onAbrirToma={(toma) => {
          abrirToma(toma, "mapa");
        }}
        onAbrirCompartida={(toma) => {
          setTab("mapa");
          abrirFotoCompartida(toma, "mapa");
        }}
      />
    );
  } else if (screen === "amigos") {
    pantalla = (
      <AmigosScreen
        activo={tab}
        onTabChange={handleTab}
        onAbrirPerfil={abrirPerfil}
        onAbrirLugar={(toma) => {
          setTomaFocoMapa(toma);
          setTab("mapa");
          setScreen("mapa");
        }}
        onAbrirFoto={(toma) => {
          setTab("amigos");
          abrirFotoCompartida(toma, "amigos");
        }}
        onAbrirTomaPropia={(toma) => {
          setTab("amigos");
          abrirToma(toma, "amigos");
        }}
      />
    );
  } else if (screen === "perfil") {
    pantalla = (
      <PerfilScreen
        activo={tab}
        onTabChange={handleTab}
        onAbrirToma={(toma) => {
          abrirToma(toma, "perfil");
        }}
        onAbrirAjustes={() => {
          setAjustesEnTomas(false);
          setScreen("ajustes");
        }}
        version={versionPerfil}
        datosVersion={versionDatos}
      />
    );
  } else if (screen === "ajustes") {
    pantalla = (
      <AjustesScreen
        onBack={() => {
          setAjustesEnTomas(false);
          setScreen("perfil");
        }}
        onGuardado={() => setVersionPerfil((version) => version + 1)}
        onAbrirToma={(toma) => {
          setAjustesEnTomas(true);
          abrirToma(toma, "ajustes");
        }}
        verTomasAlEntrar={ajustesEnTomas}
        onReverOnboarding={reverOnboarding}
        onCerrarSesion={cerrarSesionDeApp}
      />
    );
  } else if (screen === "detalle" && tomaDetalle) {
    pantalla = (
      <DetalleFotoScreen
        toma={tomaDetalle}
        activo={tab}
        onBack={() => setScreen(detalleVuelveA)}
        onTabChange={handleTab}
        onAbrirPerfil={abrirPerfil}
        onAbrirMapa={abrirMapaDesdeDetalle}
        onLugarActualizado={() => setVersionPerfil((version) => version + 1)}
        compartida={detalleCompartida}
        interacciones={detalleInteracciones}
      />
    );
  } else if (screen === "camara") {
    pantalla = (
      <CameraScreen
        onBack={goHome}
        onOk={(foto, extra) => {
          setPhoto(foto);
          setExtraToma(extra);
          setScreen("reflexion");
          setTab("crear");
        }}
      />
    );
  } else if (screen === "reflexion") {
    pantalla = (
      <ReflectionScreen
        photo={photo ?? ""}
        active={tab}
        onTabChange={handleTab}
        onBack={() => setScreen("camara")}
        onSave={(reflexion, compartir) => {
          if (guardandoRef.current) return;
          guardandoRef.current = true;
          void (async () => {
            try {
              await guardarToma(photo ?? "", reflexion, compartir, extraToma);
              setNotificacion(true);
              setVersionPerfil((version) => version + 1);
            } catch (error) {
              console.error("[CENIT] error al guardar la toma:", error);
            } finally {
              guardandoRef.current = false;
              setPhoto(null);
              setExtraToma({});
              goHome();
            }
          })();
        }}
      />
    );
  }

  /* Solo se usa si queda una pantalla sin desarrollar; nunca debe sobrescribir
   * la pantalla real elegida en las ramas anteriores. */
  else {
    pantalla = (
      <main className={styles.screen}>
        <header className={styles.header}>
          <span className={styles.sun} aria-hidden="true" />
          <h1 className="text-titulo-grande text-beige">CENIT</h1>
          <p className="text-cuerpo-light">Fase 2 · tokens y componentes</p>
        </header>

        <section className={styles.palette} aria-label="Paleta de colores">
          {[
            ["Burdeos oscuro", "var(--color-burdeos-oscuro)"],
            ["Destacado", "var(--color-destacado-oscuro)"],
            ["Beige", "var(--color-beige)"],
            ["Azul claro", "var(--color-azul-claro)"],
            ["Azul fondo", "var(--color-azul-fondo)"],
            ["Azul 3", "var(--color-azul-3)"],
            ["Azul 2", "var(--color-azul-2)"],
          ].map(([name, value]) => (
            <div className={styles.swatch} key={name}>
              <span className={styles.chip} style={{ background: value }} />
              <span className={styles.swatchName}>{name}</span>
            </div>
          ))}
        </section>

        <section className={styles.type}>
          <p className="text-titulo-seccion">Lora SemiBold 24</p>
          <p className="text-caption">Inter Semi Bold 20</p>
          <p className="text-cuerpo">Inter Regular 14 · cuerpo</p>
          <p className="text-cuerpo-light">Inter Light 14 · secundario</p>
        </section>

        <section className={styles.actions}>
          <Button variant="secondary">Repetir</Button>
          <Button variant="primary">Guardar</Button>
        </section>

        <ShareRow shared={shared} onChange={setShared} />

        <div className={styles.navWrapper}>
          <BottomNav active={tab} onChange={handleTab} />
        </div>
      </main>
    );
  }

  return pantalla;
}
