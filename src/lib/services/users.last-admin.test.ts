import { beforeEach, describe, expect, it, vi } from "vitest";

// Garde « dernier administrateur actif ». Base simulée : la base de test partagée contient
// toujours d'autres administrateurs (autres fichiers de test en parallèle), on ne peut pas
// y fabriquer le cas « il n'en reste qu'un » de façon fiable.
const { tx } = vi.hoisted(() => ({
  tx: {
    user: { findUnique: vi.fn(), count: vi.fn(), update: vi.fn() },
    team: { findUnique: vi.fn() },
    auditLog: { create: vi.fn() },
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: (fn: (client: typeof tx) => unknown) => fn(tx) },
}));

import { ApiError } from "@/lib/errors";
import { updateUser } from "./users";

const ADMIN = { role: "ADMIN", isActive: true, email: "a@x.dz", fullName: "A", teamId: null };

beforeEach(() => {
  vi.clearAllMocks();
  tx.user.findUnique.mockResolvedValue(ADMIN);
  tx.user.update.mockImplementation(({ data }) =>
    Promise.resolve({ ...ADMIN, id: "admin-2", username: "a", ...data }),
  );
});

describe("dernier administrateur actif", () => {
  it.each([
    ["désactivé", { isActive: false }],
    ["rétrogradé", { role: "MEMBER" as const }],
  ])("ne peut pas être %s", async (_label, input) => {
    tx.user.count.mockResolvedValue(0);

    const error = await updateUser("admin-2", input, "admin-1").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(409);
    expect((error as ApiError).code).toBe("LAST_ADMIN");
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it("peut être désactivé s'il reste un autre administrateur actif", async () => {
    tx.user.count.mockResolvedValue(1);
    await expect(updateUser("admin-2", { isActive: false }, "admin-1")).resolves.toBeDefined();
    expect(tx.user.count).toHaveBeenCalledWith({
      where: { role: "ADMIN", isActive: true, NOT: { id: "admin-2" } },
    });
  });

  it("une modification qui le laisse administrateur actif ne compte pas les autres", async () => {
    await updateUser("admin-2", { fullName: "Nouveau nom" }, "admin-1");
    expect(tx.user.count).not.toHaveBeenCalled();
  });
});
