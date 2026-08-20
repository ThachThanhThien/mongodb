---
id: lesson-05
slug: inserting-documents
title: "Creating Data: Inserting Documents"
level: beginner
order: 5
duration: 18
tags:
  - insert
  - create
  - insertone
  - insertmany
  - bulk
summary: "The C in CRUD — how to add documents with insertOne and insertMany, what MongoDB returns and how _id is assigned, the difference between ordered and unordered bulk inserts, the duplicate-key error, and why the legacy insert helpers are best avoided."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Insert single and multiple documents with **`insertOne`** and **`insertMany`**.
- Read the **result** of an insert and know where `_id` comes from.
- Choose between **ordered** and **unordered** inserts and predict their behavior on error.
- Recognize the **duplicate-key** error and avoid the deprecated insert helpers.

# Why It Matters

Creating data is the first thing you do with any database. In MongoDB that means inserting
documents. The insert methods are simple, but their *return values* and *error behavior* — what
happens when one document in a batch is bad — are where beginners get surprised. Getting this right
means your writes do exactly what you expect, and your error handling is correct.

# Concept Explanation

### `insertOne` — add one document

```javascript
db.users.insertOne({ name: "Ada", email: "ada@example.com" })
```

It returns an acknowledgment telling you it worked and what `_id` the document got:

```text
{ acknowledged: true, insertedId: ObjectId('66a3...') }
```

Because you didn't supply `_id`, MongoDB generated an **ObjectId** and reports it as `insertedId`.
If you *do* supply your own `_id`, that value is used instead (and must be unique).

### `insertMany` — add several at once

```javascript
db.users.insertMany([
  { name: "Grace", email: "grace@example.com" },
  { name: "Alan",  email: "alan@example.com" }
])
```

Returns the ids of everything inserted:

```text
{ acknowledged: true, insertedIds: { '0': ObjectId('...'), '1': ObjectId('...') } }
```

`insertMany` is far more efficient than calling `insertOne` in a loop, because it sends one batch to
the server instead of many round trips.

### Ordered vs. unordered inserts

By default, `insertMany` is **ordered**: it inserts documents one by one *in order*, and if one
fails, it **stops** and does not attempt the rest. Pass `{ ordered: false }` to make it
**unordered**: MongoDB attempts **all** documents and reports the failures at the end, regardless of
order.

```javascript
db.users.insertMany(
  [ docA, badDoc, docC ],
  { ordered: false }         // try everything; don't stop at badDoc
)
```

- **Ordered (default):** stops at the first error. Documents before the bad one are inserted; the bad
  one and everything after it are not.
- **Unordered:** attempts every document; only the bad ones fail. Often what you want for bulk
  imports where a few bad records shouldn't block the rest.

### What "acknowledged" means

`acknowledged: true` reflects the **write concern** — the level of confirmation you asked for. The
default (`w: 1`) means the primary confirmed the write. You can request stronger guarantees
(`w: "majority"`) or fire-and-forget (`w: 0`, unacknowledged). For now, the default is fine; just
know the acknowledgment is a real confirmation, not a formality. (Durability and write concern get a
full treatment in the transactions and replication lessons.)

### The duplicate-key error

If you insert a document whose `_id` (or any unique-indexed field) collides with an existing one,
MongoDB rejects it with **error code 11000**:

```text
E11000 duplicate key error collection: shop.users index: _id_ dup key: { _id: 1 }
```

This is the `_id` index doing its job — enforcing uniqueness. In an ordered `insertMany`, this stops
the batch; in an unordered one, only that document fails.

### Avoid the legacy helpers

Older tutorials show `db.collection.insert()` (and `save()`). These are **legacy** and deprecated in
`mongosh`. Use the explicit modern methods — `insertOne`, `insertMany` — which have clearer behavior
and return values.

# Key Terminology

- **`insertOne`** — inserts a single document; returns its `insertedId`.
- **`insertMany`** — inserts an array of documents in one batch; returns `insertedIds`.
- **Ordered insert** — the default: stops at the first failing document.
- **Unordered insert** (`{ ordered: false }`) — attempts every document, reporting failures at the
  end.
- **Write concern** — the level of acknowledgment requested for a write (`w: 1` by default).
- **Duplicate-key error (E11000)** — raised when a unique index (like `_id`) would be violated.

# Options and Trade-offs

| Decision | Option A | Option B | How to choose |
| -------- | -------- | -------- | ------------- |
| One vs. many | `insertOne` per document | `insertMany` in a batch | Batch with `insertMany` for many documents — far fewer round trips. |
| Error behavior | Ordered (stop at first error) | Unordered (`ordered:false`, try all) | Bulk imports where a few bad rows shouldn't block the rest → unordered. |
| `_id` | Let MongoDB generate an ObjectId | Supply your own unique `_id` | Generate unless you have a natural, unique, query-friendly key. |
| Method choice | Modern `insertOne`/`insertMany` | Legacy `insert()`/`save()` | Always use the modern methods; the legacy ones are deprecated. |

# Worked Example

Insert a few products, inspect the result, then trigger and handle a duplicate:

```javascript
use shop
db.products.insertOne({ _id: 1, name: "Mug", price: 9.99 })
// -> { acknowledged: true, insertedId: 1 }

db.products.insertMany([
  { _id: 2, name: "Pen",  price: 1.50 },
  { _id: 3, name: "Pad",  price: 3.25 }
])
// -> insertedIds: { '0': 2, '1': 3 }

// Now cause a duplicate _id in an ORDERED batch:
db.products.insertMany([
  { _id: 4, name: "Cup" },
  { _id: 2, name: "Oops" },   // _id 2 already exists -> fails here
  { _id: 5, name: "Box" }     // never attempted (ordered stops)
])
```

After this, `_id: 4` **was** inserted, but `_id: 5` was **not**, because the ordered batch stopped at
the duplicate. Re-running with `{ ordered: false }` would have inserted `4` and `5` and only failed
`2`.

# Real World Analogy

Inserting documents is like **posting letters**. `insertOne` drops a single letter in the box and
you get a receipt (the `insertedId`). `insertMany` hands the clerk a **stack** of letters at once —
much faster than queuing up once per letter. An **ordered** batch is a picky clerk who processes the
stack top-to-bottom and **stops** the instant one letter has a bad address. An **unordered** clerk
tries to send **every** letter and hands you back just the ones that couldn't go. The **duplicate-key
error** is the post office refusing a second letter with an address that's already registered as
unique.

# Examples

## Example 1 — Basic: insert and read back

```javascript
db.tasks.insertOne({ title: "Learn inserts", done: false })
db.tasks.find()
```

**Why this works:** `insertOne` stores the document (assigning an ObjectId `_id`), and `find()`
immediately returns it — the write is acknowledged before the call completes.

## Example 2 — Real-world: importing many records, tolerating a few bad ones

```javascript
db.contacts.insertMany(importedContacts, { ordered: false })
```

If a handful of imported contacts have duplicate emails (with a unique index) or missing required
fields, the good ones still get inserted and MongoDB reports only the failures.

**Why this works:** unordered inserts maximize how much of a messy batch succeeds, which is usually
what you want for imports.

## Example 3 — Pitfall: a loop of `insertOne`

```javascript
for (const doc of tenThousandDocs) {
  db.orders.insertOne(doc)      // one network round trip EACH — slow
}
```

**Why this bites:** this makes 10,000 separate round trips to the server. `db.orders.insertMany(
tenThousandDocs)` (optionally in chunks) does it in far fewer, and is dramatically faster.

# Common Mistakes

- **Looping `insertOne` for bulk data.** Use `insertMany` (in batches) to cut round trips.
- **Expecting an ordered batch to insert everything.** By default it stops at the first error — use
  `{ ordered: false }` to attempt all.
- **Ignoring the return value.** `insertedId`/`insertedIds` tell you exactly what was created.
- **Using `insert()`/`save()`.** They're deprecated; use `insertOne`/`insertMany`.
- **Reusing an existing `_id`.** That triggers a duplicate-key error (E11000).

# Best Practices

- Prefer **`insertMany`** for multiple documents; batch very large imports into chunks.
- Choose **`{ ordered: false }`** when partial success is acceptable and you don't want one bad
  record to block the rest.
- Let MongoDB **generate `_id`** unless you have a natural unique key.
- **Check the result** (`insertedId`/`insertedIds`) and handle **E11000** where duplicates are
  possible.

# Summary

- **`insertOne`** adds one document; **`insertMany`** adds a batch efficiently.
- MongoDB assigns an **ObjectId** `_id` when you don't supply one, and returns it in the result.
- `insertMany` is **ordered** by default (stops at first error); **`{ ordered: false }`** attempts
  all documents.
- A **duplicate `_id`** (or unique field) raises **E11000**.
- Use the **modern** methods; avoid the deprecated `insert()`/`save()`.

# Flash Cards

Q: What does `insertOne` return, and where does the `_id` come from?
A: An acknowledgment with `insertedId`. If you didn't supply `_id`, MongoDB generated an ObjectId and reports it as `insertedId`.

Q: What is the difference between an ordered and an unordered `insertMany`?
A: Ordered (the default) inserts in order and stops at the first failing document; unordered (`{ ordered: false }`) attempts every document and reports the failures at the end.

Q: Why is `insertMany` better than a loop of `insertOne` for many documents?
A: It sends one batch instead of one network round trip per document, so it is far more efficient.

Q: What causes an E11000 duplicate-key error?
A: Inserting a document whose `_id` (or any unique-indexed field) collides with an existing document — the unique index rejects it.

Q: Which insert methods are deprecated, and what should you use instead?
A: The legacy `insert()` and `save()` are deprecated; use `insertOne` and `insertMany`.

Q: In an ordered `insertMany([a, bad, c])`, which documents get inserted if `bad` fails?
A: `a` is inserted; `bad` fails and stops the batch, so `c` is never attempted.

# Exercises

### Easy
Insert one document with `insertOne` and three with `insertMany`. From the return values, list every
`_id` that was created. Which ones did MongoDB generate for you?

### Medium
Create an array of five documents where the third has an `_id` that duplicates the first. Insert it
once with the default (ordered) behavior and once with `{ ordered: false }`. Compare which documents
end up in the collection each time, and explain the difference.

### Challenging
You must import 50,000 records from a file where a small, unknown fraction are malformed. Describe an
insertion strategy (method, ordering, batching, and how you'd collect the failures) that inserts as
many good records as possible without one bad record aborting the whole import.

# Further Reading

- MongoDB Manual — *Insert Documents*: <https://www.mongodb.com/docs/manual/tutorial/insert-documents/>
- MongoDB Manual — *`db.collection.insertOne()`*: <https://www.mongodb.com/docs/manual/reference/method/db.collection.insertOne/>
- MongoDB Manual — *`db.collection.insertMany()`*: <https://www.mongodb.com/docs/manual/reference/method/db.collection.insertMany/>
- MongoDB Manual — *Write Concern*: <https://www.mongodb.com/docs/manual/reference/write-concern/>
