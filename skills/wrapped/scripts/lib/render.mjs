import fs from 'node:fs';

const TEMPLATE_URL = new URL('./template.html', import.meta.url);
const DATA_PLACEHOLDER = '__WRAPPED_DATA__';

const STANDALONE_HEAD = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
</head>
<body>
`;
const STANDALONE_TAIL = `
</body>
</html>
`;

/**
 * Returns the story page with the report inlined. The template is a page
 * fragment (the shape a Claude artifact takes); `standalone` wraps it in a
 * full HTML document so the file opens straight from disk.
 */
export function renderPage(report, { standalone = true } = {}) {
  const template = fs.readFileSync(TEMPLATE_URL, 'utf8');
  const fragment = template.replace(DATA_PLACEHOLDER, () => jsonForScriptTag(report));
  return standalone ? `${STANDALONE_HEAD}${fragment}${STANDALONE_TAIL}` : fragment;
}

function jsonForScriptTag(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}
