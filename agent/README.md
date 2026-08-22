# LocalFix Agent

Go module, own toolchain, not part of the pnpm workspace. Single static
binary that reports local machine health to a LocalFix API instance
every 30s (ARCHITECTURE.md §2.3).

## Layout

```
agent/
├── cmd/agent/main.go          entrypoint -- wires everything together,
│                               contains the one TODO (see below)
├── internal/config/           config file loading (done)
├── internal/metrics/          gopsutil-based collection (done)
├── internal/heartbeat/        HTTP client for POST /ingest/heartbeat (done)
├── config.example.json        copy to config.json and fill in a real key
└── Makefile                   native build + cross-compilation
```

Everything is implemented **except the loop itself** (`run` in
`cmd/agent/main.go`) -- that's this project's Day 9, and it's the one
piece meant to be hand-written rather than generated (ROADMAP.md: "Hand-
write the three load-bearing pieces yourself... agent heartbeat loop").

## Getting a device API key

An org owner issues one from the business portal's API (no UI for this
yet -- Day 7/8 built the CRUD, a key-management screen isn't built):

```
POST /orgs/:orgId/devices/:deviceId/api-key
Authorization: Bearer <owner's JWT>
```

The response's `key` field is shown exactly once. Put it in `config.json`
(copy `config.example.json`; the real file is gitignored).

## Running it

```
go run ./cmd/agent -config config.json
```

## Building

```
make build          # native, for whatever platform you're on
make build-all       # windows/amd64, linux/amd64, linux/arm64, darwin/arm64
```

Binaries land in `bin/` (gitignored). Each cross-compiled target builds
with `CGO_ENABLED=0` -- gopsutil can use cgo on darwin, but forcing it
off is what makes these genuinely static, dependency-free binaries, and
it's what lets you cross-compile for Linux/Windows from this Mac without
a cross C toolchain.

## What's already built for you

- **`config.Load(path)`** (`internal/config/config.go`) -- reads and
  validates `config.json`. Returns `*config.Config` with `.APIBaseURL`
  and `.DeviceAPIKey`.
- **`metrics.Collect(ctx, httpClient, apiBaseURL)`**
  (`internal/metrics/metrics.go`) -- one snapshot: CPU/mem/disk percent,
  uptime, OS, and latency (measured as a round trip to the API's own
  `/health`, per ARCHITECTURE.md §2.3 -- not an external ping target).
  Returns `metrics.Snapshot`.
- **`heartbeat.NewPayload(snapshot)`** -- converts a `Snapshot` into the
  exact JSON shape the API expects.
- **`heartbeat.Client.Send(ctx, payload)`**
  (`internal/heartbeat/client.go`) -- POSTs one heartbeat, authenticated
  by the device key. No timeout of its own -- that's the caller's job
  (see below), since "how long is one attempt allowed to hang" is a
  decision the retry loop makes.

## The TODO: `run` in `cmd/agent/main.go`

Every `heartbeatInterval` (30s), it needs to:

1. Collect a snapshot and send it, bounding the attempt with a timeout.
2. On failure, buffer the payload (bounded to `maxBufferedFailed`,
   oldest dropped when full) and retry with jittered backoff.
3. On the next successful send, flush anything buffered, oldest first.

## Go idioms you'll need

Three pieces, each small.

### 1. A ticker, for "do this every 30s"

```go
ticker := time.NewTicker(30 * time.Second)
defer ticker.Stop()

for {
    select {
    case <-ticker.C:
        // runs once per tick
    }
}
```

`ticker.C` is a channel that receives a value on every interval.
`select` waits until a case is ready to run -- with one case, that's just
"block until the next tick." `defer ticker.Stop()` schedules cleanup to
run when `run` returns, however it returns (normal return, or later a
`return err`) -- pairing acquire/release with `defer` is the standard Go
pattern for anything you `New`/`Open`/`Lock` (here: a ticker that would
otherwise leak its internal timer).

You'll also want a second case so the loop can be stopped from outside
(the caller's `context.Context`, already threaded through `run`'s
signature):

```go
for {
    select {
    case <-ticker.C:
        // do work
    case <-ctx.Done():
        return ctx.Err()
    }
}
```

`ctx.Done()` returns a channel that closes when the context is canceled.
`select` runs whichever case becomes ready first.

### 2. `context.WithTimeout`, for "don't hang forever on one attempt"

```go
attemptCtx, cancel := context.WithTimeout(ctx, requestTimeout)
defer cancel()

resp, err := client.Send(attemptCtx, payload)
```

A `context.Context` carries a deadline through a call chain.
`WithTimeout` derives a *child* context that auto-cancels after the
duration, or when the parent (`ctx`, the whole program's lifetime) is
canceled -- whichever happens first. `client.Send` passes this straight
into the HTTP request, so a hung connection (wifi drops mid-request)
aborts instead of blocking forever. Always `defer cancel()`: even when
the request finishes well under the timeout, `cancel()` releases the
context's internal timer immediately rather than leaving it running in
the background for the rest of the duration -- a very common Go leak if
skipped.

### 3. A bounded buffer, for "don't lose data on a flaky connection"

Go has no built-in ring buffer; for a small bounded FIFO, a plain slice
with manual trimming is the idiomatic choice:

```go
var failed []heartbeat.Payload

func bufferFailed(p heartbeat.Payload) {
    failed = append(failed, p)
    if len(failed) > maxBufferedFailed {
        failed = failed[1:] // drop the oldest
    }
}
```

`append` grows the slice. `failed[1:]` re-slices starting at index 1,
dropping the first (oldest) element -- fine for a small bound like 20;
not how you'd do this for a buffer of thousands (each drop is an O(n)
shift), but that's not this.

To flush on the next successful send:

```go
for len(failed) > 0 {
    if _, err := client.Send(ctx, failed[0]); err != nil {
        break // still failing -- stop, try the rest again next tick
    }
    failed = failed[1:]
}
```

### Jittered backoff

"Jittered" means adding a random component to the retry delay, not just
doubling it. If every agent in an office loses and regains connectivity
at the same moment (one flaky router), pure exponential backoff has them
all retry in lockstep, hammering the API the instant it's reachable
again. A random jitter spreads that out:

```go
backoff := time.Second
jitter := time.Duration(rand.Int63n(int64(backoff)))
time.Sleep(backoff + jitter)
backoff *= 2
```
