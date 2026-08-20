---
id: lesson-03
slug: installation-and-mongosh
title: "Installing MongoDB and the mongosh Shell"
level: beginner
order: 3
duration: 18
tags:
  - installation
  - mongosh
  - atlas
  - mongod
  - setup
summary: "How to get a running MongoDB — a local Community Server with the mongod process or a free MongoDB Atlas cluster in the cloud — how to connect with the mongosh shell using a connection string, and the handful of shell commands (show dbs, use, show collections) you'll use in every lesson."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Describe the difference between **`mongod`** (the server) and **`mongosh`** (the shell).
- Choose between a **local install** and a free **MongoDB Atlas** cluster.
- **Connect** to a MongoDB deployment with a connection string.
- Navigate with the core shell commands: `show dbs`, `use`, `show collections`.

# Why It Matters

Every command in this course runs against a real MongoDB server. You have two easy paths to one: run
it on your own machine, or spin up a free cloud cluster with Atlas. Either way you'll drive it from
`mongosh`. Getting comfortable with the connect-and-navigate loop now means the rest of the course is
just typing commands into a prompt that already works.

# Concept Explanation

### The server and the shell are two different things

- **`mongod`** is the **MongoDB server** (the "d" is for *daemon*). It's the long-running process
  that actually stores your data and answers queries. It listens on a network **port** — **27017**
  by default.
- **`mongosh`** is the **MongoDB Shell** — a separate program you run to *talk to* a `mongod`. It's
  an interactive JavaScript environment: you type commands, it sends them to the server and prints
  the results.

You always need a server running somewhere; `mongosh` is just the client you point at it.

### Two ways to get a server

**Option 1 — Local (MongoDB Community Server).** Download and install the free **Community Server**
edition, which includes `mongod`. Common routes:

```bash
# macOS (Homebrew)
brew tap mongodb/brew
brew install mongodb-community

# Ubuntu/Debian: add MongoDB's official apt repository, then
sudo apt-get install -y mongodb-org

# Or run it in Docker without installing anything
docker run -d --name mongo -p 27017:27017 mongo
```

Install `mongosh` too (it ships separately, or is bundled by some installers). Then start the server
and connect.

**Option 2 — MongoDB Atlas (cloud, no install).** **Atlas** is MongoDB's managed service. Create a
free account, deploy a free-tier **M0 cluster**, add your IP to the access list, create a database
user, and copy the connection string it gives you. MongoDB runs the servers; you just connect.

For learning, either works. Atlas avoids all local setup; a local install is fully offline and fast.

### Connecting with `mongosh`

Run `mongosh` with a **connection string** (a URI that says where the server is and who you are):

```bash
# Connect to a local server on the default port (this is also the default)
mongosh

# Explicit local URI
mongosh "mongodb://localhost:27017"

# Atlas uses the mongodb+srv:// scheme with your cluster host and user
mongosh "mongodb+srv://<user>:<password>@cluster0.abcde.mongodb.net/"
```

The `mongodb://` and `mongodb+srv://` schemes are the standard **connection string** formats. Never
paste real passwords into shared files or screenshots.

### Getting around inside the shell

Once connected, a few commands orient you:

```javascript
show dbs                 // list databases (that hold data)
use shop                 // switch to the 'shop' database (creating it lazily)
db                       // print the current database name
show collections         // list collections in the current database
db.products.find()       // run a query against the 'products' collection
```

Two things surprise newcomers:

1. **`use shop` works even if `shop` doesn't exist yet.** MongoDB creates a database (and a
   collection) **lazily** — only when you first write data into it. Until then it won't appear in
   `show dbs`.
2. **`db` is a variable** pointing at the current database. Commands are methods on it, like
   `db.products.insertOne(...)`.

Because `mongosh` is JavaScript, you can also declare variables, loop, and call functions — handy for
quick scripting.

# Key Terminology

- **`mongod`** — the MongoDB server process that stores data and answers queries.
- **`mongosh`** — the interactive shell (client) you use to send commands to a server.
- **Port 27017** — the default TCP port `mongod` listens on.
- **Connection string / URI** — the `mongodb://` or `mongodb+srv://` address used to connect.
- **MongoDB Atlas** — MongoDB's managed cloud database service, with a free M0 tier.
- **Community Server** — the free, self-hosted edition of MongoDB you install locally.

# Options and Trade-offs

| Decision | Local Community Server | MongoDB Atlas (cloud) | How to choose |
| -------- | ---------------------- | --------------------- | ------------- |
| Setup effort | Install `mongod` + `mongosh` | Sign up, deploy M0, copy URI | Atlas is fastest to start; local needs an install. |
| Network | Works fully offline | Needs internet + IP allow-list | Offline work → local; try-anywhere → Atlas. |
| Ops (backups, scaling) | You manage it | MongoDB manages it | Real projects often prefer Atlas; learning works either way. |
| Cost | Free | Free M0 tier (paid tiers scale up) | Both free to learn. |

# Worked Example

Start a local server, connect, and create data lazily:

```bash
# In one terminal: start the server (a data directory must exist/permit writes)
mongod --dbpath ~/mongo-data
```

```javascript
// In another terminal:
mongosh

use bookstore            // switch to a new database (not saved yet)
db.books.insertOne({ title: "Dune", year: 1965 })   // first write creates it
show dbs                 // 'bookstore' now appears, because it has data
show collections         // 'books'
db.books.find()          // see the document you inserted
```

The database and collection sprang into existence on the first `insertOne` — that's lazy creation.

# Real World Analogy

Think of `mongod` as a **library building** that's open and staffed, and `mongosh` as your **library
card and the request slips** you fill out. The building holds all the books (data); your card lets
you walk up to the desk and ask for things. Atlas is like using a **library branch run by
someone else** — you just show up with your card. And `use bookstore` is like asking for a section
that the librarian will set up the moment you actually check a book into it.

# Examples

## Example 1 — Basic: connect and look around

```javascript
mongosh
show dbs
db          // whatever database you're currently on (defaults to 'test')
```

**Why this works:** `mongosh` connects to `localhost:27017` by default, so plain `mongosh` is enough
for a local server; `show dbs` and `db` confirm where you are.

## Example 2 — Real-world: connect to Atlas from your app's shell

```bash
mongosh "mongodb+srv://appuser:S3cret@cluster0.abcde.mongodb.net/shop"
```

This connects as `appuser`, selects the `shop` database, and uses the `+srv` scheme that resolves the
cluster's members automatically.

**Why this works:** the connection string carries everything needed — scheme, credentials, host, and
default database — so one command drops you into the right place.

## Example 3 — Pitfall: "connection refused"

```text
MongoNetworkError: connect ECONNREFUSED 127.0.0.1:27017
```

**Why this bites:** `mongosh` (the client) is running, but no `mongod` (the server) is listening on
that port — or, on Atlas, your current IP isn't on the access list. Start the server, or add your IP
in Atlas. A shell can't talk to a server that isn't there.

# Common Mistakes

- **Confusing `mongod` and `mongosh`.** One is the server; the other is the shell that connects to
  it. You need both.
- **Expecting a new database in `show dbs` immediately.** MongoDB creates databases and collections
  lazily, on first write.
- **Forgetting the Atlas IP allow-list.** A correct URI still fails if your IP isn't permitted.
- **Committing connection strings with passwords.** Keep credentials out of code, screenshots, and
  shared files.

# Best Practices

- Pick one path — **local** or **Atlas** — and get a clean connect working before moving on.
- Keep the default **port 27017** unless you have a reason to change it.
- Store connection strings in **environment variables**, never hard-coded with real passwords.
- Learn the navigation trio — **`show dbs`**, **`use`**, **`show collections`** — you'll use them
  constantly.

# Summary

- **`mongod`** is the server; **`mongosh`** is the shell that connects to it (default port
  **27017**).
- Get a server either by installing **Community Server** locally or deploying a free **Atlas M0**
  cluster.
- Connect with a **connection string** (`mongodb://` or `mongodb+srv://`).
- Navigate with `show dbs`, `use <db>`, `show collections`; databases/collections are created
  **lazily** on first write.

# Flash Cards

Q: What is the difference between `mongod` and `mongosh`?
A: `mongod` is the MongoDB server process that stores data and answers queries; `mongosh` is the interactive shell (client) you use to connect to a server and run commands.

Q: What port does MongoDB listen on by default?
A: TCP port 27017.

Q: What are the two ways this lesson suggests to get a running MongoDB?
A: Install the free Community Server locally (which includes `mongod`), or deploy a free-tier M0 cluster on MongoDB Atlas in the cloud.

Q: When does MongoDB actually create a new database and collection?
A: Lazily — only when you first write data into them. Until then `use newdb` selects it but it won't show up in `show dbs`.

Q: What is a connection string?
A: A URI (`mongodb://...` or `mongodb+srv://...`) that tells `mongosh`/drivers where the server is, who you are, and optionally which database to use.

Q: You get "ECONNREFUSED 127.0.0.1:27017". What are the likely causes?
A: No `mongod` server is running/listening on that port, or (on Atlas) your current IP isn't on the access list.

# Exercises

### Easy
Write, in your own words, one sentence each explaining what `mongod` does and what `mongosh` does.
State MongoDB's default port.

### Medium
Get a working MongoDB (local or Atlas). Connect with `mongosh`, run `show dbs`, `use practice`,
insert one document into a `notes` collection, then confirm `practice` now appears in `show dbs`.
Explain why it didn't appear before the insert.

### Challenging
Compare local vs. Atlas for a small team building a prototype. List two advantages of each, and
recommend one — justify your choice in terms of setup effort, offline access, and who manages
backups and scaling.

# Further Reading

- MongoDB Manual — *Install MongoDB*: <https://www.mongodb.com/docs/manual/installation/>
- mongosh — *The MongoDB Shell*: <https://www.mongodb.com/docs/mongodb-shell/>
- MongoDB Manual — *Connection Strings*: <https://www.mongodb.com/docs/manual/reference/connection-string/>
- MongoDB Atlas — *Get Started*: <https://www.mongodb.com/docs/atlas/getting-started/>
