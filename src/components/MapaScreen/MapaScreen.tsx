import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Geolocation } from "@capacitor/geolocation";
import * as L from "leaflet";

import "leaflet/dist/leaflet.css";

import { BottomNav, type TabId } from "../BottomNav/BottomNav";
import { lugarDe } from "../../services/contexto";
import { obtenerTomas, urlDeToma, type TomaGuardada } from "../../services/guardado";
import {
  avatarEnCache,
  inicialesDe,
  nombreCompleto,
  obtenerUsuario,
  urlDeAvatar,
  usuarioEnCache,
  type Usuario,
} from "../../services/usuario";
import {
  apodoEnCache,
  leerApodo,
  obtenerAmigos,
  tomasCompartidasDe,
  type TomaCompartida,
} from "../../services/amigos";

import camaraIcono from "../../assets/figma/caja-camara.svg";

import styles from "./MapaScreen.module.css";

type MapaScreenProps = {
  active: TabId;
  onTabChange: (tab: TabId) => void;
  onAbrirToma: (toma: TomaGuardada) => void;
  onAbrirCompartida: (toma: TomaCompartida) => void;
  /* Si llega desde "Lugares cerca de ti", el mapa abre directamente esa foto. */
  foco?: FocoMapa | null;
};

export type FuenteMapa = "mias" | "amigos";

/** Lugar al que va el mapa, con la pestaña donde está su marca real. */
export type FocoMapa = { toma: TomaGuardada; fuente: FuenteMapa };

type MomentoEnMapa = {
  toma: TomaGuardada;
  foto: string;
  lat: number;
  lon: number;
  /* Cuando viene de un amigo, se guarda la publicación original. */
  compartida?: TomaCompartida;
  nombre?: string;
  avatarUrl?: string | null;
};

type Posicion = { lat: number; lon: number };

/* Teselas publicas de OpenStreetMap. No es el PNG estatico de Figma. */
const TESLAS = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const CREDITO =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

/* Forma de la burbuja del marcador, copiada del SVG de Figma (80 x 84.8874). */
const FORMA_BURBUJA =
  "M80 40C80 62.0914 48.6884 84.8874 40 84.8874C30.5516 84.8874 0 62.0914 0 40C0 17.9086 17.9086 0 40 0C62.0914 0 80 17.9086 80 40Z";

/*
 * Filtro de color del mapa: convierte el fondo claro de OpenStreetMap en
 * burdeos (como el PNG de Figma) y las letras oscuras en blancas. Es una
 * matriz de color, no un modo de mezcla, para que funcione siempre igual.
 */
const MATRIZ_BURDEOS = [
  -0.1704, -0.5732, -0.0579, 0, 1.1103,
  -0.2046, -0.6882, -0.0695, 0, 1.0925,
  -0.1819, -0.6118, -0.0618, 0, 1.0711,
  0, 0, 0, 1, 0,
].join(" ");

/* Cada burbuja necesita una mascara unica dentro del documento SVG. */
let contadorMascaras = 0;

/* El EXIF puede venir como objeto o como texto JSON, y sus campos a veces traen
 * el valor dentro de "description" (formato de la libreria de camara). */
function textoExif(valor: unknown): string {
  if (typeof valor === "string") return valor.trim();
  if (typeof valor === "number" && Number.isFinite(valor)) return String(valor);
  if (Array.isArray(valor)) return valor.map(textoExif).filter(Boolean).join(" ");
  if (valor && typeof valor === "object" && "description" in valor) {
    return textoExif((valor as { description: unknown }).description);
  }
  return "";
}

/* Mide el nombre con la misma fuente de la ficha para decidir si cabe. */
function cabeEnNombre(texto: string, ancho: number): boolean {
  const lienzo = document.createElement("canvas");
  const contexto = lienzo.getContext("2d");
  if (!contexto) return texto.length <= 12;
  contexto.font = '600 11px "Inter", system-ui, sans-serif';
  return contexto.measureText(texto).width <= ancho;
}

/*
 * Dispositivo real de la foto. Si el EXIF trae fabricante/modelo se muestra tal
 * cual; si no hay dato, se dice "Móvil" porque la foto se hizo con la cámara
 * del teléfono. Nunca se inventa un modelo.
 */
function dispositivoDe(toma: TomaGuardada): string {
  let dato: unknown = toma.exif;
  if (typeof dato === "string") {
    try {
      dato = JSON.parse(dato);
    } catch {
      dato = null;
    }
  }
  if (!dato || typeof dato !== "object") return "Móvil";

  const exif = dato as { Make?: unknown; Model?: unknown };
  const modelo = [textoExif(exif.Make), textoExif(exif.Model)].filter(Boolean).join(" ");
  return modelo || "Móvil";
}

/* La ficha del mapa espera una TomaGuardada; la compartida se adapta sin tocarla. */
export function compartidaAToma(toma: TomaCompartida): TomaGuardada {
  return {
    id: toma.id,
    archivo: toma.url,
    reflexion: toma.reflexion,
    compartir: true,
    fecha: toma.fecha,
    ...(toma.lugar ? { lugar: toma.lugar } : {}),
    ...(typeof toma.lat === "number" ? { lat: toma.lat } : {}),
    ...(typeof toma.lon === "number" ? { lon: toma.lon } : {}),
    ...(toma.resolucion ? { resolucion: toma.resolucion } : {}),
    ...(toma.formato ? { formato: toma.formato } : {}),
    ...(toma.exif ? { exif: toma.exif } : {}),
  };
}

/*
 * Componente "etiqueta mapa amigos" de Figma: solo la burbuja con la foto.
 * El texto suelto que llevaba debajo se quita: con dos burbujas cerca se
 * chocaban y no se leía bien. El lugar sigue disponible en la ficha al tocarla.
 */
function burbujaDe(momento: MomentoEnMapa): HTMLElement {
  const conjunto = document.createElement("div");
  conjunto.className = "conjunto";

  const burbuja = document.createElement("div");
  burbuja.className = "burbuja";

  const idMascara = `cenit-burbuja-${++contadorMascaras}`;
  const svg = document.createElement("div");
  svg.innerHTML = `
    <svg viewBox="0 0 80 84.8874" fill="none" aria-hidden="true">
      <path d="${FORMA_BURBUJA}" fill="white" fill-opacity="0.22" />
      <mask id="${idMascara}" fill="white">
        <path d="${FORMA_BURBUJA}" />
      </mask>
      <path d="${FORMA_BURBUJA}" stroke="white" stroke-width="4" mask="url(#${idMascara})" />
    </svg>
  `;
  while (svg.firstElementChild) burbuja.appendChild(svg.firstElementChild);

  const foto = document.createElement("img");
  foto.src = momento.foto;
  foto.alt = "";
  burbuja.appendChild(foto);
  conjunto.appendChild(burbuja);

  return conjunto;
}

/*
 * Ficha del mapa = componente "Caja datos perfil" (51:2964) de Figma.
 * La foto abre el momento completo y la "x" cierra la ficha, como en el diseño.
 */
function popupDe(
  momento: MomentoEnMapa,
  abrir: () => void,
  cerrar: () => void,
): HTMLElement {
  const caja = document.createElement("div");
  caja.className = "ficha";
  /* Toda la tarjeta abre el momento; la "x" tiene su propia acción. */
  caja.setAttribute("role", "button");
  caja.setAttribute("tabindex", "0");
  caja.setAttribute("aria-label", "Ver momento completo");
  caja.addEventListener("click", (evento) => {
    evento.stopPropagation();
    abrir();
  });
  caja.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      evento.stopPropagation();
      abrir();
    }
  });

  const fotoCaja = document.createElement("div");
  fotoCaja.className = "fichaFoto";
  const foto = document.createElement("img");
  foto.src = momento.foto;
  foto.alt = "";
  fotoCaja.appendChild(foto);
  caja.appendChild(fotoCaja);

  const datos = document.createElement("div");
  datos.className = "fichaDatos";

  const perfil = document.createElement("div");
  perfil.className = "fichaPerfil";
  const avatar = document.createElement("span");
  avatar.className = "fichaAvatar";
  const siglas = document.createElement("span");
  siglas.className = "fichaSiglas";
  const nombre = document.createElement("span");
  nombre.className = "fichaNombre";
  perfil.append(avatar, siglas, nombre);
  datos.appendChild(perfil);

  const lugar = document.createElement("div");
  lugar.className = "fichaLugar";
  lugar.textContent = momento.toma.lugar?.trim() || "Sin ubicación";
  datos.appendChild(lugar);

  const dispositivo = document.createElement("div");
  dispositivo.className = "fichaDispositivo";
  const icono = document.createElement("img");
  icono.src = camaraIcono;
  icono.alt = "";
  const textoDispositivo = document.createElement("span");
  textoDispositivo.textContent = dispositivoDe(momento.toma);
  dispositivo.append(icono, textoDispositivo);
  datos.appendChild(dispositivo);

  caja.appendChild(datos);

  const cerrarBoton = document.createElement("button");
  cerrarBoton.type = "button";
  cerrarBoton.className = "fichaCerrar";
  cerrarBoton.textContent = "x";
  cerrarBoton.setAttribute("aria-label", "Cerrar ficha");
  cerrarBoton.addEventListener("click", (evento) => {
    evento.stopPropagation();
    cerrar();
  });
  caja.appendChild(cerrarBoton);

  const ponerAvatar = (url: string | null) => {
    avatar.replaceChildren();
    if (url) {
      const imagen = document.createElement("img");
      imagen.src = url;
      imagen.alt = "";
      avatar.appendChild(imagen);
      siglas.hidden = true;
    } else {
      siglas.hidden = false;
    }
  };

  if (momento.compartida) {
    /* La ficha de un amigo muestra su nombre y su foto reales. */
    const elegido = momento.nombre?.trim() || "—";
    const primero = elegido.split(/\s+/)[0] || elegido;
    nombre.textContent = elegido;
    siglas.textContent = inicialesDe(elegido);
    const ajustar = () => {
      if (!nombre.isConnected) return;
      if (nombre.scrollWidth > nombre.clientWidth && primero) nombre.textContent = primero;
    };
    if (primero && !cabeEnNombre(elegido, 71)) nombre.textContent = primero;
    requestAnimationFrame(ajustar);
    void document.fonts.ready.then(ajustar);
    ponerAvatar(momento.avatarUrl ?? null);
  } else {
    const aplicarUsuario = (usuario: Usuario, apodo: string) => {
      const elegido = apodo.trim() || nombreCompleto(usuario);
      const primero = apodo.trim() || usuario.nombre.trim();
      nombre.textContent = elegido;
      siglas.textContent = inicialesDe(elegido);

      /* Si el nombre no cabe, se muestra sólo la primera parte. */
      const ajustar = () => {
        if (!nombre.isConnected) return;
        if (nombre.scrollWidth > nombre.clientWidth && primero) {
          nombre.textContent = primero;
        }
      };
      if (primero && !cabeEnNombre(elegido, 71)) {
        nombre.textContent = primero;
      }
      requestAnimationFrame(ajustar);
      void document.fonts.ready.then(ajustar);
    };

    const usuario = usuarioEnCache();
    if (usuario) {
      aplicarUsuario(usuario, apodoEnCache());
    } else {
      /* Si todavía no se leyó el perfil, se rellena en cuanto esté disponible. */
      nombre.textContent = "—";
      siglas.textContent = "—";
      void Promise.all([obtenerUsuario(), leerApodo()])
        .then(([cargado, apodoLeido]) => {
          if (nombre.isConnected) aplicarUsuario(cargado, apodoLeido);
        })
        .catch((error) => console.warn("[CENIT] usuario de la ficha no disponible:", error));
    }

    /* El círculo es la foto de perfil si existe; si no, las siglas. */
    const avatarGuardado = avatarEnCache();
    if (avatarGuardado === undefined) {
      void urlDeAvatar()
        .then((url) => {
          if (avatar.isConnected) ponerAvatar(url);
        })
        .catch((error) => console.warn("[CENIT] avatar de la ficha no disponible:", error));
    } else {
      ponerAvatar(avatarGuardado);
    }
  }

  return caja;
}

export function MapaScreen({
  active,
  onTabChange,
  onAbrirToma,
  onAbrirCompartida,
  foco,
}: MapaScreenProps): ReactNode {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const mapaRef = useRef<L.Map | null>(null);
  const capaRef = useRef<L.LayerGroup | null>(null);
  const momentosMiosRef = useRef<MomentoEnMapa[]>([]);
  const momentosAmigosRef = useRef<MomentoEnMapa[]>([]);
  const posicionRef = useRef<Posicion | null>(null);
  const popupsRef = useRef<Map<string, L.Marker>>(new Map());
  const focoInicial = foco ?? null;
  const focoRef = useRef<FocoMapa | null>(focoInicial);
  const abrirRef = useRef(onAbrirToma);
  const abrirCompartidaRef = useRef(onAbrirCompartida);
  abrirRef.current = onAbrirToma;
  abrirCompartidaRef.current = onAbrirCompartida;

  const [fuente, setFuente] = useState<FuenteMapa>(focoInicial?.fuente ?? "mias");
  const fuenteRef = useRef<FuenteMapa>(focoInicial?.fuente ?? "mias");
  const primeraFuente = useRef(true);
  const [estado, setEstado] = useState<"ubicando" | "con" | "sin">("ubicando");
  const [nombreLugar, setNombreLugar] = useState("");
  const [totalMios, setTotalMios] = useState(0);
  const [totalAmigos, setTotalAmigos] = useState(0);

  useEffect(() => {
    focoRef.current = foco ?? null;
  }, [foco]);

  const momentosVisibles = useCallback(
    () => (fuenteRef.current === "mias" ? momentosMiosRef.current : momentosAmigosRef.current),
    [],
  );

  const pintar = useCallback(() => {
    const mapa = mapaRef.current;
    const capa = capaRef.current;
    if (!mapa || !capa) return;

    capa.clearLayers();
    popupsRef.current.clear();

    for (const momento of momentosVisibles()) {
      const icono = L.divIcon({
        className: "marcador-cenit",
        html: burbujaDe(momento),
        iconSize: [80, 85],
        iconAnchor: [40, 85],
        popupAnchor: [0, -78],
      });
      const marcador = L.marker([momento.lat, momento.lon], {
        icon: icono,
        title: momento.toma.lugar ?? "Momento",
      });
      marcador.bindPopup(
        popupDe(
          momento,
          () => {
            if (momento.compartida && abrirCompartidaRef.current) {
              abrirCompartidaRef.current(momento.compartida);
            } else {
              abrirRef.current(momento.toma);
            }
          },
          () => mapaRef.current?.closePopup(),
        ),
        {
          className: "popup-cenit",
          closeButton: false,
          maxWidth: 235,
          minWidth: 235,
          /* Deja espacio arriba para el estado y abajo para el menú. */
          autoPanPaddingTopLeft: [16, 128],
          autoPanPaddingBottomRight: [16, 160],
        },
      );
      capa.addLayer(marcador);
      popupsRef.current.set(momento.toma.id, marcador);
    }
  }, [momentosVisibles]);

  const ajustarVista = useCallback(() => {
    const mapa = mapaRef.current;
    if (!mapa) return;

    /* Al venir de un lugar concreto, se abre su foto sin buscarla. */
    const foco = focoRef.current;
    if (
      foco &&
      typeof foco.toma.lat === "number" &&
      typeof foco.toma.lon === "number"
    ) {
      mapa.setView([foco.toma.lat, foco.toma.lon], 16, { animate: false });
      popupsRef.current.get(foco.toma.id)?.openPopup();
      return;
    }

    const puntos: L.LatLngTuple[] = [];
    if (posicionRef.current) {
      puntos.push([posicionRef.current.lat, posicionRef.current.lon]);
    }
    for (const momento of momentosVisibles()) {
      puntos.push([momento.lat, momento.lon]);
    }

    if (puntos.length === 0) {
      mapa.setView([0, 0], 2, { animate: false });
    } else if (puntos.length === 1) {
      mapa.setView(puntos[0], 16, { animate: false });
    } else {
      mapa.fitBounds(L.latLngBounds(puntos).pad(0.12), {
        paddingTopLeft: [32, 128],
        paddingBottomRight: [32, 150],
        maxZoom: 16,
        animate: false,
      });
    }
  }, [momentosVisibles]);

  /* Un lugar de la Home o de Amigos llega con su pestaña: la seleccionamos y
   * centramos el mapa en esa marca real. */
  useEffect(() => {
    focoRef.current = foco ?? null;
    if (foco) {
      fuenteRef.current = foco.fuente;
      setFuente(foco.fuente);
    }
    pintar();
    ajustarVista();
  }, [foco, pintar, ajustarVista]);

  /* El mapa se crea una sola vez; las fotos y la ubicacion se pintan despues. */
  useEffect(() => {
    const nodo = contenedorRef.current;
    if (!nodo) return;

    const mapa = L.map(nodo, {
      zoomControl: false,
      attributionControl: true,
      preferCanvas: false,
    });
    mapaRef.current = mapa;

    L.tileLayer(TESLAS, {
      maxZoom: 19,
      attribution: CREDITO,
    }).addTo(mapa);

    capaRef.current = L.layerGroup().addTo(mapa);
    mapa.setView([0, 0], 2, { animate: false });
    pintar();

    const alRedimensionar = () => mapa.invalidateSize();
    window.addEventListener("resize", alRedimensionar);
    const fotograma = requestAnimationFrame(alRedimensionar);

    return () => {
      cancelAnimationFrame(fotograma);
      window.removeEventListener("resize", alRedimensionar);
      mapa.remove();
      mapaRef.current = null;
      capaRef.current = null;
    };
  }, [pintar]);

  /* Mis momentos: solo fotos hechas con la cámara y con coordenadas reales.
   * Las copias guardadas de amigos no cuentan como fotos tuyas en el mapa. */
  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const tomas = await obtenerTomas();
        const conCoordenadas = tomas.filter(
          (toma) =>
            !toma.origenCompartidaId &&
            typeof toma.lat === "number" &&
            typeof toma.lon === "number",
        );
        const cargados = await Promise.all(
          conCoordenadas.map(async (toma) => {
            try {
              return {
                toma,
                foto: await urlDeToma(toma.archivo),
                lat: toma.lat as number,
                lon: toma.lon as number,
              };
            } catch (error) {
              console.warn("[CENIT] foto del mapa no disponible:", toma.id, error);
              return null;
            }
          }),
        );
        if (!vivo) return;
        momentosMiosRef.current = cargados.filter(
          (momento): momento is MomentoEnMapa => momento !== null,
        );
        setTotalMios(momentosMiosRef.current.length);
        pintar();
        ajustarVista();
      } catch (error) {
        console.warn("[CENIT] momentos del mapa no disponibles:", error);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [pintar, ajustarVista]);

  /* Ubicaciones de amigos: solo fotos que ellos han marcado como compartidas. */
  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const amigos = await obtenerAmigos();
        const grupos = await Promise.all(amigos.map((amigo) => tomasCompartidasDe(amigo)));
        const cargados: MomentoEnMapa[] = grupos
          .flat()
          .filter(
            (toma) =>
              typeof toma.lat === "number" &&
              typeof toma.lon === "number" &&
              Boolean(toma.url),
          )
          .map((toma) => ({
            id: toma.id,
            toma: compartidaAToma(toma),
            compartida: toma,
            foto: toma.url,
            lat: toma.lat as number,
            lon: toma.lon as number,
            nombre: toma.autor,
            avatarUrl: toma.autorFotoUrl,
          }));
        if (!vivo) return;
        momentosAmigosRef.current = cargados;
        setTotalAmigos(cargados.length);
        if (fuenteRef.current === "amigos") {
          pintar();
          ajustarVista();
        }
      } catch (error) {
        console.warn("[CENIT] ubicaciones de amigos no disponibles:", error);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [pintar, ajustarVista]);

  /* Pedimos la ubicacion real; si no hay permiso, lo decimos sin inventar nada. */
  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const actual = await Geolocation.checkPermissions();
        const permiso =
          actual.location === "granted"
            ? actual
            : await Geolocation.requestPermissions({ permissions: ["location"] });

        if (permiso.location !== "granted") {
          if (vivo) setEstado("sin");
          return;
        }

        const posicion = await Geolocation.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 12_000,
          maximumAge: 600_000,
        });
        if (!vivo) return;

        posicionRef.current = {
          lat: posicion.coords.latitude,
          lon: posicion.coords.longitude,
        };
        setEstado("con");
        setNombreLugar("Tu ubicación");
        pintar();
        ajustarVista();

        try {
          const lugar = await lugarDe(posicionRef.current.lat, posicionRef.current.lon);
          if (vivo && lugar.nombre) setNombreLugar(lugar.nombre);
        } catch (error) {
          console.warn("[CENIT] nombre del lugar del mapa no disponible:", error);
        }
      } catch (error) {
        console.warn("[CENIT] ubicación del mapa no disponible:", error);
        if (vivo) setEstado("sin");
      }
    })();
    return () => {
      vivo = false;
    };
  }, [pintar, ajustarVista]);

  const seleccionarFuente = useCallback((siguiente: FuenteMapa) => {
    /* Si la persona elige otra pestaña, el lugar anterior deja de tener foco. */
    focoRef.current = null;
    setFuente(siguiente);
  }, []);

  /* Al cambiar de pestaña se repinta y se ajusta la vista a esa selección. */
  useEffect(() => {
    fuenteRef.current = fuente;
    if (primeraFuente.current) {
      primeraFuente.current = false;
      return;
    }
    pintar();
    ajustarVista();
  }, [fuente, pintar, ajustarVista]);

  const textoEstado =
    estado === "ubicando" ? "Ubicando…" : estado === "sin" ? "Sin ubicación" : nombreLugar;
  const totalVisible = fuente === "mias" ? totalMios : totalAmigos;

  return (
    <main className={styles.screen}>
      <svg className={styles.filtro} aria-hidden="true">
        <defs>
          <filter id="cenit-burdeos" colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values={MATRIZ_BURDEOS} />
          </filter>
        </defs>
      </svg>
      <div
        className={styles.mapa}
        ref={contenedorRef}
        aria-label={fuente === "mias" ? "Mapa de tus momentos" : "Mapa de momentos de tus amigos"}
      />

      <div className={styles.pestanas} role="group" aria-label="Qué momentos mostrar">
        <button
          type="button"
          className={`${styles.pestana} ${fuente === "mias" ? styles.pestanaActiva : ""}`}
          onClick={() => seleccionarFuente("mias")}
          aria-pressed={fuente === "mias"}
        >
          Mis fotos
        </button>
        <button
          type="button"
          className={`${styles.pestana} ${fuente === "amigos" ? styles.pestanaActiva : ""}`}
          onClick={() => seleccionarFuente("amigos")}
          aria-pressed={fuente === "amigos"}
        >
          Amigos
        </button>
      </div>

      <div className={styles.estado} aria-live="polite">
        <span className={`${styles.estadoPunto} ${estado === "sin" ? styles.estadoSinPunto : ""}`} />
        <span className={styles.estadoTexto}>{textoEstado}</span>
        {totalVisible > 0 && (
          <span className={styles.estadoTotal}>
            {totalVisible} {totalVisible === 1 ? "momento" : "momentos"}
          </span>
        )}
      </div>

      <div className={styles.navWrapper}>
        <BottomNav active={active} onChange={onTabChange} />
      </div>
    </main>
  );
}
