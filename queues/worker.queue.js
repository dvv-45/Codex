const { Queue } = require('bullmq');
const { connection } = require('../config/redis');



  
exports.submitQueue = new Queue("submission-submit", {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 500
    },
    removeOnComplete: true,
    removeOnFail: false
  }
});
