import { useCallback, useEffect, useRef, useState } from "react";

import { App as AppNative } from "@capacitor/app";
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
import { MapaScreen } from "./components/MapaScreen/MapaScreen";
import { PerfilScreen } from "./components/PerfilScreen/PerfilScreen";
import { ReflectionScreen } from "./components/ReflectionScreen/ReflectionScreen";
import { AnimacionInicioScreen } from "./components/AnimacionInicioScreen/AnimacionInicioScreen";
import { Inicio0Screen } from "./components/Inicio0Screen/Inicio0Screen";
import { OnboardingScreen } from "./components/OnboardingScreen/OnboardingScreen";
import { SplashScreen } from "./components/SplashScreen/SplashScreen";
import {
  cerrarSesion,
  iniciarSesionConGoogle,
  obtenerSesion,
  sesionRecordada,
} from "./services/auth";
import type { TomaCompartida } from "./services/amigos";
import { guardarToma, type DatosExtraToma, type TomaGuardada } from "./services/guardado";
import { sincronizarConNube } from "./services/nube";
import { sincronizarPerfil } from "./services/amigos";
import styles from "./App.module.css";

type Entrada =
  | "comprobando"
  | "logo"
  | "onboarding"
  | "inicio0"
  | "animacion"
  | "lista";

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
  const [tomaDetalle, setTomaDetalle] = useState<TomaGuardada | null>(null);
  const [detalleCompartida, setDetalleCompartida] = useState<TomaCompartida | undefined>(undefined);
  const [tomaFocoMapa, setTomaFocoMapa] = useState<TomaGuardada | null>(null);
  const [detalleVuelveA, setDetalleVuelveA] = useState<Screen>("perfil");
  const [ajustesEnTomas, setAjustesEnTomas] = useState(false);
  const [entrada, setEntrada] = useState<Entrada>("comprobando");
  const guardandoRef = useRef(false);

  /* Primera vez: logo -> onboarding -> Inicio 0. Sin sesión real de Firebase,
   * Inicio 0 aparece en cada apertura; con sesión, se salta a la animación. */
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
        if (!recordada.iniciada) {
          setEntrada("inicio0");
          return;
        }

        /* La sesión guardada ya dice de quién son los datos del móvil: la
         * animación aparece al instante y Firebase se comprueba después.
         * Si es la primera apertura tras la actualización, aún no tenemos el
         * uid guardado y esperamos un momento solo esa vez. */
        if (recordada.uid) setEntrada("animacion");
        void obtenerSesion()
          .then((sesion) => {
            if (!activo) return;
            if (!sesion) {
              setEntrada("inicio0");
              return;
            }
            if (!recordada.uid) setEntrada("animacion");
            void sincronizarConNube().catch((error) =>
              console.warn("[CENIT] no se pudo sincronizar al entrar:", error),
            );
            void sincronizarPerfil().catch((error) =>
              console.warn("[CENIT] no se pudo publicar el perfil:", error),
            );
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
  }, []);

  /* Al volver a la app desde segundo plano se reintenta la sincronización. */
  useEffect(() => {
    let manejador: PluginListenerHandle | undefined;
    void AppNative.addListener("appStateChange", ({ isActive }) => {
      if (!isActive) return;
      void sincronizarConNube().catch((error) =>
        console.warn("[CENIT] no se pudo sincronizar al volver:", error),
      );
    }).then((handle) => {
      manejador = handle;
    });
    return () => {
      void manejador?.remove();
    };
  }, []);

  const cerrarNotificacion = useCallback(() => setNotificacion(false), []);
  const terminarLogo = useCallback(() => setEntrada("onboarding"), []);
  const terminarOnboarding = useCallback(() => {
    void Preferences.set({ key: "cenit:onboarding-visto", value: "true" });
    setEntrada("inicio0");
  }, []);
  const terminarAnimacion = useCallback(() => setEntrada("lista"), []);
  const iniciarSesion = useCallback(async () => {
    await iniciarSesionConGoogle();
    setEntrada("animacion");
    void sincronizarConNube().catch((error) =>
      console.warn("[CENIT] no se pudo sincronizar tras entrar:", error),
    );
    void sincronizarPerfil().catch((error) =>
      console.warn("[CENIT] no se pudo publicar el perfil:", error),
    );
  }, []);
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

  const abrirFotoCompartida = (toma: TomaCompartida, vuelveA: Screen) => {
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
  if (entrada === "animacion") {
    return <AnimacionInicioScreen onFinish={terminarAnimacion} />;
  }

  if (screen === "home") {
    return (
      <HomeScreen
        active={tab}
        onTabChange={handleTab}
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
  }

  if (screen === "mapa") {
    return (
      <MapaScreen
        active={tab}
        onTabChange={handleTab}
        foco={tomaFocoMapa}
        onAbrirToma={(toma) => {
          setDetalleCompartida(undefined);
          setTomaDetalle(toma);
          setDetalleVuelveA("mapa");
          setScreen("detalle");
        }}
        onAbrirCompartida={(toma) => {
          setTab("mapa");
          abrirFotoCompartida(toma, "mapa");
        }}
      />
    );
  }

  if (screen === "amigos") {
    return (
      <AmigosScreen
        activo={tab}
        onTabChange={handleTab}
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
          setDetalleCompartida(undefined);
          setTomaDetalle(toma);
          setTab("amigos");
          setDetalleVuelveA("amigos");
          setScreen("detalle");
        }}
      />
    );
  }

  if (screen === "perfil") {
    return (
      <PerfilScreen
        activo={tab}
        onTabChange={handleTab}
        onAbrirToma={(toma) => {
          setDetalleCompartida(undefined);
          setTomaDetalle(toma);
          setDetalleVuelveA("perfil");
          setScreen("detalle");
        }}
        onAbrirAjustes={() => {
          setAjustesEnTomas(false);
          setScreen("ajustes");
        }}
        version={versionPerfil}
      />
    );
  }

  if (screen === "ajustes") {
    return (
      <AjustesScreen
        onBack={() => {
          setAjustesEnTomas(false);
          setScreen("perfil");
        }}
        onGuardado={() => setVersionPerfil((version) => version + 1)}
        onAbrirToma={(toma) => {
          setDetalleCompartida(undefined);
          setTomaDetalle(toma);
          setDetalleVuelveA("ajustes");
          setAjustesEnTomas(true);
          setScreen("detalle");
        }}
        verTomasAlEntrar={ajustesEnTomas}
        onReverOnboarding={reverOnboarding}
        onCerrarSesion={cerrarSesionDeApp}
      />
    );
  }

  if (screen === "detalle" && tomaDetalle) {
    return (
      <DetalleFotoScreen
        toma={tomaDetalle}
        activo={tab}
        onBack={() => setScreen(detalleVuelveA)}
        onTabChange={handleTab}
        onLugarActualizado={() => setVersionPerfil((version) => version + 1)}
        compartida={detalleCompartida}
      />
    );
  }

  if (screen === "camara") {
    return (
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
  }

  if (screen === "reflexion") {
    return (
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

  return (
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
