// The parts of the manual that need a script: search, theme, menu, large pictures and films.

const byId = (id) => document.getElementById(id);

// -----------------------------------------------------------------------------
// Theme: the same as in the app
// -----------------------------------------------------------------------------

const themeKey = document.querySelector("script[data-theme-key]").dataset.themeKey;
const showTheme = (theme) => {
  document.documentElement.dataset.theme = theme === "dark" ? "dark" : "light";
};
byId("theme-button").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  showTheme(theme);
  localStorage.setItem(themeKey, theme);
});
addEventListener("storage", ({ key, newValue }) => {
  if (key === themeKey) {
    showTheme(newValue);
  }
});

// -----------------------------------------------------------------------------
// Menu on small screens
// -----------------------------------------------------------------------------

const menu = byId("menu");
const menuButton = byId("menu-button");
menuButton.addEventListener("click", () => {
  const isOpen = menu.classList.toggle("open");
  menuButton.setAttribute("aria-expanded", String(isOpen));
});
document.addEventListener("click", ({ target }) => {
  if (!menu.contains(target) && target !== menuButton) {
    menu.classList.remove("open");
    menuButton.setAttribute("aria-expanded", "false");
  }
});
menu.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });

// -----------------------------------------------------------------------------
// Search
// -----------------------------------------------------------------------------

const MOST_FOUND = 12;
const SNIPPET_BEFORE = 40;
const SNIPPET_LENGTH = 130;
const POINTS = { page: 6, heading: 10, headingStart: 6, text: 1 };

const input = byId("search");
const list = byId("found");
let entries = null;
let chosen = 0;

async function loadEntries() {
  entries ??= fetch("search.json").then((answer) => answer.json());
  return entries;
}

const wordsOf = (text) => text.toLowerCase().split(/\s+/).filter(Boolean);

/** How well a part of the manual fits. 0 when one of the words is nowhere in it. */
function pointsFor(entry, words) {
  const [page, heading, text] = [entry.page, entry.heading, entry.text].map((t) => t.toLowerCase());
  let points = 0;
  for (const word of words) {
    const found =
      (page.includes(word) ? POINTS.page : 0) +
      (heading.includes(word) ? POINTS.heading : 0) +
      (heading.split(/\W+/).some((w) => w.startsWith(word)) ? POINTS.headingStart : 0) +
      (text.includes(word) ? POINTS.text : 0);
    if (found === 0) {
      return 0;
    }
    points += found;
  }
  return points + (text.includes(words.join(" ")) ? POINTS.page : 0);
}

/** Text with the words in bold, made of nodes so that nothing in it is read as HTML. */
function withMarks(text, words) {
  const escaped = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return text.split(new RegExp(`(${escaped.join("|")})`, "gi")).map((part, i) => {
    if (i % 2 === 0) {
      return part;
    }
    const mark = document.createElement("mark");
    mark.textContent = part;
    return mark;
  });
}

function snippetOf(text, words) {
  const at = Math.max(0, ...words.map((word) => text.toLowerCase().indexOf(word)).filter((i) => i >= 0).slice(0, 1));
  const start = at < SNIPPET_BEFORE ? 0 : text.indexOf(" ", at - SNIPPET_BEFORE) + 1;
  return `${start > 0 ? "… " : ""}${text.slice(start, start + SNIPPET_LENGTH)}${text.length > start + SNIPPET_LENGTH ? " …" : ""}`;
}

function choose(index) {
  const items = [...list.querySelectorAll("a")];
  chosen = items.length ? (index + items.length) % items.length : 0;
  items.forEach((item, i) => {
    item.setAttribute("aria-selected", String(i === chosen));
  });
  items[chosen]?.scrollIntoView({ block: "nearest" });
}

function close() {
  list.hidden = true;
  input.setAttribute("aria-expanded", "false");
}

async function search() {
  const words = wordsOf(input.value);
  if (words.length === 0) {
    close();
    return;
  }

  const all = await loadEntries();
  const found = all
    .map((entry) => ({ entry, points: pointsFor(entry, words) }))
    .filter(({ points }) => points > 0)
    .toSorted((a, b) => b.points - a.points)
    .slice(0, MOST_FOUND);
  // Something else may have been typed while the texts were on their way.
  if (words.join() !== wordsOf(input.value).join()) {
    return;
  }

  list.replaceChildren(
    ...found.map(({ entry }) => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = entry.url;
      link.role = "option";
      const title = document.createElement("b");
      title.append(...withMarks(entry.heading, words));
      const page = document.createElement("small");
      page.textContent = entry.heading === entry.page ? "" : entry.page;
      const text = document.createElement("span");
      text.append(...withMarks(snippetOf(entry.text, words), words));
      link.append(title, page, text);
      link.addEventListener("click", close);
      item.append(link);
      return item;
    }),
  );
  if (found.length === 0) {
    const item = document.createElement("li");
    item.className = "nothing";
    item.textContent = "Nothing found. Try fewer or other words.";
    list.append(item);
  }
  list.hidden = false;
  input.setAttribute("aria-expanded", "true");
  choose(0);
}

input.addEventListener("focus", () => void loadEntries());
input.addEventListener("input", () => void search());
input.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    choose(chosen + (event.key === "ArrowDown" ? 1 : -1));
  } else if (event.key === "Enter") {
    list.querySelectorAll("a")[chosen]?.click();
  } else if (event.key === "Escape") {
    close();
    input.blur();
  }
});
document.addEventListener("click", ({ target }) => {
  if (!target.closest(".search")) {
    close();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !(event.target instanceof HTMLInputElement)) {
    event.preventDefault();
    input.focus();
    input.select();
  }
});

// -----------------------------------------------------------------------------
// Pictures and films
// -----------------------------------------------------------------------------

const PART_OF_SCREEN = 0.94;
const large = document.createElement("dialog");
large.className = "large";
large.addEventListener("click", () => large.close());
document.body.append(large);

for (const frame of document.querySelectorAll("figure .frame")) {
  frame.addEventListener("click", () => {
    const copy = frame.cloneNode(true);
    const { w, h } = frame.dataset;
    const scale = Math.min((innerWidth * PART_OF_SCREEN) / w, (innerHeight * PART_OF_SCREEN) / h);
    copy.style.maxWidth = "none";
    copy.style.width = `${w * Math.min(scale, 1.5)}px`;
    copy.setAttribute("aria-label", "Close");
    large.replaceChildren(copy);
    large.showModal();
  });
}

/** Films play while they are in view, unless the reader wants less movement. */
const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const watcher = new IntersectionObserver(
  (changes) => {
    for (const { target, isIntersecting } of changes) {
      if (isIntersecting) {
        target.play().catch(() => undefined);
      } else {
        target.pause();
      }
    }
  },
  { threshold: 0.5 },
);
if (!isCalm) {
  for (const film of document.querySelectorAll("video")) {
    watcher.observe(film);
  }
}

// -----------------------------------------------------------------------------
// Contents beside the text, and the filter of the symbols page
// -----------------------------------------------------------------------------

const links = new Map(
  [...document.querySelectorAll(".contents a")].map((link) => [link.getAttribute("href").slice(1), link]),
);
const headings = [...links.keys()].map(byId).filter(Boolean);
const TOP_PX = 120;
function showPlace() {
  const current = headings.filter((h) => h.getBoundingClientRect().top < TOP_PX).at(-1) ?? headings[0];
  for (const [id, link] of links) {
    link.classList.toggle("current", id === current?.id);
  }
}
if (headings.length > 0) {
  addEventListener("scroll", showPlace, { passive: true });
  showPlace();
}

const filter = byId("symbol-filter");
filter?.addEventListener("input", () => {
  const words = wordsOf(filter.value);
  for (const section of document.querySelectorAll(".symbols")) {
    const tiles = [...section.querySelectorAll("li")];
    for (const tile of tiles) {
      tile.hidden = !words.every((word) => tile.dataset.words.includes(word));
    }
    section.hidden = tiles.every((tile) => tile.hidden);
  }
});
