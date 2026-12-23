// The logged-in user, as the browser knows it.
//
// The session itself is an HttpOnly cookie the page cannot read. Two small
// storage entries sit beside it:
//
//   localStorage   "igi2:session" = "1" after a login on this device. Without
//                  it no request is made at all, so visitors who never log in
//                  cost nothing and are not tracked.
//   sessionStorage "igi2:me" = { user, progress } from /api/me, cached for the
//                  tab so the header shows the name at once on every page.

const FLAG_KEY = "igi2:session";
const ME_KEY = "igi2:me";

// Storage can be missing or throw (private mode, blocked cookies); the site
// then simply behaves as logged out.
function store(name) {
  try {
    return globalThis[name] ?? null;
  } catch {
    return null;
  }
}

function read(name, key) {
  try {
    return store(name)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(name, key, value) {
  try {
    if (value == null) store(name)?.removeItem(key);
    else store(name)?.setItem(key, value);
  } catch {
    // Full or blocked storage: nothing to do.
  }
}

export const hasSession = () => read("localStorage", FLAG_KEY) === "1";

export function cachedMe() {
  try {
    const me = JSON.parse(read("sessionStorage", ME_KEY));
    return me?.user ? { user: me.user, progress: me.progress ?? [] } : null;
  } catch {
    return null;
  }
}

export function setMe(me) {
  write("localStorage", FLAG_KEY, "1");
  write("sessionStorage", ME_KEY, JSON.stringify(me));
}

export function clearMe() {
  write("localStorage", FLAG_KEY, null);
  write("sessionStorage", ME_KEY, null);
}

// Puts one task's fresh row into the cached progress.
export function updateProgress(row) {
  const me = cachedMe();
  if (!me || !row) return;
  const progress = me.progress.filter((p) => p.task !== row.task);
  progress.push(row);
  setMe({ ...me, progress });
}

export function postJson(url, body) {
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
    credentials: "same-origin",
    // Finishes even if the page is left right after a task ends.
    keepalive: true,
  });
}

let pending = null;

// Asks the server, updating the cache. Resolves to null when logged out; on
// a network error it keeps whatever was cached.
export function refreshMe() {
  if (!hasSession()) return Promise.resolve(null);
  pending ??= fetch("/api/me", { credentials: "same-origin", headers: { accept: "application/json" } })
    .then(async (response) => {
      if (response.status === 401) {
        clearMe();
        return null;
      }
      if (!response.ok) throw new Error(`/api/me: ${response.status}`);
      const me = await response.json();
      setMe(me);
      return cachedMe();
    })
    .catch((err) => {
      console.warn(err);
      return cachedMe();
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

// The cached user, or one request to the server per tab.
export function getMe() {
  if (!hasSession()) return Promise.resolve(null);
  return Promise.resolve(cachedMe() ?? refreshMe());
}

// { ok: true } or { ok: false, error } with a message to show.
export async function login(username, password) {
  let response;
  try {
    response = await postJson("/api/login", { username, password });
  } catch {
    return { ok: false, error: "Нет связи с сервером. Попробуй ещё раз." };
  }
  if (response.ok) {
    const { user } = await response.json();
    setMe({ user, progress: [] });
    await refreshMe();
    return { ok: true };
  }
  if (response.status === 429) return { ok: false, error: "Слишком много попыток. Подожди минуту." };
  if (response.status === 401) return { ok: false, error: "Неверный логин или код." };
  return { ok: false, error: "Что-то пошло не так. Попробуй позже." };
}

export async function logout() {
  try {
    await postJson("/api/logout");
  } catch {
    // Logged out locally anyway; the cookie expires on its own.
  }
  clearMe();
}

// Where to go after logging in: a path on this site, or the profile.
// "//evil.com" and "/\evil.com" would leave the site, so they are refused.
export function safeNext(next) {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return "/profile/";
  }
  return next;
}
