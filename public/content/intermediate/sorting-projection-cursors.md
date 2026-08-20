---
id: lesson-10
slug: sorting-projection-cursors
title: "Projection, Sorting, Limiting, and Cursors"
level: intermediate
order: 10
duration: 20
tags:
  - projection
  - sort
  - limit
  - cursors
  - pagination
summary: "Shaping and controlling query results — choosing which fields come back with projection, ordering with sort, taking a slice with limit and skip, how a cursor lets you iterate large result sets, and why deep skip-based pagination is a trap."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Return only the fields you need with **projection**.
- Order results with **`sort`** and take a slice with **`limit`** and **`skip`**.
- Explain what a **cursor** is and how to iterate it.
- Recognize why deep **skip pagination** is slow and what to do instead.

# Why It Matters

A query that returns *everything* about *every* match wastes bandwidth, memory, and time. Projection
trims each document to the fields you actually use; sort and limit control order and quantity. And
because `find` returns a **cursor**, you can stream through millions of documents without loading
them all at once. These controls turn a working query into an efficient one.

# Concept Explanation

### Projection: choose the fields

The **second argument** to `find` is a **projection** — a document listing fields to include (`1`) or
exclude (`0`):

```javascript
db.users.find({ active: true }, { name: 1, email: 1 })   // only name, email (and _id)
db.users.find({ active: true }, { password: 0 })         // everything EXCEPT password
```

Rules:

- `_id` is **included by default**; turn it off with `{ _id: 0 }`.
- You **can't mix** inclusion and exclusion in one projection — except for excluding `_id` alongside
  inclusions (`{ name: 1, _id: 0 }` is allowed).
- Dotted paths work: `{ "address.city": 1 }`.

Projecting fewer fields means less data over the wire and less work for your app.

### Sorting

**`sort`** orders results by one or more fields: `1` ascending, `-1` descending.

```javascript
db.products.find().sort({ price: -1 })                 // most expensive first
db.products.find().sort({ category: 1, price: -1 })    // by category A→Z, then price high→low
```

With multiple keys, MongoDB sorts by the first, breaking ties with the next, and so on. A sort backed
by an **index** is cheap; a sort with no supporting index is done **in memory** and is subject to a
memory limit (an unindexed sort of a large result set can fail unless it can use disk) — so sorts you
run often deserve an index.

### Limiting and skipping

```javascript
db.products.find().sort({ price: -1 }).limit(5)         // top 5 by price
db.products.find().sort({ price: -1 }).skip(10).limit(5)// results 11–15
```

- **`limit(n)`** returns at most `n` documents.
- **`skip(n)`** discards the first `n`.

Regardless of the order you *call* them, the server applies **sort → skip → limit**. So the chain
above always means "sort by price, drop the first 10, then take 5".

### Cursors

`find` returns a **cursor** — a server-side pointer to the results that hands them over in **batches**
as you iterate, instead of materializing everything at once. In `mongosh` the cursor auto-prints the
first batch (type `it` for more). In code you iterate it:

```javascript
const cursor = db.logs.find({ level: "error" })
cursor.forEach(doc => print(doc.message))     // stream one at a time
// or, when the result set is small enough to hold in memory:
const arr = db.logs.find({ level: "error" }).limit(100).toArray()
```

Cursors let you process huge collections with bounded memory. Use `toArray()` only when you know the
result is small.

### Pagination: the skip trap

The obvious way to page is `skip(pageSize * pageNumber).limit(pageSize)`. It works, but **`skip` gets
slower the deeper you go**: to skip 1,000,000 documents the server still walks past all of them. For
deep pagination, prefer **range-based** ("keyset") pagination: remember the last value seen and query
for the next page.

```javascript
// Page 1
const page1 = db.products.find().sort({ _id: 1 }).limit(20).toArray()
const lastId = page1[page1.length - 1]._id
// Page 2: start AFTER the last id — no skipping
db.products.find({ _id: { $gt: lastId } }).sort({ _id: 1 }).limit(20)
```

Range pagination stays fast at any depth because it uses the index to jump straight to the next page.

# Key Terminology

- **Projection** — the second `find` argument selecting which fields to return (`1` include, `0`
  exclude).
- **`sort`** — order results by field(s); `1` ascending, `-1` descending.
- **`limit` / `skip`** — cap the number returned / discard leading results.
- **Cursor** — a server-side pointer that streams matching documents in batches.
- **Keyset (range) pagination** — paging by "greater than the last value seen" instead of `skip`.

# Options and Trade-offs

| Decision | Option A | Option B | How to choose |
| -------- | -------- | -------- | ------------- |
| Fields returned | All fields | Projection to a few | Project when the app needs only some fields — less data, faster. |
| Sorting | Unindexed sort | Index-backed sort | Frequently-run sorts should be backed by an index to avoid in-memory sort limits. |
| Materializing results | `toArray()` | Iterate the cursor | Iterate for large sets; `toArray()` only when the result is small. |
| Pagination | `skip`/`limit` | Range (keyset) | Shallow pages → skip is fine; deep pages → range pagination stays fast. |

# Worked Example

```javascript
use shop
db.products.insertMany([
  { name: "Mug",   price: 9.99,  category: "kitchen" },
  { name: "Pen",   price: 1.50,  category: "office"  },
  { name: "Chair", price: 49.0,  category: "office"  },
  { name: "Lamp",  price: 24.0,  category: "office"  }
])

// Projection: only name and price, no _id
db.products.find({ category: "office" }, { _id: 0, name: 1, price: 1 })

// Sort office items by price descending, take the top 2
db.products.find({ category: "office" }, { _id: 0, name: 1, price: 1 })
          .sort({ price: -1 }).limit(2)          // Chair (49), Lamp (24)

// Second "page" of two, by price
db.products.find({}, { _id: 0, name: 1 }).sort({ price: -1 }).skip(2).limit(2)
```

The projection kept documents small; the sort/limit returned just the slice we asked for, in order.

# Real World Analogy

Think of a query as ordering from a **huge catalog**. **Projection** is asking the clerk to read you
only the **title and price**, not the whole page — faster to hear, less to carry. **Sort** is "list
them cheapest first"; **limit** is "just the top five"; **skip** is "skip the first ten, I've seen
those". The **cursor** is the clerk handing you results a **handful at a time** rather than dumping
the entire catalog on the counter. And the **skip trap** is real: telling the clerk "skip the first
million" means they still physically count past a million entries — better to say "start right after
the last one you showed me".

# Examples

## Example 1 — Basic: projection trims the payload

```javascript
db.users.find({}, { name: 1, email: 1, _id: 0 })
```

**Why this works:** only `name` and `email` come back (and `_id` is explicitly suppressed), so the
app receives exactly what it will display — nothing more.

## Example 2 — Real-world: "latest 10" feed

```javascript
db.posts.find({ published: true }, { title: 1, author: 1, createdAt: 1 })
        .sort({ createdAt: -1 })
        .limit(10)
```

Returns the ten most recent published posts with just the fields the feed shows.

**Why this works:** sort by `createdAt` descending plus `limit(10)` is the canonical "most recent N"
query; an index on `createdAt` makes it fast.

## Example 3 — Pitfall: deep skip pagination

```javascript
// Page 5000 of 20-per-page:
db.products.find().sort({ _id: 1 }).skip(99980).limit(20)   // slow — walks ~100k docs
```

**Why this bites:** `skip(99980)` forces the server past ~100,000 documents just to reach the page.
Range pagination — `find({ _id: { $gt: lastSeenId } }).limit(20)` — jumps straight there using the
index.

# Common Mistakes

- **Mixing include and exclude in a projection.** Not allowed (except excluding `_id`).
- **Forgetting `_id` is returned by default.** Add `{ _id: 0 }` to drop it.
- **Sorting large sets without an index.** In-memory sorts hit a memory limit and can fail.
- **`toArray()` on a huge result.** It loads everything into memory — iterate the cursor instead.
- **Deep `skip` pagination.** It slows down the further you page; use range/keyset pagination.

# Best Practices

- **Project** down to the fields you use — smaller documents, faster queries.
- Back **frequent sorts** with an **index** so they don't sort in memory.
- **Iterate cursors** for large scans; reserve `toArray()` for small results.
- Use **range (keyset) pagination** for anything beyond the first few pages.

# Summary

- **Projection** (second `find` arg) picks fields: `1` include, `0` exclude; `_id` is on by default.
- **`sort`** orders (`1`/`-1`, multi-key); index-backed sorts avoid in-memory limits.
- **`limit`/`skip`** slice results; the server applies **sort → skip → limit**.
- **`find` returns a cursor** that streams results in batches — iterate it for large sets.
- Deep **`skip` pagination is slow**; prefer **range (keyset)** pagination.

# Flash Cards

Q: What is a projection and how do you include or exclude fields?
A: The second argument to `find`; `{ field: 1 }` includes a field and `{ field: 0 }` excludes it. `_id` is included by default and must be excluded explicitly with `{ _id: 0 }`.

Q: In what order does the server apply sort, skip, and limit, regardless of call order?
A: sort → skip → limit.

Q: What does `find` return, and why does that matter for large collections?
A: A cursor — a server-side pointer that streams results in batches — so you can process huge collections without loading them all into memory at once.

Q: Why is deep skip-based pagination slow?
A: `skip(n)` still makes the server walk past the first n documents, so the deeper the page, the more work; range (keyset) pagination uses the index to jump straight to the next page.

Q: What can go wrong when you sort a large result set without a supporting index?
A: The sort happens in memory and is subject to a memory limit, so a large unindexed sort can fail unless it can use disk — frequent sorts should be index-backed.

Q: How do you keep `_id` out of a projection that otherwise lists fields to include?
A: Add `_id: 0` alongside your inclusions, e.g. `{ name: 1, email: 1, _id: 0 }` — the one allowed mix of include and exclude.

# Exercises

### Easy
Query a `users` collection returning only `name` and `email`, without `_id`. Then return everything
except a `password` field. Explain why you can't combine those two styles into one projection.

### Medium
Build a "most recent 5" query over a `posts` collection: sort by a `createdAt` field descending,
limit to 5, and project just `title` and `createdAt`. Then write the query for the *next* 5 using
both `skip` and a range condition, and explain which scales better.

### Challenging
Explain, with an example, how to implement keyset pagination over products sorted by `price` when
prices can tie. What extra field must you include in the sort and the range condition to make paging
deterministic, and why?

# Further Reading

- MongoDB Manual — *Project Fields to Return*: <https://www.mongodb.com/docs/manual/tutorial/project-fields-from-query-results/>
- MongoDB Manual — *`cursor.sort()`*: <https://www.mongodb.com/docs/manual/reference/method/cursor.sort/>
- MongoDB Manual — *`cursor.limit()`* / *`cursor.skip()`*: <https://www.mongodb.com/docs/manual/reference/method/cursor.limit/>
- MongoDB Manual — *Iterate a Cursor*: <https://www.mongodb.com/docs/manual/tutorial/iterate-a-cursor/>
