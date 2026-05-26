const mongoose = require('mongoose');
const connectDB = require('./config/db');
const { User } = require('./models');

async function check() {
  await connectDB();
  try {
    const users = await User.find({});
    console.log(`[DB Check] Total Users: ${users.length}`);
    users.forEach(u => {
      console.log('--- USER PROFILE DATA ---');
      console.log(`ID: ${u._id}`);
      console.log(`Username: ${u.username}`);
      console.log(`Email: ${u.email}`);
      console.log(`Profile:`, u.profile);
      console.log(`Settings:`, u.settings);
    });
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

check();
