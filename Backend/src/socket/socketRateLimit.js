import redisWrapper from "../config/redis.js";

const localBuckets = new Map();
const MAX_LOCAL_KEYS = 20_000;

/**
 * Checks a Socket.IO rate limit using Redis atomic counters when available,
 * with a bounded per-process sliding window fallback.
 */
export const checkSocketRate = async (key, maxCount, windowMs) => {
  try {
    const res = await redisWrapper.incrWindow(`srl:${key}`, windowMs);
    if (res !== null) {
      return res.count <= maxCount;
    }
  } catch {
    // Fall through to bounded local window
  }

  const now = Date.now();
  const cutoff = now - windowMs;
  if (localBuckets.size >= MAX_LOCAL_KEYS) {
    localBuckets.clear();
  }
  const timestamps = (localBuckets.get(key) || []).filter((t) => t > cutoff);
  if (timestamps.length >= maxCount) {
    localBuckets.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  localBuckets.set(key, timestamps);
  return true;
};

export const clearSocketRateBuckets = (prefix) => {
  for (const k of localBuckets.keys()) {
    if (k.startsWith(prefix)) localBuckets.delete(k);
  }
};
