export interface RateLimitRule {
  /** Namespaces the Redis key so unrelated routes never share a counter. */
  name: string;
  limit: number;
  windowSeconds: number;
  keyBy: "ip" | "ip+email" | "apiKey";
}
