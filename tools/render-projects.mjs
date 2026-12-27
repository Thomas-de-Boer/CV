// Writes the projects from assets/projects.json into a page as plain HTML,
// between <!-- projects:start --> and <!-- projects:end -->, so the projects are
// readable without JavaScript (search engines, AI crawlers). With JavaScript,
// assets/site.js replaces them on load, so keep the markup in step with
// projectText() there. English text, the page's default language.
//
// Usage, from the repository root: node tools/render-projects.mjs [page.html]
// (default: index.html). No dependencies.
import { readFileSync, writeFileSync } from "node:fs";

const page = process.argv[2] ?? "index.html";
const MAX_PROJECTS = 6; // same as assets/site.js

const escape = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function project(repo) {
  const topics = (repo.topics || []).slice(0, 4).filter((topic) => topic !== repo.language?.toLowerCase());
  const meta = [repo.language, ...topics].filter(Boolean).join(", ");
  const link = (href, text) => (href ? `<a href="${escape(href)}" rel="noopener">${text}</a> ` : "");
  return (
    `<article class="project">` +
    (repo.image ? `<img alt="" loading="lazy" src="${escape(repo.image)}">` : "") +
    `<h3>${escape(repo.name)}</h3><p class="desc">${escape(repo.description || "No description yet.")}</p>` +
    (meta ? `<p class="meta">${escape(meta)}</p>` : "") +
    `<p class="links">${link(repo.url, "View on GitHub")}${link(repo.website, "Visit website")}</p></article>`
  );
}

const repos = JSON.parse(readFileSync("assets/projects.json", "utf8")).slice(0, MAX_PROJECTS);
const list = repos.map(project);

const html = readFileSync(page, "utf8");
const pattern = /<!-- projects:start -->[\s\S]*?<!-- projects:end -->/;
if (!pattern.test(html)) {
  console.error(`${page}: no <!-- projects:start --> ... <!-- projects:end --> markers found.`);
  process.exit(1);
}
const block = `<!-- projects:start -->\n    ${list.join("\n    ")}\n    <!-- projects:end -->`;
writeFileSync(page, html.replace(pattern, () => block));
console.log(`Wrote ${repos.length} projects into ${page}`);
