import { WEEKDAYS, compact, dayLabel, dollars, hourLabel, hoursOf, plural, whole } from './format.mjs';
import { redactReport } from './report.mjs';

const HOURS_PER_DAY = 24;
const FALLBACK_CARD = 'summary';
const MEANINGFUL_PARALLELISM = 1.2;

const parallel = (averageSessions) => averageSessions.toFixed(1).replace(/\.0$/, '');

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
    const wallClockHours = hoursOf(totals.wallClockMs);
    if (wallClockHours < 1) return null;
    const sessionHours = hoursOf(totals.activeMs);
    const parallelLine = totals.averageParallelSessions >= MEANINGFUL_PARALLELISM
      ? `Claude logged ${whole(sessionHours)} session hours, ${parallel(totals.averageParallelSessions)} sessions at once.`
      : `That is ${plural(Math.round(wallClockHours / HOURS_PER_DAY), 'day')} of nonstop work.`;
    return {
      tone: 'red',
      headline: 'I spent',
      numeral: compact(wallClockHours),
      unit: `hours with Claude Code in ${meta.year}`,
      caption: parallelLine,
      sentence: `I spent ${whole(wallClockHours)} hours with Claude Code in ${meta.year}. ${parallelLine}`,
    };
  },

  receipt({ meta, receipts, value }) {
    const lines = [
      { label: 'Please', value: receipts.pleases },
      { label: 'Thank you', value: receipts.thanks },
      { label: '"Absolutely right"', value: receipts.absolutelyRight },
      { label: 'Esc mid-answer', value: receipts.interrupts },
      { label: '"That\'s wrong"', value: receipts.pushbacks },
      { label: 'Commits', value: receipts.commits },
      { label: 'Pushes', value: receipts.pushes },
    ].filter((line) => line.value > 0);
    if (lines.length === 0) return null;
    const hasTotal = value.apiListPriceUsd > 0;
    return {
      tone: 'yellow',
      headline: 'The receipt',
      receipt: {
        title: `CLAUDE CODE · ${meta.year}`,
        lines: lines.map((line) => ({ label: line.label, value: whole(line.value) })),
        totalLabel: hasTotal ? 'At list prices' : null,
        total: hasTotal ? dollars(value.apiListPriceUsd) : null,
      },
      sentence: `My ${meta.year} Claude Code receipt: please ${whole(receipts.pleases)}, thank you ${whole(receipts.thanks)}, Esc ${whole(receipts.interrupts)}.${hasTotal ? ` Total at API list prices: ${dollars(value.apiListPriceUsd)}.` : ''}`,
    };
  },

  value({ meta, value }) {
    if (value.apiListPriceUsd < 1) return null;
    return {
      tone: 'green',
      headline: 'At API list prices',
      numeral: `$${compact(value.apiListPriceUsd)}`,
      unit: `of Claude Code in ${meta.year}`,
      caption: `About ${dollars(value.perActiveDayUsd)} for every active day.`,
      sentence: `At API list prices, my ${meta.year} in Claude Code comes to ${dollars(value.apiListPriceUsd)}. About ${dollars(value.perActiveDayUsd)} a day.`,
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
      code: persona.traits.map((trait) => ({ letter: trait.letter, word: trait.word })),
      caption: persona.evidence,
      sentence: `My Claude Code persona for ${meta.year}: ${persona.name}, ${persona.code}. ${persona.evidence}`,
    };
  },

  summary({ meta, totals, tokens, fleet, code, tools, models, persona, value }) {
    const hours = compact(hoursOf(totals.wallClockMs));
    return {
      tone: 'white',
      headline: `My ${meta.year} in Claude Code`,
      tiles: [
        { label: 'Hours', value: hours },
        { label: 'Prompts', value: compact(totals.prompts) },
        { label: 'Tokens', value: compact(tokens.total) },
        { label: 'Tool calls', value: compact(totals.toolCalls) },
        { label: 'Subagents', value: compact(fleet.subagentRuns) },
        { label: 'At list prices', value: `$${compact(value.apiListPriceUsd)}` },
      ],
      facts: [
        { label: 'Top tool', value: tools[0]?.label },
        { label: 'Model', value: models[0]?.label },
        { label: 'Persona', value: `${persona.name} · ${persona.code}` },
      ].filter((fact) => fact.value),
      sentence: `My ${meta.year} in Claude Code: ${hours} hours, ${compact(totals.prompts)} prompts, ${compact(tokens.total)} tokens. I'm ${persona.name}, ${persona.code}.`,
    };
  },
};
