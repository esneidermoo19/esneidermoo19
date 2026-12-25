// Genera las imágenes estáticas del README (portada, contacto, proyectos y tecnologías).
// Uso: node scripts/imagenes.mjs [carpeta de salida]   (por defecto, img)
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { LANGS, THEMES } from "./lib/tokens.mjs";
import { chips, document, line, panel, rect, text } from "./lib/svg.mjs";
import { glyph, LOGOS, logo } from "./lib/icons.mjs";

const HERO = {
  es: {
    role: "Desarrollador de software",
    intro: ["Desarrollo soluciones de software para problemas reales,", "desde la arquitectura hasta el despliegue."],
    introMobile: ["Desarrollo soluciones de software para", "problemas reales, desde la arquitectura", "hasta el despliegue."],
    facts: [["Enfoque", "Backend y full stack"], ["Formación", "Análisis y Desarrollo de Software"], ["Institución", "SENA"], ["Ubicación", "Colombia"]],
    available: "Disponible para etapa productiva · abril de 2027",
    label: "Edwin Moreno, desarrollador de software",
  },
  en: {
    role: "Software Developer",
    intro: ["I build software for real problems,", "from architecture to deployment."],
    introMobile: ["I build software for real problems,", "from architecture to deployment."],
    facts: [["Focus", "Backend and full-stack"], ["Studies", "Software Analysis and Development"], ["School", "SENA"], ["Location", "Colombia"]],
    available: "Available for an internship · April 2027",
    label: "Edwin Moreno, software developer",
  },
};

const CONTACT = {
  portafolio: { icon: "portfolio", es: "Portafolio", en: "Portfolio" },
  linkedin: { icon: "linkedin", es: "LinkedIn", en: "LinkedIn" },
  correo: { icon: "mail", es: "Correo", en: "Email" },
};

const PROJECTS = {
  fincaterra: {
    name: "FincaTerra", tech: ["FastAPI", "PostgreSQL", "React"],
    flow: { es: [["Avícola", "Ganado", "Bijao"], ["Finanzas"]], en: [["Poultry", "Cattle", "Bijao"], ["Finance"]] },
    es: { category: "Agro · Full stack", access: "Privado", proof: "Más de 500 escenarios BDD en Gherkin" },
    en: { category: "Agriculture · Full-stack", access: "Private", proof: "500+ BDD scenarios in Gherkin" },
  },
  comanda: {
    name: "Comanda", tech: ["Go", "PostgreSQL", "React Native"],
    flow: { es: [["App móvil"], ["API en Go"], ["Caja web"]], en: [["Mobile app"], ["Go API"], ["Web register"]] },
    es: { category: "Restaurantes · Full stack", access: "Privado", proof: "Pedidos sin conexión y en tiempo real" },
    en: { category: "Restaurants · Full-stack", access: "Private", proof: "Offline orders and real-time updates" },
  },
  zuapi: {
    name: "Zuapi", tech: ["FastAPI", "React", "TypeScript"],
    flow: { es: [["Archivo"], ["Proceso"], ["Descarga"]], en: [["File"], ["Job"], ["Download"]] },
    es: { category: "Utilidades · Full stack", access: "Público · Demo", proof: "Más de 200 escenarios BDD en Gherkin" },
    en: { category: "Utilities · Full-stack", access: "Public · Demo", proof: "200+ BDD scenarios in Gherkin" },
  },
  "hotel-fast": {
    name: "Hotel_Fast", tech: ["FastAPI", "SQLAlchemy", "PostgreSQL"],
    flow: { es: [["Rutas"], ["Servicios"], ["Modelos"]], en: [["Routers"], ["Services"], ["Models"]] },
    es: { category: "Hotelería · Backend", access: "Público", proof: "Más de 400 pruebas automatizadas" },
    en: { category: "Hospitality · Backend", access: "Public", proof: "400+ automated tests" },
  },
};

const STACK = [
  { es: "Backend", en: "Backend", items: [["python", "Python"], ["fastapi", "FastAPI"], ["go", "Go"]] },
  { es: "Frontend", en: "Frontend", items: [["react", "React"], ["typescript", "TypeScript"], ["flutter", "Flutter"]] },
  { es: "Datos", en: "Databases", items: [["postgresql", "PostgreSQL"], ["supabase", "Supabase"], ["sqlite", "SQLite"]] },
  { es: "DevOps", en: "DevOps", items: [["docker", "Docker"], ["linux", "Linux"], ["coolify", "Coolify"], ["git", "Git"], ["githubactions", "GitHub Actions"]] },
  {
    es: "Ingeniería", en: "Engineering",
    items: [["test", { es: "Pruebas", en: "Testing" }], ["api", "REST APIs"], ["spec", "SDD"], ["behavior", "BDD"], ["loop", "CI/CD"]],
  },
];

// Monograma EM: la columna derecha de la E es la primera columna de la M.
function monogram(x, y, size, theme) {
  const scale = size / 96;
  return `<g transform="translate(${x} ${y}) scale(${+scale.toFixed(4)})">`
    + rect(0.5, 0.5, 95, 95, { fill: theme.elevated, stroke: theme.border, radius: 20 })
    + `<path fill="${theme.text}" d="M18 28h22v9H27v6.500h11v9H27V59h13v9H18z"/>`
    + `<path fill="${theme.accent}" d="M45 28h9l8 15 8-15h9v40h-9V45.500L62 60l-8-14.500V68h-9z"/></g>`;
}

function availability(x, y, label, theme, size = 13) {
  return `<circle cx="${x + 5}" cy="${y - 4.5}" r="4.500" fill="${theme.success}"/>`
    + text(x + 18, y, label, { size, fill: theme.success, weight: 500 });
}

function hero(lang, theme) {
  const copy = HERO[lang];
  const body = [
    panel(900, 264, theme),
    monogram(36, 36, 72, theme),
    text(128, 68, "Edwin Moreno", { size: 34, fill: theme.text, weight: 700, font: "heading" }),
    text(128, 98, copy.role, { size: 18, fill: theme.accent, weight: 500 }),
    ...copy.intro.map((value, index) => text(36, 152 + index * 27, value, { size: 18, fill: theme.text })),
    availability(36, 227, copy.available, theme, 14),
    line("M572.5 36V228", theme.border),
    ...copy.facts.flatMap(([name, value], index) => [
      text(600, 48 + index * 50, name, { size: 12, fill: theme.muted, font: "mono" }),
      text(600, 68 + index * 50, value, { size: 15, fill: theme.text }),
    ]),
  ];
  return document(900, 264, copy.label, body.join(""));
}

function heroMobile(lang, theme) {
  const copy = HERO[lang];
  const introEnd = 136 + (copy.introMobile.length - 1) * 23;
  const height = introEnd + 188;
  const body = [
    panel(400, height, theme),
    monogram(20, 24, 60, theme),
    text(96, 50, "Edwin Moreno", { size: 27, fill: theme.text, weight: 700, font: "heading" }),
    text(96, 75, copy.role, { size: 16, fill: theme.accent, weight: 500 }),
    ...copy.introMobile.map((value, index) => text(20, 122 + index * 23, value, { size: 17, fill: theme.text })),
    line(`M20 ${introEnd + 8.5}H380`, theme.border),
    ...copy.facts.flatMap(([name, value], index) => [
      text(20, introEnd + 36 + index * 26, name, { size: 13, fill: theme.muted, font: "mono" }),
      text(126, introEnd + 36 + index * 26, value, { size: 15, fill: theme.text }),
    ]),
    line(`M20 ${introEnd + 132.5}H380`, theme.border),
    availability(20, introEnd + 162, copy.available, theme, 14),
  ];
  return document(400, height, copy.label, body.join(""));
}

function contact({ icon, ...labels }, lang, theme) {
  const label = labels[lang];
  const width = Math.round(label.length * 7.2 + 54);
  return document(width, 36, label, rect(0.5, 0.5, width - 1, 35, { fill: theme.elevated, stroke: theme.border })
    + glyph(icon, 14, 10, 16, theme.accent)
    + text(38, 23, label, { size: 14, fill: theme.text, weight: 500 }));
}

// Diagrama del recorrido principal: columnas de cajas unidas por flechas.
function flow(columns, x, y, width, height, theme) {
  const gap = 30;
  const stacked = columns.some((column) => column.length > 1);
  const parts = [];
  if (stacked) {
    // Varias entradas que alimentan un mismo destino.
    const [sources, [target]] = columns;
    const boxWidth = 78;
    sources.forEach((label, index) => {
      const left = x + index * (boxWidth + 8);
      parts.push(rect(left + 0.5, y + 0.5, boxWidth, height, { fill: theme.canvas, stroke: theme.border }));
      parts.push(text(left + boxWidth / 2, y + height / 2 + 5, label, { size: 13, fill: theme.text, anchor: "middle" }));
    });
    const end = x + sources.length * (boxWidth + 8) - 8;
    parts.push(arrow(end + 4, y + height / 2, gap - 8, theme));
    const left = end + gap;
    parts.push(rect(left + 0.5, y + 0.5, x + width - left - 1, height, { fill: theme.canvas, stroke: theme.accent }));
    parts.push(text((left + x + width) / 2, y + height / 2 + 5, target, { size: 13, fill: theme.text, anchor: "middle" }));
    return parts.join("");
  }
  const boxWidth = (width - gap * (columns.length - 1)) / columns.length;
  columns.forEach(([label], index) => {
    const left = x + index * (boxWidth + gap);
    const isCore = index === 1;
    parts.push(rect(+(left + 0.5).toFixed(1), y + 0.5, +(boxWidth - 1).toFixed(1), height, { fill: theme.canvas, stroke: isCore ? theme.accent : theme.border }));
    parts.push(text(+(left + boxWidth / 2).toFixed(1), y + height / 2 + 5, label, { size: 13, fill: theme.text, anchor: "middle" }));
    if (index < columns.length - 1) parts.push(arrow(left + boxWidth + 4, y + height / 2, gap - 8, theme));
  });
  return parts.join("");
}

const arrow = (x, y, length, theme) =>
  `<path d="M${+x.toFixed(1)} ${y + 0.5}h${length}m-5-4 5 4-5 4" fill="none" stroke="${theme.accent}" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round"/>`;

function project(entry, lang, theme) {
  const copy = entry[lang];
  // Los 8 px transparentes de abajo separan las tarjetas cuando se apilan.
  return document(410, 234, `${entry.name}. ${copy.category}. ${copy.proof}. ${entry.tech.join(", ")}`, [
    panel(410, 226, theme),
    text(22, 34, copy.category, { size: 12, fill: theme.muted, font: "mono" }),
    text(388, 34, copy.access, { size: 12, fill: theme.muted, anchor: "end", font: "mono" }),
    text(22, 66, entry.name, { size: 23, fill: theme.text, weight: 600, font: "heading" }),
    flow(entry.flow[lang], 22, 86, 366, 36, theme),
    text(22, 152, copy.proof, { size: 14, fill: theme.text }),
    chips(22, 177, entry.tech, theme),
  ].join(""));
}

const stackItem = ([icon, label], lang, x, y, theme, size = 15) => {
  const name = typeof label === "string" ? label : label[lang];
  const draw = icon in LOGOS ? logo : glyph;
  return draw(icon, x, y - 13, 16, theme.muted) + text(x + 25, y, name, { size, fill: theme.text });
};

function stack(lang, theme) {
  const rowHeight = 48;
  const height = STACK.length * rowHeight + 16;
  const label = STACK.flatMap((group) => group.items.map(([, name]) => (typeof name === "string" ? name : name[lang]))).join(", ");
  const rows = STACK.map((group, row) => {
    const y = 8 + row * rowHeight;
    return (row ? line(`M28 ${y + 0.5}H872`, theme.border) : "")
      + text(28, y + 30, group[lang], { size: 13, fill: theme.accent, font: "mono" })
      + group.items.map((item, index) => stackItem(item, lang, 176 + index * 140, y + 29, theme)).join("");
  });
  return document(900, height, label, panel(900, height, theme) + rows.join(""));
}

function stackMobile(lang, theme) {
  const parts = [];
  let y = 0;
  STACK.forEach((group, row) => {
    if (row) parts.push(line(`M20 ${y + 0.5}H380`, theme.border));
    parts.push(text(20, y + 32, group[lang], { size: 14, fill: theme.accent, font: "mono" }));
    group.items.forEach((item, index) => {
      parts.push(stackItem(item, lang, 20 + (index % 2) * 180, y + 62 + Math.floor(index / 2) * 30, theme, 16));
    });
    y += 82 + (Math.ceil(group.items.length / 2) - 1) * 30;
  });
  const label = STACK.map((group) => group[lang]).join(", ");
  return document(400, y, label, panel(400, y, theme) + parts.join(""));
}

const output = process.argv[2] ?? "img";
const files = {};
for (const [themeName, theme] of Object.entries(THEMES)) {
  for (const lang of LANGS) {
    const suffix = `${lang}-${themeName}`;
    files[`portada/portada-${suffix}.svg`] = hero(lang, theme);
    files[`portada/portada-movil-${suffix}.svg`] = heroMobile(lang, theme);
    files[`tecnologias/tecnologias-${suffix}.svg`] = stack(lang, theme);
    files[`tecnologias/tecnologias-movil-${suffix}.svg`] = stackMobile(lang, theme);
    for (const [id, entry] of Object.entries(CONTACT)) files[`contacto/${id}-${suffix}.svg`] = contact(entry, lang, theme);
    for (const [id, entry] of Object.entries(PROJECTS)) files[`proyectos/${id}-${suffix}.svg`] = project(entry, lang, theme);
  }
}
for (const [name, content] of Object.entries(files)) {
  const path = join(output, name);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}
console.log(`${Object.keys(files).length} imágenes en ${output}`);
