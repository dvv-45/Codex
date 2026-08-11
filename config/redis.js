const IORedis = require("ioredis");

/**
 * Redis connection used ONLY by BullMQ
 */
  const connection = new IORedis({
  host: "127.0.0.1",
  port: 6379,
  password: undefined,

  maxRetriesPerRequest: null, // REQUIRED by BullMQ
  enableReadyCheck: false,

  retryStrategy(times) {
    return Math.min(times * 50, 2000);
  }
});

/**
 * Redis connection for app logic (rate limiter, Lua)
 */
  const redis = new IORedis({
  host: "127.0.0.1",
  port: 6379,
  password: undefined,

  maxRetriesPerRequest: null,
  enableReadyCheck: false,

  retryStrategy(times) {
    return Math.min(times * 50, 2000);
  }
});

exports.connection = connection;
exports.redis = redis;

/**
 * Graceful shutdown
 */
function shutdown() {
  connection.quit();
  redis.quit();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);



