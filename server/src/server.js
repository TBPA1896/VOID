require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const connectDB = require('./config/db');

// Import routers
const authRoutes = require('./routes/auth');
const projectRoutes = require('./routes/projects');
const folderRoutes = require('./routes/folders');
const teamRoutes = require('./routes/teams');

// Import socket presence
const initSockets = require('./sockets/presence');

const app = express();
const PORT = process.env.PORT || 5000;

// Setup Middlewares
app.use(cors({
  origin: '*', // In development, allow all origins
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  credentials: true
}));

// Set body size limits high to handle rich canvas dumps (layers, images, custom points)
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Health Check
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', message: 'VOID Cloud Server is running.' });
});

// Bind API Routes
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/folders', folderRoutes);
app.use('/api/teams', teamRoutes);

// Create HTTP and socket server
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// Initialize socket handlers
initSockets(io);

// Connect to Database and start listening
connectDB().then(() => {
  server.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`🚀 VOID CLOUD BACKEND LISTENING ON http://localhost:${PORT}`);
    console.log(`📂 DB Autostart local dir: server/data/db`);
    console.log(`=======================================================`);
  });
}).catch(err => {
  console.error('[Server Start] Database connection failure. Shutdown.', err);
  process.exit(1);
});
