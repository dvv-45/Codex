const mongoose = require('mongoose');
const Contest = require('../models/Contest');
const Problem = require('../models/Problem');
const Submission = require('../models/Submission');
const AppError = require('../utils/appError');
const logger = require('../utils/logger');

/**
 * Normalize and validate contest payload
 */
function validateContestPayload(body) {
  const {
    title,
    description,
    startTime,
    endTime,
    visibility,
    problems,
    allowedLanguages,
    maxParticipants,
  } = body;

  if (!title || !description || !startTime || !endTime) {
    throw new AppError('title, description, startTime and endTime are required', 400);
  }

  const start = new Date(startTime);
  const end = new Date(endTime);
  if (!(start instanceof Date) || isNaN(start.getTime()) || !(end instanceof Date) || isNaN(end.getTime())) {
    throw new AppError('startTime and endTime must be valid dates', 400);
  }
  if (end <= start) {
    throw new AppError('endTime must be after startTime', 400);
  }

  const normalizedVisibility = visibility || 'public';
  if (!['public', 'private'].includes(normalizedVisibility)) {
    throw new AppError('visibility must be either public or private', 400);
  }

  let normalizedProblems = Array.isArray(problems) ? problems : [];
  if (normalizedProblems.length === 0) {
    throw new AppError('Contest must contain at least one problem', 400);
  }

  // Ensure unique problemIds and assign order
  const seen = new Set();
  normalizedProblems = normalizedProblems.map((p, index) => {
    const problemId = p.problemId || p.problem || p._id;
    if (!problemId) {
      throw new AppError('Each contest problem must include problemId', 400);
    }
    const key = String(problemId);
    if (seen.has(key)) {
      throw new AppError('Duplicate problems are not allowed in contest', 400);
    }
    seen.add(key);
    return {
      problem: problemId,
      points: typeof p.points === 'number' ? p.points : 100,
      order: typeof p.order === 'number' ? p.order : index,
    };
  });

  let normalizedLanguages = Array.isArray(allowedLanguages) ? allowedLanguages : [];
  normalizedLanguages = normalizedLanguages.map(Number).filter(v => !isNaN(v));

  const payload = {
    title: title.trim(),
    description,
    startTime: start,
    endTime: end,
    visibility: normalizedVisibility,
    problems: normalizedProblems,
    allowedLanguages: normalizedLanguages,
  };

  if (maxParticipants !== undefined && maxParticipants !== null) {
    const num = Number(maxParticipants);
    if (Number.isNaN(num) || num <= 0) {
      throw new AppError('maxParticipants must be a positive number', 400);
    }
    payload.maxParticipants = num;
  }

  return payload;
}

/**
 * Create a new contest
 * POST /api/v1/contests
 * Access: admin only
 */
exports.createContest = async (req, res, next) => {
  try {
    let contestData;
    try {
      if (typeof req.body.contest === 'string') {
        contestData = JSON.parse(req.body.contest);
      } else if (typeof req.body === 'object' && req.body !== null) {
        contestData = req.body;
      } else {
        return next(new AppError('Contest data is required', 400));
      }
    } catch (e) {
      return next(new AppError(`Invalid contest JSON: ${e.message}`, 400));
    }

    logger.info({ userId: req.user?._id, title: contestData.title }, 'createContest: received request');

    const payload = validateContestPayload(contestData);
    payload.createdBy = req.user._id;

    // Ensure all problems exist
    const problemIds = payload.problems.map(p => p.problem);
    const count = await Problem.countDocuments({ _id: { $in: problemIds } });
    if (count !== problemIds.length) {
      return next(new AppError('One or more problems do not exist', 400));
    }

    const contest = await Contest.create(payload);

    logger.info({ contestId: contest._id, userId: req.user?._id }, 'createContest: created');

    res.status(201).json({
      status: 'success',
      data: { contest },
    });
  } catch (err) {
    logger.error({ err, body: req.body }, 'createContest: failed');
    next(err);
  }
};

/**
 * Get all contests (public only by default)
 * GET /api/v1/contests
 * Query: status=upcoming|ongoing|past, visibility, page, limit
 */
exports.getAllContests = async (req, res, next) => {
  try {
    const { status, visibility, page = 1, limit = 10 } = req.query;
    const now = new Date();

    const filter = {};

    // Visibility
    if (visibility && ['public', 'private'].includes(visibility)) {
      filter.visibility = visibility;
    } else {
      filter.visibility = 'public';
    }

    // Status filter
    if (status === 'upcoming') {
      filter.startTime = { $gt: now };
    } else if (status === 'ongoing') {
      filter.startTime = { $lte: now };
      filter.endTime = { $gte: now };
    } else if (status === 'past') {
      filter.endTime = { $lt: now };
    }

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const skip = (pageNum - 1) * limitNum;

    const [contests, total] = await Promise.all([
      Contest.find(filter)
        .sort({ startTime: 1 })
        .skip(skip)
        .limit(limitNum)
        .select('-participants')
        .populate({ path: 'createdBy', select: 'name email' }),
      Contest.countDocuments(filter),
    ]);

    res.status(200).json({
      status: 'success',
      results: contests.length,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      data: { contests },
    });
  } catch (err) {
    logger.error({ err }, 'getAllContests: failed');
    next(err);
  }
};

/**
 * Get contest by id
 * GET /api/v1/contests/:id
 */
exports.getContestById = async (req, res, next) => {
  try {
    const contest = await Contest.findById(req.params.id)
      .populate({
        path: 'problems.problem',
        select: 'title difficulty',
      })
      .populate({ path: 'createdBy', select: 'name email' });

    if (!contest) {
      return next(new AppError('Contest not found', 404));
    }

    res.status(200).json({
      status: 'success',
      data: { contest },
    });
  } catch (err) {
    logger.error({ err, contestId: req.params.id }, 'getContestById: failed');
    next(err);
  }
};

/**
 * Update contest (admin or creator)
 * PATCH /api/v1/contests/:id
 */
exports.updateContest = async (req, res, next) => {
  try {
    const contest = await Contest.findById(req.params.id);
    if (!contest) {
      return next(new AppError('Contest not found', 404));
    }

    const isAdmin = req.user.role === 'admin';
    const isCreator = contest.createdBy.toString() === req.user._id.toString();
    if (!isAdmin && !isCreator) {
      return next(new AppError('You do not have permission to update this contest', 403));
    }

    let contestData;
    try {
      if (typeof req.body.contest === 'string') {
        contestData = JSON.parse(req.body.contest);
      } else if (typeof req.body === 'object' && req.body !== null) {
        contestData = req.body;
      } else {
        return next(new AppError('Contest data is required', 400));
      }
    } catch (e) {
      return next(new AppError(`Invalid contest JSON: ${e.message}`, 400));
    }

    const payload = validateContestPayload({
      ...contest.toObject(),
      ...contestData,
    });

    // Ensure all problems exist
    const problemIds = payload.problems.map(p => p.problem);
    const count = await Problem.countDocuments({ _id: { $in: problemIds } });
    if (count !== problemIds.length) {
      return next(new AppError('One or more problems do not exist', 400));
    }

    Object.assign(contest, payload);
    await contest.save();

    logger.info({ contestId: contest._id, userId: req.user?._id }, 'updateContest: updated');

    res.status(200).json({
      status: 'success',
      data: { contest },
    });
  } catch (err) {
    logger.error({ err, contestId: req.params.id }, 'updateContest: failed');
    next(err);
  }
};

/**
 * Delete contest (admin or creator)
 * DELETE /api/v1/contests/:id
 */
exports.deleteContest = async (req, res, next) => {
  try {
    const contest = await Contest.findById(req.params.id);
    if (!contest) {
      return next(new AppError('Contest not found', 404));
    }

    const isAdmin = req.user.role === 'admin';
    const isCreator = contest.createdBy.toString() === req.user._id.toString();
    if (!isAdmin && !isCreator) {
      return next(new AppError('You do not have permission to delete this contest', 403));
    }

    await Contest.findByIdAndDelete(req.params.id);

    logger.info({ contestId: req.params.id, userId: req.user?._id }, 'deleteContest: deleted');

    res.status(204).json({
      status: 'success',
      data: null,
    });
  } catch (err) {
    logger.error({ err, contestId: req.params.id }, 'deleteContest: failed');
    next(err);
  }
};

/**
 * Register current user for a contest
 * POST /api/v1/contests/:id/register
 */
exports.registerForContest = async (req, res, next) => {
  try {
    const contest = await Contest.findById(req.params.id);
    if (!contest) {
      return next(new AppError('Contest not found', 404));
    }

    const now = new Date();
    if (contest.endTime <= now) {
      return next(new AppError('Contest has already ended', 400));
    }

    if (contest.maxParticipants && contest.participants.length >= contest.maxParticipants) {
      return next(new AppError('Contest is full', 400));
    }

    const userIdStr = req.user._id.toString();
    if (contest.participants.some(p => p.toString() === userIdStr)) {
      return next(new AppError('You are already registered for this contest', 400));
    }

    contest.participants.push(req.user._id);
    await contest.save();

    logger.info({ contestId: contest._id, userId: req.user?._id }, 'registerForContest: registered');

    res.status(200).json({
      status: 'success',
      data: { contestId: contest._id },
    });
  } catch (err) {
    logger.error({ err, contestId: req.params.id }, 'registerForContest: failed');
    next(err);
  }
};

/**
 * Unregister current user from a contest
 * POST /api/v1/contests/:id/unregister
 */
exports.unregisterFromContest = async (req, res, next) => {
  try {
    const contest = await Contest.findById(req.params.id);
    if (!contest) {
      return next(new AppError('Contest not found', 404));
    }

    const userIdStr = req.user._id.toString();
    const before = contest.participants.length;
    contest.participants = contest.participants.filter(p => p.toString() !== userIdStr);

    if (contest.participants.length === before) {
      return next(new AppError('You are not registered for this contest', 400));
    }

    await contest.save();

    logger.info({ contestId: contest._id, userId: req.user?._id }, 'unregisterFromContest: unregistered');

    res.status(200).json({
      status: 'success',
      data: { contestId: contest._id },
    });
  } catch (err) {
    logger.error({ err, contestId: req.params.id }, 'unregisterFromContest: failed');
    next(err);
  }
};

/**
 * Get contests related to current user
 * GET /api/v1/contests/my-contests
 */
exports.getMyContests = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const contests = await Contest.find({
      $or: [{ createdBy: userId }, { participants: userId }],
    })
      .sort({ startTime: -1 })
      .populate({ path: 'createdBy', select: 'name email' });

    res.status(200).json({
      status: 'success',
      results: contests.length,
      data: { contests },
    });
  } catch (err) {
    logger.error({ err, userId: req.user?._id }, 'getMyContests: failed');
    next(err);
  }
};

/**
 * Get leaderboard for contest
 * GET /api/v1/contests/:id/leaderboard
 */
exports.getLeaderboard = async (req, res, next) => {
  try {
    const contest = await Contest.findById(req.params.id).populate('problems.problem');
    if (!contest) {
      return next(new AppError('Contest not found', 404));
    }

    const problemIdToPoints = {};
    contest.problems.forEach(p => {
      problemIdToPoints[p.problem.toString()] = p.points;
    });
    const problemIds = Object.keys(problemIdToPoints).map(id => new mongoose.Types.ObjectId(id));

    const start = contest.startTime;
    const end = contest.endTime;

    // Aggregate submissions: one best submission per user/problem (earliest AC)
    const agg = await Submission.aggregate([
      {
        $match: {
          problemId: { $in: problemIds },
          createdAt: { $gte: start, $lte: end },
          'verdict.result': { $in: ['AC', 'Accepted'] },
        },
      },
      {
        $group: {
          _id: { userId: '$userId', problemId: '$problemId' },
          firstSolvedAt: { $min: '$createdAt' },
        },
      },
      {
        $group: {
          _id: '$_id.userId',
          totalScore: {
            $sum: {
              $ifNull: [
                {
                  $toDouble: {
                    $getField: {
                      field: { $toString: '$_id.problemId' },
                      input: problemIdToPoints,
                    },
                  },
                },
                0,
              ],
            },
          },
          firstSolvedAt: { $min: '$firstSolvedAt' },
        },
      },
      {
        $sort: { totalScore: -1, firstSolvedAt: 1 },
      },
    ]);

    // Populate user info manually
    const userIds = agg.map(a => a._id);
    const users = await mongoose.model('User').find({ _id: { $in: userIds } }).select('name email');
    const userMap = new Map(users.map(u => [u._id.toString(), u]));

    const leaderboard = agg.map((row, idx) => ({
      rank: idx + 1,
      user: userMap.get(row._id.toString()) || { _id: row._id },
      totalScore: row.totalScore,
      firstSolvedAt: row.firstSolvedAt,
    }));

    res.status(200).json({
      status: 'success',
      data: {
        contestId: contest._id,
        leaderboard,
      },
    });
  } catch (err) {
    logger.error({ err, contestId: req.params.id }, 'getLeaderboard: failed');
    next(err);
  }
};


