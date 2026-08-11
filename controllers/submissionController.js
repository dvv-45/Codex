const mongoose = require('mongoose');
const AppError = require('../utils/appError');
const logger = require('../utils/logger');
const { submitQueue } = require("./../queues/worker.queue");
const Problem = require('./../models/Problem')
const {countFiles} = require('./../utils/utilityFunctions')
const path = require('path')
const {connection} = require("../config/redis")

// Handle ES/CJS import
let Submission;
try {
  const submissionModule = require('../models/Submission');
  Submission = submissionModule.default || submissionModule;
} catch (e) {
  Submission = mongoose.models.Submission || mongoose.model('Submission');
}

const STATUS_ENUM = ["In queue", "Processing", "Processed"];
const VERDICT_ENUM = ["AC", "WA", "TLE", "MLE", "CE", "RE", "PENDING"];

/**
 * Create a submission
 * POST /api/v1/submissions
 * Auth: required (any logged-in user)
 */
exports.createSubmission = async (req, res, next) => {
  try {
    const { problemId, languageCode, sourceCode, judge0Token } = req.body || {};

    if (!problemId || !languageCode || !sourceCode) {
      return next(new AppError('problemId, languageCode, and sourceCode are required', 400));
    }

    const dummy = {
      "_id": "693f93cb2b6b8dc1acbe4fbe",
      "name": "Prasann",
      "email": "prasann@gmail.com",
      "role": "admin",
      "password": "$2b$12$eFUx0DWZ6eonthP/MZnMG.XE/hsGVyqyOQkqxCFFqafIhWX4CGeQe",
      "passwordChangedAt": {
        "$date": "2025-12-15T04:51:03.301Z"
      },
      "__v": 0
    }
    req.user = dummy
    const submission = await Submission.create({
      problemId,
      languageCode,
      sourceCode,
      judge0Token: judge0Token || null,
      userId: req.user?._id || null,
    });
    
    const problem = await Problem.findById(problemId);
    const {title , folderName} = problem;

    logger.info(
      { userId: req.user?._id, submissionId: submission._id, problemId },
      'createSubmission: created',
    );

    const NumberOfTestCases = await countFiles(path.join(__dirname , ".." , "testCases" , folderName))/  2;
    const filePath = path.join(__dirname , ".." , "testCases" , folderName);
    await submitQueue.add("submit", {
      submissionId: submission._id.toString() ,
      sourceCode ,
      languageCode ,
      CurrentTestCase : 0 ,
      LastTestCase : NumberOfTestCases ,
      filePath
    });

    logger.info(
      {submissionId: submission._id, problemId , NumberOfTestCases },
      'Added to submit Queue',
    );

    res.status(201).json({
      status: 'success',
      data: { submission },
    });
  } catch (err) {
    logger.error({ err, userId: req.user?._id }, 'createSubmission: failed');
    next(err);
  }
};

/**
 * Get submission by id
 * GET /api/v1/submissions/:id
 * Auth: required; only owner or admin can view
 */
exports.getSubmissionById = async (req, res, next) => {
  try {
    const submission = await Submission.findById(req.params.id)
      .populate({ path: 'problemId', select: 'title difficulty' })
      .populate({ path: 'userId', select: 'name email role' });

    if (!submission) {
      return next(new AppError('Submission not found', 404));
    }

    // const isOwner = submission.userId && submission.userId._id.toString() === req.user._id.toString();
    // const isAdmin = req.user.role === 'admin';
    // if (!isOwner && !isAdmin) {
    //   return next(new AppError('You do not have permission to view this submission', 403));
    // }

    res.status(200).json({
      status: 'success',
      data: { submission },
    });
  } catch (err) {
    logger.error({ err, userId: req.user?._id, submissionId: req.params.id }, 'getSubmissionById: failed');
    next(err);
  }
};

/**
 * List submissions
 * GET /api/v1/submissions
 * Auth: required; users see their own, admin can see all
 * Query params: problemId, languageCode, status, verdict, page, limit
 */
exports.listSubmissions = async (req, res, next) => {
  try {
    const {
      problemId,
      languageCode,
      status,
      verdict,
      page = 1,
      limit = 10,
    } = req.query;

    const filter = {};

    // Regular users can only see their submissions
    if (req.user.role !== 'admin') {
      filter.userId = req.user._id;
    } else if (req.query.userId) {
      filter.userId = req.query.userId;
    }

    if (problemId) filter.problemId = problemId;
    if (languageCode) filter.languageCode = languageCode;
    if (status && STATUS_ENUM.includes(status)) filter.status = status;
    if (verdict && VERDICT_ENUM.includes(verdict)) filter['verdict.result'] = verdict;

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const skip = (pageNum - 1) * limitNum;

    const [submissions, total] = await Promise.all([
      Submission.find(filter)
        .sort('-createdAt')
        .skip(skip)
        .limit(limitNum)
        .populate({ path: 'problemId', select: 'title difficulty' })
        .populate({ path: 'userId', select: 'name email role' }),
      Submission.countDocuments(filter),
    ]);

    res.status(200).json({
      status: 'success',
      results: submissions.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      data: { submissions },
    });
  } catch (err) {
    logger.error({ err, userId: req.user?._id }, 'listSubmissions: failed');
    next(err);
  }
};

/**
 * Update verdict/status (admin only)
 * PATCH /api/v1/submissions/:id/verdict
 */
exports.updateVerdict = async (req, res, next) => {
  try {
    const { status, verdict, verdictMessage, time, memory, judge0Token } = req.body || {};

    const update = {};
    if (status) {
      if (!STATUS_ENUM.includes(status)) {
        return next(new AppError(`Invalid status. Allowed: ${STATUS_ENUM.join(', ')}`, 400));
      }
      update.status = status;
    }
    if (verdict) {
      if (!VERDICT_ENUM.includes(verdict)) {
        return next(new AppError(`Invalid verdict. Allowed: ${VERDICT_ENUM.join(', ')}`, 400));
      }
      update['verdict.result'] = verdict;
    }
    if (verdictMessage !== undefined) update['verdict.message'] = verdictMessage;
    if (time !== undefined) update.time = time;
    if (memory !== undefined) update.memory = memory;
    if (judge0Token !== undefined) update.judge0Token = judge0Token;

    if (Object.keys(update).length === 0) {
      return next(new AppError('No valid fields provided to update', 400));
    }

    const submission = await Submission.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { new: true, runValidators: true },
    );

    if (!submission) {
      return next(new AppError('Submission not found', 404));
    }

    logger.info(
      { userId: req.user?._id, submissionId: submission._id, update },
      'updateVerdict: updated',
    );

    res.status(200).json({
      status: 'success',
      data: { submission },
    });
  } catch (err) {
    logger.error({ err, userId: req.user?._id, submissionId: req.params.id }, 'updateVerdict: failed');
    next(err);
  }
};

