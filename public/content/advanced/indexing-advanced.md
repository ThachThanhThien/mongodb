---
id: lesson-18
slug: indexing-advanced
title: "Advanced Indexing and Query Planning"
level: advanced
order: 18
duration: 23
tags:
  - compound-index
  - multikey
  - esr
  - text-index
  - covered-query
summary: "Indexes beyond a single field — compound indexes and the prefix rule, ordering their fields with the Equality-Sort-Range (ESR) guideline, multikey indexes over arrays and their limits, specialized index types (text, hashed, TTL, partial), and covered queries answered from the index alone."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Build **compound indexes** and apply the **prefix rule** for which queries they serve.
- Order compound-index fields with the **Equality, Sort, Range (ESR)** guideline.
- Explain **multikey** indexes over arrays and their key limitation.
- Recognize specialized indexes (**text**, **hashed**, **TTL**, **partial**) and **covered queries**.

# Why It Matters

A single-field index helps one field; real queries filter and sort on several. A well-ordered
**compound index** can satisfy a filter *and* a sort in one traversal — or, done wrong, help almost
nothing. The **ESR rule** is the difference between a query that flies and one that quietly scans and
sorts in memory. This lesson turns "I added an index" into "I added the *right* index".

# Concept Explanation

### Compound indexes and the prefix rule

A **compound index** covers multiple fields in a specific order:

```javascript
db.orders.createIndex({ customerId: 1, createdAt: -1 })
```

Field **order matters**. A compound index can serve a query only if the query uses a **prefix** of the
index key — a leading, contiguous subset:

- `{ customerId: X }` → **uses** the index (prefix `customerId`).
- `{ customerId: X, createdAt: ... }` → **uses** it (full key).
- `{ createdAt: ... }` alone → **can't** use this index efficiently (`createdAt` isn't a prefix).

So `{ a: 1, b: 1 }` helps queries on `a` and on `a + b`, but **not** on `b` alone. Put the field
you'll **always** filter on first.

### The ESR rule: order fields Equality → Sort → Range

When a query mixes an equality match, a sort, and a range, order the compound index fields as:

1. **Equality** fields first (exact matches: `status: "paid"`).
2. **Sort** fields next (the `sort()` keys).
3. **Range** fields last (`$gt`, `$lt`, `$in` over many values).

```javascript
// Query: status == "paid", sort by createdAt desc, amount > 100
db.orders.find({ status: "paid", amount: { $gt: 100 } }).sort({ createdAt: -1 })
// Best index (ESR): equality, then sort, then range
db.orders.createIndex({ status: 1, createdAt: -1, amount: 1 })
```

Following ESR lets the index narrow by equality, return rows **already in sort order** (no in-memory
sort), and then apply the range — the most efficient shape.

> **Sort direction** matters in compound indexes for multi-key sorts. An index `{ a: 1, b: -1 }`
> supports `sort({ a: 1, b: -1 })` and its exact reverse, but not `sort({ a: 1, b: 1 })`.

### Multikey indexes (arrays)

An index on an **array** field automatically becomes a **multikey** index — it stores an index entry
for **each element**, so equality/`$elemMatch` on array contents can use it:

```javascript
db.products.createIndex({ tags: 1 })   // multikey: one entry per tag
db.products.find({ tags: "office" })   // uses the multikey index
```

**Key limitation:** a single compound index **cannot include two array fields**, because that would
produce a combinatorial explosion of entries. You can have a compound index with **one** array field
plus scalar fields, but not two arrays.

### Specialized index types

- **Text index** — tokenizes string fields for **`$text`** search (word matching, stemming). A
  collection can have **one** text index (possibly over several fields). Good for basic search;
  dedicated search engines (or Atlas Search) go further.
- **Hashed index** — indexes a hash of the field; used for **hashed sharding** to spread writes
  evenly. It supports equality, not ranges.
- **TTL index** — a special single-field index on a **date** with `expireAfterSeconds`; MongoDB
  **automatically deletes** documents past the expiry. Perfect for sessions, logs, and caches.
- **Partial index** — indexes only documents matching a filter (`partialFilterExpression`), saving
  space when you only query a subset.
- **Sparse index** — indexes only documents that **contain** the field.
- **Wildcard** and **geospatial (2dsphere)** indexes exist for unknown-field and location queries.

### Covered queries

A query is **covered** when **every field it needs — both filter and projection — is in a single
index**, so MongoDB answers it from the **index alone** without fetching documents (no `FETCH`
stage). Covered queries are very fast.

```javascript
db.users.createIndex({ email: 1, name: 1 })
db.users.find({ email: "a@x.com" }, { _id: 0, email: 1, name: 1 })  // covered: no document fetch
```

Note you usually must **exclude `_id`** (`_id: 0`) unless `_id` is part of the index, since `_id`
isn't in the `{ email, name }` index.

### The query planner

MongoDB's **query planner** tries candidate indexes, runs them briefly, picks the **winning plan**,
and **caches** it for similar queries. You inspect its choice with **`explain()`** — the next lesson's
focus. When several indexes could apply, the planner (not you) chooses at runtime; your job is to
provide a good index for the query's shape.

# Key Terminology

- **Compound index** — an index over multiple fields in a defined order.
- **Prefix rule** — a compound index serves queries using a leading subset of its keys.
- **ESR** — order compound fields **Equality, Sort, Range**.
- **Multikey index** — an index over an array field (one entry per element); no two array fields in
  one index.
- **TTL index** — a date index that auto-expires documents after a set time.
- **Covered query** — answered entirely from an index, with no document fetch.

# Options and Trade-offs

| Query shape | Good index | Why |
| ----------- | ---------- | --- |
| Filter `a`, sort `b`, range `c` | `{ a: 1, b: 1, c: 1 }` (ESR) | Narrow, sorted, then ranged — no in-memory sort. |
| Filter on array contents | `{ tags: 1 }` (multikey) | One entry per element. |
| Expire old documents | TTL index on a date | Auto-delete without a cron job. |
| Only index a subset | Partial index | Smaller index, less write cost. |
| Return few fields fast | Index covering filter + projection | Covered query, no fetch. |

# Worked Example

```javascript
use shop
// A dashboard query: paid orders for a customer, newest first, over $10.
db.orders.find({ customerId: 42, status: "paid", amount: { $gt: 10 } })
         .sort({ createdAt: -1 })

// ESR-ordered compound index: equality (customerId, status), sort (createdAt), range (amount)
db.orders.createIndex({ customerId: 1, status: 1, createdAt: -1, amount: 1 })

// A TTL index to auto-remove sessions 1 hour after creation:
db.sessions.createIndex({ createdAt: 1 }, { expireAfterSeconds: 3600 })

// A covered query (all needed fields in the index, _id excluded):
db.orders.createIndex({ customerId: 1, total: 1 })
db.orders.find({ customerId: 42 }, { _id: 0, customerId: 1, total: 1 })  // no FETCH
```

The compound index serves the filter *and* the sort; the TTL index cleans up on its own; the covered
query never touches the documents.

# Real World Analogy

A compound index is a **phone book sorted by (last name, then first name)**. It's great for "find all
**Smiths**" and "find **Smith, John**" (prefixes), but useless for "find everyone named **John**" —
first name isn't the leading sort key (the prefix rule). **ESR** is choosing that sort order wisely:
put the thing you look up **exactly** first (last name), then what you want the results **ordered by**,
then the **range** you'll scan. A **TTL index** is a **self-emptying inbox** that shreds anything
older than an hour. And a **covered query** is finding a phone number **without opening anyone's
file** — the phone book already has everything you asked for.

# Examples

## Example 1 — Basic: prefix rule in action

```javascript
db.people.createIndex({ lastName: 1, firstName: 1 })
db.people.find({ lastName: "Smith" })                         // uses the index (prefix)
db.people.find({ firstName: "John" })                         // does NOT use it efficiently
```

**Why this works:** `lastName` is the index prefix, so a query on it (or on `lastName` + `firstName`)
uses the index; a query on `firstName` alone can't, because it isn't a leading key.

## Example 2 — Real-world: ESR for a filtered, sorted, ranged query

```javascript
db.events.createIndex({ tenantId: 1, ts: -1, level: 1 })
db.events.find({ tenantId: "acme", level: { $in: ["warn", "error"] } }).sort({ ts: -1 })
```

**Why this works:** equality on `tenantId` narrows first, the index is already ordered by `ts` for the
sort, and the `level` range is applied last — the ESR order avoids an in-memory sort.

## Example 3 — Pitfall: a compound index with two array fields

```javascript
db.products.createIndex({ tags: 1, categories: 1 })   // if BOTH are arrays -> error
// "cannot index parallel arrays [categories] [tags]"
```

**Why this bites:** indexing two array fields together would create an entry for every *combination*
of their elements — a blow-up MongoDB forbids. Index one array plus scalars, or use two separate
indexes.

# Common Mistakes

- **Ignoring the prefix rule.** A query on a non-leading field can't use the compound index.
- **Wrong field order (not ESR).** Putting a range before the sort field forces an in-memory sort.
- **Trying to index two array fields together.** Not allowed ("parallel arrays").
- **Assuming any projection is covered.** It's covered only if *all* needed fields (often with
  `_id: 0`) are in the index.
- **Adding many overlapping indexes.** They cost writes and space; design one good compound index per
  query shape.

# Best Practices

- Design a **compound index per query shape**, ordering fields by **ESR**.
- Put the **always-filtered** field first (prefix rule).
- Use **TTL** indexes to expire ephemeral data and **partial** indexes to trim index size.
- Aim for **covered queries** on hot paths; verify with **`explain()`** (next lesson).

# Summary

- **Compound indexes** serve queries that use a **prefix** of their keys; field **order matters**.
- Order fields by **ESR — Equality, Sort, Range** — to filter, sort, and range without an in-memory
  sort.
- **Multikey** indexes cover array contents, but **no two array fields** in one index.
- Specialized indexes: **text** (`$text`), **hashed** (sharding), **TTL** (auto-expire), **partial**
  (subset).
- A **covered query** is answered from the index alone (no document fetch) — usually needs `_id: 0`.

# Flash Cards

Q: What is the prefix rule for compound indexes?
A: A compound index can serve a query only if the query uses a leading, contiguous subset (prefix) of the index's keys — so `{ a: 1, b: 1 }` helps queries on `a` and on `a + b`, but not on `b` alone.

Q: What does the ESR rule say about ordering compound-index fields?
A: Order them Equality first, then Sort fields, then Range fields — so the index narrows by equality, returns rows already in sort order, and applies the range last.

Q: What is a multikey index, and what is its main limitation?
A: An index on an array field that stores one entry per element; a single compound index cannot include two array fields (no "parallel arrays").

Q: What is a covered query?
A: A query where every field needed (filter and projection) is contained in one index, so MongoDB answers it from the index alone without fetching documents — usually requiring `_id: 0`.

Q: What does a TTL index do?
A: It's a date-field index with `expireAfterSeconds` that makes MongoDB automatically delete documents once they pass the expiry — ideal for sessions, logs, and caches.

Q: If you often filter by `firstName` alone, why won't `{ lastName: 1, firstName: 1 }` help?
A: `firstName` isn't a prefix of that index; only `lastName` (or `lastName` + `firstName`) queries can use it, so a `firstName`-only query can't use it efficiently.

# Exercises

### Easy
Create a compound index `{ lastName: 1, firstName: 1 }`. Write one query that uses it via the prefix
rule and one that cannot, and explain why for each.

### Medium
For the query `find({ status: "open", priority: { $gte: 3 } }).sort({ updatedAt: -1 })`, design the
ESR-ordered compound index. Justify the position of each field (which is equality, which is sort,
which is range).

### Challenging
Explain what makes a query "covered", write an index and a projection that make a `find({ userId: X
})` covered, and describe how you would confirm no document fetch happens (hint: which `explain()`
stage should be absent). Note why you likely need `_id: 0`.

# Further Reading

- MongoDB Manual — *Compound Indexes*: <https://www.mongodb.com/docs/manual/core/index-compound/>
- MongoDB Manual — *The ESR (Equality, Sort, Range) Rule*: <https://www.mongodb.com/docs/manual/tutorial/equality-sort-range-guideline/>
- MongoDB Manual — *Multikey Indexes*: <https://www.mongodb.com/docs/manual/core/index-multikey/>
- MongoDB Manual — *TTL Indexes*: <https://www.mongodb.com/docs/manual/core/index-ttl/> · *Covered Queries*: <https://www.mongodb.com/docs/manual/core/query-optimization/#covered-query>
