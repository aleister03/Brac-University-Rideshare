// Deletes the whole database. Needed once: old unencrypted records cannot be read.
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');

(async () => {
  if (process.argv[2] !== '--yes') {
    console.log('This deletes ALL data in ' + process.env.MONGO_URI.replace(/\/\/.*@/, '//') + '\nRun again with --yes to continue.');
    return;
  }
  await mongoose.connect(process.env.MONGO_URI);
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  console.log('Database deleted.');
})();
