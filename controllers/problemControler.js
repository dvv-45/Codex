const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const AppError = require('../utils/appError');
const logger = require('../utils/logger');
const Problem = require('./../models/Problem.js')
// Import Problem model - handle both ES6 and CommonJS


/**
 * @desc    Create a new problem
 * @route   POST /api/v1/problems
 * @access  Private (Admin, Lead-guide)
 */
exports.createProblem = async (req, res, next) => {
  try {
    // Parse JSON string from form-data (req.body.problem will be a string when sent as form-data)
    let problemData;
    try {
      if (typeof req.body.problem === 'string') {
        problemData = JSON.parse(req.body.problem);
      } else if (typeof req.body.problem === 'object' && req.body.problem !== null) {
        problemData = req.body.problem;
      } else {
        return next(new AppError('Problem data is required. Please send JSON data in the "problem" field.', 400));
      }
    } catch (parseError) {
      return next(new AppError(`Invalid JSON in problem field: ${parseError.message}`, 400));
    }

    logger.info(
      { userId: req.user?._id, title: problemData.title },
      'createProblem: received request',
    );

    // Set createdBy to current user
    problemData.createdBy = req.user._id;

    // Validate required fields
    // Sanitize title for folder name (remove special characters, replace spaces with underscores)
    let sanitizedTitle = problemData.title
      .trim()
      .replace(/[^a-zA-Z0-9\s]/g, '') // Remove special characters
      .replace(/\s+/g, '_') // Replace spaces with underscores
      .toLowerCase();

    problemData.folderName = sanitizedTitle;  

    const requiredFields = ['title', 'statement', 'constraints', 'folderName' ,'inputFormat', 'outputFormat', 'difficulty', 'timeLimit', 'memoryLimit'];
    const missingFields = requiredFields.filter(field => !problemData[field]);
    
    if (missingFields.length > 0) {
      return next(new AppError(`Missing required fields: ${missingFields.join(', ')}`, 400));
    }

    // Validate difficulty
    const validDifficulties = ['Easy', 'Medium', 'Hard'];
    if (!validDifficulties.includes(problemData.difficulty)) {
      return next(new AppError('Difficulty must be one of: Easy, Medium, Hard', 400));
    }

    // Validate timeLimit and memoryLimit
    if (problemData.timeLimit <= 0 || problemData.memoryLimit <= 0) {
      return next(new AppError('Time limit and memory limit must be greater than 0', 400));
    }

    // Validate sampleCases if provided
    if (problemData.sampleCases && Array.isArray(problemData.sampleCases)) {
      for (const sampleCase of problemData.sampleCases) {
        if (!sampleCase.input || !sampleCase.output) {
          return next(new AppError('Each sample case must have input and output', 400));
        }
      }
    }

    // Validate and handle test case file uploads FIRST (before creating problem in database)
    // Check if test case files are provided
    const inputFiles = req.files?.inputFiles || [];
    const outputFiles = req.files?.outputFiles || [];
    
    // Validate: At least one test case file is required
    if (inputFiles.length === 0 && outputFiles.length === 0) {
      return next(new AppError('At least one test case file (input or output) is required', 400));
    }

    // Validate: Count of input files must match count of output files
    if (inputFiles.length !== outputFiles.length) {
      return next(new AppError(`Number of input files (${inputFiles.length}) must match number of output files (${outputFiles.length})`, 400));
    }

    // Validate: At least one pair of input/output files is required
    if (inputFiles.length === 0 || outputFiles.length === 0) {
      return next(new AppError('Both input files and output files are required', 400));
    }

    
    // Ensure sanitized title is not empty (use a temporary identifier if needed)
    if (!sanitizedTitle) {
      sanitizedTitle = `problem_${Date.now()}`;
    }
    problemData.foderName = sanitizedTitle;
    // Create directory structure: testCases/{problemTitle}/
    const testCasesDir = path.join(__dirname, '..', 'testCases');
    const problemDir = path.join(testCasesDir, sanitizedTitle);

    // Save test case files BEFORE creating problem in database
    try {
      // Create directories if they don't exist
      if (!fs.existsSync(testCasesDir)) {
        fs.mkdirSync(testCasesDir, { recursive: true });
      }
      if (!fs.existsSync(problemDir)) {
        fs.mkdirSync(problemDir, { recursive: true });
      }

      // Save input files
      if (Array.isArray(inputFiles) && inputFiles.length > 0) {
        inputFiles.forEach((file, index) => {
          // Sanitize file name to prevent path traversal
          const safeFileName = (`input${index + 1}.txt`)
            .replace(/[^a-zA-Z0-9._-]/g, '_')
            .replace(/\.\./g, '_'); // Prevent path traversal
          const filePath = path.join(problemDir, safeFileName);
          fs.writeFileSync(filePath, file.buffer);
        });
      }

      // Save output files
      if (Array.isArray(outputFiles) && outputFiles.length > 0) {
        outputFiles.forEach((file, index) => {
          // Sanitize file name to prevent path traversal
          const safeFileName = (`output${index + 1}.txt`)
            .replace(/[^a-zA-Z0-9._-]/g, '_')
            .replace(/\.\./g, '_'); // Prevent path traversal
          const filePath = path.join(problemDir, safeFileName);
          fs.writeFileSync(filePath, file.buffer);
        });
      }

      logger.info(
        {
          userId: req.user?._id,
          title: problemData.title,
          inputFiles: inputFiles.length,
          outputFiles: outputFiles.length,
          testCasesPath: problemDir,
        },
        'createProblem: test cases saved',
      );
    } catch (fileError) {
      logger.error(
        {
          err: fileError,
          userId: req.user?._id,
          title: problemData.title,
        },
        'createProblem: failed while saving test cases',
      );
      // If file saving fails, return error (no problem created yet, so no cleanup needed)
      return next(new AppError(`Error saving test case files: ${fileError.message}`, 500));
    }

    // Now create the problem in database AFTER successfully saving test case files
    const problem = await Problem.create(problemData);

    logger.info(
      { userId: req.user?._id, title: problemData.title, problemId: problem._id },
      'createProblem: problem created successfully',
    );

    res.status(201).json({
      status: 'success',
      data: {
        problem
      }
    });
  } catch (err) {
    // Handle duplicate title error
    if (err.code === 11000) {
      return next(new AppError('A problem with this title already exists', 409));
    }
    logger.error(
      { err, userId: req.user?._id, body: req.body.problem },
      'createProblem: failed',
    );
    next(err);
  }
};

/**
 * @desc    Get all problems with filtering, sorting, and pagination
 * @route   GET /api/v1/problems
 * @access  Public (with visibility check)
 */
exports.getAllProblems = async (req, res, next) => {
  try {
    // Build query
    const queryObj = { ...req.query };
    
    // Exclude special query parameters
    const excludedFields = ['page', 'sort', 'limit', 'fields', 'difficulty', 'tags', 'search'];
    excludedFields.forEach(field => delete queryObj[field]);

    // Handle visibility - only show problems that are visible
    const now = new Date();
    queryObj.visibleFrom = { $lte: now };

    // Handle difficulty filter
    if (req.query.difficulty) {
      const validDifficulties = ['Easy', 'Medium', 'Hard'];
      if (validDifficulties.includes(req.query.difficulty)) {
        queryObj.difficulty = req.query.difficulty;
      }
    }

    // Handle tags filter
    if (req.query.tags) {
      const tags = Array.isArray(req.query.tags) 
        ? req.query.tags 
        : req.query.tags.split(',');
      queryObj.tags = { $in: tags };
    }

    // Handle search (title search)
    if (req.query.search) {
      queryObj.title = { $regex: req.query.search, $options: 'i' };
    }

    // Build query
    let query = Problem.find(queryObj).populate({
      path: 'createdBy',
      select: 'name email'
    });

    // Sorting
    if (req.query.sort) {
      const sortBy = req.query.sort.split(',').join(' ');
      query = query.sort(sortBy);
    } else {
      query = query.sort('-createdAt'); // Default: newest first
    }

    // Field limiting
    if (req.query.fields) {
      const fields = req.query.fields.split(',').join(' ');
      query = query.select(fields);
    } else {
      // Default: exclude sampleCases for list view (can be fetched individually)
      query = query.select('-sampleCases');
    }

    // Pagination
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    // Validate pagination
    if (page < 1 || limit < 1) {
      return next(new AppError('Page and limit must be greater than 0', 400));
    }
    if (limit > 100) {
      return next(new AppError('Limit cannot exceed 100', 400));
    }

    query = query.skip(skip).limit(limit);

    // Execute query
    const problems = await query;

    // Get total count for pagination
    const total = await Problem.countDocuments(queryObj);

    res.status(200).json({
      status: 'success',
      results: problems.length,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      data: {
        problems
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * @desc    Get a single problem by ID
 * @route   GET /api/v1/problems/:id
 * @access  Public (with visibility check)
 */
exports.getProblemById = async (req, res, next) => {
  try {
    const problem = await Problem.findById(req.params.id).populate({
      path: 'createdBy',
      select: 'name email'
    });

    if (!problem) {
      return next(new AppError('No problem found with that ID', 404));
    }

    // Check visibility
    const now = new Date();
    if (problem.visibleFrom > now && (!req.user || req.user.role !== 'admin')) {
      return next(new AppError('This problem is not yet visible', 403));
    }

    res.status(200).json({
      status: 'success',
      data: {
        problem
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * @desc    Update a problem
 * @route   PATCH /api/v1/problems/:id
 * @access  Private (Admin or Problem Creator)
 */
exports.updateProblem = async (req, res, next) => {
  try {
    // Find the problem first
    const problem = await Problem.findById(req.params.id);

    if (!problem) {
      return next(new AppError('No problem found with that ID', 404));
    }

    // Check authorization: Only admin or creator can update
    const isAdmin = req.user.role === 'admin';
    const isCreator = problem.createdBy.toString() === req.user._id.toString();

    if (!isAdmin && !isCreator) {
      return next(new AppError('You do not have permission to update this problem', 403));
    }

    // Prevent updating createdBy
    if (req.body.createdBy) {
      delete req.body.createdBy;
    }

    // Validate difficulty if provided
    if (req.body.difficulty) {
      const validDifficulties = ['Easy', 'Medium', 'Hard'];
      if (!validDifficulties.includes(req.body.difficulty)) {
        return next(new AppError('Difficulty must be one of: Easy, Medium, Hard', 400));
      }
    }

    // Validate timeLimit and memoryLimit if provided
    if (req.body.timeLimit !== undefined && req.body.timeLimit <= 0) {
      return next(new AppError('Time limit must be greater than 0', 400));
    }
    if (req.body.memoryLimit !== undefined && req.body.memoryLimit <= 0) {
      return next(new AppError('Memory limit must be greater than 0', 400));
    }

    // Update the problem
    const updatedProblem = await Problem.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        new: true,
        runValidators: true
      }
    ).populate({
      path: 'createdBy',
      select: 'name email'
    });

    res.status(200).json({
      status: 'success',
      data: {
        problem: updatedProblem
      }
    });
  } catch (err) {
    // Handle duplicate title error
    if (err.code === 11000) {
      return next(new AppError('A problem with this title already exists', 409));
    }
    next(err);
  }
};

/**
 * @desc    Delete a problem
 * @route   DELETE /api/v1/problems/:id
 * @access  Private (Admin or Problem Creator)
 */
exports.deleteProblem = async (req, res, next) => {
  try {
    const problem = await Problem.findById(req.params.id);

    if (!problem) {
      return next(new AppError('No problem found with that ID', 404));
    }

    // Check authorization: Only admin or creator can delete
    const isAdmin = req.user.role === 'admin';
    const isCreator = problem.createdBy.toString() === req.user._id.toString();

    if (!isAdmin && !isCreator) {
      return next(new AppError('You do not have permission to delete this problem', 403));
    }

    await Problem.findByIdAndDelete(req.params.id);

    res.status(204).json({
      status: 'success',
      data: null
    });
  } catch (err) {
    next(err);
  }
};

/**
 * @desc    Get problems created by the current user
 * @route   GET /api/v1/problems/my-problems
 * @access  Private
 */
exports.getMyProblems = async (req, res, next) => {
  try {
    // Build query for user's problems
    const queryObj = { createdBy: req.user._id };

    // Handle filters
    if (req.query.difficulty) {
      const validDifficulties = ['Easy', 'Medium', 'Hard'];
      if (validDifficulties.includes(req.query.difficulty)) {
        queryObj.difficulty = req.query.difficulty;
      }
    }

    if (req.query.tags) {
      const tags = Array.isArray(req.query.tags) 
        ? req.query.tags 
        : req.query.tags.split(',');
      queryObj.tags = { $in: tags };
    }

    if (req.query.search) {
      queryObj.title = { $regex: req.query.search, $options: 'i' };
    }

    // Build query
    let query = Problem.find(queryObj).populate({
      path: 'createdBy',
      select: 'name email'
    });

    // Sorting
    if (req.query.sort) {
      const sortBy = req.query.sort.split(',').join(' ');
      query = query.sort(sortBy);
    } else {
      query = query.sort('-createdAt');
    }

    // Pagination
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    if (page < 1 || limit < 1) {
      return next(new AppError('Page and limit must be greater than 0', 400));
    }
    if (limit > 100) {
      return next(new AppError('Limit cannot exceed 100', 400));
    }

    query = query.skip(skip).limit(limit);

    const problems = await query;
    const total = await Problem.countDocuments(queryObj);

    res.status(200).json({
      status: 'success',
      results: problems.length,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      data: {
        problems
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * @desc    Search problems by title or tags
 * @route   GET /api/v1/problems/search
 * @access  Public
 */
exports.searchProblems = async (req, res, next) => {
  try {
    const { q, difficulty, tags } = req.query;

    if (!q && !tags) {
      return next(new AppError('Please provide a search query (q) or tags', 400));
    }

    const queryObj = {};
    const now = new Date();
    queryObj.visibleFrom = { $lte: now };

    // Search by title
    if (q) {
      queryObj.title = { $regex: q, $options: 'i' };
    }

    // Filter by tags
    if (tags) {
      const tagArray = Array.isArray(tags) ? tags : tags.split(',');
      queryObj.tags = { $in: tagArray };
    }

    // Filter by difficulty
    if (difficulty) {
      const validDifficulties = ['Easy', 'Medium', 'Hard'];
      if (validDifficulties.includes(difficulty)) {
        queryObj.difficulty = difficulty;
      }
    }

    // Pagination
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const problems = await Problem.find(queryObj)
      .select('-sampleCases')
      .populate({
        path: 'createdBy',
        select: 'name email'
      })
      .sort('-createdAt')
      .skip(skip)
      .limit(limit);

    const total = await Problem.countDocuments(queryObj);

    res.status(200).json({
      status: 'success',
      results: problems.length,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      data: {
        problems
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * @desc    Get problems by difficulty level
 * @route   GET /api/v1/problems/difficulty/:difficulty
 * @access  Public
 */
exports.getProblemsByDifficulty = async (req, res, next) => {
  try {
    const { difficulty } = req.params;
    const validDifficulties = ['Easy', 'Medium', 'Hard'];

    if (!validDifficulties.includes(difficulty)) {
      return next(new AppError('Difficulty must be one of: Easy, Medium, Hard', 400));
    }

    const queryObj = {
      difficulty,
      visibleFrom: { $lte: new Date() }
    };

    // Pagination
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const problems = await Problem.find(queryObj)
      .select('-sampleCases')
      .populate({
        path: 'createdBy',
        select: 'name email'
      })
      .sort('-createdAt')
      .skip(skip)
      .limit(limit);

    const total = await Problem.countDocuments(queryObj);

    res.status(200).json({
      status: 'success',
      results: problems.length,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      data: {
        problems
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * @desc    Get problems by tags
 * @route   GET /api/v1/problems/tags/:tag
 * @access  Public
 */
exports.getProblemsByTag = async (req, res, next) => {
  try {
    const { tag } = req.params;

    if (!tag) {
      return next(new AppError('Please provide a tag', 400));
    }

    const queryObj = {
      tags: tag,
      visibleFrom: { $lte: new Date() }
    };

    // Pagination
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const problems = await Problem.find(queryObj)
      .select('-sampleCases')
      .populate({
        path: 'createdBy',
        select: 'name email'
      })
      .sort('-createdAt')
      .skip(skip)
      .limit(limit);

    const total = await Problem.countDocuments(queryObj);

    res.status(200).json({
      status: 'success',
      results: problems.length,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      data: {
        problems
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * @desc    Get problem statistics
 * @route   GET /api/v1/problems/stats
 * @access  Private (Admin only)
 */
exports.getProblemStats = async (req, res, next) => {
  try {
    const stats = await Problem.aggregate([
      {
        $group: {
          _id: '$difficulty',
          count: { $sum: 1 },
          avgTimeLimit: { $avg: '$timeLimit' },
          avgMemoryLimit: { $avg: '$memoryLimit' }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);

    const totalProblems = await Problem.countDocuments();
    const visibleProblems = await Problem.countDocuments({
      visibleFrom: { $lte: new Date() }
    });

    res.status(200).json({
      status: 'success',
      data: {
        totalProblems,
        visibleProblems,
        byDifficulty: stats
      }
    });
  } catch (err) {
    next(err);
  }
};
