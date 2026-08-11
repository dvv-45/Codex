const { Queue } = require('bullmq');
const { connection } = require('../config/redis');

module.exports = new Queue("submission-poll", {
  connection,
  defaultJobOptions: {
    attempts: 100,
    backoff: {
      type: "fixed",
      delay: 100 
    },
    removeOnComplete: true,
    removeOnFail: false
  }
});
