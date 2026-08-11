const express = require('express');
const problemController = require('../controllers/problemControler');
const authController = require('../controllers/authControler');
const { uploadTestCases } = require('../utils/multerConfig');

const router = express.Router();

/**
 * Public Routes
 */
// Get all problems (with filtering, sorting, pagination)
router.route('/')
  .get(problemController.getAllProblems);

// Search problems
router.route('/search')
  .get(problemController.searchProblems);

// Get problems by difficulty
router.route('/difficulty/:difficulty')
  .get(problemController.getProblemsByDifficulty);

// Get problems by tag
router.route('/tags/:tag')
  .get(problemController.getProblemsByTag);

// Get problem statistics (Admin only)
router.route('/stats')
  .get(
    authController.protect,
    authController.restrictTo('admin'),
    problemController.getProblemStats
  );

/**
 * Protected Routes
 */
// All routes below require authentication
router.use(authController.protect);

// Get problems created by current user
router.route('/my-problems')
  .get(problemController.getMyProblems);

// Create a new problem (Admin or Lead-guide only)
router.route('/')
  .post(
    authController.restrictTo('admin', 'lead-guide'),
    uploadTestCases, // Handle file uploads
    problemController.createProblem
  );

// Get, Update, Delete a specific problem
router.route('/:id')
  .get(problemController.getProblemById)
  .patch(problemController.updateProblem)
  .delete(problemController.deleteProblem);

module.exports = router;
