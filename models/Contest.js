const mongoose = require('mongoose');

const { Schema } = mongoose;

const ContestProblemSchema = new Schema(
  {
    problem: {
      type: Schema.Types.ObjectId,
      ref: 'Problem',
      required: true,
    },
    points: {
      type: Number,
      required: true,
      min: 0,
      default: 100,
    },
    order: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false },
);

const ContestSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
    },
    startTime: {
      type: Date,
      required: true,
      index: true,
    },
    endTime: {
      type: Date,
      required: true,
      index: true,
    },
    visibility: {
      type: String,
      enum: ['public', 'private'],
      default: 'public',
      index: true,
    },
    problems: {
      type: [ContestProblemSchema],
      default: [],
    },
    allowedLanguages: {
      // Judge0 language IDs used in Submission.languageCode
      type: [Number],
      default: [],
    },
    maxParticipants: {
      type: Number,
      default: null,
      min: 1,
    },
    participants: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
        index: true,
      },
    ],
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

// Quick lookups for active contests
ContestSchema.index({ visibility: 1, startTime: 1, endTime: 1 });

module.exports = mongoose.model('Contest', ContestSchema);


