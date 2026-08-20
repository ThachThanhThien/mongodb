---
id: lesson-17
slug: aggregation-advanced
title: "Advanced Aggregation: $lookup, $unwind, and $facet"
level: advanced
order: 17
duration: 23
tags:
  - aggregation
  - lookup
  - unwind
  - facet
  - joins
summary: "Joining and reshaping across collections in the pipeline — $lookup to perform a left outer join by reference, $unwind to flatten an array into one document per element, and $facet to run several sub-pipelines over the same input for dashboard-style results in a single query."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Join referenced data across collections with **`$lookup`**.
- Flatten arrays into one document per element with **`$unwind`**.
- Combine `$lookup` + `$unwind` + `$match` to resolve and filter references.
- Compute multiple results at once with **`$facet`**.

# Why It Matters

In the data-modeling lesson you learned to **reference** large or shared data. `$lookup` is how you
bring it back together at query time — MongoDB's join. `$unwind` turns array-shaped documents into
row-like ones you can group and filter individually. And `$facet` answers several questions in one
pass — exactly what a dashboard needs. Together they let a single aggregation do work that would
otherwise take many round trips and app-side stitching.

# Concept Explanation

### `$lookup` — a left outer join

`$lookup` matches documents in the current pipeline to documents in **another collection** and
attaches the matches as an **array field**. The common equality form:

```javascript
db.orders.aggregate([
  { $lookup: {
      from: "customers",          // the other collection
      localField: "customerId",   // field in THIS collection
      foreignField: "_id",        // field in the OTHER collection
      as: "customer"              // output array field
  } }
])
```

For each order, `customer` becomes an **array** of matching customer documents — usually one, or
**empty** if none match (that's the "left outer" part: unmatched left documents are kept, with an
empty array). Because it's an array, you often follow with `$unwind` to flatten it.

There's also a more powerful **pipeline form** (`let` + `pipeline`) for joins on conditions beyond a
single equality — use it when the simple form isn't enough.

> **Performance:** `$lookup` is much faster when the **`foreignField` is indexed** (e.g. `_id` always
> is). Joining on an unindexed foreign field scans the other collection per input document.

### `$unwind` — one document per array element

`$unwind` deconstructs an array field, outputting **one document per element** (with the rest of the
document duplicated):

```javascript
// Document: { _id: 1, tags: ["a", "b", "c"] }
{ $unwind: "$tags" }
// Yields three documents: { _id: 1, tags: "a" }, { _id: 1, tags: "b" }, { _id: 1, tags: "c" }
```

Two important options:

- **`preserveNullAndEmptyArrays: true`** — keep documents whose array is missing or empty (otherwise
  they're dropped). Essential after a `$lookup` that might not match.
- **`includeArrayIndex: "i"`** — add a field with each element's index.

`$unwind` is the bridge from "array inside a document" to "flat records you can `$group` or `$match`
element by element".

### The `$lookup` + `$unwind` pattern

Since `$lookup` produces an array, flatten it when you expect a single match:

```javascript
db.orders.aggregate([
  { $lookup: { from: "customers", localField: "customerId", foreignField: "_id", as: "customer" } },
  { $unwind: { path: "$customer", preserveNullAndEmptyArrays: true } },  // customer becomes an object
  { $match: { "customer.country": "FR" } },                              // now filter by joined field
  { $project: { _id: 0, item: 1, customerName: "$customer.name" } }
])
```

After the `$unwind`, `customer` is a single embedded document, so `"customer.country"` works like any
nested field.

### `$facet` — many pipelines, one pass

`$facet` runs **several sub-pipelines** over the **same input** and returns one document whose fields
are each sub-pipeline's results. Perfect for a dashboard that needs a count, a top-N, and a histogram
together:

```javascript
db.products.aggregate([
  { $match: { active: true } },
  { $facet: {
      totalCount: [ { $count: "n" } ],
      byCategory: [ { $group: { _id: "$category", n: { $sum: 1 } } } ],
      priciest:   [ { $sort: { price: -1 } }, { $limit: 3 }, { $project: { name: 1, price: 1 } } ]
  } }
])
```

The result is a single document: `{ totalCount: [...], byCategory: [...], priciest: [...] }`. Each
facet sees the same input documents (here, the active products), so you compute three answers in one
query instead of three.

### A note on `$graphLookup`

For **recursive** relationships (org charts, category trees), **`$graphLookup`** follows references
across multiple levels. It's specialized; reach for it when you need to traverse a hierarchy, not for
ordinary joins.

# Key Terminology

- **`$lookup`** — a left outer join attaching matches from another collection as an array.
- **`localField` / `foreignField`** — the join keys in this / the other collection.
- **`$unwind`** — outputs one document per array element.
- **`preserveNullAndEmptyArrays`** — keep documents with missing/empty arrays through `$unwind`.
- **`$facet`** — run multiple sub-pipelines over the same input, returning all results together.
- **`$graphLookup`** — a recursive lookup for hierarchical data.

# Options and Trade-offs

| Goal | Use | Note |
| ---- | --- | ---- |
| Join referenced data | `$lookup` | Index the `foreignField` for speed. |
| Flatten a single-match join | `$lookup` + `$unwind` | Use `preserveNullAndEmptyArrays` to keep unmatched. |
| Explode an array to rows | `$unwind` | Then `$group`/`$match` per element. |
| Several answers in one query | `$facet` | Each sub-pipeline sees the same input. |
| Traverse a hierarchy | `$graphLookup` | For recursive/tree references. |

# Worked Example

```javascript
use shop
db.customers.insertMany([
  { _id: 1, name: "Ada",  country: "UK" },
  { _id: 2, name: "Yves", country: "FR" }
])
db.orders.insertMany([
  { _id: 101, customerId: 1, items: ["Mug", "Pen"], total: 13 },
  { _id: 102, customerId: 2, items: ["Chair"],      total: 50 }
])

// Join orders to customers, flatten, and report per-item rows for FR customers:
db.orders.aggregate([
  { $lookup: { from: "customers", localField: "customerId", foreignField: "_id", as: "customer" } },
  { $unwind: "$customer" },
  { $match: { "customer.country": "FR" } },
  { $unwind: "$items" },                       // one row per item
  { $project: { _id: 0, customer: "$customer.name", item: "$items" } }
])
// -> { customer: 'Yves', item: 'Chair' }

// Dashboard: total, per-country counts, and richest order — in one pass:
db.orders.aggregate([
  { $facet: {
      total:      [ { $count: "orders" } ],
      biggest:    [ { $sort: { total: -1 } }, { $limit: 1 } ]
  } }
])
```

# Real World Analogy

`$lookup` is a **mail merge**: for each order (a form letter), it looks up the matching customer
record and staples it on. `$unwind` is **splitting a bundle** — an order that lists three items
becomes three separate slips, one per item, so you can sort and count them individually. And `$facet`
is a **multi-panel dashboard printed in one run**: the same batch of data goes past several
counters at once — one tallies the total, one ranks the top sellers, one buckets by category — and
you get every panel from a single pass instead of running the report three times.

# Examples

## Example 1 — Basic: attach the referenced author

```javascript
db.posts.aggregate([
  { $lookup: { from: "authors", localField: "authorId", foreignField: "_id", as: "author" } },
  { $unwind: { path: "$author", preserveNullAndEmptyArrays: true } }
])
```

**Why this works:** `$lookup` fetches each post's author into an array; `$unwind` flattens the
single match into an embedded object, and `preserveNullAndEmptyArrays` keeps posts whose author is
missing rather than silently dropping them.

## Example 2 — Real-world: a product dashboard with `$facet`

```javascript
db.products.aggregate([
  { $match: { active: true } },
  { $facet: {
      count:     [ { $count: "n" } ],
      priceBands:[ { $bucket: { groupBy: "$price", boundaries: [0, 10, 50, 100],
                                default: "100+", output: { n: { $sum: 1 } } } } ],
      newest:    [ { $sort: { createdAt: -1 } }, { $limit: 5 }, { $project: { name: 1 } } ]
  } }
])
```

**Why this works:** one query returns the total, a price-band histogram, and the five newest
products — all computed over the same active-products input, ideal for a single dashboard render.

## Example 3 — Pitfall: `$unwind` drops unmatched documents

```javascript
db.orders.aggregate([
  { $lookup: { from: "customers", localField: "customerId", foreignField: "_id", as: "customer" } },
  { $unwind: "$customer" }   // orders with NO matching customer VANISH here
])
```

**Why this bites:** by default `$unwind` removes documents whose array is empty — so orders whose
customer was deleted disappear from the results. Add `{ path: "$customer", preserveNullAndEmptyArrays:
true }` to keep them.

# Common Mistakes

- **Forgetting `$lookup` returns an array.** Follow with `$unwind` when you expect one match.
- **Losing unmatched documents in `$unwind`.** Use `preserveNullAndEmptyArrays: true` after an outer
  join.
- **Joining on an unindexed `foreignField`.** It scans the other collection per input document —
  index it.
- **Running three queries for a dashboard.** Use `$facet` to compute them in one pass.
- **Over-joining.** If you almost always need the data together, consider embedding instead (data
  modeling).

# Best Practices

- Index the **`foreignField`** used by `$lookup` (joining on `_id` is already indexed).
- Pair `$lookup` with **`$unwind` + `preserveNullAndEmptyArrays`** to flatten yet keep unmatched
  documents.
- Use **`$facet`** for dashboards to avoid multiple round trips.
- Remember that heavy joins can signal a **modeling** choice — embed read-together data.

# Summary

- **`$lookup`** is a **left outer join** that attaches matches from another collection as an **array**
  (empty if none match).
- **`$unwind`** outputs **one document per array element**; use **`preserveNullAndEmptyArrays`** to
  keep empties.
- The **`$lookup` + `$unwind` + `$match`** pattern resolves a reference then filters by the joined
  fields.
- **`$facet`** runs **multiple sub-pipelines** over the same input, returning all results in one
  document.
- Index the **`foreignField`**, and prefer embedding when data is always read together.

# Flash Cards

Q: What does `$lookup` do, and what shape is its output field?
A: It performs a left outer join to another collection, attaching matching documents as an array field (`as`); the array is empty when nothing matches.

Q: What does `$unwind` produce from a document with an array of three elements?
A: Three documents — one per element — with the rest of the document duplicated in each.

Q: Why add `preserveNullAndEmptyArrays: true` to `$unwind` after a `$lookup`?
A: By default `$unwind` drops documents whose array is empty; preserving them keeps left documents that had no join match (a true outer join result).

Q: What is `$facet` used for?
A: Running several sub-pipelines over the same input in one query, returning each result as a field — ideal for dashboards needing a count, a top-N, and a histogram together.

Q: How do you make `$lookup` fast?
A: Ensure the `foreignField` it joins on is indexed (joining on `_id` is already indexed); otherwise it scans the other collection for each input document.

Q: After `$lookup` + `$unwind` on a `customer` array, how do you filter by the joined country?
A: Once unwound, `customer` is an embedded object, so use `{ $match: { "customer.country": "FR" } }` with dot notation.

# Exercises

### Easy
Given `orders` referencing `customers` by `customerId`, write a pipeline that uses `$lookup` to attach
the customer and `$unwind` to flatten it. Inspect one output document and note where the customer's
fields appear.

### Medium
Extend the pipeline to keep orders whose customer was deleted (no match), then filter to customers in
a given country. Explain the role of `preserveNullAndEmptyArrays` and why the `$match` on the joined
field must come after the `$unwind`.

### Challenging
Design a single `$facet` pipeline for an orders dashboard that returns: total order count, revenue per
month, and the top 5 customers by spend. Explain why `$facet` is preferable to three separate
aggregations here, and one limitation to keep in mind (each facet re-processes the same input).

# Further Reading

- MongoDB Manual — *`$lookup`*: <https://www.mongodb.com/docs/manual/reference/operator/aggregation/lookup/>
- MongoDB Manual — *`$unwind`*: <https://www.mongodb.com/docs/manual/reference/operator/aggregation/unwind/>
- MongoDB Manual — *`$facet`*: <https://www.mongodb.com/docs/manual/reference/operator/aggregation/facet/>
- MongoDB Manual — *`$graphLookup`*: <https://www.mongodb.com/docs/manual/reference/operator/aggregation/graphLookup/>
