import { NextResponse } from "next/server";
import { ZodError } from "zod";

/** Erreur métier attendue : convertie en enveloppe JSON par `handle`. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
    readonly details?: { field: string; message: string }[],
  ) {
    super(message);
  }
}

/** Enveloppe unique (docs/API-CONVENTIONS.md). Les handlers ne construisent jamais la réponse d'erreur à la main. */
export function handle<Args extends unknown[]>(
  fn: (...args: Args) => Promise<Response>,
): (...args: Args) => Promise<Response> {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (error) {
      if (error instanceof ApiError) {
        return NextResponse.json(
          { error: { code: error.code, message: error.message, details: error.details } },
          { status: error.status },
        );
      }
      if (error instanceof ZodError) {
        return NextResponse.json(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Données invalides.",
              details: error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
            },
          },
          { status: 422 },
        );
      }
      console.error(error);
      return NextResponse.json(
        { error: { code: "INTERNAL_ERROR", message: "Erreur interne." } },
        { status: 500 },
      );
    }
  };
}
