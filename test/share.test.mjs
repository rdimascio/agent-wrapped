import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BRAND } from '../skills/wrapped/scripts/lib/brand.mjs';
import { demoReport } from '../skills/wrapped/scripts/lib/demo.mjs';
import { renderPage } from '../skills/wrapped/scripts/lib/render.mjs';
import { buildShare } from '../skills/wrapped/scripts/lib/share.mjs';

const YEAR = 2026;
const SLIDES_WITH_OWN_CARD = ['prompts', 'hours', 'tokens', 'tools', 'rhythm', 'calendar', 'fleet', 'code', 'words', 'receipt', 'value', 'models', 'persona', 'summary'];

function namesTheUserChose(report) {
  return [
    report.meta.name,
    report.firstPrompt.text,
    report.firstPrompt.project,
    ...report.projects.map((project) => project.name),
    ...report.skills.map((skill) => skill.name),
    ...report.slashCommands.map((command) => command.name),
    ...report.mcpServers.map((server) => server.name),
    ...report.shellCommands.map((command) => command.name),
    ...report.fleet.agentTypes.map((type) => type.name),
    ...report.words.topWords.map((word) => word.name),
    report.longestSession.title,
    report.code.topRepository.name,
  ];
}

const BRAND_WITHOUT_HOME = { ...BRAND, getYoursLine: '' };

test('every share card is free of the names the user chose', () => {
  const report = demoReport(YEAR);
  const shareText = JSON.stringify(buildShare(report, BRAND_WITHOUT_HOME));
  for (const privateName of namesTheUserChose(report)) {
    assert.ok(!shareText.includes(privateName), `a share card holds "${privateName}"`);
  }
});

test('an MCP tool in the top tools is shown without its server name', () => {
  const report = demoReport(YEAR);
  report.tools[0] = { name: 'mcp__acme_internal__lookup', count: 99_999, label: 'acme internal: lookup' };
  const { cards } = buildShare(report, BRAND);
  assert.equal(cards.tools.rows[0].name, 'An MCP tool');
  assert.ok(!cards.tools.post.includes('acme'));
});

test('each slide with numbers has a card, and each card has a post', () => {
  const share = buildShare(demoReport(YEAR), { ...BRAND, getYoursLine: '' });
  assert.deepEqual(Object.keys(share.cards).sort(), [...SLIDES_WITH_OWN_CARD].sort());
  for (const card of Object.values(share.cards)) assert.ok(card.post.endsWith(BRAND.hashtag));
  assert.equal(share.cards.prompts.numeral, '3,277');
  assert.equal(share.cards.summary.tiles.length, 6);
  assert.ok(share.cards[share.fallbackCard]);
});

test('a post carries the get-yours line only when the brand has one', () => {
  const withHome = buildShare(demoReport(YEAR), { ...BRAND, getYoursLine: 'npx example-wrapped' });
  assert.ok(withHome.cards.summary.post.endsWith('Get yours: npx example-wrapped'));
  assert.ok(!buildShare(demoReport(YEAR), { ...BRAND, getYoursLine: '' }).cards.summary.post.includes('Get yours'));
});

test('a card with nothing to show is left out', () => {
  const quietYear = demoReport(YEAR);
  quietYear.fleet.subagentRuns = 0;
  quietYear.code.linesAdded = 0;
  const { cards } = buildShare(quietYear, BRAND);
  assert.equal(cards.fleet, undefined);
  assert.equal(cards.code, undefined);
});

test('the demo page renders with its share data inside', () => {
  const report = demoReport(YEAR);
  const page = renderPage({ ...report, share: buildShare(report, BRAND) });
  assert.ok(page.includes('"fallbackCard":"summary"'));
  assert.ok(page.includes('"demo":true'));
});
