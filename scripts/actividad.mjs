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
import { document, line, panel, rect, text } from "./lib/svg.mjs";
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
    trend: "Contribuciones por mes",
    trendNote: (month) => `${month}: mes en curso`,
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
    trend: "Contributions per month",
    trendNote: (month) => `${month}: month in progress`,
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

// Escala desde cero con saltos redondos (1, 2, 2,5 o 5 por potencias de 10).
export function axis(max, steps = 4) {
  const rough = Math.max(max, steps) / steps;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= rough && Number.isInteger(value));
  return Array.from({ length: Math.ceil(Math.max(max, 1) / step) + 1 }, (_, index) => index * step);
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

// Línea mensual con segmentos rectos: cada punto es el total real de su mes.
function trend(activity, copy, theme, width, height) {
  const { months } = activity;
  const ticks = axis(Math.max(...months.map(({ value }) => value)));
  const top = 66;
  const bottom = height - 40;
  const left = 58;
  const right = width - 28;
  const x = (index) => +(left + (index * (right - left)) / (months.length - 1)).toFixed(1);
  const y = (value) => +(bottom - (value / ticks.at(-1)) * (bottom - top)).toFixed(1);
  const points = months.map(({ value }, index) => `${x(index)} ${y(value)}`);
  const last = months.length - 1;
  const peak = months.reduce((best, { value }, index) => (value > months[best].value ? index : best), 0);
  const stroke = `fill="none" stroke="${theme.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
  const labelled = [...new Set([peak, last])];
  return [
    panel(width, height, theme),
    text(20, 32, copy.trend, { size: 15, fill: theme.text, weight: 600, font: "heading" }),
    text(width - 20, 32, copy.trendNote(monthName(months[last].month, copy)), { size: 12, fill: theme.muted, anchor: "end" }),
    ...ticks.map((tick) => line(`M${left} ${Math.round(y(tick)) + 0.5}H${right}`, theme.border)
      + text(left - 10, y(tick) + 4, thousands(tick, copy), { size: 12, fill: theme.muted, anchor: "end", tabular: true })),
    `<path d="M${x(0)} ${bottom}L${points.join("L")}L${x(last)} ${bottom}z" fill="${theme.accent}" fill-opacity=".12"/>`,
    `<path d="M${points.slice(0, last).join("L")}" ${stroke}/>`,
    // El último tramo va punteado porque el mes no ha terminado.
    `<path d="M${points.slice(last - 1).join("L")}" ${stroke} stroke-dasharray="4 5"/>`,
    ...months.map((_, index) => `<circle cx="${x(index)}" cy="${y(months[index].value)}" r="3.5" fill="${index === last ? theme.surface : theme.accent}" stroke="${index === last ? theme.accent : theme.surface}" stroke-width="2"/>`),
    ...labelled.map((index) => text(x(index), y(months[index].value) - 11, thousands(months[index].value, copy), { size: 13, fill: theme.text, weight: 600, anchor: "middle", tabular: true })),
    ...months.map(({ month }, index) => text(x(index), height - 17, monthName(month, copy), { size: 12, fill: theme.muted, anchor: "middle" })),
  ].join("");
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
  return `${copy.title}: ${parts.join(", ")}. ${copy.trend}: ${months}. ${copy.breakdown}: ${kinds}.`;
}

const updatedLabel = (activity, copy) => `${copy.updated} ${formatDate(activity.updated, copy)}`;

export function render(activity, lang, theme) {
  const copy = COPY[lang];
  return document(900, 370, describe(activity, copy), [
    ...kpis(activity, copy).map((kpi, index) => place(index * 304, 0, kpiWide(kpi, theme, 292))),
    place(0, 96, trend(activity, copy, theme, 596, 248)),
    place(608, 96, breakdown(activity, copy, theme, 292, 248)),
    text(900, 364, updatedLabel(activity, copy), { size: 12, fill: theme.muted, anchor: "end" }),
  ].join(""));
}

export function renderMobile(activity, lang, theme) {
  const copy = COPY[lang];
  return document(400, 654, describe(activity, copy), [
    ...kpis(activity, copy).map((kpi, index) => place(index * 136, 0, kpiNarrow(kpi, theme, 128))),
    place(0, 126, trend(activity, copy, theme, 400, 238)),
    place(0, 374, breakdown(activity, copy, theme, 400, 248)),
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
