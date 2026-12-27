#!/usr/bin/env node
/**
 * Generates a compact Tokyo Night rounded-square tech icon wall SVG
 * inspired by skillicons.dev, self-hosted inside the repo so it never fails.
 * Run: node scripts/gen-tech-icons.mjs
 */
import { writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DARK = join(ROOT, "assets", "tech-icons.svg");
const OUT_LIGHT = join(ROOT, "assets", "tech-icons-light.svg");

// 30 verified technologies from Muhfaizr21's owned repositories -> exact 10 x 3 grid
const ICONS = [
  // Row 1: Core Languages & Markup
  { slug: "javascript", label: "JavaScript", bg: "#1f1d14", border: "#5a4d1a", color: "#F7DF1E" },
  { slug: "typescript", label: "TypeScript", bg: "#132033", border: "#244775", color: "#3178C6" },
  { slug: "python", label: "Python", bg: "#142230", border: "#2a4968", color: "#4B8BBE" },
  { slug: "go", label: "Go", bg: "#10232b", border: "#1a5266", color: "#00ADD8" },
  { slug: "php", label: "PHP", bg: "#1b1c2e", border: "#3d406b", color: "#9296d6" },
  { slug: "dart", label: "Dart", bg: "#10232c", border: "#1b556e", color: "#01A4E8" },
  { slug: "cplusplus", label: "C++", bg: "#132033", border: "#244b7a", color: "#5C9CE6" },
  { slug: "html5", label: "HTML5", bg: "#291813", border: "#663222", color: "#E34F26" },
  { slug: "css", label: "CSS3", bg: "#132033", border: "#244775", color: "#3898FF" },
  { slug: "tailwindcss", label: "Tailwind CSS", bg: "#10252b", border: "#1a5966", color: "#38BDF8" },

  // Row 2: Frontend, Mobile & Backend
  { slug: "react", label: "React", bg: "#12242c", border: "#215569", color: "#61DAFB" },
  { slug: "nextdotjs", label: "Next.js", bg: "#181a26", border: "#3a3f5c", color: "#f4f4f5" },
  { slug: "vuedotjs", label: "Vue.js", bg: "#122620", border: "#235947", color: "#4FC08D" },
  { slug: "vite", label: "Vite", bg: "#1e1730", border: "#483278", color: "#A78BFA" },
  { slug: "flutter", label: "Flutter", bg: "#112233", border: "#1f4d78", color: "#47C5FB" },
  { slug: "nodedotjs", label: "Node.js", bg: "#152418", border: "#2c5933", color: "#6CC24A" },
  { slug: "express", label: "Express", bg: "#1a1b27", border: "#3b405c", color: "#e6edf3" },
  { slug: "laravel", label: "Laravel", bg: "#2b1514", border: "#6e2924", color: "#FF3B30" },
  { slug: "fastapi", label: "FastAPI", bg: "#102623", border: "#1b5e54", color: "#00BFA5" },
  { slug: "flask", label: "Flask", bg: "#1a1b27", border: "#3b405c", color: "#d8dee9" },

  // Row 3: AI/ML, Data & Tooling
  { slug: "tensorflow", label: "TensorFlow", bg: "#291b11", border: "#6b3d1a", color: "#FF8F33" },
  { slug: "pytorch", label: "PyTorch", bg: "#291713", border: "#692e22", color: "#EE4C2C" },
  { slug: "scikitlearn", label: "scikit-learn", bg: "#261d14", border: "#614424", color: "#F7931E" },
  { slug: "opencv", label: "OpenCV", bg: "#1c1630", border: "#463480", color: "#8B75FF" },
  { slug: "postgresql", label: "PostgreSQL", bg: "#141f33", border: "#28467a", color: "#6095F0" },
  { slug: "supabase", label: "Supabase", bg: "#11261e", border: "#215c45", color: "#3ECF8E" },
  { slug: "mysql", label: "MySQL", bg: "#13202b", border: "#264966", color: "#5CA3D6" },
  { slug: "mongodb", label: "MongoDB", bg: "#142618", border: "#295c34", color: "#4DB33D" },
  { slug: "docker", label: "Docker", bg: "#122130", border: "#224b73", color: "#2496ED" },
  { slug: "git", label: "Git", bg: "#291713", border: "#692d20", color: "#F05032" },
];

async function fetchIconPath(slug) {
  const urls = [
    `https://cdn.jsdelivr.net/npm/simple-icons@latest/icons/${slug}.svg`,
    `https://unpkg.com/simple-icons@latest/icons/${slug}.svg`,
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const svg = await res.text();
      const match = svg.match(/\sd="([^"]+)"/);
      if (match) return match[1];
    } catch {
      // try next mirror
    }
  }
  return null;
}

const COLS = 10;
const SIZE = 60;
const GAP = 14;
const PAD_X = 20;
const PAD_Y = 14;
const ROWS = Math.ceil(ICONS.length / COLS);
const WIDTH = PAD_X * 2 + COLS * SIZE + (COLS - 1) * GAP;
const HEIGHT = PAD_Y * 2 + ROWS * SIZE + (ROWS - 1) * GAP;

const results = await Promise.all(
  ICONS.map(async (item) => ({ ...item, path: await fetchIconPath(item.slug) }))
);

const missing = results.filter((r) => !r.path).map((r) => r.slug);
if (missing.length) {
  console.warn("Missing icon slugs:", missing.join(", "));
}

function renderIconWall(results, mode) {
  const isLight = mode === "light";
  const tiles = results.map((item, i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const x = PAD_X + col * (SIZE + GAP);
    const y = PAD_Y + row * (SIZE + GAP);
    const iconSize = 32;
    const ix = x + (SIZE - iconSize) / 2;
    const iy = y + (SIZE - iconSize) / 2;
    const scale = (iconSize / 24).toFixed(4);

    const tileBg = isLight ? "#f6f8fa" : item.bg;
    const tileBorder = isLight ? "#d0d7de" : item.border;
    // Lift dark-on-light contrast for white/very light icons
    const iconColor =
      isLight && ["#f4f4f5", "#e6edf3", "#d8dee9"].includes(item.color.toLowerCase())
        ? "#1f2328"
        : isLight && item.color.toLowerCase() === "#f7df1e"
          ? "#c79a00"
          : isLight && item.color.toLowerCase() === "#61dafb"
            ? "#0891b2"
            : item.color;

    const body = item.path
      ? `<g transform="translate(${ix} ${iy}) scale(${scale})" fill="${iconColor}"><path d="${item.path}"/></g>`
      : `<text x="${x + SIZE / 2}" y="${y + SIZE / 2 + 5}" text-anchor="middle" font-family="'Segoe UI',sans-serif" font-size="13" font-weight="700" fill="${iconColor}">${item.label.slice(0, 3)}</text>`;

    return `<g>
    <title>${item.label}</title>
    <rect x="${x}" y="${y}" width="${SIZE}" height="${SIZE}" rx="13" fill="${tileBg}" stroke="${tileBorder}" stroke-width="1.2"/>
    ${isLight ? "" : `<rect x="${x + 1}" y="${y + 1}" width="${SIZE - 2}" height="${SIZE * 0.4}" rx="12" fill="#ffffff" opacity="0.045"/>`}
    ${body}
  </g>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="Tech Stack Icons">
  ${tiles.join("\n  ")}
</svg>
`;
}

await writeFile(OUT_DARK, renderIconWall(results, "dark"), "utf8");
await writeFile(OUT_LIGHT, renderIconWall(results, "light"), "utf8");
console.log(`Wrote ${OUT_DARK} & ${OUT_LIGHT} (${WIDTH}x${HEIGHT}, ${results.length - missing.length}/${results.length} icons resolved)`);
