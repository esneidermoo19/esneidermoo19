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
    locale: "es",
    byMonth: "Contribuciones mensuales",
    ongoing: "Mes en curso",
    peak: "Máximo",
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
    locale: "en",
    byMonth: "Monthly contributions",
    ongoing: "Month in progress",
    peak: "Peak",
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

// Nivel de 0 a 4 de un mes: 0 sin actividad, 4 el mes más activo. En los demás, la raíz
// cuadrada separa los meses bajos cuando uno sobresale mucho.
export function level(value, max) {
  if (value === 0) return 0;
  return value === max ? 4 : Math.ceil(Math.sqrt(value / max) * 3);
}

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
  const start = right - copy.more.length * 7 - 10 - theme.levels.length * 16;
  return text(start - 4, y, copy.less, { size: 12, fill: theme.muted, anchor: "end" })
    + theme.levels.map(([fill], index) => `<circle cx="${start + 8 + index * 16}" cy="${y - 4}" r="5.5" fill="${fill}" stroke="${theme.border}"/>`).join("")
    + text(right, y, copy.more, { size: 12, fill: theme.muted, anchor: "end" });
}

const capitalize = (word) => word[0].toUpperCase() + word.slice(1);

function longMonth(month, copy) {
  const name = new Intl.DateTimeFormat(copy.locale, { month: "long", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
  return capitalize(name);
}

// Un cuadro por mes con su total real. La barra lo compara con el mes más activo.
function monthTile({ month, value }, copy, theme, { max, ongoing, width, height }) {
  const [fill, ink, bar] = theme.levels[level(value, max)];
  const track = width - 24;
  const length = value ? Math.max((value / max) * track, 4) : 0;
  const barY = height - 13;
  return rect(0.5, 0.5, +(width - 1).toFixed(1), height - 1, { fill, stroke: ongoing ? theme.accent : theme.border, radius: 8 })
    + text(12, 20, capitalize(monthName(month, copy)), { size: 12, fill: ink })
    + (value && value === max ? text(+(width - 12).toFixed(1), 20, copy.peak, { size: 12, fill: ink, anchor: "end" }) : "")
    + text(12, height - 22, thousands(value, copy), { size: 19, fill: ink, weight: 600, font: "heading", tabular: true })
    + `<rect x="12" y="${barY}" width="${+track.toFixed(1)}" height="4" rx="2" fill="${ink}" fill-opacity=".15"/>`
    + (value ? rect(12, barY, +length.toFixed(1), 4, { fill: bar, radius: 2 }) : "");
}

function monthsPanel({ months }, copy, theme, { width, height, columns }) {
  const gap = 8;
  const top = 48;
  const footer = 44;
  const rows = Math.ceil(months.length / columns);
  const size = {
    max: Math.max(...months.map(({ value }) => value)),
    width: (width - 40 - gap * (columns - 1)) / columns,
    height: Math.floor((height - top - footer - gap * (rows - 1)) / rows),
  };
  const last = months.length - 1;
  return panel(width, height, theme)
    + text(20, 32, copy.byMonth, { size: 15, fill: theme.text, weight: 600, font: "heading" })
    + glyph("bars", width - 38, 18, 18, theme.accent)
    + months.map((entry, index) => place(
      +(20 + (index % columns) * (size.width + gap)).toFixed(1),
      top + Math.floor(index / columns) * (size.height + gap),
      monthTile(entry, copy, theme, { ...size, ongoing: index === last }),
    )).join("")
    + text(20, height - 17, `${longMonth(months[last].month, copy)} · ${copy.ongoing}`, { size: 12, fill: theme.muted })
    + legend(width - 20, height - 17, copy, theme);
}

function breakdown(activity, copy, theme, width, height) {
  const { base, items } = shares(activity.kinds);
  const track = width - 40;
  const rowHeight = (height - 96) / items.length;
  const notes = [
    base === 0 ? copy.empty : base === null ? copy.unavailable : copy.base(thousands(base, copy)),
    activity.restricted > 0 ? copy.privateNote(thousands(activity.restricted, copy)) : copy.publicNote,
  ];
  return [
    panel(width, height, theme),
    text(20, 32, copy.breakdown, { size: 15, fill: theme.text, weight: 600, font: "heading" }),
    ...items.flatMap(({ kind, value, percent }, index) => {
      const y = 64 + index * rowHeight;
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

export function render(activity, lang, theme) {
  const copy = COPY[lang];
  return document(900, 434, describe(activity, copy), [
    ...kpis(activity, copy).map((kpi, index) => place(index * 304, 0, kpiWide(kpi, theme, 292))),
    place(0, 96, monthsPanel(activity, copy, theme, { width: 596, height: 312, columns: 4 })),
    place(608, 96, breakdown(activity, copy, theme, 292, 312)),
    text(900, 428, updatedLabel(activity, copy), { size: 12, fill: theme.muted, anchor: "end" }),
  ].join(""));
}

export function renderMobile(activity, lang, theme) {
  const copy = COPY[lang];
  return document(400, 796, describe(activity, copy), [
    ...kpis(activity, copy).map((kpi, index) => place(index * 136, 0, kpiNarrow(kpi, theme, 128))),
    place(0, 126, monthsPanel(activity, copy, theme, { width: 400, height: 380, columns: 3 })),
    place(0, 516, breakdown(activity, copy, theme, 400, 248)),
    text(400, 786, updatedLabel(activity, copy), { size: 13, fill: theme.muted, anchor: "end" }),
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
