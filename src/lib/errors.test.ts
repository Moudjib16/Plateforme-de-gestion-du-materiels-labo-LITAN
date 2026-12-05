import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ApiError, handle } from "./errors";

async function body(response: Response) {
  return (await response.json()) as { error: { code: string; message: string; details?: unknown } };
}

describe("handle", () => {
  it("laisse passer une réponse normale", async () => {
    const route = handle(async () => Response.json({ ok: true }, { status: 201 }));
    const response = await route();
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("convertit une ApiError en enveloppe unique", async () => {
    const route = handle(async () => {
      throw new ApiError("CONFLICT", 409, "Référence déjà utilisée.");
    });
    const response = await route();
    expect(response.status).toBe(409);
    expect(await body(response)).toEqual({
      error: { code: "CONFLICT", message: "Référence déjà utilisée.", details: undefined },
    });
  });

  it("convertit une ZodError en 422 avec les champs fautifs", async () => {
    const schema = z.object({ reference: z.string().min(1, "Champ obligatoire") });
    const route = handle(async () => {
      schema.parse({ reference: "" });
      return Response.json({});
    });
    const response = await route();
    expect(response.status).toBe(422);
    const payload = await body(response);
    expect(payload.error.code).toBe("VALIDATION_ERROR");
    expect(payload.error.details).toEqual([{ field: "reference", message: "Champ obligatoire" }]);
  });

  it("masque une erreur inconnue derrière un 500 générique", async () => {
    const route = handle(async () => {
      throw new Error("connexion perdue: mot de passe secret");
    });
    const response = await route();
    expect(response.status).toBe(500);
    const payload = await body(response);
    expect(payload.error.code).toBe("INTERNAL_ERROR");
    expect(payload.error.message).not.toContain("secret");
  });

  it("ne mange pas les erreurs de contrôle de Next (NEXT_REDIRECT)", async () => {
    const redirectError = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307" });
    const route = handle(async () => {
      throw redirectError;
    });
    await expect(route()).rejects.toBe(redirectError);
  });
});
