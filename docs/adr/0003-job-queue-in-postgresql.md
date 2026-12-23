# ADR 0003: Run the export job queue in PostgreSQL

## Status

Accepted.

## Context

Product export is asynchronous: the request answers 202 and a worker builds the CSV later. The job must survive a
restart, and more than one instance may run. A broker such as Redis would add a service to operate for one queue.

## Decision

Keep the queue in the `jobs` table. A worker scheduled with `@nestjs/schedule` polls every second and claims the oldest
pending job inside a transaction with `FOR UPDATE SKIP LOCKED`, so several workers take different jobs without waiting
for each other. The worker builds the CSV by paging the products by key, not by offset. A job left `running` for more
than five minutes belongs to a worker that is gone and is marked failed. On startup the worker runs once, so jobs left
by a previous process are handled at once.

## Consequences

- No extra infrastructure, and a job survives a restart because its state is in the database.
- Latency is up to the polling interval; throughput is bounded by PostgreSQL, which is enough for this API.
- There is no retry of a stale job: it fails and the client requests a new export.
