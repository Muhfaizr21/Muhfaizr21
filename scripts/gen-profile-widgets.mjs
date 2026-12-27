#!/usr/bin/env node
/**
 * Generates self-hosted Tokyo Night SVG widgets from live GitHub API data:
 *   - assets/projects/<repo>.svg  (clickable Featured Project cards)
 *   - assets/trophies.svg         (GitHub Trophies row, zero 402/503 risk)
 *   - updates public repo count pill in assets/hero.svg
 *
 * Usage:
 *   GITHUB_TOKEN=... node scripts/gen-profile-widgets.mjs
 *   (falls back to `gh auth token` locally)
 */
import { writeFile, readFile, mkdir } from "node:fs/promises";
import { execSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PROJECTS_DIR = join(ROOT, "assets", "projects");
const TROPHIES_OUT = join(ROOT, "assets", "trophies.svg");
const TROPHIES_LIGHT_OUT = join(ROOT, "assets", "trophies-light.svg");
const HERO_PATHS = [join(ROOT, "assets", "hero.svg"), join(ROOT, "assets", "hero-light.svg")];

const USERNAME = process.env.GITHUB_USERNAME || process.env.GITHUB_REPOSITORY_OWNER || "Muhfaizr21";
const FONT = "'Segoe UI', Ubuntu, 'Helvetica Neue', Arial, sans-serif";

const LANG_COLORS = {
  JavaScript: "#f1e05a",
  TypeScript: "#3178c6",
  Python: "#3572A5",
  Go: "#00ADD8",
  HTML: "#e34c26",
  CSS: "#563d7c",
  SCSS: "#c6538c",
  PHP: "#777bb4",
  Blade: "#f7523f",
  Dart: "#00B4AB",
  "C++": "#f34b7d",
  Vue: "#41b883",
  Shell: "#89e051",
};

function getToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  try {
    return execSync("gh auth token", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

function escapeXml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapText(text, maxChars = 56, maxLines = 3) {
  const clean = String(text || "No description provided.").trim().replace(/\s+/g, " ");
  const words = clean.split(" ");
  const lines = [];
  let line = "";

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxChars) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) {
        let rest = word;
        let truncated = false;
        for (let j = i + 1; j < words.length; j++) {
          if ((rest + " " + words[j]).length <= maxChars - 1) {
            rest += " " + words[j];
          } else {
            truncated = true;
            break;
          }
        }
        lines.push(truncated ? `${rest}…` : rest);
        return lines;
      }
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function formatCompact(n) {
  if (n >= 1000) return `${(Math.round(n / 10) / 100).toFixed(2).replace(/\.?0+$/, "")}k`;
  return String(n);
}

const plural = (n, singular, plur = `${singular}s`) => `${n} ${n === 1 ? singular : plur}`;

function rankFor(value, thresholds) {
  for (const [min, rank, color, label] of thresholds) {
    if (value >= min) return { rank, color, label };
  }
  const [, rank, color, label] = thresholds[thresholds.length - 1];
  return { rank, color, label };
}

async function graphql(token, query) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": `${USERNAME}-profile-widgets`,
    },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) {
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
  }
  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

async function fetchOwnedLanguages(token) {
  const langs = new Set();
  for (let page = 1; page <= 5; page++) {
    const res = await fetch(
      `https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner&page=${page}`,
      {
        headers: {
          Authorization: token ? `Bearer ${token}` : undefined,
          "User-Agent": `${USERNAME}-profile-widgets`,
        },
      }
    );
    if (!res.ok) break;
    const repos = await res.json();
    if (!repos.length) break;
    for (const r of repos) {
      if (!r.fork && r.language) langs.add(r.language);
    }
    if (repos.length < 100) break;
  }
  return langs.size;
}

const THEMES = {
  dark: {
    cardBg1: "#1a1b27",
    cardBg2: "#151622",
    border: "#282c42",
    title: "#70a5fd",
    icon: "#bf91f3",
    desc: "#9aa5ce",
    pillBg: "#23253a",
    pillBorder: "#353959",
    pillText: "#a9b1d6",
    meta: "#c0caf5",
    muted: "#6b7280",
    cupFill: "#12131f",
    primary: "#e6edf3",
    star: "#e0af68",
    fork: "#7dcfff",
    mapAccent: (c) => c,
  },
  light: {
    cardBg1: "#ffffff",
    cardBg2: "#f6f8fa",
    border: "#d0d7de",
    title: "#0969da",
    icon: "#6D28D9",
    desc: "#57606a",
    pillBg: "#eef2f6",
    pillBorder: "#d0d7de",
    pillText: "#24292f",
    meta: "#1f2328",
    muted: "#6e7781",
    cupFill: "#ffffff",
    primary: "#1f2328",
    star: "#b45309",
    fork: "#0969da",
    mapAccent: (c) =>
      ({
        "#e0af68": "#b45309",
        "#bf91f3": "#6D28D9",
        "#70a5fd": "#0969da",
        "#38bdae": "#0f766e",
        "#9aa5ce": "#57606a",
        "#6b7280": "#6e7781",
      }[c] || c),
  },
};

function renderProjectCard(repo, mode = "dark") {
  const th = THEMES[mode];
  const W = 440;
  const H = 186;
  const lang = repo.primaryLanguage?.name || "Code";
  const langColor = repo.primaryLanguage?.color || LANG_COLORS[lang] || "#A78BFA";
  const descLines = wrapText(repo.description, 56, 3);
  const displayName = repo.name.length > 34 ? repo.name.slice(0, 33) + "…" : repo.name;
  const topics = (repo.repositoryTopics?.nodes || []).map((n) => n.topic.name).slice(0, 4);

  // Build non-overlapping topic pills
  let tx = 22;
  const pillSvg = [];
  for (const t of topics) {
    const pw = Math.round(t.length * 6.8 + 18);
    if (tx + pw > W - 20) break;
    pillSvg.push(
      `<rect x="${tx}" y="122" width="${pw}" height="21" rx="10.5" fill="${th.pillBg}" stroke="${th.pillBorder}" stroke-width="1"/>` +
        `<text x="${tx + pw / 2}" y="136.5" text-anchor="middle" font-family="${FONT}" font-size="10.5" font-weight="600" fill="${th.pillText}">${escapeXml(t)}</text>`
    );
    tx += pw + 7;
  }

  const starCount = repo.stargazerCount ?? 0;
  const forkCount = repo.forkCount ?? 0;
  const updatedDate = (repo.pushedAt || "").slice(0, 7);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeXml(repo.name)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${th.cardBg1}"/>
      <stop offset="1" stop-color="${th.cardBg2}"/>
    </linearGradient>
    <linearGradient id="top" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#7C3AED"/>
      <stop offset="1" stop-color="${escapeXml(langColor)}"/>
    </linearGradient>
  </defs>
  <rect x="0.75" y="0.75" width="${W - 1.5}" height="${H - 1.5}" rx="10" fill="url(#bg)" stroke="${th.border}" stroke-width="1.5"/>
  <rect x="16" y="1" width="${W - 32}" height="2.5" rx="1.25" fill="url(#top)"/>

  <!-- repo icon -->
  <g transform="translate(22 21)" fill="${th.icon}">
    <path fill-rule="evenodd" d="M2 2.5A2.5 2.5 0 014.5 0h8.75a.75.75 0 01.75.75v12.5a.75.75 0 01-.75.75h-2.5a.75.75 0 110-1.5h1.75v-2h-8a1 1 0 00-.714 1.7.75.75 0 01-1.072 1.05A2.495 2.495 0 012 11.5v-9zm10.5-1V9h-8c-.356 0-.694.074-1 .208V2.5a1 1 0 011-1h8z"/>
  </g>
  <text x="44" y="34" font-family="${FONT}" font-size="15.5" font-weight="700" fill="${th.title}">${escapeXml(displayName)}</text>

  <!-- description -->
  <g font-family="${FONT}" font-size="12" fill="${th.desc}">
    ${descLines.map((l, i) => `<text x="22" y="${60 + i * 18}">${escapeXml(l)}</text>`).join("\n    ")}
  </g>

  <!-- topic pills -->
  ${pillSvg.join("\n  ")}

  <!-- footer metadata -->
  <circle cx="28" cy="164" r="5" fill="${escapeXml(langColor)}"/>
  <text x="39" y="168" font-family="${FONT}" font-size="11.5" font-weight="600" fill="${th.meta}">${escapeXml(lang)}</text>

  <!-- star -->
  <g transform="translate(140 157)" fill="${th.star}">
    <path d="M7.2.4l1.9 3.9 4.3.6-3.1 3 .7 4.3-3.8-2-3.8 2 .7-4.3-3.1-3 4.3-.6L7.2.4z" transform="scale(0.88)"/>
  </g>
  <text x="157" y="168" font-family="${FONT}" font-size="11.5" fill="${th.desc}">${starCount}</text>

  <!-- fork -->
  <g transform="translate(194 157)" fill="${th.fork}">
    <path fill-rule="evenodd" d="M5 3.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm0 2.122a2.25 2.25 0 10-1.5 0v.878A2.25 2.25 0 005.75 8.5h1.5v2.128a2.251 2.251 0 101.5 0V8.5h1.5a2.25 2.25 0 002.25-2.25v-.878a2.25 2.25 0 10-1.5 0v.878a.75.75 0 01-.75.75h-4.5A.75.75 0 015 6.25v-.878z" transform="scale(0.8)"/>
  </g>
  <text x="210" y="168" font-family="${FONT}" font-size="11.5" fill="${th.desc}">${forkCount}</text>

  <text x="${W - 22}" y="168" text-anchor="end" font-family="${FONT}" font-size="11" fill="${th.muted}">${escapeXml(updatedDate ? `updated ${updatedDate}` : "")}</text>
</svg>
`;
}

function trophyCupSvg(cx, cy, color, rank, cupFill, isTopTier) {
  return `<g transform="translate(${cx - 24} ${cy})">
    <!-- soft glow -->
    <circle${isTopTier ? ' class="trophy-glow"' : ""} cx="24" cy="22" r="22" fill="${color}" opacity="0.14"/>
    <!-- laurel arcs -->
    <path d="M9 12 C4 20 5 30 12 37" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" opacity="0.75"/>
    <path d="M39 12 C44 20 43 30 36 37" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" opacity="0.75"/>
    <!-- cup handles -->
    <path d="M14 14 H10 C9 21 12 24 15 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
    <path d="M34 14 H38 C39 21 36 24 33 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
    <!-- cup body -->
    <path d="M14 10 H34 V20 C34 26 29.5 30 24 30 C18.5 30 14 26 14 20 Z" fill="${cupFill}" stroke="${color}" stroke-width="2"/>
    <!-- stem & base -->
    <rect x="22.5" y="30" width="3" height="6" fill="${color}"/>
    <rect x="17" y="36" width="14" height="3.2" rx="1.6" fill="${color}"/>
    <!-- rank letter -->
    <text x="24" y="23.5" text-anchor="middle" font-family="${FONT}" font-size="${rank.length > 1 ? "9.5" : "12"}" font-weight="800" fill="${color}">${escapeXml(rank)}</text>
  </g>`;
}

function renderTrophies(items, mode = "dark") {
  const th = THEMES[mode];
  const CW = 114;
  const CH = 128;
  const GAP = 12;
  const PAD = 6;
  const W = PAD * 2 + items.length * CW + (items.length - 1) * GAP;
  const H = PAD * 2 + CH;

  const cards = items.map((item, i) => {
    const x = PAD + i * (CW + GAP);
    const y = PAD;
    const c = th.mapAccent(item.color);
    const isTop = item.rank === "SS" || item.rank === "S";
    return `<g>
      <rect x="${x + 0.75}" y="${y + 0.75}" width="${CW - 1.5}" height="${CH - 1.5}" rx="10" fill="${th.cardBg1}" stroke="${th.border}" stroke-width="1.3"/>
      <rect x="${x + 18}" y="${y + 1}" width="${CW - 36}" height="2.2" rx="1.1" fill="${c}" opacity="0.88"/>
      <text x="${x + CW / 2}" y="${y + 22}" text-anchor="middle" font-family="${FONT}" font-size="11.5" font-weight="700" fill="${th.title}">${escapeXml(item.title)}</text>
      ${trophyCupSvg(x + CW / 2, y + 31, c, item.rank, th.cupFill, isTop)}
      <text x="${x + CW / 2}" y="${y + 92}" text-anchor="middle" font-family="${FONT}" font-size="11" font-weight="700" fill="${th.primary}">${escapeXml(item.subtitle)}</text>
      <text x="${x + CW / 2}" y="${y + 111}" text-anchor="middle" font-family="${FONT}" font-size="11.5" font-weight="700" fill="${c}">${escapeXml(item.value)}</text>
    </g>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="GitHub Trophies">
  <style>
    @keyframes trophyPulse { 0%, 100% { opacity: 0.12; } 50% { opacity: 0.3; } }
    .trophy-glow { animation: trophyPulse 3.2s ease-in-out infinite; }
    @media (prefers-reduced-motion: reduce) { .trophy-glow { animation: none; } }
  </style>
  ${cards.join("\n  ")}
</svg>
`;
}

async function main() {
  const token = getToken();
  if (!token) {
    throw new Error("Missing GITHUB_TOKEN (and `gh auth token` failed).");
  }

  const query = `{
    user(login: "${USERNAME}") {
      createdAt
      followers { totalCount }
      repositories(ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) { totalCount }
      contributionsCollection {
        totalCommitContributions
        restrictedContributionsCount
        totalRepositoryContributions
        contributionCalendar { totalContributions }
      }
      pinnedItems(first: 6, types: REPOSITORY) {
        nodes {
          ... on Repository {
            name
            description
            url
            stargazerCount
            forkCount
            pushedAt
            primaryLanguage { name color }
            repositoryTopics(first: 5) { nodes { topic { name } } }
          }
        }
      }
    }
  }`;

  const data = await graphql(token, query);
  const user = data.user;
  const distinctLangs = await fetchOwnedLanguages(token);

  // 1. Featured Projects cards (individual clickable SVGs)
  await mkdir(PROJECTS_DIR, { recursive: true });
  const pinned = (user.pinnedItems?.nodes || []).filter((n) => n?.name);
  for (const repo of pinned) {
    await writeFile(join(PROJECTS_DIR, `${repo.name}.svg`), renderProjectCard(repo, "dark"), "utf8");
    await writeFile(join(PROJECTS_DIR, `${repo.name}-light.svg`), renderProjectCard(repo, "light"), "utf8");
  }

  // 2. Trophies card
  const reposCount = user.repositories.totalCount;
  const totalContrib = user.contributionsCollection.contributionCalendar.totalContributions;
  const totalCommits =
    user.contributionsCollection.totalCommitContributions +
    user.contributionsCollection.restrictedContributionsCount;
  const yearlyRepos = user.contributionsCollection.totalRepositoryContributions;
  const followersCount = user.followers.totalCount;
  const years = Math.max(
    1,
    Math.floor((Date.now() - new Date(user.createdAt).getTime()) / (365.25 * 24 * 3600 * 1000))
  );

  const trophyDefs = [
    {
      title: "Repositories",
      value: plural(reposCount, "repo"),
      ...rankFor(reposCount, [
        [80, "SS", "#e0af68", "Super Repo"],
        [50, "S", "#bf91f3", "Repo Master"],
        [30, "A", "#70a5fd", "Repo Builder"],
        [15, "B", "#38bdae", "Active Dev"],
        [0, "C", "#9aa5ce", "Starter"],
      ]),
    },
    {
      title: "Contributions",
      value: formatCompact(totalContrib),
      ...rankFor(totalContrib, [
        [2000, "SS", "#e0af68", "Hyper Active"],
        [1000, "S", "#bf91f3", "Super Active"],
        [500, "A", "#70a5fd", "Consistent"],
        [200, "B", "#38bdae", "Regular"],
        [0, "C", "#9aa5ce", "Riser"],
      ]),
    },
    {
      title: "Commits",
      value: formatCompact(totalCommits),
      ...rankFor(totalCommits, [
        [2000, "SS", "#e0af68", "Commit King"],
        [1000, "S", "#bf91f3", "Committer"],
        [500, "A", "#70a5fd", "Shipper"],
        [200, "B", "#38bdae", "Coder"],
        [0, "C", "#9aa5ce", "First Push"],
      ]),
    },
    {
      title: "Yearly Repos",
      value: `${yearlyRepos} new`,
      ...rankFor(yearlyRepos, [
        [40, "S", "#bf91f3", "Prolific"],
        [20, "A", "#70a5fd", "Creator"],
        [10, "B", "#38bdae", "Builder"],
        [5, "C", "#9aa5ce", "Maker"],
        [0, "D", "#6b7280", "Starter"],
      ]),
    },
    {
      title: "MultiLang",
      value: plural(distinctLangs, "lang"),
      ...rankFor(distinctLangs, [
        [10, "SS", "#e0af68", "Polyglot"],
        [8, "S", "#bf91f3", "Rainbow Dev"],
        [5, "A", "#70a5fd", "Multi-Stack"],
        [3, "B", "#38bdae", "Versatile"],
        [0, "C", "#9aa5ce", "Focused"],
      ]),
    },
    {
      title: "Experience",
      value: plural(years, "year"),
      ...rankFor(years, [
        [5, "S", "#bf91f3", "Veteran"],
        [4, "A", "#70a5fd", "Seasoned"],
        [2, "B", "#38bdae", "Builder"],
        [1, "C", "#9aa5ce", "Explorer"],
        [0, "D", "#6b7280", "New Dev"],
      ]),
    },
    {
      title: "Followers",
      value: plural(followersCount, "dev"),
      ...rankFor(followersCount, [
        [100, "S", "#bf91f3", "Influencer"],
        [50, "A", "#70a5fd", "Well Known"],
        [20, "B", "#38bdae", "Growing"],
        [5, "C", "#9aa5ce", "Connected"],
        [0, "D", "#6b7280", "Rising"],
      ]),
    },
  ].map((t) => ({
    title: t.title,
    value: t.value,
    rank: t.rank,
    color: t.color,
    subtitle: t.label,
  }));

  await writeFile(TROPHIES_OUT, renderTrophies(trophyDefs, "dark"), "utf8");
  await writeFile(TROPHIES_LIGHT_OUT, renderTrophies(trophyDefs, "light"), "utf8");

  // 3. Keep hero.svg & hero-light.svg public repo count in sync
  for (const heroPath of HERO_PATHS) {
    try {
      const hero = await readFile(heroPath, "utf8");
      const updatedHero = hero.replace(/\d+\s+Public Repos · Polindra/, `${reposCount} Public Repos · Polindra`);
      if (updatedHero !== hero) {
        await writeFile(heroPath, updatedHero, "utf8");
      }
    } catch {
      // ignore if hero file missing
    }
  }

  console.log(
    `Generated ${pinned.length} project cards + trophies.svg ` +
      `(repos=${reposCount}, contrib=${totalContrib}, commits=${totalCommits}, yearlyRepos=${yearlyRepos}, langs=${distinctLangs}, yrs=${years}, followers=${followersCount})`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
