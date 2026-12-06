const percent = (share) => `${Math.round(share * 100)}%`;

const FALLBACK_PERSONA = {
  id: 'pair',
  name: 'The Pair Programmer',
  line: 'One session, one problem, one steady back-and-forth.',
  evidence: (signals) => `${signals.sessions.toLocaleString('en-US')} sessions, each worked start to finish.`,
};

/**
 * Each persona scores itself against the year's signals. A score of 1 means
 * the signal reached the level that defines the persona; the highest score
 * at or above 1 wins.
 */
const PERSONAS = [
  {
    id: 'conductor',
    name: 'The Conductor',
    line: 'You do not write the code. You run the orchestra that does.',
    score: (signals) => Math.max(signals.peakSessionsInOneHour / 6, signals.subagentRuns / Math.max(1, signals.sessions) / 2),
    evidence: (signals) =>
      `${signals.peakSessionsInOneHour} sessions live in one hour, and ${signals.subagentRuns.toLocaleString('en-US')} subagents sent out.`,
  },
  {
    id: 'night-shift',
    name: 'The Night Shift',
    line: 'The best prompts happen after everyone else logs off.',
    score: (signals) => signals.nightPromptShare / 0.35,
    evidence: (signals) => `${percent(signals.nightPromptShare)} of your prompts came between 10 PM and 5 AM.`,
  },
  {
    id: 'dawn-patrol',
    name: 'The Dawn Patrol',
    line: 'First coffee, first prompt, before the stand-up starts.',
    score: (signals) => signals.dawnPromptShare / 0.3,
    evidence: (signals) => `${percent(signals.dawnPromptShare)} of your prompts came between 5 AM and 9 AM.`,
  },
  {
    id: 'shell-whisperer',
    name: 'The Shell Whisperer',
    line: 'If it can be done in a terminal, you had Claude do it there.',
    score: (signals) => signals.shellShare / 0.5,
    evidence: (signals) => `${percent(signals.shellShare)} of all tool calls were shell commands.`,
  },
  {
    id: 'close-reader',
    name: 'The Close Reader',
    line: 'Read first, change second. Mostly read.',
    score: (signals) => signals.readShare / 0.5,
    evidence: (signals) => `${percent(signals.readShare)} of all tool calls were reads and searches.`,
  },
  {
    id: 'surgeon',
    name: 'The Surgeon',
    line: 'Small cuts, many of them, straight into the file.',
    score: (signals) => signals.writeShare / 0.3,
    evidence: (signals) => `${percent(signals.writeShare)} of all tool calls changed a file.`,
  },
  {
    id: 'toolsmith',
    name: 'The Toolsmith',
    line: 'You taught Claude your workflow once and reused it all year.',
    score: (signals) => signals.skillCalls / Math.max(1, signals.sessions) / 1.5,
    evidence: (signals) => `${signals.skillCalls.toLocaleString('en-US')} skill runs across ${signals.sessions.toLocaleString('en-US')} sessions.`,
  },
];

/**
 * Four either-or traits, each read from one measured signal against one
 * threshold. The first letter of each winning side makes the code, such as
 * "FNLC". `strength` is how far the signal sits toward the trait's first
 * side, capped to 0..1, for the bars on the page.
 */
const TRAITS = [
  {
    sides: ['Fleet', 'Pair'],
    signal: (signals) => Math.max(signals.averageParallelSessions / 1.5, signals.subagentRuns / Math.max(1, signals.sessions)),
    meaning: ['You ran sessions side by side and sent out subagents.', 'One session at a time, side by side with Claude.'],
  },
  {
    sides: ['Night', 'Day'],
    signal: (signals) => signals.eveningPromptShare / 0.25,
    meaning: ['A quarter or more of your prompts came after 8 PM.', 'Most of your prompts came in daylight.'],
  },
  {
    sides: ['Long', 'Quick'],
    signal: (signals) => signals.medianSessionMinutes / 20,
    meaning: ['Your typical session ran 20 busy minutes or more.', 'Your typical session was done in under 20 busy minutes.'],
  },
  {
    sides: ['Briefer', 'Commander'],
    signal: (signals) => signals.medianPromptWords / 25,
    meaning: ['Your typical prompt was a brief of 25 words or more.', 'Your typical prompt was a short command.'],
  },
];
const TRAIT_THRESHOLD = 1;
const STRONGEST_SHOWN_STRENGTH = 2;

export function personaCode(signals) {
  const traits = TRAITS.map((trait) => {
    const level = trait.signal(signals);
    const sideIndex = level >= TRAIT_THRESHOLD ? 0 : 1;
    return {
      letter: trait.sides[sideIndex][0],
      word: trait.sides[sideIndex],
      opposite: trait.sides[1 - sideIndex],
      meaning: trait.meaning[sideIndex],
      strength: Math.min(1, level / STRONGEST_SHOWN_STRENGTH),
      leftWord: trait.sides[0],
      rightWord: trait.sides[1],
    };
  });
  return { code: traits.map((trait) => trait.letter).join(''), traits };
}

export function choosePersona(signals) {
  const best = PERSONAS.map((persona) => ({ persona, score: persona.score(signals) })).sort((a, b) => b.score - a.score)[0];
  const chosen = best.score >= 1 ? best.persona : FALLBACK_PERSONA;
  return { id: chosen.id, name: chosen.name, line: chosen.line, evidence: chosen.evidence(signals) };
}
