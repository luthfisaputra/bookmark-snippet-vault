// Highlighter ringan tanpa dependency. Semua token dirender sebagai node DOM
// dengan textContent sehingga tidak ada data mentah yang masuk ke innerHTML.

const LANGUAGE_ALIASES = new Map([
  ['js', 'js'],
  ['javascript', 'js'],
  ['jsx', 'js'],
  ['mjs', 'js'],
  ['cjs', 'js'],
  ['ts', 'ts'],
  ['typescript', 'ts'],
  ['tsx', 'ts'],
  ['json', 'json'],
  ['jsonc', 'json'],
  ['html', 'html'],
  ['htm', 'html'],
  ['xml', 'html'],
  ['svg', 'html'],
  ['css', 'css'],
  ['scss', 'css'],
  ['sql', 'sql'],
  ['postgres', 'sql'],
  ['postgresql', 'sql'],
  ['python', 'python'],
  ['py', 'python'],
  ['bash', 'bash'],
  ['sh', 'bash'],
  ['shell', 'bash'],
  ['zsh', 'bash'],
]);

const JS_KEYWORDS =
  'abstract|accessor|as|asserts|async|await|bigint|break|case|catch|class|const|continue|debugger|declare|default|delete|do|else|enum|export|extends|finally|for|from|function|get|if|implements|import|in|infer|instanceof|interface|intrinsic|is|keyof|let|module|namespace|never|new|number|object|of|out|override|private|protected|public|readonly|require|return|satisfies|set|static|string|super|switch|symbol|this|throw|try|type|typeof|unknown|using|var|void|while|with|yield';

const SQL_KEYWORDS =
  'add|all|alter|and|any|as|asc|between|bigint|boolean|by|cascade|case|cast|check|column|commit|constraint|create|cross|current_date|current_timestamp|database|date|default|delete|desc|distinct|do|drop|else|end|except|exists|false|fetch|first|foreign|from|full|group|having|if|ilike|in|index|inner|insert|int|integer|intersect|into|is|join|key|last|left|like|limit|not|null|numeric|offset|on|only|or|order|outer|over|partition|primary|references|rename|replace|returning|right|rollback|row|rows|select|serial|set|smallint|table|text|then|timestamp|timestamptz|true|union|unique|update|using|uuid|values|varchar|view|when|where|with';

const PYTHON_KEYWORDS =
  'False|None|True|and|as|assert|async|await|break|case|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|match|nonlocal|not|or|pass|raise|return|try|while|with|yield';

const BASH_KEYWORDS =
  'alias|break|builtin|case|command|continue|coproc|declare|do|done|elif|else|esac|eval|exec|exit|export|false|fi|for|function|if|in|local|readonly|return|select|set|shift|source|then|time|trap|true|typeset|unalias|unset|until|while';

function escapeForCharClass(value) {
  return value.replace(/[\\\]^-]/g, '\\$&');
}

function wordList(words) {
  return words
    .split('|')
    .map((word) => escapeForCharClass(word))
    .join('|');
}

const JS_RULES = [
  ['comment', /\/\/[^\n]*|\/\*[\s\S]*?\*\//],
  [
    'string',
    /`(?:\\[\s\S]|[^\\`])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/,
  ],
  [
    'number',
    /\b(?:0[xX][\da-fA-F_]+n?|0[bB][01_]+n?|0[oO][0-7_]+n?|\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?n?)\b/,
  ],
  ['literal', /\b(?:true|false|null|undefined|NaN|Infinity)\b/],
  ['keyword', new RegExp(`\\b(?:${wordList(JS_KEYWORDS)})\\b`)],
  ['function', /\b[A-Za-z_$][\w$]*(?=\s*\()/],
  [
    'operator',
    /\?\.|===|!==|=>|==|!=|<=|>=|&&|\|\||\?\?|\*\*|\+\+|--|[+\-*/%&|^~!<>=?:]/,
  ],
];

const JSON_RULES = [
  ['property', /"(?:\\.|[^"\\\n])*"(?=\s*:)/],
  ['string', /"(?:\\.|[^"\\\n])*"/],
  ['number', /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/],
  ['literal', /\b(?:true|false|null)\b/],
];

const HTML_RULES = [
  ['comment', /<!--[\s\S]*?-->/],
  ['keyword', /<!doctype[^>]*>/],
  ['tag', /<\/?[A-Za-z][\w:-]*/],
  ['string', /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/],
  ['attr', /[A-Za-z_:][\w:.-]*(?=\s*=)/],
  ['literal', /&(?:#\d+|#x[\da-fA-F]+|[A-Za-z][\w]*);/],
];

const CSS_RULES = [
  ['comment', /\/\*[\s\S]*?\*\//],
  ['string', /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/],
  ['keyword', /@[A-Za-z-]+|!important\b/],
  ['number', /#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:%|px|rem|em|vh|vw|vmin|vmax|ch|ex|pt|pc|cm|mm|in|deg|rad|grad|turn|s|ms|fr|dpi|dppx)?/],
  ['selector', /[.#][A-Za-z_][\w-]*/],
  ['function', /\b[A-Za-z-]+(?=\()/],
  ['property', /[A-Za-z-][\w-]*(?=\s*:)/],
];

const SQL_RULES = [
  ['comment', /--[^\n]*|\/\*[\s\S]*?\*\//],
  ['string', /'(?:''|\\.|[^'\\])*'|"(?:""|[^"])*"/],
  ['number', /\b\d+(?:\.\d+)?\b/],
  ['literal', /\b(?:true|false|null)\b/],
  ['keyword', new RegExp(`\\b(?:${wordList(SQL_KEYWORDS)})\\b`)],
  ['function', /\b[A-Za-z_][\w$]*(?=\s*\()/],
];

const PYTHON_RULES = [
  ['comment', /#[^\n]*/],
  [
    'string',
    /(?:[rRbBuUfF]{0,2})(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/,
  ],
  [
    'number',
    /\b(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?j?)\b/,
  ],
  ['attr', /@[A-Za-z_][\w.]*/],
  ['literal', /\b(?:True|False|None)\b/],
  ['keyword', new RegExp(`\\b(?:${wordList(PYTHON_KEYWORDS)})\\b`)],
  ['function', /\b[A-Za-z_]\w*(?=\s*\()/],
  ['operator', /\/\/|===|!==|==|!=|<=|>=|\*\*|:=|->|[+\-*/%&|^~<>]=?/],
];

const BASH_RULES = [
  ['comment', /#[^\n]*/],
  ['string', /"(?:\\[\s\S]|[^"\\])*"|'[^']*'/],
  ['variable', /\$(?:\{[^}\n]*\}|[A-Za-z_]\w*|[0-9@#?$!*_-])/],
  ['number', /\b\d+\b/],
  ['keyword', new RegExp(`\\b(?:${wordList(BASH_KEYWORDS)})\\b`)],
  ['function', /\b[A-Za-z_][\w-]*(?=\s*\(\))/],
  ['operator', /&&|\|\||;;|>>|<<|[|&;<>]/],
];

const COMPILED_LANGUAGES = {
  js: compileRules(JS_RULES, 'g'),
  ts: compileRules(JS_RULES, 'g'),
  json: compileRules(JSON_RULES, 'g'),
  html: compileRules(HTML_RULES, 'gi'),
  css: compileRules(CSS_RULES, 'g'),
  sql: compileRules(SQL_RULES, 'gi'),
  python: compileRules(PYTHON_RULES, 'g'),
  bash: compileRules(BASH_RULES, 'g'),
};

function compileRules(rules, flags) {
  const regex = new RegExp(
    rules.map(([, pattern]) => `(${pattern.source})`).join('|'),
    flags,
  );
  const types = rules.map(([type]) => type);
  return { regex, types };
}

export function normalizeLanguage(language) {
  if (typeof language !== 'string') return null;
  const key = language.trim().toLowerCase();
  if (!key) return null;
  return LANGUAGE_ALIASES.get(key) ?? null;
}

export function tokenizeCode(content, language) {
  const code = typeof content === 'string' ? content : String(content ?? '');
  const normalized = normalizeLanguage(language);

  if (!normalized || !code) {
    return [{ type: null, text: code }];
  }

  const { regex, types } = COMPILED_LANGUAGES[normalized];
  const tokens = [];
  let lastIndex = 0;

  regex.lastIndex = 0;
  let match = regex.exec(code);

  while (match !== null) {
    if (match[0].length === 0) {
      regex.lastIndex += 1;
      match = regex.exec(code);
      continue;
    }

    if (match.index > lastIndex) {
      tokens.push({ type: null, text: code.slice(lastIndex, match.index) });
    }

    let type = null;
    for (let group = 1; group < match.length; group += 1) {
      if (match[group] !== undefined) {
        type = types[group - 1];
        break;
      }
    }

    tokens.push({ type, text: match[0] });
    lastIndex = match.index + match[0].length;
    match = regex.exec(code);
  }

  if (lastIndex < code.length) {
    tokens.push({ type: null, text: code.slice(lastIndex) });
  }

  return tokens;
}

export function highlightCode(content, language) {
  const fragment = document.createDocumentFragment();
  const tokens = tokenizeCode(content, language);

  tokens.forEach(({ type, text }) => {
    if (!text) return;

    if (!type) {
      fragment.append(document.createTextNode(text));
      return;
    }

    const span = document.createElement('span');
    span.className = `tok-${type}`;
    span.textContent = text;
    fragment.append(span);
  });

  return fragment;
}
