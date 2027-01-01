import redis from "redis";
import logger from "../utils/logger.js";

const client = redis.createClient({
  username: "default",
  password: process.env.REDIS_PASSWORD,
  socket: {
    host: process.env.REDIS_STRING,
    port: process.env.REDIS_PORT_NO
      ? Number(process.env.REDIS_PORT_NO)
      : undefined,
  },
});

client.on("error", (err) => {
  logger.error({ err }, "Redis client error");
});

client.on("connect", () => {
  logger.info("Redis connected");
});

client.on("end", () => {
  logger.warn("Redis connection closed");
});

const redisWrapper = {
  isReady: () => client.isOpen,
  connect: async () => {
    if (!client.isOpen && process.env.REDIS_STRING) {
      await client.connect();
    }
  },
  set: (key, value) =>
    client.isOpen ? client.set(key, value) : Promise.resolve(null),
  get: (key) => (client.isOpen ? client.get(key) : Promise.resolve(null)),
  del: (key) => (client.isOpen ? client.del(key) : Promise.resolve(null)),
  exists: (key) => (client.isOpen ? client.exists(key) : Promise.resolve(null)),
  expire: (key, seconds) =>
    client.isOpen ? client.expire(key, seconds) : Promise.resolve(null),
  expireAt: (key, timestamp) =>
    client.isOpen ? client.expireAt(key, timestamp) : Promise.resolve(null),
  zAdd: (key, members) =>
    client.isOpen ? client.zAdd(key, members) : Promise.resolve(null),
  zCard: (key) => (client.isOpen ? client.zCard(key) : Promise.resolve(0)),
  zRemRangeByScore: (key, min, max) =>
    client.isOpen
      ? client.zRemRangeByScore(key, min, max)
      : Promise.resolve(null),
  /**
   * Atomically increments a counter for `key` and sets TTL `windowMs` on first hit.
   * Returns { count, ttlMs } or null if Redis is not open.
   */
  incrWindow: async (key, windowMs) => {
    if (!client.isOpen) return null;
    const count = await client.incr(key);
    if (count === 1) {
      await client.pExpire(key, windowMs);
    }
    let ttlMs = await client.pTTL(key);
    if (ttlMs < 0) {
      await client.pExpire(key, windowMs);
      ttlMs = windowMs;
    }
    return { count, ttlMs };
  },
  decr: (key) => (client.isOpen ? client.decr(key) : Promise.resolve(null)),
  getClient: () => client,
};

export default redisWrapper;
