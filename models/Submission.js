const mongoose = require('mongoose')

const submissionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    problemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Problem",
      required: true,
      index: true
    },

    languageCode: {
      type: Number, 
      required: true
    },

    sourceCode: {
      type: String,
      required: true
    },

    // Infra status (NOT Judge0 verdict)
    status: {
      type: String,
      enum: ["In queue", "Processing", "Processed"],
      default: "In queue",
      index: true
    },

    verdict: {
      result: {
        type: String,
        default: "PENDING",
        index: true
      },
      message: {
        type: String,
        default: null // store Judge0 description or stderr
      }
    },

    time: {
      type: Number, // ms
      default: null
    },

    memory: {
      type: Number, // KB
      default: null
    },

    judge0Token: {
      type: String,
      default: null,
      index: true
    }
  },
  {
    timestamps: {
      createdAt: true,
      updatedAt: false
    }
  }
);

module.exports = mongoose.model("Submission", submissionSchema);
