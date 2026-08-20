# MongoDB Course — Authoring Prompt & No-Hallucination Contract

This file is the contract for writing and maintaining the **MongoDB** course in this repo. Every
lesson and quiz must obey it. The goal: a beginner-friendly, **source-verified** course on MongoDB —
the document model, CRUD, querying, indexing, data modeling, the aggregation pipeline, and
production topics (transactions, replication, sharding, security) — with **zero invented facts**.

## Audience & voice

- **Suitable for everyone.** Assume the reader is new to MongoDB and may be new to databases.
  Define every term the first time it appears (document, collection, BSON, index, replica set,
  shard…). Prefer short sentences and concrete examples.
- Explain the *why*, not just the *how*. Use **one plain-language analogy per lesson**.
- Be honest about limits and trade-offs. NoSQL marketing is full of overclaims — never write that
  MongoDB is "schemaless so you don't design", "always faster than SQL", "web-scale", or that it
  "has no transactions" (outdated) or "is not ACID" (imprecise). Qualify claims and name the
  assumptions.
- Keep code **minimal and runnable** in `mongosh` (the MongoDB Shell). Prefer small, self-contained
  snippets that a reader can paste. Show shell output as `text` when it aids understanding. When a
  result depends on server state (e.g. an auto-generated `ObjectId` or the current date), say so
  rather than pretending the exact value is reproducible.

## Currency & honesty (verified against the MongoDB Manual, 2026)

- MongoDB evolves across major versions. Do **not** hard-code "the latest version is X.Y", exact
  benchmark timings, or "fastest/best" claims as fixed facts. Say "as of writing" and link the
  current docs. When you state when a feature arrived, tie it to the documented version and phrase
  it as history, e.g. "multi-document transactions were introduced for replica sets in **4.0** and
  for sharded clusters in **4.2**". Do not invent version numbers.
- The **maximum BSON document size is 16 MB** (documented, stable). The **default nested-depth
  limit is 100 levels**. State such limits only when you are citing the Manual; do not invent
  others.
- `mongosh` is the current shell; the legacy `mongo` shell is deprecated/removed. `db.collection
  .remove()`, `insert()`, `update()`, and `save()` are legacy — prefer `insertOne/insertMany`,
  `updateOne/updateMany/replaceOne`, and `deleteOne/deleteMany`.

## Authoritative sources (cite these; do not invent)

- **MongoDB Manual (home)** — https://www.mongodb.com/docs/manual/
- **CRUD Operations** — https://www.mongodb.com/docs/manual/crud/
- **Query & Projection Operators** — https://www.mongodb.com/docs/manual/reference/operator/query/
- **Update Operators** — https://www.mongodb.com/docs/manual/reference/operator/update/
- **Indexes** — https://www.mongodb.com/docs/manual/indexes/
- **Data Modeling** — https://www.mongodb.com/docs/manual/data-modeling/
- **Aggregation Pipeline** — https://www.mongodb.com/docs/manual/aggregation/ and the
  **stage reference** — https://www.mongodb.com/docs/manual/reference/operator/aggregation-pipeline/
- **Schema Validation** — https://www.mongodb.com/docs/manual/core/schema-validation/
- **Transactions** — https://www.mongodb.com/docs/manual/core/transactions/
- **Replication** — https://www.mongodb.com/docs/manual/replication/
- **Sharding** — https://www.mongodb.com/docs/manual/sharding/
- **Security checklist** — https://www.mongodb.com/docs/manual/administration/security-checklist/
- **explain results** — https://www.mongodb.com/docs/manual/reference/explain-results/
- **BSON types** — https://www.mongodb.com/docs/manual/reference/bson-types/ · **BSON spec** —
  https://bsonspec.org/
- **mongosh** — https://www.mongodb.com/docs/mongodb-shell/ · **Node.js driver** —
  https://www.mongodb.com/docs/drivers/node/current/
- **MongoDB: The Definitive Guide, 3rd Edition** — Bradshaw, Brazil & Chodorow (O'Reilly, 2019) —
  the canonical book.

If a claim isn't backed by one of these (or another primary source), don't write it. If unsure,
qualify it or leave it out.

## High-risk facts to get right (anti-hallucination checklist)

These are the classic places MongoDB material goes wrong. Getting them right is the point of the
course.

1. **BSON, not JSON.** MongoDB stores **BSON** (Binary JSON), a binary format that adds types JSON
   lacks: `ObjectId`, `Date`, `Decimal128`, `Binary`, `Int32`/`Int64`, `Timestamp`, and more.
   `mongosh` shows documents as **Extended JSON**. Do not say "MongoDB stores JSON".
2. **`_id`.** Every document has a unique, required, immutable `_id` field. If you don't supply one,
   the driver/server generates an **ObjectId**. An **ObjectId is 12 bytes**: a 4-byte Unix
   **timestamp** (seconds), a 5-byte random value, and a 3-byte incrementing counter. It is **not**
   a random UUID and (in the current spec) does **not** encode a MAC address or process id — that
   was the *pre-3.4* layout; don't state the old layout as current. `_id` is automatically indexed.
3. **Document size & shape.** Max BSON document size is **16 MB**. Prefer this to any invented
   limit. Avoid **unbounded arrays** that grow without limit inside a document.
4. **Atomicity.** A write to a **single document** is atomic, **including** its embedded
   documents/arrays. Atomic operations across **multiple documents** require a **multi-document
   transaction** (replica sets since 4.0, sharded clusters since 4.2). Never claim "MongoDB has no
   transactions" or "everything is ACID by default".
5. **Consistency.** By default reads and writes go to the **primary**, giving read-your-own-writes
   there. **Read concern**, **write concern**, and **read preference** tune consistency and
   durability. Secondaries can serve **eventually consistent** reads. Don't claim "always strongly
   consistent" or "always eventually consistent" — it depends on these settings.
6. **Write concern & durability.** `w: 1` (default) = acknowledged by the primary; `w: "majority"`
   = acknowledged by a majority of replica-set members (durable across failover); `w: 0` =
   unacknowledged ("fire and forget"). Journaling protects against crash on a single node. Don't
   describe every write as automatically durable.
7. **Query syntax.** Operators are `$`-prefixed and go **inside** the field's value document:
   `find({ age: { $gt: 18 } })`. Equality is implicit: `find({ status: "active" })`. It is **not**
   SQL. Queries are **type- and case-sensitive** by default (`"5"` ≠ `5`); use **collation** for
   case-insensitive matching.
8. **Update operators vs. replacement.** With `updateOne`/`updateMany`, you must use update
   operators (`$set`, `$inc`, `$push`, …). Passing a **plain document without operators** to
   `replaceOne` **replaces the whole document** (a classic footgun that silently drops fields).
   `$set` creates a field if it doesn't exist.
9. **Indexes aren't free.** Without a supporting index, a query does a **collection scan**
   (`COLLSCAN`). Indexes speed matching reads but **cost storage** and **slow writes** (each write
   updates every affected index). The **`_id` index always exists**. **Compound index field order
   matters** — follow the **ESR rule** (Equality, then Sort, then Range). **Multikey indexes**
   index each element of an array. A query can use an index only if it includes a **prefix** of the
   compound key.
10. **`explain()`.** Use `explain("executionStats")` to see whether a query used an index. Key
    stages: `IXSCAN` (index scan, good), `COLLSCAN` (collection scan), `FETCH`, `SORT` (an
    in-memory sort that can be avoided with an index). A **covered query** is answered from the
    index alone (no `FETCH`).
11. **Aggregation pipeline.** Documents flow through **ordered stages**; each stage transforms the
    stream. `$match` and `$sort` **early** can use indexes; putting `$match` first reduces work.
    `$group` accumulates, `$project`/`$set` reshape, `$lookup` is a **left outer join**, `$unwind`
    expands an array into one document per element. Order changes both results and performance.
12. **Embedding vs. referencing.** There is **no single right answer** — it depends on how data is
    **accessed together**, the **cardinality** of the relationship, whether the embedded data
    **grows unbounded**, and how often it changes. "Data that is accessed together should be stored
    together." Referencing (storing an `_id`) plus `$lookup` handles large/independent or
    many-to-many data. Don't present embedding as always better.
13. **Schema flexibility ≠ no design.** Collections don't enforce a schema by default, but you
    **can** enforce one with **`$jsonSchema` validation**. Flexible schemas still need **modeling**;
    "schemaless" is not a feature you lean on to skip design.
14. **Replication.** A **replica set** has one **primary** and one or more **secondaries** that copy
    the primary's **oplog**. On primary failure, an **election** promotes a secondary; elections
    need a **majority** of voting members, so use an **odd** number of voters. **Arbiters** vote but
    hold **no data** (and can't help durability). Reads default to the primary.
15. **Sharding.** Sharding partitions a collection across shards by a **shard key** to scale
    horizontally. A **poor shard key** causes hotspots and unbalanced/jumbo chunks. **Hashed**
    sharding spreads writes; **ranged** sharding helps range queries. Choosing the shard key is the
    most important sharding decision; historically hard to change, though later versions allow
    **refining/resharding** — cite the docs rather than claiming it's trivial. A sharded cluster
    also needs **config servers** and `mongos` routers.
16. **NoSQL myths.** MongoDB is a **document database**, one kind of NoSQL. It is **not** universally
    faster than relational databases, it does **not** forbid relationships (you model them by
    embedding or referencing), and it is **not** "schemaless in practice". Avoid "best/fastest/
    web-scale".

## Lesson structure (match the shell + the other courses)

Front-matter (YAML): `id` (`lesson-NN`), `slug`, `title`, `level` (`beginner|intermediate|advanced`),
`order` (1–24), `duration` (minutes), `tags` (**exactly 5**), `summary` (**one sentence** — used to
generate the manifest). Then these H1 sections, in order:

`Learning Objectives` · `Why It Matters` · `Concept Explanation` (use `###` subsections) ·
`Key Terminology` · `Options and Trade-offs` (a table) · `Worked Example` · `Real World Analogy` ·
`Examples` (`## Example 1/2/3`: basic, real-world, pitfall) · `Common Mistakes` · `Best Practices` ·
`Summary` · `Flash Cards` (≥5 `Q:`/`A:` pairs; put **6**) · `Exercises` (`### Easy/Medium/
Challenging`) · `Further Reading` (links to the sources above).

## Code fences (only these languages — enforced by the validator)

`javascript` (the **primary** language — `mongosh` shell commands, queries, aggregations, and driver
snippets, which are all JavaScript), `json` (documents, Extended JSON, config, and small data
snippets), `bash` (installation, running `mongod`/`mongosh`, `mongosh --eval`, CLI tools), `text`
(shell output, `explain()` plans, ASCII diagrams, data tables). **No other fence languages** — in
particular, no `sql`, `python`, or `yaml`.

## Curriculum (24 lessons, 8/8/8)

Beginner: 01 what-is-mongodb · 02 documents-and-bson · 03 installation-and-mongosh · 04
databases-and-collections · 05 inserting-documents · 06 querying-documents · 07 updating-documents ·
08 deleting-documents.

Intermediate: 09 query-operators · 10 sorting-projection-cursors · 11 indexes-basics · 12
data-modeling · 13 schema-validation · 14 aggregation-basics · 15 aggregation-stages · 16
update-operators-arrays.

Advanced: 17 aggregation-advanced · 18 indexing-advanced · 19 transactions · 20 replication · 21
sharding · 22 performance-tuning · 23 security-and-deployment · 24 capstone-blog-platform.

## Quizzes

One per lesson: `public/quizzes/lesson-NN.json`, `id` `quiz-lesson-NN`, `lessonId` `lesson-NN`,
`passingScore` 60, **5–6 questions** spanning the five types (`single-choice`, `multiple-choice`,
`fill-blank`, `ordering`, `match-pair`). Every answer must be traceable to the lesson text; add an
`explanation` to each. Keep `fill-blank` answers short and provide case/synonym variants (e.g.
`["ObjectId", "objectid"]`). Use the quiz to reinforce the anti-hallucination points above
(especially BSON vs. JSON, `_id`/ObjectId, update operators vs. replacement, the ESR index rule,
single- vs. multi-document atomicity, and embedding vs. referencing).

### Quiz JSON shapes (per type)

- `single-choice`: `options: [{id,text}]`, `answer: "<optionId>"`.
- `multiple-choice`: `options: [{id,text}]`, `answer: ["<id>", …]` (all correct ids).
- `fill-blank`: `answer: ["accepted", "variants"]` (compared case-insensitively after trim).
- `ordering`: `items: [{id,text}]`, `answer: ["<id>", …]` (correct order).
- `match-pair`: `pairs: [{left,right}]` (no `answer` field; the pairing itself is the key).
