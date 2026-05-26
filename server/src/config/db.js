const mongoose = require('mongoose');
const { exec, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const net = require('net');

const DB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/void-cloud';
const DB_PORT = 27017;
const DB_PATH = path.join(__dirname, '..', '..', 'data', 'db');

// Helper to check if port is open
function checkPort(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        resolve(true); // Port is active (MongoDB might be running)
      } else {
        resolve(false);
      }
    });
    server.once('listening', () => {
      server.close();
      resolve(false); // Port is free
    });
    server.listen(port, '127.0.0.1');
  });
}

// Helper to auto-start local mongod
async function ensureMongoRunning() {
  console.log('[Database] Checking port 27017 for MongoDB...');
  const isRunning = await checkPort(DB_PORT);
  
  if (isRunning) {
    console.log('[Database] Port 27017 is already active. Ready to connect.');
    return;
  }

  console.log('[Database] Port 27017 is free. Starting local mongod process...');
  
  // Ensure the database directory exists
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(DB_PATH, { recursive: true });
    console.log(`[Database] Created local database directory at: ${DB_PATH}`);
  }

  // Spawn mongod as a background process
  const mongoProcess = spawn('mongod', [
    '--dbpath', DB_PATH,
    '--port', DB_PORT.toString(),
    '--bind_ip', '127.0.0.1'
  ], {
    detached: true,
    stdio: 'ignore'
  });

  mongoProcess.unref();

  // Wait a few seconds for mongod to initialize
  console.log('[Database] Waiting for mongod to boot...');
  await new Promise(resolve => setTimeout(resolve, 3000));
}

async function connectDB() {
  try {
    await ensureMongoRunning();
    
    await mongoose.connect(DB_URI, {
      serverSelectionTimeoutMS: 5000
    });
    
    console.log('[Database] MongoDB Connected successfully.');
  } catch (err) {
    console.error('[Database] Connection failed:', err.message);
    process.exit(1);
  }
}

module.exports = connectDB;
