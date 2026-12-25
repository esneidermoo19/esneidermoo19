// Genera el panel de actividad del README con los datos de GitHub, en claro y oscuro,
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

const LEVELS = ["NONE", "FIRST_QUARTILE", "SECOND_QUARTILE", "THIRD_QUARTILE", "FOURTH_QUARTILE"];
const ATTEMPTS = 4;
const MAX_WAIT = 60_000;

const COPY = {
  es: {
    title: "Actividad del último año",
    months: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
    weekdays: [[1, "Lun"], [3, "Mié"], [5, "Vie"]],
    separator: ".",
    contributions: { all: "contribuciones priv. y púb.", public: "contribuciones públicas" },
    contributionsMobile: { all: ["contribuciones", "priv. y púb."], public: ["contribuciones", "públicas"] },
    active: "días activos, último mes", activeMobile: ["días activos,", "último mes"],
    merged: "mejoras integradas", mergedMobile: ["mejoras", "integradas"],
    of: "de", less: "Menos", more: "Más",
    legend: "Priv.: proyectos privados · Púb.: públicos",
    updated: "Datos al",
  },
  en: {
    title: "Activity over the last year",
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    weekdays: [[1, "Mon"], [3, "Wed"], [5, "Fri"]],
    separator: ",",
    contributions: { all: "priv. & pub. contributions", public: "public contributions" },
    contributionsMobile: { all: ["priv. & pub.", "contributions"], public: ["public", "contributions"] },
    active: "active days, last month", activeMobile: ["active days,", "last month"],
    merged: "merged changes", mergedMobile: ["merged", "changes"],
    of: "of", less: "Less", more: "More",
    legend: "Priv.: private projects · Pub.: public",
    updated: "Data as of",
  },
};

const QUERY = `query($login: String!, $merged: String!) {
  user(login: $login) { contributionsCollection {
    restrictedContributionsCount
    contributionCalendar { totalContributions weeks { contributionDays { date weekday contributionCount contributionLevel } } }
  } }
  search(query: $merged, type: ISSUE) { issueCount }
}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Cuánto esperar antes de reintentar: lo que pida GitHub o, si no dice, 2, 4 y 8 segundos.
function retryDelay(headers, attempt) {
  const seconds = Number(headers?.get("retry-after"));
  return Math.min(seconds > 0 ? seconds * 1000 : 2 ** attempt * 1000, MAX_WAIT);
}

export async function fetchActivity(user, { token = process.env.GITHUB_TOKEN, request = fetch, wait = sleep } = {}) {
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
      if (response.ok && !body.errors && body.data?.user) return parse(body.data);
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

function parse({ user, search }) {
  const { restrictedContributionsCount, contributionCalendar } = user.contributionsCollection;
  return {
    total: contributionCalendar.totalContributions,
    // GitHub solo cuenta lo privado si el perfil tiene activada "Private contributions".
    includesPrivate: restrictedContributionsCount > 0,
    merged: search.issueCount,
    weeks: contributionCalendar.weeks.map((week) => week.contributionDays),
  };
}

const thousands = (value, copy) => String(value).replace(/\B(?=(\d{3})+$)/g, copy.separator);

function formatDate(iso, copy) {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} ${copy.months[month - 1]} ${year}`;
}

function summarize({ total, merged, weeks }, copy) {
  const days = weeks.flat();
  const active = days.slice(-30).filter((day) => day.contributionCount > 0).length;
  return {
    values: [thousands(total, copy), `${active} ${copy.of} 30`, thousands(merged, copy)],
    updated: `${copy.updated} ${formatDate(days.at(-1).date, copy)}`,
  };
}

// Cuadrícula del año: una columna por semana y una fila por día.
function calendar(weeks, copy, theme, { x: gridX, y: gridY, pitch, size, radius, monthGap, labelSize }) {
  const parts = [];
  let previousMonth = null;
  let lastLabelX = -Infinity;
  weeks.forEach((days, index) => {
    const x = +(gridX + index * pitch).toFixed(2);
    const month = Number(days[0].date.slice(5, 7)) - 1;
    // Sin etiqueta en los extremos ni pegada a la anterior.
    if (month !== previousMonth && index > 0 && index < weeks.length - 2 && x - lastLabelX > monthGap) {
      parts.push(text(x, gridY - 8, copy.months[month], { size: labelSize, fill: theme.muted }));
      lastLabelX = x;
    }
    previousMonth = month;
    for (const day of days) {
      const fill = theme.levels[LEVELS.indexOf(day.contributionLevel)];
      parts.push(rect(x, +(gridY + day.weekday * pitch).toFixed(2), size, size, { fill, radius }));
    }
  });
  return parts.join("");
}

function scale(right, y, copy, theme, size) {
  const labelWidth = 34;
  const start = right - labelWidth - theme.levels.length * 15;
  return text(start - 6, y, copy.less, { size, fill: theme.muted, anchor: "end" })
    + theme.levels.map((fill, index) => rect(start + index * 15, y - 10, 12, 12, { fill, radius: 2.5 })).join("")
    + text(right, y, copy.more, { size, fill: theme.muted, anchor: "end" });
}

const describe = (values, copy, kind) =>
  `${copy.title}: ${values[0]} ${copy.contributions[kind]}, ${values[1]} ${copy.active}, ${values[2]} ${copy.merged}`;

export function render(activity, lang, theme) {
  const copy = COPY[lang];
  const kind = activity.includesPrivate ? "all" : "public";
  const { values, updated } = summarize(activity, copy);
  const labels = [copy.contributions[kind], copy.active, copy.merged];
  const grid = { x: 70, y: 146, pitch: 15.1, size: 12, radius: 2.5, monthGap: 34, labelSize: 13 };
  return document(900, 300, describe(values, copy, kind), [
    panel(900, 300, theme),
    ...[28, 340, 652].flatMap((x, index) => [
      text(x, 54, values[index], { size: 32, fill: theme.text, weight: 600, font: "heading", tabular: true }),
      text(x, 78, labels[index], { size: 15, fill: theme.muted }),
    ]),
    line("M28 101.5H872", theme.border),
    calendar(activity.weeks, copy, theme, grid),
    ...copy.weekdays.map(([weekday, name]) =>
      text(60, +(grid.y + weekday * grid.pitch + 10.5).toFixed(2), name, { size: 13, fill: theme.muted, anchor: "end" })),
    text(28, 277, activity.includesPrivate ? `${updated} · ${copy.legend}` : updated, { size: 13, fill: theme.muted }),
    scale(872, 277, copy, theme, 13),
  ].join(""));
}

export function renderMobile(activity, lang, theme) {
  const copy = COPY[lang];
  const kind = activity.includesPrivate ? "all" : "public";
  const { values, updated } = summarize(activity, copy);
  const labels = [copy.contributionsMobile[kind], copy.activeMobile, copy.mergedMobile];
  return document(400, 226, describe(values, copy, kind), [
    panel(400, 226, theme),
    ...[20, 156, 292].flatMap((x, index) => [
      text(x, 44, values[index], { size: 24, fill: theme.text, weight: 600, font: "heading", tabular: true }),
      ...labels[index].map((label, row) => text(x, 65 + row * 18, label, { size: 14, fill: theme.muted })),
    ]),
    line("M20 101.5H380", theme.border),
    calendar(activity.weeks, copy, theme, { x: 20, y: 132, pitch: 6.8, size: 5.6, radius: 1.2, monthGap: 40, labelSize: 13 }),
    text(20, 206, updated, { size: 13, fill: theme.muted }),
    scale(380, 206, copy, theme, 13),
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
  console.log(`${activity.total} contribuciones (incluye privadas: ${activity.includesPrivate}), ${activity.merged} pull requests fusionados, ${activity.weeks.length} semanas`);
}
