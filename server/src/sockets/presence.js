// Active project presence registry
const projectRooms = {};

function initSockets(io) {
  io.on('connection', (socket) => {
    let currentProjectId = null;
    let currentUser = null;

    console.log(`[Socket] Client connected: ${socket.id}`);

    // User joins a project editor room
    socket.on('join-project', ({ projectId, user }) => {
      if (!projectId || !user) return;

      currentProjectId = projectId;
      currentUser = user;

      // Join the standard Socket.io room
      socket.join(projectId);

      // Initialize presence data for the project room
      if (!projectRooms[projectId]) {
        projectRooms[projectId] = {};
      }

      // Record this user's active session
      projectRooms[projectId][socket.id] = {
        socketId: socket.id,
        userId: user.id,
        username: user.username,
        avatarUrl: user.profile?.avatarUrl || '',
        fullName: user.profile?.fullName || user.username,
        cursor: null
      };

      console.log(`[Socket] User ${user.username} joined project: ${projectId}`);

      // Broadcast active user list to all participants in this project
      io.to(projectId).emit('presence-update', Object.values(projectRooms[projectId]));
    });

    // Broadcast cursor movements to everyone else in the project room
    socket.on('cursor-move', (coords) => {
      if (!currentProjectId || !projectRooms[currentProjectId] || !projectRooms[currentProjectId][socket.id]) return;

      // Update cursor coordinate in memory
      projectRooms[currentProjectId][socket.id].cursor = coords;

      // Broadcast coordinate change to other room members
      socket.to(currentProjectId).emit('cursor-update', {
        socketId: socket.id,
        userId: currentUser.id,
        username: currentUser.username,
        avatarUrl: currentUser.profile?.avatarUrl || '',
        fullName: currentUser.profile?.fullName || currentUser.username,
        cursor: coords
      });
    });

    // Sync multiplayer edits (drawing shapes, deleting layers, moving groups, pages)
    socket.on('sync-ops', (opPayload) => {
      if (!currentProjectId) return;
      
      // Broadcast operational data to all other clients in the room
      socket.to(currentProjectId).emit('sync-ops', opPayload);
    });

    // Real-time comment event notification
    socket.on('new-comment', (comment) => {
      if (!currentProjectId) return;
      socket.to(currentProjectId).emit('comment-notification', comment);
    });

    // Client leaves or connection drops
    socket.on('disconnect', () => {
      console.log(`[Socket] Client disconnected: ${socket.id}`);
      
      if (currentProjectId && projectRooms[currentProjectId]) {
        // Remove active session
        delete projectRooms[currentProjectId][socket.id];
        
        // Clean up project entry if completely vacant
        if (Object.keys(projectRooms[currentProjectId]).length === 0) {
          delete projectRooms[currentProjectId];
        } else {
          // Otherwise update presence list for remaining users
          io.to(currentProjectId).emit('presence-update', Object.values(projectRooms[currentProjectId]));
        }
      }
    });
  });
}

module.exports = initSockets;
