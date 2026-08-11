// src/services/rateLimiter.js

const { redis } = require("../config/redis");

/* -------------------- LUA SCRIPTS -------------------- */

/**
 * Concurrency acquire:
 * Increment counter only if below limit
 */
const acquireConcurrencyLua = `
local current = tonumber(redis.call("GET", KEYS[1]) or "0")
local limit = tonumber(ARGV[1])

if current < limit then
  redis.call("INCR", KEYS[1])
  return 1
end

return 0
`;

/**
 * Concurrency release:
 * Decrement counter safely
 */
const releaseConcurrencyLua = `
local current = tonumber(redis.call("GET", KEYS[1]) or "0")
if current > 0 then
  redis.call("DECR", KEYS[1])
end
return 1
`;

/**
 * Token bucket for RPS limiting
 */
const tokenBucketLua = `
local key = KEYS[1]
local rate = tonumber(ARGV[1])
local now = tonumber(ARGV[2])

local data = redis.call("HMGET", key, "tokens", "last")
local tokens = tonumber(data[1]) or rate
local last = tonumber(data[2]) or now

tokens = math.min(rate, tokens + (now - last) * rate)

if tokens < 1 then
  redis.call("HMSET", key, "tokens", tokens, "last", now)
  return 0
end

redis.call("HMSET", key, "tokens", tokens - 1, "last", now)
return 1
`;

/* -------------------- CONFIG -------------------- */

const MAX_CONCURRENT = Number(process.env.JUDGE0_MAX_CONCURRENT || 200);
const MAX_RPS = Number(process.env.JUDGE0_MAX_RPS || 200);

const CONCURRENCY_KEY = "judge0:concurrency";
const TOKEN_KEY = "judge0:tokens";

/* -------------------- HELPERS -------------------- */

async function acquireConcurrency() {
  const ok = await redis.eval(
    acquireConcurrencyLua,
    1,
    CONCURRENCY_KEY,
    MAX_CONCURRENT
  );

  if (!ok) {
    throw new Error("Judge0 concurrency limit reached");
  }
}

async function releaseConcurrency() {
  await redis.eval(releaseConcurrencyLua, 1, CONCURRENCY_KEY);
}

async function acquireToken() {
  const now = Date.now() / 1000;

  const ok = await redis.eval(
    tokenBucketLua,
    1,
    TOKEN_KEY,
    MAX_RPS,
    now
  );

  if (!ok) {
    throw new Error("Judge0 RPS limit reached");
  }
}

/* -------------------- PUBLIC API -------------------- */

/**
 * Wrap any Judge0 HTTP call with global rate limiting
 */
async function withJudge0RateLimit(fn) {
  await acquireConcurrency();
  await acquireToken();

  try {
    return await fn();
  } finally {
    // ALWAYS release concurrency slot
    await releaseConcurrency();
  }
}

module.exports = {
  withJudge0RateLimit
};
