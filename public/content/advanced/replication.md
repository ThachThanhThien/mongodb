---
id: lesson-20
slug: replication
title: "Replication and High Availability"
level: advanced
order: 20
duration: 22
tags:
  - replication
  - replica-set
  - failover
  - oplog
  - high-availability
summary: "How a replica set keeps copies of your data across servers for high availability — the primary and secondaries, the oplog they replicate, automatic failover through elections that need a majority, read preference and write concern, and why replication gives redundancy rather than write scaling."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Describe a **replica set** and the roles of **primary**, **secondary**, and **arbiter**.
- Explain how the **oplog** and **elections** provide replication and **automatic failover**.
- Tune consistency and durability with **read preference** and **write concern**.
- Distinguish replication (**availability**) from sharding (**scaling**).

# Why It Matters

A single database server is a single point of failure — one crash and your app is down, or worse,
data is lost. **Replication** solves this by keeping live copies of your data on several servers, so
if one fails another takes over automatically. It's the foundation of running MongoDB in production
(and a prerequisite for the transactions you just learned). Understanding it lets you reason about
uptime, data safety, and the consistency trade-offs you're making.

# Concept Explanation

### What a replica set is

A **replica set** is a group of `mongod` servers that maintain the **same data set**. At any moment:

- Exactly **one member is the primary** — it receives **all writes**.
- The others are **secondaries** — they **copy** the primary's data and can serve reads.

```text
        writes
          │
          ▼
     ┌──────────┐   replicate   ┌────────────┐
     │ PRIMARY  │ ───────────▶  │ SECONDARY  │
     │          │ ───────────▶  │ SECONDARY  │
     └──────────┘               └────────────┘
```

Clients connect to the **set** (via the connection string listing its members); the driver discovers
which member is primary and routes writes there.

### The oplog: how replication happens

Every write on the primary is recorded in the **oplog** (operations log) — a special **capped
collection** in the `local` database that lists each change as an idempotent operation. Secondaries
continuously **tail the oplog** and apply those operations to stay in sync.

Replication is **asynchronous**: a secondary applies changes slightly after the primary, so it can
**lag**. That's why reads from secondaries may be **eventually consistent** — they can briefly return
slightly stale data.

### Automatic failover through elections

If the primary becomes unavailable, the remaining members hold an **election** to choose a new
primary. The winner needs **votes from a majority** of the set's voting members. Because a majority is
required:

- Use an **odd number of voting members** (3, 5, 7) so the set can always form a majority and avoid
  ties. A set can have up to **7 voting members**.
- If a **majority can't be reached** (e.g. too many members down), **no primary is elected** and the
  set becomes **read-only** until enough members return — a deliberate safety choice over risking
  split-brain.

Failover is automatic and usually takes seconds; drivers with retryable writes reconnect to the new
primary.

### Member roles

- **Primary** — the single member accepting writes.
- **Secondary** — a data-bearing copy; can serve reads and become primary.
- **Arbiter** — a member that **votes** in elections but **holds no data**. Arbiters can break ties
  cheaply, but they add no redundancy and can undermine `majority` write durability — use them
  sparingly. Prefer three **data-bearing** members over a primary-secondary-arbiter set when you can.

There are also **priority**, **hidden**, and **delayed** members for special topologies.

### Read preference and write concern

Two knobs control where reads go and how durable writes are:

- **Read preference** — where reads are served: `primary` (default, freshest), `primaryPreferred`,
  `secondary`, `secondaryPreferred`, or `nearest`. Reading from secondaries offloads the primary but
  may return stale data.
- **Write concern** — how many members must acknowledge a write: `w: 1` (primary only), **`w:
  "majority"`** (a majority — survives failover), or `w: 0` (no ack). Use **`majority`** for data that
  must not be lost if the primary fails right after acknowledging.

There's also **read concern** (`local`, `majority`, `snapshot`, `linearizable`) controlling how fresh
and committed the data you read must be.

### Replication is not scaling writes

A common misconception: replication does **not** increase write throughput — **all writes still go to
the one primary**. It provides **redundancy and availability** (and read offloading). To scale
**writes** horizontally, you need **sharding** — the next lesson.

# Key Terminology

- **Replica set** — a group of `mongod` servers holding the same data.
- **Primary / secondary** — the write-accepting member / the read-only copies.
- **Oplog** — the capped operations log secondaries tail to replicate.
- **Election** — the majority vote that chooses a new primary on failover.
- **Arbiter** — a voting-only member with no data.
- **Read preference / write concern** — where reads go / how many members must acknowledge a write.

# Options and Trade-offs

| Decision | Option A | Option B | How to choose |
| -------- | -------- | -------- | ------------- |
| Members | 3 data-bearing | Primary-Secondary-Arbiter | Prefer 3 data-bearing for redundancy; arbiter only when a third data node is impractical. |
| Reads | `primary` | `secondary`/`nearest` | Primary for freshest data; secondaries to offload reads (accepting possible lag). |
| Write durability | `w: 1` | `w: "majority"` | Majority to survive a primary failure; `w: 1` for lower latency where some loss is tolerable. |
| Goal | Replication | Sharding | Availability/redundancy → replication; write scaling → sharding. |

# Worked Example

A three-member replica set survives one node failure:

```text
Normal:            After PRIMARY fails:        After failover:
 P  S  S            (X) S  S                    (X) P  S
 │                       │  │                        │
writes go to P      election: 2 of 3 = majority   S promoted to P; writes resume
```

```javascript
// Check the set's status and who is primary:
rs.status()          // members, states (PRIMARY/SECONDARY), health
rs.isMaster()        // (a.k.a. hello) shows the current primary and set members

// Durable write that survives failover, then a possibly-stale secondary read:
db.accounts.insertOne({ _id: 1, balance: 100 }, { writeConcern: { w: "majority" } })
db.accounts.find().readPref("secondaryPreferred")
```

When the primary fails, the two surviving members are a majority (2 of 3), so they elect a new
primary and writes resume within seconds. Had two of three been down, no majority would exist and the
set would go read-only.

# Real World Analogy

A replica set is a **shift of cashiers who all keep identical ledgers**. One cashier is the
**head cashier** (primary) — every transaction is written by them first, and they call out each entry
so the others copy it into their ledgers (the oplog). If the head cashier walks out, the remaining
cashiers **hold a quick vote** and, as long as a **majority** are present, promote a new head cashier
and carry on — but if too few remain to form a majority, they **stop taking new transactions** rather
than risk two people both acting as head cashier (split-brain). Note that having more cashiers copying
the ledger doesn't let you **write faster** — only the head cashier writes; the others are for safety.

# Examples

## Example 1 — Basic: durable writes

```javascript
db.orders.insertOne({ _id: 1, total: 50 }, { writeConcern: { w: "majority" } })
```

**Why this works:** `w: "majority"` waits until a majority of members have the write, so even if the
primary crashes immediately after acknowledging, the write survives and won't be rolled back.

## Example 2 — Real-world: offload analytics reads to a secondary

```javascript
db.events.find({ type: "signup" }).readPref("secondary")
```

**Why this works:** heavy read-only reporting runs on a secondary, sparing the primary for writes —
acceptable because analytics can tolerate data that's a moment behind.

## Example 3 — Pitfall: an even number of voting members

```text
Set with 2 voting members. Primary fails.
Remaining: 1 of 2 = NOT a majority -> no election -> no primary -> read-only.
```

**Why this bites:** with two votes, losing one leaves one vote — not a majority — so no new primary
can be elected and the set can't accept writes. Use an **odd** number of voters (add a third member
or an arbiter) so a majority is always reachable.

# Common Mistakes

- **Thinking replication scales writes.** All writes go to the single primary — use **sharding** to
  scale writes.
- **Using an even number of voters.** It risks having no majority after a failure; keep it odd.
- **Assuming secondary reads are current.** Replication is asynchronous; secondaries can lag.
- **Over-relying on arbiters.** They add votes but no data and can weaken `majority` durability.
- **Using `w: 1` for critical data.** It can be lost if the primary fails right after acknowledging;
  use `w: "majority"`.

# Best Practices

- Run at least **three data-bearing members**; keep voting members **odd**.
- Use **`w: "majority"`** for data that must survive failover.
- Route heavy read-only workloads to **secondaries** when slight staleness is acceptable.
- Reserve **arbiters** for when a third data node truly isn't feasible.

# Summary

- A **replica set** keeps identical data on a **primary** (writes) and **secondaries** (copies) for
  high availability.
- Secondaries replicate by **tailing the oplog**; replication is **asynchronous**, so secondaries can
  lag.
- On primary failure, an **election** needs a **majority** — use an **odd** number of voting members.
- **Read preference** picks where reads go; **`w: "majority"`** write concern makes writes survive
  failover.
- Replication gives **availability/redundancy**, not write scaling — that's **sharding**.

# Flash Cards

Q: What are the roles in a replica set?
A: One primary that accepts all writes, one or more secondaries that copy the data (and can serve reads or be elected primary), and optionally an arbiter that votes but holds no data.

Q: How do secondaries stay in sync with the primary?
A: They continuously tail the primary's oplog (a capped operations log) and apply each recorded operation; because this is asynchronous, secondaries can lag.

Q: Why should a replica set have an odd number of voting members?
A: Electing a new primary requires a majority of votes; an odd count avoids ties and ensures a majority is reachable after a single failure. An even count can leave no majority.

Q: What does write concern `w: "majority"` guarantee?
A: The write is acknowledged only after a majority of replica-set members have it, so it survives a primary failure and won't be rolled back.

Q: Does adding more replica-set members increase write throughput?
A: No — all writes still go to the single primary. Replication provides redundancy and read offloading; to scale writes you shard.

Q: What happens if a replica set can't reach a majority (too many members down)?
A: No primary can be elected, so the set becomes read-only until enough members return — chosen deliberately to avoid split-brain.

# Exercises

### Easy
Draw or describe a 3-member replica set. State which member takes writes, how the others stay current,
and what happens to writes if one secondary goes down.

### Medium
Explain, with the majority rule, why a 3-member set tolerates one node failure but a 2-member set does
not. What role could an arbiter play in a set that would otherwise have two data-bearing members, and
what's the downside?

### Challenging
Your reporting queries are overloading the primary. Propose a read-preference and (if needed)
topology change to offload them, state the consistency trade-off you accept, and explain why you'd
still keep critical writes on `w: "majority"`.

# Further Reading

- MongoDB Manual — *Replication*: <https://www.mongodb.com/docs/manual/replication/>
- MongoDB Manual — *Replica Set Elections*: <https://www.mongodb.com/docs/manual/core/replica-set-elections/>
- MongoDB Manual — *Read Preference*: <https://www.mongodb.com/docs/manual/core/read-preference/>
- MongoDB Manual — *Write Concern*: <https://www.mongodb.com/docs/manual/reference/write-concern/>
