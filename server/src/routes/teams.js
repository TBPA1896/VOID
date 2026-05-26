const express = require('express');
const router = express.Router();
const { Team, User } = require('../models');
const { authenticateToken } = require('../middleware/auth');

// 1. Get all teams user is part of
router.get('/', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const teams = await Team.find({
      $or: [
        { owner: userId },
        { 'members.user': userId }
      ]
    })
    .populate('owner', 'username email profile')
    .populate('members.user', 'username email profile')
    .sort({ name: 1 });

    res.status(200).json(teams);
  } catch (err) {
    console.error('[Get Teams API] Error:', err);
    res.status(500).json({ error: 'Failed to fetch teams.' });
  }
});

// 2. Create team
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Team name is required.' });
    }

    const team = new Team({
      name,
      owner: req.user.id,
      members: [{
        user: req.user.id,
        role: 'admin'
      }]
    });

    await team.save();
    
    // Populate and return
    const populated = await Team.findById(team._id)
      .populate('owner', 'username email profile')
      .populate('members.user', 'username email profile');

    res.status(201).json(populated);
  } catch (err) {
    console.error('[Create Team API] Error:', err);
    res.status(500).json({ error: 'Failed to create team.' });
  }
});

// 3. Invite member to team
router.post('/:id/members', authenticateToken, async (req, res) => {
  try {
    const { usernameOrEmail } = req.body;
    const teamId = req.params.id;

    if (!usernameOrEmail) {
      return res.status(400).json({ error: 'Member email or username required.' });
    }

    // Verify requesting user is admin/owner
    const team = await Team.findById(teamId);
    if (!team) {
      return res.status(404).json({ error: 'Team not found.' });
    }

    const isAuthorized = team.owner.toString() === req.user.id || 
      team.members.some(m => m.user.toString() === req.user.id && m.role === 'admin');

    if (!isAuthorized) {
      return res.status(403).json({ error: 'Only admins can add members.' });
    }

    // Find the invitee
    const invitee = await User.findOne({
      $or: [
        { email: usernameOrEmail.toLowerCase() },
        { username: usernameOrEmail }
      ]
    });

    if (!invitee) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // Check if already member
    const alreadyMember = team.members.some(
      m => m.user.toString() === invitee._id.toString()
    );

    if (alreadyMember) {
      return res.status(400).json({ error: 'User is already in this team.' });
    }

    team.members.push({
      user: invitee._id,
      role: 'member'
    });

    await team.save();

    const populated = await Team.findById(team._id)
      .populate('owner', 'username email profile')
      .populate('members.user', 'username email profile');

    res.status(200).json(populated);
  } catch (err) {
    console.error('[Invite Team Member API] Error:', err);
    res.status(500).json({ error: 'Failed to invite team member.' });
  }
});

module.exports = router;
