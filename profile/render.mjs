import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import * as si from "simple-icons";

const config = JSON.parse(await fs.readFile("profile/config.json", "utf8"));
const cardsDir = path.resolve("profile/cards");
await fs.mkdir(cardsDir, { recursive: true });

let data = null;
let isSample = false;
try {
  data = JSON.parse(await fs.readFile("profile/data/github.json", "utf8"));
} catch {
  isSample = true;
  data = {
    commits: 142,
    prs: 12,
    issues: 8,
    stars: 15,
    repos: 10,
    followers: 6,
    languages: [
      { name: "HTML", size: 42 },
      { name: "CSS", size: 28 },
      { name: "JavaScript", size: 18 },
      { name: "C", size: 12 },
    ],
    calendar: { totalContributions: 142, weeks: [] },
  };
}

const escapeXml = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
const shortHash = (t) =>
  crypto.createHash("sha1").update(t).digest("hex").slice(0, 7);

const FACE_SIZE = 72;

async function loadFaceGrid() {
  const candidates = [
    "profile/data/avatar.png",
    config.photoPath,
    config.fallbackPhotoPath,
  ].filter(Boolean);
  let found = null;
  for (const p of candidates) {
    try {
      await fs.access(p);
      found = p;
      break;
    } catch {}
  }
  console.log("FACE_PHOTO_FOUND:", found);
  if (!found) {
    return Array.from({ length: FACE_SIZE }, () => Array(FACE_SIZE).fill(0));
  }

  try {
    const raw = await sharp(found)
      .resize(FACE_SIZE, FACE_SIZE, { fit: "cover", position: "north" })
      .sharpen()
      .removeAlpha()
      .raw()
      .toBuffer();

        let nonZero = 0;
    const grid = [];
    for (let r = 0; r < FACE_SIZE; r++) {
      const row = [];
      for (let c = 0; c < FACE_SIZE; c++) {
        const i = (r * FACE_SIZE + c) * 3;
        const lum = 0.299 * raw[i] + 0.587 * raw[i + 1] + 0.114 * raw[i + 2];

        let val = 0;
        if (lum < 15) val = 0;
        else if (lum < 45) val = 1;
        else if (lum < 85) val = 2;
        else if (lum < 130) val = 3;
        else if (lum < 175) val = 4;
        else if (lum < 215) val = 5;
        else val = 6;

        // 1. Face & hair (r < 37): oval shape ke bahar sab 0
        if (r < 37) {
          const dx = (c - 35.5) / 14.5;
          const dy = (r - 22) / 21;
          if (dx * dx + dy * dy > 1.0) {
            val = 0;
          } else if (val === 1) {
            val = 0;
          }
        }

        // 2. Gardan/collar (r 37–44): sirf gardan+collar wala patla area rakho
        //    (isase kandhon ke upar wala box/cape poori tarah gayab ho jayega!)
        if (r >= 37 && r < 45) {
          if (c < 23 || c > 48) {
            val = 0;
          }
        }

        // 3. Shoulders & coat (r >= 45): natural slanting shoulder shape
        //    (body ke bahar ek bhi extra pixel nahi!)
        if (r >= 45 && r < FACE_SIZE) {
          const minCol = Math.max(0, Math.round(23 - (r - 45) * 1.15));
          const maxCol = Math.min(FACE_SIZE - 1, Math.round(48 + (r - 45) * 1.15));
          if (c < minCol || c > maxCol) {
            val = 0;
          } else if (val === 0) {
            val = 1; // coat ke andar ke chhote gaps fill karo
          }

          // 4. Body aur hand/baju ke beech halka sa clean gap (r >= 55)
          //    Left seam (c=15/16) aur right seam (c=55/56) par 1-pixel gap
          if (r >= 55 && (c === 15 || c === 56)) {
            val = 0;
          }
        }

        if (val > 0) nonZero++;
        row.push(val);
      }
      grid.push(row);
    }

    console.log("FACE_NON_ZERO_PIXELS:", nonZero);
    return grid;
  } catch (err) {
    console.error("FACE_LOAD_ERROR:", err);
    return Array.from({ length: FACE_SIZE }, () => Array(FACE_SIZE).fill(0));
  }
}


const faceGrid = await loadFaceGrid();

  function getIconSvg(name, color, size = 24) {
    const map = {
      c: "siC",
      html5: "siHtml5",
      css3: "siCss3",
      javascript: "siJavascript",
      bootstrap: "siBootstrap",
      git: "siGit",
      github: "siGithub",
      "vs code": "siVisualstudiocode",
      gcc: "siGnu",
      instagram: "siInstagram",
      linkedin: "siLinkedin",
      gmail: "siGmail",
    };
    const icon = map[name.toLowerCase()] ? si[map[name.toLowerCase()]] : null;
    if (icon && icon.path)
      return `<svg viewBox="0 0 24 24" width="${size}" height="${size}"><path fill="${color}" d="${icon.path}"/></svg>`;
    return `<rect width="${size}" height="${size}" rx="5" fill="${color}" opacity="0.25"/>`;
  }

  function wrapSvg(width, height, theme, inner) {
    const c = config.colors[theme];
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
  <style>
    .bg { fill: ${c.card}; stroke: ${c.border}; stroke-width: 2; }
    .txt { fill: ${c.text}; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }
    .muted { fill: ${c.muted}; font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }
    @keyframes popIn {
      0%, 100% { opacity: 1; transform: scale(1); }
      10% { opacity: 0.35; transform: scale(0.78); }
      30%, 88% { opacity: 1; transform: scale(1); }
    }
    .sq { transform-box: fill-box; transform-origin: center; animation: popIn 10s infinite ease-in-out; }
    @media (prefers-reduced-motion: reduce) { .sq { animation: none !important; opacity: 1 !important; transform: none !important; } }
  </style>
  <rect class="bg" x="1" y="1" width="${width - 2}" height="${height - 2}" rx="12"/>
  ${inner}
</svg>`;
  }

  const FONT5X7 = {
    R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
    N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  };

  function renderHeader(theme) {
    const c = config.colors[theme],
      sq = c.squares,
      face = c.face,
      cells = [];
    const step = 360 / FACE_SIZE;
    const box = step - 0.9;
    for (let r = 0; r < FACE_SIZE; r++) {
      for (let col = 0; col < FACE_SIZE; col++) {
        const val = faceGrid[r][col];
        if (val === 0) continue; // background empty
        cells.push(
          `<rect class="sq" x="${(36 + col * step).toFixed(1)}" y="${(30 + r * step).toFixed(1)}" width="${box.toFixed(1)}" height="${box.toFixed(1)}" rx="1.2" fill="${face[val]}" style="animation-delay:${(r * 0.015 + col * 0.01).toFixed(2)}s"/>`,
        );
      }
    }

    config.headerName
      .toUpperCase()
      .slice(0, 8)
      .split("")
      .forEach((ch, ci) => {
        const glyph = FONT5X7[ch] || FONT5X7[" "],
          gx = 440 + ci * 138;
        for (let r = 0; r < 7; r++) {
          for (let col = 0; col < 5; col++) {
            cells.push(
              `<rect class="sq" x="${gx + col * 22}" y="${95 + r * 22}" width="18" height="18" rx="4" fill="${glyph[r][col] === "1" ? sq[4] : sq[0]}" style="animation-delay:${(0.2 + ci * 0.12 + col * 0.03 + r * 0.02).toFixed(2)}s"/>`,
            );
          }
        }
      });
    return wrapSvg(
      1280,
      420,
      theme,
      cells.join("") +
      `<text class="txt" x="440" y="295" font-size="21" font-weight="700">${escapeXml(config.role.slice(0, 64))}</text><text class="txt" x="440" y="325" font-size="21" font-weight="700">${escapeXml(config.role.slice(64))}</text><text class="muted" x="440" y="365" font-size="17">⌖ ${escapeXml(config.location)}  •  @${escapeXml(config.username)}</text>`,
    );
  }

  function renderAbout(theme) {
    const c = config.colors[theme];
    const rows = config.about
      .map((item, i) => {
        const y = 84 + i * 52;
        return `<rect class="sq" x="36" y="${y - 12}" width="14" height="14" rx="3" fill="${c.squares[i === 0 ? 4 : 3]}" style="animation-delay:${(i * 0.18).toFixed(2)}s"/><text class="muted" x="64" y="${y}" font-size="16">${shortHash(item.message)}</text><text class="txt" x="150" y="${y}" font-size="17">${escapeXml(item.message + (item.head ? " (HEAD -> main)" : ""))}</text><text class="muted" x="1244" y="${y}" font-size="15" text-anchor="end">${escapeXml(item.date)}</text>`;
      })
      .join("");
    return wrapSvg(
      1280,
      290,
      theme,
      `<text class="muted" x="36" y="42" font-size="15" font-weight="700">■ about  git log --graph</text><line x1="43" y1="74" x2="43" y2="${84 + (config.about.length - 1) * 52}" stroke="${c.squares[2]}" stroke-width="3"/>${rows}`,
    );
  }

  function renderStack(theme) {
    const c = config.colors[theme];
    const tiles = config.stack
      .slice(0, 16)
      .map((tool, i) => {
        const x = 36 + (i % 8) * 152,
          y = 66 + Math.floor(i / 8) * 98;
        return `<rect class="sq" x="${x}" y="${y}" width="136" height="80" rx="10" fill="${c.squares[0]}" stroke="${c.border}" style="animation-delay:${(i * 0.07).toFixed(2)}s"/><g transform="translate(${x + 56}, ${y + 12})">${getIconSvg(tool, c.text, 24)}</g><text class="txt" x="${x + 68}" y="${y + 62}" font-size="15" font-weight="700" text-anchor="middle">${escapeXml(tool)}</text>`;
      })
      .join("");
    return wrapSvg(
      1280,
      84 + Math.ceil(config.stack.length / 8) * 98,
      theme,
      `<text class="muted" x="36" y="40" font-size="15" font-weight="700">■ stack  ls ~/stack | wc -l  ${config.stack.length}</text>${tiles}`,
    );
  }

  function renderStats(theme) {
    const c = config.colors[theme],
      items = [
        ["commits", data.commits],
        ["PRs", data.prs],
        ["issues", data.issues],
        ["stars", data.stars],
        ["repos", data.repos],
      ];
    const bars = items
      .map(([label, val], i) => {
        const x = 52 + i * 112,
          blocks = Math.max(
            1,
            Math.min(8, Math.round(Math.log10((val || 0) + 1) * 3.5)),
          );
        let bSvg = "";
        for (let b = 0; b < blocks; b++)
          bSvg += `<rect class="sq" x="${x}" y="${212 - b * 20}" width="64" height="15" rx="3" fill="${c.squares[Math.min(4, 1 + Math.floor(b / 2))]}" style="animation-delay:${(i * 0.08 + b * 0.04).toFixed(2)}s"/>`;
        return `${bSvg}<text class="txt" x="${x + 32}" y="${202 - blocks * 20}" font-size="16" font-weight="700" text-anchor="middle">${val}</text><text class="muted" x="${x + 32}" y="254" font-size="14" text-anchor="middle">${label}</text>`;
      })
      .join("");
    return wrapSvg(
      630,
      285,
      theme,
      `<text class="muted" x="32" y="38" font-size="14" font-weight="700">■ stats</text>${isSample ? '<text class="muted" x="598" y="38" font-size="12" text-anchor="end">Sample data</text>' : ""}${bars}`,
    );
  }

  function renderLanguages(theme) {
    const c = config.colors[theme],
      langs = data.languages.slice(0, 4),
      total = langs.reduce((s, l) => s + l.size, 0) || 1,
      cols = [];
    langs.forEach((l, idx) => {
      const pct = Math.max(1, Math.round((l.size / total) * 100));
      for (let k = 0; k < pct && cols.length < 100; k++)
        cols.push(c.squares[Math.max(1, 4 - idx)]);
    });
    while (cols.length < 100) cols.push(c.squares[0]);
    const sqs = cols
      .map(
        (fill, i) =>
          `<rect class="sq" x="${32 + (i % 10) * 20}" y="${64 + Math.floor(i / 10) * 20}" width="16" height="16" rx="3" fill="${fill}" style="animation-delay:${(i * 0.015).toFixed(2)}s"/>`,
      )
      .join("");
    const leg = langs
      .map((l, i) => {
        const y = 92 + i * 38;
        return `<rect x="276" y="${y - 12}" width="14" height="14" rx="3" fill="${c.squares[Math.max(1, 4 - i)]}"/><text class="txt" x="302" y="${y}" font-size="16">${escapeXml(l.name)}</text><text class="muted" x="598" y="${y}" font-size="15" text-anchor="end">${((l.size / total) * 100).toFixed(1)}%</text>`;
      })
      .join("");
    return wrapSvg(
      630,
      285,
      theme,
      `<text class="muted" x="32" y="38" font-size="14" font-weight="700">■ languages</text>${isSample ? '<text class="muted" x="598" y="38" font-size="12" text-anchor="end">Sample data</text>' : ""}${sqs}${leg}`,
    );
  }

  function renderStreak(theme) {
    const c = config.colors[theme],
      weeks = data.calendar?.weeks || [],
      days = weeks.flatMap((w) => w.contributionDays);
    if (days.length === 0) {
      const sqs = [];
      for (let w = 0; w < 52; w++)
        for (let d = 0; d < 7; d++)
          sqs.push(
            `<rect class="sq" x="${54 + w * 17}" y="${68 + d * 18}" width="13" height="13" rx="2" fill="${c.squares[w >= 34 && w <= 35 ? 4 : (w * 3 + d * 5) % 5 === 0 ? 2 : 0]}" style="animation-delay:${(w * 0.02 + d * 0.02).toFixed(2)}s"/>`,
          );
      return wrapSvg(
        1280,
        232,
        theme,
        `<text class="muted" x="36" y="38" font-size="14" font-weight="700">■ streak</text><text class="muted" x="1244" y="38" font-size="12" text-anchor="end">Sample data</text>${sqs.join("")}<text class="txt" x="970" y="92" font-size="24" font-weight="700">142</text><text class="muted" x="970" y="110" font-size="12">total contributions</text><text class="txt" x="970" y="142" font-size="24" font-weight="700">5 days</text><text class="muted" x="970" y="160" font-size="12">current streak</text><text class="txt" x="970" y="192" font-size="24" font-weight="700">14 days</text><text class="muted" x="970" y="210" font-size="12">longest streak</text>`,
      );
    }
    let longest = 0,
      current = 0,
      temp = 0,
      start = "",
      end = "",
      bestStart = "",
      bestEnd = "";
    for (const d of days) {
      if (d.contributionCount > 0) {
        if (temp === 0) start = d.date;
        temp++;
        end = d.date;
        if (temp > longest) {
          longest = temp;
          bestStart = start;
          bestEnd = end;
        }
      } else temp = 0;
    }
    for (let i = days.length - 1; i >= 0; i--) {
      if (days[i].contributionCount > 0) current++;
      else if (i < days.length - 1) break;
    }
    const sqs = weeks
      .slice(-52)
      .flatMap((w, wi) =>
        w.contributionDays.map(
          (d, di) =>
            `<rect class="sq" x="${54 + wi * 17}" y="${68 + di * 18}" width="13" height="13" rx="2" fill="${c.squares[d.contributionCount === 0 ? 0 : d.contributionCount < 2 ? 1 : d.contributionCount < 5 ? 2 : d.contributionCount < 10 ? 3 : 4]}" style="animation-delay:${(wi * 0.02 + di * 0.02).toFixed(2)}s"/>`,
        ),
      )
      .join("");
    return wrapSvg(
      1280,
      232,
      theme,
      `<text class="muted" x="36" y="38" font-size="14" font-weight="700">■ streak</text>${sqs}<text class="txt" x="970" y="92" font-size="24" font-weight="700">${data.calendar.totalContributions}</text><text class="muted" x="970" y="110" font-size="12">total contributions</text><text class="txt" x="970" y="142" font-size="24" font-weight="700">${current} days</text><text class="muted" x="970" y="160" font-size="12">current streak</text><text class="txt" x="970" y="192" font-size="24" font-weight="700">${longest} days</text><text class="muted" x="970" y="210" font-size="12">${bestStart} to ${bestEnd}</text>`,
    );
  }

  const renderProjectsHeading = (theme) =>
    wrapSvg(
      1280,
      62,
      theme,
      '<text class="muted" x="36" y="38" font-size="15" font-weight="700">■ projects  gh repo list --pinned</text>',
    );
  const renderProject = (p, theme) =>
    wrapSvg(
      630,
      198,
      theme,
      `<text class="txt" x="32" y="54" font-size="22" font-weight="700">${escapeXml(p.name)}</text><text class="muted" x="598" y="52" font-size="14" text-anchor="end">● ${escapeXml(p.language)}</text><text class="muted" x="32" y="100" font-size="15">${escapeXml(p.description.slice(0, 58))}</text><text class="muted" x="32" y="124" font-size="15">${escapeXml(p.description.slice(58, 116))}</text>${p.tags.map((t, i) => `<text class="muted" x="${32 + i * 110}" y="168" font-size="13">#${escapeXml(t)}</text>`).join("")}`,
    );
  const renderLink = (l, theme) => {
    const c = config.colors[theme];
    return wrapSvg(
      305,
      86,
      theme,
      `<rect class="sq" x="16" y="20" width="46" height="46" rx="10" fill="${c.squares[0]}" stroke="${c.border}"/><g transform="translate(26, 30)">${getIconSvg(l.icon || l.label, c.text, 26)}</g><text class="txt" x="78" y="50" font-size="20" font-weight="700">${escapeXml(l.label)}</text>`,
    );
  };
  const renderFooter = (theme) => {
    const c = config.colors[theme];
    let bar = "";
    for (let i = 0; i < 26; i++)
      bar += `<rect class="sq" x="${260 + i * 26}" y="30" width="18" height="18" rx="3" fill="${c.squares[Math.min(4, 1 + Math.floor(i / 6))]}" style="animation-delay:${(i * 0.07).toFixed(2)}s"/>`;
    return wrapSvg(
      1280,
      78,
      theme,
      `<text class="muted" x="32" y="45" font-size="16">$ git push origin main</text>${bar}<text class="txt" x="1248" y="45" font-size="16" font-weight="700" text-anchor="end">Everything up-to-date</text>`,
    );
  };

  for (const theme of ["light", "dark"]) {
    await fs.writeFile(
      path.join(cardsDir, `header-${theme}.svg`),
      renderHeader(theme),
    );
    await fs.writeFile(
      path.join(cardsDir, `about-${theme}.svg`),
      renderAbout(theme),
    );
    await fs.writeFile(
      path.join(cardsDir, `stack-${theme}.svg`),
      renderStack(theme),
    );
    await fs.writeFile(
      path.join(cardsDir, `stats-${theme}.svg`),
      renderStats(theme),
    );
    await fs.writeFile(
      path.join(cardsDir, `languages-${theme}.svg`),
      renderLanguages(theme),
    );
    await fs.writeFile(
      path.join(cardsDir, `streak-${theme}.svg`),
      renderStreak(theme),
    );
    await fs.writeFile(
      path.join(cardsDir, `projects-heading-${theme}.svg`),
      renderProjectsHeading(theme),
    );
    for (let i = 0; i < config.projects.length; i++)
      await fs.writeFile(
        path.join(cardsDir, `project-${i + 1}-${theme}.svg`),
        renderProject(config.projects[i], theme),
      );
    for (let i = 0; i < config.links.length; i++)
      await fs.writeFile(
        path.join(cardsDir, `link-${i + 1}-${theme}.svg`),
        renderLink(config.links[i], theme),
      );
    await fs.writeFile(
      path.join(cardsDir, `footer-${theme}.svg`),
      renderFooter(theme),
    );
  }

  const pic = (name, alt, width = "100%") =>
    `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg"><img src="profile/cards/${name}-light.svg" alt="${escapeXml(alt)}" width="${width}"></picture>`;
  const projectsHtml = config.projects
    .map(
      (p, i) =>
        `<a href="${p.url}">${pic(`project-${i + 1}`, p.name, "49%")}</a>`,
    )
    .join("\n  ");
  const linksHtml = config.links
    .map(
      (l, i) => `<a href="${l.url}">${pic(`link-${i + 1}`, l.label, "23%")}</a>`,
    )
    .join("\n  ");
  const readme = `<p align="center">\n  ${pic("header", `${config.headerName} - ${config.role}`, "100%")}\n</p>\n\n<p align="center">\n  ${pic("about", "About me git log", "100%")}\n</p>\n\n<p align="center">\n  ${pic("stack", "Tech Stack", "100%")}\n</p>\n\n<p align="center">\n  ${pic("stats", "GitHub Stats", "49%")}\n  ${pic("languages", "Top Languages", "49%")}\n</p>\n\n<p align="center">\n  ${pic("streak", "Contribution Streak", "100%")}\n</p>\n\n<p align="center">\n  ${pic("projects-heading", "Pinned Projects", "100%")}\n</p>\n\n<p align="center">\n  ${projectsHtml}\n</p>\n\n<p align="center">\n  ${linksHtml}\n</p>\n\n<p align="center">\n  ${pic("footer", "Everything up-to-date", "100%")}\n</p>\n`;
  await fs.writeFile("README.md", readme);
  console.log("Rendered all SVG cards (light & dark) and README.md");
