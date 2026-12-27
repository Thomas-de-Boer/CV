// The CV page: language, theme, projects and the timeline. No framework.
// The scenes live in js/: ice.js (opening), board.js (chess), court.js (badminton).
import { iceTable } from "./js/ice.js";
import { badminton } from "./js/court.js";
import { snapSections } from "./js/snap.js";

const MAX_PROJECTS = 6; // same as tools/render-projects.mjs

const STRINGS = {
  en: {
    skip: "Skip to content",
    navProjects: "Projects", navNN: "Neural network", navWork: "Work & school", navMore: "Other",
    mainNav: "Main", langLabel: "Language", darkLabel: "Dark mode",
    intro: "I’m a second-year Software Development student (MBO 4) at Nova College. I’m most interested in backend work: databases and how systems fit together. I’m looking for a final internship from August 2027.",
    langs: "I’ve worked in Java, Python, C#, Rust and JavaScript, and I’m still trying a bit of everything.",
    projectsNote: "This list updates automatically from the projects I pin on GitHub.",
    pick: "Every piece in ivory is a project. Pick one.", back: "Back to the board",
    viewGh: "View on GitHub", visitSite: "Visit website",
    noDesc: "No description yet.",
    allDesc: "All my public repositories are on my GitHub profile.", allLink: "Open my GitHub profile",
    nnTitle: "A neural network I wrote from scratch",
    nnBody: "It’s written in Rust without any machine learning libraries and runs in your browser as WebAssembly. Draw a digit on the pad and you can see what each layer does before it guesses.",
    openDemo: "Open the full demo",
    clear: "Clear", pad: "Drawing pad", input: "Draw a digit here (0–9)", guess: "Guess",
    demoError: "The demo could not load here. Open the full demo instead.",
    wsBody: "I want to grow into backend development, databases and systems architecture, and later on AI and machine learning.",
    school: "School", work: "Work", now: "now",
    nova: "Nova College, second year", prevSchool: "Dali College", level: "Mavo",
    vomarRole: "Part-time shelf stocker and cashier", motiRole: "Internship (blokstage), working on a planning tool",
    cert: "Certificate", certName: "Cambridge First Certificate in English (C1)",
    badminton: "Badminton", club: "Playing in competition since 2024",
    shuttle: "Hit the shuttlecock", rallyHint: "Hit it over the net", rallyBest: "Best rally",
    chess: "Chess", chessLine: "I love to play chess",
    other: "Other", aiTitle: "Building with AI", aiLine: "I like making things together with AI tools. This site is one of them.",
    contactBody: "Email is the easiest way to reach me."
  },
  nl: {
    skip: "Naar de inhoud",
    navProjects: "Projecten", navNN: "Neuraal netwerk", navWork: "Werk & school", navMore: "Overig",
    mainNav: "Hoofdmenu", langLabel: "Taal", darkLabel: "Donkere modus",
    intro: "Ik ben tweedejaars student Software Development (MBO 4) aan het Nova College. Ik ben het meest geïnteresseerd in backend: databases en hoe systemen in elkaar grijpen. Vanaf augustus 2027 zoek ik een eindstage.",
    langs: "Ik heb gewerkt met Java, Python, C#, Rust en JavaScript, en ik probeer nog van alles uit.",
    projectsNote: "Deze lijst wordt automatisch bijgewerkt met de projecten die ik op GitHub vastzet.",
    pick: "Elk ivoren stuk is een project. Kies er een.", back: "Terug naar het bord",
    viewGh: "Bekijk op GitHub", visitSite: "Bekijk website",
    noDesc: "Nog geen beschrijving.",
    allDesc: "Al mijn openbare repositories staan op mijn GitHub-profiel.", allLink: "Open mijn GitHub-profiel",
    nnTitle: "Een neuraal netwerk dat ik zelf heb geschreven",
    nnBody: "Het is geschreven in Rust zonder machine-learning-libraries en draait als WebAssembly in je browser. Teken een cijfer en je ziet wat elke laag doet voordat het een gok doet.",
    openDemo: "Open de volledige demo",
    clear: "Wissen", pad: "Tekenvlak", input: "Teken hier een cijfer (0–9)", guess: "Gok",
    demoError: "De demo kon hier niet laden. Open in plaats daarvan de volledige demo.",
    wsBody: "Ik wil verder in backend-development, databases en systeemarchitectuur, en later ook AI en machine learning.",
    school: "Opleiding", work: "Werk", now: "nu",
    nova: "Nova College, tweede jaar", prevSchool: "Dali College", level: "Mavo",
    vomarRole: "Bijbaan als vakkenvuller en kassamedewerker", motiRole: "Blokstage, werk aan een planningstool",
    cert: "Certificaat", certName: "Cambridge First Certificate in English (C1)",
    badminton: "Badminton", club: "Speel competitie sinds 2024",
    shuttle: "Sla de shuttle", rallyHint: "Sla hem over het net", rallyBest: "Beste rally",
    chess: "Schaken", chessLine: "Ik schaak graag",
    other: "Overig", aiTitle: "Bouwen met AI", aiLine: "Ik maak graag dingen samen met AI-tools. Deze site is er één van.",
    contactBody: "Mailen is de makkelijkste manier om me te bereiken."
  }
};

const root = document.documentElement;
const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let lang = root.lang === "nl" ? "nl" : "en";

function remember(key, value) {
  try { localStorage.setItem(key, value); } catch { /* private mode: just don't persist */ }
}

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

// --------------------------------------------------------------- language

function applyLang() {
  const t = STRINGS[lang];
  root.lang = lang;
  for (const node of document.querySelectorAll("[data-i18n]")) {
    const text = t[node.dataset.i18n];
    if (text !== undefined) node.textContent = text;
  }
  for (const node of document.querySelectorAll("[data-i18n-aria-label]")) {
    const text = t[node.dataset.i18nAriaLabel];
    if (text !== undefined) node.setAttribute("aria-label", text);
  }
  for (const button of document.querySelectorAll("[data-lang]")) {
    button.setAttribute("aria-pressed", String(button.dataset.lang === lang));
  }
  renderProjects();
}

for (const button of document.querySelectorAll("[data-lang]")) {
  button.addEventListener("click", () => {
    lang = button.dataset.lang;
    remember("cv-lang", lang);
    applyLang();
  });
}

// ------------------------------------------------------------------ theme

const themeToggle = $("theme-toggle");
const isDark = () => root.classList.contains("t-dark");

function syncTheme() {
  themeToggle.setAttribute("aria-checked", String(isDark()));
  document.querySelector('meta[name="theme-color"]').content = isDark() ? "#12122b" : "#ffffff";
}
themeToggle.addEventListener("click", () => {
  const next = isDark() ? "light" : "dark";
  root.className = "t-" + next;
  remember("cv-theme", next);
  syncTheme();
});

// --------------------------------------------------------------- projects

const chess = $("projects");
const chosenBox = $("chess-project");
let repos = null; // null = still loading, [] = none / failed
let board = null;
let chosen = -1;
let pieceButtons = [];
let swap = null; // the pending change of text

/** One project as text. Keep the markup in step with tools/render-projects.mjs. */
function projectText(repo) {
  const t = STRINGS[lang];
  const nodes = [];
  // The picture set on GitHub (repository Settings → Social preview), if any.
  if (repo.image) {
    const img = el("img");
    img.alt = "";
    img.loading = "lazy";
    img.addEventListener("error", () => img.remove());
    img.src = repo.image;
    nodes.push(img);
  }
  nodes.push(el("h3", "", repo.name), el("p", "desc", repo.description || t.noDesc));
  const topics = (repo.topics || []).slice(0, 4).filter((topic) => topic !== repo.language?.toLowerCase());
  const meta = [repo.language, ...topics].filter(Boolean);
  if (meta.length) nodes.push(el("p", "meta", meta.join(", ")));
  const links = el("p", "links");
  for (const [href, text] of [[repo.url, t.viewGh], [repo.website, t.visitSite]]) {
    if (!href) continue;
    const link = el("a", "", text);
    link.href = href;
    link.rel = "noopener";
    links.append(link, " ");
  }
  nodes.push(links);
  return nodes;
}

function renderProjects() {
  // Until the list has loaded, keep what was written into the page at build time.
  if (!repos?.length) return;
  $("project-list").replaceChildren(...repos.map((repo) => el("article", "project", ...projectText(repo))));
  showChosen();
}

/** Fills in the text beside the board for the current choice. */
function showChosen() {
  $("chess-intro").hidden = chosen >= 0;
  chosenBox.hidden = chosen < 0;
  pieceButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === chosen)));
  if (chosen < 0) return;
  const back = el("button", "back", STRINGS[lang].back);
  back.type = "button";
  back.addEventListener("click", () => choose(-1));
  chosenBox.replaceChildren(...projectText(repos[chosen]), back);
}

/** Pick a piece by its index, or -1 for the whole board. */
function choose(index) {
  const previous = chosen;
  chosen = index === chosen ? -1 : index;
  pieceButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === chosen)));
  if (chosen < 0 && previous >= 0) pieceButtons[previous].focus({ preventScroll: true });
  board?.show(chosen);
  if (still) { showChosen(); return; }

  // The old text leaves as the camera sets off; the new text arrives as it slows down.
  const leaving = [...$("chess-intro").children, ...chosenBox.children];
  gsap.killTweensOf(leaving);
  gsap.to(leaving, { opacity: 0, duration: 0.35, ease: "power1.in", overwrite: true });
  swap?.kill();
  swap = gsap.delayedCall(0.6, () => {
    showChosen();
    const box = chosen < 0 ? $("chess-intro") : chosenBox;
    gsap.fromTo(box.children, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.9, stagger: 0.07, ease: "power2.out", overwrite: true, clearProps: "opacity,transform" });
  });
}
chess.addEventListener("keydown", (e) => { if (e.key === "Escape" && chosen >= 0) choose(-1); });

function hasWebGL() {
  try { return Boolean(document.createElement("canvas").getContext("webgl2")); } catch { return false; }
}

/** Three.js is large, so it only loads when the visitor gets near the board. */
function setUpBoard() {
  if (!repos.length || !window.gsap || !hasWebGL()) return;
  chess.classList.add("has-board");
  pieceButtons = repos.map((repo, i) => {
    const button = el("button", "", repo.name);
    button.type = "button";
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => choose(i));
    button.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") board?.hover(i); });
    button.addEventListener("pointerleave", () => board?.hover(-1));
    return button;
  });
  $("pieces").replaceChildren(...pieceButtons);
  new IntersectionObserver(async ([entry], observer) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    try {
      const { createBoard } = await import("./js/board.js");
      board = await createBoard($("board"), repos.length, { onPick: choose, still });
      if (chosen >= 0) board.show(chosen);
    } catch (error) {
      console.warn("The chessboard could not start; showing the projects as a list.", error);
      chosen = -1;
      showChosen();
      chess.classList.remove("has-board");
    }
  }, { rootMargin: "900px" }).observe(chess);
}

// assets/projects.json holds the repositories pinned on the GitHub profile.
// It is refreshed on every deploy (see tools/update-projects.sh).
async function loadProjects() {
  try {
    const response = await fetch("assets/projects.json");
    if (!response.ok) throw new Error("projects.json: HTTP " + response.status);
    repos = (await response.json()).slice(0, MAX_PROJECTS);
  } catch (error) {
    console.warn("Could not load the projects.", error);
    repos = [];
  }
  renderProjects();
  setUpBoard();
}

// --------------------------------------------------------------- timeline

/** Puts every bar on one year axis. "Now" runs to the end of the current year. */
function timeline() {
  const section = $("about");
  const thisYear = new Date().getFullYear();
  const bars = [...section.querySelectorAll(".bars li")].map((node) => {
    const from = Number(node.dataset.from);
    const to = node.dataset.to ? Number(node.dataset.to) : thisYear + 1;
    return { node, from, to: Math.max(to, from + 1) };
  });
  const first = Math.min(...bars.map((bar) => bar.from));
  const end = Math.max(...bars.map((bar) => bar.to));

  // Years are equally wide, except where a short entry needs room for its text.
  const NEEDED = 2.6;
  const widths = Array.from({ length: end - first }, () => 1);
  for (const { from, to } of bars) {
    const span = widths.slice(from - first, to - first);
    const total = span.reduce((sum, width) => sum + width, 0);
    if (total < NEEDED) span.forEach((width, i) => { widths[from - first + i] = (width * NEEDED) / total; });
  }
  const columns = widths.map((width) => "minmax(0, " + width + "fr)").join(" ");

  $("years").replaceChildren(...widths.map((_, i) => el("span", "", String(first + i))));
  const wide = matchMedia("(min-width: 901px)");
  function place() {
    for (const row of section.querySelectorAll(".years, .bars")) row.style.gridTemplateColumns = wide.matches ? columns : "";
    for (const list of section.querySelectorAll(".bars")) {
      const rows = []; // where each row is free again; entries that overlap go below each other
      const own = bars.filter((bar) => bar.node.parentElement === list).sort((x, y) => x.from - y.from);
      own.forEach((bar, i) => {
        let row = rows.findIndex((free) => free <= bar.from);
        if (row < 0) row = rows.length;
        rows[row] = bar.to;
        bar.node.style.gridArea = wide.matches ? [row + 1, bar.from - first + 1, row + 2, bar.to - first + 1].join(" / ") : "";
        bar.node.classList.toggle("is-first", i === 0);
        bar.node.classList.toggle("is-last", i === own.length - 1);
      });
    }
  }
  place();
  wide.addEventListener("change", place);
  section.classList.add("on-axis");
}

// ------------------------------------------------------------------ start

syncTheme();
applyLang();
timeline();
loadProjects();
document.fonts.load("900 100px Gabarito").finally(() => iceTable($("ice"), still));
// The court needs gsap; if that did not load, it is simply a court without a shuttle.
if (window.gsap) badminton($("court"), still);
if (!still) snapSections([...document.querySelectorAll("main > section, footer")], () => document.querySelector(".is-playing, .is-drawing"));
