const express = require('express');
const authController = require('../controllers/authControler');
const submissionController = require('../controllers/submissionController');

const router = express.Router();

// All submission routes require authentication
// router.use(authController.protect);

router
  .route('/')
  .post(submissionController.createSubmission)
  .get(submissionController.listSubmissions);

router
  .route('/:id')
  .get(submissionController.getSubmissionById);

router
  .route('/:id/verdict')
  .patch(
    authController.restrictTo('admin'),
    submissionController.updateVerdict,
  );

module.exports = router;

