// Rewrites the "Recently updated repositories" section of README.md
// with the user's most recently pushed public repos.
// Runs in GitHub Actions on Node 20+ (built-in fetch, no dependencies).

import { readFile, writeFile } from "node:fs/promises";

const USERNAME = process.env.GH_USERNAME;
const TOKEN = process.env.GITHUB_TOKEN;
const LIMIT = 5;
const README = "README.md";
const START = "<!-- RECENT_REPOS:START -->";
const END = "<!-- RECENT_REPOS:END -->";

if (!USERNAME) throw new Error("GH_USERNAME is not set");

const res = await fetch(
  `https://api.github.com/users/${USERNAME}/repos?sort=pushed&per_page=30&type=owner`,
  {
    headers: {
      Accept: "application/vnd.github+json",
      ...(TOKEN && { Authorization: `Bearer ${TOKEN}` }),
    },
  },
);
if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);

const repos = (await res.json())
  // Skip forks, archived repos and the profile repo itself (it updates every run).
  .filter((r) => !r.fork && !r.archived && r.name.toLowerCase() !== USERNAME.toLowerCase())
  .slice(0, LIMIT);

const formatDate = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const lines = repos.map((r) => {
  const meta = [r.language && `\`${r.language}\``, `updated ${formatDate(r.pushed_at)}`]
    .filter(Boolean)
    .join(" · ");
  const desc = r.description ? ` — ${r.description}` : "";
  return `- **[${r.name}](${r.html_url})**${desc}  \n  <sub>${meta}</sub>`;
});

const readme = await readFile(README, "utf8");
const startIdx = readme.indexOf(START);
const endIdx = readme.indexOf(END);
if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
  throw new Error(`Markers ${START} / ${END} not found in ${README}`);
}

const updated =
  readme.slice(0, startIdx + START.length) + "\n" + lines.join("\n") + "\n" + readme.slice(endIdx);

if (updated === readme) {
  console.log("README already up to date.");
} else {
  await writeFile(README, updated);
  console.log(`Updated ${README} with ${repos.length} repos.`);
}
