# MongoDB Learning Portal

A **frontend-only** MongoDB course: read Markdown lessons, take quizzes, and track
your progress — all in the browser. No sign-up, no backend.

## What this is

The portal shell is built with React 19, Vite, TypeScript, React Router, Tailwind CSS v4,
`marked`, and PrismJS. It renders a **24-lesson curriculum** that takes you from "what is MongoDB?"
through the document model — documents and BSON, the `mongosh` shell, databases and collections —
and on to full CRUD, query operators, indexes, data modeling (embedding vs. referencing), schema
validation, and the aggregation pipeline, then to production topics: advanced aggregation and joins,
compound indexing and query planning, multi-document transactions, replication, sharding,
performance tuning with `explain()`, security and deployment, and a data-modeling capstone. Every
lesson is written in plain, welcoming English and verified against primary sources (see **Sources**
below).

Progress, bookmarks, and quiz scores live in `localStorage` under `mongodb-learning-*` keys, so
nothing leaves your machine.

## Run it locally

```bash
npm install
npm run dev      # start the dev server
npm run build    # type-check + production build into dist/
npm run preview  # serve the production build
```

## How the content works

The app is **data-driven** — adding a lesson needs no code changes:

1. Write the lesson Markdown in `public/content/<level>/<slug>.md` with YAML front-matter
   (including a `summary`).
2. Add a quiz at `public/quizzes/lesson-NN.json`.
3. Regenerate `public/content/course-manifest.json` from the front-matter (the manifest is
   generated, so it can't drift).

> **Code fences** must declare one of the highlighted languages: `javascript` (the primary
> language — the `mongosh` shell and the drivers), `json` (documents, Extended JSON, config),
> `bash` (installing and running `mongod`/`mongosh`), or `text` (shell output, diagrams,
> `explain()` plans); see `src/core/prism.ts`.

## Curriculum

**Beginner — the document model & CRUD:** what is MongoDB? · documents & BSON · installation &
mongosh · databases & collections · inserting documents · querying with find() · updating
documents · deleting documents.

**Intermediate — querying & modeling for real apps:** query operators · projection, sorting &
cursors · indexes · data modeling (embedding vs. referencing) · schema validation · aggregation
basics · core aggregation stages · update operators & arrays.

**Advanced — production MongoDB:** advanced aggregation ($lookup/$unwind/$facet) · advanced
indexing & query planning · transactions · replication · sharding · performance tuning · security
& deployment · capstone (blog-platform data model).

## Accuracy: no hallucination

Every definition, default, and claim is verified against primary sources. The per-lesson authoring
contract lives in `prompts/mongodb-authoring-prompt.md`.

**Sources:**

- **MongoDB Manual** — <https://www.mongodb.com/docs/manual/> — the primary reference for the
  document model, CRUD, indexes, aggregation, replication, and sharding.
- **mongosh** — <https://www.mongodb.com/docs/mongodb-shell/> · **Node.js driver** —
  <https://www.mongodb.com/docs/drivers/node/current/>.
- **Data Modeling** — <https://www.mongodb.com/docs/manual/data-modeling/> · **Aggregation** —
  <https://www.mongodb.com/docs/manual/aggregation/>.
- **BSON specification** — <https://bsonspec.org/> and **BSON types** —
  <https://www.mongodb.com/docs/manual/reference/bson-types/>.
- **MongoDB: The Definitive Guide, 3rd Edition** (Bradshaw, Brazil & Chodorow, O'Reilly) — the
  canonical book.

## Deploying

Pushing to `main` triggers `.github/workflows/deploy.yml`, which builds with
`BASE_PATH=/<repo>/` and publishes `dist/` to GitHub Pages.

---

React 19 · Vite · TypeScript · React Router · Tailwind CSS v4 · marked · PrismJS ·
localStorage.
