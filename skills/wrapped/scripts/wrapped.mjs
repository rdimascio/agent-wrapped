#!/usr/bin/env node
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { BRAND } from './lib/brand.mjs';
import { Collector } from './lib/collect.mjs';
import { demoReport } from './lib/demo.mjs';
import { buildReport, redactReport } from './lib/report.mjs';
import { renderPage } from './lib/render.mjs';
import { listTranscripts } from './lib/scan.mjs';
import { buildShare } from './lib/share.mjs';

const HELP = `${BRAND.productName}: your year in Claude Code, from the transcripts on this machine.

Usage: wrapped.mjs [options]

  --year <yyyy>     Year to wrap (default: the current year)
  --dir <path>      Claude Code projects folder (default: $CLAUDE_CONFIG_DIR/projects or ~/.claude/projects)
  --out <file>      Output file (default: ./${BRAND.fileStem}-<year>.html)
  --name <name>     First name for the cover (default: the first word of your git user.name)
  --redact          Hide your name, first prompt, project names, session titles, repositories, skills, commands, servers and top words
  --demo            Build the page from invented data, to see it without reading any transcript
  --json            Print the report as JSON and write no page
  --report <file>   Build the page from a report saved with --json, without a new scan
  --fragment        Write a page fragment (for a Claude artifact), not a full HTML file
  --open            Open the page in the default browser when it is ready
  -h, --help        Show this help

The tool makes no network request. It reads local files and writes one local file.
Share cards made on the page hold numbers only, never a name you chose.`;

const OPEN_COMMAND_BY_PLATFORM = { darwin: 'open', win32: 'explorer', linux: 'xdg-open' };
const PROGRESS_EVERY_TRANSCRIPTS = 200;

const { values: options } = parseArgs({
  options: {
    year: { type: 'string' },
    dir: { type: 'string' },
    out: { type: 'string' },
    name: { type: 'string' },
    report: { type: 'string' },
    fragment: { type: 'boolean', default: false },
    json: { type: 'boolean', default: false },
    redact: { type: 'boolean', default: false },
    demo: { type: 'boolean', default: false },
    open: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (options.help) {
  console.log(HELP);
  process.exit(0);
}

const fullReport = sourceReport();
const report = options.redact ? redactReport(fullReport) : fullReport;

if (options.json) {
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

const share = buildShare(report, BRAND);
const outputPath = path.resolve(options.out ?? `${BRAND.fileStem}-${report.meta.year}.html`);
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, renderPage({ ...report, share }, { standalone: !options.fragment }));
console.log(`Wrote ${outputPath}`);
console.log(share.cards.summary.sentence);

if (options.open) {
  const openCommand = OPEN_COMMAND_BY_PLATFORM[process.platform] ?? OPEN_COMMAND_BY_PLATFORM.linux;
  spawn(openCommand, [outputPath], { detached: true, stdio: 'ignore' }).unref();
}

function sourceReport() {
  if (options.report) {
    const saved = JSON.parse(fs.readFileSync(options.report, 'utf8'));
    const isFromThisVersion = saved.value && saved.receipts && saved.totals?.wallClockMs !== undefined && saved.persona?.code;
    if (!isFromThisVersion) fail(`${options.report} was saved by an older version. Run the scan again without --report.`);
    return saved;
  }
  const year = options.year ? Number(options.year) : new Date().getFullYear();
  if (!Number.isInteger(year)) fail(`--year must be a year such as 2026, got "${options.year}".`);
  return options.demo ? demoReport(year) : reportFromTranscripts(year);
}

function reportFromTranscripts(year) {
  const projectsRoot = path.resolve(options.dir ?? path.join(claudeConfigFolder(), 'projects'));
  if (!fs.existsSync(projectsRoot)) fail(`No Claude Code transcripts found at ${projectsRoot}. Pass --dir to point at them.`);

  const range = { fromMs: new Date(year, 0, 1).getTime(), toMs: new Date(year + 1, 0, 1).getTime() };
  const transcripts = listTranscripts(projectsRoot, range);
  const collector = new Collector(range);
  const isProgressVisible = process.stderr.isTTY;

  transcripts.forEach((transcript, index) => {
    collector.readTranscript(transcript);
    const isProgressStep = (index + 1) % PROGRESS_EVERY_TRANSCRIPTS === 0 || index + 1 === transcripts.length;
    if (isProgressVisible && isProgressStep) {
      process.stderr.write(`\rReading transcripts ${index + 1}/${transcripts.length}`);
    }
  });
  if (isProgressVisible) process.stderr.write('\n');

  const built = buildReport(collector, { year, name: options.name ?? firstNameFromGit() });
  if (built.totals.activeDays === 0) {
    fail(`No Claude Code activity found for ${year} in ${projectsRoot}. Try --year ${year - 1}, or --demo to see the page.`);
  }
  return built;
}

function firstNameFromGit() {
  try {
    const fullName = execFileSync('git', ['config', '--global', 'user.name'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return fullName.trim().split(/\s+/)[0] || null;
  } catch {
    return null;
  }
}

function claudeConfigFolder() {
  return process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
