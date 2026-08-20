---
id: lesson-16
slug: update-operators-arrays
title: "Update Operators and Working with Arrays"
level: intermediate
order: 16
duration: 21
tags:
  - arrays
  - push
  - pull
  - positional
  - arrayfilters
summary: "Modifying arrays inside documents — adding elements with $push and $addToSet, removing them with $pull and $pop, updating specific elements with the positional operators $, $[], and $[<id>] plus arrayFilters, and bounding an array's growth with $push and $slice."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Add and remove array elements with **`$push`**, **`$addToSet`**, **`$pull`**, and **`$pop`**.
- Update a **specific** array element with the positional operators **`$`**, **`$[]`**, and
  **`$[<identifier>]`**.
- Target elements by condition using **`arrayFilters`**.
- Keep an array **bounded** with **`$push` + `$slice`**.

# Why It Matters

Arrays are everywhere in documents — a user's roles, an order's line items, a post's comments. Adding
to them, removing from them, and — the tricky part — updating *one particular element in place* are
daily operations. MongoDB's array update operators do all of this atomically on the server, so you
never have to read a document, edit an array in your app, and write it back (a pattern that races and
loses updates).

# Concept Explanation

### Adding elements: `$push` and `$addToSet`

```javascript
db.users.updateOne({ _id: 1 }, { $push: { roles: "editor" } })          // append (allows duplicates)
db.users.updateOne({ _id: 1 }, { $addToSet: { roles: "editor" } })      // add only if not present
```

- **`$push`** appends an element (duplicates allowed).
- **`$addToSet`** appends only if the value **isn't already** in the array — a set-like add.

Push several at once with **`$each`**:

```javascript
db.users.updateOne({ _id: 1 }, { $push: { scores: { $each: [82, 91, 77] } } })
```

### Removing elements: `$pull` and `$pop`

```javascript
db.users.updateOne({ _id: 1 }, { $pull: { roles: "editor" } })          // remove all "editor"
db.posts.updateOne({ _id: 9 }, { $pull: { tags: { $in: ["spam", "old"] } } }) // remove by condition
db.users.updateOne({ _id: 1 }, { $pop: { scores: 1 } })                 // remove LAST (1) or FIRST (-1)
```

- **`$pull`** removes **every** element matching a value or a condition.
- **`$pop`** removes one element from an **end**: `1` = last, `-1` = first.

### Updating an element in place: positional operators

This is the subtle part. To change a field of an array element, you can't just use dot notation with a
literal index for dynamic cases — you use a **positional operator**:

- **`$`** — the **first** array element that matched the **query filter**. The array field *must*
  appear in the filter.

```javascript
// items: [ { sku: "A", qty: 1 }, { sku: "B", qty: 5 } ]
db.orders.updateOne(
  { _id: 7, "items.sku": "A" },              // filter must reference the array
  { $set: { "items.$.qty": 3 } }             // $ = the element that matched sku "A"
)
```

- **`$[]`** — **all** elements of the array.

```javascript
db.orders.updateOne({ _id: 7 }, { $inc: { "items.$[].qty": 1 } })  // +1 to every item's qty
```

- **`$[<identifier>]`** with **`arrayFilters`** — **every element matching a condition** you name:

```javascript
db.orders.updateOne(
  { _id: 7 },
  { $set: { "items.$[cheap].onSale": true } },
  { arrayFilters: [ { "cheap.qty": { $lte: 2 } } ] }  // elements whose qty <= 2
)
```

Summary: `$` updates the **first matched** element, `$[]` updates **all**, and `$[<id>]` +
`arrayFilters` updates **all that match a condition**.

You *can* use a **literal index** when you truly know it: `{ $set: { "items.0.qty": 9 } }` sets the
first element's `qty` — but positional operators are safer when the position isn't fixed.

### Bounding an array: `$push` + `$slice`

To keep an array from growing without limit (recall the data-modeling anti-pattern), combine `$push`
with **`$slice`** to keep only the last N:

```javascript
db.users.updateOne(
  { _id: 1 },
  { $push: { recent: { $each: [newItem], $slice: -10 } } }  // keep only the last 10
)
```

You can also `$sort` within the `$push` before slicing, e.g. keep the top-N by score.

# Key Terminology

- **`$push` / `$addToSet`** — append an element / append only if absent.
- **`$pull` / `$pop`** — remove matching elements / remove one from an end.
- **`$` (positional)** — the first array element that matched the query filter.
- **`$[]` (all-positional)** — every element of the array.
- **`$[<identifier>]` + `arrayFilters`** — every element matching a named condition.
- **`$each` / `$slice`** — push multiple / cap the array length.

# Options and Trade-offs

| Goal | Operator | Note |
| ---- | -------- | ---- |
| Append, duplicates OK | `$push` | Order preserved. |
| Append unique only | `$addToSet` | Ignores if already present. |
| Remove by value/condition | `$pull` | Removes **all** matches. |
| Remove one from an end | `$pop` | `1` last, `-1` first. |
| Update the matched element | `$` | Filter must reference the array field. |
| Update all elements | `$[]` | No filter needed. |
| Update elements by condition | `$[<id>]` + `arrayFilters` | Most flexible. |
| Keep last N | `$push` + `$slice` | Bounds growth. |

# Worked Example

```javascript
use shop
db.carts.insertOne({
  _id: 1, user: "Ada",
  items: [ { sku: "A", qty: 1, price: 10 }, { sku: "B", qty: 2, price: 3 } ],
  tags: ["new"]
})

// Add a tag only if not already present:
db.carts.updateOne({ _id: 1 }, { $addToSet: { tags: "priority" } })

// Increase the quantity of the item with sku "A":
db.carts.updateOne({ _id: 1, "items.sku": "A" }, { $inc: { "items.$.qty": 2 } })
// items[A].qty is now 3

// Mark every cheap item (price <= 5) on sale:
db.carts.updateOne(
  { _id: 1 },
  { $set: { "items.$[cheap].onSale": true } },
  { arrayFilters: [ { "cheap.price": { $lte: 5 } } ] }
)
// item B (price 3) gets onSale: true

// Remove any item with sku "B":
db.carts.updateOne({ _id: 1 }, { $pull: { items: { sku: "B" } } })
```

Every change happened atomically inside the one document — no read-modify-write in app code.

# Real World Analogy

Editing an array is like **updating a checklist inside a folder**. `$push` **adds a line** to the
bottom; `$addToSet` adds a line **only if it's not already there** (no duplicate "buy milk"). `$pull`
**crosses out every line** that says a certain thing; `$pop` **tears off the top or bottom line**. The
positional `$` is "update **the line I just found** when searching" — you had to *find* it (the query
filter) to point at it. `$[]` is "update **every** line", and `arrayFilters` is "update **every line
matching this rule**". And `$slice` is a folder with a **fixed number of pages** — add a new page and
the oldest falls out.

# Examples

## Example 1 — Basic: add unique, remove by value

```javascript
db.users.updateOne({ _id: 1 }, { $addToSet: { skills: "mongodb" } })   // no duplicate
db.users.updateOne({ _id: 1 }, { $pull: { skills: "cobol" } })         // remove it
```

**Why this works:** `$addToSet` keeps the skills list duplicate-free, and `$pull` removes a value
wherever it appears — both atomic, both without touching other fields.

## Example 2 — Real-world: update one line item's quantity

```javascript
db.orders.updateOne(
  { _id: 42, "items.sku": "WIDGET" },
  { $inc: { "items.$.qty": 1 } }
)
```

**Why this works:** the filter matches the order *and* the array element by `sku`; the positional `$`
then points `$inc` at exactly that element's `qty` — no risk of bumping the wrong line.

## Example 3 — Pitfall: forgetting the array in the filter for `$`

```javascript
// WRONG: $ has nothing to match against — the filter doesn't reference items
db.orders.updateOne({ _id: 42 }, { $set: { "items.$.qty": 1 } })
// Error: The positional operator did not find the match needed from the query.
```

**Why this bites:** the positional `$` refers to "the element the **query** matched", so the array
field (`items.sku`, `items._id`, …) **must** appear in the filter. Add the condition that identifies
the element, or use `$[]`/`arrayFilters` instead.

# Common Mistakes

- **Using `$` without the array in the filter.** `$` needs a matched element from the query.
- **Expecting `$pull` to remove one element.** It removes **all** matches; use `$pop` for a single
  end element.
- **Reaching for read-modify-write.** Array operators change the document atomically on the server —
  use them.
- **Hard-coding an index for a dynamic element.** Use `$` / `arrayFilters` when the position isn't
  fixed.
- **Letting arrays grow forever.** Cap them with `$push` + `$slice` for bounded lists.

# Best Practices

- Use **`$addToSet`** for sets (no duplicates), **`$push`** when duplicates/order matter.
- Update specific elements with **`$` / `$[<id>]` + `arrayFilters`** instead of app-side edits.
- Ensure the **array field is in the filter** whenever you use the positional **`$`**.
- Keep growing arrays **bounded** with **`$slice`** (and consider referencing instead — see data
  modeling).

# Summary

- Add with **`$push`** (duplicates OK) or **`$addToSet`** (unique); use **`$each`** for many.
- Remove with **`$pull`** (all matches) or **`$pop`** (one from an end).
- Update in place with **`$`** (first matched — needs the array in the filter), **`$[]`** (all), or
  **`$[<id>]` + `arrayFilters`** (matching elements).
- Bound growth with **`$push` + `$slice`** to keep only the last N.
- All array updates are **atomic** on the single document — no read-modify-write needed.

# Flash Cards

Q: What is the difference between `$push` and `$addToSet`?
A: `$push` always appends the element (duplicates allowed); `$addToSet` appends only if the value isn't already in the array (set-like, no duplicates).

Q: What does `$pull` remove, and how is it different from `$pop`?
A: `$pull` removes every array element matching a value or condition; `$pop` removes a single element from an end (`1` = last, `-1` = first).

Q: What does the positional `$` operator refer to, and what must the query include?
A: The first array element that matched the query filter; the array field must appear in the filter (e.g. `{ "items.sku": "A" }`) for `$` to know which element to update.

Q: How do you update every array element that matches a condition?
A: Use the filtered positional operator `$[<identifier>]` together with `arrayFilters`, e.g. `$set: { "items.$[cheap].onSale": true }` with `arrayFilters: [ { "cheap.price": { $lte: 5 } } ]`.

Q: How do you keep an array bounded to its most recent N elements on each push?
A: Combine `$push` with `$each` and `$slice`, e.g. `{ $push: { recent: { $each: [x], $slice: -10 } } }` keeps only the last 10.

Q: Why prefer array update operators over reading a document, editing the array, and writing it back?
A: The operators modify the array atomically on the server, avoiding the race conditions and lost updates of a read-modify-write cycle.

# Exercises

### Easy
On a document with a `tags` array, use `$addToSet` to add a tag (twice — observe no duplicate), then
`$pull` to remove a tag. Confirm the final array.

### Medium
Given an `orders` document with an `items` array of `{ sku, qty }`, write an update that increments
the `qty` of the item whose `sku` is "A1" using the positional `$`. Then write the incorrect version
that omits the array from the filter and explain the error it produces.

### Challenging
A user document keeps a `recentlyViewed` array that must never exceed 20 entries, newest last. Write
the update that pushes a new item and trims to the last 20, and explain why this is safer than
fetching the array, editing it in your app, and saving it back.

# Further Reading

- MongoDB Manual — *Array Update Operators*: <https://www.mongodb.com/docs/manual/reference/operator/update-array/>
- MongoDB Manual — *`$` (positional)*: <https://www.mongodb.com/docs/manual/reference/operator/update/positional/>
- MongoDB Manual — *`$[<identifier>]` (filtered positional)*: <https://www.mongodb.com/docs/manual/reference/operator/update/positional-filtered/>
- MongoDB Manual — *`$push` with `$slice`*: <https://www.mongodb.com/docs/manual/reference/operator/update/slice/>
