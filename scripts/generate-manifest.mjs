// Generates public/content/course-manifest.json from each lesson's YAML
// front-matter, so the manifest can never drift from the lessons. Reads every
// <level>/<slug>.md under public/content, extracts id/slug/title/level/order/
// duration/tags/summary, sorts by order, and writes the manifest.
//
// Run with: node scripts/generate-manifest.mjs
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = resolve(root, 'public/content');
const LEVELS = ['beginner', 'intermediate', 'advanced'];

function stripQuotes(s) {
  if (s.length >= 2 && ((s[0] === '"' && s.at(-1) === '"') || (s[0] === "'" && s.at(-1) === "'")))
    return s.slice(1, -1);
  return s;
}

function parseFrontMatter(raw, file) {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!m) throw new Error(`${file}: missing front-matter`);
  const data = {};
  let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    if (/^\s*#/.test(line) || line.trim() === '') continue;
    const li = /^\s*-\s+(.*)$/.exec(line);
    if (li && key) {
      (data[key] ||= []).push(stripQuotes(li[1].trim()));
      continue;
    }
    const kv = /^([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
    if (kv) {
      key = kv[1];
      const v = kv[2].trim();
      data[key] = v === '' ? [] : stripQuotes(v);
    }
  }
  return data;
}

const entries = [];
for (const level of LEVELS) {
  const dir = resolve(contentDir, level);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.md')) continue;
    const raw = readFileSync(resolve(dir, f), 'utf8');
    const d = parseFrontMatter(raw, `${level}/${f}`);
    entries.push({
      id: d.id,
      slug: d.slug,
      title: d.title,
      level: d.level,
      order: Number(d.order),
      duration: Number(d.duration),
      file: `${level}/${f}`,
      summary: d.summary,
      tags: d.tags,
    });
  }
}

entries.sort((a, b) => a.order - b.order);
const out = resolve(contentDir, 'course-manifest.json');
writeFileSync(out, JSON.stringify(entries, null, 2) + '\n');
console.log(`Wrote ${entries.length} entries to course-manifest.json`);
