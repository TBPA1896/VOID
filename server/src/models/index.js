const mongoose = require('mongoose');
const { Schema } = mongoose;

// 1. User Schema
const UserSchema = new Schema({
  username: { type: String, required: true, unique: true, trim: true },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  passwordHash: { type: String, required: true },
  profile: {
    fullName: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    bio: { type: String, default: '' }
  },
  settings: {
    theme: { type: String, enum: ['light', 'dark'], default: 'dark' },
    notifications: { type: Boolean, default: true }
  },
  recentProjects: [{ type: Schema.Types.ObjectId, ref: 'Project' }]
}, { timestamps: true });

// 2. Project Schema
const ProjectSchema = new Schema({
  name: { type: String, required: true, trim: true },
  thumbnail: { type: String, default: '' }, // Data URI or placeholder SVG
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  collaborators: [{
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    role: { type: String, enum: ['viewer', 'editor', 'admin'], default: 'viewer' }
  }],
  folder: { type: Schema.Types.ObjectId, ref: 'Folder', default: null },
  isStarred: { type: Boolean, default: false },
  isArchived: { type: Boolean, default: false },
  projectType: { type: String, enum: ['cad', 'garment', 'techpack'], default: 'cad' },
  tags: [{ type: String, trim: true }]
}, { timestamps: true });

// 3. Folder Schema
const FolderSchema = new Schema({
  name: { type: String, required: true, trim: true },
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  parentFolder: { type: Schema.Types.ObjectId, ref: 'Folder', default: null },
  projects: [{ type: Schema.Types.ObjectId, ref: 'Project' }]
}, { timestamps: true });

// 4. FileState Schema (Canvas Layers & State)
const FileStateSchema = new Schema({
  project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, unique: true },
  pages: [{
    id: { type: String, required: true },
    name: { type: String, required: true },
    artboards: [{
      id: { type: String, required: true },
      name: { type: String, required: true },
      x: { type: Number, default: 0 },
      y: { type: Number, default: 0 },
      width: { type: Number, default: 800 },
      height: { type: Number, default: 600 }
    }],
    layers: [{
      id: { type: String, required: true },
      type: { type: String, enum: ['rect', 'circle', 'path', 'text', 'image', 'garment', 'seam', 'measurement'], required: true },
      name: { type: String, required: true },
      x: { type: Number, default: 0 },
      y: { type: Number, default: 0 },
      width: { type: Number, default: 100 },
      height: { type: Number, default: 100 },
      points: [Number], // For custom drawing vector curves and Bézier paths
      fill: { type: String, default: '#ffffff' },
      stroke: { type: String, default: '#000000' },
      strokeWidth: { type: Number, default: 2 },
      text: { type: String, default: '' },
      opacity: { type: Number, default: 1 },
      material: {
        id: String,
        name: String,
        textureUrl: String,
        color: String
      },
      aiPrompt: { type: String, default: '' },
      locked: { type: Boolean, default: false },
      visible: { type: Boolean, default: true },
      
      // Advanced Fashion & Vector Specific parameters
      seamType: { type: String, enum: ['single', 'double', 'flatlock', 'overlock', 'none'], default: 'none' },
      stitchPattern: { type: String, enum: ['solid', 'dashed', 'dotted', 'none'], default: 'none' },
      regionId: { type: String, default: '' },
      isMirrored: { type: Boolean, default: false },
      mirrorPartnerId: { type: String, default: '' },
      manufacturingNotes: { type: String, default: '' }
    }]
  }],
  assets: [{
    id: { type: String, required: true },
    name: { type: String, default: '' },
    url: { type: String, required: true },
    type: { type: String, default: 'image' }
  }],
  comments: [{
    id: { type: String, required: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true },
    text: { type: String, required: true },
    x: { type: Number, required: true },
    y: { type: Number, required: true },
    resolved: { type: Boolean, default: false },
    timestamp: { type: Date, default: Date.now },
    replies: [{
      authorName: { type: String, required: true },
      text: { type: String, required: true },
      timestamp: { type: Date, default: Date.now }
    }]
  }],
  
  // Advanced Tech Pack Structural fields
  techPack: {
    bomList: [{
      id: { type: String, required: true },
      category: { type: String, enum: ['fabric', 'trim', 'thread', 'label', 'zipper', 'button'], default: 'fabric' },
      itemName: { type: String, required: true },
      supplier: { type: String, default: '' },
      consumption: { type: String, default: '' },
      unitCost: { type: Number, default: 0 },
      colorway: { type: String, default: '' }
    }],
    measurementsTable: [{
      id: { type: String, required: true },
      pom: { type: String, required: true }, // Point of Measurement
      tolerance: { type: String, default: '+/- 1/4"' },
      sizeXS: { type: Number, default: 0 },
      sizeS: { type: Number, default: 0 },
      sizeM: { type: Number, default: 0 },
      sizeL: { type: Number, default: 0 },
      sizeXL: { type: Number, default: 0 },
      sizeXXL: { type: Number, default: 0 }
    }],
    skuRegistry: [{
      code: { type: String, required: true },
      colorName: { type: String, default: '' },
      fabricCode: { type: String, default: '' },
      status: { type: String, default: 'draft' }
    }]
  }
}, { timestamps: true });

// 5. Team Schema
const TeamSchema = new Schema({
  name: { type: String, required: true, trim: true },
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  members: [{
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    role: { type: String, enum: ['member', 'admin'], default: 'member' }
  }],
  projects: [{ type: Schema.Types.ObjectId, ref: 'Project' }]
}, { timestamps: true });

// 6. Version Schema (History snapshots)
const VersionSchema = new Schema({
  project: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  pagesState: { type: Array, required: true }, // Deep copy of pages array
  author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  isNamed: { type: Boolean, default: false }
}, { timestamps: true });

// Export Models
const User = mongoose.model('User', UserSchema);
const Project = mongoose.model('Project', ProjectSchema);
const Folder = mongoose.model('Folder', FolderSchema);
const FileState = mongoose.model('FileState', FileStateSchema);
const Team = mongoose.model('Team', TeamSchema);
const Version = mongoose.model('Version', VersionSchema);

module.exports = {
  User,
  Project,
  Folder,
  FileState,
  Team,
  Version
};
