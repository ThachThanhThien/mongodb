---
id: lesson-07
slug: updating-documents
title: "Updating Documents"
level: beginner
order: 7
duration: 20
tags:
  - update
  - updateone
  - set
  - upsert
  - replaceone
summary: "The U in CRUD — modifying documents with updateOne and updateMany using update operators like $set, $unset, and $inc, replacing a whole document with replaceOne, creating-or-updating with upsert, and avoiding the classic footgun of accidentally overwriting an entire document."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Modify fields with **`updateOne`**/**`updateMany`** and update operators (`$set`, `$unset`,
  `$inc`).
- Distinguish **updating fields** from **replacing a whole document** with `replaceOne`.
- Use **`upsert`** to create a document when none matches.
- Read an update **result** (`matchedCount`, `modifiedCount`, `upsertedId`) and avoid overwriting
  data.

# Why It Matters

Data changes: prices rise, profiles get edited, counters tick up. MongoDB gives you precise tools to
change *just the fields you mean* — but it also has a classic footgun where a careless call wipes out
every field you didn't mention. Learning the difference between an **update** (surgical) and a
**replace** (wholesale) protects your data from silent loss.

# Concept Explanation

### Updates use operators

To change a document, you call `updateOne(filter, update)` and describe the change with **update
operators** — special `$`-prefixed keys that say *how* to modify fields:

```javascript
db.users.updateOne(
  { name: "Ada" },                  // which document(s) to match
  { $set: { email: "ada@new.com" } }// what to change
)
```

The most common operators:

- **`$set`** — set a field's value (creates the field if it doesn't exist).
- **`$unset`** — remove a field entirely.
- **`$inc`** — increment (or decrement) a number by an amount.
- **`$mul`** — multiply a number.
- **`$rename`** — rename a field.
- **`$min` / `$max`** — set the field only if the new value is smaller / larger.
- **`$currentDate`** — set a field to the current date/time.

```javascript
db.products.updateOne({ _id: 1 }, { $inc: { stock: -1 } })         // sell one
db.products.updateOne({ _id: 1 }, { $set: { onSale: true } })      // add a flag
db.products.updateOne({ _id: 1 }, { $unset: { discontinued: "" } })// remove a field
```

**Important:** `updateOne`/`updateMany` **require** an operator (or an aggregation pipeline). Passing
a plain document without operators is an error — MongoDB won't let you accidentally treat an update
like a replacement.

### `updateOne` vs. `updateMany`

- **`updateOne`** modifies **the first** document that matches the filter.
- **`updateMany`** modifies **every** document that matches.

```javascript
db.products.updateMany({ category: "office" }, { $inc: { price: 1 } })  // all office items
```

### Replacing a whole document

**`replaceOne(filter, replacement)`** swaps the *entire* matched document (keeping its `_id`) for the
`replacement` you give — a plain document with **no operators**. Any field not present in the
replacement is **gone**:

```javascript
// Before: { _id: 1, name: "Ada", email: "ada@x.com", role: "admin" }
db.users.replaceOne({ _id: 1 }, { name: "Ada Lovelace" })
// After:  { _id: 1, name: "Ada Lovelace" }   <-- email and role were dropped!
```

Use `replaceOne` deliberately when you truly want to overwrite the whole document. To change a few
fields, use `$set` — not a replacement.

### Upsert: create if missing

Add `{ upsert: true }` and, if **no** document matches the filter, MongoDB **inserts** a new one
(built from the filter plus the update). If a document *does* match, it's updated normally.

```javascript
db.counters.updateOne(
  { _id: "pageviews" },
  { $inc: { count: 1 } },
  { upsert: true }          // first call creates { _id: "pageviews", count: 1 }
)
```

The result reports an **`upsertedId`** when an insert happened. Upsert is the clean way to say
"increment this counter, creating it at 1 if it's the first time".

### Reading the result

Every update returns counts:

```text
{ matchedCount: 1, modifiedCount: 1, upsertedId: null, acknowledged: true }
```

- **`matchedCount`** — how many documents the filter matched.
- **`modifiedCount`** — how many were actually changed (can be 0 if the value was already set).
- **`upsertedId`** — the `_id` of a document created by an upsert, if any.

A `matchedCount` of 0 means your filter matched nothing — often a type or case mismatch, exactly as
with `find`.

### Single-document atomicity

An update to **one document** is **atomic**: other readers never see it half-applied, even when it
changes several fields at once. (Coordinating changes across *multiple* documents needs a
transaction — a later lesson.)

# Key Terminology

- **Update operator** — a `$`-prefixed key (`$set`, `$inc`, …) describing how to modify fields.
- **`updateOne` / `updateMany`** — modify the first / all matching documents.
- **`replaceOne`** — replace an entire matched document with a new one (dropping unlisted fields).
- **Upsert** — update if matched, otherwise insert (`{ upsert: true }`).
- **`matchedCount` / `modifiedCount`** — how many documents matched / were changed.
- **Atomic (single-document)** — an update to one document applies all-or-nothing.

# Options and Trade-offs

| Decision | Option A | Option B | How to choose |
| -------- | -------- | -------- | ------------- |
| Change a few fields | `$set` with `updateOne` | `replaceOne` | Use `$set`; `replaceOne` would drop every field you didn't include. |
| One vs. many | `updateOne` | `updateMany` | `updateMany` when the change applies to every match; `updateOne` for a single record. |
| Missing document | Update, handle "0 matched" yourself | `{ upsert: true }` | Upsert when "create it if absent" is the intent (counters, settings). |
| Counter | Read, add 1, write back | `$inc` | Use `$inc` — it's atomic and avoids lost updates from read-modify-write races. |

# Worked Example

```javascript
use shop
db.products.insertOne({ _id: 1, name: "Mug", price: 9.99, stock: 10, tags: ["kitchen"] })

// Change specific fields (surgical):
db.products.updateOne({ _id: 1 }, { $set: { price: 8.99 }, $inc: { stock: -1 } })
// -> { matchedCount: 1, modifiedCount: 1 }
// Now: price 8.99, stock 9, name/tags untouched.

// Upsert a counter that doesn't exist yet:
db.counters.updateOne({ _id: "orders" }, { $inc: { seq: 1 } }, { upsert: true })
// -> upsertedId: "orders"; document is now { _id: "orders", seq: 1 }

// DANGER: a replace that drops fields
db.products.replaceOne({ _id: 1 }, { name: "Mug v2" })
// Now the document is ONLY { _id: 1, name: "Mug v2" } — price, stock, tags gone!
```

# Real World Analogy

Updating with `$set` is like **editing one line of a form** — you change the phone number and leave
everyone's other details alone. `replaceOne` is like **throwing away the whole form and writing a new
one from scratch**: if your new form only has a name, the phone number and address are simply gone.
`$inc` is the **tally counter** you click to add one — atomic, so two people clicking at once both
count. And **upsert** is a helpful clerk: "no form for this customer yet? I'll start one."

# Examples

## Example 1 — Basic: set and increment

```javascript
db.users.updateOne({ name: "Ada" }, { $set: { active: true }, $inc: { logins: 1 } })
```

**Why this works:** `$set` adds/changes `active` and `$inc` bumps `logins` by 1 in one atomic
operation, leaving all other fields intact.

## Example 2 — Real-world: a page-view counter with upsert

```javascript
db.pageStats.updateOne(
  { path: "/home" },
  { $inc: { views: 1 }, $currentDate: { lastSeen: true } },
  { upsert: true }
)
```

The first hit creates `{ path: "/home", views: 1, lastSeen: <now> }`; every later hit increments
`views` and refreshes `lastSeen`.

**Why this works:** upsert + `$inc` is the idiomatic, race-safe way to count events without checking
existence first.

## Example 3 — Pitfall: replace when you meant update

```javascript
// Intent: just fix the email.
db.users.replaceOne({ _id: 7 }, { email: "new@x.com" })
// Result: the document is now ONLY { _id: 7, email: "new@x.com" } — name, role, everything else lost.
```

**Why this bites:** `replaceOne` overwrites the entire document. The email fix should have been
`db.users.updateOne({ _id: 7 }, { $set: { email: "new@x.com" } })`.

# Common Mistakes

- **Using `replaceOne` (or a plain object) when you meant `$set`.** You lose every field you didn't
  include.
- **Forgetting `updateMany`.** `updateOne` changes only the first match — the rest stay stale.
- **Read-modify-write for counters.** Use `$inc` for atomic, race-free increments.
- **Ignoring `matchedCount: 0`.** It means the filter matched nothing (often a type/case mismatch),
  so nothing changed.
- **Expecting `modifiedCount` to equal `matchedCount`.** If the new value equals the old, a document
  matches but isn't modified.

# Best Practices

- Prefer **`$set`** and friends for targeted changes; reserve **`replaceOne`** for deliberate full
  overwrites.
- Use **`$inc`** (and other operators) for atomic changes instead of read-modify-write.
- Reach for **`upsert`** when the intent is "create it if it doesn't exist yet".
- **Check the result** (`matchedCount`, `modifiedCount`, `upsertedId`) to confirm the update did what
  you expected.

# Summary

- Modify documents with **`updateOne`/`updateMany`** and **update operators** (`$set`, `$unset`,
  `$inc`, …) — operators are required.
- **`updateOne`** changes the first match; **`updateMany`** changes all matches.
- **`replaceOne`** swaps the whole document and **drops** unlisted fields — use it deliberately.
- **`{ upsert: true }`** inserts when nothing matches; the result reports **`upsertedId`**.
- Single-document updates are **atomic**; check `matchedCount`/`modifiedCount` to verify.

# Flash Cards

Q: How do you change just one field of a document without affecting the others?
A: Use `updateOne`/`updateMany` with the `$set` operator, e.g. `updateOne({ _id: 1 }, { $set: { price: 8.99 } })` — the other fields are untouched.

Q: What does `replaceOne` do to fields you don't include in the replacement?
A: It drops them — `replaceOne` overwrites the entire matched document (keeping only `_id`), so any field not in the replacement is lost.

Q: What is the difference between `updateOne` and `updateMany`?
A: `updateOne` modifies only the first matching document; `updateMany` modifies every matching document.

Q: What does `{ upsert: true }` do?
A: If a document matches the filter it is updated; if none matches, MongoDB inserts a new one (from the filter plus the update) and reports its `upsertedId`.

Q: Why use `$inc` instead of reading a value, adding one, and writing it back?
A: `$inc` is a single atomic operation, so concurrent increments don't lose updates the way a read-modify-write race can.

Q: An update returns `matchedCount: 0`. What does that mean?
A: The filter matched no documents (often a type or case mismatch), so nothing was updated.

# Exercises

### Easy
Insert a product with `price` and `stock`. Use `$set` to change its price and `$inc` to reduce stock
by 1 in a single `updateOne`. Confirm from the result that `matchedCount` and `modifiedCount` are 1.

### Medium
Write an upsert that maintains a counter document `{ _id: "signups", count: N }`: each call should
increment `count`, creating the document at 1 on the first call. Run it three times and show the
document's final state, explaining what `upsertedId` was on each call.

### Challenging
You intended to fix one user's email but ran `db.users.replaceOne({ _id: 5 }, { email: "x@y.com" })`
and lost their other fields. Explain exactly why this happened, write the correct command you should
have used, and describe a habit or check that would prevent this class of mistake.

# Further Reading

- MongoDB Manual — *Update Documents*: <https://www.mongodb.com/docs/manual/tutorial/update-documents/>
- MongoDB Manual — *Update Operators*: <https://www.mongodb.com/docs/manual/reference/operator/update/>
- MongoDB Manual — *`db.collection.updateOne()`*: <https://www.mongodb.com/docs/manual/reference/method/db.collection.updateOne/>
- MongoDB Manual — *Upsert*: <https://www.mongodb.com/docs/manual/reference/method/db.collection.updateOne/#upsert>
