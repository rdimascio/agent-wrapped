import { isHeadless } from './collect.mjs';
import { choosePersona, personaCode } from './persona.mjs';
import { PRICES_SOURCE } from './pricing.mjs';

const WORDS_PER_TOKEN = 0.75;
const WORDS_PER_NOVEL = 90_000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const TOP_LIST_SIZE = 5;
const TOP_WORDS_SIZE = 8;
const MCP_PLUGIN_PREFIX = /^plugin_/;
const MCP_HOSTED_PREFIX = /^claude_ai_/;
const DATE_STAMP_SUFFIX = /-\d{8}$/;

const LANGUAGE_BY_EXTENSION = {
  '.ts': 'TypeScript', '.tsx': 'TypeScript', '.mts': 'TypeScript', '.cts': 'TypeScript',
  '.js': 'JavaScript', '.jsx': 'JavaScript', '.mjs': 'JavaScript', '.cjs': 'JavaScript',
  '.py': 'Python', '.rb': 'Ruby', '.go': 'Go', '.rs': 'Rust', '.java': 'Java', '.kt': 'Kotlin',
  '.swift': 'Swift', '.c': 'C', '.h': 'C', '.cpp': 'C++', '.cs': 'C#', '.php': 'PHP', '.lua': 'Lua',
  '.sql': 'SQL', '.sh': 'Shell', '.bash': 'Shell', '.zsh': 'Shell',
  '.md': 'Markdown', '.mdx': 'Markdown', '.html': 'HTML', '.css': 'CSS', '.scss': 'CSS',
  '.json': 'JSON', '.jsonl': 'JSON', '.yaml': 'YAML', '.yml': 'YAML', '.toml': 'TOML',
  '.liquid': 'Liquid', '.vue': 'Vue', '.svelte': 'Svelte', '.tf': 'Terraform', '.txt': 'Plain text',
};

/**
 * Turns a collector's running totals into the one JSON document the story
 * page reads. Every number on the page comes from this object.
 */
export function buildReport(collector, { year, name = null, redact = false, now = new Date() }) {
  const { totals } = collector;
  const sessions = [...collector.sessions.values()].filter((session) => session.hasOwnRows);
  const projects = projectTotals(sessions);
  const tokens = tokenTotals(collector.tokensByModel);
  const activeMs = sum(sessions, (session) => session.activeMs);
  const wallClockMs = unionMs(sessions.flatMap((session) => session.busySpans));
  const promptDays = sortedDayKeys(collector.days, (day) => day.prompts > 0);
  const activeDays = sortedDayKeys(collector.days, (day) => day.prompts + day.toolCalls + day.replies > 0);
  const toolRanking = ranked(collector.toolCalls);
  const peak = peakHourOf(collector.sessionIdsByHour);

  const report = {
    meta: {
      year,
      name,
      generatedAt: now.toISOString(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      transcriptsRead: totals.transcriptsRead,
      bytesRead: totals.bytesRead,
      redacted: redact,
    },
    totals: {
      sessions: sessions.length,
      headlessSessions: sessions.filter(isHeadless).length,
      prompts: totals.prompts,
      replies: collector.countedMessageIds.size,
      toolCalls: totals.toolCalls,
      toolErrors: totals.toolErrors,
      activeMs,
      wallClockMs,
      averageParallelSessions: wallClockMs === 0 ? 0 : activeMs / wallClockMs,
      thinkingMs: totals.thinkingMs,
      activeDays: activeDays.length,
      promptDays: promptDays.length,
      firstDay: activeDays[0] ?? null,
      lastDay: activeDays[activeDays.length - 1] ?? null,
      interrupts: totals.interrupts,
      compactions: totals.compactions,
    },
    tokens,
    models: modelRanking(collector.tokensByModel, tokens.total),
    tools: toolRanking.slice(0, TOP_LIST_SIZE).map(withToolLabel),
    shellCommands: ranked(collector.shellCommands).slice(0, TOP_LIST_SIZE),
    mcpServers: mcpServerRanking(collector.mcpServers).slice(0, TOP_LIST_SIZE),
    skills: ranked(collector.skills).slice(0, TOP_LIST_SIZE),
    slashCommands: ranked(collector.slashCommands).slice(0, TOP_LIST_SIZE),
    projects: projects.slice(0, TOP_LIST_SIZE),
    rhythm: {
      promptsByHour: collector.promptsByHour,
      repliesByHour: collector.repliesByHour,
      promptsByWeekday: collector.promptsByWeekday,
      peakPromptHour: indexOfMax(collector.promptsByHour),
      peakWeekday: indexOfMax(collector.promptsByWeekday),
    },
    calendar: calendarOf(collector.days, year),
    streak: longestStreak(promptDays),
    busiestDay: busiestDayOf(collector.days),
    longestSession: longestSessionOf(sessions),
    fleet: {
      subagentRuns: subagentRunsOf(totals),
      agentTypes: ranked(collector.agentTypes).slice(0, TOP_LIST_SIZE),
      peakSessionsInOneHour: peak,
      headlessSessions: sessions.filter(isHeadless).length,
      taskNotifications: totals.taskNotifications,
      peerMessages: totals.peerMessages,
      scheduledWakeups: totals.scheduledWakeups,
    },
    code: {
      linesAdded: totals.linesAdded,
      linesRemoved: totals.linesRemoved,
      filesWritten: collector.filesWritten.size,
      languages: languageRanking(collector.fileExtensions).slice(0, TOP_LIST_SIZE),
      pullRequests: collector.pullRequests.size,
      topRepository: topRepositoryOf(collector.pullRequests),
    },
    value: valueOf(collector.tokensByModel, totals.unpricedReplies, activeDays.length),
    receipts: {
      pleases: totals.pleases,
      thanks: totals.thanks,
      absolutelyRight: totals.absolutelyRight,
      interrupts: totals.interrupts,
      pushbacks: totals.pushbacks,
      commits: totals.commits,
      pushes: totals.pushes,
      curses: totals.curses,
      questions: totals.questions,
    },
    firstPrompt: collector.firstPrompt && {
      date: dayKeyOf(new Date(collector.firstPrompt.ms)),
      text: collector.firstPrompt.text,
      project: collector.firstPrompt.project,
    },
    words: {
      medianPromptWords: median(collector.promptWordCounts),
      questions: totals.questions,
      pleases: totals.pleases,
      thanks: totals.thanks,
      curses: totals.curses,
      shoutedWords: totals.shoutedWords,
      topWords: ranked(collector.promptWords).slice(0, TOP_WORDS_SIZE),
      approvals: totals.approvals,
      rejections: totals.rejections,
      hookBlocks: totals.hookBlocks,
    },
  };

  const signals = personaSignals(report, toolRanking, sessions);
  report.persona = { ...choosePersona(signals), ...personaCode(signals) };
  return redact ? redactReport(report) : report;
}

function valueOf(tokensByModel, unpricedReplies, activeDayCount) {
  const byModel = [...tokensByModel.entries()]
    .map(([id, modelTokens]) => ({ label: modelLabel(id), usd: modelTokens.costUsd }))
    .filter((model) => model.usd > 0)
    .sort((a, b) => b.usd - a.usd);
  const apiListPriceUsd = sum(byModel, (model) => model.usd);
  return {
    apiListPriceUsd,
    perActiveDayUsd: activeDayCount === 0 ? 0 : apiListPriceUsd / activeDayCount,
    byModel: byModel.slice(0, TOP_LIST_SIZE),
    unpricedReplies,
    source: PRICES_SOURCE,
  };
}

/** Total time covered by at least one span: parallel sessions count once. */
export function unionMs(spans) {
  const sorted = spans.filter((span) => span.endMs > span.startMs).sort((a, b) => a.startMs - b.startMs);
  let total = 0;
  let current = null;
  for (const span of sorted) {
    if (current && span.startMs <= current.endMs) {
      current.endMs = Math.max(current.endMs, span.endMs);
      continue;
    }
    if (current) total += current.endMs - current.startMs;
    current = { ...span };
  }
  if (current) total += current.endMs - current.startMs;
  return total;
}

// Older Claude Code versions keep subagent rows inside the session file, so no subagent transcript exists to count.
function subagentRunsOf(totals) {
  return Math.max(totals.subagentRuns, totals.agentToolCalls);
}

function personaSignals(report, toolRanking, sessions) {
  const toolCount = (names) => sum(toolRanking.filter((tool) => names.includes(tool.name)), (tool) => tool.count);
  const promptsByHour = report.rhythm.promptsByHour;
  const promptsBetween = (fromHour, toHour) =>
    sum(promptsByHour.map((count, hour) => ({ count, hour })).filter(({ hour }) => hour >= fromHour && hour < toHour), ({ count }) => count);
  const share = (part, whole) => (whole === 0 ? 0 : part / whole);
  const sessionsWithPrompts = sessions.filter((session) => session.prompts > 0);

  return {
    sessions: report.totals.sessions,
    subagentRuns: report.fleet.subagentRuns,
    peakSessionsInOneHour: report.fleet.peakSessionsInOneHour?.sessions ?? 0,
    averageParallelSessions: report.totals.averageParallelSessions,
    medianSessionMinutes: median(sessionsWithPrompts.map((session) => session.activeMs / 60_000)),
    medianPromptWords: report.words.medianPromptWords,
    eveningPromptShare: share(promptsBetween(20, 24) + promptsBetween(0, 5), report.totals.prompts),
    nightPromptShare: share(promptsBetween(22, 24) + promptsBetween(0, 5), report.totals.prompts),
    dawnPromptShare: share(promptsBetween(5, 9), report.totals.prompts),
    shellShare: share(toolCount(['Bash']), report.totals.toolCalls),
    readShare: share(toolCount(['Read', 'Grep', 'Glob']), report.totals.toolCalls),
    writeShare: share(toolCount(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']), report.totals.toolCalls),
    skillCalls: toolCount(['Skill']),
  };
}

function projectTotals(sessions) {
  const byName = new Map();
  for (const session of sessions) {
    const name = session.project ?? 'unknown';
    let project = byName.get(name);
    if (!project) byName.set(name, (project = { name, sessions: 0, prompts: 0, toolCalls: 0, activeMs: 0 }));
    project.sessions += 1;
    project.prompts += session.prompts;
    project.toolCalls += session.toolCalls;
    project.activeMs += session.activeMs;
  }
  return [...byName.values()].sort((a, b) => b.activeMs - a.activeMs);
}

function tokenTotals(tokensByModel) {
  const totals = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  for (const modelTokens of tokensByModel.values()) {
    totals.input += modelTokens.input;
    totals.output += modelTokens.output;
    totals.cacheRead += modelTokens.cacheRead;
    totals.cacheWrite += modelTokens.cacheWrite;
  }
  const outputWords = Math.round(totals.output * WORDS_PER_TOKEN);
  return {
    ...totals,
    total: totals.input + totals.output + totals.cacheRead + totals.cacheWrite,
    outputWords,
    novels: Math.round(outputWords / WORDS_PER_NOVEL),
  };
}

function modelRanking(tokensByModel, allTokens) {
  return [...tokensByModel.entries()]
    .map(([id, modelTokens]) => {
      const tokens = modelTokens.input + modelTokens.output + modelTokens.cacheRead + modelTokens.cacheWrite;
      return {
        id,
        label: modelLabel(id),
        tokens,
        outputTokens: modelTokens.output,
        replies: modelTokens.replies,
        share: allTokens === 0 ? 0 : tokens / allTokens,
      };
    })
    .sort((a, b) => b.replies - a.replies)
    .slice(0, TOP_LIST_SIZE);
}

export function modelLabel(modelId) {
  const parts = modelId.replace(/^claude-/, '').replace(DATE_STAMP_SUFFIX, '').split('-');
  const family = parts.find((part) => /^[a-z]+$/i.test(part));
  const version = parts.filter((part) => /^\d+$/.test(part)).join('.');
  if (!family) return modelId;
  return `${family[0].toUpperCase()}${family.slice(1)}${version ? ` ${version}` : ''}`;
}

function withToolLabel(tool) {
  if (!tool.name.startsWith('mcp__')) return { ...tool, label: tool.name };
  const [, server, ...toolParts] = tool.name.split('__');
  return { ...tool, label: `${mcpServerLabel(server)}: ${toolParts.join('__')}` };
}

export function mcpServerLabel(server) {
  const bare = server.replace(MCP_PLUGIN_PREFIX, '').replace(MCP_HOSTED_PREFIX, '');
  const halves = bare.split('_');
  const isNameRepeatedTwice = halves.length === 2 && halves[0] === halves[1];
  return (isNameRepeatedTwice ? halves[0] : bare).replaceAll('_', ' ');
}

function mcpServerRanking(mcpServers) {
  const byLabel = new Map();
  for (const [server, count] of mcpServers) {
    const label = mcpServerLabel(server);
    byLabel.set(label, (byLabel.get(label) ?? 0) + count);
  }
  return ranked(byLabel);
}

function languageRanking(fileExtensions) {
  const editsByLanguage = new Map();
  for (const [extension, edits] of fileExtensions) {
    const language = LANGUAGE_BY_EXTENSION[extension];
    if (language) editsByLanguage.set(language, (editsByLanguage.get(language) ?? 0) + edits);
  }
  return ranked(editsByLanguage);
}

function topRepositoryOf(pullRequests) {
  const countByRepository = new Map();
  for (const repository of pullRequests.values()) {
    if (repository) countByRepository.set(repository, (countByRepository.get(repository) ?? 0) + 1);
  }
  return ranked(countByRepository)[0] ?? null;
}

function calendarOf(days, year) {
  const firstOfYear = new Date(year, 0, 1);
  const dayCount = Math.round((new Date(year + 1, 0, 1) - firstOfYear) / MS_PER_DAY);
  const replies = [];
  for (let offset = 0; offset < dayCount; offset += 1) {
    const date = new Date(year, 0, 1 + offset);
    replies.push(days.get(dayKeyOf(date))?.replies ?? 0);
  }
  return { firstWeekday: firstOfYear.getDay(), replies, max: Math.max(0, ...replies) };
}

export function longestStreak(sortedDayKeyList) {
  let best = { days: 0, from: null, to: null };
  let run = { days: 0, from: null, to: null };
  let previousMs = null;

  for (const dayKey of sortedDayKeyList) {
    const dayMs = noonOf(dayKey);
    const isNextDay = previousMs !== null && Math.round((dayMs - previousMs) / MS_PER_DAY) === 1;
    run = isNextDay ? { days: run.days + 1, from: run.from, to: dayKey } : { days: 1, from: dayKey, to: dayKey };
    if (run.days > best.days) best = run;
    previousMs = dayMs;
  }
  return best;
}

function busiestDayOf(days) {
  let busiest = null;
  for (const [date, day] of days) {
    if (!busiest || day.toolCalls > busiest.toolCalls) busiest = { date, ...day };
  }
  return busiest;
}

function longestSessionOf(sessions) {
  const longest = sessions.reduce((best, session) => (!best || session.activeMs > best.activeMs ? session : best), null);
  if (!longest) return null;
  return {
    title: longest.customTitle ?? longest.aiTitle,
    project: longest.project,
    activeMs: longest.activeMs,
    spanMs: longest.lastMs - longest.firstMs,
    toolCalls: longest.toolCalls,
    prompts: longest.prompts,
    date: dayKeyOf(new Date(longest.firstMs)),
  };
}

function peakHourOf(sessionIdsByHour) {
  let peak = null;
  for (const [hourKey, sessionIds] of sessionIdsByHour) {
    if (!peak || sessionIds.size > peak.sessions) {
      const [date, hour] = hourKey.split('T');
      peak = { sessions: sessionIds.size, date, hour: Number(hour) };
    }
  }
  return peak;
}

/**
 * Removes every name the user or their tools chose: projects, titles,
 * repositories, skills, commands, servers, agents and words. Counts and
 * built-in tool names stay, so the page is safe to show to other people.
 */
export function redactReport(report) {
  const projectAlias = (index) => `project ${String.fromCharCode(65 + index)}`;
  const isBuiltInTool = (tool) => !tool.name.startsWith('mcp__');
  return {
    ...report,
    meta: { ...report.meta, name: null, redacted: true },
    firstPrompt: null,
    tools: report.tools.map((tool) => (isBuiltInTool(tool) ? tool : { ...tool, name: 'mcp', label: 'An MCP tool' })),
    projects: report.projects.map((project, index) => ({ ...project, name: projectAlias(index) })),
    longestSession: report.longestSession && { ...report.longestSession, title: null, project: null },
    shellCommands: [],
    mcpServers: [],
    skills: [],
    slashCommands: [],
    fleet: { ...report.fleet, agentTypes: [] },
    code: { ...report.code, topRepository: null },
    words: { ...report.words, topWords: [] },
  };
}

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

function ranked(counts) {
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

function sortedDayKeys(days, isIncluded) {
  return [...days.entries()].filter(([, day]) => isIncluded(day)).map(([dayKey]) => dayKey).sort();
}

function dayKeyOf(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const dayOfMonth = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${dayOfMonth}`;
}

function noonOf(dayKey) {
  const [year, month, dayOfMonth] = dayKey.split('-').map(Number);
  return new Date(year, month - 1, dayOfMonth, 12).getTime();
}

function indexOfMax(values) {
  return values.reduce((bestIndex, value, index) => (value > values[bestIndex] ? index : bestIndex), 0);
}

function sum(items, valueOf) {
  return items.reduce((total, item) => total + valueOf(item), 0);
}
