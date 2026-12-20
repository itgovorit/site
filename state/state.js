import "../src/style.css";
import { Header } from "../src/components/header.js";
import { Warning } from "../src/components/warning.js";

const PAGE_TITLE = "Описание SOSтояния";

// Tasks are linked as they get built. A number that is not listed here renders
// as a disabled placeholder rather than a link to a page that would 404; the id
// is set either way, so a task page's back link can point at /state/#taskN and
// land on the right button.
const BUILT_TASKS = new Set([1, 2, 3]);

function TaskButton(number) {
  const button = BUILT_TASKS.has(number)
    ? `<a id="task${number}" href="/state-task${number}/" class="btn btn-secondary">Task #${number}</a>`
    : `<button id="task${number}" type="button" class="btn btn-secondary" disabled>Task #${number}</button>`;
  return `<p>${button}</p>`;
}

function Hero() {
  return `
    <section class="hero bg-base-200 py-20">
      <div class="hero-content text-center">
        <div class="max-w-2xl">
          <h1 class="text-5xl font-bold">${PAGE_TITLE}</h1>
          <p class="pt-4 text-base-content/70">
            Как сказать, что ты за(-парил-)ся
          </p>
        </div>
      </div>
    </section>
  `;
}

function Content() {
  return `
    <article class="mx-auto max-w-3xl space-y-4 px-4 py-12 leading-relaxed">
      <h2 class="text-2xl font-bold">Scenario #6</h2>
      <p>
        Пятница. Послеобеденный созвон. Тебя спрашивают, готов ли фикс и когда
        релиз. Твой выход:
      </p>
      <div class="chat chat-start">
        <div class="chat-bubble">
          The bugfix is ready, but it is Friday and I am exhausted. The bug
          isn’t critical. Let’s do the release on Monday.
        </div>
      </div>
      <p>
        Тимлид соглашается — ты улыбаешься: ведь он забыл, что сам же
        заапрувил твой отпуск со следующего понедельника.
      </p>
      <p class="text-center">The End 😈</p>

      <h2 class="pt-4 text-2xl font-bold">О себе, любимых 😇</h2>
      <p>
        В этом примере мы описываем состояние фикса (<i>ready</i>) и
        твоё собственное (<i>exhausted</i>). Если статусы тикета ты
        каждый день видишь в Джире ("In progress", "Done"), то своё состояние
        мы описываем реже.
      </p>
      <p>
        Давай исправим это сегодня. Возьмём не простейшие слова —
        <i>hungry</i>, <i>tired</i> — а что-то более
        замысловатое. Некоторые из них не имеют перевода «слово в слово»,
        поэтому обращаем внимание на картинку и объяснение.
      </p>
      ${TaskButton(1)}
      <p>
        Прошёл? Надеюсь, не все из этих слов применимы к тебе в данный момент,
        но знать полезно — жаловаться тоже надо уметь.
      </p>

      <h2 class="pt-4 text-2xl font-bold">О Джоне 🧑‍💻</h2>
      <p>
        Ты, наверное, заметил, что все состояния в task #1 (кроме
        <i>sick</i>) образованы от глаголов. Но я не хочу, чтобы ты
        сейчас думал в грамматических формах языка (прилагательное, причастие и т. д.).
        Нет — давай зреть в функциональный корень. Все эти слова описывают
        состояние — <strong>State</strong>. Это понятие тебе, конечно, знакомо (если ты не
        вайбкодер).
      </p>
      <p>Мы эти состояния прекрасно описываем в коде как-то так:</p>
      <pre class="overflow-x-auto rounded-lg bg-base-200 px-4 py-3 font-mono text-sm"><code>if (john.isExhausted) {cancel(release)}</code></pre>
      <p>
        😉 Если ты всё-таки вайбкодер: здесь мы проверяем одно из многих
        возможных состояний программиста Джона, и если он «выдохшийся», то
        отменяем (релиз | спринт | премию).
      </p>
      <p>
        Это прям правильное грамматическое предложение →
        <i>If John is exhausted, cancel the release.</i> Но как бы и
        ничего удивительного в этом нет — не дураки же эти языки создавали.
      </p>
      <p>
        <i>John <strong>is</strong> exhausted</i> — ты наверняка помнишь, что
        <strong><i>is</i></strong> — это одна из форм глагола <strong>to be</strong>. Несмотря на
        кажущуюся простоту, проблем с этим глаголом две:
      </p>
      <ol class="list-decimal space-y-1 pl-6">
        <li>Его ставят там, где не надо.</li>
        <li>Его не ставят там, где надо.</li>
      </ol>
      <p>
        Попробуем разобраться со вторым траблом. Но прежде чем начать, хочу
        выделить главное: <strong><i>to be</i></strong> — это не какой-то специфический английский
        глагол, а обычный глагол <i>"быть"</i>. Он такой же, как в русском, только с
        парой особенностей.
      </p>

      <h2 class="pt-4 text-2xl font-bold">О Груте 🌳</h2>
      <p>
        В фильме «Стражи Галактики» из-за медленности речи героя, где он чётко
        произносит три слова <strong><i>I am Groot</i></strong>, в русской озвучке,
        чтоб попасть в ритм, фраза звучит как «Я есть Грут», что, имхо,
        усиливает глуповатость персонажа, который мало того что едва говорит,
        так ещё и делает это не совсем корректно. В оригинале же деревянный
        представляется без ошибок.
      </p>
      <p>
        В этом и есть основная разница в употреблении между двумя языками: в
        русском глагол <i>быть</i> пропускается в настоящем времени.
      </p>
      <p>
        А если ты не зумер, то, вероятно, помнишь комедию, где главный герой
        представлялся «Аз есмь царь». <i>Есмь</i> — это как раз «утраченный» <i>"быть"</i>
        в настоящем времени.
      </p>
      <p>
        Именно поэтому возникает частая ошибка: </br>
        <i>Я царь</i> —
        <i>I king</i> ❌</br>
        <i>Я голодный</i> —
        <i>I hungry</i> ❌</br>
        вместо I <strong>am</strong> a king and I <strong>am</strong> hungry ✅
      </p>
      <p>
        <strong>◀️ Мой совет:</strong> сомневаешься — переводи в прошлое (в прошлом всё проще):
        <i>Я <strong>был</strong> голодный</i> — тут же <i>"быть"</i> появляется. Вот и не забывай про него в
        настоящем времени в английском!
      </p>

      <h2 class="pt-4 text-2xl font-bold">О прошлом, настоящем и будущем 👈👇👉</h2>
      <p>
        Тут мы подходим к формам глагола «to be» — и ты можешь вспомнить
        таблицу со школы, но фиг с ней, с таблицей, — правило простое:
      </p>
      <ul class="space-y-2">
        <li>Единственное число — <strong>is</strong> (в прошлом <strong>was</strong>)</li>
        <li>Множественное число — <strong>are</strong> (в прошлом <strong>were</strong>)</li>
        <li>В будущем для всех — <strong>will be</strong></li>
      </ul>
      <p>
        Из этого правила выбиваются два случая в настоящем —
        <strong>I am</strong> и <strong>You</strong> [ты] <strong>are</strong>.
        Не анализируем — просто запоминаем.
      </p>
      ${Warning(`В английском разделение на «ты» и «вы» тоже было. Но слово
        <strong>Thou</strong> [ты] задеприкейтили. Поэтому ты, вы, Вы =
        <strong>you</strong>. За что, как социально неловкий человек, я
        благодарен.`)}
      <p>
        Ты же помнишь: знание и безошибочное использование — не одно и то же.
        Поэтому нужна тренировка. Проверим заодно и твою реакцию )
      </p>
      ${TaskButton(2)}
      <p>
        Доехал до конца? Молодец! Надеюсь, <strong>you aren’t exhausted</strong>!
      </p>

      <h2 class="pt-4 text-2xl font-bold">О проблемах 😟</h2>
      <p>
        Подведем итог. Когда мы находимся в определённом психологическом или физическом
        состоянии, говорим: <strong>I am <i>tired</i> | <i>sick</i> | <i>afraid</i></strong>.
      </p>
      <p>И тут возникают 2 проблемы у русскоговорящих:</p>
      <ol class="list-decimal space-y-2 pl-6">
        <li>
          В русском многие такие фразы выражают скорее действие, а не
          состояние: <i>Я <strong>устал</strong> | <strong>болею</strong> | <strong>боюсь</strong></i> — а в английском это передается через состояние:
         <i> Я <strong>уставший</strong> | <strong>больной</strong> | <strong>напуганный</strong>.</i>
        </li>
        <li>
          Даже если в голове держать «Я <i>уставший</i> | <i>больной</i> | <i>напуганный</i>», при
          переводе забывается <strong><i>to be</i></strong> , поскольку в русском <i>быть</i> пропускается в
          настоящем времени. Тут поможет перевод в «прошлое»: Я <strong>был</strong> <i>уставший</i> |
          <i>больной</i> | <i>напуганный</i>.
        </li>
      </ol>
      <p>
        Сорри за мои примеры (<i>уставший</i>, <i>больной</i> и <i>напуганный</i> 😂). Надеюсь, не
        жизненно.
      </p>

      <h2 class="pt-4 text-2xl font-bold">О кубике 🎲</h2>
      <p>
        Своим ученикам я пытаюсь донести ментальную модель: кубик, который
        имеет 6 граней — <strong><i>am</i></strong>, <strong><i>is</i></strong>,
        <strong><i>are</i></strong>, <strong><i>was</i></strong>, <strong><i>were</i></strong>,
        <strong><i>will be</i></strong>, — и мы крутим этот кубик в зависимости от
        времени и числа. Но, говоря на русском, зачастую мы смотрим под таким
        углом, что не видим первые три грани и забываем про их существование.
      </p>
      <p>Поэтому не забывай крутить кубик 😉</p>
      ${TaskButton(3)}
      <p>
        На сегодня с нас хватит. Внимательно следи за своим состоянием и не
        стесняйся о нём говорить вслух, а если делаешь это на английском, то не
        забывай про <i>to be</i>: <strong><i>I Groot</i></strong>,
        <strong><i>I hungry</i></strong> звучат для англоговорящих так же, как для нас
        <i>Я есть Грут</i> и <i>Я есть голодный</i>.
      </p>
    </article>
  `;
}

function App() {
  return `
    ${Header({ backHref: "/" })}
    <main>
      ${Hero()}
      ${Content()}
    </main>
  `;
}

document.querySelector("#app").innerHTML = App();

// Jump to an in-page anchor when arriving via a back-button link.
if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
