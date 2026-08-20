---
id: lesson-02
slug: documents-and-bson
title: "Documents, BSON, and Data Types"
level: beginner
order: 2
duration: 18
tags:
  - bson
  - data-types
  - objectid
  - _id
  - documents
summary: "What a MongoDB document really is — a BSON record, not plain JSON — the extra data types BSON adds (ObjectId, Date, Decimal128, and more), the required and immutable _id field with its auto-generated ObjectId, and the size and shape limits every document must respect."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Explain the difference between **JSON** and **BSON** and why MongoDB uses BSON.
- Identify the common **BSON data types** and when to use each.
- Describe the **`_id`** field's rules and what an **ObjectId** actually contains.
- State the key document **limits** (size and nesting) and design within them.

# Why It Matters

A document is the thing you create, read, update, and delete in MongoDB — so knowing exactly what a
document *is* underpins everything else. If you think MongoDB stores plain JSON, you will be
surprised when a whole number comes back as a special integer type, or when two "equal-looking"
dates don't match. Understanding **BSON** and the **`_id`** field now prevents a whole category of
confusing bugs later.

# Concept Explanation

### JSON that you see, BSON that is stored

You *write* documents in a JSON-like syntax, but MongoDB *stores* them as **BSON** — short for
**Binary JSON**. BSON is a binary-encoded format that represents the same field-value structure as
JSON while adding two things JSON lacks: a **richer set of types** and a design tuned for fast
traversal and storage.

Because pure JSON only has strings, numbers, booleans, arrays, objects, and null, MongoDB and its
tools use **Extended JSON** to *display* BSON types that JSON can't express. That's why `mongosh`
shows things like `ObjectId('...')` and `ISODate('...')` — it is showing you a BSON value in a
readable form.

### The BSON types you'll use most

| Type | Example in `mongosh` | Use it for |
| ---- | -------------------- | ---------- |
| String | `"Ada"` | Text (UTF-8). |
| Double | `9.99` | Floating-point numbers. |
| Int32 / Int64 | `NumberInt(5)` / `NumberLong(5)` | Whole numbers (32- or 64-bit). |
| Decimal128 | `NumberDecimal("9.99")` | Exact decimals — money, where rounding matters. |
| Boolean | `true` | Yes/no flags. |
| Date | `ISODate("2026-01-01")` | A point in time (stored as milliseconds since the Unix epoch). |
| ObjectId | `ObjectId("...")` | Unique identifiers, the default for `_id`. |
| Array | `[1, 2, 3]` | Ordered lists of values. |
| Object (embedded doc) | `{ city: "London" }` | Nested structure. |
| Null | `null` | A present field with no value. |

A subtle but important point: numbers typed directly in `mongosh` (like `42`) default to a
**Double**. When you need an exact integer or exact decimal, use the explicit constructors
(`NumberInt`, `NumberLong`, `NumberDecimal`). For money, prefer **Decimal128** — binary floating
point can't represent values like `0.1` exactly.

### The `_id` field

Every document has a field named **`_id`** that is its **primary key**. Three rules never change:

1. **`_id` is required** — every document has one.
2. **`_id` is unique** within its collection — no two documents share it.
3. **`_id` is immutable** — once set, you cannot change it.

If you don't provide `_id` when inserting, the driver or server **generates one for you** as an
**ObjectId**. You *may* supply your own `_id` of almost any type (a number, a string) as long as it
is unique.

### What an ObjectId is

An **ObjectId** is a compact 12-byte identifier — not a random UUID. As of the current specification
its 12 bytes are:

```text
| 4 bytes: timestamp | 5 bytes: random value | 3 bytes: incrementing counter |
   (seconds since the Unix epoch)
```

The leading timestamp means ObjectIds are **roughly ordered by creation time**, and you can recover
that time with `ObjectId.getTimestamp()`. (An older, pre-3.4 layout used a machine identifier and
process id instead of the random value — you may see that described online, but it is no longer the
current format, so don't rely on an ObjectId encoding a machine or MAC address.)

### Document limits

- **Maximum BSON document size: 16 MB.** A single document can't exceed this, which is a deliberate
  nudge away from unbounded documents.
- **Maximum nesting depth: 100 levels** of embedded documents/arrays.
- **Field names** are strings and must be unique within a document. Avoid names that start with `$`
  or contain `.`; historically these were reserved, and even where the server now permits them they
  confuse queries and tools.

# Key Terminology

- **BSON** — Binary JSON: the binary format MongoDB stores documents in, with more types than JSON.
- **Extended JSON** — a text representation used to display BSON types (like `ObjectId`, `ISODate`)
  that plain JSON can't show.
- **`_id`** — the required, unique, immutable primary key of every document.
- **ObjectId** — the default 12-byte `_id` value: timestamp + random + counter.
- **Decimal128** — a BSON type for exact decimals (e.g. money), avoiding floating-point rounding.
- **Double** — the default numeric type for numbers typed in the shell.

# Options and Trade-offs

| Decision | Option A | Option B | How to choose |
| -------- | -------- | -------- | ------------- |
| `_id` value | Let MongoDB generate an ObjectId | Supply your own (e.g. an email, a UUID) | Use ObjectId unless you have a natural, guaranteed-unique key you'll query by. |
| Money field | Store as Double (`19.99`) | Store as Decimal128 (`NumberDecimal("19.99")`) | Use Decimal128 for money — Doubles can't represent many decimals exactly. |
| Whole numbers | Plain `5` (a Double) | `NumberInt(5)` / `NumberLong(5)` | Use explicit int types when the value must be an integer or interoperate with typed code. |
| Big blobs (images) | Embed as Binary in the document | Store the file elsewhere, keep a reference | Keep large binaries out of documents; the 16 MB cap and read cost make references better. |

# Worked Example

Insert a document without an `_id`, then inspect what MongoDB generated:

```javascript
db.people.insertOne({ name: "Ada", joined: new Date() })

db.people.findOne({ name: "Ada" })
```

`mongosh` shows something like:

```text
{
  _id: ObjectId('66a3f1c2e8b4a2f1c9d5e7a0'),
  name: 'Ada',
  joined: ISODate('2026-08-20T09:14:58.221Z')
}
```

You never typed `_id` — MongoDB created an ObjectId. And `new Date()` became a BSON **Date**
(`ISODate`), not a string. You can extract the ObjectId's creation time:

```javascript
db.people.findOne({ name: "Ada" })._id.getTimestamp()
```

# Real World Analogy

Think of BSON as a **shipping container with a packing list**, and JSON as a **handwritten note**.
The note can say "3 boxes, one book, some cash", but it can't tell customs the exact currency or the
precise weight. The container labels every item with a proper *type* — this is a `Date`, this is an
exact `Decimal`, this is a unique `ObjectId` serial number — so machines can handle it quickly and
unambiguously. You still read a friendly summary (Extended JSON), but what's shipped is the
fully-typed container (BSON).

# Examples

## Example 1 — Basic: typed values round-trip

```javascript
db.demo.insertOne({
  title: "Widget",
  price: NumberDecimal("19.99"),
  quantity: NumberInt(5),
  addedAt: new Date()
})
```

The price stays an exact decimal, the quantity is a true 32-bit integer, and `addedAt` is a Date —
each keeps its type when you read it back.

**Why this works:** choosing the right BSON type up front means values behave correctly in
comparisons, sorting, and arithmetic later.

## Example 2 — Real-world: a natural key as `_id`

For a table of countries, the ISO code is already unique, so use it directly:

```javascript
db.countries.insertOne({ _id: "FR", name: "France", capital: "Paris" })
```

Now `db.countries.findOne({ _id: "FR" })` is a fast primary-key lookup, and you've saved a separate
`code` field.

**Why this works:** when you already have a guaranteed-unique, query-friendly identifier, using it as
`_id` removes redundancy and gives you a free unique index.

## Example 3 — Pitfall: money as a Double

```javascript
db.orders.insertOne({ item: "Coffee", price: 0.1 })
db.orders.insertOne({ item: "Tea",    price: 0.2 })
// Summing 0.1 + 0.2 in floating point yields 0.30000000000000004, not 0.3
```

**Why this bites:** Doubles are binary floating point and can't represent many base-10 decimals
exactly, so sums and comparisons drift. Store money as **Decimal128** (`NumberDecimal("0.10")`) to
keep it exact.

# Common Mistakes

- **Thinking MongoDB stores plain JSON.** It stores BSON; `mongosh` merely *displays* Extended JSON.
- **Using Doubles for money.** Use `NumberDecimal` (Decimal128) to avoid rounding errors.
- **Trying to change `_id`.** It's immutable — insert a new document instead if you must.
- **Assuming an ObjectId is random or encodes your machine.** It's timestamp + random + counter in
  the current spec, ordered by time.
- **Building unbounded documents.** The 16 MB cap is real; design so single documents stay small.

# Best Practices

- Pick the **BSON type that matches the meaning**: Decimal128 for money, Date for time, Int for
  counts.
- Let MongoDB generate the **ObjectId** unless you have a natural unique key to use as `_id`.
- Keep documents **well under 16 MB**; store big binaries elsewhere and reference them.
- Remember `_id` is **indexed automatically** — design queries to use it for fast lookups.

# Summary

- MongoDB stores documents as **BSON** (Binary JSON), which adds types JSON lacks.
- `mongosh` shows BSON as **Extended JSON** (`ObjectId(...)`, `ISODate(...)`).
- Every document has a required, unique, **immutable `_id`**; unset, it becomes an **ObjectId**.
- An **ObjectId** is 12 bytes: timestamp + random + counter — time-ordered, not a random UUID.
- Documents max out at **16 MB** and **100 levels** of nesting; use **Decimal128** for money.

# Flash Cards

Q: What is BSON and why does MongoDB use it?
A: BSON is Binary JSON — the binary format MongoDB stores documents in. It adds types JSON lacks (ObjectId, Date, Decimal128, typed integers) and is tuned for fast storage and traversal.

Q: What are the three unchanging rules of the `_id` field?
A: Every document has one (required), it is unique within the collection, and it is immutable once set.

Q: What does an ObjectId contain, in the current specification?
A: 12 bytes — a 4-byte timestamp (seconds since the epoch), a 5-byte random value, and a 3-byte incrementing counter — so ObjectIds are roughly time-ordered.

Q: What is the maximum size of a single BSON document?
A: 16 MB. Documents larger than that are not allowed, which discourages unbounded document growth.

Q: Why store money as Decimal128 instead of a Double?
A: Doubles are binary floating point and can't represent many decimals exactly (0.1 + 0.2 ≠ 0.3), so money can drift; Decimal128 stores exact base-10 decimals.

Q: Why does `mongosh` show `ISODate('...')` instead of a plain string for a date?
A: Because the value is a BSON Date, not a string; Extended JSON displays it as `ISODate(...)` so the type is visible.

# Exercises

### Easy
List five BSON types and, for each, a value it would store (e.g. Decimal128 → a product price). Note
which type a plain `42` becomes by default in `mongosh`.

### Medium
In `mongosh`, insert a document with a `price` as `NumberDecimal`, a `count` as `NumberInt`, and a
`createdAt` as `new Date()`. Read it back and confirm each field keeps its type. Then call
`._id.getTimestamp()` and explain what it returns.

### Challenging
Explain why you might choose a custom string `_id` for a `users` collection keyed by email, and one
concrete downside of that choice (hint: what happens if a user changes their email, given that `_id`
is immutable?).

# Further Reading

- MongoDB Manual — *Documents*: <https://www.mongodb.com/docs/manual/core/document/>
- MongoDB Manual — *BSON Types*: <https://www.mongodb.com/docs/manual/reference/bson-types/>
- MongoDB Manual — *ObjectId*: <https://www.mongodb.com/docs/manual/reference/method/ObjectId/>
- BSON specification: <https://bsonspec.org/>
