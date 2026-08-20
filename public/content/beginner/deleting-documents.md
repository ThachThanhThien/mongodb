---
id: lesson-08
slug: deleting-documents
title: "Deleting Documents and CRUD Recap"
level: beginner
order: 8
duration: 17
tags:
  - delete
  - deleteone
  - deletemany
  - crud
  - drop
summary: "The D in CRUD — removing documents with deleteOne and deleteMany, clearing a whole collection with drop() versus deleteMany({}), the idea of soft deletes, and a consolidating recap of the full create-read-update-delete cycle you've now learned."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Remove documents with **`deleteOne`** and **`deleteMany`** and read the result.
- Choose between **`deleteMany({})`** and **`drop()`** to clear a collection.
- Explain the **soft-delete** pattern and when to prefer it over a hard delete.
- Recall the complete **CRUD** cycle and the method for each operation.

# Why It Matters

Deletion is the most irreversible operation in a database — there's no undo. Knowing exactly which
method removes *one* document versus *many*, and the difference between emptying a collection and
dropping it, is what stands between routine cleanup and accidental data loss. This lesson also ties
together everything from the beginner tier into one mental model: CRUD.

# Concept Explanation

### `deleteOne` and `deleteMany`

```javascript
db.users.deleteOne({ _id: 5 })                 // remove the first match
db.users.deleteMany({ active: false })         // remove ALL matches
```

- **`deleteOne(filter)`** removes **the first** document that matches.
- **`deleteMany(filter)`** removes **every** document that matches.

Both return a count:

```text
{ acknowledged: true, deletedCount: 3 }
```

A `deletedCount` of 0 means nothing matched — the same type/case-mismatch caution as `find` and
`update` applies.

### The most dangerous filter: `{}`

An **empty filter matches everything**. So:

```javascript
db.users.deleteMany({})     // deletes EVERY document in 'users' (keeps the collection + indexes)
```

This is occasionally what you want (empty a collection but keep its indexes and options), but it's a
foot-cannon if you meant to pass a real filter. Double-check any `deleteMany` before running it.

### `deleteMany({})` vs. `drop()`

Two ways to "clear" a collection, with different meanings:

- **`db.users.deleteMany({})`** removes all documents but **keeps the collection**, its **indexes**,
  and any options (like validation). It does the work document by document.
- **`db.users.drop()`** removes the **entire collection** — documents *and* indexes *and* options —
  in one metadata operation. It's much faster for wiping everything, but you lose the indexes and
  will recreate them (and any validation) if you use the collection again.

Choose `deleteMany({})` to *empty* a collection you'll keep using as-is; choose `drop()` to *remove*
it entirely.

### Delete and return: `findOneAndDelete`

When you want the deleted document back (e.g. to log it or move it), use:

```javascript
const removed = db.queue.findOneAndDelete({ status: "ready" })
```

It atomically removes one matching document and returns it.

### Soft deletes

Sometimes you don't want to truly erase data — you want to *hide* it but keep it for audit, undo, or
history. That's a **soft delete**: instead of removing the document, you flag it.

```javascript
db.users.updateOne({ _id: 5 }, { $set: { deleted: true, deletedAt: new Date() } })
// then exclude soft-deleted docs in reads:
db.users.find({ deleted: { $ne: true } })
```

- **Hard delete** — the document is gone; storage is reclaimed; it can't be recovered.
- **Soft delete** — the document stays but is marked; you filter it out in queries.

Soft deletes cost storage and require every read to exclude them, but they enable undo and audit
trails. Pick based on whether the data must be recoverable.

### The legacy `remove()`

Old material uses `db.collection.remove(filter)`. It's **deprecated** in `mongosh`. Use `deleteOne`
or `deleteMany`, whose one-vs-many behavior is explicit.

### CRUD, all together

You've now covered the full cycle. Here it is on one page:

| Operation | Method(s) | Example |
| --------- | --------- | ------- |
| **Create** | `insertOne`, `insertMany` | `db.c.insertOne({ x: 1 })` |
| **Read** | `find`, `findOne` | `db.c.find({ x: 1 })` |
| **Update** | `updateOne`, `updateMany`, `replaceOne` | `db.c.updateOne({ x: 1 }, { $set: { y: 2 } })` |
| **Delete** | `deleteOne`, `deleteMany` | `db.c.deleteMany({ x: 1 })` |

Every one takes a **filter** (except plain inserts), and the "one vs. many" split is consistent
across read, update, and delete.

# Key Terminology

- **`deleteOne` / `deleteMany`** — remove the first / all matching documents.
- **`deletedCount`** — how many documents a delete removed.
- **`drop()`** — remove an entire collection (documents, indexes, options).
- **Soft delete** — mark a document as deleted (a flag) instead of removing it.
- **Hard delete** — permanently remove a document.
- **CRUD** — Create, Read, Update, Delete — the four basic data operations.

# Options and Trade-offs

| Decision | Option A | Option B | How to choose |
| -------- | -------- | -------- | ------------- |
| One vs. many | `deleteOne` | `deleteMany` | `deleteOne` for a single known record; `deleteMany` to remove all matches. |
| Empty a collection | `deleteMany({})` | `drop()` | Keep indexes/options → `deleteMany({})`; remove everything incl. indexes → `drop()`. |
| Recoverability | Hard delete | Soft delete (flag) | Must be recoverable/auditable → soft delete; truly disposable → hard delete. |
| Need the removed doc | `deleteOne` | `findOneAndDelete` | Use `findOneAndDelete` when you want the deleted document returned. |

# Worked Example

```javascript
use shop
db.customers.insertMany([
  { _id: 1, name: "Ada",  active: true },
  { _id: 2, name: "Alan", active: false },
  { _id: 3, name: "Grace",active: false }
])

db.customers.deleteOne({ _id: 2 })         // -> { deletedCount: 1 }
db.customers.deleteMany({ active: false }) // -> { deletedCount: 1 } (only Grace left as inactive)
db.customers.countDocuments()              // 1 (Ada remains)

// Empty it but keep the collection and its indexes:
db.customers.deleteMany({})                // -> { deletedCount: 1 }; collection still exists

// Or remove the collection entirely:
db.customers.drop()                        // collection and its indexes are gone
```

# Real World Analogy

Deleting is like **clearing out a filing cabinet**. `deleteOne` pulls **one folder**; `deleteMany`
pulls **every folder matching a description**. `deleteMany({})` empties the cabinet but leaves the
**empty cabinet and its labeled dividers** (indexes) in place; `drop()` hauls **the whole cabinet
away**, dividers and all. A **soft delete** is subtler: instead of shredding a folder, you stamp it
"CANCELLED" and move it to the back — it's out of the way, but you can still find it if someone asks.
And there's no shredder-reversal: once a hard delete is done, the paper is gone.

# Examples

## Example 1 — Basic: remove one, remove many

```javascript
db.tasks.deleteOne({ _id: 10 })            // one specific task
db.tasks.deleteMany({ done: true })        // every completed task
```

**Why this works:** `deleteOne` targets a single known document; `deleteMany` clears out an entire
category in one call, reporting how many it removed.

## Example 2 — Real-world: soft-deleting a user account

```javascript
db.users.updateOne(
  { _id: 42 },
  { $set: { status: "deactivated", deactivatedAt: new Date() } }
)
db.users.find({ status: { $ne: "deactivated" } })   // active users only
```

**Why this works:** the account is hidden from normal reads but preserved for audit and possible
reactivation — a hard delete would throw that history away.

## Example 3 — Pitfall: `deleteMany({})` instead of a real filter

```javascript
// Intent: delete test users only.
db.users.deleteMany({})    // OOPS: empty filter deletes EVERY user
```

**Why this bites:** `{}` matches all documents, so this wipes the collection. The intended command
was something like `db.users.deleteMany({ isTest: true })`. Always verify the filter — a delete has
no undo.

# Common Mistakes

- **Passing `{}` by accident.** An empty filter deletes everything — check before you run.
- **Using `drop()` when you meant `deleteMany({})`.** `drop()` also removes indexes and options.
- **Relying on `remove()`.** It's deprecated; use `deleteOne`/`deleteMany`.
- **Assuming deletes are recoverable.** Hard deletes are permanent — use soft deletes when you need
  undo.
- **Ignoring `deletedCount: 0`.** It means the filter matched nothing (often a type/case mismatch).

# Best Practices

- **Preview with `find`** before you delete — run the same filter in `find`/`countDocuments` first.
- Use **`deleteMany({})`** to empty a reused collection; **`drop()`** to remove it entirely.
- Consider **soft deletes** for anything that might need audit or undo.
- Treat every delete as **irreversible** and double-check the filter.

# Summary

- **`deleteOne`** removes one match; **`deleteMany`** removes all matches; both report
  `deletedCount`.
- An **empty filter `{}`** matches everything — dangerous with `deleteMany`.
- **`deleteMany({})`** empties a collection but keeps indexes/options; **`drop()`** removes the whole
  collection.
- **Soft deletes** flag instead of erase, enabling audit and undo; **hard deletes** are permanent.
- You've now completed **CRUD**: create, read, update, delete.

# Flash Cards

Q: What is the difference between `deleteOne` and `deleteMany`?
A: `deleteOne` removes only the first document matching the filter; `deleteMany` removes every document that matches.

Q: What does `db.users.deleteMany({})` do?
A: It deletes every document in the collection (the empty filter matches all) but keeps the collection, its indexes, and its options.

Q: How does `drop()` differ from `deleteMany({})`?
A: `drop()` removes the entire collection — documents, indexes, and options — as one fast metadata operation, whereas `deleteMany({})` only removes documents and keeps the collection and its indexes.

Q: What is a soft delete and why use one?
A: Marking a document as deleted (e.g. a `deleted: true` flag) instead of removing it, so it can be excluded from reads but kept for audit, history, or undo.

Q: List the CRUD operations and a primary method for each.
A: Create → insertOne/insertMany; Read → find/findOne; Update → updateOne/updateMany; Delete → deleteOne/deleteMany.

Q: Which delete helper is deprecated, and what replaces it?
A: The legacy `remove()` is deprecated; use `deleteOne` or `deleteMany`, which make one-vs-many explicit.

# Exercises

### Easy
Insert four documents into a `notes` collection. Use `deleteOne` to remove one by `_id`, then
`deleteMany` to remove all where a field matches a value. Report the `deletedCount` from each.

### Medium
Implement a soft delete: add a `deleted: true` flag (with a timestamp) to one document instead of
removing it, then write the `find` filter that lists only non-deleted documents. Explain one benefit
and one cost of this approach versus a hard delete.

### Challenging
You need to empty a large `events` collection nightly but keep its indexes and validation rules.
Compare `deleteMany({})` and `drop()` for this job in terms of speed and what survives, and recommend
one — then describe the safety check you'd run before executing it.

# Further Reading

- MongoDB Manual — *Delete Documents*: <https://www.mongodb.com/docs/manual/tutorial/remove-documents/>
- MongoDB Manual — *`db.collection.deleteOne()`*: <https://www.mongodb.com/docs/manual/reference/method/db.collection.deleteOne/>
- MongoDB Manual — *`db.collection.drop()`*: <https://www.mongodb.com/docs/manual/reference/method/db.collection.drop/>
- MongoDB Manual — *CRUD Operations*: <https://www.mongodb.com/docs/manual/crud/>
