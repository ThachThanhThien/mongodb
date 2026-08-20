// Content validator for the MongoDB course.
//
// Checks the invariants the app relies on so bad content fails loudly *before*
// a build/deploy instead of rendering broken in the browser:
//   - 24 lessons ↔ 24 quizzes ↔ 24 manifest entries, ordered 1..24, 8/8/8 by level
//   - front-matter is complete and matches the manifest (id/slug/title/level/order/file)
//   - the required H1 sections are all present, in order
//   - exactly 5 tags; at least 5 flash cards; the 3 Example subsections; the 3 Exercise tiers
//   - code fences only use the allowed languages (javascript, json, bash, text)
//   - each quiz matches the per-type schema and its ids line up with the lesson
//
// Run with: node scripts/validate-content.mjs   (exit code 1 on any error)
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = resolve(root, 'public/content');
const quizDir = resolve(root, 'public/quizzes');
const manifestPath = resolve(contentDir, 'course-manifest.json');

const LEVELS = ['beginner', 'intermediate', 'advanced'];
const ALLOWED_FENCES = new Set(['javascript', 'json', 'bash', 'text']);
const REQUIRED_H1 = [
  'Learning Objectives',
  'Why It Matters',
  'Concept Explanation',
  'Key Terminology',
  'Options and Trade-offs',
  'Worked Example',
  'Real World Analogy',
  'Examples',
  'Common Mistakes',
  'Best Practices',
  'Summary',
  'Flash Cards',
  'Exercises',
  'Further Reading',
];
const QUESTION_TYPES = new Set([
  'single-choice',
  'multiple-choice',
  'fill-blank',
  'ordering',
  'match-pair',
]);

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

/** Minimal YAML front-matter parser — enough for this course's simple shape. */
function parseFrontMatter(raw, label) {
  const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!m) {
    err(`${label}: missing YAML front-matter block`);
    return { data: {}, body: raw };
  }
  const data = {};
  let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    if (/^\s*#/.test(line) || line.trim() === '') continue;
    const listItem = /^\s*-\s+(.*)$/.exec(line);
    if (listItem && key) {
      (data[key] ||= []).push(stripQuotes(listItem[1].trim()));
      continue;
    }
    const kv = /^([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
    if (kv) {
      key = kv[1];
      const val = kv[2].trim();
      data[key] = val === '' ? [] : stripQuotes(val);
    }
  }
  return { data, body: raw.slice(m[0].length) };
}

function stripQuotes(s) {
  if (s.length >= 2 && ((s[0] === '"' && s.at(-1) === '"') || (s[0] === "'" && s.at(-1) === "'"))) {
    return s.slice(1, -1);
  }
  return s;
}

/** Split a lesson body into fenced vs. prose, returning fence langs and prose lines. */
function scanBody(body) {
  const h1 = [];
  const fenceLangs = [];
  let inFence = false;
  for (const line of body.split(/\r?\n/)) {
    const fence = /^\s*```(\S*)/.exec(line);
    if (fence) {
      if (!inFence) fenceLangs.push(fence[1] || '');
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = /^#\s+(.*)$/.exec(line);
    if (m) h1.push(m[1].replace(/[#*`]/g, '').trim());
  }
  return { h1, fenceLangs };
}

// ---- Manifest ---------------------------------------------------------------
if (!existsSync(manifestPath)) {
  err('course-manifest.json is missing');
  report();
}
let manifest;
try {
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
} catch (e) {
  err(`course-manifest.json is not valid JSON: ${e.message}`);
  report();
}
if (!Array.isArray(manifest)) {
  err('course-manifest.json must be an array');
  report();
}
if (manifest.length !== 24) err(`manifest has ${manifest.length} entries, expected 24`);

// order must be 1..24 with no gaps/dupes
const orders = manifest.map((m) => m.order).sort((a, b) => a - b);
for (let i = 0; i < 24; i++) {
  if (orders[i] !== i + 1) {
    err(`manifest orders are not exactly 1..24 (got ${JSON.stringify(orders)})`);
    break;
  }
}
// 8/8/8 by level
for (const level of LEVELS) {
  const n = manifest.filter((m) => m.level === level).length;
  if (n !== 8) err(`manifest has ${n} '${level}' lessons, expected 8`);
}

// ---- Per-lesson -------------------------------------------------------------
const seenIds = new Set();
const seenSlugs = new Set();
const foundLessonFiles = new Set();

for (const entry of [...manifest].sort((a, b) => a.order - b.order)) {
  const label = `lesson ${entry.id ?? '?'} (order ${entry.order ?? '?'})`;
  for (const f of ['id', 'slug', 'title', 'level', 'order', 'duration', 'file', 'summary']) {
    if (entry[f] === undefined || entry[f] === '') err(`${label}: manifest missing '${f}'`);
  }
  if (entry.id && !/^lesson-\d{2}$/.test(entry.id)) err(`${label}: id must be 'lesson-NN'`);
  if (entry.id && seenIds.has(entry.id)) err(`${label}: duplicate id`);
  seenIds.add(entry.id);
  if (entry.slug && seenSlugs.has(entry.slug)) err(`${label}: duplicate slug`);
  seenSlugs.add(entry.slug);
  if (!LEVELS.includes(entry.level)) err(`${label}: invalid level '${entry.level}'`);
  if (!Array.isArray(entry.tags) || entry.tags.length !== 5)
    err(`${label}: manifest tags must be exactly 5 (got ${entry.tags?.length})`);

  // id order consistency: lesson-NN's NN must equal order
  if (entry.id && entry.order && Number(entry.id.slice(-2)) !== entry.order)
    err(`${label}: id number (${entry.id}) does not match order (${entry.order})`);

  const filePath = resolve(contentDir, entry.file || '');
  if (!entry.file || !existsSync(filePath)) {
    err(`${label}: lesson file '${entry.file}' not found`);
    continue;
  }
  foundLessonFiles.add(resolve(filePath));
  // file path should be <level>/<slug>.md
  if (entry.file !== `${entry.level}/${entry.slug}.md`)
    err(`${label}: file '${entry.file}' should be '${entry.level}/${entry.slug}.md'`);

  const raw = readFileSync(filePath, 'utf8');
  const { data, body } = parseFrontMatter(raw, label);

  // front-matter ↔ manifest
  for (const f of ['id', 'slug', 'title', 'level']) {
    if (String(data[f]) !== String(entry[f]))
      err(`${label}: front-matter ${f}='${data[f]}' != manifest '${entry[f]}'`);
  }
  if (Number(data.order) !== Number(entry.order))
    err(`${label}: front-matter order=${data.order} != manifest ${entry.order}`);
  if (String(data.summary) !== String(entry.summary))
    err(`${label}: front-matter summary != manifest summary (manifest is generated from it)`);
  if (!Array.isArray(data.tags) || data.tags.length !== 5)
    err(`${label}: front-matter tags must be exactly 5 (got ${data.tags?.length})`);

  // H1 sections present and in order
  const { h1, fenceLangs } = scanBody(body);
  let idx = 0;
  for (const want of REQUIRED_H1) {
    const at = h1.indexOf(want, idx);
    if (at === -1) {
      err(`${label}: missing or out-of-order H1 section '# ${want}'`);
    } else {
      idx = at + 1;
    }
  }

  // Fences
  for (const lang of fenceLangs) {
    if (!ALLOWED_FENCES.has(lang))
      err(`${label}: disallowed code fence language '${lang || '(none)'}'`);
  }

  // Flash cards: count Q:/A: pairs inside the Flash Cards section
  const flashSection = sectionText(body, 'Flash Cards');
  const qCount = (flashSection.match(/^\s*Q:/gim) || []).length;
  const aCount = (flashSection.match(/^\s*A:/gim) || []).length;
  if (qCount < 5) err(`${label}: only ${qCount} flash-card questions (need >= 5)`);
  if (qCount !== aCount) err(`${label}: flash-card Q count (${qCount}) != A count (${aCount})`);

  // Examples subsections (basic / real-world / pitfall) => 3 '## Example'
  const exSection = sectionText(body, 'Examples');
  const exCount = (exSection.match(/^##\s+Example\s+\d/gim) || []).length;
  if (exCount < 3) err(`${label}: Examples has ${exCount} '## Example N' (need 3)`);

  // Exercise tiers
  const exerSection = sectionText(body, 'Exercises');
  for (const tier of ['Easy', 'Medium', 'Challenging']) {
    if (!new RegExp(`^###\\s+${tier}\\b`, 'im').test(exerSection))
      err(`${label}: Exercises missing '### ${tier}'`);
  }

  // Options and Trade-offs should contain a table
  const optSection = sectionText(body, 'Options and Trade-offs');
  if (!/\|.*\|/.test(optSection)) err(`${label}: 'Options and Trade-offs' has no table`);
}

// Every lesson .md on disk must be referenced by the manifest
for (const level of LEVELS) {
  const dir = resolve(contentDir, level);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.md')) continue;
    const p = resolve(dir, f);
    if (!foundLessonFiles.has(p)) err(`orphan lesson file not in manifest: ${level}/${f}`);
  }
}

// ---- Quizzes ----------------------------------------------------------------
const quizFiles = existsSync(quizDir)
  ? readdirSync(quizDir).filter((f) => /^lesson-\d{2}\.json$/.test(f))
  : [];
if (quizFiles.length !== 24) err(`found ${quizFiles.length} quiz files, expected 24`);

for (let i = 1; i <= 24; i++) {
  const id = `lesson-${String(i).padStart(2, '0')}`;
  const p = resolve(quizDir, `${id}.json`);
  if (!existsSync(p)) {
    err(`quiz ${id}.json missing`);
    continue;
  }
  let quiz;
  try {
    quiz = JSON.parse(readFileSync(p, 'utf8'));
  } catch (e) {
    err(`quiz ${id}: invalid JSON: ${e.message}`);
    continue;
  }
  const label = `quiz ${id}`;
  if (quiz.id !== `quiz-${id}`) err(`${label}: id should be 'quiz-${id}' (got '${quiz.id}')`);
  if (quiz.lessonId !== id) err(`${label}: lessonId should be '${id}' (got '${quiz.lessonId}')`);
  if (quiz.passingScore !== 60) err(`${label}: passingScore should be 60 (got ${quiz.passingScore})`);
  if (!Array.isArray(quiz.questions) || quiz.questions.length < 5 || quiz.questions.length > 6)
    err(`${label}: must have 5-6 questions (got ${quiz.questions?.length})`);

  const typesUsed = new Set();
  const qids = new Set();
  for (const q of quiz.questions || []) {
    const ql = `${label} q='${q.id}'`;
    if (!q.id) err(`${ql}: missing question id`);
    if (qids.has(q.id)) err(`${ql}: duplicate question id`);
    qids.add(q.id);
    if (!QUESTION_TYPES.has(q.type)) {
      err(`${ql}: invalid type '${q.type}'`);
      continue;
    }
    typesUsed.add(q.type);
    if (!q.prompt) err(`${ql}: missing prompt`);
    if (!q.explanation) warn(`${ql}: no explanation`);

    switch (q.type) {
      case 'single-choice': {
        assertOptions(q, ql);
        const ids = (q.options || []).map((o) => o.id);
        if (typeof q.answer !== 'string' || !ids.includes(q.answer))
          err(`${ql}: single-choice answer must be one option id`);
        break;
      }
      case 'multiple-choice': {
        assertOptions(q, ql);
        const ids = (q.options || []).map((o) => o.id);
        if (!Array.isArray(q.answer) || q.answer.length < 1)
          err(`${ql}: multiple-choice answer must be a non-empty array`);
        else if (!q.answer.every((a) => ids.includes(a)))
          err(`${ql}: multiple-choice answer ids not all in options`);
        break;
      }
      case 'fill-blank': {
        if (!Array.isArray(q.answer) || q.answer.length < 1 || !q.answer.every((a) => typeof a === 'string'))
          err(`${ql}: fill-blank answer must be a non-empty string array`);
        break;
      }
      case 'ordering': {
        if (!Array.isArray(q.items) || q.items.length < 2) err(`${ql}: ordering needs >= 2 items`);
        const ids = (q.items || []).map((o) => o.id);
        if (!Array.isArray(q.answer) || q.answer.length !== ids.length)
          err(`${ql}: ordering answer length must equal items length`);
        else if ([...q.answer].sort().join() !== [...ids].sort().join())
          err(`${ql}: ordering answer ids must be a permutation of item ids`);
        break;
      }
      case 'match-pair': {
        if (!Array.isArray(q.pairs) || q.pairs.length < 2) err(`${ql}: match-pair needs >= 2 pairs`);
        else if (!q.pairs.every((pr) => pr.left && pr.right))
          err(`${ql}: each match-pair needs left and right`);
        const rights = (q.pairs || []).map((pr) => pr.right);
        if (new Set(rights).size !== rights.length)
          err(`${ql}: match-pair 'right' values must be unique (else grading is ambiguous)`);
        break;
      }
    }
  }
  if (typesUsed.size < 3)
    warn(`${label}: only ${typesUsed.size} distinct question types used`);
}

function assertOptions(q, ql) {
  if (!Array.isArray(q.options) || q.options.length < 2) {
    err(`${ql}: needs >= 2 options`);
    return;
  }
  const ids = q.options.map((o) => o.id);
  if (new Set(ids).size !== ids.length) err(`${ql}: duplicate option ids`);
  if (!q.options.every((o) => o.id && o.text)) err(`${ql}: each option needs id and text`);
}

/** Text of a `# Heading` section up to the next `# ` heading (fences ignored for headings). */
function sectionText(body, heading) {
  const lines = body.split(/\r?\n/);
  let capturing = false;
  let inFence = false;
  const out = [];
  for (const line of lines) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    const isH1 = !inFence && /^#\s+/.test(line);
    if (isH1) {
      const text = line.replace(/^#\s+/, '').replace(/[#*`]/g, '').trim();
      if (text === heading) {
        capturing = true;
        continue;
      } else if (capturing) {
        break;
      }
    }
    if (capturing) out.push(line);
  }
  return out.join('\n');
}

report();

function report() {
  for (const w of warnings) console.log(`  ⚠ ${w}`);
  if (errors.length === 0) {
    console.log(`✓ content valid: 24 lessons, 24 quizzes, manifest consistent${warnings.length ? ` (${warnings.length} warning(s))` : ''}`);
    process.exit(0);
  }
  console.error(`\n✗ ${errors.length} error(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
