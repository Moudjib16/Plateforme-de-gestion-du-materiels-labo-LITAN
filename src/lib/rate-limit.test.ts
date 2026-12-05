import { beforeEach, describe, expect, it } from "vitest";
import { rateLimit, resetRateLimit } from "./rate-limit";

describe("rateLimit", () => {
  beforeEach(() => resetRateLimit());

  it("laisse passer jusqu'à la limite puis bloque", () => {
    const t = 1_000_000;
    for (let i = 0; i < 3; i += 1) {
      expect(rateLimit("ip", 3, 60_000, t).ok).toBe(true);
    }
    const blocked = rateLimit("ip", 3, 60_000, t);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfter).toBe(60);
  });

  it("se réinitialise après la fenêtre", () => {
    rateLimit("ip", 1, 1_000, 0);
    expect(rateLimit("ip", 1, 1_000, 999).ok).toBe(false);
    expect(rateLimit("ip", 1, 1_000, 1_001).ok).toBe(true);
  });

  it("compte chaque clé séparément", () => {
    rateLimit("a", 1, 60_000, 0);
    expect(rateLimit("b", 1, 60_000, 0).ok).toBe(true);
    expect(rateLimit("a", 1, 60_000, 0).ok).toBe(false);
  });
});
