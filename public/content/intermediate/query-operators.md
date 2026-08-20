---
id: lesson-09
slug: query-operators
title: "Query Operators in Depth"
level: intermediate
order: 9
duration: 22
tags:
  - operators
  - comparison
  - logical
  - elemmatch
  - exists
summary: "A thorough tour of MongoDB's query operators — comparison ($gt, $in, $ne), logical ($and, $or, $not, $nor), element ($exists, $type), evaluation ($regex, $expr), and array operators ($all, $elemMatch, $size) — with the syntax rules that keep complex filters correct."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Use the **comparison** operators, including `$in` and `$nin`.
- Combine conditions with the **logical** operators `$and`, `$or`, `$nor`, and `$not`.
- Test field presence and type with **`$exists`** and **`$type`**.
- Query arrays precisely with **`$all`**, **`$elemMatch`**, and **`$size`**.

# Why It Matters

Real questions are rarely "field equals value". You need ranges, alternatives, "any of these",
"field is missing", and "an array element that satisfies several conditions at once". MongoDB's query
operators express all of this — but each has a precise placement rule. Learn the rules once and you
can build filters of any complexity with confidence.

# Concept Explanation

### Comparison operators

These go **inside** a field and compare its value:

| Operator | Meaning | Example |
| -------- | ------- | ------- |
| `$eq` | equals | `{ age: { $eq: 30 } }` (same as `{ age: 30 }`) |
| `$ne` | not equal | `{ status: { $ne: "banned" } }` |
| `$gt` / `$gte` | greater / ≥ | `{ price: { $gt: 5 } }` |
| `$lt` / `$lte` | less / ≤ | `{ price: { $lte: 20 } }` |
| `$in` | matches any in a list | `{ role: { $in: ["admin", "editor"] } }` |
| `$nin` | matches none in a list | `{ role: { $nin: ["banned"] } }` |

`$in` is the clean way to say "equals any of these values" — prefer it over a big `$or` of
equalities.

### Logical operators

- **`$and`** / **`$or`** / **`$nor`** each take an **array of condition documents**.
- **`$not`** wraps a **single operator expression** and negates it.

```javascript
// OR: premium users OR anyone who spent over 100
db.users.find({ $or: [ { tier: "premium" }, { spend: { $gt: 100 } } ] })

// AND is usually implicit, but $and is needed for two conditions on the SAME field:
db.products.find({ $and: [ { price: { $gt: 5 } }, { price: { $lt: 20 } } ] })
// (equivalently: { price: { $gt: 5, $lt: 20 } })

// NOT: price is NOT greater than 100 (i.e. <= 100, or missing)
db.products.find({ price: { $not: { $gt: 100 } } })
```

You rarely write `$and` because listing fields already ANDs them — but you need it when the **same
field** carries two conditions that can't both be keys in one object, or when combining `$or`
clauses.

### Element operators: `$exists` and `$type`

```javascript
db.users.find({ phone: { $exists: true } })    // documents that HAVE a phone field
db.users.find({ phone: { $exists: false } })   // documents MISSING a phone field
db.users.find({ zip:   { $type: "string" } })  // zip stored as a string
```

`$exists` tests **presence** of a field (regardless of value, including `null`). `$type` matches the
field's **BSON type** — invaluable when a collection has mixed types (e.g. some `zip` values are
numbers, some strings).

### Evaluation: `$regex` and `$expr`

```javascript
db.users.find({ name: { $regex: /^a/i } })      // name starts with 'a' (case-insensitive)
db.orders.find({ $expr: { $gt: ["$spent", "$budget"] } })  // compare two fields
```

- **`$regex`** matches strings by pattern. Anchored patterns (`/^prefix/`) can use an index; an
  unanchored or case-insensitive regex usually scans.
- **`$expr`** lets you use **aggregation expressions** in a query — notably to compare **two fields
  of the same document** to each other, which a plain filter can't do.

### Array operators

When a field is an array, these ask precise questions:

- **`$all`** — the array contains **all** of the listed values (order/others don't matter):
  `{ tags: { $all: ["office", "wanted"] } }`.
- **`$size`** — the array has exactly N elements: `{ tags: { $size: 3 } }`.
- **`$elemMatch`** — **a single array element** matches **all** the given sub-conditions at once.

`$elemMatch` is the subtle, important one. Consider scores stored as an array:

```javascript
// Document: { name: "Ada", scores: [ 45, 82 ] }
db.students.find({ scores: { $gt: 50, $lt: 90 } })
// MATCHES: 82 satisfies $lt:90 and 45 satisfies $gt:50 — but from DIFFERENT elements!

db.students.find({ scores: { $elemMatch: { $gt: 50, $lt: 90 } } })
// Requires ONE element between 50 and 90 (82 qualifies) — the usually-intended meaning.
```

Without `$elemMatch`, multiple conditions on an array field can be satisfied by **different
elements**. With `$elemMatch`, they must all be satisfied by the **same** element. For arrays of
embedded documents, `$elemMatch` is almost always what you want.

# Key Terminology

- **`$in` / `$nin`** — match any / none of a list of values.
- **`$or` / `$and` / `$nor`** — combine an array of condition documents.
- **`$not`** — negate a single operator expression.
- **`$exists`** — test whether a field is present.
- **`$type`** — match a field's BSON type.
- **`$elemMatch`** — require one array element to satisfy all given sub-conditions.

# Options and Trade-offs

| Decision | Option A | Option B | How to choose |
| -------- | -------- | -------- | ------------- |
| "Any of these values" | `$or` of equalities | `$in` | Use `$in` — shorter and clearer for one field. |
| Two conditions, same field | Repeat via `$and` | One object `{ $gt, $lt }` | The single object is simplest; use `$and` when keys would collide. |
| Array element criteria | Bare multi-condition on the array | `$elemMatch` | Use `$elemMatch` when conditions must hold for the *same* element. |
| Case-insensitive text | `$regex` with `i` | Collation / text index | Regex is easy but often scans; collation or a text index scales better. |

# Worked Example

```javascript
use shop
db.products.insertMany([
  { name: "Mug",   price: 9.99, tags: ["kitchen"],          reviews: [ { stars: 5 } ] },
  { name: "Pen",   price: 1.50, tags: ["office", "wanted"], reviews: [ { stars: 2 }, { stars: 4 } ] },
  { name: "Chair", price: 49.0, tags: ["office"],           color: "green" }
])

// Comparison + $in
db.products.find({ price: { $gte: 2, $lte: 50 }, tags: { $in: ["office"] } })  // Pen, Chair

// $or
db.products.find({ $or: [ { price: { $lt: 2 } }, { tags: "kitchen" } ] })       // Mug, Pen

// $exists (which products have a color field?)
db.products.find({ color: { $exists: true } })                                  // Chair

// $all (must have BOTH tags)
db.products.find({ tags: { $all: ["office", "wanted"] } })                       // Pen

// $elemMatch on embedded array (one review with 3-5 stars)
db.products.find({ reviews: { $elemMatch: { stars: { $gte: 3, $lte: 5 } } } })   // Mug, Pen
```

# Real World Analogy

Query operators are the **advanced-search filters** on a shopping site. Comparison operators are the
**price slider** ("$5–$20"). `$in` is a set of **checkboxes** ("Brand: A, B, or C"). `$or` is
"match **any** of these filter groups"; the implicit AND is "match **all** the checked filters".
`$exists` is "only show items that **have** a photo". And `$elemMatch` is the careful shopper's
requirement: "a **single** review that is both recent **and** 5 stars" — not one recent review and a
*separate* 5-star one.

# Examples

## Example 1 — Basic: `$in` beats a pile of `$or`s

```javascript
db.users.find({ country: { $in: ["FR", "DE", "ES"] } })
```

**Why this works:** `$in` says "country is any of these three" in one clause — clearer and shorter
than `{ $or: [ { country: "FR" }, { country: "DE" }, { country: "ES" } ] }`.

## Example 2 — Real-world: `$elemMatch` on order line items

```javascript
// orders have items: [ { sku, qty, price }, ... ]
db.orders.find({ items: { $elemMatch: { sku: "A1", qty: { $gte: 2 } } } })
```

Finds orders containing **one line item** that is both SKU "A1" **and** quantity ≥ 2.

**Why this works:** `$elemMatch` ties both conditions to the *same* array element, so it won't
falsely match an order with SKU "A1" at qty 1 plus a different item at qty 5.

## Example 3 — Pitfall: multi-condition array without `$elemMatch`

```javascript
// scores: [ 45, 82 ]
db.students.find({ scores: { $gt: 90 } })                    // no match (nothing > 90) — fine
db.students.find({ scores: { $gt: 50, $lt: 48 } })           // MATCHES! 82 > 50 and 45 < 48
```

**Why this bites:** the two conditions were satisfied by **different** elements (82 and 45), so the
document matches even though no single score is both > 50 and < 48. Wrap them in `$elemMatch` to
require one element to satisfy both.

# Common Mistakes

- **Multi-condition array filters without `$elemMatch`.** Different elements can satisfy different
  conditions, matching documents you didn't intend.
- **Giving `$or`/`$and` a single object instead of an array.** They take an **array** of condition
  documents.
- **Confusing `$ne`/`$nin` with "field missing".** `$exists: false` tests absence; `$ne` still
  matches documents that lack the field in some cases — be explicit.
- **Relying on unanchored/`i` regex at scale.** It scans; prefer anchored patterns, collation, or a
  text index.
- **Using `$where`.** It runs arbitrary JavaScript, is slow, and is a security risk — use real
  operators or `$expr`.

# Best Practices

- Prefer **`$in`** over long `$or` chains for one field.
- Use **`$elemMatch`** whenever multiple conditions must hold for the **same** array element.
- Use **`$exists`/`$type`** to defend against missing fields and mixed types.
- Keep filters **index-friendly**: anchored regex, equality before ranges, avoid `$where`.

# Summary

- **Comparison** (`$gt`, `$in`, `$ne`, …) go inside a field; **`$in`** is the clean "any of" match.
- **Logical** operators `$or`/`$and`/`$nor` take an **array**; **`$not`** negates one expression.
- **`$exists`** tests presence; **`$type`** tests BSON type.
- **`$expr`** compares two fields of the same document; **`$regex`** matches text patterns.
- Array operators: **`$all`** (contains all), **`$size`** (exact length), and **`$elemMatch`** (one
  element satisfies all sub-conditions).

# Flash Cards

Q: What is the difference between `{ scores: { $gt: 50, $lt: 90 } }` and `{ scores: { $elemMatch: { $gt: 50, $lt: 90 } } }` on an array?
A: The first can be satisfied by different array elements (one > 50, another < 90); `$elemMatch` requires a single element to satisfy both conditions.

Q: When should you use `$in` instead of `$or`?
A: When testing one field against several possible values — `{ role: { $in: [...] } }` is shorter and clearer than an `$or` of equalities.

Q: What do `$or`, `$and`, and `$nor` expect as their argument?
A: An array of condition documents, e.g. `{ $or: [ {a:1}, {b:2} ] }`.

Q: How do you find documents that are missing a field entirely?
A: `{ field: { $exists: false } }` matches documents that do not have the field.

Q: What does `$expr` enable that a normal filter cannot?
A: Using aggregation expressions in a query — most importantly, comparing two fields of the same document to each other, e.g. `{ $expr: { $gt: ["$spent", "$budget"] } }`.

Q: What does `{ tags: { $all: ["office", "wanted"] } }` match?
A: Documents whose `tags` array contains both "office" and "wanted" (and possibly more), in any order.

# Exercises

### Easy
Write filters using `$in`, `$gte`/`$lte` (a range), and `$exists` against a `products` collection.
State in words what each one matches.

### Medium
Given orders with an `items` array of `{ sku, qty }` objects, write one query that finds orders
containing an item with sku "X1" and qty ≥ 3 using `$elemMatch`, and explain why the same query
without `$elemMatch` could return the wrong orders.

### Challenging
Build a single filter for "active users who are either premium OR have spent over 500, and who have a
verified email field present". Use `$and`, `$or`, and `$exists` together, and explain why the outer
`$and` (or implicit AND) is needed to combine the `$or` with the other conditions.

# Further Reading

- MongoDB Manual — *Query and Projection Operators*: <https://www.mongodb.com/docs/manual/reference/operator/query/>
- MongoDB Manual — *`$elemMatch` (query)*: <https://www.mongodb.com/docs/manual/reference/operator/query/elemMatch/>
- MongoDB Manual — *`$in`*: <https://www.mongodb.com/docs/manual/reference/operator/query/in/>
- MongoDB Manual — *`$expr`*: <https://www.mongodb.com/docs/manual/reference/operator/query/expr/>
