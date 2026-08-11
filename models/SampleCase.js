const mongoose = require('mongoose')

const SampleCaseSchema = new mongoose.Schema(
  {
    input: {
      type: String,
      required: true,
      trim: true
    },
    output: {
      type: String,
      required: true,
      trim: true
    },
    explanation: {
      type: String,
      trim: true
    }
  },
  { _id: false }
);

module.exports = SampleCaseSchema;