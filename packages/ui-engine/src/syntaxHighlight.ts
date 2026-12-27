/**
 * Zero-dependency lightweight syntax tokenizer for Markdown fenced code blocks.
 * Supports JS/TS, Python, Rust, Go, Java, C/C++, SQL, JSON, Bash/Shell, HTML, CSS, YAML.
 * Pure React tokens (never uses dangerouslySetInnerHTML) — completely XSS-safe.
 */

export type SyntaxTokenKind =
  | 'plain'
  | 'comment'
  | 'string'
  | 'keyword'
  | 'number'
  | 'type'
  | 'function'
  | 'operator';

export interface SyntaxToken {
  kind: SyntaxTokenKind;
  text: string;
}

const KEYWORDS = new Set([
  // JS/TS
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do', 'switch', 'case',
  'break', 'continue', 'default', 'try', 'catch', 'finally', 'throw', 'new', 'class', 'extends',
  'implements', 'interface', 'type', 'enum', 'import', 'export', 'from', 'as', 'async', 'await',
  'typeof', 'instanceof', 'in', 'of', 'void', 'true', 'false', 'null', 'undefined', 'this', 'super',
  // Python
  'def', 'elif', 'pass', 'lambda', 'with', 'yield', 'global', 'nonlocal', 'assert', 'del', 'not',
  'and', 'or', 'is', 'None', 'True', 'False', 'raise', 'match',
  // Rust / Go / C / Java
  'fn', 'pub', 'mod', 'use', 'struct', 'impl', 'trait', 'mut', 'ref', 'move', 'where', 'crate',
  'func', 'package', 'defer', 'chan', 'select', 'go', 'range', 'map', 'nil',
  'public', 'private', 'protected', 'static', 'final', 'abstract', 'struct', 'typedef', 'sizeof',
  'auto', 'inline', 'namespace', 'template', 'typename', 'virtual', 'override', 'nullptr',
  // SQL
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'JOIN', 'LEFT',
  'RIGHT', 'INNER', 'ON', 'GROUP', 'BY', 'ORDER', 'LIMIT', 'AS', 'AND', 'OR', 'NOT', 'NULL', 'CREATE',
  'TABLE', 'INDEX', 'DROP', 'ALTER',
]);

const BUILTIN_TYPES = new Set([
  'string', 'number', 'boolean', 'unknown', 'never', 'any', 'object', 'Promise', 'Record', 'Array',
  'Map', 'Set', 'Date', 'Error', 'RegExp', 'React', 'FC',
  'int', 'float', 'str', 'bool', 'list', 'dict', 'tuple', 'set',
  'i8', 'i16', 'i32', 'i64', 'u8', 'u16', 'u32', 'u64', 'usize', 'isize', 'f32', 'f64', 'String',
  'Vec', 'Option', 'Result', 'Some', 'None', 'Ok', 'Err', 'Self',
]);

const TOKEN_REGEX =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|--[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

export function tokenizeCode(code: string, language?: string): SyntaxToken[] {
  const lang = (language || '').toLowerCase();
  const isHashComment = ['py', 'python', 'bash', 'sh', 'zsh', 'shell', 'yaml', 'yml', 'toml', 'dockerfile', 'ruby', 'rb'].includes(lang);
  const isSql = lang === 'sql';
  const isJson = lang === 'json';

  const tokens: SyntaxToken[] = [];
  let lastIndex = 0;

  TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN_REGEX.exec(code)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ kind: 'plain', text: code.slice(lastIndex, match.index) });
    }
    const text = match[0];
    let kind: SyntaxTokenKind = 'plain';

    if (text.startsWith('//') || text.startsWith('/*')) {
      kind = 'comment';
    } else if (text.startsWith('#')) {
      kind = isHashComment ? 'comment' : 'plain';
    } else if (text.startsWith('--')) {
      kind = isSql ? 'comment' : 'plain';
    } else if (text.startsWith('"') || text.startsWith("'") || text.startsWith('`')) {
      // In JSON, keys followed by `:` get a distinct accent
      const after = code.slice(match.index + text.length).trimStart();
      kind = isJson && after.startsWith(':') ? 'type' : 'string';
    } else if (/^\d|^0x/.test(text)) {
      kind = 'number';
    } else if (KEYWORDS.has(text) || (isSql && KEYWORDS.has(text.toUpperCase()))) {
      kind = 'keyword';
    } else if (BUILTIN_TYPES.has(text) || (/^[A-Z][A-Za-z0-9_]*$/.test(text) && !isJson)) {
      kind = 'type';
    } else {
      const nextChar = code[match.index + text.length];
      if (nextChar === '(') {
        kind = 'function';
      }
    }

    tokens.push({ kind, text });
    lastIndex = match.index + text.length;
  }

  if (lastIndex < code.length) {
    tokens.push({ kind: 'plain', text: code.slice(lastIndex) });
  }
  return tokens;
}

export const SYNTAX_TOKEN_CLASS: Record<SyntaxTokenKind, string> = {
  plain: 'text-zinc-100',
  comment: 'text-zinc-500 italic',
  string: 'text-emerald-300',
  keyword: 'text-sky-300 font-medium',
  number: 'text-amber-300',
  type: 'text-violet-300',
  function: 'text-blue-300',
  operator: 'text-zinc-300',
};
