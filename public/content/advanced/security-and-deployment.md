---
id: lesson-23
slug: security-and-deployment
title: "Security, Authentication, and Production Deployment"
level: advanced
order: 23
duration: 22
tags:
  - security
  - authentication
  - authorization
  - rbac
  - deployment
summary: "Running MongoDB safely in production — enabling access control with authentication, granting least-privilege access through role-based authorization, encrypting traffic with TLS and restricting network exposure, backing up your data, and the deployment choices that keep a cluster reliable."
---

# Learning Objectives

By the end of this lesson you will be able to:

- Enable **authentication** and explain why an exposed, unauthenticated database is dangerous.
- Apply **role-based access control (RBAC)** with **least privilege**.
- Protect data with **TLS**, restricted **network exposure**, and **encryption at rest**.
- Choose sound **deployment and backup** practices for production.

# Why It Matters

The most common MongoDB disaster isn't a bug — it's a database left **open to the internet with no
password**. Automated scanners find these in minutes and steal or ransom the data. Security is not an
add-on; it's the difference between a safe deployment and a headline. And beyond security, production
MongoDB needs the right topology, backups, and monitoring so it stays available and recoverable. This
lesson is the checklist for going live responsibly.

# Concept Explanation

### Authentication: prove who you are

By default a fresh `mongod` may run **without access control**, meaning anyone who can reach it has
full access. **Enable authentication** so clients must log in:

```javascript
// Create an administrative user (on the admin database), then restart with auth enabled.
use admin
db.createUser({
  user: "appAdmin",
  pwd: passwordPrompt(),                 // never hard-code the password
  roles: [ { role: "userAdminAnyDatabase", db: "admin" } ]
})
// Start mongod with --auth (or security.authorization: enabled in the config file).
```

MongoDB supports several authentication mechanisms: **SCRAM** (username/password, the default),
**x.509** certificates, and (in Enterprise) **LDAP** and **Kerberos**. For most deployments, SCRAM
with strong passwords — or Atlas-managed auth — is the baseline.

### Authorization: least privilege via roles

Authentication says *who* you are; **authorization** says *what you may do*. MongoDB uses **role-based
access control (RBAC)**: you grant users **roles**, each a bundle of permissions.

Built-in roles include:

- **`read`** / **`readWrite`** — read / read-and-write a database.
- **`dbAdmin`** — indexes, stats, and admin tasks on a database.
- **`userAdmin`** — manage users and roles on a database.
- **`clusterAdmin`** — cluster-wide administration.
- **`root`** — superuser (avoid for everyday use).

Follow the **principle of least privilege**: give each application user only the roles it needs —
usually `readWrite` on **one** database — not `root`. You can also define **custom roles** scoped to
specific actions and even specific collections.

```javascript
use shop
db.createUser({
  user: "shopApp",
  pwd: passwordPrompt(),
  roles: [ { role: "readWrite", db: "shop" } ]   // exactly what the app needs, nothing more
})
```

### Network exposure: don't be on the open internet

- **Bind to trusted interfaces.** Modern MongoDB defaults to listening on **localhost**; only widen
  `bindIp` deliberately, behind a firewall or private network (VPC). Never expose the database port
  directly to the public internet.
- **Firewall / security groups.** Allow only your application servers to reach port **27017**.
- On **Atlas**, use the **IP access list** and private networking (peering / private endpoints).

Enabling auth *and* restricting the network are complementary — do both.

### Encryption: in transit and at rest

- **TLS/SSL** encrypts traffic between clients and the server so credentials and data can't be
  sniffed. Enable it for anything beyond a local dev box.
- **Encryption at rest** protects the on-disk data files (via the storage engine's encryption, in
  Enterprise/Atlas) so stolen disks don't leak data.
- For the highest sensitivity, **client-side field-level encryption** encrypts specific fields before
  they ever reach the server.

### Backups and recovery

Data safety needs **backups**, tested by restoring them:

- **`mongodump` / `mongorestore`** — logical backup/restore of collections (good for smaller data
  sets).
- **Filesystem/volume snapshots** — fast physical backups of the data files.
- **Atlas backups** — managed, scheduled, with **point-in-time** recovery using the oplog.

A backup you've never restored is a hope, not a plan — periodically **test recovery**.

### Deployment choices

- **Run a replica set, not a standalone**, in production — you need failover and it's required for
  transactions.
- **Size for the working set**: keep the frequently-accessed data and indexes comfortably in RAM;
  disk-bound working sets are slow.
- **Use connection pooling** (drivers do this) rather than opening a connection per request.
- **Monitor**: track replication lag, slow queries (the profiler), and resource use;
  Atlas and Ops Manager provide dashboards and alerts.
- **Keep credentials out of code** — use environment variables or a secrets manager.

# Key Terminology

- **Authentication** — verifying identity (SCRAM, x.509, LDAP, Kerberos).
- **Authorization (RBAC)** — granting permissions via roles.
- **Least privilege** — giving each user only the access it needs.
- **TLS/SSL** — encryption of data in transit.
- **Encryption at rest** — encryption of on-disk data files.
- **`mongodump`/`mongorestore`** — logical backup and restore tools.

# Options and Trade-offs

| Concern | Weak choice | Strong choice | Why |
| ------- | ----------- | ------------- | --- |
| Access | No auth / `root` for the app | Auth on + least-privilege roles | Limits blast radius of a leak. |
| Network | Bound to `0.0.0.0`, public | Localhost/VPC + firewall + IP list | Keeps the DB off the open internet. |
| Transit | Plaintext | TLS | Prevents credential/data sniffing. |
| Recovery | No backups | Tested backups + point-in-time | You can actually restore after loss. |
| Topology | Standalone | Replica set | Failover + transactions. |

# Worked Example

A minimal "safe to go live" checklist:

```text
[ ] Enable access control (--auth) and create an admin user
[ ] Create an app user with readWrite on ONE database (least privilege)
[ ] Bind to localhost/private network; firewall port 27017 to app servers only
[ ] Enable TLS for client connections
[ ] Deploy as a replica set (odd voting members) with w:"majority" for critical writes
[ ] Configure scheduled backups AND test a restore
[ ] Move all credentials to environment variables / a secrets manager
[ ] Turn on monitoring/alerting (replication lag, slow queries, disk)
```

```javascript
// Create a least-privilege application user:
use shop
db.createUser({
  user: "shopApp",
  pwd: passwordPrompt(),
  roles: [ { role: "readWrite", db: "shop" } ]
})
// The app connects with TLS and these credentials via a connection string held in an env var.
```

# Real World Analogy

Securing MongoDB is like **running a bank vault, not leaving cash on the sidewalk**. **Authentication**
is the **locked door with ID checks** — no one wanders in. **Authorization/least privilege** is giving
each teller a key to **only their own drawer**, not the whole vault (so a stolen key does limited
damage). **TLS** is an **armored car** for money in transit; **encryption at rest** means the cash in
the vault is itself **useless if the safe is stolen**. **Backups** are the **insurance policy** — and
like insurance, worthless until you've verified it pays out (test your restores). Leaving `mongod`
open on the internet with no auth is the sidewalk-cash option; automated thieves will find it fast.

# Examples

## Example 1 — Basic: least-privilege app user

```javascript
use inventory
db.createUser({ user: "svc", pwd: passwordPrompt(), roles: [ { role: "readWrite", db: "inventory" } ] })
```

**Why this works:** the service can read and write only the `inventory` database — if its credentials
leak, the attacker can't touch other databases or administer the cluster.

## Example 2 — Real-world: restrict the network and encrypt

```text
config file (mongod.conf):
  net:
    bindIp: 127.0.0.1,10.0.0.5        # localhost + private app-server subnet only
    tls:
      mode: requireTLS
      certificateKeyFile: /etc/ssl/mongodb.pem
  security:
    authorization: enabled
```

**Why this works:** the server accepts connections only from trusted addresses, requires TLS, and
enforces authentication — three independent barriers, so one misconfiguration doesn't expose the data.

## Example 3 — Pitfall: open to the internet, no auth

```text
mongod --bind_ip 0.0.0.0        # listening on every interface, no --auth
```

**Why this bites:** the database is reachable from the public internet with **no password** — the
classic cause of mass MongoDB data breaches and ransom attacks. Scanners find open port 27017 in
minutes. Always enable auth and restrict `bindIp`.

# Common Mistakes

- **Running without authentication.** The single biggest cause of MongoDB breaches.
- **Exposing the database to the internet.** Bind to private interfaces and firewall the port.
- **Giving the app `root`.** Use least-privilege roles scoped to one database.
- **Plaintext connections.** Enable TLS so credentials aren't sniffable.
- **Untested backups.** A backup you've never restored may not work when you need it.

# Best Practices

- **Enable auth**, create an admin user, and give each app a **least-privilege** role.
- **Restrict the network** (localhost/VPC + firewall + Atlas IP list) and **require TLS**.
- Run a **replica set**, use **`w: "majority"`** for critical writes, and keep the **working set in
  RAM**.
- Schedule backups and **test restores**; keep **credentials out of code**; enable **monitoring**.

# Summary

- **Enable authentication** — an unauthenticated, internet-exposed MongoDB is the classic breach.
- Grant access with **RBAC** and **least privilege** (e.g. `readWrite` on one database, not `root`).
- Restrict **network exposure** (bind private, firewall port 27017) and require **TLS**; add
  **encryption at rest** for sensitive data.
- Back up with **`mongodump`**/snapshots/**Atlas**, and **test restores**.
- Deploy as a **replica set** with monitoring, appropriate **write concern**, and **secrets kept out
  of code**.

# Flash Cards

Q: What is the single most common cause of real-world MongoDB data breaches?
A: A MongoDB instance exposed to the internet with no authentication enabled — automated scanners find the open port and access the data.

Q: What is the difference between authentication and authorization?
A: Authentication verifies who you are (e.g. SCRAM username/password); authorization (RBAC) determines what you're allowed to do, via roles granted to the user.

Q: What does the principle of least privilege mean for a database user?
A: Grant each user only the access it needs — typically `readWrite` on a single database — rather than broad roles like `root`, so a leaked credential does limited damage.

Q: What do TLS and encryption at rest each protect?
A: TLS encrypts data in transit (so credentials/data can't be sniffed on the network); encryption at rest encrypts the on-disk data files (so stolen disks don't leak data).

Q: Why should production MongoDB run as a replica set rather than a standalone?
A: A replica set provides automatic failover and redundancy (and is required for multi-document transactions); a standalone is a single point of failure.

Q: Why must you test your backups, not just take them?
A: A backup you've never restored may be incomplete or corrupt; only a tested restore proves you can actually recover after data loss.

# Exercises

### Easy
Write the command to create an application user with `readWrite` on a single database `shop`. Explain
why this is safer than granting the `root` role, in terms of least privilege.

### Medium
List the network and encryption steps you'd take before exposing a MongoDB deployment beyond your
laptop: bindIp, firewall, TLS, and (on Atlas) the IP access list. Explain why enabling auth alone is
not sufficient.

### Challenging
Design a "go-live" security and reliability checklist for a small production service: cover
authentication, least-privilege roles, network restriction, TLS, replica-set topology, write concern
for critical data, backups with tested restore, and secrets management. Justify each item in one line.

# Further Reading

- MongoDB Manual — *Security Checklist*: <https://www.mongodb.com/docs/manual/administration/security-checklist/>
- MongoDB Manual — *Authentication*: <https://www.mongodb.com/docs/manual/core/authentication/> · *Role-Based Access Control*: <https://www.mongodb.com/docs/manual/core/authorization/>
- MongoDB Manual — *TLS/SSL*: <https://www.mongodb.com/docs/manual/core/security-transport-encryption/>
- MongoDB Manual — *Back Up and Restore*: <https://www.mongodb.com/docs/manual/core/backups/>
