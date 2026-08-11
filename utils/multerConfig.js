const multer = require('multer');
const path = require('path');

/**
 * Multer configuration for test case file uploads
 * Files will be stored in memory temporarily before being saved to disk
 */
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  // Accept all file types for test cases (input/output files can be any format)
  cb(null, true);
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit per file
  }
});

/**
 * Middleware to handle multiple input and output files
 * Expects files with field names: 'inputFiles' and 'outputFiles'
 */
const uploadTestCases = upload.fields([
  { name: 'inputFiles', maxCount: 100 }, // Allow up to 100 input files
  { name: 'outputFiles', maxCount: 100 }  // Allow up to 100 output files
]);

module.exports = {
  uploadTestCases,
  upload
};

