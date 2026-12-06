import { describe, expect, it } from "vitest";
import type { Prisma } from "@prisma/client";
import { applyMovement, isLowStock } from "./stock";
import { movementInputSchema } from "@/lib/validation/stock";

describe("isLowStock", () => {
  it("signale un stock au seuil ou en dessous", () => {
    expect(isLowStock(5, 5)).toBe(true);
    expect(isLowStock(0, 0)).toBe(true);
    expect(isLowStock(4, 5)).toBe(true);
  });

  it("ne signale pas un stock au-dessus du seuil", () => {
    expect(isLowStock(6, 5)).toBe(false);
    expect(isLowStock(500, 100)).toBe(false);
  });
});

describe("movementInputSchema", () => {
  it("accepte une entrée et une sortie valides", () => {
    expect(movementInputSchema.parse({ type: "IN", quantity: 5 })).toEqual({
      type: "IN",
      quantity: 5,
    });
    expect(movementInputSchema.parse({ type: "OUT", quantity: 1 }).type).toBe("OUT");
  });

  it("refuse une quantité nulle ou négative", () => {
    expect(movementInputSchema.safeParse({ type: "IN", quantity: 0 }).success).toBe(false);
    expect(movementInputSchema.safeParse({ type: "OUT", quantity: -3 }).success).toBe(false);
  });

  it("refuse une quantité non entière", () => {
    expect(movementInputSchema.safeParse({ type: "IN", quantity: 1.5 }).success).toBe(false);
  });

  it("refuse un type inconnu", () => {
    expect(movementInputSchema.safeParse({ type: "MOVE", quantity: 1 }).success).toBe(false);
  });

  it("ramène une note vide à undefined", () => {
    expect(movementInputSchema.parse({ type: "IN", quantity: 2, note: "  " }).note).toBeUndefined();
  });
});

function fakeTx(quantity: number) {
  const calls: { quantity?: number; type?: string } = {};
  const tx = {
    $queryRaw: async () => [{ id: "c1", quantity }],
    component: {
      update: async ({ data }: { data: { quantity: number } }) => {
        calls.quantity = data.quantity;
        return { id: "c1", quantity: data.quantity };
      },
    },
    stockMovement: {
      create: async ({ data }: { data: { type: string } }) => {
        calls.type = data.type;
        return { id: "m1", ...data };
      },
    },
    auditLog: { create: async () => ({}) },
  };
  return { tx: tx as unknown as Prisma.TransactionClient, calls };
}

describe("applyMovement", () => {
  it("refuse un composant introuvable (404)", async () => {
    const tx = { $queryRaw: async () => [] } as unknown as Prisma.TransactionClient;
    await expect(
      applyMovement(tx, { componentId: "x", type: "IN", quantity: 1, userId: "u1" }),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  });

  it("refuse une sortie supérieure au stock (409)", async () => {
    const { tx } = fakeTx(3);
    await expect(
      applyMovement(tx, { componentId: "c1", type: "OUT", quantity: 4, userId: "u1" }),
    ).rejects.toMatchObject({ status: 409, code: "INSUFFICIENT_STOCK" });
  });

  it("incrémente le stock sur une entrée", async () => {
    const { tx, calls } = fakeTx(10);
    const result = await applyMovement(tx, {
      componentId: "c1",
      type: "IN",
      quantity: 3,
      userId: "u1",
    });
    expect(calls.quantity).toBe(13);
    expect(result.movement).toMatchObject({ type: "IN", quantity: 3 });
  });

  it("décrémente le stock sur une sortie, jusqu'à zéro inclus", async () => {
    const { tx, calls } = fakeTx(10);
    await applyMovement(tx, { componentId: "c1", type: "OUT", quantity: 10, userId: "u1" });
    expect(calls.quantity).toBe(0);
  });
});
