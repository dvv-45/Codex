const mongoose = require('mongoose')
const SampleCaseSchema = require('./SampleCase')

const { Schema } = mongoose;



const ProblemSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true
    },
    folderName : {
      type : String ,
      required : true ,
      unique : true
    },
    statement: {
      type: String,
      required: true
    },

    constraints: {
      type: String,
      required: true
    },

    inputFormat: {
      type: String,
      required: true
    },

    outputFormat: {
      type: String,
      required: true
    },

    difficulty: {
      type: String,
      enum: ["Easy", "Medium", "Hard"],
      required: true,
      index: true
    },

    tags: {
      type: [String],
      default: [],
      index: true
    },

    timeLimit: {
      type: Number, // milliseconds
      required: true,
      min: 1
    },

    memoryLimit: {
      type: Number, // MB
      required: true,
      min: 1
    },

    sampleCases: {
      type: [SampleCaseSchema]
    },

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    visibleFrom: {
      type: Date,
      default: Date.now(),
      index: true
    },

  },
  {
    timestamps: true
  }
);

/**
 * Compound index for faster problem listing
 */
ProblemSchema.index({
  difficulty: 1,
  visibility: 1,
  createdAt: -1
});

const Problem = mongoose.model("Problem", ProblemSchema);
module.exports = Problem;