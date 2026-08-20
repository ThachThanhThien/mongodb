---
id: lesson-21
slug: sharding
title: "Sharding and Horizontal Scaling"
level: advanced
order: 21
duration: 23
tags:
  - sharding
  - shard-key
  - horizontal-scaling
  - mongos
  - chunks
summary: "How sharding scales MongoDB horizontally by partitioning a collection across many servers — the shards, config servers, and mongos routers that make up a sharded cluster, how a shard key splits data into chunks, why the shard key is the most important and hardest-to-get-right decision, and ranged versus hashed sharding."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Explain how **sharding** scales writes and storage **horizontally**.
- Identify the parts of a **sharded cluster**: shards, config servers, and **`mongos`** routers.
- Describe how a **shard key** partitions data into **chunks**.
- Choose between **ranged** and **hashed** sharding and recognize a bad shard key.

# Why It Matters

Replication gives you availability, but every write still lands on one primary and all data must fit
on one server. When a workload outgrows what a single machine (or replica set) can hold or handle,
you **shard**: spread the collection across many servers so writes, storage, and reads scale
**horizontally**. Sharding is powerful but unforgiving — the wrong **shard key** can cripple a cluster
— so it deserves careful understanding before you reach for it.

# Concept Explanation

### What sharding does

**Sharding** partitions a collection's documents across multiple **shards**, each holding a **subset**
of the data. Because different shards handle different documents, the cluster can accept more writes
and store more data than any single server:

```text
                 ┌──────────── mongos (router) ────────────┐
   client ─────▶ │  routes each query to the right shard(s) │
                 └──────┬───────────────┬───────────────┬───┘
                        ▼               ▼               ▼
                    Shard A         Shard B         Shard C
                 (replica set)   (replica set)   (replica set)
                  docs 1..N        docs N..M        docs M..Z
```

Each shard is itself a **replica set** (so you get availability *and* scale together).

### The three parts of a sharded cluster

- **Shards** — hold the data; each is a replica set. Add shards to add capacity.
- **Config servers** — store the cluster's **metadata**: which ranges of data live on which shard.
  They're a replica set too.
- **`mongos` routers** — the query routers clients connect to. A `mongos` consults the config servers
  and **routes** each operation to the shard(s) that hold the relevant data. Clients talk to
  `mongos`, never to shards directly.

### Shard key and chunks

You shard a collection on a **shard key** — one or more fields. MongoDB divides the key's value space
into **chunks** (contiguous ranges), and each chunk lives on some shard. A background **balancer**
moves chunks between shards to keep them evenly loaded.

The shard key determines **everything** about how data and load distribute, so choosing it well is the
central task. A good shard key has:

- **High cardinality** — many distinct values, so data can be split finely. (Sharding on a field with
  few values can't split beyond that.)
- **Low frequency / even distribution** — no single value dominates, so no shard becomes a hotspot.
- **Non-monotonic write pattern** — avoid keys that only ever **increase** (like a timestamp or an
  incrementing counter), because every new document then targets the **same** "highest" chunk on one
  shard — a write hotspot. **Hashed** sharding fixes this.

### Ranged vs. hashed sharding

- **Ranged sharding** keeps documents with **nearby** shard-key values **together**. Great for
  **range queries** on the key, but a monotonically increasing key creates a hotspot.
- **Hashed sharding** distributes documents by a **hash** of the key, spreading even monotonic keys
  **evenly** across shards — great for write distribution, but a range query on the key must fan out
  to all shards.

### Targeted vs. scatter-gather queries

- If a query **includes the shard key**, `mongos` can **target** just the shard(s) holding that
  data — fast and scalable.
- If a query **omits the shard key**, `mongos` must **broadcast** to **every** shard and merge the
  results — a **scatter-gather** query. These don't scale as well, so design your common queries to
  include the shard key.

### Choosing the shard key is hard (and was hard to change)

Because the shard key shapes performance so deeply — and, historically, was **immutable** — it's the
decision to sweat over. Newer MongoDB versions relax this somewhat: you can **refine** a shard key by
adding a suffix field, and **reshard** a collection onto a new key — but these are heavyweight
operations. Treat "pick the right shard key up front" as the rule, and consult the current docs before
relying on resharding.

### Shard only when you need to

Sharding adds real **operational complexity** (more servers, routers, config replica sets, balancing).
A single well-indexed replica set handles a great deal. **Shard when** a workload genuinely exceeds
one server's capacity — data size, write throughput, or working-set memory — not preemptively.

# Key Terminology

- **Sharding** — partitioning a collection across multiple servers to scale horizontally.
- **Shard** — one partition's server (itself a replica set).
- **Config servers** — replica set storing cluster metadata (chunk-to-shard mapping).
- **`mongos`** — the router clients connect to; directs operations to shards.
- **Shard key** — the field(s) that determine how documents are partitioned.
- **Chunk** — a contiguous range of shard-key values, the unit the balancer moves.

# Options and Trade-offs

| Decision | Ranged sharding | Hashed sharding | How to choose |
| -------- | --------------- | --------------- | ------------- |
| Range queries on the key | Efficient (targeted) | Scatter-gather | Ranged if you query key ranges a lot. |
| Monotonic key (timestamp/id) | Hotspot on one shard | Even distribution | Hashed to spread writes. |
| Data locality | Neighbors together | Neighbors scattered | Ranged for locality; hashed for balance. |

| When to shard | Single replica set | Sharded cluster | How to choose |
| ------------- | ------------------ | --------------- | ------------- |
| Fits one server | Simpler, sufficient | Overkill | Stay on a replica set until you must scale. |
| Exceeds one server | Can't cope | Scales writes/storage | Shard when capacity is genuinely exceeded. |

# Worked Example

```text
Bad shard key: createdAt (monotonically increasing)
  New documents always have the newest timestamp → all land in the "latest" chunk
  → one shard gets every write. Adding shards doesn't help. (Write hotspot.)

Better: hashed shard key on a high-cardinality field
  hash(userId) scatters writes evenly across all shards.

Or a compound key that includes the shard key in common queries:
  { customerId: 1, orderDate: 1 }  → queries by customerId are targeted to one shard.
```

Conceptually, you enable sharding and choose the key like this (run on a sharded cluster, via
`mongos`):

```javascript
sh.enableSharding("shop")
sh.shardCollection("shop.orders", { customerId: "hashed" })   // hashed key spreads writes
// A query that includes the shard key is targeted:
db.orders.find({ customerId: 42 })     // routed to the shard(s) holding customer 42
// A query without it must scatter-gather:
db.orders.find({ status: "paid" })     // broadcast to all shards, then merged
```

# Real World Analogy

Sharding is running a warehouse chain instead of one giant warehouse. A single warehouse (replica
set) eventually **runs out of space and loading docks** — no matter how you organize it. So you open
**several warehouses (shards)**, each storing part of the inventory, with a **dispatcher (`mongos`)**
who knows which warehouse holds what (from the **directory** = config servers) and sends each order to
the right one. The **shard key** is how you decide what goes where. Split by **first letter of the
product name** (ranged) and "find all products A–C" goes to one warehouse — but every new "Zzz"
product piles into the same one (hotspot). Assign warehouses by a **hash** and everything spreads
evenly, but "products A–C" now means **calling every warehouse** (scatter-gather). Choose the split
carefully — reorganizing the whole chain later is a big job.

# Examples

## Example 1 — Basic: a targeted query

```javascript
// Sharded on { customerId: "hashed" }
db.orders.find({ customerId: 42 })
```

**Why this works:** the query includes the shard key, so `mongos` routes it to only the shard(s)
holding customer 42's data — a fast, scalable, targeted query.

## Example 2 — Real-world: hashed key to avoid a write hotspot

```javascript
sh.shardCollection("logs.events", { _id: "hashed" })
```

**Why this works:** event `_id`s (ObjectIds) increase over time; a ranged key would send every new
event to one shard. Hashing the key scatters inserts evenly, so all shards share the write load.

## Example 3 — Pitfall: a monotonically increasing ranged shard key

```javascript
sh.shardCollection("logs.events", { createdAt: 1 })   // ranged on an increasing timestamp
```

**Why this bites:** every new document has the latest `createdAt`, so it always targets the single
"highest" chunk on one shard — that shard absorbs all writes while others sit idle, and adding shards
doesn't help. Use a **hashed** key (or a compound key that distributes) instead.

# Common Mistakes

- **Sharding on a monotonically increasing key with ranged sharding.** Creates a one-shard write
  hotspot.
- **Low-cardinality shard keys.** Too few distinct values means data can't split evenly.
- **Queries that omit the shard key.** They scatter-gather to every shard and scale poorly.
- **Sharding too early.** It adds complexity; a single replica set handles a lot.
- **Assuming the shard key is easy to change.** Refining/resharding exists but is heavyweight — choose
  carefully up front.

# Best Practices

- Pick a shard key with **high cardinality**, **even distribution**, and a **non-monotonic** write
  pattern (use **hashed** for increasing keys).
- Design common queries to **include the shard key** so they're **targeted**.
- **Shard only when needed** — after a single replica set is genuinely outgrown.
- Remember each shard is a **replica set**: you get availability and scale together.

# Summary

- **Sharding** partitions a collection across **shards** to scale **writes and storage** horizontally.
- A cluster has **shards** (data, each a replica set), **config servers** (metadata), and **`mongos`**
  **routers**.
- The **shard key** splits data into **chunks**; a good key has **high cardinality**, **even
  distribution**, and a **non-monotonic** pattern.
- **Ranged** sharding aids range queries but can hotspot on increasing keys; **hashed** sharding
  spreads writes.
- Queries **with** the shard key are **targeted**; those without **scatter-gather** — and you should
  shard only when a replica set is outgrown.

# Flash Cards

Q: What does sharding scale that replication does not?
A: Writes and storage horizontally — each shard holds a subset of the data and handles its own writes, whereas replication routes all writes to a single primary.

Q: What are the three components of a sharded cluster?
A: Shards (hold the data; each is a replica set), config servers (store metadata about which data is on which shard), and mongos routers (route queries to the right shards).

Q: What makes a good shard key?
A: High cardinality (many distinct values), even distribution (no dominant value/hotspot), and a non-monotonic write pattern; a monotonically increasing key concentrates writes on one shard.

Q: What is the difference between ranged and hashed sharding?
A: Ranged keeps nearby key values together (good for range queries, but increasing keys hotspot); hashed distributes by a hash of the key (even write spread, but range queries must fan out).

Q: What is the difference between a targeted and a scatter-gather query?
A: A targeted query includes the shard key so mongos routes it to specific shard(s); a scatter-gather query omits the shard key, so mongos must broadcast to all shards and merge results.

Q: Why shouldn't you shard preemptively?
A: Sharding adds operational complexity (more servers, routers, config replica sets, balancing); a single well-indexed replica set handles a lot, so shard only when a workload genuinely exceeds one server.

# Exercises

### Easy
Name the three components of a sharded cluster and, in one sentence each, what they do. State which
component a client application connects to.

### Medium
You must shard an `events` collection whose documents are inserted in time order. Explain why a ranged
shard key on the timestamp causes a hotspot, and propose a shard key (and sharding type) that spreads
writes evenly. Note one query pattern your choice makes slower.

### Challenging
Compare a targeted query and a scatter-gather query for a sharded `orders` collection. Design a shard
key so that your most frequent query is targeted, explain the cardinality/distribution reasoning, and
discuss why "choose the shard key carefully up front" matters even though resharding now exists.

# Further Reading

- MongoDB Manual — *Sharding*: <https://www.mongodb.com/docs/manual/sharding/>
- MongoDB Manual — *Choose a Shard Key*: <https://www.mongodb.com/docs/manual/core/sharding-choose-a-shard-key/>
- MongoDB Manual — *Hashed vs. Ranged Sharding*: <https://www.mongodb.com/docs/manual/core/sharding-shard-key/#shard-key-types>
- MongoDB Manual — *Sharded Cluster Components*: <https://www.mongodb.com/docs/manual/core/sharded-cluster-components/>
