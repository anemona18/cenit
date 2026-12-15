<div align="center">

<img src="src/assets/figma/logo-cenit-azul.png" alt="Cenit" width="100%" />



### Reconecta con la naturaleza. Encuentra tu momento de luz.

Una aplicación móvil y web que invita a observar el entorno, descubrir la luz del amanecer y del atardecer y guardar momentos a través de la fotografía y la reflexión.

[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white)](https://capacitorjs.com/)
[![Firebase](https://img.shields.io/badge/Firebase-12-FFCA28?logo=firebase&logoColor=black)](https://firebase.google.com/)

**Estado:** en desarrollo · **Plataformas:** web y Android

</div>

---

## Sobre el proyecto

Cenit nace de una idea sencilla: recuperar la conexión con el entorno natural prestando atención a los pequeños momentos del día. La aplicación combina información sobre las puestas del sol y las condiciones meteorológicas con herramientas para fotografiar, guardar y compartir experiencias.

El proyecto está en desarrollo y este repositorio recoge su implementación actual.

## Funcionalidades

- **Ritmo solar y meteorología:** información del amanecer, atardecer, humedad, nubosidad y calidad del aire, además de una estimación de las condiciones para fotografiar.
- **Mapa interactivo:** consulta la ubicación y los lugares asociados a las fotografías, con una guía visual de la posición del sol.
- **Fotografía y reflexión:** captura una imagen o selecciónala de la galería, añade una reflexión si quieres y guarda el momento.
- **Diario personal:** consulta las fotografías creadas, organiza momentos en carpetas y revisa la actividad en el perfil.
- **Comunidad:** busca personas, comparte fotografías, mira donde han tomado las fotografías tus amigos, guárdalas para recrearlas e interactúa con ellos.
- **Avisos de luz:** configuración de avisos relacionados con el amanecer, el atardecer y las franjas de luz dorada.

> Algunas capacidades dependen de permisos del dispositivo, conexión a Internet y configuración de los servicios externos. El proyecto continúa evolucionando.

<img src="src/assets/figma/pantallas-cenit2.png" alt="Cenit pantallas" width="100%" />

## Tecnologías

| Área | Tecnología |
|---|---|
| Interfaz | React 19, TypeScript |
| Herramientas de desarrollo | Vite 8, Oxlint |
| Aplicación Android | Capacitor 8 |
| Autenticación y datos en la nube | Firebase Authentication, Cloud Firestore y Cloud Storage |
| Mapas | Leaflet y OpenStreetMap |
| Meteorología y calidad del aire | Open-Meteo |
| Cálculos solares | SunCalc |
| Almacenamiento local | Capacitor Preferences y Filesystem |

## Estructura del proyecto

```text
cenit/
├── android/                 # Proyecto nativo Android (Capacitor)
├── docs/                    # Documentación del proyecto
├── firebase/
│   ├── firestore.rules      # Reglas de seguridad de Firestore
│   └── storage.rules        # Reglas de seguridad de Storage
├── public/                  # Recursos públicos
├── src/
│   ├── assets/              # Recursos gráficos e imágenes
│   ├── components/          # Pantallas y componentes de interfaz
│   ├── services/            # Lógica de datos, APIs y servicios
│   ├── styles/              # Tokens y estilos globales
│   ├── App.tsx              # Composición y navegación principal
│   └── main.tsx             # Punto de entrada
├── capacitor.config.ts      # Configuración de Capacitor
├── firebase.json            # Configuración de Firebase CLI
├── package.json
└── vite.config.ts
```

Los componentes están organizados por pantalla y los servicios concentran la lógica de autenticación, datos, ubicación, fotografía, sincronización y funcionalidades sociales. La documentación de esta separación se encuentra en [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Empezar

### Requisitos

- Node.js **20.19+** o **22.12+**.
- npm.
- Para ejecutar la aplicación Android: Android Studio y el SDK de Android.
- Para utilizar las funciones conectadas: un proyecto de Firebase configurado para la aplicación.

### Instalación

```bash
git clone https://github.com/anemona18/cenit.git
cd cenit
npm install
```

### Desarrollo web

```bash
npm run dev
```

Vite mostrará en la terminal la dirección local para abrir la aplicación en el navegador.

### Comprobaciones

```bash
npm run lint
npm run build
```

`npm run build` ejecuta la comprobación de TypeScript y genera la versión web de producción en `dist/`.

### Android

Con Android Studio y el entorno Android configurados:

```bash
npm run build
npx cap sync android
npx cap open android
```

Desde Android Studio se puede ejecutar la aplicación en un emulador o dispositivo compatible.

## Configuración de Firebase

Cenit utiliza Firebase Authentication, Cloud Firestore y Cloud Storage. Para ejecutar una instancia propia:

1. Crea un proyecto en Firebase.
2. Configura los proveedores de autenticación que vaya a utilizar la aplicación.
3. Registra las aplicaciones web y Android.
4. Configura las credenciales de cliente de Firebase utilizadas por `src/services/nube.ts`.
5. Añade el archivo `google-services.json` correspondiente a tu aplicación Android en `android/app/`.
6. Revisa y publica las reglas de `firebase/firestore.rules` y `firebase/storage.rules`.
7. Configura los dominios autorizados para el inicio de sesión web.

La configuración de cliente de Firebase incluida en una aplicación web o móvil no debe tratarse como una contraseña. La protección de los datos depende, entre otras medidas, de las reglas de seguridad, la configuración de autenticación y las restricciones del proyecto. **No añadas nunca claves privadas, cuentas de servicio ni credenciales de administrador al repositorio.**

## Scripts disponibles

| Comando | Descripción |
|---|---|
| `npm run dev` | Inicia el servidor de desarrollo de Vite. |
| `npm run build` | Comprueba TypeScript y genera la compilación web. |
| `npm run preview` | Sirve localmente la compilación de producción. |
| `npm run lint` | Ejecuta Oxlint. |

## Estado y siguientes pasos

Cenit está en desarrollo activo. Las funcionalidades y la documentación pueden cambiar a medida que evoluciona el producto.

Las siguientes mejoras previstas para el repositorio son incorporar capturas reales de la aplicación, completar la guía de configuración para nuevas instalaciones y ampliar la documentación de contribución.

## Contribuir

Las sugerencias, informes de errores y propuestas de mejora son bienvenidos. Antes de abrir una contribución, consulta [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Licencia

Cenit is licensed under the MIT License.

See the [LICENSE](LICENSE) file for details.

