// src/workers/schedulers.js
const { QueueScheduler } = require('bullmq');
const { connection } = require('../config/redis');

// Enables delayed jobs, retries, and stalled job recovery
new QueueScheduler("submission-submit", { connection });
new QueueScheduler("submission-poll", { connection });
