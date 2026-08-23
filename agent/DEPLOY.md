# Deploying the agent

Covers getting a built binary running persistently on a real machine
(ROADMAP.md Day 10: "Deploy agent to 2-3 real devices... Fix what breaks").
For building the binaries themselves and how the code works, see
`README.md`.

## 1. Build

```
cd agent
make build-all
```

Produces, in `bin/`:

| Target | File |
|---|---|
| Windows (old PC, typical) | `localfix-agent-windows-amd64.exe` |
| Linux x86_64 (old PC, if it's not Windows) | `localfix-agent-linux-amd64` |
| Linux ARM64 (Raspberry Pi 4/5 running 64-bit Pi OS) | `localfix-agent-linux-arm64` |
| macOS Apple Silicon | `localfix-agent-darwin-arm64` |

If a target machine is a **32-bit** Raspberry Pi OS (older Pi 3 images
default to this) or a 32-bit ARM board generally, none of today's four
binaries will run -- that needs a `GOARCH=arm` build, not currently in
the Makefile. Check with `uname -m` on the Pi first: `aarch64` is 64-bit
(covered), `armv7l` is not.

## 2. Get a device API key

From the business portal's API (no key-management UI yet -- Day 7/8
built the CRUD only):

```
POST /orgs/:orgId/devices/:deviceId/api-key
Authorization: Bearer <owner's JWT>
```

The `key` field in the response is shown exactly once. If you lose it,
issue a new one (it revokes the old one, per the partial-unique-index
design -- see ARCHITECTURE.md §5).

## 3. Copy the binary + config to the machine

Each target machine needs the binary and a `config.json` (see
`config.example.json`) with a real `api_base_url` (reachable from that
machine -- `localhost` won't resolve to your dev laptop from a different
device on the network; use your laptop's LAN IP or a deployed API URL)
and the device's own key.

## 4. Run it persistently

### Linux (old PC or Raspberry Pi) -- systemd

```ini
# /etc/systemd/system/localfix-agent.service
[Unit]
Description=LocalFix monitoring agent
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/opt/localfix/localfix-agent-linux-arm64 -config /opt/localfix/config.json
WorkingDirectory=/opt/localfix
Restart=on-failure
RestartSec=5
User=localfix

[Install]
WantedBy=multi-user.target
```

```
sudo mkdir -p /opt/localfix
sudo cp localfix-agent-linux-arm64 config.json /opt/localfix/
sudo useradd --system --no-create-home localfix   # if it doesn't exist
sudo chown -R localfix:localfix /opt/localfix
sudo systemctl daemon-reload
sudo systemctl enable --now localfix-agent
sudo systemctl status localfix-agent
journalctl -u localfix-agent -f   # tail logs
```

`systemctl stop localfix-agent` sends SIGTERM -- the agent's signal
handling (see README.md) shuts down cleanly and logs "agent stopped" with
exit status 0, so `Restart=on-failure` won't fight a deliberate stop.

### Windows (old PC) -- Task Scheduler

No Windows service wrapper today (that's a real added dependency --
`nssm` or similar -- not something to reach for before it's actually
needed). Task Scheduler covers "starts on boot, restarts if it dies"
without one:

1. Copy `localfix-agent-windows-amd64.exe` and `config.json` into the
   same folder, e.g. `C:\LocalFix\`.
2. Task Scheduler → Create Task (not "Basic Task" -- it has fewer
   options):
   - General: "Run whether user is logged on or not", "Run with highest
     privileges".
   - Triggers: "At startup".
   - Actions: Start a program → `C:\LocalFix\localfix-agent-windows-amd64.exe`,
     arguments `-config C:\LocalFix\config.json`.
   - Settings: check "If the task fails, restart every" (e.g. 1 minute).
3. Right-click the task → Run, to start it immediately without rebooting.

### macOS -- launchd

```xml
<!-- ~/Library/LaunchAgents/dev.localfix.agent.plist -->
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>dev.localfix.agent</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/local/bin/localfix-agent-darwin-arm64</string>
    <string>-config</string>
    <string>/usr/local/etc/localfix/config.json</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>/tmp/localfix-agent.log</string>
  <key>StandardErrorPath</key><string>/tmp/localfix-agent.log</string>
</dict>
</plist>
```

```
launchctl load ~/Library/LaunchAgents/dev.localfix.agent.plist
```

## 5. Verify

Watch the device flip to `online` in Postgres or via the API, same as
the Day 8/9 verification:

```
GET /orgs/:orgId/devices/:deviceId
```

`status` should be `online` and `last_heartbeat_at` recent within the
last ~30-60s.

## Troubleshooting log

Empty for now -- ROADMAP.md calls Day 10 "the day of real bugs." Bring
back whatever breaks on the actual hardware (permission errors, path
issues, architecture mismatches, clock drift) and it goes here as we fix
it, so the next deploy doesn't rediscover the same thing.
