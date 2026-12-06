import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Collector } from '../skills/wrapped/scripts/lib/collect.mjs';
import { personaCode } from '../skills/wrapped/scripts/lib/persona.mjs';
import { replyCostUsd } from '../skills/wrapped/scripts/lib/pricing.mjs';
import { buildReport, redactReport, unionMs } from '../skills/wrapped/scripts/lib/report.mjs';
import { listTranscripts } from '../skills/wrapped/scripts/lib/scan.mjs';
import { countAbsolutelyRight, isPushback, quotablePrompt } from '../skills/wrapped/scripts/lib/text.mjs';
import { RANGE, YEAR, minutesAfterNoon, reply, temporaryFolder, toolUse, typedPrompt, writeTranscript } from './helpers.mjs';

const MS_PER_MINUTE = 60_000;
const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test('prices a reply from its usage at list prices', () => {
  const usage = {
    input_tokens: 1_000_000,
    output_tokens: 1_000_000,
    cache_read_input_tokens: 1_000_000,
    cache_creation: { ephemeral_5m_input_tokens: 1_000_000, ephemeral_1h_input_tokens: 1_000_000 },
  };
  closeTo(replyCostUsd('claude-opus-5-5', usage), 4 + 20 + 0.2 + 5 + 8);
  closeTo(replyCostUsd('claude-fable-5-2', usage), 8 + 40 + 0.2 + 10 + 16);
  closeTo(replyCostUsd('claude-haiku-4-5-20251001', usage), 1 + 5 + 0.1 + 1.25 + 2);
});

test('prices fast mode, US-only inference, long Haiku prompts and web searches', () => {
  closeTo(replyCostUsd('claude-opus-5-5', { output_tokens: 1_000_000, speed: 'fast' }), 40);
  closeTo(replyCostUsd('claude-opus-5-5', { output_tokens: 1_000_000, inference_geo: 'us' }), 22);
  closeTo(replyCostUsd('claude-haiku-5-5', { input_tokens: 100_001, output_tokens: 0 }), (100_001 * 0.5) / 1_000_000);
  closeTo(replyCostUsd('claude-sonnet-5-5', { server_tool_use: { web_search_requests: 3 } }), 0.03);
  closeTo(replyCostUsd('claude-sonnet-5-5', { cache_creation_input_tokens: 1_000_000 }), 2.5);
});

test('returns no price for a model it does not know', () => {
  assert.equal(replyCostUsd('claude-unknown-9', { output_tokens: 10 }), null);
});

test('counts parallel time once', () => {
  const spans = [
    { startMs: 0, endMs: 10 },
    { startMs: 5, endMs: 20 },
    { startMs: 30, endMs: 40 },
    { startMs: 30, endMs: 30 },
  ];
  assert.equal(unionMs(spans), 30);
});

test('wall-clock hours count two parallel sessions once; session hours count both', () => {
  const projectsRoot = temporaryFolder();
  for (const sessionId of ['left', 'right']) {
    writeTranscript(projectsRoot, `project/${sessionId}.jsonl`, [
      typedPrompt(`${sessionId}-u1`, 'start the parallel work now', minutesAfterNoon(0)),
      reply(`${sessionId}-a1`, `${sessionId}-m1`, { type: 'text', text: 'ok' }, 5, minutesAfterNoon(4)),
    ]);
  }
  const collector = new Collector(RANGE, { resolveProject: () => 'app' });
  for (const transcript of listTranscripts(projectsRoot, RANGE)) collector.readTranscript(transcript);
  const report = buildReport(collector, { year: YEAR });

  assert.equal(report.totals.wallClockMs, 4 * MS_PER_MINUTE);
  assert.equal(report.totals.activeMs, 8 * MS_PER_MINUTE);
  assert.equal(report.totals.averageParallelSessions, 2);
});

test('keeps receipts, the first real prompt, and a value', () => {
  const projectsRoot = temporaryFolder();
  writeTranscript(projectsRoot, 'project/session-one.jsonl', [
    typedPrompt('u0', 'rc', minutesAfterNoon(0)),
    typedPrompt('u1', 'please build the signup page for me', minutesAfterNoon(1)),
    reply('a1', 'm1', { type: 'text', text: "You're absolutely right, and you are absolutely right again." }, 1_000_000, minutesAfterNoon(2)),
    reply('a2', 'm2', toolUse('t1', 'Bash', { command: 'git -C /repo commit -m "x" && git push origin feat' }), 0, minutesAfterNoon(3)),
    typedPrompt('u2', "no, that's wrong. it still doesn't work", minutesAfterNoon(4)),
  ]);
  const collector = new Collector(RANGE, { resolveProject: () => 'app' });
  for (const transcript of listTranscripts(projectsRoot, RANGE)) collector.readTranscript(transcript);
  const report = buildReport(collector, { year: YEAR, name: 'Sam' });

  assert.deepEqual(
    { absolutelyRight: report.receipts.absolutelyRight, commits: report.receipts.commits, pushes: report.receipts.pushes, pushbacks: report.receipts.pushbacks },
    { absolutelyRight: 2, commits: 1, pushes: 1, pushbacks: 1 },
  );
  assert.equal(report.firstPrompt.text, 'please build the signup page for me');
  assert.ok(report.value.apiListPriceUsd > 20, 'one million Opus 5.5 output tokens cost at least $20');
  assert.equal(report.meta.name, 'Sam');

  const redacted = redactReport(report);
  assert.equal(redacted.firstPrompt, null);
  assert.equal(redacted.meta.name, null);
});

test('reads pushback and quotes prompts the way a person would', () => {
  assert.ok(isPushback("That's not what I asked for"));
  assert.ok(!isPushback('please write the tests'));
  assert.equal(countAbsolutelyRight('You’re absolutely right.'), 1);
  assert.equal(quotablePrompt('<system-reminder>x</system-reminder>  fix   the\nlogin [Image #1] page'), 'fix the login page');
  assert.ok(quotablePrompt('word '.repeat(200)).endsWith('…'));
});

test('builds a four-letter persona code from four measured signals', () => {
  const { code, traits } = personaCode({
    averageParallelSessions: 3,
    subagentRuns: 0,
    sessions: 10,
    eveningPromptShare: 0.05,
    medianSessionMinutes: 45,
    medianPromptWords: 8,
  });
  assert.equal(code, 'FDLC');
  assert.equal(traits.length, 4);
  assert.ok(traits.every((trait) => trait.strength >= 0 && trait.strength <= 1));
});
