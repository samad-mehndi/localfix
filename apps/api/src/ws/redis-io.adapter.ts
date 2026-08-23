import type { INestApplicationContext } from "@nestjs/common";
import { IoAdapter } from "@nestjs/platform-socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import Redis from "ioredis";
import type { ServerOptions } from "socket.io";
import { ENV } from "../config/env.constants";
import type { Env } from "../config/env.schema";

// Plugs socket.io into Redis pub/sub (ARCHITECTURE.md §2.5) so
// `server.to(room).emit(...)` reaches a client connected to a *different*
// API instance than the one that called it -- e.g. instance A handles the
// ingest heartbeat and publishes, instance B is holding the browser's
// socket. Without this, rooms are process-local and multi-instance
// deployments silently drop events.
export class RedisIoAdapter extends IoAdapter {
  private redisAdapter: ReturnType<typeof createAdapter> | undefined;

  constructor(private readonly app: INestApplicationContext) {
    super(app);
  }

  async connectToRedis(): Promise<void> {
    const env = this.app.get<Env>(ENV);
    // A dedicated pair of connections, not the app's shared REDIS_CLIENT --
    // the subscriber half of a pub/sub pair can't issue other commands on
    // the same ioredis connection.
    const pubClient = new Redis(env.REDIS_URL);
    const subClient = pubClient.duplicate();
    this.redisAdapter = createAdapter(pubClient, subClient);
  }

  createIOServer(port: number, options?: ServerOptions): unknown {
    const env = this.app.get<Env>(ENV);
    const server = super.createIOServer(port, {
      ...options,
      cors: { origin: env.WEB_ORIGIN, credentials: true },
    });
    if (!this.redisAdapter) {
      throw new Error("RedisIoAdapter.connectToRedis() must be called before the server starts");
    }
    server.adapter(this.redisAdapter);
    return server;
  }
}
