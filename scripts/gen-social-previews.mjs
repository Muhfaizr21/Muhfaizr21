#!/usr/bin/env node
/**
 * Generates crisp 1280x640 PNG OpenGraph Social Preview cards for featured repos
 * using headless Google Chrome so they can be uploaded directly to
 * GitHub Repo Settings -> General -> Social preview.
 *
 * Run: node scripts/gen-social-previews.mjs
 */
import { writeFile, mkdir, unlink } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "assets", "social");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const CARDS = [
  {
    repo: "KawanGizi",
    eyebrow: "AI × COMPUTER VISION · GOVTECH",
    title: "KawanGizi",
    subtitle:
      "Sistem pemantauan cerdas, skrining kelayakan pangan AI (YOLOv8), & akuntabilitas distribusi Program Makan Bergizi Gratis.",
    accent: "#00ADD8",
    lang: "Go · React 19 · FastAPI",
    tags: ["Go 1.22", "React 19", "TypeScript", "Python", "YOLOv8", "PostgreSQL"],
  },
  {
    repo: "klikin",
    eyebrow: "MICRO-SAAS · CREATOR ECONOMY",
    title: "Klikin",
    subtitle:
      "Platform Link-in-Bio modern untuk kreator & UMKM dengan backend Go MVC, Supabase PostgreSQL, dan Midtrans.",
    accent: "#38bdae",
    lang: "Go · React 18 · Supabase",
    tags: ["Go MVC", "React 18", "Tailwind v4", "Supabase", "Midtrans", "Docker"],
  },
  {
    repo: "kamarin",
    eyebrow: "WEB PLATFORM · BOOKING SYSTEM",
    title: "Kamarin",
    subtitle:
      "Platform pencarian, pemesanan, dan pembayaran sewa kamar kos online di Indonesia dengan manajemen multi-peran.",
    accent: "#f1e05a",
    lang: "JavaScript · React · Vite",
    tags: ["React", "Vite", "Tailwind v4", "QRIS / VA", "RBAC", "Indonesia"],
  },
  {
    repo: "Klasifikasi-sentimen-ulasan-produk",
    eyebrow: "NLP PIPELINE · MACHINE LEARNING",
    title: "Sentiment NLP",
    subtitle:
      "Klasifikasi sentimen ulasan e-commerce Indonesia end-to-end dengan Scikit-Learn, PySastrawi, Flask, & React 19.",
    accent: "#e34c26",
    lang: "Python · TypeScript · React 19",
    tags: ["Python", "Scikit-Learn", "PySastrawi", "Flask", "React 19", "Docker"],
  },
];

function renderHtml(c) {
  const pills = c.tags
    .map(
      (t) =>
        `<span class="pill">${t}</span>`
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1280px; height: 640px; overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif;
    background: #0b0c14;
    color: #f4f4f5;
  }
  .canvas {
    position: relative;
    width: 1280px; height: 640px;
    background:
      radial-gradient(640px 420px at 84% 24%, rgba(124,58,237,0.40), transparent 70%),
      radial-gradient(520px 360px at 16% 92%, ${c.accent}24, transparent 70%),
      linear-gradient(135deg, #0b0c14 0%, #121320 55%, #19152d 100%);
    padding: 68px 80px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .grid {
    position: absolute; inset: 0;
    background-image:
      linear-gradient(to right, rgba(167,139,250,0.06) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(167,139,250,0.06) 1px, transparent 1px);
    background-size: 56px 56px;
    mask-image: radial-gradient(ellipse 90% 80% at 50% 50%, #000 35%, transparent 100%);
    pointer-events: none;
  }
  .top-bar {
    position: absolute; top: 0; left: 0; right: 0; height: 5px;
    background: linear-gradient(90deg, #7C3AED 0%, #A78BFA 50%, ${c.accent} 100%);
  }
  .eyebrow {
    position: relative;
    display: inline-flex; align-items: center; gap: 10px;
    font-size: 15px; font-weight: 700; letter-spacing: 3.4px;
    color: #A78BFA;
    text-transform: uppercase;
  }
  .dot {
    width: 10px; height: 10px; border-radius: 50%;
    background: ${c.accent};
    box-shadow: 0 0 18px ${c.accent};
  }
  .hero { position: relative; max-width: 960px; margin-top: -12px; }
  h1 {
    font-size: 84px; font-weight: 800; letter-spacing: -2px; line-height: 1.04;
    color: #f8fafc;
    margin-bottom: 22px;
  }
  .subtitle {
    font-size: 27px; line-height: 1.45; font-weight: 400;
    color: #a9b1d6;
    max-width: 920px;
    margin-bottom: 34px;
  }
  .pills { display: flex; flex-wrap: wrap; gap: 12px; }
  .pill {
    padding: 9px 18px;
    border-radius: 999px;
    background: rgba(26, 27, 39, 0.9);
    border: 1px solid #353959;
    font-size: 16px; font-weight: 600;
    color: #e6edf3;
  }
  .footer {
    position: relative;
    display: flex; align-items: center; justify-content: space-between;
    padding-top: 26px;
    border-top: 1px solid rgba(167,139,250,0.18);
    font-size: 19px; color: #9aa5ce; font-weight: 500;
  }
  .meta-left { display: flex; align-items: center; gap: 12px; color: #c0caf5; }
  .lang-dot { width: 12px; height: 12px; border-radius: 50%; background: ${c.accent}; }
  .url { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 18px; color: #70a5fd; }
  .corner-mark {
    position: absolute; right: 76px; top: 68px;
    width: 112px; height: 112px;
    border-radius: 26px;
    background: linear-gradient(145deg, rgba(34,37,58,0.85), rgba(21,22,38,0.7));
    border: 1.5px solid #383c5c;
    display: flex; align-items: center; justify-content: center;
    font-size: 46px; font-weight: 800; color: #bf91f3;
    box-shadow: 0 24px 60px rgba(0,0,0,0.45);
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="top-bar"></div>
    <div class="grid"></div>
    <div class="corner-mark">&lt;/&gt;</div>
    <div class="eyebrow"><span class="dot"></span>${c.eyebrow}</div>
    <div class="hero">
      <h1>${c.title}</h1>
      <p class="subtitle">${c.subtitle}</p>
      <div class="pills">${pills}</div>
    </div>
    <div class="footer">
      <div class="meta-left"><span class="lang-dot"></span><span>${c.lang}</span></div>
      <div class="url">github.com/Muhfaizr21/${c.repo}</div>
    </div>
  </div>
</body>
</html>`;
}

await mkdir(OUT, { recursive: true });
for (const c of CARDS) {
  const htmlPath = join(OUT, `${c.repo}.tmp.html`);
  const pngPath = join(OUT, `${c.repo}.png`);
  await writeFile(htmlPath, renderHtml(c), "utf8");
  execFileSync(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      "--window-size=1280,640",
      `--screenshot=${pngPath}`,
      `file://${htmlPath}`,
    ],
    { stdio: "ignore" }
  );
  await unlink(htmlPath);
  console.log(`Generated ${pngPath}`);
}
