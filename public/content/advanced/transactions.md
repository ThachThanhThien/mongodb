---
id: lesson-19
slug: transactions
title: "Multi-Document ACID Transactions"
level: advanced
order: 19
duration: 22
tags:
  - transactions
  - acid
  - sessions
  - atomicity
  - multi-document
summary: "When single-document atomicity isn't enough — how MongoDB's multi-document transactions give ACID guarantees across several documents and collections, the session-based API to start/commit/abort them, their deployment and performance requirements, and why good schema design should usually make them the exception."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Explain the difference between **single-document atomicity** and **multi-document transactions**.
- Run a transaction with the **session** API (`startTransaction`/`commit`/`abort`).
- State the **deployment requirements** and the **cost** of transactions.
- Decide when a transaction is warranted versus when schema design removes the need.

# Why It Matters

MongoDB guarantees that a write to a **single document** is all-or-nothing — even across its embedded
fields and arrays. That covers a surprising amount of real work if you model well. But some
operations genuinely span **multiple documents** (transfer money from one account to another) and
must **all succeed or all fail together**. That's what a **multi-document transaction** provides. It's
a powerful tool — and one you should reach for deliberately, not by default.

# Concept Explanation

### Start from single-document atomicity

A single write — `updateOne`, even one that changes several fields and array elements — is **atomic**:
concurrent readers never see it half-applied. So if the data that must change together lives in **one
document**, you already have atomicity for free, no transaction needed. This is a strong argument for
**embedding** related-and-updated-together data.

### What a transaction adds: ACID across documents

A **multi-document transaction** groups several operations (across documents and even collections) so
they satisfy **ACID**:

- **Atomicity** — all operations commit, or none do (abort rolls everything back).
- **Consistency** — the database moves from one valid state to another.
- **Isolation** — other clients don't see partial results while the transaction is in progress.
- **Durability** — once committed (with an appropriate write concern), the changes survive.

Nothing outside the transaction sees any of its writes until **commit**; an **abort** discards them
all.

### The session API

Transactions run inside a **session**. The explicit pattern:

```javascript
const session = db.getMongo().startSession()
session.startTransaction()
try {
  const accounts = session.getDatabase("bank").accounts   // ops go through the session
  accounts.updateOne({ _id: "A" }, { $inc: { balance: -100 } })
  accounts.updateOne({ _id: "B" }, { $inc: { balance:  100 } })
  session.commitTransaction()      // both writes become visible together
} catch (e) {
  session.abortTransaction()       // neither write happens
  throw e
} finally {
  session.endSession()
}
```

Every operation must run **through the session** (in `mongosh`, via `session.getDatabase(...)`; in
drivers, by passing `{ session }` to each call) — otherwise it isn't part of the transaction.

### `withTransaction`: automatic retries

Transactions can fail with **transient errors** (e.g. a write conflict) that are safe to retry.
Drivers (and `mongosh`) offer **`session.withTransaction(fn)`**, which runs your callback and
**automatically retries** the whole transaction on transient errors and on commit-unknown results:

```javascript
session.withTransaction(() => {
  const accounts = session.getDatabase("bank").accounts
  accounts.updateOne({ _id: "A" }, { $inc: { balance: -100 } })
  accounts.updateOne({ _id: "B" }, { $inc: { balance:  100 } })
})
```

Prefer `withTransaction` in application code — it handles the retry logic correctly so you don't have
to.

### Requirements and costs

- **Deployment:** transactions require a **replica set** or **sharded cluster** — not a bare
  standalone `mongod`. (A single-node replica set works for local development.) Multi-document
  transactions arrived for **replica sets in 4.0** and **sharded clusters in 4.2**.
- **Time limit:** a transaction has a runtime limit (default 60 seconds); long-running transactions
  are aborted. Keep them **short** and touching **few documents**.
- **Performance:** transactions add coordination overhead and can cause **write conflicts** under
  contention. The MongoDB documentation is explicit that transactions **should not replace good schema
  design** — if you constantly need them, reconsider whether related data should be embedded.

### When to use one

Use a transaction when a single **logical change spans multiple documents** and partial application
would leave the data inconsistent (money transfers, double-entry bookkeeping, moving an item between
collections). Avoid it when embedding would put the co-changing data in **one** document, giving you
atomicity without the overhead.

# Key Terminology

- **Single-document atomicity** — a write to one document is all-or-nothing (always, no transaction
  needed).
- **Multi-document transaction** — ACID guarantees across several documents/collections.
- **ACID** — Atomicity, Consistency, Isolation, Durability.
- **Session** — the context a transaction runs in; operations must go through it.
- **`withTransaction`** — the callback API that auto-retries transient failures.
- **Abort / commit** — discard all the transaction's writes / make them visible together.

# Options and Trade-offs

| Situation | Approach | Why |
| --------- | -------- | --- |
| Co-changing data fits one document | Embed + single-document update | Atomic for free, no transaction overhead. |
| Change spans multiple documents/collections | Multi-document transaction | Only way to make them all-or-nothing. |
| Application code | `withTransaction` | Correct automatic retry of transient errors. |
| Long/large unit of work | Rethink the design | Transactions are time-limited and costly under contention. |

# Worked Example

A bank transfer must debit one account and credit another — both or neither:

```javascript
// Requires a replica set (a single-node replica set is fine for local dev).
const session = db.getMongo().startSession()
session.withTransaction(() => {
  const accounts = session.getDatabase("bank").accounts

  const from = accounts.findOne({ _id: "A" })
  if (from.balance < 100) throw new Error("insufficient funds")   // abort: nothing commits

  accounts.updateOne({ _id: "A" }, { $inc: { balance: -100 } })
  accounts.updateOne({ _id: "B" }, { $inc: { balance:  100 } })
})
session.endSession()
```

If the balance check throws, the transaction **aborts** and account A is never debited. If both
updates succeed, they **commit together** — no observer ever sees the money "in flight" as missing
from both or present in both.

# Real World Analogy

A transaction is a **bank transfer done as one signed slip**. Taking $100 from account A and adding it
to account B are two actions, but the teller treats them as a **single, indivisible transaction**:
either both are stamped and filed (commit), or the whole slip is torn up (abort) — the money is never
lost between accounts, and no one peeking sees it missing from both. But issuing a formal slip has
overhead, so for changes that fit on **one form** (one document), the teller just edits that form —
no transaction slip required.

# Examples

## Example 1 — Basic: two writes, all-or-nothing

```javascript
session.withTransaction(() => {
  const db2 = session.getDatabase("shop")
  db2.orders.insertOne({ _id: 1, item: "Mug", status: "placed" })
  db2.inventory.updateOne({ sku: "Mug" }, { $inc: { stock: -1 } })
})
```

**Why this works:** creating the order and decrementing stock either both happen or both roll back —
you never end up with an order but unchanged stock, or vice versa.

## Example 2 — Real-world: prefer embedding to avoid the transaction

```javascript
// Instead of a transaction across a user doc and a separate settings doc,
// embed settings so one update is atomic:
db.users.updateOne(
  { _id: 1 },
  { $set: { "settings.theme": "dark", "settings.notifications": false } }
)
```

**Why this works:** because `settings` is embedded, changing several settings at once is a single
atomic document update — no transaction, no overhead, no coordination.

## Example 3 — Pitfall: operations outside the session

```javascript
session.startTransaction()
db.bank.accounts.updateOne({ _id: "A" }, { $inc: { balance: -100 } })  // NOT in the session!
session.getDatabase("bank").accounts.updateOne({ _id: "B" }, { $inc: { balance: 100 } })
session.commitTransaction()
```

**Why this bites:** the first update used the plain `db` handle, so it runs **outside** the
transaction and commits immediately — it won't roll back if the transaction aborts. Every operation
must go through `session.getDatabase(...)` (or `{ session }` in drivers).

# Common Mistakes

- **Running ops outside the session.** They aren't part of the transaction and won't roll back.
- **Expecting transactions on a standalone `mongod`.** They require a replica set or sharded cluster.
- **Long or huge transactions.** They hit the time limit and worsen contention — keep them small.
- **Using transactions as a crutch for poor modeling.** Embed co-changing data so single-document
  atomicity suffices.
- **Hand-rolling retries.** Use `withTransaction` to retry transient errors correctly.

# Best Practices

- **Model to avoid transactions**: embed data that changes together so one atomic update covers it.
- When you do need one, keep it **short**, touch **few documents**, and use **`withTransaction`**.
- Run all operations **through the session**.
- Choose an appropriate **write concern** (e.g. `majority`) for durability of committed data.

# Summary

- A **single-document** write is always **atomic** — model co-changing data into one document when you
  can.
- **Multi-document transactions** give **ACID** across documents/collections; nothing is visible until
  **commit**, and **abort** rolls everything back.
- They run in a **session**; use **`withTransaction`** for automatic retry of transient errors.
- They require a **replica set or sharded cluster** (replica sets since 4.0, sharded since 4.2) and are
  **time-limited**.
- Transactions carry overhead and **shouldn't replace good schema design** — use them deliberately.

# Flash Cards

Q: When do you NOT need a transaction for atomicity?
A: When all the data that must change together lives in a single document — a single-document write is always atomic, even across embedded fields and arrays.

Q: What guarantees does a multi-document transaction provide?
A: ACID across multiple documents/collections — Atomicity (all or nothing), Consistency, Isolation (no partial results seen), and Durability once committed.

Q: What deployment is required to run multi-document transactions?
A: A replica set or a sharded cluster (a single-node replica set works for local dev); a bare standalone mongod cannot run them. They arrived for replica sets in 4.0 and sharded clusters in 4.2.

Q: Why prefer `session.withTransaction(fn)` over manually calling start/commit/abort?
A: It automatically retries the transaction on transient errors and commit-unknown results, handling the retry logic correctly so you don't have to.

Q: What happens if an operation uses the plain `db` handle instead of the session inside a transaction?
A: It runs outside the transaction and commits immediately, so it won't roll back if the transaction aborts — every operation must go through the session.

Q: Why shouldn't transactions replace good schema design?
A: They add coordination overhead, are time-limited, and worsen contention; embedding co-changing data into one document gives atomicity without those costs.

# Exercises

### Easy
Explain, in your own words, why transferring money between two separate account documents needs a
transaction, but changing two fields of the *same* account document does not.

### Medium
Write a `withTransaction` block that inserts an `orders` document and decrements the matching
`inventory` stock, both through the session. Describe what happens if the stock update throws, and why
no partial state is left behind.

### Challenging
You find your service opens a multi-document transaction on nearly every request and it's becoming a
bottleneck. Diagnose the likely modeling problem, propose an embedding change that removes the need
for most of those transactions, and explain the trade-off you're accepting.

# Further Reading

- MongoDB Manual — *Transactions*: <https://www.mongodb.com/docs/manual/core/transactions/>
- MongoDB Manual — *Transactions and Sessions / in Applications*: <https://www.mongodb.com/docs/manual/core/transactions-in-applications/>
- MongoDB Manual — *Atomicity and Transactions*: <https://www.mongodb.com/docs/manual/core/write-operations-atomicity/>
- MongoDB Manual — *Production Considerations (Transactions)*: <https://www.mongodb.com/docs/manual/core/transactions-production-consideration/>
