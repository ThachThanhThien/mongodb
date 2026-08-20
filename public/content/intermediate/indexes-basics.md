---
id: lesson-11
slug: indexes-basics
title: "Indexes: Making Queries Fast"
level: intermediate
order: 11
duration: 21
tags:
  - indexes
  - performance
  - createindex
  - unique
  - collscan
summary: "Why queries without an index do a slow collection scan, how a single-field index speeds up matching and sorting, the real costs indexes carry (storage and slower writes), how to create, list, and drop indexes, and how a unique index enforces no-duplicates."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Explain what an **index** is and why it turns a **collection scan** into a fast lookup.
- Create, list, and drop indexes with **`createIndex`**, **`getIndexes`**, **`dropIndex`**.
- Weigh an index's **costs** (storage, slower writes) against its read benefit.
- Use a **unique index** to prevent duplicate values.

# Why It Matters

Without indexes, MongoDB answers a query by reading **every document** in the collection — fine for
100 documents, ruinous for 100 million. An index is the single biggest lever you have on read
performance. But indexes aren't free: they use space and slow writes. Knowing when to add one — and
when not to — is core database skill, and everything in the advanced indexing and performance lessons
builds on it.

# Concept Explanation

### What an index is

An **index** is a separate, sorted data structure (a **B-tree**) that maps a field's values to the
documents that contain them — much like the index at the back of a book maps topics to page numbers.
With it, MongoDB can jump straight to matching documents instead of reading the whole collection.

- **Without an index:** a **collection scan** (`COLLSCAN`) — read and check every document.
- **With a useful index:** an **index scan** (`IXSCAN`) — traverse the sorted index to the matches.

Every collection already has one index: the automatic unique index on **`_id`**. You add others for
the fields you query and sort by.

### Creating an index

```javascript
db.users.createIndex({ email: 1 })         // ascending index on email
db.orders.createIndex({ createdAt: -1 })   // descending index on createdAt
```

The `1`/`-1` is the **sort direction**. For a **single-field** index, direction doesn't affect
equality matching (the index can be read either way), but it matters for the direction of a **sort**.
MongoDB auto-names the index (e.g. `email_1`); you can pass `{ name: "..." }` to choose your own.

### What an index speeds up

A single-field index on `f` helps queries that:

- **Match** on `f`: `find({ f: value })`, ranges like `{ f: { $gt: 10 } }`.
- **Sort** by `f`: `sort({ f: 1 })` can read the index in order, avoiding an in-memory sort.

It does **not** help a query that filters on a *different*, unindexed field — that still scans.

### The costs (indexes aren't free)

1. **Storage.** Each index is extra data on disk and in memory.
2. **Slower writes.** Every insert, update that touches an indexed field, and delete must **also
   update every affected index**. More indexes = slower writes.
3. **Maintenance.** Unused indexes are pure cost — they slow writes and take space for no read
   benefit.

The rule of thumb: **index the fields you query and sort by often; don't index everything.** An index
on a field you never filter by is wasted overhead.

### Selectivity

An index helps most when it is **selective** — when matching a value narrows the results to a small
fraction. An index on a boolean `active` field (only two values) barely narrows anything; an index on
`email` (nearly unique) narrows to one. Low-selectivity fields make weak single-field indexes.

### Unique indexes

Add `{ unique: true }` to forbid duplicate values:

```javascript
db.users.createIndex({ email: 1 }, { unique: true })
```

Now inserting a second document with an existing `email` fails with a **duplicate-key error
(E11000)** — the same mechanism that keeps `_id` unique. This is how you enforce "no two users share
an email" at the database level, not just in app code.

### Listing and dropping

```javascript
db.users.getIndexes()                 // list all indexes on the collection
db.users.dropIndex("email_1")         // drop by name
db.users.dropIndex({ email: 1 })      // or by key spec
```

You can't drop the `_id` index — it's mandatory.

# Key Terminology

- **Index** — a sorted B-tree structure mapping field values to documents, for fast lookups.
- **Collection scan (`COLLSCAN`)** — reading every document because no index applies.
- **Index scan (`IXSCAN`)** — traversing an index to the matching documents.
- **Selectivity** — how much matching a value narrows the result set.
- **Unique index** — an index that rejects duplicate values (`{ unique: true }`).
- **`createIndex` / `getIndexes` / `dropIndex`** — create, list, and remove indexes.

# Options and Trade-offs

| Decision | No index | Add an index | How to choose |
| -------- | -------- | ------------ | ------------- |
| Read speed on that field | Slow (scan) | Fast (index scan) | Add one for fields you query/sort often. |
| Write speed | Faster (nothing to maintain) | Slightly slower (index upkeep) | Avoid indexes on fields you never query — pure write cost. |
| Storage | Less | More | Each index is extra disk/memory. |
| Uniqueness | Enforced in app only | Enforced by DB (`unique`) | Use a unique index when duplicates must be impossible. |

# Worked Example

```javascript
use shop
// Suppose 'users' has millions of documents.
db.users.find({ email: "ada@x.com" })      // with no index: a COLLSCAN — slow

db.users.createIndex({ email: 1 }, { unique: true })

db.users.find({ email: "ada@x.com" })      // now an IXSCAN — fast, jumps to the match
db.users.getIndexes()
// [ { key: { _id: 1 }, name: '_id_' }, { key: { email: 1 }, name: 'email_1', unique: true } ]

// The unique index now blocks duplicates:
db.users.insertOne({ email: "ada@x.com" }) // E11000 duplicate key error

// A sort backed by an index avoids an in-memory sort:
db.orders.createIndex({ createdAt: -1 })
db.orders.find().sort({ createdAt: -1 }).limit(10)   // reads the index in order
```

# Real World Analogy

An index is the **index at the back of a textbook**. Without it, finding every mention of "mitosis"
means reading the **entire book** page by page (a collection scan). With it, you flip to the index,
find "mitosis → pages 88, 214", and jump straight there (an index scan). But the index has costs: it
adds **pages to the book** (storage), and every time the author **edits the text** they must also
**update the index** (slower writes). A wise author indexes the terms readers actually look up — not
every word on every page.

# Examples

## Example 1 — Basic: index a frequently-queried field

```javascript
db.products.createIndex({ sku: 1 })
db.products.find({ sku: "A-100" })     // fast lookup by SKU
```

**Why this works:** `sku` is queried by exact value and is highly selective, so an index turns a scan
into a direct lookup.

## Example 2 — Real-world: enforce unique usernames

```javascript
db.users.createIndex({ username: 1 }, { unique: true })
db.users.insertOne({ username: "ada" })
db.users.insertOne({ username: "ada" })   // E11000 — rejected by the unique index
```

**Why this works:** the database itself guarantees uniqueness, so two requests racing to claim the
same username can't both succeed — something app-side checks alone can't guarantee.

## Example 3 — Pitfall: indexing a low-selectivity field

```javascript
db.users.createIndex({ active: 1 })     // active is only true/false
db.users.find({ active: true })         // index barely helps — matches ~half the collection
```

**Why this bites:** an index on a two-valued field adds write and storage cost but barely narrows
results, so it often isn't worth it on its own. (It can still be useful as part of a **compound**
index — covered later.)

# Common Mistakes

- **Assuming queries are fast without indexes.** Unindexed queries scan the whole collection.
- **Indexing everything.** Each index slows writes and uses space; index what you actually query.
- **Indexing low-selectivity fields alone.** A boolean or few-valued field barely narrows results.
- **Forgetting the write cost.** On write-heavy collections, extra indexes measurably slow inserts
  and updates.
- **Enforcing uniqueness only in app code.** Use a **unique index** so the database guarantees it.

# Best Practices

- Index the fields you **filter and sort by frequently**, favoring **selective** fields.
- Use a **unique index** to enforce no-duplicates at the database level.
- **Audit indexes** periodically and drop unused ones (they're pure cost).
- Confirm an index is actually used with **`explain()`** (the performance lesson goes deep).

# Summary

- An **index** is a sorted B-tree that turns a slow **`COLLSCAN`** into a fast **`IXSCAN`**.
- Create with **`createIndex`**; list with **`getIndexes`**; remove with **`dropIndex`**.
- Indexes speed matching and sorting on their field but **cost storage and slow writes** — index
  selectively.
- **Selectivity** matters: index fields whose values narrow results.
- A **unique index** (`{ unique: true }`) enforces no duplicates via the E11000 error.

# Flash Cards

Q: What does a query do when no index supports it, and what does an index change?
A: With no supporting index it performs a collection scan (COLLSCAN), reading every document; a useful index lets it do an index scan (IXSCAN), jumping straight to the matches.

Q: What are the two main costs of adding an index?
A: Extra storage (disk and memory) and slower writes, because every insert/update/delete must also maintain each affected index.

Q: What is selectivity, and why does it matter for indexing?
A: How much matching a value narrows the results; highly selective fields (like email) make strong indexes, while low-selectivity fields (like a boolean) barely help on their own.

Q: How do you prevent two documents from having the same email at the database level?
A: Create a unique index: `db.users.createIndex({ email: 1 }, { unique: true })` — a duplicate then fails with an E11000 error.

Q: Which index exists on every collection automatically, and can you drop it?
A: The unique index on `_id`; it is mandatory and cannot be dropped.

Q: Besides speeding up matches, what else can a single-field index help with?
A: Sorting by that field — MongoDB can read the index in order and avoid an in-memory sort.

# Exercises

### Easy
On a `users` collection, create an ascending index on `email`, list the collection's indexes with
`getIndexes()`, and identify both the index you created and the one that was already there.

### Medium
Create a unique index on a `username` field, then attempt to insert two documents with the same
username. Show the error you get and explain which mechanism produced it. Then drop the index by
name.

### Challenging
You have a write-heavy `events` collection and are tempted to index six different fields "just in
case". Explain the trade-off this creates, describe how you'd decide which one or two indexes are
actually worth it, and name a field whose low selectivity would make a poor single-field index.

# Further Reading

- MongoDB Manual — *Indexes*: <https://www.mongodb.com/docs/manual/indexes/>
- MongoDB Manual — *Single Field Indexes*: <https://www.mongodb.com/docs/manual/core/index-single/>
- MongoDB Manual — *Unique Indexes*: <https://www.mongodb.com/docs/manual/core/index-unique/>
- MongoDB Manual — *`db.collection.createIndex()`*: <https://www.mongodb.com/docs/manual/reference/method/db.collection.createIndex/>
