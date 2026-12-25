// Genera la tabla de contribuciones con un dragón que vuela sobre ella y la quema.
// Uso:
//   GITHUB_TOKEN=... node scripts/dragon.mjs <usuario> <carpeta de salida>
//   node scripts/dragon.mjs --levels niveles.json <carpeta de salida>   (sin red)
// niveles.json: lista de semanas; cada semana, 7 niveles de 0 a 4 (null = día sin celda).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const PITCH = 16; // distancia entre celdas
const CELL = 12;
const MARGIN_X = 16;
const MARGIN_Y = 46; // aire para las alas
const SPEED = 80; // px por segundo
const SEGMENTS = 50;

const THEMES = {
  light: { file: "github-contribution-grid-dragon.svg", levels: ["#ebedf0", "#9be9a8", "#40c463", "#30a14e", "#216e39"], border: "#1b1f230f", shadow: 0.2 },
  dark: { file: "github-contribution-grid-dragon-dark.svg", levels: ["#161b22", "#0e4429", "#006d32", "#26a641", "#39d353"], border: "#ffffff0a", shadow: 0.5 },
};

const n = (value, digits = 1) => String(Number(value.toFixed(digits)));

// ---------- Datos ----------

async function fetchLevels(user) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Falta la variable GITHUB_TOKEN");
  const query = `query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar {
    weeks { contributionDays { weekday contributionLevel } } } } } }`;
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `bearer ${token}`, "content-type": "application/json", "user-agent": "contribution-dragon" },
    body: JSON.stringify({ query, variables: { login: user } }),
  });
  const body = await response.json();
  if (!response.ok || body.errors || !body.data?.user) {
    throw new Error(`GitHub respondió ${response.status}: ${JSON.stringify(body.errors ?? body)}`);
  }
  const names = ["NONE", "FIRST_QUARTILE", "SECOND_QUARTILE", "THIRD_QUARTILE", "FOURTH_QUARTILE"];
  return body.data.user.contributionsCollection.contributionCalendar.weeks.map((week) => {
    const days = Array(7).fill(null);
    for (const day of week.contributionDays) days[day.weekday] = names.indexOf(day.contributionLevel);
    return days;
  });
}

// ---------- Ruta de vuelo ----------

// Circuito cerrado: ida ondulando por las filas de arriba, vuelta por las de abajo
// y un tramo fuera del cuadro, durante el cual la tabla vuelve a crecer.
function buildRoute(width) {
  const top = MARGIN_Y + 1.6 * PITCH + CELL / 2;
  const bottom = MARGIN_Y + 4.4 * PITCH + CELL / 2;
  const right = width + 50;
  const anchors = [];
  const wave = (x) => 15 * Math.sin(x / 27);
  for (let x = -40; x <= right; x += 20) anchors.push([x, top + wave(x)]);
  const middle = (top + bottom) / 2;
  anchors.push([right + 55, middle - 62], [right + 105, middle], [right + 55, middle + 62]);
  for (let x = right; x >= -40; x -= 20) anchors.push([x, bottom + wave(x + 40)]);
  anchors.push([-120, bottom + 25], [-210, bottom + 30], [-280, middle], [-210, top - 30], [-120, top - 20]);

  // Catmull-Rom cerrado, convertido a curvas de Bézier.
  const at = (i) => anchors[(i + anchors.length) % anchors.length];
  let d = `M${n(anchors[0][0])},${n(anchors[0][1])}`;
  const points = [];
  let length = 0;
  let previous = anchors[0];
  for (let i = 0; i < anchors.length; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${[...c1, ...c2, ...p2].map((v) => n(v)).join(",")}`;
    for (let step = 1; step <= 20; step++) {
      const t = step / 20;
      const u = 1 - t;
      const point = [0, 1].map((k) => u ** 3 * p1[k] + 3 * u * u * t * c1[k] + 3 * u * t * t * c2[k] + t ** 3 * p2[k]);
      const angle = Math.atan2(point[1] - previous[1], point[0] - previous[0]);
      length += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
      points.push({ x: point[0], y: point[1], angle, s: length });
      previous = point;
    }
  }
  return { d: `${d}Z`, points, length };
}

// Momento (en segundos) en que el aliento alcanza cada celda con contribuciones.
function burnTimes(cells, route) {
  for (const cell of cells) {
    let best = Infinity;
    for (const { x, y, angle, s } of route.points) {
      const dx = cell.cx - x;
      const dy = cell.cy - y;
      const ahead = dx * Math.cos(angle) + dy * Math.sin(angle);
      const side = Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle));
      if (ahead > 40 && ahead < 84 && side < 5 + (ahead - 34) * 0.4) {
        cell.burn = s / SPEED;
        break;
      }
      // Si el cono nunca la toca, arde cuando el fuego pasa más cerca.
      const distance = Math.hypot(ahead - 68, side);
      if (distance < best) {
        best = distance;
        cell.burn = s / SPEED;
      }
    }
  }
}

// Une las quemas cercanas en ráfagas de fuego [inicio, fin].
function fireBursts(cells) {
  const bursts = [];
  for (const time of cells.map((cell) => cell.burn).sort((a, b) => a - b)) {
    const last = bursts.at(-1);
    if (last && time - last[1] < 1.1) last[1] = time + 0.3;
    else bursts.push([Math.max(0.1, time - 0.3), time + 0.3]);
  }
  return bursts;
}

// ---------- Dibujo del dragón (visto desde arriba, mirando hacia +x) ----------

const mirror = (content) => `${content}<g transform="scale(1,-1)">${content}</g>`;

const DEFS = `
<linearGradient id="skin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a0713"/><stop offset=".22" stop-color="#a3142a"/><stop offset=".5" stop-color="#f0503c"/><stop offset=".78" stop-color="#a3142a"/><stop offset="1" stop-color="#4a0713"/></linearGradient>
<linearGradient id="gold" x1="1" x2="0"><stop offset="0" stop-color="#fff0a8"/><stop offset="1" stop-color="#e08a12"/></linearGradient>
<linearGradient id="horn" x1="1" x2="0"><stop offset="0" stop-color="#8a5a34"/><stop offset=".45" stop-color="#ecd9ae"/><stop offset="1" stop-color="#fffbea"/></linearGradient>
<linearGradient id="web" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#6d0c22"/><stop offset=".6" stop-color="#c4312f"/><stop offset="1" stop-color="#f58a3c"/></linearGradient>
<linearGradient id="breath"><stop offset="0" stop-color="#ffe27a"/><stop offset=".4" stop-color="#ff8a1f" stop-opacity=".9"/><stop offset=".72" stop-color="#f2541b" stop-opacity=".5"/><stop offset=".95" stop-color="#e5330f" stop-opacity="0"/></linearGradient>
<linearGradient id="core"><stop offset="0" stop-color="#fffef0"/><stop offset=".6" stop-color="#ffe066" stop-opacity=".9"/><stop offset="1" stop-color="#ffb02e" stop-opacity="0"/></linearGradient>
<g id="plate"><path d="M6,-8C1,-10.6-4,-10.4-7,-7.4Q-10.4,-4-8.6,0Q-10.4,4-7,7.4C-4,10.4 1,10.6 6,8Z" fill="url(#skin)" stroke="#35040d" stroke-width=".8"/><path d="M-3.5,-8.6Q-7,-6.4-5.2,-3.9Q-8,-2-6,0Q-8,2-5.2,3.9Q-7,6.4-3.5,8.6" fill="none" stroke="#ffb36b" stroke-opacity=".55" stroke-width=".8"/></g>
<path id="spike" d="M4,-2.6L-10.5,0L4,2.6Z" fill="url(#gold)" stroke="#7a3d06" stroke-width=".5"/>
<g id="leg"><path d="M3,-5C8,-11 7,-15 1,-18L-3,-16C1,-13 0,-10-5,-6Z" fill="#a3142a" stroke="#35040d" stroke-width=".8"/><path d="M2,-16L8,-20M0,-17L4,-24M-2,-16L-2,-23M-3,-15L-8,-18" stroke="#fbe7b2" stroke-width="1.7" stroke-linecap="round"/></g>
<g id="wing"><path d="M6,-3L15,-27L3,-57Q-4,-44-18,-49Q-17,-36-32,-34Q-25,-23-33,-14Q-18,-13-10,-3Z" fill="url(#web)" stroke="#35040d" stroke-width=".8" stroke-linejoin="round"/><path d="M15,-27Q-4,-34-18,-49M15,-27Q-12,-26-32,-34M15,-27Q-10,-14-33,-14" fill="none" stroke="#5c0a1c" stroke-width="1.3"/><path d="M4,-3Q14,-13 15,-27Q13,-42 3,-57" fill="none" stroke="#4a0713" stroke-width="3.4" stroke-linecap="round"/><path d="M4,-3Q14,-13 15,-27Q13,-42 3,-57" fill="none" stroke="#e0453a" stroke-width="1.5" stroke-linecap="round"/><path d="M14,-28L22,-33L16,-24Z" fill="#fbe7b2"/></g>
<g id="tail"><path d="M4,-1.6Q-8,-3-13,-11Q-15,-5-24,-6Q-19,-2-30,0Q-19,2-24,6Q-15,5-13,11Q-8,3 4,1.6Z" fill="url(#gold)" stroke="#7a3d06" stroke-width=".7"/><path d="M2,0L-22,0M-5,-1L-13,-6M-5,1L-13,6" stroke="#c9450f" stroke-width="1"/></g>
<g id="flame"><path d="M0,3C-6,3-7,-3-3,-7C-3,-4-1,-4-1,-6C-1,-10 1,-12 3,-14C2,-9 7,-6 6,-1C5.5,2 3,3 0,3Z" fill="#ff7a1a"/><path d="M0,2.5C-3.5,2.5-3.5,-1.5-1,-4C0,-2 1,-4 1.5,-6C1.5,-3 4,-2 3.5,.5C3,2 1.5,2.5 0,2.5Z" fill="#ffe27a"/><circle cx="-5" cy="-11" r="1" fill="#ffb02e"/><circle cx="6" cy="-14" r=".8" fill="#ff7a1a"/></g>`;

const HEAD = `
<g class="mane">${mirror(`<path d="M2,-5Q-12,-7-22,-15Q-13,-14-8,-14Q-16,-19-20,-25Q-8,-21 0,-13L8,-8Z" fill="url(#gold)" stroke="#7a3d06" stroke-width=".6"/>`)}</g>
<g class="whisker"><path d="M33,-5C40,-16 28,-24 14,-25S-6,-32-14,-28" fill="none" stroke="#ffd45e" stroke-width="1.5" stroke-linecap="round"/></g>
<g transform="scale(1,-1)"><g class="whisker"><path d="M33,-5C40,-16 28,-24 14,-25S-6,-32-14,-28" fill="none" stroke="#ffd45e" stroke-width="1.5" stroke-linecap="round"/></g></g>
<path d="M14,-8L36,-5.5Q41,0 36,5.5L14,8Z" fill="#5c0a1c" stroke="#35040d" stroke-width=".8"/>
${mirror(`<path d="M34,-5.2L38.5,-6.5L37,-3Z" fill="#fff"/>`)}
<path d="M-4,-8C2,-13 9,-14 14,-11.5C19,-9 22,-6.5 28,-6.5C33,-7.5 37,-5 37,0C37,5 33,7.5 28,6.5C22,6.5 19,9 14,11.5C9,14 2,13-4,8Q-7,0-4,-8Z" fill="url(#skin)" stroke="#35040d" stroke-width="1"/>
${mirror(`<path d="M8,-9C3,-17-8,-19-20,-15C-26,-13-30,-15-33,-19C-31,-10-24,-7-16,-9C-8,-11-2,-9 2,-5Z" fill="url(#horn)" stroke="#5e3b1c" stroke-width=".7"/><path d="M-6,-16.5L-5,-10.5M-12,-16.5L-11,-10.2M-18,-15.5L-17,-9" stroke="#8a5a34" stroke-width=".7"/><path d="M8,-10.5Q15,-11.5 21,-6L13,-5.5Z" fill="#ffcf5a" stroke="#7a3d06" stroke-width=".5"/><g class="eye"><ellipse cx="16" cy="-7" rx="3.4" ry="2" fill="#eaffb0"/><ellipse cx="16.6" cy="-7" rx=".8" ry="1.9" fill="#1a0205"/></g><ellipse cx="33" cy="-2.8" rx="1.5" ry=".9" fill="#35040d"/><path d="M22,-4Q27,-2.5 31,-5" fill="none" stroke="#4a0713" stroke-width=".8"/>`)}
<path d="M26,0L12,-2.6L-4,-3.5L-9,0L-4,3.5L12,2.6Z" fill="url(#gold)" stroke="#7a3d06" stroke-width=".5"/>
<path d="M14,-2L9,0L14,2M6,-2.6L1,0L6,2.6" fill="none" stroke="#b3560b" stroke-width=".8"/>`;

function breath() {
  const puffs = Array.from({ length: 9 }, (_, i) => {
    const y = [0, -5, 4, -2, 6, -6, 2, -4, 5][i];
    return `<circle class="puff" style="--y:${y * 2.6}px;--p:${n(-i * 0.078, 3)}s" cx="40" r="${3 + (i % 3)}" fill="${["#ffd34d", "#ff8a1f", "#f2541b"][i % 3]}"/>`;
  }).join("");
  return `<g class="fire"><path class="lick" d="M36,-3C48,-5 58,-17 80,-21C76,-16 80,-14 92,-15C86,-10 90,-7 104,-3C94,-1 94,3 98,9C88,8 84,11 86,19C66,18 50,6 36,3Z" fill="url(#breath)"/>${puffs}<path class="lick two" d="M36,-2C50,-4 60,-10 78,-11C74,-5 84,-3 86,1C78,3 80,8 74,11C58,9 50,4 36,2Z" fill="url(#core)"/></g>`;
}

function dragon(duration, shadowOpacity) {
  const place = (offset, content) => `<g class="fly" style="--d:${n(-(duration - offset / SPEED), 3)}s">${content}</g>`;
  const segments = [];
  let offset = 5;
  for (let i = 0; i < SEGMENTS; i++) {
    const t = i / (SEGMENTS - 1);
    // Cuello fino, pecho ancho y cola que se afila.
    const size = t < 0.2 ? 0.8 + 0.35 * Math.sin((t / 0.2) * (Math.PI / 2)) : 1.15 - 0.97 * ((t - 0.2) / 0.8) ** 1.15;
    segments.push({ offset, size });
    offset += 2.2 + 4.6 * size;
  }
  const scaled = (size, content) => `<g transform="scale(${n(size, 2)})">${content}</g>`;
  const legs = (phase) => mirrorEach((side) => `<g class="leg" style="--p:${phase + side * 0.5}s"><use href="#leg"/></g>`);
  const wings = mirrorEach(() => `<g class="wing"><use href="#wing"/></g>`);

  const body = [place(offset - 2, `<g class="tail"><use href="#tail"/></g>`)];
  const shadow = [];
  for (let i = SEGMENTS - 1; i >= 0; i--) {
    const { offset: at, size } = segments[i];
    if (i === 27) body.push(place(at, scaled(0.95, legs(0.3))));
    if (i === 15) body.push(place(at, legs(0)));
    if (i === 9) body.push(place(at, wings));
    body.push(place(at, scaled(size, `<use href="#plate"/>${i % 2 ? "" : '<use href="#spike"/>'}`)));
    if (i % 2 === 0) shadow.push(place(at, `<ellipse rx="9" ry="${n(size * 9)}"/>`));
    if (i === 9) shadow.push(place(at, mirrorEach(() => `<g class="wing"><path d="M6,-3L15,-27L3,-57L-18,-49L-32,-34L-33,-14L-10,-3Z"/></g>`)));
  }
  shadow.push(place(0, `<ellipse cx="14" rx="22" ry="11"/>`));
  body.push(place(0, `${breath()}${HEAD}`));
  return `<g transform="translate(5,11)" opacity="${shadowOpacity}">${shadow.join("")}</g>${body.join("\n")}`;
}

function mirrorEach(draw) {
  return `${draw(0)}<g transform="scale(1,-1)">${draw(1)}</g>`;
}

// ---------- SVG ----------

function render(weeks, theme) {
  const width = weeks.length * PITCH - (PITCH - CELL) + 2 * MARGIN_X;
  const height = 7 * PITCH - (PITCH - CELL) + 2 * MARGIN_Y;
  const route = buildRoute(width);
  const duration = route.length / SPEED;
  const percent = (seconds) => `${n((seconds / duration) * 100, 2)}%`;

  const cells = weeks.flatMap((days, column) =>
    days.flatMap((level, row) => {
      if (level === null) return [];
      const x = MARGIN_X + column * PITCH;
      const y = MARGIN_Y + row * PITCH;
      return [{ x, y, cx: x + CELL / 2, cy: y + CELL / 2, level, column }];
    }),
  );
  const active = cells.filter((cell) => cell.level > 0);
  burnTimes(active, route);

  const empty = theme.levels[0];
  const regrow = duration - 4.2;
  const rules = active.map((cell, i) => {
    const color = theme.levels[cell.level];
    const back = regrow + (cell.column / weeks.length) * 2.4;
    return `@keyframes c${i}{0%,${percent(cell.burn)}{fill:${color}}${percent(cell.burn + 0.12)}{fill:#fff3b0}${percent(cell.burn + 0.5)}{fill:#ff8a1f}${percent(cell.burn + 1.3)}{fill:#8f2a0c}${percent(cell.burn + 2.4)},${percent(back)}{fill:${empty}}${percent(back + 0.25)}{fill:#d8ffe0}${percent(back + 0.8)},to{fill:${color}}}`;
  });

  const off = "opacity:0;transform:scaleX(.2)";
  const on = "opacity:1;transform:none";
  const bursts = fireBursts(active)
    .map(([start, end]) => `${percent(start - 0.1)}{${off}}${percent(start + 0.15)},${percent(end)}{${on}}${percent(end + 0.3)}{${off}}`)
    .join("");

  const style = `
rect{width:${CELL}px;height:${CELL}px;rx:2px;fill:${empty};stroke:${theme.border}}
.a{animation:${n(duration, 3)}s linear infinite}
.fly{offset-path:path("${route.d}");offset-rotate:auto;animation:fly ${n(duration, 3)}s linear infinite}
.burn{opacity:0;animation:burn ${n(duration, 3)}s linear infinite}
.fire{opacity:0;transform-origin:36px 0;animation:fire ${n(duration, 3)}s linear infinite}
.lick{transform-origin:36px 0;animation:lick .23s ease-in-out infinite alternate}
.two{animation-duration:.17s}
.puff{animation:puff .7s linear infinite}
.wing{animation:flap 1.3s ease-in-out infinite alternate}
.leg{animation:paddle 1s ease-in-out infinite alternate}
.tail{animation:sway .8s ease-in-out infinite alternate}
.mane{animation:mane .6s ease-in-out infinite alternate}
.whisker{transform-origin:33px -5px;animation:whisker 1.1s ease-in-out infinite alternate}
.eye{transform-origin:16px -7px;animation:blink 4.3s linear infinite}
.fly,.burn,.fire,.lick,.puff,.wing,.leg,.tail,.mane,.whisker,.eye,.a{animation-delay:calc(var(--d,0s) + var(--p,0s) + var(--still,0s))}
@keyframes fly{to{offset-distance:100%}}
@keyframes burn{0%{opacity:0;transform:scale(.2)}${percent(0.2)}{opacity:1;transform:scale(1.1)}${percent(0.5)}{transform:scale(.9,1.25)}${percent(0.8)}{transform:scale(1.1,.95)}${percent(1.2)}{opacity:.9;transform:scale(.85,1.1)}${percent(1.9)},to{opacity:0;transform:translateY(-8px) scale(.3)}}
@keyframes fire{0%{${off}}${bursts}to{${off}}}
@keyframes lick{0%{transform:scale(.88,.82)}to{transform:scale(1.04,1.08)}}
@keyframes puff{0%{opacity:.95;transform:scale(1)}to{opacity:0;transform:translate(56px,var(--y))}}
@keyframes flap{0%{transform:scaleY(1) skewX(0)}to{transform:scaleY(.62) skewX(14deg)}}
@keyframes paddle{0%{transform:rotate(-14deg)}to{transform:rotate(16deg)}}
@keyframes sway{0%{transform:rotate(-16deg)}to{transform:rotate(16deg)}}
@keyframes mane{0%{transform:scale(1)}to{transform:scale(1.08,.9)}}
@keyframes whisker{0%{transform:rotate(-7deg)}to{transform:rotate(9deg)}}
@keyframes blink{0%,94%{transform:none}97%{transform:scaleY(.1)}to{transform:none}}
@media (prefers-reduced-motion:reduce){svg{--still:-7s}*{animation-play-state:paused!important}}
${rules.join("\n")}`;

  const grid = cells
    .map((cell) => {
      const index = active.indexOf(cell);
      const paint = index < 0 ? "" : ` class="a" style="animation-name:c${index};fill:${theme.levels[cell.level]}"`;
      return `<rect x="${cell.x}" y="${cell.y}"${paint}/>`;
    })
    .join("");
  const flames = active
    .map((cell) => `<g transform="translate(${cell.cx},${cell.cy + 3}) scale(${n(0.6 + cell.level * 0.15, 2)})"><use class="burn" style="--d:${n(cell.burn, 2)}s" href="#flame"/></g>`)
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Dragón quemando la tabla de contribuciones"><style>${style}</style><defs>${DEFS}</defs>
${grid}
${flames}
${dragon(duration, theme.shadow)}
</svg>
`;
}

const args = process.argv.slice(2);
const offline = args[0] === "--levels";
const [source, outDir] = offline ? args.slice(1) : args;
if (!source || !outDir) {
  console.error("Uso: node scripts/dragon.mjs <usuario> <carpeta de salida>");
  process.exit(1);
}
const weeks = offline ? JSON.parse(await readFile(source, "utf8")) : await fetchLevels(source);
await mkdir(outDir, { recursive: true });
for (const theme of Object.values(THEMES)) {
  const svg = render(weeks, theme);
  await writeFile(join(outDir, theme.file), svg);
  console.log(`${theme.file}: ${weeks.length} semanas, ${Math.round(svg.length / 1024)} KB`);
}
