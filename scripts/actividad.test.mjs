// node --test scripts/
import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchActivity, render, renderMobile } from "./actividad.mjs";
import { THEMES } from "./lib/tokens.mjs";

const LEVELS = ["NONE", "FIRST_QUARTILE", "SECOND_QUARTILE", "THIRD_QUARTILE", "FOURTH_QUARTILE"];

function sampleWeeks() {
  const weeks = [];
  for (let index = 0; index < 53 * 7; index++) {
    if (index % 7 === 0) weeks.push([]);
    const count = index % 5;
    const date = new Date(Date.UTC(2025, 11, 21 + index)).toISOString().slice(0, 10);
    weeks.at(-1).push({ date, weekday: index % 7, contributionCount: count, contributionLevel: LEVELS[count] });
  }
  return weeks;
}

const activity = { total: 1234, includesPrivate: true, merged: 56, weeks: sampleWeeks() };

const reply = (status, body, headers = {}) => ({
  status, ok: status < 400, headers: new Headers(headers), json: async () => body,
});

const success = reply(200, { data: {
  user: { contributionsCollection: {
    restrictedContributionsCount: 3,
    contributionCalendar: { totalContributions: 1234, weeks: activity.weeks.map((contributionDays) => ({ contributionDays })) },
  } },
  search: { issueCount: 56 },
} });

function fakeGitHub(replies) {
  const waits = [];
  const options = { token: "t", request: async () => replies.shift(), wait: async (ms) => waits.push(ms) };
  return { options, waits };
}

test("muestra los datos sin cambiarlos", () => {
  const svg = render(activity, "es", THEMES.dark);
  assert.match(svg, />1\.234</);
  assert.match(svg, />24 de 30</);
  assert.match(svg, />56</);
  assert.match(render(activity, "en", THEMES.light), />1,234</);
});

test("dibuja todos los días del año en las dos versiones", () => {
  const legend = THEMES.dark.levels.length;
  for (const draw of [render, renderMobile]) {
    const cells = draw(activity, "es", THEMES.dark).match(/<rect /g).length - 1 - legend;
    assert.equal(cells, 53 * 7);
  }
});

test("dice que son públicas cuando GitHub no cuenta las privadas", () => {
  const svg = render({ ...activity, includesPrivate: false }, "es", THEMES.dark);
  assert.match(svg, /contribuciones públicas/);
  assert.doesNotMatch(svg, /priv\./i);
});

test("reintenta y respeta la espera que pide GitHub", async () => {
  const { options, waits } = fakeGitHub([reply(429, {}, { "retry-after": "7" }), reply(502, {}), success]);
  assert.deepEqual(await fetchActivity("x", options), activity);
  assert.deepEqual(waits, [7000, 4000]);
});

test("falla sin mostrar el detalle del error", async () => {
  const limited = reply(200, { errors: [{ type: "RATE_LIMITED", message: "detalle interno" }] });
  const { options } = fakeGitHub([limited, limited, limited, limited]);
  await assert.rejects(fetchActivity("x", options), { message: "GitHub respondió 200 RATE_LIMITED" });
});
