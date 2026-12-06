import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { Collector } from '../skills/wrapped/scripts/lib/collect.mjs';
import { renderPage } from '../skills/wrapped/scripts/lib/render.mjs';
import { buildReport, longestStreak, mcpServerLabel, modelLabel, redactReport } from '../skills/wrapped/scripts/lib/report.mjs';
import { listTranscripts } from '../skills/wrapped/scripts/lib/scan.mjs';
import { RANGE, YEAR, minutesAfterNoon, reply, temporaryFolder, toolUse, typedPrompt, writeTranscript } from './helpers.mjs';

function sampleReport() {
  const projectsRoot = temporaryFolder();
  writeTranscript(projectsRoot, 'project/session-one.jsonl', [
    { type: 'ai-title', aiTitle: 'Fix the </script> bug', sessionId: 'session-one' },
    typedPrompt('u1', 'please ship the dashboard dashboard', minutesAfterNoon(0)),
    reply('a1', 'msg-1', toolUse('t1', 'Bash', { command: 'git status' }), 400, minutesAfterNoon(1)),
    reply('a2', 'msg-2', toolUse('t2', 'mcp__plugin_acme_acme__search', {}), 100, minutesAfterNoon(2)),
    reply('a3', 'msg-3', toolUse('t3', 'Skill', { skill: 'deploy-check' }), 100, minutesAfterNoon(3)),
    { type: 'pr-link', prUrl: 'https://example.test/acme/app/pull/1', prRepository: 'acme/app', timestamp: minutesAfterNoon(4) },
  ]);
  const collector = new Collector(RANGE, { resolveProject: (workingFolder) => path.basename(workingFolder) });
  for (const transcript of listTranscripts(projectsRoot, RANGE)) collector.readTranscript(transcript);
  return buildReport(collector, { year: YEAR });
}

test('builds the totals the page shows', () => {
  const report = sampleReport();
  assert.equal(report.totals.sessions, 1);
  assert.equal(report.totals.prompts, 1);
  assert.equal(report.totals.replies, 3);
  assert.equal(report.tokens.output, 600);
  assert.equal(report.tools[0].label, 'Bash');
  assert.equal(report.mcpServers[0].name, 'acme');
  assert.equal(report.skills[0].name, 'deploy-check');
  assert.equal(report.code.pullRequests, 1);
  assert.equal(report.longestSession.title, 'Fix the </script> bug');
  assert.equal(report.words.topWords[0].name, 'dashboard');
  assert.equal(report.calendar.replies.length, 365);
  assert.equal(report.streak.days, 1);
});

test('redaction removes every name the user chose', () => {
  const redacted = redactReport(sampleReport());
  const text = JSON.stringify(redacted);
  for (const privateValue of ['"app"', '"acme"', '"acme/app"', '"deploy-check"', '"dashboard"', 'Fix the', 'git status']) {
    assert.ok(!text.includes(privateValue), `redacted report still holds ${privateValue}`);
  }
  assert.equal(redacted.projects[0].name, 'project A');
  assert.equal(redacted.meta.redacted, true);
  assert.equal(redacted.totals.prompts, 1);
});

test('the page embeds the report and cannot be broken out of by its text', () => {
  const page = renderPage(sampleReport());
  assert.ok(page.startsWith('<!doctype html>'));
  assert.ok(page.includes('Fix the \\u003c/script> bug'));
  assert.ok(!page.includes('__WRAPPED_DATA__'));
  assert.ok(!renderPage(sampleReport(), { standalone: false }).startsWith('<!doctype html>'));
});

test('finds the longest run of days in a row', () => {
  const streak = longestStreak(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-05', '2026-03-06']);
  assert.deepEqual(streak, { days: 3, from: '2026-02-27', to: '2026-03-01' });
  assert.equal(longestStreak([]).days, 0);
});

test('labels models and MCP servers the way people say them', () => {
  assert.equal(modelLabel('claude-opus-5-5'), 'Opus 5.5');
  assert.equal(modelLabel('claude-haiku-4-5-20251001'), 'Haiku 4.5');
  assert.equal(modelLabel('claude-3-5-sonnet-20241022'), 'Sonnet 3.5');
  assert.equal(mcpServerLabel('plugin_playwright_playwright'), 'playwright');
  assert.equal(mcpServerLabel('claude_ai_Google_Drive'), 'Google Drive');
});
