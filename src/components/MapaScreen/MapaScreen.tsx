import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import * as L from "leaflet";

import "leaflet/dist/leaflet.css";

import { BottomNav, type TabId } from "../BottomNav/BottomNav";
import { obtenerGuiaSol } from "../../services/sol";
import { obtenerTomas, urlDeToma, type TomaGuardada } from "../../services/guardado";
import { permisoUbicacion } from "../../services/ubicacion";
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
  obtenerEstadoNotificacionesSociales,
  tomasCompartidasDe,
  type TomaCompartida,
} from "../../services/amigos";

import camaraIcono from "../../assets/figma/caja-camara.svg";
import mapaSol from "../../assets/figma/mapa-sol.svg";
import mapaSolActivo from "../../assets/figma/mapa-sol-activo.svg";
import mapaUbicacion from "../../assets/figma/mapa-ubicacion.svg";
import mapaUbicacionActiva from "../../assets/figma/mapa-ubicacion-activa.svg";
import mapaUbicacionSin from "../../assets/figma/mapa-ubicacion-sin.svg";

import styles from "./MapaScreen.module.css";

type MapaScreenProps = {
  active: TabId;
  datosVersion: number;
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

/*
 * Medidas de la guía del sol, en píxeles sobre el mapa. El rayo nace junto al
 * centro y llega hasta el borde: sin iconos encima, ocupa toda la pantalla.
 */
const INICIO_RAYO = 14;
const MARGEN_BORDE = 3;
/* Largo mínimo para que el rayo se vea aunque la pantalla sea muy estrecha. */
const LARGO_MINIMO = INICIO_RAYO + 48;

/*
 * Colores de cielo para los rayos y los iconos. El amanecer es dorado suave y
 * el sol amarillo limón, para que se distingan bien; todos superan el 3:1 de
 * AA (elementos gráficos) sobre los azules de la app (#212151 / #1a1a40):
 * amanecer 10:1, atardecer 7:1, sol 13:1, sombra 8:1 y noche 4,3:1.
 * La noche es un azul más oscuro, cercano al azul de la app, pero sigue siendo
 * legible sobre el burdeos del mapa (#5b3044: 3,1:1).
 */
const COLOR_AMANECER = "#ffc6a1";
const COLOR_SOL = "#fff27a";
const COLOR_ATARDECER = "#ff9070";
const COLOR_SOMBRA = "#c3bce0";
const COLOR_NOCHE = "#7285d4";

type RayoSol = {
  acimut: number;
  color: string;
  discontinuo?: boolean;
};

/*
 * Icono de la barra: el mismo sol de amanecer de la Home, en línea para
 * pintarlo con el color de su rayo. El amanecer lleva una flecha hacia
 * arriba y el atardecer la misma flecha hacia abajo.
 */
function IconoBarra({
  tipo,
  color,
}: {
  tipo: "amanecer" | "atardecer";
  color: string;
}) {
  const alto = 34;
  return (
    <svg
      viewBox="0 -9 28 36"
      width={(28 / 36) * alto}
      height={alto}
      aria-hidden="true"
      style={{ color }}
    >
      <path
        d={
          tipo === "amanecer"
            ? "M14 -3.4V-7.6M11.9 -5.5 14 -7.7 16.1 -5.5"
            : "M14 -7.6V-3.4M11.9 -5.5 14 -3.3 16.1 -5.5"
        }
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21.5833 13.5C21.5833 9.46125 18.1883 6.1875 14 6.1875C9.81167 6.1875 6.41667 9.46125 6.41667 13.5" />
        <path
          d="M5.82166 5.61374L5.66998 5.46748M22.1783 5.61374L22.33 5.46748M14 2.33998V2.25M2.42669 13.5H2.33333M25.6667 13.5H25.5733"
          strokeWidth="2"
        />
        <path d="M4.66667 16.875H23.3333" />
        <path d="M7 20.25H21" />
        <path d="M10.5 23.625H17.5" />
      </g>
    </svg>
  );
}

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
const MATRIZ_BURDEOS_NUMEROS = [
  -0.1704, -0.5732, -0.0579, 0, 1.1103,
  -0.2046, -0.6882, -0.0695, 0, 1.0925,
  -0.1819, -0.6118, -0.0618, 0, 1.0711,
  0, 0, 0, 1, 0,
];
const MATRIZ_BURDEOS = MATRIZ_BURDEOS_NUMEROS.join(" ");

/*
 * La misma matriz del filtro SVG, aplicada píxel a píxel. Safari/iPad no
 * pinta `contexto.filter` con un filtro SVG y el mapa salía con los colores
 * normales; así el burdeos se ve igual en la web.
 */
function pintarBurdeos(contexto: CanvasRenderingContext2D, ancho: number, alto: number): void {
  const imagen = contexto.getImageData(0, 0, ancho, alto);
  const datos = imagen.data;
  const m = MATRIZ_BURDEOS_NUMEROS;
  for (let i = 0; i < datos.length; i += 4) {
    const r = datos[i] / 255;
    const g = datos[i + 1] / 255;
    const b = datos[i + 2] / 255;
    const a = datos[i + 3] / 255;
    datos[i] = Math.min(
      255,
      Math.max(0, (m[0] * r + m[1] * g + m[2] * b + m[3] * a + m[4]) * 255),
    );
    datos[i + 1] = Math.min(
      255,
      Math.max(0, (m[5] * r + m[6] * g + m[7] * b + m[8] * a + m[9]) * 255),
    );
    datos[i + 2] = Math.min(
      255,
      Math.max(0, (m[10] * r + m[11] * g + m[12] * b + m[13] * a + m[14]) * 255),
    );
  }
  contexto.putImageData(imagen, 0, 0);
}

/*
 * Teselas con el burdeos ya guardado en la propia imagen.
 * El filtro se aplica una sola vez, al cargar cada tesela, sobre un canvas.
 * Al mover el mapa el móvil sólo mueve imágenes ya coloreadas: no recalcula
 * ningún filtro en cada fotograma, que era lo que hacía parpadear el mapa.
 */
class CapaBurdeos extends L.TileLayer {
  override createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
    const lienzo = document.createElement("canvas");
    const tamano = this.getTileSize();
    lienzo.width = tamano.x;
    lienzo.height = tamano.y;

    /* En el móvil el lienzo aplica el filtro SVG de serie. En el navegador
     * (sobre todo Safari/iPad) se colorea la tesela píxel a píxel. */
    const conFiltroSvg = Capacitor.isNativePlatform();

    const imagen = new Image();
    imagen.decoding = "async";
    /* Para poder leer los píxeles en la web la tesela debe venir con CORS.
     * OpenStreetMap lo permite; si fallara, se vería igual sin el burdeos. */
    if (!conFiltroSvg) imagen.crossOrigin = "anonymous";
    imagen.onload = () => {
      const contexto = lienzo.getContext("2d");
      if (!contexto) {
        done(new Error("Sin contexto de lienzo"), lienzo);
        return;
      }
      if (conFiltroSvg) {
        contexto.filter = "url(#cenit-burdeos)";
        contexto.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
      } else {
        contexto.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
        try {
          pintarBurdeos(contexto, lienzo.width, lienzo.height);
        } catch (error) {
          console.warn("[CENIT] no se pudo colorear la tesela del mapa:", error);
        }
      }
      done(undefined, lienzo);
    };
    imagen.onerror = () => done(new Error("No se pudo cargar la tesela"), lienzo);
    imagen.src = this.getTileUrl(coords);
    return lienzo;
  }
}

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
  datosVersion,
  onTabChange,
  onAbrirToma,
  onAbrirCompartida,
  foco,
}: MapaScreenProps): ReactNode {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const mapaRef = useRef<L.Map | null>(null);
  const capaRef = useRef<L.LayerGroup | null>(null);
  const guiaGrupoRef = useRef<SVGGElement | null>(null);
  const guiaLineasRef = useRef<Array<SVGLineElement | null>>([]);
  const guiaHalosRef = useRef<Array<SVGLineElement | null>>([]);
  const guiaPuntoRef = useRef<SVGCircleElement | null>(null);
  const guiaHaloPuntoRef = useRef<SVGCircleElement | null>(null);
  const ubicacionCapaRef = useRef<L.LayerGroup | null>(null);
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
  const [posicion, setPosicion] = useState<Posicion | null>(null);
  /* Estado real del último intento: buscando, ubicado o sin permiso/error. */
  const [estadoUbicacion, setEstadoUbicacion] = useState<"buscando" | "ubicado" | "sin">(
    "buscando",
  );
  /* El mapa está centrado sobre la posición real: el icono va activo. */
  const [enUbicacion, setEnUbicacion] = useState(false);
  const ubicacionEnCurso = useRef(false);
  const [guiaSolAbierta, setGuiaSolAbierta] = useState(false);
  /* Amanecer y atardecer de hoy en el centro: extremos de la barra. */
  const [rangoDia, setRangoDia] = useState<{ amanecer: number; atardecer: number } | null>(
    null,
  );
  const [ahoraReal, setAhoraReal] = useState(() => new Date());
  /* null = sigue la hora real; un número = hora elegida en la barra. */
  const [minutoElegido, setMinutoElegido] = useState<number | null>(null);
  const [amigosConNovedad, setAmigosConNovedad] = useState(false);
  useEffect(() => {
    void obtenerEstadoNotificacionesSociales()
      .then((e) => setAmigosConNovedad(e.totalNovedadesMenu > 0))
      .catch(() => undefined);
  }, []);
  const guiaAbiertaRef = useRef(false);
  guiaAbiertaRef.current = guiaSolAbierta;

  useEffect(() => {
    focoRef.current = foco ?? null;
  }, [foco]);

  /* La guía usa la hora real y avanza sola al cambiar cada minuto del reloj. */
  useEffect(() => {
    if (!guiaSolAbierta) return;
    let intervalo = 0;
    const alMinuto = () => setAhoraReal(new Date());
    const ahora = new Date();
    const espera = (60 - ahora.getSeconds()) * 1000 - ahora.getMilliseconds();
    const inicial = window.setTimeout(() => {
      alMinuto();
      intervalo = window.setInterval(alMinuto, 60_000);
    }, espera);
    return () => {
      window.clearTimeout(inicial);
      if (intervalo) window.clearInterval(intervalo);
    };
  }, [guiaSolAbierta]);

  const minutoActual = ahoraReal.getHours() * 60 + ahoraReal.getMinutes();
  /* La barra va de amanecer a atardecer; la hora se queda dentro de ese tramo. */
  const inicioDia = rangoDia?.amanecer ?? 0;
  const finDia = rangoDia ? Math.max(rangoDia.atardecer, rangoDia.amanecer) : 1439;
  const minutoMostrado = Math.min(Math.max(minutoElegido ?? minutoActual, inicioDia), finDia);

  /* Hora elegida sobre el día civil de hoy, con la zona horaria del móvil. */
  const fechaGuia = useMemo(
    () =>
      new Date(
        ahoraReal.getFullYear(),
        ahoraReal.getMonth(),
        ahoraReal.getDate(),
        Math.floor(minutoMostrado / 60),
        minutoMostrado % 60,
        0,
        0,
      ),
    [ahoraReal, minutoMostrado],
  );

  /*
   * La guía vive en el centro del mapa, no en una ubicación fija: al mover el
   * mapa se recalcula el sol con la geografía que queda en el centro.
   */
  const fechaGuiaRef = useRef(fechaGuia);
  fechaGuiaRef.current = fechaGuia;

  /* Lee el amanecer y el atardecer reales del centro del mapa. */
  const medirDia = useCallback(() => {
    if (!guiaAbiertaRef.current) return;
    const mapa = mapaRef.current;
    if (!mapa || !posicionRef.current) {
      setRangoDia(null);
      return;
    }
    const centroMapa = mapa.getCenter();
    const datos = obtenerGuiaSol(centroMapa.lat, centroMapa.lng, new Date());
    if (datos.amanecerMinuto === null || datos.atardecerMinuto === null) {
      setRangoDia(null);
      return;
    }
    setRangoDia({ amanecer: datos.amanecerMinuto, atardecer: datos.atardecerMinuto });
  }, []);

  /* La barra se mide al abrir la guía y al parar de mover el mapa. */
  useEffect(() => {
    medirDia();
  }, [guiaSolAbierta, posicion, medirDia]);

  /*
   * La guía se dibuja en un SVG fijo sobre el mapa, en coordenadas de pantalla.
   * Como el norte siempre está arriba, cada acimut es un ángulo de pantalla:
   * no hay que reproyectar capas ni recrear nada al arrastrar, así no parpadea.
   * Los rayos salen del centro visible y llegan casi hasta el borde.
   */
  const actualizarGuia = useCallback(() => {
    const mapa = mapaRef.current;
    const grupo = guiaGrupoRef.current;
    if (!mapa || !grupo) return;

    /* Sin ubicación real no se dibuja nada. */
    if (!guiaAbiertaRef.current || !posicionRef.current) {
      grupo.style.display = "none";
      return;
    }
    grupo.style.display = "";

    const centroMapa = mapa.getCenter();
    const datos = obtenerGuiaSol(centroMapa.lat, centroMapa.lng, fechaGuiaRef.current);

    const tamano = mapa.getSize();
    const centro = { x: tamano.x / 2, y: tamano.y / 2 };

    /* Distancia desde el centro hasta el borde visible en cada dirección. */
    const bordeEn = (acimut: number) => {
      const radianes = (acimut * Math.PI) / 180;
      const dx = Math.sin(radianes);
      const dy = -Math.cos(radianes);
      const limiteX =
        dx > 0.0001
          ? (tamano.x - MARGEN_BORDE - centro.x) / dx
          : dx < -0.0001
            ? (MARGEN_BORDE - centro.x) / dx
            : Number.POSITIVE_INFINITY;
      const limiteY =
        dy > 0.0001
          ? (tamano.y - MARGEN_BORDE - centro.y) / dy
          : dy < -0.0001
            ? (MARGEN_BORDE - centro.y) / dy
            : Number.POSITIVE_INFINITY;
      return Math.min(limiteX, limiteY);
    };

    /* Cuatro direcciones reales; de noche sólo quedan amanecer y atardecer. */
    const rayos: RayoSol[] = [];
    if (datos.amanecerAcimut !== null) {
      rayos.push({ acimut: datos.amanecerAcimut, color: COLOR_AMANECER });
    }
    if (datos.sol) {
      rayos.push({ acimut: datos.sol.acimutGrados, color: COLOR_SOL });
    }
    if (datos.atardecerAcimut !== null) {
      /* De noche la línea del oeste se vuelve azul para señalarlo. */
      rayos.push({
        acimut: datos.atardecerAcimut,
        color: datos.esDeNoche ? COLOR_NOCHE : COLOR_ATARDECER,
      });
    }
    if (datos.sombraAcimut !== null) {
      rayos.push({
        acimut: datos.sombraAcimut,
        color: COLOR_SOMBRA,
        discontinuo: true,
      });
    }

    const haloPunto = guiaHaloPuntoRef.current;
    const punto = guiaPuntoRef.current;
    if (haloPunto) {
      haloPunto.setAttribute("cx", String(centro.x));
      haloPunto.setAttribute("cy", String(centro.y));
    }
    if (punto) {
      punto.setAttribute("cx", String(centro.x));
      punto.setAttribute("cy", String(centro.y));
    }

    for (let i = 0; i < 4; i += 1) {
      const halo = guiaHalosRef.current[i];
      const linea = guiaLineasRef.current[i];
      if (!halo || !linea) continue;
      const rayo = rayos[i];
      if (!rayo) {
        halo.style.display = "none";
        linea.style.display = "none";
        continue;
      }
      halo.style.display = "";
      linea.style.display = "";

      const radianes = (rayo.acimut * Math.PI) / 180;
      const dx = Math.sin(radianes);
      const dy = -Math.cos(radianes);
      const alcance = Math.max(LARGO_MINIMO, bordeEn(rayo.acimut));
      const x1 = centro.x + dx * INICIO_RAYO;
      const y1 = centro.y + dy * INICIO_RAYO;
      const x2 = centro.x + dx * alcance;
      const y2 = centro.y + dy * alcance;

      for (const nodo of [halo, linea]) {
        nodo.setAttribute("x1", String(x1));
        nodo.setAttribute("y1", String(y1));
        nodo.setAttribute("x2", String(x2));
        nodo.setAttribute("y2", String(y2));
      }
      linea.setAttribute("stroke", rayo.color);
      linea.setAttribute("stroke-dasharray", rayo.discontinuo ? "5 6" : "");
    }
  }, []);

  /* La guía se actualiza al abrirla, al cambiar de hora y al llegar la ubicación. */
  useEffect(() => {
    actualizarGuia();
  }, [actualizarGuia, fechaGuia, guiaSolAbierta, posicion]);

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
          /* Deja espacio arriba para los controles y abajo para el menú. */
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
      /*
       * Sin fundido al aparecer cada tesela: el fundido hacía que el mapa
       * parpadeara al arrastrar, porque cada tesela nueva entraba con opacidad.
       */
      fadeAnimation: false,
      /*
       * La Tierra es redonda: al pasar el borde este u oeste se salta a la
       * copia siguiente del mundo, así se puede girar sin fin y sin cortes.
       */
      worldCopyJump: true,
      /* Arriba y abajo no se puede salir del mundo ni dejar huecos. */
      maxBoundsViscosity: 1,
    });
    mapaRef.current = mapa;

    /*
     * Capa de apoyo con teselas de poca resolución ya cargadas. Al mover el
     * mapa se estira bajo la capa nítida: así no aparece el fondo burdeos
     * vacío mientras llegan las teselas nuevas.
     */
    new CapaBurdeos(TESLAS, {
      maxZoom: 19,
      /* Muy poca resolución: es sólo un respaldo bajo la capa nítida. */
      maxNativeZoom: 12,
      keepBuffer: 2,
      updateWhenIdle: false,
      updateWhenZooming: true,
      attribution: "",
    }).addTo(mapa);

    new CapaBurdeos(TESLAS, {
      maxZoom: 19,
      keepBuffer: 4,
      updateWhenIdle: false,
      updateWhenZooming: true,
      attribution: CREDITO,
    }).addTo(mapa);

    /*
     * El mundo tiene que cubrir siempre la pantalla: si se aleja más, el mapa
     * quedaría pequeño en el centro con bandas burdeos arriba y abajo, y los
     * nombres dejarían de leerse. El mínimo se recalcula con cada tamaño.
     */
    const mundo = L.latLngBounds([
      [-85.0511, -180],
      [85.0511, 180],
    ]);
    /*
     * Arriba y abajo el mapa tiene fin (los polos) y hay que frenarlo. A
     * izquierda y derecha no: se deja un margen muy ancho para que el arrastre
     * nunca tope y `worldCopyJump` haga el salto entre copias del mundo.
     */
    mapa.setMaxBounds(
      L.latLngBounds([
        [-85.0511, -18000],
        [85.0511, 18000],
      ]),
    );
    const ajustarLimites = () => {
      const tamano = mapa.getSize();
      if (!tamano.x || !tamano.y) return;
      /* Se recalcula desde cero para que también pueda bajar al girar. */
      mapa.setMinZoom(0);
      mapa.setMinZoom(mapa.getBoundsZoom(mundo, true));
    };
    ajustarLimites();
    mapa.on("resize", ajustarLimites);

    capaRef.current = L.layerGroup().addTo(mapa);
    ubicacionCapaRef.current = L.layerGroup().addTo(mapa);

    /*
     * El icono de ubicación está activo solo cuando el centro del mapa cae
     * sobre la posición real. El umbral crece al alejar el mapa para que siga
     * siendo útil: unos 30 px alrededor del punto.
     */
    const medirUbicacion = () => {
      const punto = posicionRef.current;
      if (!punto) {
        setEnUbicacion(false);
        return;
      }
      const centro = mapa.getCenter();
      const metrosPorPixel =
        (156543.03392 * Math.cos((centro.lat * Math.PI) / 180)) / 2 ** mapa.getZoom();
      const umbral = Math.min(5000, Math.max(60, metrosPorPixel * 30));
      setEnUbicacion(centro.distanceTo(L.latLng(punto.lat, punto.lon)) <= umbral);
    };

    /* Al mover, ampliar o redimensionar se recoloca la guía en el centro. */
    let pendiente = 0;
    const alRecalcular = () => {
      if (pendiente) return;
      pendiente = requestAnimationFrame(() => {
        pendiente = 0;
        actualizarGuia();
        medirUbicacion();
      });
    };
    mapa.on("move zoomend viewreset resize", alRecalcular);
    /* Los extremos de la barra se recalculan al parar de mover el mapa. */
    mapa.on("moveend", medirDia);

    /*
     * Si la inercia cruza el borde del mundo, el centro se vuelve a la copia
     * central sin que se note: así las fotos siguen visibles al otro lado.
     */
    mapa.on("moveend", () => {
      const centro = mapa.getCenter();
      if (Math.abs(centro.lng) <= 180) return;
      mapa.panTo(mapa.wrapLatLng(centro), { animate: false });
    });

    mapa.setView([0, 0], 2, { animate: false });
    pintar();
    actualizarGuia();

    const alRedimensionar = () => mapa.invalidateSize();
    window.addEventListener("resize", alRedimensionar);
    const fotograma = requestAnimationFrame(alRedimensionar);

    return () => {
      cancelAnimationFrame(fotograma);
      cancelAnimationFrame(pendiente);
      mapa.off("move zoomend viewreset resize", alRecalcular);
      mapa.off("moveend", medirDia);
      mapa.off("resize", ajustarLimites);
      window.removeEventListener("resize", alRedimensionar);
      mapa.remove();
      mapaRef.current = null;
      capaRef.current = null;
      ubicacionCapaRef.current = null;
    };
  }, [pintar, actualizarGuia, medirDia]);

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
        pintar();
        ajustarVista();
      } catch (error) {
        console.warn("[CENIT] momentos del mapa no disponibles:", error);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [pintar, ajustarVista, datosVersion]);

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
        if (!(await permisoUbicacion())) {
          if (vivo) setEstadoUbicacion("sin");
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
        setPosicion(posicionRef.current);
        setEstadoUbicacion("ubicado");
        pintar();
        ajustarVista();
        actualizarGuia();
      } catch (error) {
        if (vivo) setEstadoUbicacion("sin");
        console.warn("[CENIT] ubicación del mapa no disponible:", error);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [pintar, ajustarVista, actualizarGuia]);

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

  const horaTexto = `${String(Math.floor(minutoMostrado / 60)).padStart(2, "0")}:${String(
    minutoMostrado % 60,
  ).padStart(2, "0")}`;

  const volverAhora = () => {
    setMinutoElegido(null);
    setAhoraReal(new Date());
  };

  const alternarGuiaSol = () => {
    if (!guiaSolAbierta) {
      setAhoraReal(new Date());
      setMinutoElegido(null);
    }
    setGuiaSolAbierta((abierta) => !abierta);
  };

  /* El botón de ubicación pide la posición real y centra el mapa en ella. */
  const irAMiUbicacion = useCallback(async () => {
    const mapa = mapaRef.current;
    const capa = ubicacionCapaRef.current;
    if (!mapa || !capa || ubicacionEnCurso.current) return;
    ubicacionEnCurso.current = true;
    setEstadoUbicacion("buscando");
    try {
      if (!(await permisoUbicacion())) {
        setEstadoUbicacion("sin");
        return;
      }

      const actual = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 12_000,
        maximumAge: 60_000,
      });
      const punto: Posicion = {
        lat: actual.coords.latitude,
        lon: actual.coords.longitude,
      };
      posicionRef.current = punto;
      setPosicion(punto);
      setEstadoUbicacion("ubicado");

      capa.clearLayers();
      /* Punto blanco con halo suave: se lee bien sobre el burdeos del mapa. */
      L.circleMarker([punto.lat, punto.lon], {
        radius: 15,
        stroke: false,
        fillColor: "#ffffff",
        fillOpacity: 0.22,
        interactive: false,
      }).addTo(capa);
      L.circleMarker([punto.lat, punto.lon], {
        radius: 7,
        color: "rgba(30, 30, 75, 0.45)",
        weight: 2,
        fillColor: "#ffffff",
        fillOpacity: 1,
        interactive: false,
      }).addTo(capa);

      /* Más cerca para ver exactamente dónde estás (máximo real: 19). */
      mapa.flyTo([punto.lat, punto.lon], Math.max(mapa.getZoom(), 18), { duration: 0.55 });
      actualizarGuia();
      medirDia();
    } catch (error) {
      setEstadoUbicacion("sin");
      console.warn("[CENIT] no se pudo centrar en tu ubicación:", error);
    } finally {
      ubicacionEnCurso.current = false;
    }
  }, [actualizarGuia, medirDia]);

  const iconoUbicacionActual =
    estadoUbicacion === "sin"
      ? mapaUbicacionSin
      : enUbicacion && posicion
        ? mapaUbicacionActiva
        : mapaUbicacion;
  const etiquetaUbicacion =
    estadoUbicacion === "sin"
      ? "Sin ubicación. Toca para volver a intentarlo"
      : enUbicacion && posicion
        ? "Estás en tu ubicación"
        : "Centrar el mapa en mi ubicación";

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

      {/* Guía solar en coordenadas de pantalla: no parpadea al arrastrar. */}
      <svg className={styles.guiaSol} aria-hidden="true">
        <g ref={guiaGrupoRef} style={{ display: "none" }}>
          <circle
            ref={guiaHaloPuntoRef}
            r={8}
            cx={0}
            cy={0}
            fill="rgba(20, 12, 24, 0.45)"
          />
          <circle
            ref={guiaPuntoRef}
            r={4.5}
            cx={0}
            cy={0}
            fill="#ffffff"
            stroke="#591604"
            strokeWidth={1.5}
          />
          {[0, 1, 2, 3].map((indice) => (
            <g key={indice}>
              <line
                ref={(nodo) => {
                  guiaHalosRef.current[indice] = nodo;
                }}
                x1={0}
                y1={0}
                x2={0}
                y2={0}
                stroke="rgba(20, 12, 24, 0.55)"
                strokeWidth={5.5}
                strokeLinecap="round"
              />
              <line
                ref={(nodo) => {
                  guiaLineasRef.current[indice] = nodo;
                }}
                x1={0}
                y1={0}
                x2={0}
                y2={0}
                stroke="#ffffff"
                strokeWidth={2.5}
                strokeLinecap="round"
              />
            </g>
          ))}
        </g>
      </svg>

      <div className={styles.pestanas} role="group" aria-label="Qué momentos mostrar">
        <span
          className={`${styles.pastilla} ${fuente === "amigos" ? styles.pastillaDerecha : ""}`}
          aria-hidden="true"
        />
        <button
          type="button"
          className={styles.pestana}
          onClick={() => seleccionarFuente("mias")}
          aria-pressed={fuente === "mias"}
        >
          Mis fotos
        </button>
        <button
          type="button"
          className={styles.pestana}
          onClick={() => seleccionarFuente("amigos")}
          aria-pressed={fuente === "amigos"}
        >
          Amigos
        </button>
      </div>

      <button
        type="button"
        className={`${styles.botonSol} ${guiaSolAbierta ? styles.botonSolActivo : ""}`}
        onClick={alternarGuiaSol}
        aria-pressed={guiaSolAbierta}
        aria-label={guiaSolAbierta ? "Ocultar la guía del sol" : "Mostrar la guía del sol"}
        title={guiaSolAbierta ? "Ocultar la guía del sol" : "Mostrar la guía del sol"}
      >
        <img
          className={styles.iconoSol}
          src={guiaSolAbierta ? mapaSolActivo : mapaSol}
          alt=""
          aria-hidden="true"
        />
      </button>

      <div className={styles.controlesInferiores}>
        <button
          type="button"
          className={`${styles.botonUbicacion} ${
            enUbicacion && posicion ? styles.botonUbicacionActiva : ""
          } ${estadoUbicacion === "sin" ? styles.botonUbicacionSin : ""}`}
          onClick={() => void irAMiUbicacion()}
          aria-label={etiquetaUbicacion}
          title={etiquetaUbicacion}
        >
          <img className={styles.iconoUbicacion} src={iconoUbicacionActual} alt="" aria-hidden="true" />
        </button>

        {guiaSolAbierta && rangoDia && (
          <div className={styles.barraTiempo} role="group" aria-label="Hora de la guía del sol">
            <div className={styles.barraFila}>
              <output className={styles.barraHora}>{horaTexto}</output>
              <button
                type="button"
                className={styles.botonAhora}
                onClick={volverAhora}
                disabled={minutoElegido === null}
              >
                Ahora
              </button>
            </div>
            <div className={styles.barraPista}>
              <IconoBarra tipo="amanecer" color={COLOR_AMANECER} />
              <input
                className={styles.horaSlider}
                type="range"
                min={inicioDia}
                max={finDia}
                step={1}
                value={minutoMostrado}
                onChange={(evento) => setMinutoElegido(Number(evento.target.value))}
                aria-label="Hora de la guía del sol"
                aria-valuetext={`${horaTexto} de hoy`}
              />
              <IconoBarra tipo="atardecer" color={COLOR_ATARDECER} />
            </div>
          </div>
        )}
      </div>

      <div className={styles.navWrapper}>
        <BottomNav active={active} onChange={onTabChange} amigosConNovedad={amigosConNovedad} />
      </div>
    </main>
  );
}
