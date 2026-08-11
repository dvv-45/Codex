const dotenv = require('dotenv');
dotenv.config({ path: './config.env' });
const app = require('./app');

const fs = require('fs');
const mongoose = require('mongoose');
const logger = require('./utils/logger');

let CONNECTION_STRING = process.env.DATABASE;
CONNECTION_STRING = CONNECTION_STRING.replace('<db_password>', process.env.DATABASE_PASSWORD);
const port = process.env.PORT || 3000;

process.on('uncaughtException', err => {
  logger.fatal({ err }, 'Uncaught Exception occurred, shutting down');
  process.exit(1);
});

let server;

mongoose
  .connect(CONNECTION_STRING, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(async () => {
    logger.info('MongoDB connection successful');
    const args = process.argv.splice(2);
    if (args && args.length > 0) {
      logger.info({ args }, 'Server started with CLI args');
    }
  })
  .catch(err => {
    logger.fatal({ err }, 'MongoDB connection failed');
    process.exit(1);
  });

server = app.listen(port, () => {
  logger.info({ port }, 'App is running');
});

process.on('unhandledRejection', err => {
  logger.fatal({ err }, 'Unhandled Rejection occurred, shutting down');
  if (server) {
    server.close(() => {
      process.exit(1);
    });
  } else {
    process.exit(1);
  }
});