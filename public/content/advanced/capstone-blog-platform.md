---
id: lesson-24
slug: capstone-blog-platform
title: "Capstone: Designing a Blog Platform's Data Model"
level: advanced
order: 24
duration: 24
tags:
  - capstone
  - data-modeling
  - schema-design
  - indexes
  - aggregation
summary: "A end-to-end capstone that ties the whole course together — designing the collections, embed-vs-reference decisions, indexes, validation, aggregations, and transactions for a real blog platform, so you can see how documents, CRUD, indexing, modeling, aggregation, and production concerns fit into one coherent system."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Design a **collection layout** for a real application, justifying each embed-vs-reference choice.
- Choose **indexes** (unique, compound/ESR, multikey) for the app's actual queries.
- Write the **aggregations** that power a feed, a tag cloud, and popularity ranking.
- Decide where **validation** and **transactions** belong — and where single-document atomicity
  suffices.

# Why It Matters

Every previous lesson taught one tool; this one shows how they **combine**. Designing a real system —
a blog platform with users, posts, comments, tags, and likes — forces the trade-offs to interact:
your modeling choices decide your indexes, your indexes decide your query performance, and your
consistency needs decide where a transaction is warranted. Working through it end to end is how the
pieces become a mental model you can apply to your own projects.

# Concept Explanation

### The application

A blog platform needs: **users** who write **posts**; posts carry **tags** and accumulate
**comments** and **likes**. The core reads are: show a post with its author, list a feed of recent
posts, list a post's comments, rank popular posts, and browse by tag.

### Step 1 — Model the collections (embed vs. reference)

Apply the guiding rule — *data accessed together should be stored together* — and cardinality:

- **users** — their own collection (shared across many posts, edited independently → reference from
  posts).
- **posts** — reference the author by `authorId`, and **denormalize** `authorName` so a feed needs no
  join. **Embed `tags`** as a bounded string array. Keep **counters** (`commentCount`, `likeCount`)
  on the post as denormalized caches.
- **comments** — a **separate collection** referencing `postId`. Comments are potentially
  **unbounded** per post (one-to-many/squillions), so embedding them would risk the 16 MB cap.
- **likes** — a **separate collection**, one document per `{ postId, userId }`. Likes are
  **many-to-many** and can be huge; a unique compound index prevents double-likes.

```json
// users
{ "_id": ObjectId("...u1"), "username": "ada", "email": "ada@x.com", "bio": "…", "joinedAt": ISODate("…") }

// posts  (tags embedded; author referenced + denormalized name; counters cached)
{ "_id": ObjectId("...p1"), "authorId": ObjectId("...u1"), "authorName": "ada",
  "title": "Why documents?", "slug": "why-documents", "body": "…",
  "tags": ["mongodb", "modeling"], "status": "published",
  "createdAt": ISODate("…"), "commentCount": 2, "likeCount": 17 }

// comments  (referenced, unbounded per post)
{ "_id": ObjectId("...c1"), "postId": ObjectId("...p1"), "author": "grace",
  "text": "Great post!", "createdAt": ISODate("…") }

// likes  (one per user+post; unique index prevents duplicates)
{ "_id": ObjectId("...l1"), "postId": ObjectId("...p1"), "userId": ObjectId("...u9") }
```

### Step 2 — Index for the real queries

List the queries, then index them (unique where uniqueness matters, ESR order for filter+sort):

```javascript
// Uniqueness / identity
db.users.createIndex({ username: 1 }, { unique: true })
db.users.createIndex({ email: 1 }, { unique: true })
db.posts.createIndex({ slug: 1 }, { unique: true })          // /posts/why-documents

// Feed: published posts, newest first  (ESR: equality status, sort createdAt)
db.posts.createIndex({ status: 1, createdAt: -1 })

// An author's posts, newest first
db.posts.createIndex({ authorId: 1, createdAt: -1 })

// Browse by tag, newest first  (multikey on the embedded array)
db.posts.createIndex({ tags: 1, createdAt: -1 })

// A post's comments, oldest first
db.comments.createIndex({ postId: 1, createdAt: 1 })

// One like per user per post
db.likes.createIndex({ postId: 1, userId: 1 }, { unique: true })
```

### Step 3 — Validate what matters

Enforce the fields the app depends on, leaving room to evolve:

```javascript
db.runCommand({ collMod: "posts", validationLevel: "moderate", validator: { $jsonSchema: {
  bsonType: "object",
  required: ["authorId", "title", "slug", "status", "createdAt"],
  properties: {
    authorId: { bsonType: "objectId" },
    title:    { bsonType: "string", minLength: 1 },
    slug:     { bsonType: "string", pattern: "^[a-z0-9-]+$" },
    status:   { enum: ["draft", "published", "archived"] },
    tags:     { bsonType: "array", items: { bsonType: "string" } }
  }
} } })
```

### Step 4 — Power features with aggregation

```javascript
// Feed: newest 10 published posts, only the fields the list needs (author is denormalized — no join)
db.posts.aggregate([
  { $match: { status: "published" } },
  { $sort: { createdAt: -1 } },
  { $limit: 10 },
  { $project: { title: 1, slug: 1, authorName: 1, tags: 1, likeCount: 1, commentCount: 1 } }
])

// Tag cloud: count posts per tag
db.posts.aggregate([
  { $match: { status: "published" } },
  { $unwind: "$tags" },
  { $group: { _id: "$tags", posts: { $sum: 1 } } },
  { $sort: { posts: -1 } }
])

// A post page in one query: total likes and the comment list, via $facet
db.posts.aggregate([
  { $match: { slug: "why-documents" } },
  { $lookup: { from: "comments", localField: "_id", foreignField: "postId", as: "comments" } }
])
```

Because `authorName` is denormalized onto the post, the feed avoids a `$lookup` entirely — a modeling
choice paying off as query simplicity.

### Step 5 — Consistency: counters, transactions, and single-document atomicity

- **Adding a comment** touches two documents: insert into `comments` **and** `$inc`
  `posts.commentCount`. Two options: wrap both in a **transaction** for exactness, or treat
  `commentCount` as a **best-effort cache** and recompute occasionally. For a blog, a transaction (or
  a periodic reconciliation) is reasonable; the exactness need is modest.
- **Liking a post** should be idempotent: the **unique index** on `{ postId, userId }` makes a second
  like fail, so "like" = insert-if-absent. Pair the insert with `$inc likeCount` in a **transaction**
  so the counter matches reality, or reconcile from the `likes` count.
- **Editing a post's own fields** (title, body, tags) is a **single-document** update — already
  atomic, no transaction needed. This is the payoff of embedding `tags` and keeping post data
  together.

### Step 6 — Production posture

Deploy as a **replica set** (needed for those transactions), enable **auth** with a least-privilege
app user (`readWrite` on the blog database), require **TLS**, restrict the network, and schedule
**backups with tested restores**. Verify the hot queries with **`explain("executionStats")`** and
confirm the feed uses `IXSCAN` with no in-memory `SORT`.

# Key Terminology

- **Denormalized counter/field** — a cached value (e.g. `likeCount`, `authorName`) stored to avoid a
  join or a `count`.
- **Reference collection** — a separate collection (comments, likes) linked by an id for unbounded or
  many-to-many data.
- **Unique compound index** — enforces one document per key combination (one like per user per post).
- **Reconciliation** — periodically recomputing a cached counter from the source of truth.

# Options and Trade-offs

| Decision | Choice made | Alternative | Why |
| -------- | ----------- | ----------- | --- |
| Comments | Reference collection | Embed in post | Unbounded per post → reference (avoid 16 MB cap). |
| Tags | Embedded array | Separate collection | Bounded, read with the post → embed (multikey index). |
| Author on post | Reference + denormalized name | Reference only + `$lookup` | Denormalized name makes the feed join-free. |
| Like counter | Cached `likeCount` (+ txn/reconcile) | `countDocuments` on likes each read | Cache is far cheaper to read; reconcile for accuracy. |
| Comment insert | Transaction or best-effort counter | Ignore the counter | Match the counter to reality per the app's exactness needs. |

# Worked Example

Adding a comment, keeping the cached counter correct with a transaction:

```javascript
const session = db.getMongo().startSession()
session.withTransaction(() => {
  const blog = session.getDatabase("blog")
  blog.comments.insertOne({ postId: postId, author: "grace", text: "Great post!", createdAt: new Date() })
  blog.posts.updateOne({ _id: postId }, { $inc: { commentCount: 1 } })
})
session.endSession()
```

Liking a post, made idempotent by the unique index:

```javascript
session.withTransaction(() => {
  const blog = session.getDatabase("blog")
  blog.likes.insertOne({ postId: postId, userId: userId })     // duplicate like -> E11000, aborts
  blog.posts.updateOne({ _id: postId }, { $inc: { likeCount: 1 } })
})
```

Editing your own post — no transaction, single-document atomicity:

```javascript
db.posts.updateOne(
  { _id: postId, authorId: me },
  { $set: { title: "Why documents (revised)" }, $currentDate: { updatedAt: true } }
)
```

# Real World Analogy

Designing this schema is like **laying out a workshop before a big job**. You decide what sits on the
**main bench** because you always reach for it together (a post with its tags and counters), and what
goes on **labeled shelves** you fetch from when needed (comments, likes, users). You put **index cards**
where you actually look things up (unique slugs, a feed sorted by date), not everywhere. You add a
**bouncer** at the door of the important bins (validation), and you keep a **transaction slip** only
for the two-handed jobs that must happen together (comment + counter, like + counter) — everything a
single hand can do (editing your own post) needs no slip. The result isn't the "one true" workshop;
it's one **fitted to how you actually work** (your queries).

# Examples

## Example 1 — Basic: the feed query, index-backed

```javascript
db.posts.find({ status: "published" }).sort({ createdAt: -1 }).limit(10)
// served by { status: 1, createdAt: -1 } — IXSCAN, no in-memory SORT
```

**Why this works:** the ESR-ordered compound index matches the equality-on-status + sort-by-date
shape, so the feed is a fast, index-only traversal.

## Example 2 — Real-world: browse posts by a tag

```javascript
db.posts.find({ tags: "mongodb", status: "published" }).sort({ createdAt: -1 })
// multikey index { tags: 1, createdAt: -1 } handles the array match + sort
```

**Why this works:** `tags` is an embedded array, so a multikey index indexes each tag; the query
matches a tag and returns newest-first without scanning.

## Example 3 — Pitfall: embedding comments and hitting the cap

```json
// Anti-pattern: comments embedded in the post, growing forever
{ "_id": "p1", "title": "Viral post", "comments": [ /* 200,000 and counting... */ ] }
```

**Why this bites:** a popular post's comments grow without bound, pushing the document toward 16 MB and
making every read of the post enormous. Referencing comments in their own collection (with a
`{ postId: 1, createdAt: 1 }` index) keeps posts small and comments scalable.

# Common Mistakes

- **Embedding unbounded data** (comments, likes) — reference it instead.
- **Indexing after problems appear.** Derive indexes from the query list up front; verify with
  `explain`.
- **Trusting cached counters blindly.** Keep `likeCount`/`commentCount` correct with a transaction or
  periodic reconciliation.
- **Reaching for a transaction on single-document edits.** Editing a post's own fields is already
  atomic.
- **Skipping uniqueness.** Unique indexes on `username`, `email`, `slug`, and `{ postId, userId }`
  prevent whole classes of bugs.

# Best Practices

- **Model from the queries**: embed bounded read-together data, reference unbounded/shared data,
  denormalize to remove hot-path joins.
- **Index each real query** (unique for identity, ESR for filter+sort, multikey for arrays); confirm
  with `explain`.
- Use **transactions only** for genuinely multi-document invariants; rely on **single-document
  atomicity** otherwise.
- Add **validation** for critical fields and run a **secure replica-set** deployment with tested
  backups.

# Summary

- A good schema is **driven by the application's queries**, not by entities alone.
- **Embed** bounded, read-together data (tags, counters); **reference** unbounded/many-to-many data
  (comments, likes); **denormalize** (`authorName`) to remove hot-path joins.
- **Index** each real query — unique (`username`, `slug`, `{postId,userId}`), ESR compound
  (`{status, createdAt}`), multikey (`tags`).
- Use **aggregation** for the feed, tag cloud, and post page; use **transactions** only for
  multi-document invariants, and **single-document atomicity** everywhere else.
- Ship it on a **secure replica set** and verify hot queries with **`explain()`** — the whole course,
  working together.

# Flash Cards

Q: In the blog model, why are comments a separate referenced collection while tags are embedded?
A: Comments are potentially unbounded per post (risking the 16 MB cap), so they're referenced; tags are a small, bounded array read with the post, so they're embedded (and covered by a multikey index).

Q: Why denormalize `authorName` onto each post?
A: So the feed can display the author without a `$lookup` join to the users collection — trading a little duplication for a simpler, faster hot-path query.

Q: Which index enforces "one like per user per post," and how?
A: A unique compound index on `{ postId: 1, userId: 1 }` — a second like for the same user+post fails with a duplicate-key error, making "like" idempotent.

Q: For the feed (published posts, newest first), what index shape follows the ESR rule?
A: `{ status: 1, createdAt: -1 }` — equality on status first, then the sort field createdAt — so it's an index scan with no in-memory sort.

Q: When does adding a comment justify a transaction, and when does editing a post not?
A: Adding a comment touches two documents (the comment and the post's commentCount), so a transaction (or reconciliation) keeps them consistent; editing a post's own fields is a single-document update and is already atomic.

Q: What's the overarching principle this capstone reinforces?
A: Model around your access patterns — embed vs. reference, which indexes to build, and where transactions are needed all follow from how the application actually reads and writes its data.

# Exercises

### Easy
List the five collections in the blog design and, for each, say whether related data is embedded or
referenced and why (use cardinality and access patterns in your reasoning).

### Medium
Write the index set for the blog platform's queries: unique identity indexes, the feed index (ESR
order), the by-author index, the tag index (multikey), the comments index, and the one-like-per-user
index. For each, name the query it serves.

### Challenging
Extend the platform with a "bookmarks" feature (a user saves posts to read later) and a "trending
today" ranking. Decide how to model bookmarks (embed vs. reference), what indexes you'd add, and write
an aggregation for "trending today" (most-liked published posts created in the last 24 hours). Note
where, if anywhere, a transaction is warranted.

# Further Reading

- MongoDB Manual — *Data Modeling*: <https://www.mongodb.com/docs/manual/data-modeling/>
- MongoDB — *Building with Patterns* (schema design patterns): <https://www.mongodb.com/blog/post/building-with-patterns-a-summary>
- MongoDB Manual — *Aggregation Pipeline*: <https://www.mongodb.com/docs/manual/core/aggregation-pipeline/>
- *MongoDB: The Definitive Guide, 3rd Edition* (Bradshaw, Brazil & Chodorow, O'Reilly) — designing an application's data model.
