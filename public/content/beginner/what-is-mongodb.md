---
id: lesson-01
slug: what-is-mongodb
title: "What Is MongoDB?"
level: beginner
order: 1
duration: 16
tags:
  - foundations
  - nosql
  - documents
  - database
  - overview
summary: "What MongoDB is — an open-source document database that stores data as flexible, JSON-like documents grouped into collections — how that differs from relational tables, the vocabulary you will use throughout the course, and an honest look at when a document database is and is not the right tool."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Explain what a **document database** is and what makes MongoDB one.
- Map MongoDB's vocabulary (**document**, **collection**, **database**) onto the relational terms you may already know.
- Describe a **flexible schema** and why it is a design choice, not the absence of one.
- Give an **honest** account of when MongoDB fits a problem and when it does not.

# Why It Matters

Almost every application needs to store and retrieve data. For decades the default answer was a
**relational database** — data split into rigid tables of rows and columns. MongoDB offers a
different shape: it stores whole **documents** that look like the objects your code already uses.
That shift changes how you model data, query it, and scale it. Before you type a single command, it
helps to see the big picture — what MongoDB *is*, the words the rest of this course uses, and where
its honest limits are — so every later lesson has a place to hang.

# Concept Explanation

### What MongoDB is

**MongoDB** is an open-source **document database**. Instead of storing data in tables of rows and
columns, it stores **documents** — self-describing records made of field-and-value pairs, much like
a JSON object. It is the best-known member of the **NoSQL** family ("Not Only SQL"), a loose group of
databases that store data in shapes other than relational tables. First released in 2009, it is
developed by MongoDB, Inc.

A single document might look like this:

```json
{
  "_id": 1,
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "interests": ["mathematics", "computing"],
  "address": { "city": "London", "country": "UK" }
}
```

Notice that the document holds a **list** (`interests`) and a **nested object** (`address`) directly
inside it. A relational database would usually spread that across several tables; MongoDB keeps
related data together in one place.

### The three-word vocabulary

MongoDB's data lives in a small hierarchy. If you know relational databases, the mapping is almost
one-to-one:

| Relational term | MongoDB term | What it is |
| --------------- | ------------ | ---------- |
| Database | **Database** | A container that holds collections. |
| Table | **Collection** | A group of documents (usually about one kind of thing, e.g. `users`). |
| Row / record | **Document** | One record: field-value pairs, JSON-like. |
| Column / field | **Field** | A single named value inside a document. |

So a document lives in a collection, and a collection lives in a database. You will meet these three
words in every lesson.

### Flexible schema

In a relational table, every row must have the same columns, fixed in advance. In MongoDB a
collection does **not** force every document to have the same fields — this is called a **flexible
schema** (or *dynamic schema*). One `users` document can have a `phone` field and the next can leave
it out.

This is powerful but easy to misread. A flexible schema does **not** mean "no schema" or "no design
needed". Your documents still have an implied structure that your code and queries depend on, and
MongoDB can even **enforce** a schema when you want it to (you will do this in the schema-validation
lesson). Flexibility is a tool for evolving your data over time, not an excuse to skip modeling.

### What you actually talk to

You rarely talk to MongoDB "raw". You use:

- **`mongosh`** — the MongoDB Shell, an interactive JavaScript prompt for running commands. This
  course uses it for every example.
- A **driver** — an official library for your programming language (Node.js, Python, Java, and
  more) that lets your application read and write documents.
- **MongoDB Atlas** — MongoDB's managed cloud service, where MongoDB runs the servers for you.

Under the hood a MongoDB **server** process (`mongod`) stores the data and answers queries.

# Key Terminology

- **MongoDB** — an open-source document database in the NoSQL family.
- **Document** — one record of field-value pairs, stored in a JSON-like (BSON) format.
- **Collection** — a group of documents, the rough equivalent of a table.
- **Database** — a container that holds collections.
- **Field** — a single named value inside a document.
- **NoSQL** — a broad label for databases that are not relational/SQL tables; MongoDB is the
  document-database kind.
- **Flexible (dynamic) schema** — documents in one collection need not share the same fields.
- **`mongosh`** — the interactive MongoDB Shell used to run commands.

# Options and Trade-offs

| Decision | Relational (SQL) | MongoDB (document) | How to choose |
| -------- | ---------------- | ------------------ | ------------- |
| Data shape | Rows split across fixed tables | Whole documents kept together | If your data is naturally one object with nested parts you fetch together, documents fit well. |
| Schema | Fixed, enforced up front | Flexible by default, enforceable when wanted | Rapidly changing or varied records favor flexibility; highly uniform, heavily-joined data may favor tables. |
| Relationships | Joins across tables | Embed related data, or reference by `_id` | Data accessed together → embed; large or many-to-many data → reference. |
| Guarantees | Mature multi-row transactions | Single-document atomicity, plus multi-document transactions when needed | Both support transactions today; pick by data shape and access patterns, not by "does it have transactions". |

MongoDB is **not** a universal replacement for relational databases, and it is **not** automatically
faster. It is a different shape that fits some problems better and others worse.

# Worked Example

Imagine modeling a blog post with its comments.

**Relational sketch (three tables):**

```text
posts(id, title, body, author_id)
comments(id, post_id, author, text)
authors(id, name)
```

Fetching a post with its comments means **joining** these tables.

**MongoDB sketch (one document):**

```json
{
  "_id": 42,
  "title": "Why documents?",
  "body": "A document keeps related data together...",
  "author": "Ada Lovelace",
  "comments": [
    { "author": "Grace", "text": "Great post!" },
    { "author": "Alan", "text": "Clear explanation." }
  ]
}
```

One read returns the post and its comments together, because they were **stored** together. Whether
that is the right model depends on how the comments grow and how you query them — exactly the kind of
trade-off the data-modeling lesson explores.

# Real World Analogy

Think of a **relational database as a filing cabinet** full of rigid forms: every "customer" form
has the exact same boxes, and details like orders live in a *separate* drawer, linked by a reference
number. A **document database is like a folder per customer**: inside one folder you keep everything
about that customer — their details, their notes, even a stapled list of their orders. To learn
about a customer you open one folder instead of cross-referencing several drawers. The folder is
flexible (one customer's folder can hold an extra page another's doesn't), but you still decide,
thoughtfully, what goes in each folder.

# Examples

## Example 1 — Basic: a document is just fields and values

```json
{ "_id": 1, "product": "Coffee Mug", "price": 9.99, "inStock": true }
```

This document has four fields. `price` is a number, `inStock` is a boolean, `product` is a string.
The document is the unit MongoDB stores and returns.

**Why this works:** a document is self-describing — the field names travel with the values, so you
never have to consult a separate table definition to know what a value means.

## Example 2 — Real-world: a product catalog with varied attributes

An online store sells books, shirts, and cables. In a rigid table you would need a column for every
possible attribute (`isbn`, `size`, `length_m`, …), most of them empty for any given product. In
MongoDB each product carries just the fields it needs:

```json
{ "_id": 1, "type": "book",  "title": "Dune", "isbn": "978-0441013593" }
{ "_id": 2, "type": "shirt", "title": "Logo Tee", "size": "M", "color": "green" }
```

**Why this works:** a flexible schema lets genuinely different items live in one collection without
a forest of empty columns — while your application code still knows which fields each `type` should
have.

## Example 3 — Pitfall: assuming "flexible" means "no rules"

A team stores users but lets every document invent its own field names: `email`, `Email`,
`e_mail`, `mail`. Later, a query for `{ email: ... }` silently misses half the users, because
MongoDB field names are **case-sensitive** and it never warned them.

**Why this bites:** flexibility removes the *enforcement*, not the *need* for consistency. Deciding
and documenting your field names — and optionally enforcing them with schema validation — is still
your job.

# Common Mistakes

- **Reading "NoSQL" as "no schema" or "no design".** You still model your data; MongoDB just doesn't
  force one shape by default.
- **Assuming MongoDB is always faster or always better than SQL.** It is a different tool with
  different strengths; the right choice depends on the problem.
- **Expecting SQL syntax.** MongoDB queries are documents, not `SELECT` statements — a later lesson
  covers the query language.
- **Confusing the pieces.** A *document* is a record, a *collection* is the group, a *database* is
  the container — keep them straight.

# Best Practices

- Learn the three words — **document, collection, database** — and use them precisely.
- Model data around **how you will read and write it**, not around a habit from relational design.
- Treat a flexible schema as a **tool for change**, and add **validation** where consistency
  matters.
- Reach for MongoDB when your data is document-shaped; keep an open mind about relational databases
  when it isn't.

# Summary

- **MongoDB** is an open-source **document database** in the **NoSQL** family.
- Data is organized as **documents** (JSON-like records) inside **collections** inside
  **databases**.
- A **flexible schema** means documents needn't share fields — a design choice, not the absence of
  design.
- You interact through **`mongosh`**, a **driver**, or **Atlas**, all talking to a `mongod` server.
- MongoDB fits document-shaped data well; it is not a universal or automatically faster replacement
  for relational databases.

# Flash Cards

Q: What kind of database is MongoDB?
A: An open-source document database in the NoSQL family — it stores data as JSON-like documents rather than in relational tables.

Q: How do the terms document, collection, and database relate?
A: A document (one record) lives in a collection (a group of documents), which lives in a database (a container of collections).

Q: What is the relational-to-MongoDB mapping of table and row?
A: A table maps to a collection, and a row/record maps to a document; a column maps to a field.

Q: What does "flexible schema" mean, and what does it not mean?
A: Documents in a collection need not all have the same fields; it does not mean "no schema" or that you can skip data modeling — MongoDB can even enforce a schema.

Q: Name three ways you interact with MongoDB.
A: The `mongosh` shell, an official language driver (Node.js, Python, etc.), and MongoDB Atlas (the managed cloud service) — all talking to a `mongod` server.

Q: Is MongoDB always faster or better than a relational database?
A: No — it is a different data shape that fits some problems better and others worse; it is not a universal or automatically faster replacement.

# Exercises

### Easy
Write down the MongoDB term for each of these relational words: database, table, row, column. Then
describe, in one sentence each, what a document and a collection are.

### Medium
Take something you know (a music playlist, a recipe box, a contact list) and sketch a single MongoDB
document that represents one item, including at least one nested object and one array. Label each
field's value type (string, number, boolean, array, object).

### Challenging
Pick an application you use daily and argue both sides: name one part of its data that would fit a
document model well (data usually read together) and one part that might be better relational
(highly uniform, heavily cross-referenced). Explain your reasoning in terms of how the data is
accessed.

# Further Reading

- MongoDB Manual — *Introduction to MongoDB*: <https://www.mongodb.com/docs/manual/introduction/>
- MongoDB Manual — *Databases and Collections*: <https://www.mongodb.com/docs/manual/core/databases-and-collections/>
- MongoDB Manual — *Documents*: <https://www.mongodb.com/docs/manual/core/document/>
- *MongoDB: The Definitive Guide, 3rd Edition* (Bradshaw, Brazil & Chodorow, O'Reilly), ch. 1.
