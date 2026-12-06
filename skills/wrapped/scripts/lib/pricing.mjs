// Source: https://platform.claude.com/docs/en/about-claude/pricing (read 2026-12-06).
// Prices are USD per million tokens. Cache writes cost 1.25x (5 minutes) and 2x (1 hour) the input price on every
// model; cache reads use a per-model multiplier. Fast mode replaces the input and output prices, and the cache
// multipliers apply on top of the fast prices.
export const PRICES_SOURCE = 'Anthropic API list prices, December 2026';

const TOKENS_PER_PRICE_UNIT = 1_000_000;
const CACHE_WRITE_5M_MULTIPLIER = 1.25;
const CACHE_WRITE_1H_MULTIPLIER = 2;
const STANDARD_CACHE_READ_MULTIPLIER = 0.1;
const US_ONLY_INFERENCE_MULTIPLIER = 1.1;
const US_ONLY_INFERENCE_GEO = 'us';
const FAST_SPEED = 'fast';
const USD_PER_WEB_SEARCH = 10 / 1000;
const DATE_STAMP_SUFFIX = /-\d{8}$/;

const OPUS_4 = { input: 5, output: 25 };
const SONNET_4 = { input: 3, output: 15 };
const LEGACY_OPUS = { input: 15, output: 75 };

const PRICE_BY_MODEL = {
  'claude-fable-5-2': { input: 8, output: 40, cacheReadMultiplier: 0.025, fast: { input: 16, output: 80 } },
  'claude-mythos-5-2': { input: 8, output: 40, cacheReadMultiplier: 0.025, fast: { input: 16, output: 80 } },
  'claude-fable-5-1': { input: 10, output: 50, cacheReadMultiplier: 0.025 },
  'claude-mythos-5-1': { input: 10, output: 50, cacheReadMultiplier: 0.025 },
  'claude-fable-5': { input: 10, output: 50 },
  'claude-mythos-5': { input: 10, output: 50 },
  'claude-opus-5-5': { input: 4, output: 20, cacheReadMultiplier: 0.05, fast: { input: 8, output: 40 } },
  'claude-opus-5': { input: 5, output: 25, fast: { input: 10, output: 50 } },
  'claude-opus-4-8': OPUS_4,
  'claude-opus-4-7': OPUS_4,
  'claude-opus-4-6': OPUS_4,
  'claude-opus-4-5': OPUS_4,
  'claude-opus-4-1': LEGACY_OPUS,
  'claude-opus-4': LEGACY_OPUS,
  'claude-sonnet-5-5': { input: 2, output: 10, cacheReadMultiplier: 0.05 },
  'claude-sonnet-5': { input: 2, output: 10 },
  'claude-sonnet-4-6': SONNET_4,
  'claude-sonnet-4-5': SONNET_4,
  'claude-sonnet-4': SONNET_4,
  'claude-haiku-5-5': { input: 0.1, output: 0.5, longPrompt: { overTokens: 100_000, input: 0.5, output: 2.5 } },
  'claude-haiku-4-5': { input: 1, output: 5 },
};

/**
 * The list-price cost of one API reply, from the usage Claude Code saved with
 * it. Returns null for a model with no known price, so callers can count it
 * as unpriced instead of as free.
 */
export function replyCostUsd(modelId, usage) {
  const price = PRICE_BY_MODEL[modelId?.replace(DATE_STAMP_SUFFIX, '')];
  if (!price || !usage) return null;

  const input = usage.input_tokens ?? 0;
  const output = usage.output_tokens ?? 0;
  const cacheRead = usage.cache_read_input_tokens ?? 0;
  const cacheWrite = cacheWriteTokens(usage);
  const promptTokens = input + cacheRead + cacheWrite.fiveMinute + cacheWrite.oneHour;

  const isLongPrompt = price.longPrompt && promptTokens > price.longPrompt.overTokens;
  const isFast = usage.speed === FAST_SPEED && price.fast;
  const rates = isFast ? price.fast : isLongPrompt ? price.longPrompt : price;
  const cacheReadMultiplier = price.cacheReadMultiplier ?? STANDARD_CACHE_READ_MULTIPLIER;

  const tokenCost =
    input * rates.input +
    output * rates.output +
    cacheRead * rates.input * cacheReadMultiplier +
    cacheWrite.fiveMinute * rates.input * CACHE_WRITE_5M_MULTIPLIER +
    cacheWrite.oneHour * rates.input * CACHE_WRITE_1H_MULTIPLIER;
  const geoMultiplier = usage.inference_geo === US_ONLY_INFERENCE_GEO ? US_ONLY_INFERENCE_MULTIPLIER : 1;
  const webSearches = usage.server_tool_use?.web_search_requests ?? 0;

  return (tokenCost / TOKENS_PER_PRICE_UNIT) * geoMultiplier + webSearches * USD_PER_WEB_SEARCH;
}

function cacheWriteTokens(usage) {
  const split = usage.cache_creation;
  const hasSplit = split && (split.ephemeral_5m_input_tokens !== undefined || split.ephemeral_1h_input_tokens !== undefined);
  if (hasSplit) {
    return { fiveMinute: split.ephemeral_5m_input_tokens ?? 0, oneHour: split.ephemeral_1h_input_tokens ?? 0 };
  }
  return { fiveMinute: usage.cache_creation_input_tokens ?? 0, oneHour: 0 };
}
