#!/usr/bin/env node
// PostToolUse hook: keep styling in CSS files.
// Flags real CSS properties set from JS or in style="" attributes in src/ and index.html.
// Custom properties (--x) are allowed: that is how JS hands values to CSS here.
// Exit 2 sends the message back to Claude so it fixes the edit.
import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..', '..');
const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const file = input.tool_input?.file_path || input.tool_response?.filePath;
if (!file) process.exit(0);

const rel = relative(root, resolve(file));
const inScope = (rel.startsWith('src/') && /\.(js|mjs|html)$/.test(rel)) || rel === 'index.html';
if (!inScope) process.exit(0);

let text;
try { text = readFileSync(file, 'utf8'); } catch { process.exit(0); }

const problems = [];
const isJs = /\.m?js$/.test(rel);

text.split('\n').forEach((line, i) => {
  const at = `${rel}:${i + 1}`;
  if (/\.style\.(?!setProperty|removeProperty|getPropertyValue)\w+\s*=(?!=)/.test(line)) {
    problems.push(`${at} sets a style property directly (use a class, data attribute or --custom-property)`);
  }
  if (/\.style\s*=(?!=)|\.cssText\b|\.insertRule\(|new CSSStyleSheet/.test(line)) {
    problems.push(`${at} writes CSS from JS`);
  }
  if (/setProperty\(\s*['"`](?!--)/.test(line)) {
    problems.push(`${at} setProperty with a real CSS property (only --custom-properties are allowed)`);
  }
  if (isJs && /<style[\s>]/.test(line)) {
    problems.push(`${at} <style> element in JS`);
  }
  for (const m of line.matchAll(/\bstyle\s*=\s*(["'])(.*?)\1/g)) {
    const bad = m[2].split(';')
      .map((d) => d.split(':')[0].trim())
      .filter((name) => name && !name.startsWith('--') && !name.startsWith('${'));
    if (bad.length) problems.push(`${at} style="" sets ${bad.join(', ')} (only --custom-properties are allowed)`);
  }
});

if (problems.length) {
  console.error(
    'Inline styling found. Project rule (CLAUDE.md): all styling lives in src/styles/ CSS files; ' +
    'JS may only pass values through --custom-properties.\n' + problems.join('\n'),
  );
  process.exit(2);
}
