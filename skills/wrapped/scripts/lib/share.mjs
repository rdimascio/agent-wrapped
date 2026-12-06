import { WEEKDAYS, compact, dayLabel, hourLabel, hoursOf, plural, whole } from './format.mjs';
import { redactReport } from './report.mjs';

const HOURS_PER_DAY = 24;
const FALLBACK_CARD = 'summary';

/**
 * Builds the share cards: one small, drawable description per slide, plus the
 * text of the post that goes with it. Cards are built from the redacted
 * report, so a name the user chose can never reach an image they post.
 */
export function buildShare(report, brand) {
  const safeReport = redactReport(report);
  const cards = {};
  for (const [slideId, buildCard] of Object.entries(CARD_BUILDERS)) {
    const card = buildCard(safeReport);
    if (card) cards[slideId] = { ...card, post: postText(card.sentence, brand) };
  }
  return {
    productName: brand.productName,
    hashtag: brand.hashtag,
    getYoursLine: brand.getYoursLine,
    fileStem: brand.fileStem,
    fallbackCard: FALLBACK_CARD,
    cards,
  };
}

function postText(sentence, brand) {
  const getYours = brand.getYoursLine ? `\n\nGet yours: ${brand.getYoursLine}` : '';
  return `${sentence} ${brand.hashtag}${getYours}`;
}

const CARD_BUILDERS = {
  prompts({ meta, totals }) {
    if (totals.prompts === 0) return null;
    return {
      tone: 'yellow',
      headline: 'I typed',
      numeral: compact(totals.prompts),
      unit: `prompts to Claude Code in ${meta.year}`,
      caption: `Claude answered ${whole(totals.replies)} times.`,
      sentence: `I typed ${whole(totals.prompts)} prompts to Claude Code in ${meta.year}. Claude answered ${whole(totals.replies)} times.`,
    };
  },

  hours({ meta, totals }) {
    const sessionHours = hoursOf(totals.activeMs);
    if (sessionHours < 1) return null;
    const nonstopDays = Math.round(sessionHours / HOURS_PER_DAY);
    return {
      tone: 'red',
      headline: 'Claude worked',
      numeral: compact(sessionHours),
      unit: `session hours for me in ${meta.year}`,
      caption: `That is ${plural(nonstopDays, 'day')} of nonstop work across ${plural(totals.sessions, 'session')}.`,
      sentence: `Claude Code worked ${whole(sessionHours)} session hours for me in ${meta.year}. That is ${plural(nonstopDays, 'day')} nonstop.`,
    };
  },

  tokens({ meta, tokens }) {
    if (tokens.total === 0) return null;
    return {
      tone: 'black',
      headline: 'I moved',
      numeral: compact(tokens.total),
      unit: `tokens through Claude Code in ${meta.year}`,
      caption: `Claude wrote back about ${compact(tokens.outputWords)} words. That is ${plural(tokens.novels, 'novel')}.`,
      sentence: `I moved ${compact(tokens.total)} tokens through Claude Code in ${meta.year}. Claude wrote back ${plural(tokens.novels, 'novel')} of text.`,
    };
  },

  tools({ meta, tools, totals }) {
    if (tools.length === 0) return null;
    const mostCalls = tools[0].count;
    return {
      tone: 'cyan',
      headline: 'My top tools',
      rows: tools.map((tool) => ({ name: tool.label, value: whole(tool.count), share: tool.count / mostCalls })),
      caption: `${whole(totals.toolCalls)} tool calls in ${meta.year}.`,
      sentence: `My top Claude Code tool in ${meta.year}: ${tools[0].label}, with ${whole(mostCalls)} of ${whole(totals.toolCalls)} tool calls.`,
    };
  },

  rhythm({ rhythm, totals }) {
    if (totals.prompts === 0) return null;
    const mostPrompts = Math.max(...rhythm.promptsByHour, 1);
    return {
      tone: 'white',
      headline: 'My day with Claude Code',
      bars: rhythm.promptsByHour.map((count) => count / mostPrompts),
      peakBar: rhythm.peakPromptHour,
      caption: `Peak hour: ${hourLabel(rhythm.peakPromptHour)}. Busiest weekday: ${WEEKDAYS[rhythm.peakWeekday]}.`,
      sentence: `My peak Claude Code hour is ${hourLabel(rhythm.peakPromptHour)}, and my busiest day is ${WEEKDAYS[rhythm.peakWeekday]}.`,
    };
  },

  calendar({ meta, streak }) {
    if (streak.days === 0) return null;
    return {
      tone: 'green',
      headline: 'My longest streak',
      numeral: String(streak.days),
      unit: `${streak.days === 1 ? 'day' : 'days in a row'} with Claude Code`,
      caption: `${dayLabel(streak.from)} to ${dayLabel(streak.to)}, ${meta.year}.`,
      sentence: `My longest Claude Code streak in ${meta.year}: ${plural(streak.days, 'day')} in a row.`,
    };
  },

  fleet({ meta, fleet }) {
    if (fleet.subagentRuns === 0) return null;
    const peak = fleet.peakSessionsInOneHour;
    const peakLine = peak ? `At the peak, ${plural(peak.sessions, 'session')} ran in the same hour.` : '';
    return {
      tone: 'yellow',
      headline: 'I did not work alone',
      numeral: compact(fleet.subagentRuns),
      unit: `subagents sent out in ${meta.year}`,
      caption: peakLine,
      sentence: `I sent out ${whole(fleet.subagentRuns)} Claude Code subagents in ${meta.year}. ${peakLine}`.trim(),
    };
  },

  code({ meta, code }) {
    if (code.linesAdded === 0) return null;
    return {
      tone: 'green',
      headline: 'Claude wrote',
      numeral: `+${compact(code.linesAdded)}`,
      unit: `lines for me in ${meta.year}`,
      caption: `${whole(code.filesWritten)} files written. ${plural(code.pullRequests, 'pull request')}.`,
      sentence: `Claude Code wrote ${compact(code.linesAdded)} lines for me in ${meta.year}, across ${whole(code.filesWritten)} files.`,
    };
  },

  words({ meta, words, totals }) {
    if (totals.prompts === 0) return null;
    return {
      tone: 'magenta',
      headline: 'I said please',
      numeral: compact(words.pleases),
      unit: `${words.pleases === 1 ? 'time' : 'times'} to Claude in ${meta.year}`,
      caption: `Thanks: ${whole(words.thanks)}. Swearing: ${whole(words.curses)}.`,
      sentence: `I said please to Claude ${plural(words.pleases, 'time')} in ${meta.year}, and thanks ${plural(words.thanks, 'time')}.`,
    };
  },

  models({ meta, models, totals }) {
    if (models.length === 0) return null;
    const [favourite] = models;
    const replyPercent = Math.round((favourite.replies / totals.replies) * 100);
    return {
      tone: 'cyan',
      headline: 'My model of the year',
      mega: favourite.label,
      caption: `${replyPercent}% of all replies in ${meta.year}.`,
      sentence: `My Claude Code model of ${meta.year}: ${favourite.label}, with ${replyPercent}% of all replies.`,
    };
  },

  persona({ meta, persona }) {
    return {
      tone: 'red',
      headline: 'My Claude Code persona',
      mega: persona.name,
      unit: persona.line,
      caption: persona.evidence,
      sentence: `My Claude Code persona for ${meta.year}: ${persona.name}. ${persona.evidence}`,
    };
  },

  summary({ meta, totals, tokens, fleet, code, tools, models, persona }) {
    const sessionHours = compact(hoursOf(totals.activeMs));
    return {
      tone: 'white',
      headline: `My ${meta.year} in Claude Code`,
      tiles: [
        { label: 'Session hours', value: sessionHours },
        { label: 'Prompts', value: compact(totals.prompts) },
        { label: 'Tokens', value: compact(tokens.total) },
        { label: 'Tool calls', value: compact(totals.toolCalls) },
        { label: 'Subagents', value: compact(fleet.subagentRuns) },
        { label: 'Lines written', value: compact(code.linesAdded) },
      ],
      facts: [
        { label: 'Top tool', value: tools[0]?.label },
        { label: 'Model', value: models[0]?.label },
        { label: 'Persona', value: persona.name },
      ].filter((fact) => fact.value),
      sentence: `My ${meta.year} in Claude Code: ${sessionHours} session hours, ${compact(totals.prompts)} prompts, ${compact(tokens.total)} tokens. Persona: ${persona.name}.`,
    };
  },
};
