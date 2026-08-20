---
id: lesson-04
slug: databases-and-collections
title: "Databases and Collections"
level: beginner
order: 4
duration: 17
tags:
  - databases
  - collections
  - namespaces
  - naming
  - capped-collections
summary: "How MongoDB organizes data into databases and collections — how they are created lazily or explicitly, the naming rules and reserved databases, the collection namespace, the automatic _id index every collection gets, and specialized collection kinds like capped collections."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Explain how **databases** and **collections** relate and how each is created.
- Apply MongoDB's **naming rules** and avoid the reserved databases.
- Read a **namespace** (`database.collection`) and use it correctly.
- Recognize that every collection gets an automatic **`_id` index**, and know when a **capped
  collection** is useful.

# Why It Matters

Collections are where your documents live, and databases group your collections. Knowing how they're
created, named, and cleaned up keeps your data tidy and your queries pointed at the right place. A
misplaced document — inserted into the wrong collection because of a typo — is a bug that MongoDB
won't warn you about, precisely because it creates collections on demand.

# Concept Explanation

### The container hierarchy

From the outside in:

```text
MongoDB server (mongod)
└── Database        (e.g. "shop")
    └── Collection  (e.g. "products")
        └── Document (e.g. { _id: 1, name: "Mug" })
```

A **database** is a namespace that groups collections and has its own files on disk. A **collection**
is an ordered-ish group of documents — usually all about one kind of thing (`users`, `orders`,
`products`). You can have many databases on one server and many collections in one database.

### Two ways to create them

**Lazily (implicit).** The moment you write into a collection that doesn't exist, MongoDB creates
both the collection and its database:

```javascript
use shop                                   // select 'shop' (not created yet)
db.products.insertOne({ name: "Mug" })     // NOW 'shop' and 'products' exist
```

**Explicitly.** Use `createCollection` when you want to set options up front — for example schema
validation, a capped size, or a time-series configuration:

```javascript
db.createCollection("logs")
db.createCollection("events", { capped: true, size: 100000, max: 500 })
```

Most day-to-day collections are created lazily; you reach for `createCollection` when you need
options.

### Naming rules (and reserved names)

- **Database names** are case-sensitive, at most 64 bytes, and can't be empty or contain
  `/ \ . " $ * < > : | ?` or spaces. Three databases are **reserved** by the system: **`admin`**,
  **`local`**, and **`config`** — don't use them for app data.
- **Collection names** are case-sensitive, can't be empty, shouldn't contain `$`, and must not begin
  with the reserved prefix **`system.`**.

Because names are case-sensitive, `Users` and `users` are two *different* collections — a classic
source of "where did my data go?" confusion.

### Namespaces

The combination `database.collection` is called a **namespace** — for example `shop.products`. It's
the fully-qualified name of a collection. You'll see namespaces in error messages, index names, and
sharding. Keep names reasonably short and descriptive.

### Every collection has an `_id` index

When a collection is created, MongoDB automatically builds a **unique index on `_id`**. That's why
`_id` lookups are fast and why duplicates are impossible: the index enforces uniqueness. You never
create this index yourself; it's always there.

### Specialized collections (a quick map)

- **Capped collections** are fixed-size, keep **insertion order**, and automatically overwrite the
  oldest documents when full — like a circular buffer. Handy for rolling logs or recent-events
  caches where you want a bounded size.
- **Time-series collections** are optimized for timestamped measurements (metrics, sensor data).
- **Views** are read-only, computed from an aggregation over another collection.

You'll meet these again later; for now, know that a "collection" usually means an ordinary one, with
these variants available when you need them.

### Cleaning up

```javascript
db.products.drop()        // delete the 'products' collection (and its indexes)
db.dropDatabase()         // delete the CURRENT database entirely
show collections          // verify what remains
```

`drop()` and `dropDatabase()` are immediate and irreversible — check `db` first so you're on the
database you think you are.

# Key Terminology

- **Database** — a named group of collections with its own storage.
- **Collection** — a group of documents, usually about one kind of entity.
- **Namespace** — the `database.collection` fully-qualified name (e.g. `shop.products`).
- **Lazy (implicit) creation** — a database/collection springs into existence on first write.
- **Capped collection** — a fixed-size collection that preserves insertion order and overwrites the
  oldest documents when full.
- **`_id` index** — the unique index automatically created on every collection's `_id`.

# Options and Trade-offs

| Decision | Option A | Option B | How to choose |
| -------- | -------- | -------- | ------------- |
| Creating a collection | Lazily on first write | Explicit `createCollection` with options | Use explicit when you need validation, capping, or time-series options. |
| One collection vs. many | Put varied data in one collection | Split by type into separate collections | Group documents you query together; separate genuinely different entities. |
| Rolling logs | Ordinary collection + manual cleanup | Capped collection with a size cap | Capped collections self-trim to a bounded size in insertion order. |
| Database layout | One database per app | Many databases | Usually one database per application; multiple only when isolation or scaling calls for it. |

# Worked Example

Set up a small shop, inspect it, then tear it down:

```javascript
use shop
db.createCollection("products")            // explicit, no options
db.products.insertOne({ name: "Mug", price: 9.99 })
db.customers.insertOne({ name: "Ada" })    // 'customers' created lazily here

show collections                           // products, customers
db.getCollectionNames()                    // [ 'customers', 'products' ]

db.products.getIndexes()                   // shows the automatic _id index
```

Output for `getIndexes()` includes the built-in index you never created:

```text
[ { v: 2, key: { _id: 1 }, name: '_id_' } ]
```

Clean up when done:

```javascript
db.dropDatabase()                          // removes 'shop' and everything in it
```

# Real World Analogy

Think of the server as an **office building**, a database as **one floor** rented by a team, and a
collection as a **filing cabinet** on that floor. Documents are the **folders** inside a cabinet.
You can add a new cabinet just by dropping a folder where one should be (lazy creation), and every
cabinet comes with a built-in **index card drawer keyed by folder ID** (the `_id` index) so any
folder can be found instantly. Some cabinets are special: a **capped** cabinet has a fixed number of
slots and, when full, quietly removes the oldest folder to make room.

# Examples

## Example 1 — Basic: lazy creation

```javascript
use blog
db.posts.insertOne({ title: "Hello" })     // 'blog' and 'posts' created now
show dbs                                    // 'blog' now appears
```

**Why this works:** MongoDB defers creating a database/collection until there's data to store, so a
single insert is enough to bring both into being.

## Example 2 — Real-world: a capped collection for recent events

```javascript
db.createCollection("recentLogins", { capped: true, size: 1048576, max: 1000 })
```

This keeps at most ~1 MB or 1000 documents (whichever comes first), automatically dropping the
oldest as new logins arrive.

**Why this works:** a capped collection gives you a self-maintaining, bounded, insertion-ordered log
without a separate cleanup job.

## Example 3 — Pitfall: case-sensitive names create a duplicate collection

```javascript
db.Users.insertOne({ name: "Ada" })        // note the capital U
db.users.find()                            // empty! different collection
```

**Why this bites:** `Users` and `users` are distinct collections because names are case-sensitive.
The insert "worked", but into a collection you didn't mean, and your query against `users` finds
nothing. Pick a casing convention and stick to it.

# Common Mistakes

- **Typos creating phantom collections.** A misspelled collection name silently creates a new,
  empty one on write.
- **Using reserved databases.** Don't store app data in `admin`, `local`, or `config`.
- **Forgetting names are case-sensitive.** `Orders` ≠ `orders`.
- **Running `dropDatabase()` on the wrong database.** Always check `db` first — it's irreversible.

# Best Practices

- Adopt a **naming convention** (e.g. lowercase, plural collections like `users`, `orders`) and keep
  it consistent.
- Create collections **lazily** unless you need options; use `createCollection` for validation,
  capping, or time-series.
- Keep app data out of the **reserved** databases.
- Remember the **`_id` index is automatic** — you get fast primary-key lookups for free.

# Summary

- A **database** groups **collections**, which group **documents**.
- Both are created **lazily** on first write, or **explicitly** with `createCollection` for options.
- Names are **case-sensitive** with restrictions; `admin`, `local`, and `config` are reserved.
- A collection's fully-qualified name is its **namespace** (`db.collection`).
- Every collection gets an automatic **unique `_id` index**; **capped collections** offer bounded,
  insertion-ordered storage.

# Flash Cards

Q: What are the two ways a collection can be created in MongoDB?
A: Lazily (implicitly) on the first write into it, or explicitly with `db.createCollection(name, options)` when you need options like validation or capping.

Q: Which three databases are reserved by MongoDB?
A: `admin`, `local`, and `config` — don't store application data in them.

Q: What is a namespace in MongoDB?
A: The fully-qualified `database.collection` name, e.g. `shop.products`.

Q: Which index does every collection have automatically?
A: A unique index on the `_id` field, created when the collection is created — that's why `_id` lookups are fast and duplicates are impossible.

Q: What is a capped collection?
A: A fixed-size collection that keeps documents in insertion order and automatically overwrites the oldest when it fills up — useful for rolling logs.

Q: Why might `db.Users` and `db.users` cause a bug?
A: Collection names are case-sensitive, so those are two different collections; writing to one and querying the other returns nothing.

# Exercises

### Easy
List, in order, the four levels of MongoDB's container hierarchy (server → … → document). Name the
three reserved databases.

### Medium
In `mongosh`, create a database `library` with a `books` collection, insert two documents, then run
`db.books.getIndexes()`. Identify the index that exists even though you never created one, and
explain its purpose.

### Challenging
You need to store the last 500 application log lines and never let them grow unbounded. Design a
capped collection for this (choose `size`/`max`) and explain how it stays bounded automatically.
Then name one situation where a capped collection would be the *wrong* choice.

# Further Reading

- MongoDB Manual — *Databases and Collections*: <https://www.mongodb.com/docs/manual/core/databases-and-collections/>
- MongoDB Manual — *Naming Restrictions*: <https://www.mongodb.com/docs/manual/reference/limits/#naming-restrictions>
- MongoDB Manual — *Capped Collections*: <https://www.mongodb.com/docs/manual/core/capped-collections/>
- MongoDB Manual — *`db.createCollection()`*: <https://www.mongodb.com/docs/manual/reference/method/db.createCollection/>
