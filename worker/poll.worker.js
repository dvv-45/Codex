// workers/poll.worker.js

const dotenv = require('dotenv');
dotenv.config({ path: './config.env' });

const mongoose = require("mongoose");
const { Worker } = require("bullmq");

const { connection } = require("../config/redis");
const Submission = require("../models/Submission");
const { pollJudge0 } = require("../services/judge0.client");
const pollQueue = require("../queues/poller.queue");
const { submitQueue } = require("../queues/worker.queue");
const logger = require("../utils/logger");

/* -------------------------------------------------- */
/* Judge0 status → internal verdict mapper             */
/* -------------------------------------------------- */

function mapJudge0Status(status, testCase) {
  const { id, description } = status;

  // Still running / queued
  if (id <= 2) {
    return null;
  }

  if (id === 3) return { result: "Accepted", message: description };
  if (id === 4) return { result: `Wrong Answer on testcase ${testCase}`, message: description };
  if (id === 5) return { result: `Time Limit Exceeded on testcase ${testCase}`, message: description };
  if (id === 6) return { result: `Compilation Error on testcase ${testCase}`, message: description };

  return { result: `Runtime Error on testcase ${testCase}`, message: description };
}

/* -------------------------------------------------- */
/* BOOTSTRAP                                          */
/* -------------------------------------------------- */

let CONNECTION_STRING = process.env.DATABASE;
CONNECTION_STRING = CONNECTION_STRING.replace('<db_password>', process.env.DATABASE_PASSWORD);

async function startPollWorker() {
  /* 1️⃣ Connect MongoDB (MANDATORY per worker process) */
  await mongoose.connect(CONNECTION_STRING);
  logger.info("pollWorker: MongoDB connected");

  /* 2️⃣ Start BullMQ Worker */
  const pollWorker = new Worker(
    "submission-poll",
    async (job) => {
      let {
        submissionId,
        languageCode,
        sourceCode,
        CurrentTestCase,
        LastTestCase,
        token,
        filePath
      } = job.data;

      logger.info(
        { submissionId, CurrentTestCase, LastTestCase, token },
        "pollWorker: received job"
      );

      /* 3️⃣ Fetch Judge0 result */
      const result = await pollJudge0(token);

      /* 4️⃣ Check Judge0 status */
      const verdict = mapJudge0Status(result.status, CurrentTestCase + 1);

      
      if (!verdict) {
        // Still running → re-enqueue poll job
        await pollQueue.add(
          "poll",
          { submissionId, languageCode, sourceCode, CurrentTestCase, LastTestCase, token , filePath },
          { delay: 500 }
        );

        logger.info(
          { submissionId, token },
          "pollWorker: result pending, re-enqueued poll job"
        );
        return;
      }

      /* 5️⃣ Move to next test case */
      CurrentTestCase++;

      /* 6️⃣ All test cases completed */
      if (CurrentTestCase === LastTestCase) {
        await Submission.updateOne(
          { _id: submissionId },
          {
            status: "Processed",
            verdict,
            time: result.time,
            memory: result.memory,
          }
        );

        logger.info(
          { submissionId, verdict, time: result.time, memory: result.memory },
          "pollWorker: submission finalized"
        );
        return;
      }

      /* 7️⃣ Enqueue next submit job */
      await submitQueue.add("submit", {
        submissionId,
        sourceCode,
        languageCode,
        CurrentTestCase,
        LastTestCase,
        filePath
      });

      logger.info(
        { submissionId, CurrentTestCase, LastTestCase },
        "pollWorker: scheduled next test case"
      );
    },
    {
      connection,
      concurrency: 30,
    }
  );

  /* -------------------------------------------------- */
  /* EVENTS                                             */
  /* -------------------------------------------------- */

  pollWorker.on("completed", (job) => {
    logger.info(
      { jobId: job.id, submissionId: job.data.submissionId },
      "pollWorker: job completed"
    );
  });

  pollWorker.on("failed", async (job, err) => {
    logger.error(
      {
        jobId: job?.id,
        submissionId: job?.data?.submissionId,
        err: err,
      },
      "pollWorker: job failed"
    );
  });

  pollWorker.on("error", (err) => {
    logger.error(err, "pollWorker: worker error");
  });
}

/* -------------------------------------------------- */
/* START                                               */
/* -------------------------------------------------- */

startPollWorker().catch((err) => {
  console.error("pollWorker: fatal startup error", err);
  process.exit(1);
});
