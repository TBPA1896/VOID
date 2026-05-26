const jwt = require('jsonwebtoken');
const { Project } = require('../models');

const JWT_SECRET = process.env.JWT_SECRET || 'void-cloud-workspace-super-secret-key-12345';

// Authenticate JWT Token
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Format: Bearer TOKEN

  if (!token) {
    return res.status(401).json({ error: 'Access token required.' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token.' });
    }
    req.user = user;
    next();
  });
}

// Check project membership and permission
// Roles: 'viewer', 'editor', 'admin'
function checkProjectAccess(requiredRole = 'viewer') {
  return async (req, res, next) => {
    try {
      const projectId = req.params.id || req.params.projectId;
      if (!projectId) {
        return res.status(400).json({ error: 'Project ID is required.' });
      }

      const project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({ error: 'Project not found.' });
      }

      const userId = req.user.id;

      // 1. Owner has absolute access
      if (project.owner.toString() === userId) {
        req.project = project;
        return next();
      }

      // 2. Check collaborators
      const collaborator = project.collaborators.find(
        c => c.user.toString() === userId
      );

      if (!collaborator) {
        return res.status(403).json({ error: 'Access denied. Not a collaborator.' });
      }

      // 3. Verify role clearance
      const roleWeights = { viewer: 1, editor: 2, admin: 3 };
      const userWeight = roleWeights[collaborator.role] || 1;
      const requiredWeight = roleWeights[requiredRole] || 1;

      if (userWeight < requiredWeight) {
        return res.status(403).json({ error: `Insufficient permissions. Requires: ${requiredRole}` });
      }

      req.project = project;
      req.userProjectRole = collaborator.role;
      next();
    } catch (err) {
      console.error('[Auth Middleware] Error:', err);
      res.status(500).json({ error: 'Internal server authorization error.' });
    }
  };
}

module.exports = {
  authenticateToken,
  checkProjectAccess,
  JWT_SECRET
};
