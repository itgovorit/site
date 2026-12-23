import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A Map-backed stand-in for localStorage / sessionStorage.
function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let session;
let track;
let toast;

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("sessionStorage", memoryStorage());
  session = await import("../src/lib/session.js");
  track = (await import("../src/lib/track.js")).track;
  toast = await import("../src/components/toast.js");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("session cache", () => {
  it("is logged out by default and makes no request", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(session.hasSession()).toBe(false);
    expect(await session.getMe()).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fetches /api/me once, then serves the cache", async () => {
    const me = { user: { username: "nail", displayName: "Наиль" }, progress: [] };
    const fetch = vi.fn(async () => jsonResponse(200, me));
    vi.stubGlobal("fetch", fetch);
    localStorage.setItem("igi2:session", "1");
    expect(await session.getMe()).toEqual(me);
    expect(await session.getMe()).toEqual(me);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("forgets the session on a 401", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(401, { error: "x" })));
    localStorage.setItem("igi2:session", "1");
    expect(await session.refreshMe()).toBeNull();
    expect(session.hasSession()).toBe(false);
  });

  it("replaces one task's row in the cache", () => {
    session.setMe({ user: { username: "n", displayName: "n" }, progress: [{ task: "a", completions: 1 }, { task: "b" }] });
    session.updateProgress({ task: "a", completions: 2 });
    expect(session.cachedMe().progress).toEqual([{ task: "b" }, { task: "a", completions: 2 }]);
  });

  it("only follows next= to paths on this site", () => {
    expect(session.safeNext("/state/")).toBe("/state/");
    expect(session.safeNext("/state-task2/?x=1")).toBe("/state-task2/?x=1");
    for (const bad of [null, "", "https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)"]) {
      expect(session.safeNext(bad)).toBe("/profile/");
    }
  });
});

describe("track", () => {
  it("does nothing when logged out", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await track.start("state-task2");
    await track.fail("state-task2");
    await track.complete("state-task2", { score: 1, max: 1, mistakes: 0 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends the event with local time and caches the returned row", async () => {
    session.setMe({ user: { username: "n", displayName: "n" }, progress: [] });
    const row = { task: "state-task2", completions: 0, startedAt: 1 };
    const fetch = vi.fn(async () => jsonResponse(200, { progress: row }));
    vi.stubGlobal("fetch", fetch);
    await track.start("state-task2");
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("/api/progress");
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ task: "state-task2", type: "start" });
    expect(body.localHour).toBeGreaterThanOrEqual(0);
    expect(body.localWeekday).toBeGreaterThanOrEqual(0);
    expect(init.headers["content-type"]).toBe("application/json");
    expect(session.cachedMe().progress).toEqual([row]);
  });

  it("queues toasts for badges a completion earns", async () => {
    session.setMe({ user: { username: "n", displayName: "n" }, progress: [] });
    const row = { task: "state-task2", completions: 1, minMistakes: 0, bestScore: 11, maxScore: 11 };
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(200, { progress: row })));
    await track.complete("state-task2", { score: 11, max: 11, mistakes: 0 });
    // No document in tests, so nothing is shown and the queue is kept for the
    // next page, as it is when the user leaves before the toast appears.
    const queued = JSON.parse(sessionStorage.getItem("igi2:toasts"));
    expect(queued.map((b) => b.name)).toEqual(["Hello, World!", "Сапёр", "Форсаж"]);
  });

  it("swallows network errors", async () => {
    session.setMe({ user: { username: "n", displayName: "n" }, progress: [] });
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(track.complete("state-task2", { mistakes: 0 })).resolves.toBeNull();
    expect(warn).toHaveBeenCalled();
    expect(sessionStorage.getItem("igi2:toasts")).toBeNull();
  });
});

describe("toast queue", () => {
  it("adds to the queue across calls", () => {
    toast.announceBadges([{ id: "x", icon: "👋", name: "A", hint: "a", earned: true }]);
    toast.announceBadges([{ id: "y", icon: "💣", name: "B", hint: "b", earned: true }]);
    expect(JSON.parse(sessionStorage.getItem("igi2:toasts"))).toEqual([
      { icon: "👋", name: "A", hint: "a" },
      { icon: "💣", name: "B", hint: "b" },
    ]);
  });

  it("ignores an empty list", () => {
    toast.announceBadges([]);
    expect(sessionStorage.getItem("igi2:toasts")).toBeNull();
  });
});
