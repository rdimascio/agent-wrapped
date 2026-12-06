import { choosePersona, personaCode } from './persona.mjs';
import { PRICES_SOURCE } from './pricing.mjs';

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;
const WEEKDAY_WEIGHT = [0.2, 1, 1.1, 1, 0.9, 0.8, 0.3];
const PROMPTS_BY_HOUR = [4, 1, 0, 0, 0, 0, 3, 18, 62, 118, 141, 126, 98, 131, 149, 137, 112, 71, 38, 29, 44, 52, 31, 12];
const DEMO_SEED = 20;

/**
 * An invented report for a made-up developer. It lets anyone see the page and
 * the share cards without reading a single real transcript.
 */
export function demoReport(year) {
  const calendar = demoCalendar(year);
  const promptsByWeekday = WEEKDAY_WEIGHT.map((weight) => Math.round(weight * 620));
  const report = {
    meta: {
      year,
      name: 'Sam',
      generatedAt: new Date(year, 11, 5).toISOString(),
      timezone: 'Europe/Lisbon',
      transcriptsRead: 1284,
      bytesRead: 2_400_000_000,
      redacted: false,
      demo: true,
    },
    totals: {
      sessions: 912,
      headlessSessions: 140,
      prompts: 3277,
      replies: 61_480,
      toolCalls: 88_214,
      toolErrors: 2911,
      activeMs: 412 * MS_PER_HOUR,
      wallClockMs: 286 * MS_PER_HOUR,
      averageParallelSessions: 412 / 286,
      thinkingMs: 96 * MS_PER_HOUR,
      activeDays: 231,
      promptDays: 224,
      firstDay: `${year}-01-06`,
      lastDay: `${year}-12-04`,
      interrupts: 164,
      compactions: 41,
    },
    tokens: {
      input: 890_000,
      output: 41_200_000,
      cacheRead: 9_860_000_000,
      cacheWrite: 512_000_000,
      total: 10_414_090_000,
      outputWords: 30_900_000,
      novels: 343,
    },
    models: [
      { id: 'claude-opus-5-5', label: 'Opus 5.5', tokens: 8_900_000_000, outputTokens: 33_000_000, replies: 47_300, share: 0.85 },
      { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5', tokens: 1_300_000_000, outputTokens: 7_100_000, replies: 12_900, share: 0.13 },
      { id: 'claude-haiku-5-5', label: 'Haiku 5.5', tokens: 214_000_000, outputTokens: 1_100_000, replies: 1280, share: 0.02 },
    ],
    tools: [
      { name: 'Read', count: 27_410, label: 'Read' },
      { name: 'Bash', count: 24_966, label: 'Bash' },
      { name: 'Edit', count: 18_230, label: 'Edit' },
      { name: 'Grep', count: 9120, label: 'Grep' },
      { name: 'Write', count: 4302, label: 'Write' },
    ],
    shellCommands: [
      { name: 'git status', count: 3120 },
      { name: 'npm', count: 2876 },
      { name: 'git diff', count: 1904 },
    ],
    mcpServers: [
      { name: 'github', count: 1422 },
      { name: 'playwright', count: 811 },
    ],
    skills: [
      { name: 'code-review', count: 212 },
      { name: 'release-notes', count: 96 },
      { name: 'db-migrate', count: 61 },
      { name: 'ui-check', count: 44 },
    ],
    slashCommands: [
      { name: 'clear', count: 388 },
      { name: 'compact', count: 97 },
      { name: 'review', count: 74 },
    ],
    projects: [
      { name: 'lighthouse', sessions: 402, prompts: 1630, toolCalls: 41_200, activeMs: 188 * MS_PER_HOUR },
      { name: 'harbor-api', sessions: 233, prompts: 902, toolCalls: 24_800, activeMs: 109 * MS_PER_HOUR },
      { name: 'atlas-docs', sessions: 118, prompts: 377, toolCalls: 9900, activeMs: 52 * MS_PER_HOUR },
      { name: 'tide-cli', sessions: 96, prompts: 241, toolCalls: 8100, activeMs: 38 * MS_PER_HOUR },
      { name: 'sandbox', sessions: 63, prompts: 127, toolCalls: 4200, activeMs: 25 * MS_PER_HOUR },
    ],
    rhythm: {
      promptsByHour: PROMPTS_BY_HOUR,
      repliesByHour: PROMPTS_BY_HOUR.map((count) => count * 19),
      promptsByWeekday,
      peakPromptHour: PROMPTS_BY_HOUR.indexOf(Math.max(...PROMPTS_BY_HOUR)),
      peakWeekday: promptsByWeekday.indexOf(Math.max(...promptsByWeekday)),
    },
    calendar,
    streak: { days: 23, from: `${year}-09-08`, to: `${year}-09-30` },
    busiestDay: { date: `${year}-10-14`, prompts: 61, toolCalls: 2104, replies: 1466 },
    longestSession: {
      title: 'Move the billing service to the new queue',
      project: 'harbor-api',
      activeMs: 9 * MS_PER_HOUR,
      spanMs: 3 * MS_PER_DAY,
      toolCalls: 2260,
      prompts: 48,
      date: `${year}-06-17`,
    },
    fleet: {
      subagentRuns: 1404,
      agentTypes: [
        { name: 'Explore', count: 802 },
        { name: 'general-purpose', count: 488 },
        { name: 'Plan', count: 114 },
      ],
      peakSessionsInOneHour: { sessions: 4, date: `${year}-10-14`, hour: 15 },
      headlessSessions: 140,
      taskNotifications: 620,
      peerMessages: 38,
      scheduledWakeups: 112,
    },
    code: {
      linesAdded: 214_600,
      linesRemoved: 71_300,
      filesWritten: 5210,
      languages: [
        { name: 'TypeScript', count: 12_800 },
        { name: 'Python', count: 4100 },
        { name: 'Markdown', count: 2700 },
      ],
      pullRequests: 318,
      topRepository: { name: 'northwind/lighthouse', count: 171 },
    },
    value: {
      apiListPriceUsd: 9842.17,
      perActiveDayUsd: 42.61,
      byModel: [
        { label: 'Opus 5.5', usd: 8120.4 },
        { label: 'Sonnet 5.5', usd: 1604.33 },
        { label: 'Haiku 5.5', usd: 117.44 },
      ],
      unpricedReplies: 0,
      source: PRICES_SOURCE,
    },
    receipts: {
      pleases: 402,
      thanks: 137,
      absolutelyRight: 61,
      interrupts: 164,
      pushbacks: 88,
      commits: 1210,
      pushes: 640,
      curses: 12,
      questions: 911,
    },
    firstPrompt: {
      date: `${year}-01-06`,
      text: 'set up a vite app with email login and a postgres table for invoices',
      project: 'lighthouse',
    },
    words: {
      medianPromptWords: 14,
      questions: 911,
      pleases: 402,
      thanks: 137,
      curses: 12,
      shoutedWords: 88,
      topWords: ['tests', 'deploy', 'refactor', 'endpoint', 'schema', 'flaky', 'rename', 'cache'].map((name, index) => ({ name, count: 400 - index * 37 })),
      approvals: 1280,
      rejections: 44,
      hookBlocks: 19,
    },
  };

  const signals = {
    sessions: report.totals.sessions,
    subagentRuns: report.fleet.subagentRuns,
    peakSessionsInOneHour: report.fleet.peakSessionsInOneHour.sessions,
    averageParallelSessions: report.totals.averageParallelSessions,
    medianSessionMinutes: 27,
    medianPromptWords: report.words.medianPromptWords,
    eveningPromptShare: 0.12,
    nightPromptShare: 0.04,
    dawnPromptShare: 0.06,
    shellShare: 0.28,
    readShare: 0.52,
    writeShare: 0.26,
    skillCalls: 413,
  };
  report.persona = { ...choosePersona(signals), ...personaCode(signals) };
  return report;
}

function demoCalendar(year) {
  const firstOfYear = new Date(year, 0, 1);
  const dayCount = Math.round((new Date(year + 1, 0, 1) - firstOfYear) / MS_PER_DAY);
  let state = DEMO_SEED;
  const nextRandom = () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };

  const replies = [];
  for (let offset = 0; offset < dayCount; offset += 1) {
    const weekday = new Date(year, 0, 1 + offset).getDay();
    const isDayOff = nextRandom() < 0.14;
    replies.push(isDayOff ? 0 : Math.round(WEEKDAY_WEIGHT[weekday] * (120 + nextRandom() * 520)));
  }
  return { firstWeekday: firstOfYear.getDay(), replies, max: Math.max(...replies) };
}
