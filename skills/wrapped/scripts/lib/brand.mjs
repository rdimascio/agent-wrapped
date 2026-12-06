/**
 * The public identity every share card and post carries. `getYoursLine` is the
 * one line a viewer copies to make their own page; a card prints it only when
 * it is set, so no card ever points at a home that does not exist.
 */
export const BRAND = {
  productName: 'Claude Code Wrapped',
  hashtag: '#ClaudeCodeWrapped',
  getYoursLine: 'npx github:rdimascio/agent-wrapped',
  fileStem: 'claude-code-wrapped',
};
