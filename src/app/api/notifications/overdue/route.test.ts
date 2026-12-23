import type { Role } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { auth, sendOverdueReminders } = vi.hoisted(() => ({
  auth: vi.fn(),
  sendOverdueReminders: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/services/notifications", () => ({ sendOverdueReminders }));

import { POST } from "./route";

const ORIGINAL_SECRET = process.env.NOTIFICATIONS_CRON_SECRET;

function post(headers: Record<string, string> = {}) {
  return POST(
    new Request("http://localhost/api/notifications/overdue", {
      method: "POST",
      headers,
    }),
  );
}

function signedInAs(role: Role) {
  auth.mockResolvedValue({ user: { id: "admin-1", role } });
}

beforeEach(() => {
  auth.mockReset();
  sendOverdueReminders.mockReset();
  sendOverdueReminders.mockResolvedValue({ sent: 2, failed: 0 });
  delete process.env.NOTIFICATIONS_CRON_SECRET;
});

afterEach(() => {
  if (ORIGINAL_SECRET === undefined) delete process.env.NOTIFICATIONS_CRON_SECRET;
  else process.env.NOTIFICATIONS_CRON_SECRET = ORIGINAL_SECRET;
});

describe("POST /api/notifications/overdue", () => {
  it("401 sans session ni secret de cron", async () => {
    auth.mockResolvedValue(null);
    const response = await post();
    expect(response.status).toBe(401);
    expect(sendOverdueReminders).not.toHaveBeenCalled();
  });

  it("403 pour un membre : le déclenchement manuel est réservé à l'administrateur", async () => {
    signedInAs("MEMBER");
    const response = await post();
    expect(response.status).toBe(403);
    expect(sendOverdueReminders).not.toHaveBeenCalled();
  });

  it("200 pour un administrateur connecté", async () => {
    signedInAs("ADMIN");
    const response = await post();
    expect(response.status).toBe(200);
    expect(sendOverdueReminders).toHaveBeenCalledTimes(1);
    expect(await response.json()).toEqual({ sent: 2, failed: 0 });
  });

  it("200 pour le cron muni du bon jeton, sans session", async () => {
    process.env.NOTIFICATIONS_CRON_SECRET = "secret-de-test";
    auth.mockResolvedValue(null);
    const response = await post({ Authorization: "Bearer secret-de-test" });
    expect(response.status).toBe(200);
    expect(sendOverdueReminders).toHaveBeenCalledTimes(1);
  });

  it("401 avec un mauvais jeton", async () => {
    process.env.NOTIFICATIONS_CRON_SECRET = "secret-de-test";
    auth.mockResolvedValue(null);
    const response = await post({ Authorization: "Bearer mauvais-secret" });
    expect(response.status).toBe(401);
    expect(sendOverdueReminders).not.toHaveBeenCalled();
  });
});
