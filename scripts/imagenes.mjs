// Genera las imágenes estáticas del README (portada, contacto, proyectos y tecnologías).
// Uso: node scripts/imagenes.mjs [carpeta de salida]   (por defecto, img)
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { LANGS, THEMES } from "./lib/tokens.mjs";
import { document, line, panel, rect, text } from "./lib/svg.mjs";
import { glyph, LOGOS, logo } from "./lib/icons.mjs";

const HERO = {
  es: {
    role: "Desarrollador de software",
    intro: ["Desarrollo soluciones de software para problemas reales,", "desde la arquitectura hasta el despliegue."],
    introMobile: ["Desarrollo soluciones de software para", "problemas reales, desde la arquitectura", "hasta el despliegue."],
    facts: [["Enfoque", "Backend y full stack"], ["SENA", "Análisis y Desarrollo de Software"], ["Ubicación", "Colombia"]],
    available: "Disponible para etapa productiva · abril de 2027",
    label: "Edwin Moreno, desarrollador de software",
  },
  en: {
    role: "Software Developer",
    intro: ["I build software for real problems,", "from architecture to deployment."],
    introMobile: ["I build software for real problems,", "from architecture to deployment."],
    facts: [["Focus", "Backend and full-stack"], ["SENA", "Software Analysis and Development"], ["Location", "Colombia"]],
    available: "Available for an internship · April 2027",
    label: "Edwin Moreno, software developer",
  },
};

const CONTACT = {
  portafolio: { icon: "portfolio", es: "Portafolio", en: "Portfolio" },
  linkedin: { icon: "linkedin", es: "LinkedIn", en: "LinkedIn" },
  correo: { icon: "mail", es: "Correo", en: "Email" },
};

const PROJECTS = [
  {
    name: "FincaTerra", tech: "FastAPI · PostgreSQL · React",
    es: { category: "Agro · Privado", summary: "Registros y cuentas de una finca en un solo lugar.", proof: "Más de 500 escenarios BDD en Gherkin." },
    en: { category: "Agriculture · Private", summary: "A farm's records and accounts in one place.", proof: "500+ BDD scenarios in Gherkin." },
  },
  {
    name: "Comanda", tech: "Go · PostgreSQL · React Native",
    es: { category: "Restaurantes · Privado", summary: "Pedidos del celular del mesero a la caja.", proof: "Funciona sin conexión y en tiempo real." },
    en: { category: "Restaurants · Private", summary: "Orders from the waiter's phone to the register.", proof: "Works offline and in real time." },
  },
  {
    name: "Zuapi", tech: "FastAPI · React · TypeScript",
    es: { category: "Utilidades · Público", summary: "Convierte audio, PDF, Word e imágenes en la web.", proof: "Más de 200 escenarios BDD en Gherkin." },
    en: { category: "Utilities · Public", summary: "Converts audio, PDF, Word and images online.", proof: "200+ BDD scenarios in Gherkin." },
  },
  {
    name: "Hotel_Fast", tech: "FastAPI · SQLAlchemy · PostgreSQL",
    es: { category: "Hotelería · Público", summary: "Reservas, huéspedes, pagos y reportes de un hotel.", proof: "Más de 400 pruebas automatizadas." },
    en: { category: "Hospitality · Public", summary: "A hotel's bookings, guests, payments and reports.", proof: "400+ automated tests." },
  },
];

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

// Foto de perfil de GitHub (la automática). Es una copia: si la foto cambia, hay que actualizarla aquí.
const AVATAR = [".#.#.", "#####", "#####", "..#..", ".#.#."];

function avatar(x, y, size, theme) {
  const radius = size / 2;
  const unit = size / 6; // cinco celdas y medio margen a cada lado
  const cells = AVATAR.flatMap((row, rowIndex) => [...row].map((mark, column) =>
    (mark === "#" ? `M${+((column + 0.5) * unit).toFixed(2)} ${+((rowIndex + 0.5) * unit).toFixed(2)}h${+unit.toFixed(2)}v${+unit.toFixed(2)}h-${+unit.toFixed(2)}z` : "")));
  return `<g transform="translate(${x} ${y})"><circle cx="${radius}" cy="${radius}" r="${radius}" fill="#F0F0F0" stroke="${theme.border}"/>`
    + `<path fill="#7DDB7A" d="${cells.join("")}"/></g>`;
}

function availability(x, y, label, theme, size = 13) {
  return `<circle cx="${x + 5}" cy="${y - 4.5}" r="4.500" fill="${theme.success}"/>`
    + text(x + 18, y, label, { size, fill: theme.success, weight: 500 });
}

function hero(lang, theme) {
  const copy = HERO[lang];
  const body = [
    panel(900, 184, theme),
    avatar(28, 38, 108, theme),
    text(164, 58, "Edwin Moreno", { size: 30, fill: theme.text, weight: 700, font: "heading" }),
    text(164, 82, copy.role, { size: 16, fill: theme.accent, weight: 500 }),
    ...copy.intro.map((value, index) => text(164, 109 + index * 21, value, { size: 15, fill: theme.text })),
    availability(164, 160, copy.available, theme, 14),
    line("M602.5 28V156", theme.border),
    ...copy.facts.flatMap(([name, value], index) => [
      text(630, 44 + index * 47, name, { size: 12, fill: theme.muted, font: "mono" }),
      text(630, 63 + index * 47, value, { size: 14, fill: theme.text }),
    ]),
  ];
  return document(900, 184, copy.label, body.join(""));
}

function heroMobile(lang, theme) {
  const copy = HERO[lang];
  const introEnd = 136 + (copy.introMobile.length - 1) * 23;
  const height = introEnd + 162;
  const body = [
    panel(400, height, theme),
    avatar(20, 22, 62, theme),
    text(96, 50, "Edwin Moreno", { size: 27, fill: theme.text, weight: 700, font: "heading" }),
    text(96, 75, copy.role, { size: 16, fill: theme.accent, weight: 500 }),
    ...copy.introMobile.map((value, index) => text(20, 122 + index * 23, value, { size: 17, fill: theme.text })),
    line(`M20 ${introEnd + 8.5}H380`, theme.border),
    ...copy.facts.flatMap(([name, value], index) => [
      text(20, introEnd + 36 + index * 26, name, { size: 13, fill: theme.muted, font: "mono" }),
      text(110, introEnd + 36 + index * 26, value, { size: 15, fill: theme.text }),
    ]),
    line(`M20 ${introEnd + 106.5}H380`, theme.border),
    availability(20, introEnd + 136, copy.available, theme, 14),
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

function projectCard(project, lang, theme, x, y, width) {
  const copy = project[lang];
  return `<g transform="translate(${x} ${y})">` + [
    panel(width, 118, theme),
    text(20, 33, project.name, { size: 18, fill: theme.text, weight: 600, font: "heading" }),
    text(width - 20, 32, copy.category, { size: 12, fill: theme.muted, anchor: "end", font: "mono" }),
    text(20, 58, copy.summary, { size: 14, fill: theme.text }),
    text(20, 78, copy.proof, { size: 14, fill: theme.muted }),
    text(20, 102, project.tech, { size: 12, fill: theme.accent, font: "mono" }),
  ].join("") + "</g>";
}

// Las cuatro tarjetas van en una sola imagen para conservar las dos columnas en cualquier ventana.
function projects(lang, theme, { width, columns }) {
  const gap = 12;
  const cardWidth = (width - gap * (columns - 1)) / columns;
  const height = Math.ceil(PROJECTS.length / columns) * (118 + gap) - gap;
  const cards = PROJECTS.map((project, index) =>
    projectCard(project, lang, theme, (index % columns) * (cardWidth + gap), Math.floor(index / columns) * (118 + gap), cardWidth));
  return document(width, height, PROJECTS.map((project) => project.name).join(", "), cards.join(""));
}

const stackItem = ([icon, label], lang, x, y, theme, size = 15) => {
  const name = typeof label === "string" ? label : label[lang];
  const draw = icon in LOGOS ? logo : glyph;
  return draw(icon, x, y - 13, 16, theme.muted) + text(x + 25, y, name, { size, fill: theme.text });
};

function stack(lang, theme) {
  const label = STACK.flatMap((group) => group.items.map(([, name]) => (typeof name === "string" ? name : name[lang]))).join(", ");
  const columns = STACK.map((group, column) => {
    const x = 28 + column * 174;
    return (column ? line(`M${x - 17.5} 24V168`, theme.border) : "")
      + text(x, 36, group[lang], { size: 13, fill: theme.accent, font: "mono" })
      + group.items.map((item, index) => stackItem(item, lang, x, 65 + index * 26, theme, 14)).join("");
  });
  return document(900, 192, label, panel(900, 192, theme) + columns.join(""));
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
    files[`proyectos/proyectos-${suffix}.svg`] = projects(lang, theme, { width: 900, columns: 2 });
    files[`proyectos/proyectos-movil-${suffix}.svg`] = projects(lang, theme, { width: 400, columns: 1 });
    for (const [id, entry] of Object.entries(CONTACT)) files[`contacto/${id}-${suffix}.svg`] = contact(entry, lang, theme);
  }
}
for (const [name, content] of Object.entries(files)) {
  const path = join(output, name);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}
console.log(`${Object.keys(files).length} imágenes en ${output}`);
