// Genera el panel "Mi actividad" del README con los datos de GitHub.
// Uso: GITHUB_TOKEN=... node scripts/actividad.mjs <usuario> <archivo de salida>
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";

const TEXT = "#f0f6fc";
const MUTED = "#a3b1c2";
const BORDER = "#2b3a4f";
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const COLORS = {
  NONE: "#162131",
  FIRST_QUARTILE: "#1f4f86",
  SECOND_QUARTILE: "#2b6fc0",
  THIRD_QUARTILE: "#4a9bf5",
  FOURTH_QUARTILE: "#a9d3ff",
};

const GRID_X = 72;
const GRID_Y = 156;
const PITCH = 15;

async function fetchActivity(user) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Falta la variable GITHUB_TOKEN");
  const query = `query($login: String!, $merged: String!) {
    user(login: $login) { contributionsCollection {
      restrictedContributionsCount
      contributionCalendar { totalContributions weeks { contributionDays { date weekday contributionCount contributionLevel } } }
    } }
    search(query: $merged, type: ISSUE) { issueCount }
  }`;
  const variables = { login: user, merged: `author:${user} is:pr is:merged is:public` };
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `bearer ${token}`, "content-type": "application/json", "user-agent": "profile-activity" },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json();
  if (!response.ok || body.errors || !body.data?.user) {
    throw new Error(`GitHub respondió ${response.status}: ${JSON.stringify(body.errors ?? body)}`);
  }
  const { restrictedContributionsCount, contributionCalendar } = body.data.user.contributionsCollection;
  return {
    total: contributionCalendar.totalContributions,
    // GitHub solo cuenta lo privado si el perfil tiene activada "Private contributions".
    includesPrivate: restrictedContributionsCount > 0,
    merged: body.data.search.issueCount,
    weeks: contributionCalendar.weeks.map((week) => week.contributionDays),
  };
}

const thousands = (value) => String(value).replace(/\B(?=(\d{3})+$)/g, ".");

const text = (x, y, content, { size = 14, fill = MUTED, weight = 400, anchor = "start" } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${content}</text>`;

const cell = (x, y, level) =>
  `<rect x="${x.toFixed(1)}" y="${y}" width="12.5" height="12.5" rx="2.5" fill="${COLORS[level]}" stroke="#fff" stroke-opacity="${level === "NONE" ? 0.55 : 0.7}" stroke-width=".8"/>`;

export function render({ total, includesPrivate, merged, weeks }) {
  const parts = [];
  const activeDays = weeks.flat().slice(-30).filter((day) => day.contributionCount > 0).length;
  const stats = [
    [32, thousands(total), includesPrivate ? "contribuciones priv. y púb." : "contribuciones públicas"],
    [345, `${activeDays} de 30`, "días trabajados, último mes"],
    [650, thousands(merged), "mejoras integradas"],
  ];
  for (const [x, value, label] of stats) {
    parts.push(text(x, 62, value, { size: 34, fill: TEXT, weight: 600 }), text(x, 88, label, { size: 16 }));
  }
  parts.push(`<path d="M32 114H868" stroke="${BORDER}"/>`);

  let previousMonth = null;
  let lastLabelX = -Infinity;
  weeks.forEach((days, index) => {
    const x = GRID_X + index * PITCH;
    const month = Number(days[0].date.slice(5, 7)) - 1;
    // Sin etiqueta en los extremos ni pegada a la anterior.
    if (month !== previousMonth && index > 0 && index < weeks.length - 1 && x - lastLabelX > 34) {
      parts.push(text(x, 146, MONTHS[month]));
      lastLabelX = x;
    }
    previousMonth = month;
    for (const day of days) parts.push(cell(x, GRID_Y + day.weekday * PITCH, day.contributionLevel));
  });
  for (const [weekday, name] of [[1, "Lun"], [3, "Mié"], [5, "Vie"]]) {
    parts.push(text(62, GRID_Y + weekday * PITCH + 11, name, { anchor: "end" }));
  }

  if (includesPrivate) parts.push(text(GRID_X, 286, "Priv.: proyectos privados · Púb.: proyectos públicos"));
  parts.push(text(740, 286, "Menos", { anchor: "end" }), text(834, 286, "Más"));
  Object.keys(COLORS).forEach((level, index) => parts.push(cell(748 + index * 16, 275, level)));

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 310" width="900" height="310" role="img" aria-label="Mi actividad del último año" font-family="-apple-system,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif"><defs><linearGradient id="f" x2="1" y2="1"><stop stop-color="#0d1420"/><stop offset="1" stop-color="#16243a"/></linearGradient></defs><rect x=".5" y=".5" width="899" height="309" rx="12" fill="url(#f)" stroke="${BORDER}"/>${parts.join("")}</svg>\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [user, output] = process.argv.slice(2);
  if (!user || !output) throw new Error("Uso: node scripts/actividad.mjs <usuario> <archivo de salida>");
  const activity = await fetchActivity(user);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, render(activity));
  console.log(`${activity.total} contribuciones (incluye privadas: ${activity.includesPrivate}), ${activity.merged} pull requests fusionados, ${activity.weeks.length} semanas`);
}
