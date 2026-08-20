---
id: lesson-06
slug: querying-documents
title: "Reading Data: Querying with find()"
level: beginner
order: 6
duration: 20
tags:
  - find
  - read
  - query
  - findone
  - dot-notation
summary: "The R in CRUD — how to read documents with find() and findOne(), how a query filter matches by implicit equality, combining conditions with implicit AND, reaching into nested fields and arrays with dot notation, a first taste of comparison operators, and why queries are type- and case-sensitive."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Read documents with **`find()`** and **`findOne()`** using a query filter.
- Match by **equality** and combine conditions with **implicit AND**.
- Query **nested fields** and **array contents** using **dot notation**.
- Explain why queries are **type- and case-sensitive**, and use a first comparison operator.

# Why It Matters

Reading data is the operation you'll run most. MongoDB's query language is itself made of documents:
you describe *what to match* with a small filter document, and MongoDB returns everything that fits.
Once the pattern clicks — filter in, matching documents out — the rest of querying (operators,
sorting, aggregation) is just more expressive versions of the same idea.

# Concept Explanation

### `find` and `findOne`

```javascript
db.users.find()                          // all documents (a cursor)
db.users.find({ city: "London" })        // all documents where city == "London"
db.users.findOne({ email: "ada@x.com" }) // the first matching document, or null
```

- **`find(filter)`** returns a **cursor** — a pointer to the matching documents that `mongosh`
  iterates for you, showing a batch at a time (type `it` for more).
- **`findOne(filter)`** returns a **single document** (the first match) or `null` if nothing
  matches.

An **empty filter** `{}` (or no argument) matches **everything**.

### Equality is implicit

A filter field written as `{ field: value }` means "**field equals value**". You don't write an
`=` or an operator for equality:

```javascript
db.products.find({ inStock: true })      // inStock == true
db.products.find({ price: 9.99 })        // price == 9.99
```

### Multiple conditions = implicit AND

List several fields in one filter and **all** must match (logical AND):

```javascript
db.products.find({ category: "office", inStock: true })
// category == "office" AND inStock == true
```

There's no comma-means-OR here; more than one field is always AND. (OR has its own operator, `$or`,
covered in the query-operators lesson.)

### Reaching into nested documents with dot notation

To match a field inside an embedded document, use a **dotted path** in quotes:

```javascript
// Document: { name: "Ada", address: { city: "London", country: "UK" } }
db.users.find({ "address.city": "London" })
```

`"address.city"` means "the `city` field inside the `address` object". This works to any depth
(`"a.b.c"`).

> Matching the *whole* embedded document (`{ address: { city: "London", country: "UK" } }`) requires
> an **exact** match of the entire object, including field order — almost never what you want. Use
> dot notation to match specific inner fields.

### Matching values inside arrays

If a field holds an **array**, an equality filter on that field matches when the array **contains**
the value:

```javascript
// Document: { name: "Ada", tags: ["math", "computing"] }
db.users.find({ tags: "computing" })     // matches — the array contains "computing"
```

So `{ tags: "computing" }` reads as "**tags contains** computing", not "tags equals the single value
computing". (Matching whole arrays and array-specific operators come later.)

### A first comparison operator

Equality isn't enough for ranges. Comparison operators are `$`-prefixed and go **inside** the field's
value:

```javascript
db.products.find({ price: { $gt: 5 } })          // price > 5
db.products.find({ price: { $gte: 5, $lte: 20 } })// 5 <= price <= 20
db.users.find({ role: { $in: ["admin", "editor"] } })  // role is admin OR editor
```

`$gt`, `$gte`, `$lt`, `$lte`, `$ne`, `$in`, `$nin` are the common ones — the next lesson goes deep.
The key syntax to remember: the operator lives **inside** the field, as `{ field: { $op: value } }`.

### Queries are type- and case-sensitive

MongoDB matches by **exact type and case** by default:

- `{ age: "30" }` (string) does **not** match a document with `age: 30` (number).
- `{ name: "ada" }` does **not** match `name: "Ada"`.

For case-insensitive matching you use **collation** or a regular expression — but first, expect exact
matches. Many "my query returns nothing" bugs are a string-vs-number or capitalization mismatch.

### Counting

To count matches without fetching them:

```javascript
db.users.countDocuments({ city: "London" })   // exact count of matches
```

# Key Terminology

- **Query filter** — the document describing which documents to match (e.g. `{ city: "London" }`).
- **Cursor** — the iterable pointer to results returned by `find()`.
- **`findOne`** — returns the first matching document, or `null`.
- **Implicit equality** — `{ field: value }` means "field equals value".
- **Implicit AND** — multiple fields in one filter must all match.
- **Dot notation** — `"a.b"` addresses a nested field (or, with an index, array elements).

# Options and Trade-offs

| Decision | Option A | Option B | How to choose |
| -------- | -------- | -------- | ------------- |
| One vs. many | `findOne` | `find` (cursor) | Use `findOne` when you want a single document; `find` for a set. |
| Nested match | Dot notation `"a.b"` | Whole-object equality `{ a: {...} }` | Use dot notation — whole-object equality requires exact field order. |
| Range vs. equality | `{ f: v }` | `{ f: { $gt: v } }` | Use comparison operators for ranges; equality for exact values. |
| Case sensitivity | Exact (default) | Collation / regex | Default is exact and fast; use collation/regex only when you truly need case-insensitivity. |

# Worked Example

```javascript
use shop
db.products.insertMany([
  { name: "Mug",   price: 9.99,  tags: ["kitchen"],          spec: { color: "green" } },
  { name: "Pen",   price: 1.50,  tags: ["office", "wanted"], spec: { color: "black" } },
  { name: "Chair", price: 49.0,  tags: ["office"],           spec: { color: "green" } }
])

db.products.find({ "spec.color": "green" })        // Mug and Chair (nested field)
db.products.find({ tags: "office" })               // Pen and Chair (array contains)
db.products.find({ price: { $lt: 10 } })           // Mug and Pen (price < 10)
db.products.findOne({ name: "Chair" })             // the single Chair document
db.products.countDocuments({ tags: "office" })     // 2
```

Note that `{ tags: "office" }` matched documents whose `tags` **array contains** "office", and
`{ "spec.color": "green" }` reached inside the embedded `spec` object.

# Real World Analogy

A `find` filter is like a **"wanted" description handed to a librarian**. You don't hand over the
book; you hand over a description — "green cover, in the office section" — and the librarian returns
**every** book that fits. Add more details to the description and you narrow the results (that's
implicit AND). Dot notation is like saying "the *author's city* is London" — pointing at a detail
nested inside each record. And the librarian is **literal**: ask for "ada" and you won't get "Ada";
ask for the number 30 and a shelf label reading the text "30" won't count.

# Examples

## Example 1 — Basic: equality and findOne

```javascript
db.users.insertMany([{ name: "Ada", active: true }, { name: "Alan", active: false }])
db.users.find({ active: true })       // Ada
db.users.findOne({ name: "Alan" })    // the Alan document
```

**Why this works:** `{ active: true }` is implicit equality, and `findOne` returns just the first
match — perfect for looking up one known record.

## Example 2 — Real-world: filtering a catalog

```javascript
db.products.find({ category: "office", price: { $lte: 20 }, inStock: true })
```

This finds in-stock office products costing 20 or less — three conditions combined with implicit AND,
one of them a range via `$lte`.

**Why this works:** real filters stack an equality match, a boolean flag, and a numeric range in one
small document, and MongoDB returns exactly the intersection.

## Example 3 — Pitfall: number stored as a string

```javascript
db.orders.insertOne({ item: "Mug", qty: "3" })   // qty is a STRING "3"
db.orders.find({ qty: 3 })                        // returns NOTHING
db.orders.find({ qty: "3" })                      // matches — types agree
```

**Why this bites:** queries are type-sensitive, so the number `3` never matches the string `"3"`.
The fix is to store `qty` as a number in the first place — and to remember that "no results" often
means a type or case mismatch, not "no data".

# Common Mistakes

- **Thinking multiple fields mean OR.** Multiple fields in a filter are ANDed; use `$or` for OR.
- **Type/case mismatches.** `"30"` ≠ `30`, and `"ada"` ≠ `"Ada"` by default.
- **Matching whole embedded objects.** Use dot notation for inner fields; whole-object equality
  needs exact field order.
- **Putting operators in the wrong place.** It's `{ field: { $gt: 5 } }`, not `{ $gt: { field: 5 } }`.
- **Assuming `find()` returns an array.** It returns a **cursor**; `mongosh` iterates it for you.

# Best Practices

- Start from an **empty filter** and add conditions one at a time to see their effect.
- Use **dot notation** to match nested fields and to reach into arrays.
- Match the **stored type** — keep numbers numeric so range and equality queries work.
- Use **`findOne`** for single lookups and **`countDocuments`** when you only need a count.

# Summary

- **`find(filter)`** returns a **cursor**; **`findOne(filter)`** returns one document or `null`.
- `{ field: value }` is **implicit equality**; multiple fields are **implicit AND**.
- Use **dot notation** (`"a.b"`) for nested fields; an equality filter on an array field matches when
  the array **contains** the value.
- Comparison operators live **inside** the field: `{ price: { $gt: 5 } }`.
- Queries are **type- and case-sensitive** — most "no results" bugs are a mismatch.

# Flash Cards

Q: What is the difference between `find()` and `findOne()`?
A: `find()` returns a cursor over all matching documents; `findOne()` returns just the first matching document (or `null` if none match).

Q: What does `{ category: "office", inStock: true }` mean as a filter?
A: Match documents where category equals "office" AND inStock equals true — multiple fields are combined with implicit AND.

Q: How do you match a field inside an embedded document?
A: With dot notation in quotes, e.g. `{ "address.city": "London" }` matches the `city` field inside the `address` object.

Q: What does `{ tags: "office" }` match when `tags` is an array?
A: Any document whose `tags` array contains the value "office" — an equality filter on an array field matches if the array contains the value.

Q: Why might `{ qty: 3 }` return nothing even though a document "has qty 3"?
A: Queries are type-sensitive; if `qty` is stored as the string "3", the number 3 won't match. Store it as a number, or query the matching type.

Q: Where does a comparison operator like `$gt` go in a query?
A: Inside the field's value document: `{ price: { $gt: 5 } }` means price > 5.

# Exercises

### Easy
Insert three documents into a `movies` collection with fields `title`, `year`, and `genre`. Write
queries to: find all movies, find one movie by title, and find movies where `year` is greater than
2000 (using `$gt`).

### Medium
Given documents with a nested `director` object (`{ director: { name: "...", country: "..." } }`) and
a `tags` array, write one query using dot notation to match by the director's country, and one query
that matches documents whose `tags` array contains a specific tag. Explain what each filter means.

### Challenging
You run `db.orders.find({ total: 100 })` and get no results, even though you're sure an order totals
100. List three distinct reasons this can happen (think about types, case, and nested/array shape),
and describe how you'd confirm each with a quick query.

# Further Reading

- MongoDB Manual — *Query Documents*: <https://www.mongodb.com/docs/manual/tutorial/query-documents/>
- MongoDB Manual — *Query on Embedded/Nested Documents*: <https://www.mongodb.com/docs/manual/tutorial/query-embedded-documents/>
- MongoDB Manual — *Query an Array*: <https://www.mongodb.com/docs/manual/tutorial/query-arrays/>
- MongoDB Manual — *`db.collection.find()`*: <https://www.mongodb.com/docs/manual/reference/method/db.collection.find/>
