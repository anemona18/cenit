/* Genera los iconos Android desde el logo completo de Figma (620:2003). */
import { readFileSync } from "node:fs";
import sharp from "sharp";

const SVG = readFileSync("src/assets/figma/logo-cenit.svg");
const RES = "android/app/src/main/res";
const AZUL = "#1E1E4B";

/* Tamaños launcher y tamaños del primer plano adaptativo (108 dp). */
const DENSIDADES = {
  mdpi: [48, 108],
  hdpi: [72, 162],
  xhdpi: [96, 216],
  xxhdpi: [144, 324],
  xxxhdpi: [192, 432],
};

/* El SVG tiene mucho espacio transparente arriba por el resplandor del sol.
 * Se mide el contenido opaco de verdad para centrar por ahí, no por el lienzo. */
async function logo(ancho) {
  const buffer = await sharp(SVG)
    .resize({ width: ancho, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let minx = info.width;
  let miny = info.height;
  let maxx = 0;
  let maxy = 0;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      if (data[(y * info.width + x) * 4 + 3] >= 128) {
        if (x < minx) minx = x;
        if (x > maxx) maxx = x;
        if (y < miny) miny = y;
        if (y > maxy) maxy = y;
      }
    }
  }
  return { buffer, centroX: (minx + maxx) / 2, centroY: (miny + maxy) / 2 };
}

async function icono(tamano, porcentaje, archivo, fondo, subir = 0, redondo = false) {
  const { buffer, centroX, centroY } = await logo(Math.round(tamano * porcentaje));
  const capas = [
    {
      input: buffer,
      left: Math.round(tamano / 2 - centroX),
      /* La palabra pesa abajo: se sube un poco para que el conjunto se vea centrado. */
      top: Math.round(tamano / 2 - centroY - tamano * subir),
    },
  ];
  if (redondo) {
    capas.push({
      input: Buffer.from(
        `<svg width="${tamano}" height="${tamano}" xmlns="http://www.w3.org/2000/svg">` +
          `<circle cx="${tamano / 2}" cy="${tamano / 2}" r="${tamano / 2}" fill="white"/></svg>`,
      ),
      blend: "dest-in",
    });
  }
  await sharp({
    create: { width: tamano, height: tamano, channels: 4, background: fondo },
  })
    .composite(capas)
    .png()
    .toFile(archivo);
}

for (const [densidad, [launcher, foreground]] of Object.entries(DENSIDADES)) {
  const carpeta = `${RES}/mipmap-${densidad}`;
  await icono(launcher, 0.72, `${carpeta}/ic_launcher.png`, AZUL, 0.07);
  await icono(launcher, 0.70, `${carpeta}/ic_launcher_round.png`, AZUL, 0.07, true);
  /* 0.54 es el mayor tamaño cuyo contenido opaco cabe en la zona segura. */
  await icono(foreground, 0.54, `${carpeta}/ic_launcher_foreground.png`, {
    r: 0,
    g: 0,
    b: 0,
    alpha: 0,
  }, 0.07);
}

console.log("Iconos generados con el logo completo de Figma.");
