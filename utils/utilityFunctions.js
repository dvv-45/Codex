const fs = require("fs/promises");

const countFiles = async (dirPath) => {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  return entries.filter(entry => entry.isFile()).length;
};

exports.countFiles = countFiles;
