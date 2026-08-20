---
id: lesson-15
slug: aggregation-stages
title: "Core Aggregation Stages"
level: intermediate
order: 15
duration: 22
tags:
  - aggregation
  - project
  - addfields
  - expressions
  - stages
summary: "Reshaping documents in the pipeline — $project to select and compute fields, $addFields/$set to augment without dropping, $unset to remove, and the expression operators ($multiply, $concat, $cond, date operators) that build computed values, plus the extra $group accumulators."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Reshape documents with **`$project`**, **`$addFields`/`$set`**, and **`$unset`**.
- Build **computed fields** with expression operators (arithmetic, string, conditional, date).
- Choose between **`$project`** (select) and **`$addFields`** (augment).
- Use extra **`$group`** accumulators like **`$first`**, **`$last`**, and **`$push`**.

# Why It Matters

Grouping tells you *how much*; shaping tells you *what it looks like*. Most real pipelines don't just
summarize — they compute a line-item total, format a full name, bucket a date into a month, or attach
a "isExpensive" flag. The stages and expression operators in this lesson are how you turn raw fields
into exactly the output your application or report needs, without post-processing in app code.

# Concept Explanation

### `$project` — select and reshape

`$project` decides **which fields appear** and can **compute new ones**. Like a `find` projection but
more powerful:

```javascript
{ $project: {
    _id: 0,
    name: 1,                                  // keep
    lineTotal: { $multiply: ["$price", "$qty"] }, // compute
    label: { $concat: ["$name", " (", "$category", ")"] } // compute a string
} }
```

`$project` is **selective**: fields you don't include (and don't compute) are **dropped** (except
`_id`, which you must exclude explicitly). Use it when you want to *narrow and shape* the output.

### `$addFields` / `$set` — augment without dropping

`$addFields` (and its identical alias **`$set`**) **adds or overwrites** fields while **keeping
everything else**. Use it when you want to *enrich* documents, not trim them:

```javascript
{ $set: { lineTotal: { $multiply: ["$price", "$qty"] } } }  // adds lineTotal, keeps all other fields
```

**The key difference:** `$project` **selects** (unlisted fields disappear); `$addFields`/`$set`
**augments** (unlisted fields stay). Reach for `$set` when you just want to add a computed field.

### `$unset` — remove fields

```javascript
{ $unset: ["password", "internalNotes"] }   // drop these fields, keep the rest
```

`$unset` is the clean inverse of `$set` for removing fields without listing everything you want to
keep.

### Expression operators build computed values

Inside `$project`/`$set`/`$group`, you compute with **expression operators**. The common families:

- **Arithmetic:** `$add`, `$subtract`, `$multiply`, `$divide`, `$mod`.
- **String:** `$concat`, `$toUpper`, `$toLower`, `$substrCP`, `$trim`, `$split`.
- **Conditional:** `$cond` (if-then-else), `$ifNull` (default for missing/null), `$switch`
  (multi-branch).
- **Comparison (in expressions):** `$eq`, `$gt`, `$lt`, … returning true/false for use in `$cond`.
- **Date:** `$year`, `$month`, `$dayOfMonth`, `$dateToString` (format a date into a string).

```javascript
{ $set: {
    isExpensive: { $cond: [ { $gt: ["$price", 100] }, true, false ] },
    displayName: { $ifNull: ["$nickname", "$name"] },
    month: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }
} }
```

Note the two argument styles: `$cond` accepts `[ condition, thenValue, elseValue ]`, and comparison
operators inside expressions take an **array** of operands (`{ $gt: ["$price", 100] }`).

### More `$group` accumulators

Beyond `$sum`/`$avg`/`$min`/`$max`, `$group` offers:

- **`$first` / `$last`** — the first/last value in the group (meaningful when the stream is sorted).
- **`$push`** — collect every value into an array.
- **`$addToSet`** — collect **distinct** values into an array.

```javascript
{ $group: {
    _id: "$customerId",
    firstOrder: { $first: "$createdAt" },   // requires a preceding $sort
    products: { $addToSet: "$product" }     // distinct products bought
} }
```

Because `$first`/`$last` depend on order, put a `$sort` **before** the `$group` when you use them.

### Bucketing (a quick mention)

**`$bucket`** and **`$bucketAuto`** group documents into ranges (e.g. price bands) — handy for
histograms. You'll recognize them as specialized `$group`s; reach for them when you need range
buckets rather than exact keys.

# Key Terminology

- **`$project`** — select/compute fields; unlisted fields are dropped.
- **`$addFields` / `$set`** — add or overwrite fields while keeping the rest.
- **`$unset`** — remove named fields.
- **Expression operator** — a `$`-operator that computes a value (`$multiply`, `$concat`, `$cond`, …).
- **`$cond`** — an if-then-else expression: `[condition, then, else]`.
- **`$first` / `$last`** — group accumulators returning the first/last value (order-dependent).

# Options and Trade-offs

| Goal | Use | Not | Why |
| ---- | --- | --- | --- |
| Narrow to a few fields + compute | `$project` | `$set` | `$project` drops what you don't list. |
| Add a computed field, keep the rest | `$set` / `$addFields` | `$project` | `$set` preserves all other fields. |
| Remove a couple of fields | `$unset` | `$project` listing everything else | `$unset` is concise for removal. |
| Default a missing value | `$ifNull` | manual `$cond` | `$ifNull` is the purpose-built shortcut. |

# Worked Example

```javascript
use shop
db.orders.insertMany([
  { customer: "Ada",  product: "Mug",  price: 10, qty: 2, createdAt: new Date("2026-01-05") },
  { customer: "Ada",  product: "Pen",  price: 3,  qty: 5, createdAt: new Date("2026-02-01") },
  { customer: "Alan", product: "Chair",price: 50, qty: 1, createdAt: new Date("2026-01-20") }
])

db.orders.aggregate([
  // compute a line total and a month label, keep other fields:
  { $set: {
      lineTotal: { $multiply: ["$price", "$qty"] },
      month: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
      tier: { $cond: [ { $gt: [ { $multiply: ["$price", "$qty"] }, 20 ] }, "big", "small" ] }
  } },
  // then group per customer, collecting distinct products and total spend:
  { $sort: { createdAt: 1 } },
  { $group: {
      _id: "$customer",
      spend: { $sum: "$lineTotal" },
      firstProduct: { $first: "$product" },
      products: { $addToSet: "$product" }
  } },
  // finally, shape the output:
  { $project: { _id: 0, customer: "$_id", spend: 1, firstProduct: 1, products: 1 } }
])
```

The pipeline computes per-line values (`$set`), rolls them up per customer (`$group`), and presents a
clean shape (`$project`).

# Real World Analogy

If `$group` is the tallying bench, these stages are the **finishing and packaging stations**.
`$project` is **repackaging** — you put only the chosen items into a clean new box and discard the
rest. `$set` is **adding a sticker** to the existing box without unpacking it — everything that was
there stays, plus your new label (the computed field). `$unset` is **peeling a sticker off**. And the
expression operators are the **tools on the bench** — a calculator (`$multiply`), a label printer
(`$concat`), and a decision chart (`$cond`) — that produce each new value.

# Examples

## Example 1 — Basic: compute a field with `$set`

```javascript
db.cart.aggregate([
  { $set: { total: { $multiply: ["$price", "$qty"] } } }
])
```

**Why this works:** `$set` adds `total` to each document while leaving `price`, `qty`, and everything
else intact — exactly what "add a computed field" should do.

## Example 2 — Real-world: format output for a report

```javascript
db.users.aggregate([
  { $project: {
      _id: 0,
      fullName: { $concat: ["$first", " ", "$last"] },
      email: { $toLower: "$email" },
      status: { $ifNull: ["$status", "unknown"] }
  } }
])
```

**Why this works:** `$project` builds exactly the columns a report needs — a joined name, a normalized
email, and a default for missing status — and drops internal fields by not listing them.

## Example 3 — Pitfall: `$project` when you meant `$set`

```javascript
// Intent: just add a discountedPrice field.
db.products.aggregate([
  { $project: { discountedPrice: { $multiply: ["$price", 0.9] } } }
])
// Result: documents now have ONLY _id and discountedPrice — name, price, etc. are gone!
```

**Why this bites:** `$project` is selective, so unlisted fields (`name`, `price`, `category`)
disappear. To *add* a field and keep the rest, use `$set`:
`{ $set: { discountedPrice: { $multiply: ["$price", 0.9] } } }`.

# Common Mistakes

- **Using `$project` to add one field.** It drops everything you didn't list — use `$set`.
- **Wrong operand form.** Comparison/arithmetic in expressions take an **array**:
  `{ $gt: ["$a", 5] }`, not `{ $gt: { a: 5 } }`.
- **Using `$first`/`$last` without a preceding `$sort`.** Their result is order-dependent.
- **Forgetting `_id` in `$project`.** It's included unless you set `_id: 0`.
- **Recomputing values.** Compute once with `$set`, then reference the field downstream.

# Best Practices

- Use **`$set`/`$addFields`** to enrich, **`$project`** to finalize the shape, **`$unset`** to drop.
- Compute a value **once** with `$set`, then reuse the field in later stages.
- Sort **before** `$group` when using **`$first`/`$last`**.
- Prefer purpose-built operators (**`$ifNull`**, **`$dateToString`**) over hand-rolled `$cond`.

# Summary

- **`$project`** selects and computes (drops unlisted fields); **`$set`/`$addFields`** add/overwrite
  while keeping the rest; **`$unset`** removes fields.
- **Expression operators** — arithmetic (`$multiply`), string (`$concat`), conditional (`$cond`,
  `$ifNull`), and date (`$dateToString`) — build computed values.
- Comparison/arithmetic expressions take **array** operands: `{ $gt: ["$price", 100] }`.
- Extra **`$group`** accumulators include **`$first`/`$last`** (order-dependent), **`$push`**, and
  **`$addToSet`**.
- Choose **`$set`** to augment and **`$project`** to finalize output shape.

# Flash Cards

Q: What is the key difference between `$project` and `$addFields`/`$set`?
A: `$project` is selective — fields you don't list (or compute) are dropped. `$set`/`$addFields` adds or overwrites fields while keeping all the others.

Q: How do you add a computed `total` field without losing the document's other fields?
A: Use `$set` (or `$addFields`): `{ $set: { total: { $multiply: ["$price", "$qty"] } } }` — it augments rather than selects.

Q: How are operands written for comparison/arithmetic operators inside expressions?
A: As an array of operands, e.g. `{ $gt: ["$price", 100] }` or `{ $multiply: ["$price", "$qty"] }`.

Q: What does `$cond` do and what are its arguments?
A: It's an if-then-else expression taking `[condition, thenValue, elseValue]`, returning one value or the other based on the condition.

Q: Why must `$sort` precede `$group` when you use `$first` or `$last`?
A: `$first`/`$last` return the first/last document in each group by stream order, so the result is only meaningful if you sorted the stream beforehand.

Q: Which operator gives a default value when a field is missing or null?
A: `$ifNull`, e.g. `{ $ifNull: ["$nickname", "$name"] }` returns `$name` when `$nickname` is absent or null.

# Exercises

### Easy
Given documents with `price` and `qty`, write a `$set` stage that adds a `total` field
(`price * qty`) while keeping all original fields. Then write a `$project` that returns only `name`
and `total`.

### Medium
Build a pipeline that adds a `displayName` (`first` + space + `last`), a lowercased `email`, and a
`tier` field that is "gold" when `spend > 1000` else "standard" (use `$cond`). Explain why you'd use
`$set` here rather than `$project`.

### Challenging
You have orders with a `createdAt` date. Produce monthly revenue: add a `month` field with
`$dateToString` (format "%Y-%m"), group by it summing a computed line total, and sort chronologically.
Explain where you compute the line total and why computing it once with `$set` is cleaner than
repeating the multiplication.

# Further Reading

- MongoDB Manual — *`$project`*: <https://www.mongodb.com/docs/manual/reference/operator/aggregation/project/>
- MongoDB Manual — *`$addFields` / `$set`*: <https://www.mongodb.com/docs/manual/reference/operator/aggregation/set/>
- MongoDB Manual — *Aggregation Expression Operators*: <https://www.mongodb.com/docs/manual/reference/operator/aggregation/>
- MongoDB Manual — *`$cond`*: <https://www.mongodb.com/docs/manual/reference/operator/aggregation/cond/>
