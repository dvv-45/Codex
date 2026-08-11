// src/services/judge0.client.js

const axios = require("axios");
const { withJudge0RateLimit } = require("./rateLimiter");
const dotenv = require('dotenv')
dotenv.config({path : `${__dirname}/../config.env`})
/* -------------------- CONFIG -------------------- */
const JUDGE0_URL = process.env.JUDGE0_URL;

const headers = {
  "Content-Type": "application/json"
};

/* -------------------- API CALLS -------------------- */

/**
 * Submit source code to Judge0
 * @param {Object} payload - Judge0 submission payload
 * @returns {Object} { token }
 */
async function submitToJudge0(payload) {
  return withJudge0RateLimit(async () => {
    const response = await axios.post(
      `${JUDGE0_URL}/submissions?wait=false`,
      payload,
      { headers }
    );

    return response.data; // { token }
  });
}

/**
 * Poll Judge0 for submission result
 * @param {String} token - Judge0 submission token
 * @returns {Object} Judge0 result object
 */
async function pollJudge0(token) {
  return withJudge0RateLimit(async () => {
    const response = await axios.get(
      `${JUDGE0_URL}/submissions/${token}?base64_encoded=true`,
    );

    return response.data;
  });
}

module.exports = {
  submitToJudge0,
  pollJudge0
};
