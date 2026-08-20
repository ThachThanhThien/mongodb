---
id: lesson-12
slug: data-modeling
title: "Data Modeling: Embedding vs. Referencing"
level: intermediate
order: 12
duration: 22
tags:
  - data-modeling
  - embedding
  - referencing
  - schema-design
  - cardinality
summary: "The central design decision in MongoDB — whether to embed related data inside a document or reference it by _id and join later — driven by how data is accessed together, the relationship's cardinality, document growth against the 16 MB cap, and how often the data changes."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Contrast **embedding** and **referencing** as ways to model relationships.
- Apply the guiding rule: **data accessed together should be stored together**.
- Use **cardinality** (one-to-few, one-to-many, one-to-squillions) to guide the choice.
- Recognize when **duplication** is an acceptable trade for read speed, and when it isn't.

# Why It Matters

In a relational database, modeling is mostly mechanical: normalize into tables, join at query time.
In MongoDB you have a real choice, and it shapes performance more than any index: do you **embed**
related data in one document, or **reference** it and fetch separately? Get this right and common
reads become a single fast lookup; get it wrong and you fight document bloat or a storm of extra
queries. This is the lesson that separates "MongoDB as a JSON dump" from "MongoDB modeled well".

# Concept Explanation

### The two shapes

**Embedding** nests related data inside the parent document:

```json
{
  "_id": 1, "name": "Ada",
  "addresses": [
    { "label": "home", "city": "London" },
    { "label": "work", "city": "Cambridge" }
  ]
}
```

**Referencing** stores a link (usually the related document's `_id`) and keeps the data in another
collection:

```json
// users
{ "_id": 1, "name": "Ada" }
// orders
{ "_id": 101, "userId": 1, "total": 42.0 }
```

To read the referenced data you run a second query, or join with **`$lookup`** in an aggregation
(covered later).

### The guiding principle

> **Data that is accessed together should be stored together.**

If you almost always read a user *and* their addresses in the same breath, embed the addresses — one
read returns everything. If you rarely need a user's full order history when you fetch the user,
reference the orders so a user read stays small.

### Cardinality decides a lot

Think about **how many** related items there are:

- **One-to-few** (a user's 2–3 addresses): **embed**. The array stays small and is read with the
  parent.
- **One-to-many** (a blog post's dozens of comments): **embed** if bounded and read together, or
  **reference** if comments are numerous, paged, or written independently.
- **One-to-squillions** (a server's millions of log lines): **reference** — never embed an unbounded,
  ever-growing list. It would blow past the **16 MB** document limit and make every parent read huge.

**Many-to-many** (students ↔ courses): usually **reference** on one or both sides, since embedding
would duplicate a lot and be hard to keep consistent.

### Embedding vs. referencing: the trade-offs

**Embedding wins when:**

- The data is read together (locality → one read, no join).
- Updates to the whole thing are **atomic** (single-document writes are atomic).
- The embedded data is **bounded** and doesn't grow without limit.

**Embedding hurts when:**

- The document grows unbounded (arrays that only ever append) → risks the 16 MB cap and slows every
  read of the parent.
- The same data is embedded in many places and must stay in sync (duplication).

**Referencing wins when:**

- The related data is **large**, **accessed independently**, or **shared** (many-to-many).
- It changes often and you don't want to update many copies.

**Referencing hurts when:**

- You constantly need both together, paying for an extra query/join each time.

### Duplication is allowed — on purpose

Relational instinct says "never duplicate data". The document model deliberately relaxes this:
**denormalization** (storing a copy of some fields where they're read) can turn a join into a single
read. For example, an order might embed the product's *name and price at purchase time* — a snapshot
that both avoids a join and is *correct* to freeze (the price then shouldn't change if the catalog
price later does). The cost is that duplicated data can drift; only duplicate values that are stable
or that you have a plan to keep consistent.

### A quick decision guide

```text
Do you almost always read them together?  ── yes ──▶ lean EMBED
        │ no
        ▼
Is the related set unbounded / very large? ── yes ─▶ REFERENCE
        │ no
        ▼
Is it shared / many-to-many / updated a lot? ─ yes ▶ REFERENCE
        │ no
        ▼
                 EMBED (bounded, read together)
```

There is no universally correct answer — the *access pattern* is the deciding input, so design the
schema around your queries, not the other way around.

# Key Terminology

- **Embedding** — nesting related data inside the parent document.
- **Referencing** — linking to related data (by `_id`) stored in another collection.
- **Cardinality** — how many related items exist (one-to-few / many / squillions).
- **Denormalization** — deliberately duplicating some fields to avoid a join.
- **`$lookup`** — the aggregation stage that joins referenced data (later lesson).
- **Unbounded array** — an embedded array that grows without limit — an anti-pattern.

# Options and Trade-offs

| Concern | Embedding | Referencing | How to choose |
| ------- | --------- | ----------- | ------------- |
| Reads | One read, no join | Extra query/`$lookup` | Read-together data → embed. |
| Growth | Risks 16 MB if unbounded | Scales independently | Unbounded/large → reference. |
| Consistency | Atomic single-doc updates | Update one copy | Frequently-changing shared data → reference. |
| Duplication | May duplicate | Avoids duplication | Duplicate only stable/snapshot values. |
| Relationship | One-to-few | One-to-many/squillions, many-to-many | Cardinality guides it. |

# Worked Example

Model a blog. **Comments** on a post are usually read *with* the post and are moderate in number, so
embed them — but if a post could attract thousands, reference instead.

```json
// EMBED comments (bounded, read with the post):
{
  "_id": 42, "title": "Why documents?", "body": "...",
  "comments": [
    { "author": "Grace", "text": "Great post!", "at": "2026-01-02" },
    { "author": "Alan",  "text": "Clear!",       "at": "2026-01-03" }
  ]
}
```

**Authors**, by contrast, are shared across many posts and edited independently, so reference them:

```json
// posts reference the author by _id
{ "_id": 42, "title": "Why documents?", "authorId": 7 }
// authors live once, edited in one place
{ "_id": 7, "name": "Ada Lovelace", "bio": "..." }
```

You might also **denormalize** the author's display name onto the post (`"authorName": "Ada
Lovelace"`) so a post list doesn't need a join — accepting that a name change means updating the
copies.

# Real World Analogy

Embedding vs. referencing is **stapling vs. cross-referencing** in a paper filing system. If a
customer's contact card always travels with their notes, you **staple** them together — one grab
gets everything (embedding). But the company's shared **price list** shouldn't be stapled into every
order; you keep **one master price list** and each order **refers** to it (referencing) — otherwise a
price change means re-stapling thousands of orders. And sometimes you deliberately **write the price
onto the order** at purchase time (denormalization): it's a snapshot you *want* frozen, even though
it duplicates the catalog.

# Examples

## Example 1 — Basic: embed one-to-few

```json
{ "_id": 1, "name": "Ada", "phones": [ { "type": "mobile", "num": "555-1" } ] }
```

**Why this works:** a person has a handful of phone numbers, always read with the person and bounded
in size — a textbook embed.

## Example 2 — Real-world: reference one-to-squillions

```json
// Don't embed millions of log lines in a 'server' document.
{ "_id": "srv-1", "name": "web-01" }                 // servers
{ "serverId": "srv-1", "level": "error", "at": "..." } // logs (separate, unbounded)
```

**Why this works:** log lines grow without limit; embedding them would burst the 16 MB cap and make
every server read enormous. Referencing keeps servers small and logs scalable.

## Example 3 — Pitfall: the unbounded embedded array

```json
// events grow forever inside one user document:
{ "_id": 1, "name": "Ada", "events": [ /* ...and it never stops growing... */ ] }
```

**Why this bites:** the document swells toward 16 MB, every read of the user drags the whole history
along, and updates rewrite a giant document. Move `events` to their own collection and reference the
user.

# Common Mistakes

- **Embedding unbounded arrays.** Ever-growing embedded lists risk the 16 MB cap and slow every
  parent read.
- **Referencing data you always read together.** Paying for a join on every read that could have been
  one embed.
- **Modeling by entity, not by query.** Design around your **access patterns**, not a relational
  habit.
- **Duplicating volatile data.** Denormalize only stable or snapshot values, or keep a plan to sync
  copies.
- **Assuming there's one right answer.** The best model depends on how the data is used.

# Best Practices

- Start from your **queries**: model so the common reads are single, small documents.
- **Embed** bounded, read-together data; **reference** large, shared, or unbounded data.
- Let **cardinality** guide you (few → embed; squillions → reference).
- **Denormalize deliberately** — duplicate only stable/snapshot fields, and know how you'll keep them
  consistent.

# Summary

- MongoDB models relationships by **embedding** or **referencing** — a design choice, not a default.
- The guiding rule: **data accessed together should be stored together**.
- **Cardinality** matters: one-to-few → embed; one-to-squillions/many-to-many → reference.
- Avoid **unbounded embedded arrays**; they threaten the 16 MB cap and bloat reads.
- **Denormalization** (duplication) is a valid trade for read speed — for stable or snapshot data.

# Flash Cards

Q: What is the single guiding principle for choosing embed vs. reference?
A: Data that is accessed together should be stored together — embed what you read together, reference what you read independently.

Q: When should you embed related data?
A: When it's bounded, read together with the parent, and benefits from single-read locality and atomic single-document updates (e.g. one-to-few relationships).

Q: When should you reference instead of embed?
A: When the related data is large, unbounded (one-to-squillions), shared/many-to-many, or changes independently — so the parent document stays small and the data scales.

Q: Why are unbounded embedded arrays an anti-pattern?
A: They grow toward the 16 MB document limit and make every read of the parent document larger and slower; such data belongs in its own referenced collection.

Q: Is duplicating data ever acceptable in MongoDB?
A: Yes — deliberate denormalization duplicates stable or snapshot fields to avoid a join and speed reads, as long as the data is stable or you have a plan to keep copies consistent.

Q: What mostly determines the best schema in MongoDB?
A: The application's access patterns (how you read and write the data), not the entities alone — you model around your queries.

# Exercises

### Easy
For each pair, say whether you'd embed or reference and why: (a) a user and their 2 mailing
addresses; (b) a product and its 500,000 sales records; (c) a blog post and its author.

### Medium
Design two schemas for an e-commerce "order": one that embeds each line item's product name and price
as a snapshot, and one that references products by `_id`. List one advantage of each, and explain why
the snapshot copy of the price is often the *correct* thing to freeze.

### Challenging
A social app stores users and the posts they "like". Likes can number in the millions per popular
post. Propose a data model (which side references which, or a separate collection), justify it using
cardinality and access patterns, and identify one query that your model makes cheap and one it makes
expensive.

# Further Reading

- MongoDB Manual — *Data Modeling*: <https://www.mongodb.com/docs/manual/data-modeling/>
- MongoDB Manual — *Embedded Data vs. References*: <https://www.mongodb.com/docs/manual/data-modeling/concepts/embedding-vs-references/>
- MongoDB — *Building with Patterns* (schema design patterns): <https://www.mongodb.com/blog/post/building-with-patterns-a-summary>
- *MongoDB: The Definitive Guide, 3rd Edition* (Bradshaw, Brazil & Chodorow, O'Reilly), ch. 8 (Designing Your Application's Data).
