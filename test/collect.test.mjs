import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { Collector } from '../skills/wrapped/scripts/lib/collect.mjs';
import { listTranscripts } from '../skills/wrapped/scripts/lib/scan.mjs';
import {
  RANGE,
  YEAR,
  minutesAfterNoon,
  reply,
  temporaryFolder,
  toolResult,
  toolUse,
  typedPrompt,
  writeTranscript,
} from './helpers.mjs';

const SESSION = 'session-one';
const folderName = (workingFolder) => path.basename(workingFolder);

function collect(writeFiles) {
  const projectsRoot = temporaryFolder();
  writeFiles(projectsRoot);
  const collector = new Collector(RANGE, { resolveProject: folderName });
  for (const transcript of listTranscripts(projectsRoot, RANGE)) collector.readTranscript(transcript);
  return collector;
}

function collectSession(rows) {
  return collect((root) => writeTranscript(root, `project/${SESSION}.jsonl`, rows));
}

test('counts only the prompts a person typed', () => {
  const collector = collectSession([
    typedPrompt('u1', 'please fix the login page', minutesAfterNoon(0)),
    typedPrompt('u2', 'skill text injected by the harness', minutesAfterNoon(1), { isMeta: true }),
    typedPrompt('u3', '<task-notification>done</task-notification>', minutesAfterNoon(2), { origin: { kind: 'task-notification' } }),
    typedPrompt('u4', 'prompt from a script', minutesAfterNoon(3), { origin: undefined, promptSource: 'sdk' }),
    typedPrompt('u5', '[Request interrupted by user]', minutesAfterNoon(4), { origin: undefined }),
    typedPrompt('u6', 'old transcript row with no origin field', minutesAfterNoon(5), { origin: undefined }),
  ]);

  assert.equal(collector.totals.prompts, 2);
  assert.equal(collector.totals.pleases, 1);
  assert.equal(collector.totals.taskNotifications, 1);
  assert.equal(collector.totals.interrupts, 1);
  assert.equal(collector.sessions.get(SESSION).project, 'app');
});

test('counts the usage of one reply once, from its most complete row', () => {
  const collector = collectSession([
    reply('a1', 'msg-1', { type: 'thinking', thinking: '' }, 40, minutesAfterNoon(0), { thinkingDurationMs: 2000 }),
    reply('a2', 'msg-1', toolUse('t1', 'Read', { file_path: '/repos/app/a.ts' }), 900, minutesAfterNoon(0)),
    reply('a3', 'msg-2', { type: 'text', text: 'done' }, 100, minutesAfterNoon(1)),
  ]);

  const opus = collector.tokensByModel.get('claude-opus-5-5');
  assert.equal(opus.output, 1000);
  assert.equal(opus.cacheRead, 2000);
  assert.equal(opus.replies, 2);
  assert.equal(collector.totals.thinkingMs, 2000);
  assert.equal(collector.toolCalls.get('Read'), 1);
});

test('does not count rows again when a forked session repeats them', () => {
  const sharedRows = [
    typedPrompt('u1', 'start the work', minutesAfterNoon(0)),
    reply('a1', 'msg-1', toolUse('t1', 'Bash', { command: 'git status' }), 50, minutesAfterNoon(1)),
  ];
  const collector = collect((root) => {
    writeTranscript(root, 'project/original.jsonl', sharedRows);
    writeTranscript(root, 'project/fork.jsonl', [...sharedRows, typedPrompt('u2', 'continue in the fork', minutesAfterNoon(2))]);
  });

  assert.equal(collector.totals.prompts, 2);
  assert.equal(collector.totals.toolCalls, 1);
  assert.equal(collector.tokensByModel.get('claude-opus-5-5').output, 50);
});

test('counts changed lines from patches and from new files', () => {
  const patch = [{ lines: [' context', '-old line', '+new line', '+second new line'] }];
  const collector = collectSession([
    reply('a1', 'msg-1', toolUse('t1', 'Edit', { file_path: '/repos/app/src/a.ts' }), 10, minutesAfterNoon(0)),
    toolResult('r1', 't1', minutesAfterNoon(1), { toolUseResult: { filePath: '/repos/app/src/a.ts', structuredPatch: patch } }),
    reply('a2', 'msg-2', toolUse('t2', 'Write', { file_path: '/repos/app/README.md' }), 10, minutesAfterNoon(2)),
    toolResult('r2', 't2', minutesAfterNoon(3), { toolUseResult: { type: 'create', content: 'one\ntwo\nthree', structuredPatch: [] } }),
  ]);

  assert.equal(collector.totals.linesAdded, 5);
  assert.equal(collector.totals.linesRemoved, 1);
  assert.equal(collector.filesWritten.size, 2);
  assert.equal(collector.fileExtensions.get('.ts'), 1);
});

test('counts a subagent run once and never reads its text as a prompt', () => {
  const collector = collect((root) => {
    writeTranscript(root, `project/${SESSION}.jsonl`, [typedPrompt('u1', 'find the bug', minutesAfterNoon(0))]);
    const agentFile = writeTranscript(root, `project/${SESSION}/subagents/agent-abc.jsonl`, [
      typedPrompt('s1', 'search the repo for the bug', minutesAfterNoon(1), { isSidechain: true, origin: undefined }),
      reply('s2', 'msg-sub', toolUse('t9', 'Grep', { pattern: 'bug' }), 70, minutesAfterNoon(2), { isSidechain: true }),
    ]);
    fs.writeFileSync(agentFile.replace(/\.jsonl$/, '.meta.json'), JSON.stringify({ agentType: 'Explore' }));
    writeTranscript(root, `project/${SESSION}/subagents/workflows/wf_1/journal.jsonl`, [{ type: 'started' }]);
  });

  assert.equal(collector.totals.prompts, 1);
  assert.equal(collector.totals.subagentRuns, 1);
  assert.equal(collector.agentTypes.get('Explore'), 1);
  assert.equal(collector.totals.toolCalls, 1);
  assert.equal(collector.sessions.get(SESSION).toolCalls, 1);
});

test('ignores rows outside the year', () => {
  const lastYear = new Date(YEAR - 1, 11, 31, 12).toISOString();
  const collector = collectSession([
    typedPrompt('u0', 'a prompt from last year', lastYear),
    typedPrompt('u1', 'a prompt from this year', minutesAfterNoon(0)),
  ]);
  assert.equal(collector.totals.prompts, 1);
});

test('session time leaves out pauses longer than five minutes', () => {
  const collector = collectSession([
    typedPrompt('u1', 'first', minutesAfterNoon(0)),
    reply('a1', 'msg-1', { type: 'text', text: 'ok' }, 5, minutesAfterNoon(2)),
    typedPrompt('u2', 'second, after lunch', minutesAfterNoon(62)),
    reply('a2', 'msg-2', { type: 'text', text: 'ok' }, 5, minutesAfterNoon(63)),
  ]);
  const threeMinutesMs = 3 * 60 * 1000;
  assert.equal(collector.sessions.get(SESSION).activeMs, threeMinutesMs);
});

test('names a shell command by the first real command in the line', () => {
  const bash = (id, command) => reply(`a-${id}`, `msg-${id}`, toolUse(`t-${id}`, 'Bash', { command }), 1, minutesAfterNoon(0));
  const collector = collectSession([
    bash(1, 'cd /repos/app && git -C /repos/app status --short'),
    bash(2, 'NODE_ENV=test /usr/local/bin/node script.mjs'),
    bash(3, 'gh pr view 12 --json state'),
  ]);

  assert.deepEqual(Object.fromEntries(collector.shellCommands), { 'git status': 1, node: 1, 'gh pr': 1 });
});
