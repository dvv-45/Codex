// workers/submit.worker.js

const dotenv = require('dotenv');
dotenv.config({ path: './config.env' });

const mongoose = require("mongoose");
const { Worker } = require("bullmq");
const fs = require("fs");
const path = require("path");
const { promisify } = require("util");

const { connection } = require("../config/redis");
const Submission = require("../models/Submission");
const { submitToJudge0 } = require("../services/judge0.client");
const pollQueue = require("../queues/poller.queue");
const logger = require("../utils/logger");

const readFileAsync = promisify(fs.readFile);

/* -------------------- BOOTSTRAP -------------------- */

let CONNECTION_STRING = process.env.DATABASE;
CONNECTION_STRING = CONNECTION_STRING.replace('<db_password>', process.env.DATABASE_PASSWORD);

async function startSubmitWorker() {
  /* 1️⃣ Connect MongoDB (MANDATORY per process) */
  
  await mongoose.connect(CONNECTION_STRING);
  logger.info("submitWorker: MongoDB connected");

  /* 2️⃣ Start BullMQ Worker */
  const submitWorker = new Worker(
    "submission-submit",
    async (job) => {
      const {
        submissionId,
        sourceCode,
        languageCode,
        CurrentTestCase,
        LastTestCase, 
        filePath
      } = job.data;

      logger.info(
        { submissionId, CurrentTestCase, LastTestCase },
        "submitWorker: received job"
      );

      /* 3️⃣ Fetch submission */
      const submission = await Submission.findById(submissionId);
      if (!submission) {
        throw new Error("Submission not found");
      }

      /* 4️⃣ Mark submission as Processing */
      await Submission.updateOne(
        { _id: submissionId },
        {
          status: "Processing",
          verdict: `Running on testcase ${CurrentTestCase + 1}`,
        }
      );

      /* 5️⃣ Load test case files */
      const inputPath = path.join(
        filePath,
        `input${CurrentTestCase}.txt`
      );

      const outputPath = path.join(
        filePath,
        `output${CurrentTestCase}.txt`
      );

      const input = await readFileAsync(inputPath, "utf8");
      const output = await readFileAsync(outputPath, "utf8");

      logger.info(
        { submissionId, inputPath, outputPath },
        "submitWorker: test case loaded"
      );

      /* 6️⃣ Build Judge0 payload */
      const payload = {
        language_id: languageCode,
        source_code: sourceCode,
        stdin: input,
        expected_output: output,
      };

      /* 7️⃣ Submit to Judge0 */
      const { token } = await submitToJudge0(payload);

      /* 8️⃣ Store Judge0 token */
      await Submission.updateOne(
        { _id: submissionId },
        { judge0Token: token }
      );

      logger.info(
        { submissionId, token },
        "submitWorker: submitted to Judge0"
      );

      /* 9️⃣ Enqueue polling job */
      await pollQueue.add(
        "poll",
        {
          submissionId,
          languageCode,
          sourceCode,
          CurrentTestCase,
          LastTestCase,
          token,
          filePath
        },
        { delay: 1000 }
      );

      logger.info(
        { submissionId, token },
        "submitWorker: poll job enqueued"
      );
    },
    {
      connection,
      concurrency: 20,
    }
  );

  /* -------------------- EVENTS -------------------- */

  submitWorker.on("completed", (job) => {
    logger.info(
      { jobId: job.id, submissionId: job.data.submissionId },
      "submitWorker: job completed"
    );
  });

  submitWorker.on("failed", (job, err) => {
    logger.error(
      {
        jobId: job?.id,
        submissionId: job?.data?.submissionId,
        err: err,
      },
      "submitWorker: job failed"
    );
  });

  submitWorker.on("error", (err) => {
    logger.error(err, "submitWorker: worker error");
  });
}

/* -------------------- START -------------------- */

startSubmitWorker().catch((err) => {
  console.error("submitWorker: fatal startup error", err);
  process.exit(1);
});
