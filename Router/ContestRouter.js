const express = require('express');
const authController = require('../controllers/authControler');
const contestController = require('../controllers/contestController');

const router = express.Router();

/**
 * Public routes
 */
router
  .route('/')
  .get(contestController.getAllContests);

router
  .route('/:id')
  .get(contestController.getContestById);

router
  .route('/:id/leaderboard')
  .get(contestController.getLeaderboard);

/**
 * Protected routes
 */
router.use(authController.protect);

router
  .route('/my-contests')
  .get(contestController.getMyContests);

router
  .route('/')
  .post(
    authController.restrictTo('admin'),
    contestController.createContest,
  );

router
  .route('/:id')
  .patch(contestController.updateContest)
  .delete(contestController.deleteContest);

router
  .route('/:id/register')
  .post(contestController.registerForContest);

router
  .route('/:id/unregister')
  .post(contestController.unregisterFromContest);

module.exports = router;


