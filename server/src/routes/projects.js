const express = require('express');
const router = express.Router();
const { Project, FileState, User, Version, Folder } = require('../models');
const { authenticateToken, checkProjectAccess } = require('../middleware/auth');

// 1. Get all projects accessible by current user
router.get('/', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { folder, isStarred, isArchived, search, sort } = req.query;

    // Filter query: either user is owner OR a collaborator
    let query = {
      $or: [
        { owner: userId },
        { 'collaborators.user': userId }
      ]
    };

    // Apply filters
    if (folder !== undefined) {
      query.folder = folder === 'null' ? null : folder;
    }
    if (isStarred !== undefined) {
      query.isStarred = isStarred === 'true';
    }
    if (isArchived !== undefined) {
      query.isArchived = isArchived === 'true';
    } else {
      // By default, exclude archived projects unless explicitly requested
      query.isArchived = false;
    }

    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    // Determine sorting
    let sortQuery = { updatedAt: -1 }; // default: recent/modified
    if (sort === 'name') {
      sortQuery = { name: 1 };
    } else if (sort === 'modified') {
      sortQuery = { updatedAt: -1 };
    } else if (sort === 'recent') {
      sortQuery = { updatedAt: -1 };
    }

    const projects = await Project.find(query)
      .populate('owner', 'username email profile')
      .populate('collaborators.user', 'username email profile')
      .sort(sortQuery);

    res.status(200).json(projects);
  } catch (err) {
    console.error('[Get Projects API] Error:', err);
    res.status(500).json({ error: 'Failed to retrieve projects.' });
  }
});

// 2. Create blank project
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { name, projectType, folderId } = req.body;
    const userId = req.user.id;

    if (!name) {
      return res.status(400).json({ error: 'Project name is required.' });
    }

    // Create project metadata
    const project = new Project({
      name,
      projectType: projectType || 'cad',
      owner: userId,
      folder: folderId || null
    });

    await project.save();

    // Initialize blank FileState with a default page and artboard
    const defaultPageId = 'page-1';
    const defaultArtboardId = 'artboard-1';

    const fileState = new FileState({
      project: project._id,
      pages: [{
        id: defaultPageId,
        name: 'Page 1',
        artboards: [{
          id: defaultArtboardId,
          name: 'Canvas 1',
          x: 0,
          y: 0,
          width: 1920,
          height: 1080
        }],
        layers: []
      }],
      assets: [],
      comments: []
    });

    await fileState.save();

    // If folderId is provided, add project to folder's list
    if (folderId) {
      await Folder.findByIdAndUpdate(folderId, {
        $addToSet: { projects: project._id }
      });
    }

    // Update user's recent projects list
    await User.findByIdAndUpdate(userId, {
      $push: {
        recentProjects: {
          $each: [project._id],
          $slice: 10 // limit to 10 recents
        }
      }
    });

    res.status(201).json({ project, fileState });
  } catch (err) {
    console.error('[Create Project API] Error:', err);
    res.status(500).json({ error: 'Failed to create project.' });
  }
});

// 3. Open project (Retrieve metadata + optionally full canvas)
router.get('/:id', authenticateToken, checkProjectAccess('viewer'), async (req, res) => {
  try {
    const project = await Project.findById(req.params.id)
      .populate('owner', 'username email profile')
      .populate('collaborators.user', 'username email profile');

    const fileState = await FileState.findOne({ project: project._id })
      .populate('comments.author', 'username profile.fullName profile.avatarUrl');

    // Update user's recent list on opening
    await User.findByIdAndUpdate(req.user.id, {
      $pull: { recentProjects: project._id }
    });
    await User.findByIdAndUpdate(req.user.id, {
      $push: {
        recentProjects: {
          $each: [project._id],
          $position: 0,
          $slice: 10
        }
      }
    });

    res.status(200).json({
      project,
      role: project.owner._id.toString() === req.user.id ? 'owner' : req.userProjectRole,
      fileState
    });
  } catch (err) {
    console.error('[Open Project API] Error:', err);
    res.status(500).json({ error: 'Failed to open project.' });
  }
});

// 4. Update / Save Project (Autosave & Metadata changes)
router.put('/:id', authenticateToken, checkProjectAccess('editor'), async (req, res) => {
  try {
    const { name, thumbnail, isStarred, isArchived, folder, pages, assets, comments } = req.body;
    const project = req.project;

    // 1. Update Project Metadata
    if (name !== undefined) project.name = name;
    if (thumbnail !== undefined) project.thumbnail = thumbnail;
    if (isStarred !== undefined) project.isStarred = isStarred;
    if (isArchived !== undefined) project.isArchived = isArchived;
    
    // Handle moving folder
    if (folder !== undefined) {
      const oldFolderId = project.folder;
      const newFolderId = folder === 'null' || !folder ? null : folder;

      if (String(oldFolderId) !== String(newFolderId)) {
        if (oldFolderId) {
          await Folder.findByIdAndUpdate(oldFolderId, { $pull: { projects: project._id } });
        }
        if (newFolderId) {
          await Folder.findByIdAndUpdate(newFolderId, { $addToSet: { projects: project._id } });
        }
        project.folder = newFolderId;
      }
    }

    await project.save();

    // 2. Update FileState (Canvas Layers)
    let updatedFileState = null;
    if (pages !== undefined || assets !== undefined || comments !== undefined) {
      const updateData = {};
      if (pages !== undefined) updateData.pages = pages;
      if (assets !== undefined) updateData.assets = assets;
      if (comments !== undefined) updateData.comments = comments;

      updatedFileState = await FileState.findOneAndUpdate(
        { project: project._id },
        { $set: updateData },
        { new: true }
      ).populate('comments.author', 'username profile.fullName profile.avatarUrl');
    }

    res.status(200).json({
      message: 'Project saved successfully.',
      project,
      fileState: updatedFileState
    });
  } catch (err) {
    console.error('[Save Project API] Error:', err);
    res.status(500).json({ error: 'Failed to save project.' });
  }
});

// 5. Duplicate Project
router.post('/:id/duplicate', authenticateToken, checkProjectAccess('viewer'), async (req, res) => {
  try {
    const sourceProject = req.project;

    // Fetch source canvas state
    const sourceFile = await FileState.findOne({ project: sourceProject._id });

    // Create project copy
    const duplicateProject = new Project({
      name: `Copy of ${sourceProject.name}`,
      projectType: sourceProject.projectType,
      owner: req.user.id,
      folder: sourceProject.folder,
      isStarred: false,
      isArchived: false
    });

    await duplicateProject.save();

    // Create file state copy
    const duplicateFile = new FileState({
      project: duplicateProject._id,
      pages: sourceFile ? sourceFile.pages : [],
      assets: sourceFile ? sourceFile.assets : [],
      comments: [] // reset comments for duplicate
    });

    await duplicateFile.save();

    // Add to folder if assignment exists
    if (sourceProject.folder) {
      await Folder.findByIdAndUpdate(sourceProject.folder, {
        $addToSet: { projects: duplicateProject._id }
      });
    }

    res.status(201).json({
      message: 'Project duplicated successfully.',
      project: duplicateProject
    });
  } catch (err) {
    console.error('[Duplicate Project API] Error:', err);
    res.status(500).json({ error: 'Failed to duplicate project.' });
  }
});

// 6. Delete Project
router.delete('/:id', authenticateToken, checkProjectAccess('admin'), async (req, res) => {
  try {
    const projectId = req.params.id;

    // Remove folder connection
    const project = await Project.findById(projectId);
    if (project && project.folder) {
      await Folder.findByIdAndUpdate(project.folder, {
        $pull: { projects: projectId }
      });
    }

    // Delete Project metadata, FileState, and Versions
    await Project.findByIdAndDelete(projectId);
    await FileState.findOneAndDelete({ project: projectId });
    await Version.deleteMany({ project: projectId });

    res.status(200).json({ message: 'Project and all active data deleted.' });
  } catch (err) {
    console.error('[Delete Project API] Error:', err);
    res.status(500).json({ error: 'Failed to delete project.' });
  }
});

// 7. Invite collaborator
router.post('/:id/collaborate', authenticateToken, checkProjectAccess('admin'), async (req, res) => {
  try {
    const { emailOrUsername, role } = req.body; // role: 'viewer', 'editor', 'admin'
    const project = req.project;

    if (!emailOrUsername) {
      return res.status(400).json({ error: 'Username or email required.' });
    }

    // Find the target user
    const invitee = await User.findOne({
      $or: [
        { email: emailOrUsername.toLowerCase() },
        { username: emailOrUsername }
      ]
    });

    if (!invitee) {
      return res.status(404).json({ error: 'User not found.' });
    }

    if (invitee._id.toString() === project.owner.toString()) {
      return res.status(400).json({ error: 'Owner cannot be added as a collaborator.' });
    }

    // Check if already in list
    const isAdded = project.collaborators.some(
      c => c.user.toString() === invitee._id.toString()
    );

    if (isAdded) {
      return res.status(400).json({ error: 'User is already a collaborator.' });
    }

    // Add collaborator
    project.collaborators.push({
      user: invitee._id,
      role: role || 'viewer'
    });

    await project.save();

    // Update invitee's teams/projects workspace listings
    await User.findByIdAndUpdate(invitee._id, {
      $addToSet: { recentProjects: project._id }
    });

    const populatedProject = await Project.findById(project._id)
      .populate('collaborators.user', 'username email profile');

    res.status(200).json({
      message: 'Collaborator added successfully.',
      collaborators: populatedProject.collaborators
    });
  } catch (err) {
    console.error('[Collaborate API] Error:', err);
    res.status(500).json({ error: 'Failed to add collaborator.' });
  }
});

// 8. Get project history versions
router.get('/:id/versions', authenticateToken, checkProjectAccess('viewer'), async (req, res) => {
  try {
    const versions = await Version.find({ project: req.params.id })
      .populate('author', 'username profile.fullName')
      .sort({ createdAt: -1 });

    res.status(200).json(versions);
  } catch (err) {
    console.error('[Get Versions API] Error:', err);
    res.status(500).json({ error: 'Failed to fetch version history.' });
  }
});

// 9. Save manual/named snapshot
router.post('/:id/versions', authenticateToken, checkProjectAccess('editor'), async (req, res) => {
  try {
    const { name, description } = req.body;
    const projectId = req.params.id;

    if (!name) {
      return res.status(400).json({ error: 'Version name is required.' });
    }

    const fileState = await FileState.findOne({ project: projectId });
    if (!fileState) {
      return res.status(404).json({ error: 'Project data state not found.' });
    }

    const version = new Version({
      project: projectId,
      name,
      description: description || '',
      pagesState: fileState.pages,
      author: req.user.id,
      isNamed: true
    });

    await version.save();

    res.status(201).json({
      message: 'Version snapshot saved.',
      version
    });
  } catch (err) {
    console.error('[Save Version API] Error:', err);
    res.status(500).json({ error: 'Failed to save version.' });
  }
});

// 10. Restore project state from specific version
router.post('/:id/versions/:versionId/restore', authenticateToken, checkProjectAccess('editor'), async (req, res) => {
  try {
    const { versionId, id: projectId } = req.params;

    const version = await Version.findOne({ _id: versionId, project: projectId });
    if (!version) {
      return res.status(404).json({ error: 'Version snapshot not found.' });
    }

    // Set FileState pages to version pagesState
    const updatedFileState = await FileState.findOneAndUpdate(
      { project: projectId },
      { $set: { pages: version.pagesState } },
      { new: true }
    );

    // Create an auto-save entry indicating restore happened
    const autoSaveVersion = new Version({
      project: projectId,
      name: `Restored: ${version.name}`,
      description: `State reverted to '${version.name}' snapshot by ${req.user.username}`,
      pagesState: version.pagesState,
      author: req.user.id,
      isNamed: false
    });
    
    await autoSaveVersion.save();

    res.status(200).json({
      message: 'Project state restored successfully.',
      fileState: updatedFileState
    });
  } catch (err) {
    console.error('[Restore Version API] Error:', err);
    res.status(500).json({ error: 'Failed to restore version.' });
  }
});

// 11. AI Generative CAD Pipeline (Simulated Professional Fashion Engine)
router.post('/:id/ai-generate', authenticateToken, checkProjectAccess('editor'), async (req, res) => {
  try {
    const { prompt } = req.body;
    const projectId = req.params.id;

    if (!prompt) {
      return res.status(400).json({ error: 'Design style prompt is required.' });
    }

    console.log(`[AI CAD Engine] Processing request for prompt: "${prompt}" on project: ${projectId}`);

    // Create custom vector silhouettes based on keywords
    let layers = [];
    let bomList = [];
    let measurementsTable = [];
    const lowerPrompt = prompt.toLowerCase();

    if (lowerPrompt.includes('hoodie') || lowerPrompt.includes('streetwear')) {
      // 1. Generate Hoodie Silhouettes, Seams, Stitches, and Regions
      layers = [
        // Background Board
        {
          id: 'lyr-hoodie-body',
          type: 'garment',
          name: 'Front Panel (Body Silhouette)',
          x: 200, y: 150, width: 400, height: 500,
          points: [250,150, 550,150, 580,220, 600,550, 200,550, 220,220],
          fill: 'rgba(99, 102, 241, 0.12)', stroke: '#6366f1', strokeWidth: 2,
          regionId: 'front-panel', isMirrored: true
        },
        // Left Sleeve
        {
          id: 'lyr-sleeve-left',
          type: 'garment',
          name: 'Left Sleeve Contour',
          x: 50, y: 180, width: 170, height: 350,
          points: [220,220, 100,180, 50,450, 180,500, 200,280],
          fill: 'rgba(99, 102, 241, 0.08)', stroke: '#6366f1', strokeWidth: 1.5,
          regionId: 'left-sleeve', isMirrored: false, mirrorPartnerId: 'lyr-sleeve-right'
        },
        // Right Sleeve
        {
          id: 'lyr-sleeve-right',
          type: 'garment',
          name: 'Right Sleeve Contour',
          x: 580, y: 180, width: 170, height: 350,
          points: [580,220, 700,180, 750,450, 620,500, 600,280],
          fill: 'rgba(99, 102, 241, 0.08)', stroke: '#6366f1', strokeWidth: 1.5,
          regionId: 'right-sleeve', isMirrored: false, mirrorPartnerId: 'lyr-sleeve-left'
        },
        // Hood
        {
          id: 'lyr-hood',
          type: 'garment',
          name: 'Oversized Hood Contour',
          x: 280, y: 30, width: 240, height: 140,
          points: [300,150, 280,30, 520,30, 500,150],
          fill: 'rgba(124, 58, 237, 0.15)', stroke: '#7c3aed', strokeWidth: 2,
          regionId: 'hood'
        },
        // Kangaroo Pocket
        {
          id: 'lyr-kangaroo-pocket',
          type: 'garment',
          name: 'Kangaroo Pocket Mesh',
          x: 320, y: 400, width: 160, height: 120,
          points: [340,400, 460,400, 480,450, 440,520, 360,520, 320,450],
          fill: 'rgba(20, 184, 166, 0.12)', stroke: '#14b8a6', strokeWidth: 2,
          regionId: 'pocket'
        },
        // Flatlock seam stitch on shoulder
        {
          id: 'stitch-shoulder-left',
          type: 'seam',
          name: 'Shoulder Double-Stitch Seam',
          x: 210, y: 145, width: 80, height: 10,
          points: [210,150, 290,150],
          fill: 'none', stroke: '#14b8a6', strokeWidth: 1.5,
          seamType: 'flatlock', stitchPattern: 'dashed', regionId: 'front-panel'
        },
        // Measurement overlay
        {
          id: 'guide-chest-width',
          type: 'measurement',
          name: 'Measurement: Chest Width',
          x: 200, y: 280, width: 400, height: 20,
          points: [200,285, 600,285],
          fill: 'none', stroke: '#fda4af', strokeWidth: 1,
          text: 'Chest Width: 62cm (Tolerance: +/- 1cm)', regionId: 'front-panel'
        }
      ];

      // BOM list for Hoodie
      bomList = [
        { id: 'bom-1', category: 'fabric', itemName: 'Organic Cotton Heavy Fleece (450gsm)', supplier: 'Toki Sen-I Ltd', consumption: '1.8 meters', unitCost: 18.50, colorway: 'Off-White / Jet Black' },
        { id: 'bom-2', category: 'trim', itemName: 'Knit Ribbing (1x1 Cotton Spandex)', supplier: 'Toki Sen-I Ltd', consumption: '0.4 meters', unitCost: 8.00, colorway: 'Off-White' },
        { id: 'bom-3', category: 'trim', itemName: 'Flat Braided Cotton Drawcord (8mm)', supplier: 'YKK Apparel', consumption: '1.2 meters', unitCost: 1.20, colorway: 'Raw Natural' },
        { id: 'bom-4', category: 'label', itemName: 'Recycled Polyester Damask Woven Label', supplier: 'Avery Dennison', consumption: '1 unit', unitCost: 0.45, colorway: 'Indigo / White' }
      ];

      // Sizing chart POM
      measurementsTable = [
        { id: 'pom-1', pom: 'Body Length (HPS to Hem)', tolerance: '+/- 1/2"', sizeXS: 66, sizeS: 68, sizeM: 70, sizeL: 72, sizeXL: 74, sizeXXL: 76 },
        { id: 'pom-2', pom: 'Chest Width (1" below Armhole)', tolerance: '+/- 3/8"', sizeXS: 56, sizeS: 59, sizeM: 62, sizeL: 65, sizeXL: 68, sizeXXL: 71 },
        { id: 'pom-3', pom: 'Sleeve Length (Center Back to Cuff)', tolerance: '+/- 1/2"', sizeXS: 84, sizeS: 86, sizeM: 88, sizeL: 90, sizeXL: 92, sizeXXL: 94 },
        { id: 'pom-4', pom: 'Kangaroo Pocket Width at Opening', tolerance: '+/- 1/4"', sizeXS: 30, sizeS: 32, sizeM: 34, sizeL: 36, sizeXL: 38, sizeXXL: 40 }
      ];

    } else if (lowerPrompt.includes('jacket') || lowerPrompt.includes('leather')) {
      // 2. Generate Jacket Silhouette vectors
      layers = [
        // Jacket Base Body
        {
          id: 'lyr-jacket-body',
          type: 'garment',
          name: 'Jacket Torso Shell',
          x: 220, y: 150, width: 360, height: 480,
          points: [250,150, 550,150, 560,300, 580,580, 220,580, 240,300],
          fill: 'rgba(30, 27, 75, 0.18)', stroke: '#1e1b4b', strokeWidth: 2,
          regionId: 'front-panel'
        },
        // Left Sleeve
        {
          id: 'lyr-jacket-sleeve-l',
          type: 'garment',
          name: 'Jacket Left Sleeve',
          x: 60, y: 160, width: 160, height: 380,
          points: [220,200, 100,160, 60,480, 180,520, 200,280],
          fill: 'rgba(30, 27, 75, 0.12)', stroke: '#1e1b4b', strokeWidth: 1.5,
          regionId: 'left-sleeve', mirrorPartnerId: 'lyr-jacket-sleeve-r'
        },
        // Right Sleeve
        {
          id: 'lyr-jacket-sleeve-r',
          type: 'garment',
          name: 'Jacket Right Sleeve',
          x: 580, y: 160, width: 160, height: 380,
          points: [580,200, 700,160, 740,480, 620,520, 600,280],
          fill: 'rgba(30, 27, 75, 0.12)', stroke: '#1e1b4b', strokeWidth: 1.5,
          regionId: 'right-sleeve', mirrorPartnerId: 'lyr-jacket-sleeve-l'
        },
        // Metal Zip annotation
        {
          id: 'lyr-zipper-line',
          type: 'seam',
          name: 'YKK Metal Zipper seam',
          x: 395, y: 150, width: 10, height: 430,
          points: [400,150, 400,580],
          fill: 'none', stroke: '#f59e0b', strokeWidth: 2.5,
          seamType: 'double', stitchPattern: 'dashed', regionId: 'front-panel'
        }
      ];

      bomList = [
        { id: 'bom-jack-1', category: 'fabric', itemName: 'Aniline Lambskin Leather (1.1mm)', supplier: 'Tannerie d\'Annonay', consumption: '45 sq ft', unitCost: 4.80, colorway: 'Midnight Burgundy / Obsidian Black' },
        { id: 'bom-jack-2', category: 'fabric', itemName: 'Cupro Twill Lining (120gsm)', supplier: 'Asahi Kasei Corp', consumption: '2.2 meters', unitCost: 6.20, colorway: 'Crimson Satin' },
        { id: 'bom-jack-3', category: 'zipper', itemName: 'YKK Excella No. 8 Metal Zipper', supplier: 'YKK Corp', consumption: '1 unit (60cm)', unitCost: 12.00, colorway: 'Antique Brass' }
      ];

      measurementsTable = [
        { id: 'pom-jack-1', pom: 'Back Length from CB Neck to Hem', tolerance: '+/- 3/8"', sizeXS: 62, sizeS: 64, sizeM: 66, sizeL: 68, sizeXL: 70, sizeXXL: 72 },
        { id: 'pom-jack-2', pom: 'Across Shoulder Width', tolerance: '+/- 1/4"', sizeXS: 44, sizeS: 46, sizeM: 48, sizeL: 50, sizeXL: 52, sizeXXL: 54 }
      ];

    } else {
      // 3. Fallback generic streetwear oversized Tee
      layers = [
        {
          id: 'lyr-tee-body',
          type: 'garment',
          name: 'Oversized Tee Silhouette',
          x: 220, y: 150, width: 360, height: 480,
          points: [250,150, 550,150, 560,580, 240,580],
          fill: 'rgba(16, 185, 129, 0.08)', stroke: '#10b981', strokeWidth: 1.5,
          regionId: 'front-panel'
        }
      ];

      bomList = [
        { id: 'bom-tee-1', category: 'fabric', itemName: 'Heavy Supima Cotton Jersey (280gsm)', supplier: 'Albini Group', consumption: '1.2 meters', unitCost: 11.50, colorway: 'Heather Grey' }
      ];

      measurementsTable = [
        { id: 'pom-tee-1', pom: 'Total Chest Circumference', tolerance: '+/- 1/2"', sizeXS: 108, sizeS: 114, sizeM: 120, sizeL: 126, sizeXL: 132, sizeXXL: 138 }
      ];
    }

    // Assemble new FileState page payload
    const generatedPage = {
      id: `page-gen-${Date.now()}`,
      name: `AI: ${prompt.length > 20 ? prompt.substr(0, 17) + '...' : prompt}`,
      artboards: [{
        id: `artboard-gen`,
        name: 'Technical Flat Artboard',
        x: 0, y: 0, width: 1920, height: 1080
      }],
      layers
    };

    // Update FileState database document explicitly
    const fileState = await FileState.findOneAndUpdate(
      { project: projectId },
      { 
        $push: { pages: generatedPage },
        $set: { 
          'techPack.bomList': bomList,
          'techPack.measurementsTable': measurementsTable,
          'techPack.skuRegistry': [
            { code: `SKU-${Date.now().toString().substr(8)}`, colorName: 'AI Core Colorway', fabricCode: 'FAB-CORE', status: 'draft' }
          ]
        }
      },
      { new: true }
    );

    if (!fileState) {
      return res.status(404).json({ error: 'Canvas data record not found.' });
    }

    res.status(200).json({
      message: 'AI CAD garments outline and techPack BOM generated successfully.',
      fileState
    });

  } catch (err) {
    console.error('[AI CAD Generate API] Error:', err);
    res.status(500).json({ error: 'AI CAD generation failed.' });
  }
});

// 12. AI Modify / Transform Garment Silhouette
router.post('/:id/ai-modify', authenticateToken, checkProjectAccess('editor'), async (req, res) => {
  try {
    const { prompt, selectedLayerId } = req.body;
    const projectId = req.params.id;

    if (!prompt) {
      return res.status(400).json({ error: 'AI modification prompt is required.' });
    }

    const fileState = await FileState.findOne({ project: projectId });
    if (!fileState) {
      return res.status(404).json({ error: 'Project canvas data not found.' });
    }

    console.log(`[AI CAD Modifier] Transforming project: ${projectId} on prompt: "${prompt}"`);

    // Simulated transformation logic
    // Loop pages and find the generated layer or modify the active page
    let pageModified = false;
    let updatedPages = fileState.pages.map(page => {
      // Find matching layer or add pocket annotation directly
      const layerToModify = selectedLayerId 
        ? page.layers.find(l => l.id === selectedLayerId)
        : page.layers.find(l => l.type === 'garment');

      if (layerToModify) {
        pageModified = true;
        let layersCopy = [...page.layers];
        
        // Transform sleeves to be oversized
        if (prompt.toLowerCase().includes('oversized') || prompt.toLowerCase().includes('sleeves')) {
          layersCopy = layersCopy.map(l => {
            if (l.regionId && l.regionId.includes('sleeve')) {
              // Increase width coefficient, double stroke, simulate oversized sleeves
              return {
                ...l,
                name: `${l.name} (AI Oversized Transform)`,
                width: Math.round(l.width * 1.35),
                strokeWidth: 3
              };
            }
            return l;
          });
        }

        // Add zipper pockets
        if (prompt.toLowerCase().includes('pocket') || prompt.toLowerCase().includes('zipper')) {
          const pocketId = `pocket-ai-${Date.now()}`;
          
          // Inject pocket silhouette layer
          layersCopy.push({
            id: pocketId,
            type: 'garment',
            name: 'AI Pocket (Zip-Up)',
            x: layerToModify.x + Math.round(layerToModify.width * 0.25),
            y: layerToModify.y + Math.round(layerToModify.height * 0.6),
            width: 110,
            height: 90,
            points: [
              layerToModify.x + 80, layerToModify.y + 300,
              layerToModify.x + 190, layerToModify.y + 300,
              layerToModify.x + 190, layerToModify.y + 390,
              layerToModify.x + 80, layerToModify.y + 390
            ],
            fill: 'rgba(20, 184, 166, 0.25)', stroke: '#14b8a6', strokeWidth: 2,
            regionId: 'pocket', isMirrored: true
          });

          // Inject dashed stitch seam on pocket
          layersCopy.push({
            id: `stitch-pocket-${Date.now()}`,
            type: 'seam',
            name: 'Kangaroo Pocket Double Stitch',
            x: layerToModify.x + 85, y: layerToModify.y + 305, width: 100, height: 80,
            points: [
              layerToModify.x + 85, layerToModify.y + 305,
              layerToModify.x + 185, layerToModify.y + 305,
              layerToModify.x + 185, layerToModify.y + 385,
              layerToModify.x + 85, layerToModify.y + 385
            ],
            fill: 'none', stroke: '#f59e0b', strokeWidth: 1.5,
            seamType: 'double', stitchPattern: 'dashed', regionId: 'pocket'
          });
        }

        return { ...page, layers: layersCopy };
      }

      return page;
    });

    if (pageModified) {
      fileState.pages = updatedPages;
      await fileState.save();
    }

    res.status(200).json({
      message: 'Garment flat sketch modified successfully.',
      fileState
    });

  } catch (err) {
    console.error('[AI CAD Modify API] Error:', err);
    res.status(500).json({ error: 'AI CAD modification failed.' });
  }
});

module.exports = router;
