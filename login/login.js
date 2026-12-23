import "../src/style.css";
import { Header } from "../src/components/header.js";
import { getMe, hasSession, login, safeNext } from "../src/lib/session.js";

// Accounts are not open for sign-up: the owner creates them for supporters of
// the channel and sends the login and a 6-digit code in Telegram.

const next = safeNext(new URLSearchParams(location.search).get("next"));

function App() {
  return `
    ${Header({ backHref: "/" })}
    <main class="mx-auto max-w-sm px-4 py-12">
      <h1 class="text-3xl font-bold">Вход</h1>
      <p class="pt-2 text-base-content/70">
        Для тех, кто поддерживает
        <a href="https://t.me/itgovorit" target="_blank" class="link">@itgovorit</a>:
        твой прогресс и значки — на любом устройстве. Все уроки открыты и без входа.
      </p>
      <form id="login-form" class="pt-6" novalidate>
        <fieldset class="fieldset">
          <label class="fieldset-legend" for="username">Логин</label>
          <input id="username" name="username" class="input w-full" required
            autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="32" />
          <label class="fieldset-legend" for="password">Код</label>
          <input id="password" name="password" type="password" class="input w-full font-mono tracking-widest" required
            inputmode="numeric" autocomplete="current-password" pattern="[0-9]{6}" maxlength="6" placeholder="••••••" />
        </fieldset>
        <p id="login-error" class="min-h-6 pt-2 text-sm text-error" role="alert"></p>
        <button type="submit" class="btn btn-secondary w-full">Войти</button>
      </form>
      <p class="pt-6 text-sm text-base-content/70">
        Нет логина или забыл код? Напиши в
        <a href="https://t.me/itgovorit" target="_blank" class="link">Telegram</a> — пришлю новый.
      </p>
    </main>
  `;
}

document.querySelector("#app").innerHTML = App();

// Already logged in on this device: nothing to do here.
if (hasSession()) {
  getMe().then((me) => {
    if (me) location.replace(next);
  });
}

const form = document.querySelector("#login-form");
const errorLine = document.querySelector("#login-error");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const username = form.username.value.trim().toLowerCase();
  const password = form.password.value.trim();
  if (!username || !/^\d{6}$/.test(password)) {
    errorLine.textContent = "Введи логин и 6 цифр кода.";
    return;
  }
  const button = form.querySelector("button");
  button.disabled = true;
  errorLine.textContent = "";
  const result = await login(username, password);
  if (result.ok) {
    location.assign(next);
    return;
  }
  button.disabled = false;
  errorLine.textContent = result.error;
  form.password.select();
});
