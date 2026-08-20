---
id: lesson-13
slug: schema-validation
title: "Schema Validation with JSON Schema"
level: intermediate
order: 13
duration: 20
tags:
  - schema-validation
  - jsonschema
  - validator
  - bsontype
  - collmod
summary: "How to enforce structure on a flexible-schema collection using $jsonSchema — declaring required fields, types, and value constraints; choosing validationLevel and validationAction; adding validation to an existing collection with collMod; and why validation complements, not contradicts, MongoDB's flexibility."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Attach a **`$jsonSchema`** validator to a collection.
- Declare **`required`** fields, **`bsonType`** constraints, and value rules (ranges, enums,
  patterns).
- Tune **`validationLevel`** and **`validationAction`** to control strictness.
- Add or change validation on an **existing** collection with **`collMod`**.

# Why It Matters

MongoDB's flexible schema is great for evolving data, but "anything goes" is dangerous for the fields
your application *depends on*. Schema validation lets you say "every order **must** have a numeric
`total` and a `status` from this list" — catching bad writes at the database, the last line of
defense, no matter which app or script inserts them. It's how you get relational-style guarantees
exactly where you want them, while keeping flexibility everywhere else.

# Concept Explanation

### Validation is opt-in per collection

By default a collection accepts any document. You add a **validator** — a rule every insert and
update must satisfy. The recommended way is **`$jsonSchema`**, which describes the allowed shape.

```javascript
db.createCollection("orders", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["customerId", "total", "status"],
      properties: {
        customerId: { bsonType: "objectId" },
        total:      { bsonType: "decimal", minimum: 0, description: "must be a non-negative decimal" },
        status:     { enum: ["pending", "paid", "shipped", "cancelled"] },
        notes:      { bsonType: "string", maxLength: 500 }
      },
      additionalProperties: true
    }
  }
})
```

Now an insert missing `total`, or with `status: "weird"`, is rejected.

### The keywords you'll use most

- **`bsonType`** — the BSON type: `"object"`, `"string"`, `"int"`, `"double"`, `"decimal"`, `"bool"`,
  `"date"`, `"objectId"`, `"array"`. (Use **`bsonType`**, not JSON `type`, so you can require true
  BSON types like `objectId` and `date`.)
- **`required`** — an array of field names that **must** be present.
- **`properties`** — per-field rules (nested schemas).
- **`enum`** — the value must be one of a fixed list.
- **`minimum` / `maximum`** — numeric bounds.
- **`minLength` / `maxLength` / `pattern`** — string length and regex constraints.
- **`items`** — a schema each array element must satisfy.
- **`additionalProperties`** — whether fields not listed in `properties` are allowed (`true` keeps
  flexibility; `false` locks the shape).

### Strictness: level and action

Two options control *when* and *how* validation fires:

- **`validationAction`**: `"error"` (default) **rejects** invalid writes; `"warn"` **allows** them but
  logs a warning (useful while rolling out validation).
- **`validationLevel`**: `"strict"` (default) validates **all** inserts and updates; `"moderate"`
  validates inserts and updates to documents that **already satisfy** the schema, but leaves existing
  invalid documents alone (useful when adding validation to messy legacy data).

```javascript
db.createCollection("orders", {
  validator: { $jsonSchema: { /* ... */ } },
  validationAction: "warn",       // log, don't block (during rollout)
  validationLevel: "moderate"     // don't trip over legacy documents
})
```

### Adding validation to an existing collection

Use **`collMod`** (collection modify) to attach or change a validator without recreating the
collection:

```javascript
db.runCommand({
  collMod: "orders",
  validator: { $jsonSchema: { bsonType: "object", required: ["total"], properties: {
    total: { bsonType: "decimal", minimum: 0 }
  } } },
  validationLevel: "moderate"
})
```

Existing documents aren't re-checked immediately; validation applies to future writes (and, under
`strict`, to any update of an existing document).

### Validation complements flexibility

Validation doesn't turn MongoDB into a rigid relational database. You choose **which** fields to
constrain and leave the rest free (`additionalProperties: true`). You can start permissive
(`warn`/`moderate`) and tighten over time. It's guardrails where you need them, not a straitjacket
everywhere.

# Key Terminology

- **Validator** — the rule (`$jsonSchema`) every write to a collection must satisfy.
- **`$jsonSchema`** — the JSON-Schema-based validator syntax MongoDB recommends.
- **`bsonType`** — a field's required BSON type in a schema (e.g. `"objectId"`, `"decimal"`).
- **`required`** — the list of fields a document must contain.
- **`validationAction`** — `"error"` (reject) or `"warn"` (log) on invalid writes.
- **`validationLevel`** — `"strict"` (all writes) or `"moderate"` (spare existing invalid docs).
- **`collMod`** — the command to add/change validation on an existing collection.

# Options and Trade-offs

| Decision | Option A | Option B | How to choose |
| -------- | -------- | -------- | ------------- |
| Enforce structure? | No validator (fully flexible) | `$jsonSchema` validator | Add validation for fields the app depends on. |
| On invalid write | `error` (reject) | `warn` (log) | `error` in production; `warn` while rolling out. |
| Existing messy data | `strict` | `moderate` | `moderate` to avoid tripping over legacy documents. |
| Extra fields | `additionalProperties: true` | `false` | `true` keeps flexibility; `false` locks the exact shape. |

# Worked Example

```javascript
use shop
db.createCollection("products", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["name", "price"],
      properties: {
        name:  { bsonType: "string", minLength: 1 },
        price: { bsonType: "decimal", minimum: 0 },
        tags:  { bsonType: "array", items: { bsonType: "string" } }
      }
    }
  }
})

// Valid: has name and a non-negative decimal price
db.products.insertOne({ name: "Mug", price: NumberDecimal("9.99"), tags: ["kitchen"] })

// Rejected: missing 'price'
db.products.insertOne({ name: "Pen" })
// -> Document failed validation

// Rejected: price is a string, not a decimal
db.products.insertOne({ name: "Pad", price: "cheap" })
// -> Document failed validation
```

The database now guarantees every product has a name and a valid price — regardless of which client
wrote it.

# Real World Analogy

Schema validation is the **bouncer at the door** of a collection. Most of the venue is come-as-you-are
(flexible schema), but the bouncer checks a short list of rules before letting a document in: "you
must have ID (`required`), your age field must be a real number (`bsonType`), and your ticket must be
one of these types (`enum`)." You can run the bouncer in **warn** mode (note who'd be turned away but
let them in) while you test the policy, then switch to **error** mode to actually enforce it. And
you can hire the bouncer for an already-open venue (`collMod`) without shutting down.

# Examples

## Example 1 — Basic: require fields and types

```javascript
db.createCollection("users", {
  validator: { $jsonSchema: {
    bsonType: "object",
    required: ["email"],
    properties: { email: { bsonType: "string", pattern: "@" } }
  } }
})
db.users.insertOne({ name: "Ada" })   // rejected: missing email
```

**Why this works:** `required` guarantees `email` is present and `pattern` insists it contains an
`@`, so malformed users can't get in.

## Example 2 — Real-world: constrain a status to an enum

```javascript
db.orders.insertOne({ customerId: ObjectId(), total: NumberDecimal("10"), status: "paid" })     // ok
db.orders.insertOne({ customerId: ObjectId(), total: NumberDecimal("10"), status: "done" })      // rejected
```

**Why this works:** an `enum` on `status` stops typos and invalid states from ever being stored,
which keeps downstream code (that switches on status) safe.

## Example 3 — Pitfall: `type` instead of `bsonType`

```javascript
// Trying to require an ObjectId, but using JSON 'type':
properties: { customerId: { type: "objectId" } }   // WRONG: 'objectId' isn't a JSON type
// Correct:
properties: { customerId: { bsonType: "objectId" } }
```

**Why this bites:** JSON Schema's `type` only knows JSON types (string, number, object, …), so it
can't express BSON types like `objectId`, `decimal`, or `date`. Use **`bsonType`** for those, or your
constraint won't mean what you intended.

# Common Mistakes

- **Using `type` when you need `bsonType`.** BSON types (objectId, decimal, date) require `bsonType`.
- **Turning on `strict`/`error` over legacy data.** Existing invalid documents can block updates; use
  `moderate`/`warn` while migrating.
- **Forgetting `additionalProperties`.** Leaving it default may allow more than you think; set it
  intentionally.
- **Over-constraining.** Validating every field defeats the flexibility you chose MongoDB for —
  constrain what matters.
- **Assuming existing documents get re-validated.** Validators apply to writes, not retroactively to
  data already stored.

# Best Practices

- Validate the **fields your app depends on** (presence, type, allowed values), leave the rest
  flexible.
- Prefer **`$jsonSchema`** with **`bsonType`** for accurate BSON-type constraints.
- Roll out with **`warn`/`moderate`**, then tighten to **`error`/`strict`** once data is clean.
- Use **`collMod`** to evolve validators without recreating collections.

# Summary

- Collections are flexible by default; add a **`$jsonSchema`** **validator** to enforce structure.
- Declare **`required`** fields, **`bsonType`** constraints, and value rules (`enum`, `minimum`,
  `pattern`).
- **`validationAction`** (`error`/`warn`) and **`validationLevel`** (`strict`/`moderate`) tune
  strictness.
- Use **`collMod`** to add/change validation on an existing collection; it applies to future writes.
- Validation **complements** flexibility — guardrails where you need them, freedom elsewhere.

# Flash Cards

Q: What is a collection validator and how do you usually express one?
A: A rule every insert and update must satisfy; the recommended form is a `$jsonSchema` describing required fields, types, and value constraints.

Q: Why use `bsonType` instead of JSON Schema's `type` in a MongoDB validator?
A: `type` only knows JSON types, so it can't require BSON types like `objectId`, `decimal`, or `date`; `bsonType` can.

Q: What is the difference between validationAction "error" and "warn"?
A: "error" (default) rejects invalid writes; "warn" allows them but logs a warning — useful while rolling out validation.

Q: What does validationLevel "moderate" do?
A: It validates inserts and updates to documents that already satisfy the schema, but leaves existing invalid documents alone — handy when adding validation to legacy data.

Q: How do you add validation to a collection that already exists?
A: Run the `collMod` command with a `validator` (and optionally validationLevel/Action); it applies to future writes without recreating the collection.

Q: Does schema validation contradict MongoDB's flexible schema?
A: No — it complements it. You constrain only the fields you choose (keeping others flexible via additionalProperties) and can tighten rules gradually.

# Exercises

### Easy
Create a `books` collection whose validator requires a string `title` and an integer `year`. Insert a
valid book and one missing `title`, and observe which is rejected.

### Medium
Write a validator for `orders` that requires `total` (a non-negative decimal) and `status` (one of
"pending", "paid", "shipped"). Then insert an order with `status: "done"` and explain, from the
schema, exactly why it's rejected.

### Challenging
You must add validation to an existing `users` collection that has some legacy documents missing an
`email`. Describe a safe rollout: which `validationLevel` and `validationAction` you'd start with, how
you'd find and fix the legacy documents, and when you'd switch to strict enforcement.

# Further Reading

- MongoDB Manual — *Schema Validation*: <https://www.mongodb.com/docs/manual/core/schema-validation/>
- MongoDB Manual — *`$jsonSchema`*: <https://www.mongodb.com/docs/manual/reference/operator/query/jsonSchema/>
- MongoDB Manual — *Specify JSON Schema Validation*: <https://www.mongodb.com/docs/manual/core/schema-validation/specify-json-schema/>
- MongoDB Manual — *`collMod`*: <https://www.mongodb.com/docs/manual/reference/command/collMod/>
