// Genera el panel de estadísticas del README con los datos de GitHub, en claro y oscuro,
// español e inglés, computador y celular.
// Uso: GITHUB_TOKEN=... node scripts/actividad.mjs <usuario> <carpeta de salida>
//
// Si GitHub no responde bien, termina con error antes de escribir, y los archivos
// de la última actualización correcta quedan como estaban.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { LANGS, THEMES } from "./lib/tokens.mjs";
import { document, panel, rect, text } from "./lib/svg.mjs";
import { glyph } from "./lib/icons.mjs";

const ATTEMPTS = 4;
const MAX_WAIT = 60_000;
const MONTHS_SHOWN = 12;
const ACTIVE_WINDOW = 30;

const COPY = {
  es: {
    title: "Estadísticas de desarrollo",
    months: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
    separator: ".",
    kpis: {
      total: { all: ["contribuciones", "priv. y púb."], public: ["contribuciones", "públicas"] },
      active: ["días activos", "de los últimos 30"],
      merged: ["mejoras", "integradas"],
    },
    byMonth: "Contribuciones por mes",
    ongoing: (month) => `${month}: mes en curso`,
    less: "Menos",
    more: "Más",
    breakdown: "Actividad por tipo",
    kinds: { commits: "Commits", pullRequests: "Pull requests", reviews: "Revisiones", issues: "Issues" },
    percent: (share) => `${share} %`,
    base: (count) => `% sobre ${count} públicas de estos 4 tipos.`,
    privateNote: (count) => `${count} privadas, sin tipo en GitHub.`,
    publicNote: "Solo incluye actividad pública.",
    empty: "Sin actividad pública en el periodo.",
    unavailable: "Sin datos",
    updated: "Actualizado el",
  },
  en: {
    title: "Development insights",
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    separator: ",",
    kpis: {
      total: { all: ["contributions", "priv. & pub."], public: ["contributions", "public"] },
      active: ["active days", "in the last 30"],
      merged: ["merged", "changes"],
    },
    byMonth: "Contributions per month",
    ongoing: (month) => `${month}: month in progress`,
    less: "Less",
    more: "More",
    breakdown: "Activity by type",
    kinds: { commits: "Commits", pullRequests: "Pull requests", reviews: "Code reviews", issues: "Issues" },
    percent: (share) => `${share}%`,
    base: (count) => `% of ${count} public ones of these 4 types.`,
    privateNote: (count) => `${count} private, type not given by GitHub.`,
    publicNote: "Public activity only.",
    empty: "No public activity in this period.",
    unavailable: "No data",
    updated: "Updated",
  },
};

const KIND_COLORS = { commits: "accent", pullRequests: "success", reviews: "purple", issues: "amber" };

const QUERY = `query($login: String!, $merged: String!) {
  user(login: $login) { contributionsCollection {
    totalCommitContributions
    totalPullRequestContributions
    totalPullRequestReviewContributions
    totalIssueContributions
    restrictedContributionsCount
    contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
  } }
  search(query: $merged, type: ISSUE) { issueCount }
}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Cuánto esperar antes de reintentar: lo que pida GitHub o, si no dice, 2, 4 y 8 segundos.
function retryDelay(headers, attempt) {
  const seconds = Number(headers?.get("retry-after"));
  return Math.min(seconds > 0 ? seconds * 1000 : 2 ** attempt * 1000, MAX_WAIT);
}

export async function fetchActivity(user, { token = process.env.GITHUB_TOKEN, request = fetch, wait = sleep, now = new Date() } = {}) {
  if (!token) throw new Error("Falta la variable GITHUB_TOKEN");
  const options = {
    method: "POST",
    headers: { authorization: `bearer ${token}`, "content-type": "application/json", "user-agent": "profile-activity" },
    body: JSON.stringify({ query: QUERY, variables: { login: user, merged: `author:${user} is:pr is:merged is:public` } }),
  };
  let problem;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    let headers;
    try {
      const response = await request("https://api.github.com/graphql", { ...options, signal: AbortSignal.timeout(20_000) });
      headers = response.headers;
      const body = await response.json();
      if (response.ok && !body.errors && body.data?.user) return summarize(body.data, now);
      // Solo el tipo de error: el registro del workflow es público.
      problem = `GitHub respondió ${response.status} ${(body.errors ?? []).map((error) => error.type).join(", ")}`.trim();
      if (response.status === 401) break;
    } catch (error) {
      problem = `No se pudo leer la respuesta de GitHub (${error.name})`;
    }
    if (attempt < ATTEMPTS) await wait(retryDelay(headers, attempt));
  }
  throw new Error(problem);
}

// Un dato que GitHub no entrega queda en null, que se muestra distinto de cero.
const count = (value) => (Number.isInteger(value) ? value : null);

function summarize({ user, search }, now) {
  const collection = user.contributionsCollection;
  const days = collection.contributionCalendar.weeks.flatMap((week) => week.contributionDays);
  const totals = new Map();
  for (const { date, contributionCount } of days) {
    const month = date.slice(0, 7);
    totals.set(month, (totals.get(month) ?? 0) + contributionCount);
  }
  return {
    total: count(collection.contributionCalendar.totalContributions),
    activeDays: days.slice(-ACTIVE_WINDOW).filter((day) => day.contributionCount > 0).length,
    merged: count(search?.issueCount),
    // El calendario empieza hace más de un año, así que los últimos 12 meses están completos.
    months: [...totals].slice(-MONTHS_SHOWN).map(([month, value]) => ({ month, value })),
    kinds: {
      commits: count(collection.totalCommitContributions),
      pullRequests: count(collection.totalPullRequestContributions),
      reviews: count(collection.totalPullRequestReviewContributions),
      issues: count(collection.totalIssueContributions),
    },
    // GitHub solo cuenta lo privado si el perfil tiene activada "Private contributions".
    restricted: count(collection.restrictedContributionsCount),
    updated: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(now),
  };
}

const thousands = (value, copy) =>
  (value === null ? copy.unavailable : String(value).replace(/\B(?=(\d{3})+$)/g, copy.separator));

function formatDate(iso, copy) {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} ${copy.months[month - 1]} ${year}`;
}

const monthName = (month, copy) => copy.months[Number(month.slice(5)) - 1];

// Porcentajes sobre la suma de los tipos disponibles; si falta uno, no se calculan.
export function shares(kinds) {
  const values = Object.values(kinds);
  const base = values.includes(null) ? null : values.reduce((sum, value) => sum + value, 0);
  const percent = (value) => {
    if (!base) return null;
    const share = (value / base) * 100;
    return share > 0 && share < 1 ? "<1" : String(Math.round(share));
  };
  return { base, items: Object.entries(kinds).map(([kind, value]) => ({ kind, value, percent: percent(value) })) };
}

// Nivel de 0 a 4 de un mes. La raíz cuadrada separa los meses bajos cuando uno sobresale mucho.
export const level = (value, max) => (value === 0 ? 0 : Math.max(1, Math.ceil(Math.sqrt(value / max) * 4)));

const place = (x, y, content) => `<g transform="translate(${x} ${y})">${content}</g>`;

function kpis(activity, copy) {
  const scope = activity.restricted > 0 ? "all" : "public";
  return [
    { icon: "activity", color: "accent", value: thousands(activity.total, copy), label: copy.kpis.total[scope] },
    { icon: "calendar", color: "accent", value: thousands(activity.activeDays, copy), label: copy.kpis.active },
    { icon: "merge", color: "accent", value: thousands(activity.merged, copy), label: copy.kpis.merged },
  ];
}

const valueStyle = (theme, size) => ({ size, fill: theme.text, weight: 600, font: "heading", tabular: true });

function kpiWide({ icon, color, value, label }, theme, width) {
  return panel(width, 84, theme)
    + rect(20.5, 22.5, 39, 39, { fill: theme.elevated, stroke: theme.border, radius: 8 })
    + glyph(icon, 30, 32, 20, theme[color])
    + text(76, 42, value, valueStyle(theme, 26))
    + text(76, 63, label.join(" "), { size: 13, fill: theme.muted });
}

function kpiNarrow({ icon, color, value, label }, theme, width) {
  return panel(width, 116, theme)
    + glyph(icon, 14, 14, 18, theme[color])
    + text(14, 62, value, valueStyle(theme, 23))
    + label.map((part, row) => text(14, 82 + row * 17, part, { size: 13, fill: theme.muted })).join("");
}

// Leyenda como la de GitHub: de menos a más actividad.
function legend(right, y, copy, theme) {
  const start = right - copy.more.length * 7 - 8 - theme.levels.length * 15;
  return text(start - 5, y, copy.less, { size: 12, fill: theme.muted, anchor: "end" })
    + theme.levels.map(([fill], index) => rect(start + index * 15, y - 10, 12, 12, { fill, radius: 2.5 })).join("")
    + text(start + theme.levels.length * 15 + 2, y, copy.more, { size: 12, fill: theme.muted });
}

// Un cuadro por mes con su total real. El mes en curso lleva borde punteado.
function monthTiles({ months }, copy, theme, { width, height, columns }) {
  const gap = 8;
  const top = 48;
  const rows = Math.ceil(months.length / columns);
  const tileWidth = (width - 40 - gap * (columns - 1)) / columns;
  const tileHeight = (height - top - 20 - gap * (rows - 1)) / rows;
  const max = Math.max(...months.map(({ value }) => value));
  const tiles = months.map(({ month, value }, index) => {
    const x = +(20 + (index % columns) * (tileWidth + gap)).toFixed(1);
    const y = +(top + Math.floor(index / columns) * (tileHeight + gap)).toFixed(1);
    const [fill, ink] = theme.levels[level(value, max)];
    const ongoing = index === months.length - 1;
    return `<rect x="${x}" y="${y}" width="${+tileWidth.toFixed(1)}" height="${+tileHeight.toFixed(1)}" rx="6" fill="${fill}"${ongoing ? ` stroke="${theme.text}" stroke-dasharray="4 3"` : ""}/>`
      + text(x + 12, y + 20, monthName(month, copy), { size: 12, fill: ink })
      + text(x + 12, +(y + tileHeight - 11).toFixed(1), thousands(value, copy), { size: tileHeight > 60 ? 24 : 18, fill: ink, weight: 600, font: "heading", tabular: true });
  });
  return panel(width, height, theme)
    + text(20, 32, copy.byMonth, { size: 15, fill: theme.text, weight: 600, font: "heading" })
    + legend(width - 20, 32, copy, theme)
    + tiles.join("");
}

function breakdown(activity, copy, theme, width, height) {
  const { base, items } = shares(activity.kinds);
  const track = width - 40;
  const notes = [
    base === 0 ? copy.empty : base === null ? copy.unavailable : copy.base(thousands(base, copy)),
    activity.restricted > 0 ? copy.privateNote(thousands(activity.restricted, copy)) : copy.publicNote,
  ];
  return [
    panel(width, height, theme),
    text(20, 32, copy.breakdown, { size: 15, fill: theme.text, weight: 600, font: "heading" }),
    ...items.flatMap(({ kind, value, percent }, index) => {
      const y = 62 + index * 38;
      const share = base ? value / base : 0;
      return [
        text(20, y, copy.kinds[kind], { size: 13, fill: theme.text }),
        text(width - 20, y, percent === null ? thousands(value, copy) : `${thousands(value, copy)} · ${copy.percent(percent)}`, { size: 13, fill: theme.text, anchor: "end", tabular: true }),
        rect(20, y + 8, track, 8, { fill: theme.elevated, radius: 4 }),
        value ? rect(20, y + 8, +Math.max(share * track, 4).toFixed(1), 8, { fill: theme[KIND_COLORS[kind]], radius: Math.min(4, Math.max(share * track, 4) / 2) }) : "",
      ];
    }),
    ...notes.map((note, row) => text(20, height - 35 + row * 18, note, { size: 12, fill: theme.muted })),
  ].join("");
}

function describe(activity, copy) {
  const parts = kpis(activity, copy).map(({ value, label }) => `${value} ${label.join(" ")}`);
  const months = activity.months.map(({ month, value }) => `${monthName(month, copy)} ${value}`).join(", ");
  const kinds = shares(activity.kinds).items.map(({ kind, value }) => `${copy.kinds[kind]} ${thousands(value, copy)}`).join(", ");
  return `${copy.title}: ${parts.join(", ")}. ${copy.byMonth}: ${months}. ${copy.breakdown}: ${kinds}.`;
}

const updatedLabel = (activity, copy) => `${copy.updated} ${formatDate(activity.updated, copy)}`;

// Explica el borde punteado del último cuadro.
const ongoingLabel = (activity, copy) => copy.ongoing(monthName(activity.months.at(-1).month, copy));

export function render(activity, lang, theme) {
  const copy = COPY[lang];
  return document(900, 370, describe(activity, copy), [
    ...kpis(activity, copy).map((kpi, index) => place(index * 304, 0, kpiWide(kpi, theme, 292))),
    place(0, 96, monthTiles(activity, copy, theme, { width: 596, height: 248, columns: 6 })),
    place(608, 96, breakdown(activity, copy, theme, 292, 248)),
    text(0, 364, ongoingLabel(activity, copy), { size: 12, fill: theme.muted }),
    text(900, 364, updatedLabel(activity, copy), { size: 12, fill: theme.muted, anchor: "end" }),
  ].join(""));
}

export function renderMobile(activity, lang, theme) {
  const copy = COPY[lang];
  return document(400, 654, describe(activity, copy), [
    ...kpis(activity, copy).map((kpi, index) => place(index * 136, 0, kpiNarrow(kpi, theme, 128))),
    place(0, 126, monthTiles(activity, copy, theme, { width: 400, height: 238, columns: 4 })),
    place(0, 374, breakdown(activity, copy, theme, 400, 248)),
    text(0, 644, ongoingLabel(activity, copy), { size: 13, fill: theme.muted }),
    text(400, 644, updatedLabel(activity, copy), { size: 13, fill: theme.muted, anchor: "end" }),
  ].join(""));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [user, output] = process.argv.slice(2);
  if (!user || !output) throw new Error("Uso: node scripts/actividad.mjs <usuario> <carpeta de salida>");
  const activity = await fetchActivity(user);
  const files = [];
  for (const [name, theme] of Object.entries(THEMES)) {
    for (const lang of LANGS) {
      files.push([`actividad-${lang}-${name}.svg`, render(activity, lang, theme)]);
      files.push([`actividad-movil-${lang}-${name}.svg`, renderMobile(activity, lang, theme)]);
    }
  }
  await mkdir(output, { recursive: true });
  for (const [name, content] of files) await writeFile(join(output, name), content);
  // Solo totales, los mismos que muestra el panel.
  console.log(JSON.stringify(activity));
}
