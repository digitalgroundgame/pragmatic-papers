// Rust-like Result types for TypeScript

export interface Success<T> {
  success: true
  value: T
}

export interface Failure<E> {
  success: false
  error: E
}

export type Result<T, E> = Success<T> | Failure<E>

export function success<T>(value: T): Success<T> {
  return { success: true, value }
}

export function failure<E>(error: E): Failure<E> {
  return { success: false, error }
}

export function isSuccess<T>(result: Result<T, unknown>): result is Success<T> {
  return result.success
}

export function isFailure<E>(result: Result<unknown, E>): result is Failure<E> {
  return !result.success
}

/**
 * Runs `run` and returns what it gave back, or what it threw, as a Result. Components use it
 * instead of `try`, which the React Compiler can't compile yet.
 */
export async function attempt<T>(run: () => T | Promise<T>): Promise<Result<T, unknown>> {
  try {
    return success(await run())
  } catch (error) {
    return failure(error)
  }
}
