/**
 * Discriminated Result<T> helper mirroring Vesta's `@vesta/error-handling-remix/result`.
 */
export type Result<T, E = string> =
  | { success: true; data: T }
  | { success: false; error: E };

export function ok<T>(data: T): Result<T, never> {
  return { success: true, data };
}

export function fail<E = string>(error: E): Result<never, E> {
  return { success: false, error };
}
