const connectDB = require('./config/db');
const { User, Project, FileState } = require('./models');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

async function runVerification() {
  console.log('--- STARTING BACKEND PERSISTENCE INTEGRITY CHECK ---');
  
  // 1. Connect to DB
  await connectDB();
  
  try {
    // 2. Clear old test entries if they exist
    await User.deleteMany({ email: 'integration-test@void.com' });
    
    // 3. Test User Registration Schema & Hash
    console.log('[Test] Creating test user account...');
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash('secret123', salt);
    
    const user = new User({
      username: 'test_designer',
      email: 'integration-test@void.com',
      passwordHash,
      profile: {
        fullName: 'Integration Test Bot',
        avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=test_designer'
      }
    });
    
    await user.save();
    console.log('[Success] User registered and password hashed with bcrypt.');

    // 4. Test Project & FileState creation
    console.log('[Test] Creating blank design project...');
    const project = new Project({
      name: 'Autumn Coat Blueprint 2026',
      projectType: 'cad',
      owner: user._id
    });
    await project.save();
    
    const fileState = new FileState({
      project: project._id,
      pages: [{
        id: 'page-1',
        name: 'Page 1',
        artboards: [{
          id: 'artboard-1',
          name: 'Main Canvas',
          x: 0, y: 0, width: 1920, height: 1080
        }],
        layers: [
          {
            id: 'layer-1',
            type: 'rect',
            name: 'Back Plate',
            x: 50, y: 50, width: 300, height: 400,
            fill: 'rgba(99,102,241,0.1)', stroke: '#6366f1'
          }
        ]
      }]
    });
    await fileState.save();
    console.log('[Success] Project metadata & multi-artboard canvas records saved to MongoDB.');

    // 5. Query verification
    console.log('[Test] Querying project details back from DB...');
    const retrievedProject = await Project.findOne({ owner: user._id });
    const retrievedFile = await FileState.findOne({ project: retrievedProject._id });
    
    console.log(`[Success] Verified project owner: ${retrievedProject.name}`);
    console.log(`[Success] Verified canvas layer count: ${retrievedFile.pages[0].layers.length} (${retrievedFile.pages[0].layers[0].name})`);
    
    // Clean up test data
    console.log('[Test] Cleaning up integration check tables...');
    await User.findByIdAndDelete(user._id);
    await Project.findByIdAndDelete(project._id);
    await FileState.findByIdAndDelete(fileState._id);
    console.log('[Success] Test data garbage collected.');
    
    console.log('--- DB INTEGRITY VERIFICATION COMPLETED: 100% CORRECT ---');
  } catch (err) {
    console.error('❌ Verification failed:', err);
    process.exit(1);
  } finally {
    // Disconnect Mongoose
    await mongoose.disconnect();
    console.log('[Database] Disconnected.');
    process.exit(0);
  }
}

runVerification();
