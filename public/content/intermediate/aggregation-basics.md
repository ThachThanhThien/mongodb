---
id: lesson-14
slug: aggregation-basics
title: "The Aggregation Pipeline: Getting Started"
level: intermediate
order: 14
duration: 21
tags:
  - aggregation
  - pipeline
  - match
  - group
  - accumulators
summary: "How the aggregation pipeline processes documents through an ordered series of stages, the essential stages $match, $group, $sort, and $limit, how field paths and accumulators like $sum and $avg compute results, and why stage order matters for both correctness and performance."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Explain how an **aggregation pipeline** transforms a stream of documents through **stages**.
- Filter, group, and summarize with **`$match`**, **`$group`**, **`$sort`**, and **`$limit`**.
- Use **field paths** (`"$field"`) and **accumulators** (`$sum`, `$avg`, …).
- Order stages for **correct** and **efficient** pipelines.

# Why It Matters

`find` retrieves and filters documents, but it can't *summarize* them — totals per category, averages
per user, counts per day. That's what the **aggregation pipeline** is for: MongoDB's tool for
analytics and transformation, computed on the server. Once you can think in stages — a document
assembly line where each station reshapes the stream — you can answer almost any question about your
data.

# Concept Explanation

### A pipeline is a list of stages

You call `aggregate` with an **array of stages**. Documents flow **in order** from the collection
through each stage; every stage takes the stream from the previous one, transforms it, and passes it
on:

```javascript
db.orders.aggregate([
  { $match: { status: "paid" } },              // 1. keep only paid orders
  { $group: { _id: "$customerId", total: { $sum: "$amount" } } },  // 2. sum per customer
  { $sort: { total: -1 } },                    // 3. biggest spenders first
  { $limit: 5 }                                // 4. top 5
])
```

Read it top to bottom: filter → group → sort → limit. The output of stage *n* is the input of stage
*n+1*.

### Field paths: `"$field"`

Inside a pipeline, a string beginning with `$` is a **field path** — it means "the value of this
field", not a literal. So `"$amount"` is *the amount field's value*; `"amount"` (no `$`) is the
literal string. This is how stages refer to your data:

```javascript
{ $group: { _id: "$customerId", total: { $sum: "$amount" } } }
//                  ^ group by the value of customerId    ^ sum the value of amount
```

### `$match` — filter (put it first)

`$match` filters documents using the **same syntax as `find`**. Placing it **early** — ideally first
— shrinks the stream before later stages do work, and an early `$match` can use an **index**.

```javascript
{ $match: { status: "paid", amount: { $gt: 0 } } }
```

### `$group` — the workhorse

`$group` collapses documents that share a **group key** (the `_id` expression) into one document per
group, computing **accumulators** across each group:

```javascript
{ $group: {
    _id: "$category",              // group key: one output doc per category
    count: { $sum: 1 },            // count docs in the group
    revenue: { $sum: "$amount" },  // sum a field
    avgPrice: { $avg: "$price" },  // average a field
    maxPrice: { $max: "$price" }   // max a field
} }
```

- The **`_id`** of a `$group` is the **group key** — set it to `null` to aggregate the whole
  collection into one result.
- **Accumulators** compute over the group: **`$sum`** (use `{ $sum: 1 }` to count), **`$avg`**,
  **`$min`**, **`$max`**, **`$push`** (collect values into an array), **`$addToSet`** (collect unique
  values).

### `$sort`, `$limit`, `$count`

- **`$sort`** orders the stream (`1` asc, `-1` desc) — often used *after* `$group` to rank results.
- **`$limit`** / **`$skip`** slice the stream.
- **`$count: "name"`** replaces the stream with a single document holding the count.

### Order matters — a lot

Because each stage feeds the next, reordering changes both **results** and **speed**:

- `$match` **before** `$group` filters raw documents (fast, index-friendly). `$match` **after**
  `$group` filters *groups* — a different question, and slower (no index on computed fields).
- `$sort` **before** `$limit` gives the true top-N; `$limit` before `$sort` sorts an arbitrary
  subset.

A good habit: **filter early, transform in the middle, sort/limit late.**

### Aggregation vs. `find`

`find` selects and projects existing documents. Aggregation can additionally **group**, **compute
new fields**, **reshape**, and (with later stages) **join**. When a question needs "per something" —
totals, averages, counts — reach for aggregation.

# Key Terminology

- **Aggregation pipeline** — an ordered array of stages that transform a document stream.
- **Stage** — one transformation step (`$match`, `$group`, …), always `$`-prefixed.
- **Field path** — `"$field"`, referring to a field's value inside a pipeline.
- **Group key** — the `_id` expression of `$group` that defines each group.
- **Accumulator** — a `$group` operator that computes over a group (`$sum`, `$avg`, `$push`, …).

# Options and Trade-offs

| Decision | Option A | Option B | How to choose |
| -------- | -------- | -------- | ------------- |
| Filtering placement | `$match` first | `$match` after `$group` | Put `$match` first to filter raw docs (index-friendly); match after group only to filter *groups*. |
| Summarizing | `find` + app-side math | `$group` in a pipeline | Compute on the server with `$group` — less data moved, faster. |
| Counting | `$sum: 1` in `$group` | `$count` stage | `$count` for a plain total; `$sum: 1` when grouping. |
| Whole-collection stat | `_id: null` in `$group` | Per-key group | `_id: null` for one overall result; a field for per-group results. |

# Worked Example

```javascript
use shop
db.sales.insertMany([
  { item: "Mug",   category: "kitchen", amount: 10, qty: 2 },
  { item: "Pen",   category: "office",  amount: 3,  qty: 5 },
  { item: "Chair", category: "office",  amount: 50, qty: 1 },
  { item: "Lamp",  category: "office",  amount: 24, qty: 1 }
])

// Revenue and average amount per category, richest first:
db.sales.aggregate([
  { $match: { amount: { $gt: 0 } } },
  { $group: {
      _id: "$category",
      revenue: { $sum: "$amount" },
      avgAmount: { $avg: "$amount" },
      items: { $push: "$item" }
  } },
  { $sort: { revenue: -1 } }
])
```

Result:

```text
{ _id: 'office',  revenue: 77, avgAmount: 25.67, items: [ 'Pen', 'Chair', 'Lamp' ] }
{ _id: 'kitchen', revenue: 10, avgAmount: 10,    items: [ 'Mug' ] }
```

One pipeline filtered, grouped, summed, averaged, collected item names, and sorted — all on the
server.

# Real World Analogy

An aggregation pipeline is a **factory assembly line**. Raw documents enter at one end. The first
station (`$match`) is **quality control**, tossing items that don't belong before anyone wastes
effort on them. The next station (`$group`) is a **sorting-and-tallying bench** that gathers items by
category and counts/weighs each pile. Later stations **rank** the piles (`$sort`) and **keep the top
few** (`$limit`). Move the quality-control station to the *end* and the whole line wastes work
processing junk — which is exactly why stage order matters.

# Examples

## Example 1 — Basic: count documents per group

```javascript
db.users.aggregate([
  { $group: { _id: "$country", users: { $sum: 1 } } },
  { $sort: { users: -1 } }
])
```

**Why this works:** `{ $sum: 1 }` adds one per document in each `country` group, giving a count; the
sort ranks countries by user count.

## Example 2 — Real-world: monthly revenue leaderboard

```javascript
db.orders.aggregate([
  { $match: { status: "paid" } },
  { $group: { _id: "$customerId", spent: { $sum: "$amount" } } },
  { $sort: { spent: -1 } },
  { $limit: 10 }
])
```

Filters to paid orders, sums each customer's spend, and returns the top 10 spenders.

**Why this works:** `$match` first trims to relevant orders (and can use an index), then `$group`
totals per customer, and `$sort` + `$limit` produce a leaderboard — the canonical shape of an
analytics query.

## Example 3 — Pitfall: filtering after grouping unnecessarily

```javascript
// Slower: group EVERYTHING, then throw most of it away
db.orders.aggregate([
  { $group: { _id: "$customerId", spent: { $sum: "$amount" } } },
  { $match: { _id: someCustomer } }     // filter after the heavy group step
])
// Faster: filter first
db.orders.aggregate([
  { $match: { customerId: someCustomer } },
  { $group: { _id: "$customerId", spent: { $sum: "$amount" } } }
])
```

**Why this bites:** the first pipeline groups the *entire* collection before discarding all but one
group, and can't use an index for the post-group match. Filtering first does far less work.

# Common Mistakes

- **Forgetting the `$` on field paths.** `"$amount"` is the value; `"amount"` is a literal string.
- **Putting `$match` late.** Filter early to shrink the stream and use indexes.
- **Confusing `$group`'s `_id` with the document `_id`.** In `$group`, `_id` is the **group key**.
- **Passing a stage object instead of an array.** `aggregate` takes an **array** of stages.
- **Reaching for `find` when you need per-group math.** Grouping/averages/counts need aggregation.

# Best Practices

- **Filter early** with `$match`; **sort/limit late**.
- Set `$group`'s **`_id`** to your group key (or `null` for one overall result).
- Use **`$sum: 1`** to count and **`$avg`/`$min`/`$max`** for statistics.
- Build pipelines **incrementally** — add one stage at a time and inspect the output.

# Summary

- The **aggregation pipeline** is an ordered array of **stages** that transform a document stream.
- **`$match`** filters (put it first), **`$group`** summarizes by a **group key** with
  **accumulators**, **`$sort`**/**`$limit`** rank and slice.
- **Field paths** (`"$field"`) refer to field values; **`$sum: 1`** counts.
- **Stage order** changes results and performance — filter early, sort/limit late.
- Use aggregation (not `find`) when you need totals, averages, counts, or reshaping.

# Flash Cards

Q: What is an aggregation pipeline?
A: An ordered array of stages passed to `aggregate()`; documents flow through the stages in order, each stage transforming the stream from the previous one.

Q: What does a field path like `"$amount"` mean inside a pipeline?
A: The value of the `amount` field. A leading `$` marks a field reference; without it, `"amount"` is a literal string.

Q: What does `$group` do, and what is its `_id`?
A: It collapses documents sharing a group key into one document per group, computing accumulators. Its `_id` is the group key (set it to null to aggregate the whole collection into one result).

Q: How do you count documents within each group?
A: Use the accumulator `{ $sum: 1 }`, which adds one for each document in the group.

Q: Why should `$match` usually come first in a pipeline?
A: Filtering early shrinks the stream before later stages do work, and an early `$match` can use an index — matching after `$group` filters computed groups instead and can't use an index.

Q: When should you use aggregation instead of `find`?
A: When you need to summarize or reshape — totals, averages, counts per group, computed fields, or joins — which `find` cannot do.

# Exercises

### Easy
Given a `sales` collection with `category` and `amount`, write a pipeline that returns total revenue
per category, sorted from highest to lowest. Identify the group key and the accumulator.

### Medium
Write a pipeline that finds the top 3 customers by total paid amount: match `status: "paid"`, group by
`customerId` summing `amount`, sort descending, and limit to 3. Explain why the `$match` belongs
before the `$group`.

### Challenging
You want, per category: the count, the average price, and the list of distinct item names. Write the
single `$group` stage that computes all three (hint: `$sum`, `$avg`, `$addToSet`), and explain the
difference between `$push` and `$addToSet` for collecting the names.

# Further Reading

- MongoDB Manual — *Aggregation Pipeline*: <https://www.mongodb.com/docs/manual/core/aggregation-pipeline/>
- MongoDB Manual — *`$group`*: <https://www.mongodb.com/docs/manual/reference/operator/aggregation/group/>
- MongoDB Manual — *`$match`*: <https://www.mongodb.com/docs/manual/reference/operator/aggregation/match/>
- MongoDB Manual — *Aggregation Pipeline Stages*: <https://www.mongodb.com/docs/manual/reference/operator/aggregation-pipeline/>
