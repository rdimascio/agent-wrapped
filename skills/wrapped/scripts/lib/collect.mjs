import fs from 'node:fs';
import path from 'node:path';
import { readWantedLines } from './lines.mjs';
import { replyCostUsd } from './pricing.mjs';
import { projectNameForWorkingFolder } from './project.mjs';
import { analyzePrompt, countAbsolutelyRight, isPushback, quotablePrompt } from './text.mjs';

const IDLE_GAP_MS = 5 * 60 * 1000;
const TYPED_ROW_PREFIX = '{"type":"';
const ATTACHMENT_MARKER = '"attachment":{';
const ROW_TYPES_READ = new Set(['user', 'assistant', 'system', 'pr-link', 'ai-title', 'custom-title']);
const SYNTHETIC_MODEL = '<synthetic>';
const INTERRUPT_PREFIX = '[Request interrupted by user';
const SLASH_COMMAND = /<command-name>\/?([^<\s]+)<\/command-name>/;
const MCP_TOOL_PREFIX = 'mcp__';
const FILE_WRITING_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const AGENT_SPAWNING_TOOLS = new Set(['Agent', 'Task']);
const SUBCOMMAND_BINARIES = new Set(['git', 'gh']);
const SUBCOMMAND_NAME = /^[a-z][a-z-]*$/;
const FLAGS_THAT_TAKE_A_VALUE = new Set(['-C', '-c', '-R', '--repo', '--git-dir', '--work-tree']);
const COMMAND_SEPARATOR = /\s*(?:&&|;|\n)\s*/;
const DIRECTORY_CHANGE_BINARIES = new Set(['cd', 'pushd']);
const ENV_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
const BINARY_NAME = /^[A-Za-z0-9._-]+$/;
const FEWEST_WORDS_IN_FIRST_PROMPT = 4;
const GIT_COMMIT = /\bgit\s+(?:-C\s+\S+\s+)?commit\b/;
const GIT_PUSH = /\bgit\s+(?:-C\s+\S+\s+)?push\b/;
const UNKNOWN_AGENT_TYPE = 'agent';
const INTERACTIVE_ENTRYPOINT = 'cli';

export function isWantedHead(head) {
  if (head.startsWith(TYPED_ROW_PREFIX)) {
    const typeEnd = head.indexOf('"', TYPED_ROW_PREFIX.length);
    return ROW_TYPES_READ.has(head.slice(TYPED_ROW_PREFIX.length, typeEnd));
  }
  return !head.includes(ATTACHMENT_MARKER);
}

/**
 * Reads transcripts one at a time and keeps running totals. One collector
 * holds the ids it has already counted, because a forked or relocated session
 * repeats rows of the session it came from.
 */
export class Collector {
  constructor(range, { resolveProject = projectNameForWorkingFolder } = {}) {
    this.range = range;
    this.resolveProject = resolveProject;
    this.countedRowIds = new Set();
    this.countedMessageIds = new Set();

    this.sessions = new Map();
    this.days = new Map();
    this.sessionIdsByHour = new Map();
    this.promptsByHour = new Array(24).fill(0);
    this.promptsByWeekday = new Array(7).fill(0);
    this.repliesByHour = new Array(24).fill(0);

    this.tokensByModel = new Map();
    this.toolCalls = new Map();
    this.skills = new Map();
    this.agentTypes = new Map();
    this.mcpServers = new Map();
    this.shellCommands = new Map();
    this.slashCommands = new Map();
    this.fileExtensions = new Map();
    this.promptWords = new Map();
    this.filesWritten = new Set();
    this.pullRequests = new Map();
    this.promptWordCounts = [];
    this.firstPrompt = null;

    this.totals = {
      prompts: 0,
      questions: 0,
      pushbacks: 0,
      absolutelyRight: 0,
      commits: 0,
      pushes: 0,
      unpricedReplies: 0,
      pleases: 0,
      thanks: 0,
      curses: 0,
      shoutedWords: 0,
      toolCalls: 0,
      toolErrors: 0,
      subagentRuns: 0,
      agentToolCalls: 0,
      linesAdded: 0,
      linesRemoved: 0,
      thinkingMs: 0,
      interrupts: 0,
      compactions: 0,
      scheduledWakeups: 0,
      taskNotifications: 0,
      peerMessages: 0,
      approvals: 0,
      rejections: 0,
      hookBlocks: 0,
      bytesRead: 0,
      transcriptsRead: 0,
    };
  }

  readTranscript(transcript) {
    const reading = {
      transcript,
      session: this.sessionFor(transcript.sessionId),
      usageByMessageId: new Map(),
      previousRowMs: null,
      hasCountedSubagentRun: false,
    };

    for (const line of readWantedLines(transcript.filePath, isWantedHead)) {
      const row = parseRow(line);
      if (row) this.readRow(row, reading);
    }

    this.commitUsage(reading.usageByMessageId);
    this.totals.bytesRead += transcript.bytes;
    this.totals.transcriptsRead += 1;
  }

  sessionFor(sessionId) {
    let session = this.sessions.get(sessionId);
    if (!session) {
      session = {
        id: sessionId,
        project: null,
        aiTitle: null,
        customTitle: null,
        entrypoint: null,
        firstMs: null,
        lastMs: null,
        activeMs: 0,
        busySpans: [],
        prompts: 0,
        toolCalls: 0,
        hasOwnRows: false,
      };
      this.sessions.set(sessionId, session);
    }
    return session;
  }

  readRow(row, reading) {
    const { session, transcript } = reading;
    if (row.type === 'ai-title') {
      if (!transcript.isSubagent) session.aiTitle = row.aiTitle ?? session.aiTitle;
      return;
    }
    if (row.type === 'custom-title') {
      if (!transcript.isSubagent) session.customTitle = row.customTitle ?? session.customTitle;
      return;
    }

    const rowMs = Date.parse(row.timestamp);
    const isInRange = rowMs >= this.range.fromMs && rowMs < this.range.toMs;
    if (!isInRange) return;

    if (row.type === 'pr-link') {
      if (row.prUrl) this.pullRequests.set(row.prUrl, row.prRepository ?? null);
      return;
    }

    if (row.uuid) {
      if (this.countedRowIds.has(row.uuid)) return;
      this.countedRowIds.add(row.uuid);
    }

    const moment = localMoment(rowMs);
    if (transcript.isSubagent) {
      this.countSubagentRunOnce(reading);
    } else {
      this.trackSessionClock(reading, row, rowMs);
    }

    if (row.type === 'assistant') this.readAssistantRow(row, reading, moment);
    else if (row.type === 'user') this.readUserRow(row, reading, moment);
    else if (row.type === 'system') this.readSystemRow(row);
  }

  countSubagentRunOnce(reading) {
    if (reading.hasCountedSubagentRun) return;
    reading.hasCountedSubagentRun = true;
    this.totals.subagentRuns += 1;
    bump(this.agentTypes, agentTypeOf(reading.transcript));
  }

  trackSessionClock(reading, row, rowMs) {
    const { session } = reading;
    session.hasOwnRows = true;
    session.project ??= this.resolveProject(row.cwd);
    session.entrypoint ??= row.entrypoint ?? null;
    session.firstMs = session.firstMs === null ? rowMs : Math.min(session.firstMs, rowMs);
    session.lastMs = session.lastMs === null ? rowMs : Math.max(session.lastMs, rowMs);

    const isFirstRow = reading.previousRowMs === null;
    const gapMs = isFirstRow ? 0 : rowMs - reading.previousRowMs;
    const isStillBusy = gapMs > 0 && gapMs <= IDLE_GAP_MS;
    if (isStillBusy) {
      session.activeMs += gapMs;
      const span = session.busySpans[session.busySpans.length - 1];
      span.endMs = Math.max(span.endMs, rowMs);
    } else if (isFirstRow || gapMs > IDLE_GAP_MS) {
      session.busySpans.push({ startMs: rowMs, endMs: rowMs });
    }
    reading.previousRowMs = rowMs;
  }

  readAssistantRow(row, reading, moment) {
    const message = row.message;
    if (!message || message.model === SYNTHETIC_MODEL) return;
    const { session, transcript } = reading;

    if (message.id && message.usage) {
      const known = reading.usageByMessageId.get(message.id);
      const isMoreComplete = !known || (message.usage.output_tokens ?? 0) > (known.usage.output_tokens ?? 0);
      if (isMoreComplete) {
        reading.usageByMessageId.set(message.id, { model: message.model, usage: message.usage, dayKey: moment.dayKey });
      }
    }

    if (!transcript.isSubagent) {
      this.repliesByHour[moment.hour] += 1;
      const hourKey = `${moment.dayKey}T${moment.hour}`;
      let sessionIds = this.sessionIdsByHour.get(hourKey);
      if (!sessionIds) this.sessionIdsByHour.set(hourKey, (sessionIds = new Set()));
      sessionIds.add(session.id);
    }

    for (const block of contentBlocks(message.content)) {
      if (block.type === 'thinking') this.totals.thinkingMs += row.thinkingDurationMs ?? 0;
      if (block.type === 'tool_use') this.countToolCall(block, session, moment);
      const isReplyToThePerson = block.type === 'text' && !transcript.isSubagent && typeof block.text === 'string';
      if (isReplyToThePerson) this.totals.absolutelyRight += countAbsolutelyRight(block.text);
    }
  }

  countToolCall(block, session, moment) {
    const toolName = block.name ?? 'unknown';
    const input = block.input ?? {};
    this.totals.toolCalls += 1;
    session.toolCalls += 1;
    this.dayFor(moment.dayKey).toolCalls += 1;
    bump(this.toolCalls, toolName);

    if (AGENT_SPAWNING_TOOLS.has(toolName)) this.totals.agentToolCalls += 1;
    if (toolName.startsWith(MCP_TOOL_PREFIX)) bump(this.mcpServers, toolName.split('__')[1] ?? 'unknown');
    if (toolName === 'Skill' && input.skill) bump(this.skills, input.skill);
    if (toolName === 'Bash' && typeof input.command === 'string') {
      const shellCommand = shellCommandName(input.command);
      if (shellCommand) bump(this.shellCommands, shellCommand);
      if (GIT_COMMIT.test(input.command)) this.totals.commits += 1;
      if (GIT_PUSH.test(input.command)) this.totals.pushes += 1;
    }
    if (FILE_WRITING_TOOLS.has(toolName)) {
      const filePath = input.file_path ?? input.notebook_path;
      if (filePath) {
        this.filesWritten.add(filePath);
        bump(this.fileExtensions, path.extname(filePath).toLowerCase() || path.basename(filePath));
      }
    }
  }

  readUserRow(row, reading, moment) {
    const content = row.message?.content;
    if (hasToolResult(content)) {
      this.readToolResultRow(row, content);
      return;
    }
    if (reading.transcript.isSubagent || row.isSidechain) return;

    const text = textOf(content);
    const slashCommand = SLASH_COMMAND.exec(text.slice(0, 400))?.[1];
    if (slashCommand && !row.isMeta) bump(this.slashCommands, slashCommand);

    const kind = userTextKind(row, text);
    if (kind === 'interrupt') this.totals.interrupts += 1;
    else if (kind === 'task-notification') this.totals.taskNotifications += 1;
    else if (kind === 'peer') this.totals.peerMessages += 1;
    else if (kind === 'human') this.countPrompt(text, reading.session, moment, Date.parse(row.timestamp));
  }

  countPrompt(text, session, moment, promptMs) {
    this.totals.prompts += 1;
    if (isPushback(text)) this.totals.pushbacks += 1;
    session.prompts += 1;
    this.dayFor(moment.dayKey).prompts += 1;
    this.promptsByHour[moment.hour] += 1;
    this.promptsByWeekday[moment.weekday] += 1;

    const analysis = analyzePrompt(text);
    this.promptWordCounts.push(analysis.wordCount);
    if (analysis.wordCount >= FEWEST_WORDS_IN_FIRST_PROMPT) this.keepIfFirstPrompt(text, session, promptMs);
    this.totals.pleases += analysis.pleaseCount;
    this.totals.thanks += analysis.thanksCount;
    this.totals.curses += analysis.curseCount;
    this.totals.shoutedWords += analysis.shoutedCount;
    if (analysis.isQuestion) this.totals.questions += 1;
    for (const word of analysis.topWordCandidates) bump(this.promptWords, word);
  }

  keepIfFirstPrompt(text, session, promptMs) {
    const isEarlier = !this.firstPrompt || promptMs < this.firstPrompt.ms;
    if (!isEarlier) return;
    const quote = quotablePrompt(text);
    if (quote) this.firstPrompt = { ms: promptMs, text: quote, project: session.project };
  }

  readToolResultRow(row, content) {
    for (const block of content) {
      if (block.type === 'tool_result' && block.is_error) this.totals.toolErrors += 1;
    }

    const decision = row.permissionDecision;
    if (decision?.decision === 'accept' && decision.source?.startsWith('user_')) this.totals.approvals += 1;
    if (decision?.decision === 'reject' && decision.source === 'user_reject') this.totals.rejections += 1;
    if (decision?.decision === 'reject' && decision.source === 'hook') this.totals.hookBlocks += 1;

    const changed = changedLines(row.toolUseResult);
    this.totals.linesAdded += changed.added;
    this.totals.linesRemoved += changed.removed;
  }

  readSystemRow(row) {
    if (row.subtype === 'compact_boundary') this.totals.compactions += 1;
    if (row.subtype === 'scheduled_task_fire') this.totals.scheduledWakeups += 1;
    if (row.subtype === 'local_command') {
      const slashCommand = SLASH_COMMAND.exec(String(row.content ?? ''))?.[1];
      if (slashCommand) bump(this.slashCommands, slashCommand);
    }
  }

  commitUsage(usageByMessageId) {
    for (const [messageId, { model, usage, dayKey }] of usageByMessageId) {
      if (this.countedMessageIds.has(messageId)) continue;
      this.countedMessageIds.add(messageId);

      let modelTokens = this.tokensByModel.get(model);
      if (!modelTokens) {
        modelTokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, replies: 0, costUsd: 0 };
        this.tokensByModel.set(model, modelTokens);
      }
      modelTokens.input += usage.input_tokens ?? 0;
      modelTokens.output += usage.output_tokens ?? 0;
      modelTokens.cacheRead += usage.cache_read_input_tokens ?? 0;
      modelTokens.cacheWrite += usage.cache_creation_input_tokens ?? 0;
      modelTokens.replies += 1;

      const costUsd = replyCostUsd(model, usage);
      if (costUsd === null) this.totals.unpricedReplies += 1;
      else modelTokens.costUsd += costUsd;
      this.dayFor(dayKey).replies += 1;
    }
  }

  dayFor(dayKey) {
    let day = this.days.get(dayKey);
    if (!day) this.days.set(dayKey, (day = { prompts: 0, toolCalls: 0, replies: 0 }));
    return day;
  }
}

export function isHeadless(session) {
  return session.entrypoint !== null && session.entrypoint !== INTERACTIVE_ENTRYPOINT;
}

function parseRow(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

function localMoment(ms) {
  const date = new Date(ms);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const dayOfMonth = String(date.getDate()).padStart(2, '0');
  return {
    dayKey: `${date.getFullYear()}-${month}-${dayOfMonth}`,
    hour: date.getHours(),
    weekday: date.getDay(),
  };
}

function contentBlocks(content) {
  return Array.isArray(content) ? content : [];
}

function hasToolResult(content) {
  return contentBlocks(content).some((block) => block.type === 'tool_result');
}

function textOf(content) {
  if (typeof content === 'string') return content;
  return contentBlocks(content)
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n');
}

function userTextKind(row, text) {
  if (text.startsWith(INTERRUPT_PREFIX)) return 'interrupt';
  const originKind = row.origin?.kind;
  if (originKind === 'task-notification') return 'task-notification';
  if (originKind === 'peer') return 'peer';
  if (row.isMeta) return 'other';
  if (originKind === 'human') return 'human';
  const isLegacyTypedPrompt = !originKind && !row.promptSource && !text.startsWith('<') && text.trim() !== '';
  return isLegacyTypedPrompt ? 'human' : 'other';
}

function agentTypeOf(transcript) {
  if (!transcript.subagentMetaPath) return UNKNOWN_AGENT_TYPE;
  try {
    return JSON.parse(fs.readFileSync(transcript.subagentMetaPath, 'utf8')).agentType ?? UNKNOWN_AGENT_TYPE;
  } catch {
    return UNKNOWN_AGENT_TYPE;
  }
}

function shellCommandName(command) {
  if (typeof command !== 'string') return null;
  for (const segment of command.split(COMMAND_SEPARATOR)) {
    const name = segmentCommandName(segment);
    if (name && !DIRECTORY_CHANGE_BINARIES.has(name)) return name;
  }
  return null;
}

function segmentCommandName(segment) {
  const tokens = segment.trim().split(/\s+/);
  while (tokens.length > 0 && ENV_ASSIGNMENT.test(tokens[0])) tokens.shift();
  if (tokens.length === 0) return null;

  const binary = path.basename(tokens[0]);
  if (!BINARY_NAME.test(binary)) return null;
  if (!SUBCOMMAND_BINARIES.has(binary)) return binary;
  const subcommand = firstSubcommand(tokens.slice(1));
  return subcommand ? `${binary} ${subcommand}` : binary;
}

function firstSubcommand(args) {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (FLAGS_THAT_TAKE_A_VALUE.has(arg)) {
      index += 1;
      continue;
    }
    if (arg.startsWith('-')) continue;
    return SUBCOMMAND_NAME.test(arg) ? arg : null;
  }
  return null;
}

function changedLines(toolUseResult) {
  const changed = { added: 0, removed: 0 };
  if (!toolUseResult || typeof toolUseResult !== 'object') return changed;

  const hunks = Array.isArray(toolUseResult.structuredPatch) ? toolUseResult.structuredPatch : [];
  for (const hunk of hunks) {
    for (const patchLine of hunk.lines ?? []) {
      if (patchLine.startsWith('+')) changed.added += 1;
      else if (patchLine.startsWith('-')) changed.removed += 1;
    }
  }

  const isNewFile = toolUseResult.type === 'create' && typeof toolUseResult.content === 'string';
  if (isNewFile && hunks.length === 0) changed.added += toolUseResult.content.split('\n').length;
  return changed;
}

function bump(counts, key) {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}
