const TAG_BLOCK = /<([a-z][\w-]*)\b[^>]*>[\s\S]*?<\/\1>/gi;
const ATTACHMENT_PLACEHOLDER = /\[(?:Image|Pasted text)[^\]]*\]/gi;
const URL = /https?:\/\/\S+/g;
const PATH_LIKE_TOKEN = /\S*[\\/]\S*/g;
const WORD = /[A-Za-z][A-Za-z']*/g;
const SHOUTED_WORD = /^[A-Z]{4,}$/;
const COUNTED_WORDS_PER_PROMPT = 400;
const SHORTEST_TOP_WORD = 4;

const PLEASE_WORDS = new Set(['please', 'pls', 'plz']);
const THANKS_WORDS = new Set(['thanks', 'thank', 'thx', 'ty']);
const CURSE_WORDS = new Set(['fuck', 'fucking', 'fucked', 'shit', 'shitty', 'damn', 'dammit', 'wtf', 'crap', 'bullshit']);

const STOPWORDS = new Set(
  `about above after again against also always another any anything are aren't because been before being below
  between both but can't cannot come could couldn't did didn't does doesn't doing don't done down during each
  either else even ever every everything few find first from further get gets getting give given goes going
  gonna good got had hadn't has hasn't have haven't having he'd he'll he's her here here's hers herself him
  himself his how how's i'd i'll i'm i've into isn't it's its itself just keep know last less let let's like
  look looks made make makes many maybe more most much must mustn't myself need needs never next none nor not
  nothing now off once one only onto other ought our ours ourselves out over own really right said same say
  says see seems shall shan't she'd she'll she's should shouldn't since some something still such sure take
  than that that's the their theirs them themselves then there there's these they they'd they'll they're
  they've thing things think this those though through too under until upon use used using very want wants
  was wasn't way we'd we'll we're we've well were weren't what what's when when's where where's whether which
  while who who's whom why why's will with within without won't would wouldn't yeah yes yet you you'd you'll
  you're you've your yours yourself yourselves able actually already around back been being can doing each
  here into lets lot might okay per put than them then via want went were with also and for are but not all
  any can had her was one our out day get has him his how man new now old see two way who boy did its let
  put say she too use that this have from they will would there their what about which when make like time
  just know take into year your some could them other than then look only come over think also back after
  work first well even want because these give most whats thats dont cant wont didnt doesnt isnt arent
  ive youre theyre were heres theres lets gonna wanna`.split(/\s+/),
);

const ABSOLUTELY_RIGHT = /\byou(?:'|’)?re absolutely right\b|\byou are absolutely right\b/gi;
const PUSHBACK = new RegExp(
  [
    "\\bthat(?:'|’)?s (?:wrong|not right|incorrect|not it|not what i)",
    "\\byou(?:'|’)?re wrong\\b",
    '\\byou are wrong\\b',
    '\\bnot what i (?:asked|said|meant|wanted)\\b',
    '\\bwrong again\\b',
    '\\bstill (?:broken|wrong|failing|not working)\\b',
    "\\b(?:doesn(?:'|’)?t|didn(?:'|’)?t|does not|did not) work\\b",
    "\\bthat(?:'|’)?s not true\\b",
  ].join('|'),
  'i',
);
const WHITESPACE_RUN = /\s+/g;
const FIRST_PROMPT_CHARACTERS = 240;

export function countAbsolutelyRight(replyText) {
  return replyText.match(ABSOLUTELY_RIGHT)?.length ?? 0;
}

export function isPushback(promptText) {
  return PUSHBACK.test(ownWords(promptText));
}

/** The prompt as a person would quote it: no pasted tags, no attachment markers, one line, cut to a readable length. */
export function quotablePrompt(promptText) {
  const oneLine = promptText.replace(TAG_BLOCK, ' ').replace(ATTACHMENT_PLACEHOLDER, ' ').replace(WHITESPACE_RUN, ' ').trim();
  if (oneLine.length <= FIRST_PROMPT_CHARACTERS) return oneLine;
  return `${oneLine.slice(0, FIRST_PROMPT_CHARACTERS).replace(/\s+\S*$/, '')}…`;
}

function ownWords(promptText) {
  return promptText.replace(TAG_BLOCK, ' ').replace(ATTACHMENT_PLACEHOLDER, ' ').replace(URL, ' ');
}

/**
 * Reads one typed prompt. Tag blocks, links and file paths are removed first,
 * so pasted context does not count as the user's own words.
 */
export function analyzePrompt(rawText) {
  const ownText = ownWords(rawText).replace(PATH_LIKE_TOKEN, ' ');
  const allWords = ownText.match(WORD) ?? [];
  const countedWords = allWords.slice(0, COUNTED_WORDS_PER_PROMPT);

  const analysis = {
    wordCount: allWords.length,
    pleaseCount: 0,
    thanksCount: 0,
    curseCount: 0,
    shoutedCount: 0,
    isQuestion: ownText.trimEnd().endsWith('?'),
    topWordCandidates: [],
  };

  for (const word of countedWords) {
    if (SHOUTED_WORD.test(word)) analysis.shoutedCount += 1;
    const lower = word.toLowerCase();
    if (PLEASE_WORDS.has(lower)) analysis.pleaseCount += 1;
    else if (THANKS_WORDS.has(lower)) analysis.thanksCount += 1;
    else if (CURSE_WORDS.has(lower)) analysis.curseCount += 1;
    else if (lower.length >= SHORTEST_TOP_WORD && !STOPWORDS.has(lower)) analysis.topWordCandidates.push(lower);
  }

  return analysis;
}
