// node --test scripts/*.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchActivity, level, render, renderMobile, shares } from "./actividad.mjs";
import { THEMES } from "./lib/tokens.mjs";

const NOW = new Date("2026-12-25T00:10:00Z"); // 24 de diciembre en Colombia

// 370 días hasta el 25 de diciembre de 2026, con una contribución diaria.
function sampleWeeks() {
  const days = Array.from({ length: 370 }, (_, index) => ({
    date: new Date(Date.UTC(2025, 11, 21 + index)).toISOString().slice(0, 10), contributionCount: 1,
  }));
  return Array.from({ length: 53 }, (_, week) => ({ contributionDays: days.slice(week * 7, week * 7 + 7) }));
}

const collection = {
  totalCommitContributions: 300, totalPullRequestContributions: 90,
  totalPullRequestReviewContributions: 0, totalIssueContributions: 10,
  restrictedContributionsCount: 834,
  contributionCalendar: { totalContributions: 1234, weeks: sampleWeeks() },
};

const reply = (status, body, headers = {}) => ({
  status, ok: status < 400, headers: new Headers(headers), json: async () => body,
});
const success = (changes = {}) => reply(200, { data: {
  user: { contributionsCollection: { ...collection, ...changes } }, search: { issueCount: 56 },
} });

function fakeGitHub(replies) {
  const waits = [];
  const options = { token: "t", now: NOW, request: async () => replies.shift(), wait: async (ms) => waits.push(ms) };
  return { options, waits };
}
const load = (changes) => fetchActivity("x", fakeGitHub([success(changes)]).options);

test("suma cada mes completo, en orden, y cuenta los días activos", async () => {
  const activity = await load();
  assert.deepEqual(activity.months.map(({ month }) => month),
    Array.from({ length: 12 }, (_, index) => `2026-${String(index + 1).padStart(2, "0")}`));
  assert.deepEqual(activity.months.map(({ value }) => value), [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 25]);
  assert.equal(activity.activeDays, 30);
  assert.equal(activity.updated, "2026-12-24");
});

test("muestra los datos sin cambiarlos", async () => {
  const activity = await load();
  for (const draw of [render, renderMobile]) {
    const svg = draw(activity, "es", THEMES.dark);
    for (const value of ["1.234", "56", "300 · 75 %", "90 · 23 %", "0 · 0 %", "10 · 3 %", "Actualizado el 24 dic 2026"]) {
      assert.ok(svg.includes(`>${value}<`), value);
    }
    assert.match(svg, /% sobre 400 públicas de estos 4 tipos/);
    assert.match(svg, /834 privadas/);
  }
  const english = render(activity, "en", THEMES.light);
  assert.match(english, />1,234</);
  assert.match(english, />300 · 75%</);
});

test("distingue un dato que falta de un cero", async () => {
  const svg = render(await load({ totalIssueContributions: null }), "es", THEMES.dark);
  assert.match(svg, />Sin datos</);
  assert.match(svg, />0</);
  assert.doesNotMatch(svg, /\d %/);
  assert.deepEqual(shares({ a: 0, b: 0 }).items.map(({ percent }) => percent), [null, null]);
});

test("dice que son públicas cuando GitHub no cuenta las privadas", async () => {
  const svg = render(await load({ restrictedContributionsCount: 0 }), "es", THEMES.dark);
  assert.match(svg, /contribuciones públicas/);
  assert.doesNotMatch(svg, /priv/i);
});

test("muestra la leyenda en el idioma de cada versión", async () => {
  const activity = await load();
  for (const draw of [render, renderMobile]) {
    assert.match(draw(activity, "es", THEMES.dark), /Diciembre · Mes en curso<.*>Menos<.*>Más</);
    assert.match(draw(activity, "en", THEMES.dark), /December · Month in progress<.*>Less<.*>More</);
  }
});

test("deja el nivel 0 para meses sin actividad y el 4 para el más activo", () => {
  assert.deepEqual([0, 3, 32, 98, 477, 592].map((value) => level(value, 592)), [0, 1, 1, 2, 3, 4]);
  assert.equal(level(0, 0), 0);
});

test("reintenta y respeta la espera que pide GitHub", async () => {
  const { options, waits } = fakeGitHub([reply(429, {}, { "retry-after": "7" }), reply(502, {}), success()]);
  assert.equal((await fetchActivity("x", options)).total, 1234);
  assert.deepEqual(waits, [7000, 4000]);
});

test("falla sin mostrar el detalle del error", async () => {
  const limited = reply(200, { errors: [{ type: "RATE_LIMITED", message: "detalle interno" }] });
  const { options } = fakeGitHub([limited, limited, limited, limited]);
  await assert.rejects(fetchActivity("x", options), { message: "GitHub respondió 200 RATE_LIMITED" });
});
