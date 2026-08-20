---
id: lesson-22
slug: performance-tuning
title: "Performance Tuning with explain()"
level: advanced
order: 22
duration: 23
tags:
  - performance
  - explain
  - executionstats
  - query-planner
  - profiling
summary: "Diagnosing and fixing slow queries — reading an explain() plan to tell an index scan from a collection scan, using executionStats to compare documents examined against documents returned, spotting expensive in-memory sorts, and the profiling tools that surface slow operations in production."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Run **`explain()`** in its useful modes and read the **winning plan**.
- Tell an **`IXSCAN`** from a **`COLLSCAN`** and spot an in-memory **`SORT`**.
- Use **`executionStats`** to compare **documents examined** vs **returned**.
- Name the **profiling tools** for finding slow operations in production.

# Why It Matters

Adding indexes blindly is guesswork; **`explain()`** turns it into measurement. It shows exactly how
MongoDB executed a query — which index it used (or didn't), how many documents it had to examine, and
whether it sorted in memory. Reading a plan is the single most useful performance skill: it tells you
*why* a query is slow and *whether* your index actually helped.

# Concept Explanation

### The three explain modes

```javascript
db.orders.find({ customerId: 42 }).explain()                    // "queryPlanner" (default)
db.orders.find({ customerId: 42 }).explain("executionStats")    // + actual run stats
db.orders.find({ customerId: 42 }).explain("allPlansExecution") // + stats for rejected plans
```

- **`queryPlanner`** — the plan MongoDB *chose*, without running it.
- **`executionStats`** — runs the query and reports **real numbers** (documents examined, time). This
  is the one you'll use most.
- **`allPlansExecution`** — also shows the plans it considered and rejected.

You can call `explain()` on `find`, `aggregate`, `update`, `delete`, `count`, and more.

### Reading the winning plan

The plan is a tree of **stages**. The ones to know:

- **`IXSCAN`** — an **index scan**. Good: the query used an index to find matches.
- **`COLLSCAN`** — a **collection scan**. Usually bad: no index applied, so every document was read.
- **`FETCH`** — MongoDB fetched the full document (after an index gave it the location). Absent in a
  **covered** query.
- **`SORT`** — an **in-memory sort**. A red flag: the results weren't returned in order by an index,
  so MongoDB sorted them in memory (subject to a memory limit). Add an index to eliminate it.
- **`IDHACK`** — the fast path for an `_id` equality lookup.
- **`LIMIT` / `SKIP` / `PROJECTION`** — the corresponding operations.

Seeing `COLLSCAN` where you expected `IXSCAN`, or a `SORT` stage on a hot query, tells you exactly
what to fix.

### `executionStats`: the numbers that matter

Under `executionStats`, four numbers reveal efficiency:

- **`nReturned`** — documents the query returned.
- **`totalKeysExamined`** — index entries scanned.
- **`totalDocsExamined`** — documents read.
- **`executionTimeMillis`** — how long it took.

The **ideal** is `nReturned ≈ totalKeysExamined ≈ totalDocsExamined` — the query examined about as
much as it returned. A **large gap** (examined ≫ returned) means the query is doing lots of wasted
work — a missing or poorly-chosen index. A **covered query** shows `totalDocsExamined: 0` (no `FETCH`
at all).

```text
Good:   nReturned 10, totalKeysExamined 10, totalDocsExamined 10   (tight — index fits the query)
Bad:    nReturned 10, totalKeysExamined 0,  totalDocsExamined 100000 (COLLSCAN — scanned everything)
```

### Forcing and inspecting index use

- **`hint()`** forces a specific index — useful to test whether a candidate index helps:
  `db.orders.find(...).hint({ customerId: 1 })`.
- **`$indexStats`** (aggregation) reports how often each index has been used — a way to find **unused**
  indexes worth dropping.

### The query planner cache

The planner tries candidate indexes, picks a **winning plan**, and **caches** it for queries of the
same shape, so it doesn't re-evaluate every time. If data distribution changes a lot, the cache can be
re-evaluated. This is why `explain("allPlansExecution")` is handy — it shows what alternatives existed.

### Finding slow queries in production

You won't `explain()` every query by hand. Production tools surface the slow ones:

- **Database profiler** — writes slow operations to the `system.profile` collection
  (`db.setProfilingLevel(...)` with a slow-ms threshold).
- **Slow query log** — `mongod` logs operations slower than a threshold.
- **`db.currentOp()`** — shows operations running *right now* (and you can kill a runaway one with
  `db.killOp()`).
- **`mongostat` / `mongotop`** — live server and per-collection activity.
- On Atlas, the **Performance Advisor** suggests indexes from observed slow queries.

Find the slow query with these, then `explain()` it to understand and fix it.

# Key Terminology

- **`explain()`** — reports how MongoDB planned/executed a query.
- **`IXSCAN` / `COLLSCAN`** — index scan / collection scan.
- **`FETCH`** — reading the full document (absent in covered queries).
- **`SORT` stage** — an in-memory sort (avoidable with an index).
- **`executionStats`** — real run numbers: keys/docs examined, returned, time.
- **Database profiler** — records slow operations to `system.profile`.

# Options and Trade-offs

| Symptom in explain | Likely cause | Fix |
| ------------------ | ------------ | --- |
| `COLLSCAN` | No usable index | Add an index matching the filter. |
| `SORT` stage | No index for the sort order | Add/extend an index covering the sort (ESR). |
| `totalDocsExamined ≫ nReturned` | Unselective/partial index | Better/compound index; make it more selective. |
| `FETCH` on a small projection | Not covered | Add the projected fields to the index (covered query). |

# Worked Example

```javascript
use shop
// Slow query — check the plan:
db.orders.find({ status: "paid" }).sort({ createdAt: -1 }).explain("executionStats")
```

A problematic result might show:

```text
winningPlan: { stage: 'SORT', inputStage: { stage: 'COLLSCAN' } }
executionStats: { nReturned: 50, totalDocsExamined: 200000, executionTimeMillis: 320 }
```

Diagnosis: **`COLLSCAN`** (no index for `status`) **plus** an in-memory **`SORT`** — it read 200,000
documents to return 50. Fix with an ESR-ordered index and re-check:

```javascript
db.orders.createIndex({ status: 1, createdAt: -1 })
db.orders.find({ status: "paid" }).sort({ createdAt: -1 }).explain("executionStats")
```

Now:

```text
winningPlan: { stage: 'FETCH', inputStage: { stage: 'IXSCAN', indexName: 'status_1_createdAt_-1' } }
executionStats: { nReturned: 50, totalKeysExamined: 50, totalDocsExamined: 50, executionTimeMillis: 1 }
```

`IXSCAN` instead of `COLLSCAN`, **no `SORT`** (the index supplied the order), and examined ≈ returned.
That's a fixed query.

# Real World Analogy

`explain()` is the **receipt and itinerary** for a query. It tells you whether the courier used the
**index at the back of the book** (`IXSCAN`) or **read the whole book** (`COLLSCAN`), and whether they
had to **re-alphabetize a pile by hand** at the end (`SORT`). The `executionStats` numbers are the
**"pages read vs. pages you actually wanted"** tally: if they read 200,000 pages to hand you 50, the
route was terrible. You don't audit every trip — a **dispatcher's log of the slowest deliveries** (the
profiler) points you at the bad ones, and *then* you read their itinerary to fix the route.

# Examples

## Example 1 — Basic: is my index used?

```javascript
db.users.find({ email: "a@x.com" }).explain("executionStats")
// Look for winningPlan.stage/inputStage: IXSCAN (good) vs COLLSCAN (no index)
```

**Why this works:** the winning plan names the stage and index, so one command confirms whether your
`email` index is actually serving the query.

## Example 2 — Real-world: hunt down a slow query, then fix it

```javascript
db.setProfilingLevel(1, { slowms: 100 })          // record ops slower than 100ms
// ...let the app run...
db.system.profile.find().sort({ millis: -1 }).limit(5)   // the 5 slowest operations
// take the worst one's filter/sort and explain() it, then add the right index
```

**Why this works:** the profiler surfaces the actual slow operations from real traffic, so you tune
what's genuinely hurting rather than guessing.

## Example 3 — Pitfall: an in-memory `SORT` you didn't notice

```javascript
db.products.find({ category: "office" }).sort({ price: -1 }).explain("executionStats")
// winningPlan shows a SORT stage → results were sorted in memory
```

**Why this bites:** even with an index on `category`, sorting by `price` with no supporting index
forces an in-memory `SORT` (which can hit a memory limit on large result sets). A compound index
`{ category: 1, price: -1 }` removes the `SORT` stage entirely.

# Common Mistakes

- **Not checking `explain()`.** Assuming an index is used without verifying it.
- **Ignoring the `SORT` stage.** In-memory sorts are slow and capped — index the sort order.
- **Only reading the plan, not the numbers.** `executionStats`' examined-vs-returned gap is the real
  tell.
- **Tuning by guesswork.** Use the profiler to find the *actual* slow queries first.
- **Leaving unused indexes.** `$indexStats` reveals them; they cost writes for no benefit.

# Best Practices

- Run **`explain("executionStats")`** on important queries; aim for **examined ≈ returned** and **no
  `COLLSCAN`/`SORT`**.
- Design indexes with **ESR** to serve filter *and* sort (removing in-memory sorts).
- Use the **profiler** (or Atlas Performance Advisor) to find slow queries in production, then fix by
  measurement.
- Audit with **`$indexStats`** and drop **unused** indexes.

# Summary

- **`explain()`** shows how a query ran; **`executionStats`** gives real numbers.
- **`IXSCAN`** good, **`COLLSCAN`** usually bad; a **`SORT`** stage means an avoidable in-memory sort.
- Aim for **`nReturned ≈ totalKeysExamined ≈ totalDocsExamined`**; a big gap signals wasted work.
- Fix with the **right (often compound, ESR-ordered) index**, then re-check the plan.
- Find slow queries in production with the **profiler**, **slow log**, **`currentOp`**, and Atlas
  **Performance Advisor**.

# Flash Cards

Q: Which explain() mode gives you real execution numbers, and what are the key ones?
A: `executionStats`. The key numbers are nReturned, totalKeysExamined, totalDocsExamined, and executionTimeMillis.

Q: What is the difference between IXSCAN and COLLSCAN in a plan?
A: IXSCAN means the query used an index to find matches (good); COLLSCAN means it scanned every document because no index applied (usually bad).

Q: What does a SORT stage in the winning plan indicate, and how do you remove it?
A: An in-memory sort — the results weren't returned in order by an index. Add an index covering the sort order (ESR) so the index supplies the order and the SORT stage disappears.

Q: What does an efficient query look like in executionStats numbers?
A: nReturned ≈ totalKeysExamined ≈ totalDocsExamined — it examined about as much as it returned. A large gap (examined ≫ returned) means wasted work.

Q: What indicates a covered query in the stats?
A: totalDocsExamined is 0 and there's no FETCH stage — the query was answered from the index alone.

Q: How do you find slow queries in production without explaining every one by hand?
A: Use the database profiler (system.profile), the slow query log, db.currentOp(), mongostat/mongotop, or (on Atlas) the Performance Advisor — then explain() the worst offenders.

# Exercises

### Easy
Run `explain("executionStats")` on a `find` for a field with no index. Identify the stage (COLLSCAN)
and note `totalDocsExamined` versus `nReturned`. Then add an index and re-run, describing what changed.

### Medium
Take a query that filters on one field and sorts on another with no supporting index. From the plan,
find the `SORT` stage. Design the compound index that removes it, add it, and confirm the `SORT` stage
is gone. Explain why the ESR ordering matters here.

### Challenging
Enable the profiler at a 50ms threshold, generate some slow queries, and pull the slowest from
`system.profile`. For the worst one, use `explain` to diagnose it (COLLSCAN? SORT? examined ≫
returned?), propose a fix, and describe how you'd confirm the fix worked using the same numbers.

# Further Reading

- MongoDB Manual — *Analyze Query Performance*: <https://www.mongodb.com/docs/manual/tutorial/analyze-query-plan/>
- MongoDB Manual — *Explain Results*: <https://www.mongodb.com/docs/manual/reference/explain-results/>
- MongoDB Manual — *Database Profiler*: <https://www.mongodb.com/docs/manual/tutorial/manage-the-database-profiler/>
- MongoDB Manual — *Query Optimization*: <https://www.mongodb.com/docs/manual/core/query-optimization/>
