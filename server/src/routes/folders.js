const express = require('express');
const router = express.Router();
const { Folder, Project } = require('../models');
const { authenticateToken } = require('../middleware/auth');

// 1. Get all folders owned by user
router.get('/', authenticateToken, async (req, res) => {
  try {
    const folders = await Folder.find({ owner: req.user.id })
      .populate('projects', 'name thumbnail isStarred isArchived updatedAt')
      .sort({ name: 1 });

    res.status(200).json(folders);
  } catch (err) {
    console.error('[Get Folders API] Error:', err);
    res.status(500).json({ error: 'Failed to retrieve folders.' });
  }
});

// 2. Create new folder
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { name, parentFolderId } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Folder name is required.' });
    }

    const folder = new Folder({
      name,
      owner: req.user.id,
      parentFolder: parentFolderId || null,
      projects: []
    });

    await folder.save();
    res.status(201).json(folder);
  } catch (err) {
    console.error('[Create Folder API] Error:', err);
    res.status(500).json({ error: 'Failed to create folder.' });
  }
});

// 3. Rename folder
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ error: 'Folder name is required.' });
    }

    const folder = await Folder.findOneAndUpdate(
      { _id: req.params.id, owner: req.user.id },
      { $set: { name } },
      { new: true }
    );

    if (!folder) {
      return res.status(404).json({ error: 'Folder not found or unauthorized.' });
    }

    res.status(200).json(folder);
  } catch (err) {
    console.error('[Rename Folder API] Error:', err);
    res.status(500).json({ error: 'Failed to rename folder.' });
  }
});

// 4. Delete folder (Projects in the folder are moved to root, they are not deleted)
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const folderId = req.params.id;
    const userId = req.user.id;

    const folder = await Folder.findOne({ _id: folderId, owner: userId });
    if (!folder) {
      return res.status(404).json({ error: 'Folder not found or unauthorized.' });
    }

    // Set all projects inside this folder back to folder = null (root)
    await Project.updateMany(
      { folder: folderId },
      { $set: { folder: null } }
    );

    await Folder.findByIdAndDelete(folderId);

    res.status(200).json({ message: 'Folder deleted. Projects moved to root workspace.' });
  } catch (err) {
    console.error('[Delete Folder API] Error:', err);
    res.status(500).json({ error: 'Failed to delete folder.' });
  }
});

module.exports = router;
