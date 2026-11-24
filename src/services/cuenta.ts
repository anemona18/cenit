/*
 * Guarda la cuenta que está usando la app en este momento.
 * Así las fotos y carpetas del móvil no se mezclan al cambiar de cuenta.
 * No borra nada: los datos antiguos siguen en su clave original como copia.
 */

let uidActivo: string | null = null;

export function fijarUid(uid: string | null): void {
  uidActivo = uid;
}

export function uidDeCuenta(): string | null {
  return uidActivo;
}

/** Clave de guardado propia de la cuenta actual. */
export function clavePorCuenta(base: string): string {
  return uidActivo ? `${base}:${uidActivo}` : base;
}

/** Solo la primera vez se pasan los datos antiguos a la clave de esa cuenta. */
export function claveMigracion(base: string): string {
  return `${base}:migrado`;
}
