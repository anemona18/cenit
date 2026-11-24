import { Preferences } from "@capacitor/preferences";

/* Preferencias locales. Los avisos reales se activarán con el servidor (Fase 7). */
export type PreferenciasNotificaciones = {
  amanecer: boolean;
  luzDoradaManana: boolean;
  atardecer: boolean;
  luzDoradaTarde: boolean;
  comentarios: boolean;
};

const CLAVE_NOTIFICACIONES = "cenit:notificaciones";

const POR_DEFECTO: PreferenciasNotificaciones = {
  amanecer: false,
  luzDoradaManana: false,
  atardecer: false,
  luzDoradaTarde: false,
  comentarios: false,
};

export async function obtenerNotificaciones(): Promise<PreferenciasNotificaciones> {
  const { value } = await Preferences.get({ key: CLAVE_NOTIFICACIONES });
  if (!value) return { ...POR_DEFECTO };
  try {
    const datos: unknown = JSON.parse(value);
    if (datos && typeof datos === "object") {
      const guardadas = datos as Partial<PreferenciasNotificaciones>;
      return {
        amanecer: guardadas.amanecer === true,
        luzDoradaManana: guardadas.luzDoradaManana === true,
        atardecer: guardadas.atardecer === true,
        luzDoradaTarde: guardadas.luzDoradaTarde === true,
        comentarios: guardadas.comentarios === true,
      };
    }
  } catch (error) {
    console.error("[CENIT] no se pudieron leer las notificaciones:", error);
  }
  return { ...POR_DEFECTO };
}

export async function guardarNotificaciones(
  preferencias: PreferenciasNotificaciones,
): Promise<void> {
  await Preferences.set({ key: CLAVE_NOTIFICACIONES, value: JSON.stringify(preferencias) });
  console.info("[CENIT] notificaciones guardadas:", preferencias);
}
