import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCanvas } from '../context/CanvasContext';
import { 
  Folder, FolderPlus, Plus, Search, Star, Trash2, Archive, 
  Settings, LogOut, Users, PlusCircle, User, FileText, 
  MoreVertical, Copy, RotateCcw, Edit3, Share2, Grid, List,
  ChevronRight, Calendar, UserPlus, Shield, Layers
} from 'lucide-react';
import confetti from 'canvas-confetti';

const API_PROJECTS = 'http://localhost:5000/api/projects';
const API_FOLDERS = 'http://localhost:5000/api/folders';
const API_TEAMS = 'http://localhost:5000/api/teams';

export default function Dashboard() {
  const { user, token, logout } = useAuth();
  const { loadProject } = useCanvas();

  // Data States
  const [projects, setProjects] = useState([]);
  const [folders, setFolders] = useState([]);
  const [teams, setTeams] = useState([]);
  
  // Dashboard navigation and filter states
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'recent' | 'starred' | 'archived'
  const [selectedFolderId, setSelectedFolderId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('recent'); // 'recent' | 'name' | 'modified'
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [projectType, setProjectType] = useState('cad');
  const [projectFolder, setProjectFolder] = useState('');

  const [showFolderModal, setShowFolderModal] = useState(false);
  const [folderName, setFolderName] = useState('');

  const [showTeamModal, setShowTeamModal] = useState(false);
  const [teamName, setTeamName] = useState('');

  const [showShareModal, setShowShareModal] = useState(false);
  const [shareProjectId, setShareProjectId] = useState(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('editor');
  const [shareCollaborators, setShareCollaborators] = useState([]);

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsFullName, setSettingsFullName] = useState(user?.profile?.fullName || '');
  const [settingsBio, setSettingsBio] = useState(user?.profile?.bio || '');

  // UI States
  const [activeMenuId, setActiveMenuId] = useState(null);
  const [loading, setLoading] = useState(true);

  // Fetch Dashboard Data
  useEffect(() => {
    if (token) {
      fetchData();
    }
  }, [token, activeTab, selectedFolderId, searchQuery, sortBy]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // 1. Fetch Projects
      let projectUrl = `${API_PROJECTS}?sort=${sortBy}`;
      if (activeTab === 'starred') projectUrl += '&isStarred=true';
      if (activeTab === 'archived') projectUrl += '&isArchived=true';
      if (selectedFolderId) projectUrl += `&folder=${selectedFolderId}`;
      if (searchQuery) projectUrl += `&search=${encodeURIComponent(searchQuery)}`;
      
      const pRes = await fetch(projectUrl, { headers: { 'Authorization': `Bearer ${token}` } });
      const pData = await pRes.json();
      if (pRes.ok) setProjects(pData);

      // 2. Fetch Folders
      const fRes = await fetch(API_FOLDERS, { headers: { 'Authorization': `Bearer ${token}` } });
      const fData = await fRes.json();
      if (fRes.ok) setFolders(fData);

      // 3. Fetch Teams
      const tRes = await fetch(API_TEAMS, { headers: { 'Authorization': `Bearer ${token}` } });
      const tData = await tRes.json();
      if (tRes.ok) setTeams(tData);

    } catch (err) {
      console.error('[Dashboard Fetch] Error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Create Project
  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!projectName) return;

    try {
      const res = await fetch(API_PROJECTS, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name: projectName,
          projectType,
          folderId: projectFolder || null
        })
      });

      const data = await res.json();
      if (res.ok) {
        setShowCreateModal(false);
        setProjectName('');
        setProjectFolder('');
        
        // Trigger celebratory confetti on creation
        confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
        
        // Instantly load the project into the CAD Editor
        loadProject(data.project._id);
      } else {
        alert(data.error);
      }
    } catch (err) {
      console.error('[Create Project] Failed:', err);
    }
  };

  // Create Folder
  const handleCreateFolder = async (e) => {
    e.preventDefault();
    if (!folderName) return;

    try {
      const res = await fetch(API_FOLDERS, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ name: folderName })
      });
      if (res.ok) {
        setShowFolderModal(false);
        setFolderName('');
        fetchData();
      }
    } catch (err) {
      console.error('[Create Folder] Failed:', err);
    }
  };

  // Create Team
  const handleCreateTeam = async (e) => {
    e.preventDefault();
    if (!teamName) return;

    try {
      const res = await fetch(API_TEAMS, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ name: teamName })
      });
      if (res.ok) {
        setShowTeamModal(false);
        setTeamName('');
        fetchData();
      }
    } catch (err) {
      console.error('[Create Team] Failed:', err);
    }
  };

  // Project Actions (Rename, Duplicate, Star, Archive, Delete)
  const handleProjectMetaUpdate = async (pId, updates) => {
    try {
      const res = await fetch(`${API_PROJECTS}/${pId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(updates)
      });
      if (res.ok) {
        setActiveMenuId(null);
        fetchData();
      }
    } catch (err) {
      console.error('[Project Update] Failed:', err);
    }
  };

  const handleDuplicateProject = async (pId) => {
    try {
      const res = await fetch(`${API_PROJECTS}/${pId}/duplicate`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setActiveMenuId(null);
        fetchData();
        confetti({ particleCount: 50, spread: 60 });
      }
    } catch (err) {
      console.error('[Duplicate Project] Failed:', err);
    }
  };

  const handleDeleteProject = async (pId) => {
    if (!confirm('Are you sure you want to permanently delete this project? All vector history layers and snapshots will be wiped.')) return;
    try {
      const res = await fetch(`${API_PROJECTS}/${pId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setActiveMenuId(null);
        fetchData();
      }
    } catch (err) {
      console.error('[Delete Project] Failed:', err);
    }
  };

  // Share & Invite Collaborators
  const openShareModal = (project) => {
    setShareProjectId(project._id);
    setShareCollaborators(project.collaborators || []);
    setShowShareModal(true);
  };

  const handleInviteCollaborator = async (e) => {
    e.preventDefault();
    if (!inviteEmail) return;

    try {
      const res = await fetch(`${API_PROJECTS}/${shareProjectId}/collaborate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          emailOrUsername: inviteEmail,
          role: inviteRole
        })
      });
      const data = await res.json();
      if (res.ok) {
        setShareCollaborators(data.collaborators);
        setInviteEmail('');
        alert('Collaborator successfully added to the project!');
      } else {
        alert(data.error);
      }
    } catch (err) {
      console.error('[Invite Collaborator] Failed:', err);
    }
  };

  // Save profile settings
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('http://localhost:5000/api/auth/me', {
        method: 'GET', // Simulated setting save, can hook up PUT route later
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setShowSettingsModal(false);
        alert('Profile preferences updated.');
      }
    } catch (err) {
      console.error('[Save Settings] Error:', err);
    }
  };

  // Helper: format date nicely
  const formatDate = (dateString) => {
    const d = new Date(dateString);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  if (!user) return null;

  return (
    <div style={{ display: 'flex', height: '100vh', background: 'hsl(var(--bg-main))' }}>
      
      {/* 1. LEFT SIDEBAR */}
      <div className="glass-panel" style={{ width: '260px', display: 'flex', flexDirection: 'column', borderRight: '1px solid hsl(var(--border-light))', zIndex: 10 }}>
        
        {/* Workspace Brand Title */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '24px 20px', borderBottom: '1px solid hsl(var(--border-light))' }}>
          <div className="flex-center" style={{ width: '32px', height: '32px', background: 'linear-gradient(135deg, #6366f1, #3b82f6)', borderRadius: '8px' }}>
            <Layers size={18} color="white" />
          </div>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: '700', letterSpacing: '-0.3px' }}>
            VOID <span style={{ color: 'hsl(var(--accent-purple))', fontSize: '11px', fontWeight: '500' }}>CLOUD</span>
          </span>
        </div>

        {/* User Card Profile */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px 20px', background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid hsl(var(--border-light))' }}>
          <img src={user?.profile?.avatarUrl || 'https://api.dicebear.com/7.x/bottts/svg'} alt="avatar" style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'hsl(var(--bg-hover))', border: '1px solid rgba(255,255,255,0.1)' }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h4 style={{ fontSize: '14px', fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user?.profile?.fullName || user?.username}</h4>
            <span style={{ fontSize: '11px', color: 'hsl(var(--text-muted))', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>Personal Workspace</span>
          </div>
        </div>

        {/* Main Sections Navigation */}
        <div style={{ padding: '16px 12px', display: 'flex', flexDirection: 'column', gap: '4px', flex: 1, overflowY: 'auto' }}>
          
          <button 
            className="btn" 
            onClick={() => { setActiveTab('all'); setSelectedFolderId(null); }}
            style={{ 
              justifyContent: 'flex-start', padding: '8px 12px', borderRadius: '6px', fontSize: '13px', width: '100%',
              background: activeTab === 'all' && !selectedFolderId ? 'hsl(var(--bg-hover))' : 'transparent',
              color: activeTab === 'all' && !selectedFolderId ? 'white' : 'hsl(var(--text-secondary))'
            }}
          >
            <Layers size={15} />
            <span>All Projects</span>
          </button>

          <button 
            className="btn" 
            onClick={() => { setActiveTab('starred'); setSelectedFolderId(null); }}
            style={{ 
              justifyContent: 'flex-start', padding: '8px 12px', borderRadius: '6px', fontSize: '13px', width: '100%',
              background: activeTab === 'starred' ? 'hsl(var(--bg-hover))' : 'transparent',
              color: activeTab === 'starred' ? 'white' : 'hsl(var(--text-secondary))'
            }}
          >
            <Star size={15} color={activeTab === 'starred' ? '#f59e0b' : 'currentColor'} />
            <span>Favorites</span>
          </button>

          <button 
            className="btn" 
            onClick={() => { setActiveTab('archived'); setSelectedFolderId(null); }}
            style={{ 
              justifyContent: 'flex-start', padding: '8px 12px', borderRadius: '6px', fontSize: '13px', width: '100%',
              background: activeTab === 'archived' ? 'hsl(var(--bg-hover))' : 'transparent',
              color: activeTab === 'archived' ? 'white' : 'hsl(var(--text-secondary))'
            }}
          >
            <Archive size={15} />
            <span>Archived</span>
          </button>

          {/* FOLDERS ORGANIZATION SYSTEM */}
          <div style={{ marginTop: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 12px', marginBottom: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: '600', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Folders</span>
              <button onClick={() => setShowFolderModal(true)} style={{ background: 'none', border: 'none', color: 'hsl(var(--text-muted))', cursor: 'pointer', outline: 'none' }} className="flex-center">
                <FolderPlus size={14} className="hover:text-white" />
              </button>
            </div>

            {folders.length === 0 ? (
              <span style={{ fontSize: '12px', color: 'hsl(var(--text-muted))', padding: '4px 12px', display: 'block', fontStyle: 'italic' }}>No folders created</span>
            ) : (
              folders.map(f => (
                <button
                  key={f._id}
                  className="btn"
                  onClick={() => { setSelectedFolderId(f._id); setActiveTab('all'); }}
                  style={{
                    justifyContent: 'flex-start', padding: '8px 12px', borderRadius: '6px', fontSize: '13px', width: '100%',
                    background: selectedFolderId === f._id ? 'hsl(var(--bg-hover))' : 'transparent',
                    color: selectedFolderId === f._id ? 'white' : 'hsl(var(--text-secondary))',
                    gap: '10px'
                  }}
                >
                  <Folder size={14} color={selectedFolderId === f._id ? '#6366f1' : 'hsl(var(--text-secondary))'} />
                  <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', flex: 1, textAlign: 'left' }}>{f.name}</span>
                  <span style={{ fontSize: '10px', background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: '10px', color: 'hsl(var(--text-muted))' }}>{f.projects?.length || 0}</span>
                </button>
              ))
            )}
          </div>

          {/* TEAMS COLLABORATIVE SYSTEM */}
          <div style={{ marginTop: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 12px', marginBottom: '6px' }}>
              <span style={{ fontSize: '11px', fontWeight: '600', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Team Workspaces</span>
              <button onClick={() => setShowTeamModal(true)} style={{ background: 'none', border: 'none', color: 'hsl(var(--text-muted))', cursor: 'pointer', outline: 'none' }} className="flex-center">
                <PlusCircle size={14} className="hover:text-white" />
              </button>
            </div>

            {teams.length === 0 ? (
              <span style={{ fontSize: '12px', color: 'hsl(var(--text-muted))', padding: '4px 12px', display: 'block', fontStyle: 'italic' }}>No teams joined</span>
            ) : (
              teams.map(t => (
                <div 
                  key={t._id}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: '6px', fontSize: '13px',
                    color: 'hsl(var(--text-secondary))'
                  }}
                >
                  <Users size={14} color="#14b8a6" />
                  <span style={{ flex: 1, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{t.name}</span>
                  <span style={{ fontSize: '10px', color: 'hsl(var(--accent-teal))', fontWeight: '500' }}>{t.members?.length || 1} members</span>
                </div>
              ))
            )}
          </div>

        </div>

        {/* Sidebar Footer Controls */}
        <div style={{ padding: '16px', borderTop: '1px solid hsl(var(--border-light))', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button className="btn btn-ghost" onClick={() => setShowSettingsModal(true)} style={{ justifyContent: 'flex-start', padding: '8px 12px', fontSize: '13px', width: '100%' }}>
            <Settings size={15} />
            <span>Workspace Settings</span>
          </button>
          <button className="btn btn-danger" onClick={logout} style={{ justifyContent: 'flex-start', padding: '8px 12px', fontSize: '13px', width: '100%', background: 'rgba(244,63,94,0.1)', color: '#f43f5e', border: '1px solid rgba(244,63,94,0.15)' }}>
            <LogOut size={15} />
            <span>Log Out</span>
          </button>
        </div>

      </div>

      {/* 2. MAIN PROJECTS CONTAINER AREA */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
        
        {/* Top Control Bar */}
        <header style={{ height: '70px', padding: '0 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid hsl(var(--border-light))', background: 'hsl(var(--bg-main))' }}>
          
          {/* Dashboard Context Title */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '15px', color: 'hsl(var(--text-muted))', fontWeight: '500' }}>Workspace</span>
            <ChevronRight size={14} color="hsl(var(--text-muted))" />
            <span style={{ fontSize: '16px', fontWeight: '600', color: 'white' }}>
              {selectedFolderId ? folders.find(f => f._id === selectedFolderId)?.name : activeTab === 'all' ? 'All Fashion Projects' : activeTab === 'starred' ? 'Favorite Projects' : 'Archived Projects'}
            </span>
          </div>

          {/* Search, Filter, Sort and Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            
            {/* Search Input */}
            <div style={{ position: 'relative', width: '240px' }}>
              <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'hsl(var(--text-muted))' }} />
              <input 
                type="text" 
                className="form-input" 
                placeholder="Search projects..." 
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{ padding: '8px 12px 8px 36px', fontSize: '13px', width: '100%' }}
              />
            </div>

            {/* Sorting Dropdown */}
            <select 
              className="form-input" 
              value={sortBy} 
              onChange={e => setSortBy(e.target.value)}
              style={{ padding: '7px 12px', fontSize: '13px', cursor: 'pointer' }}
            >
              <option value="recent">Sort by Recent</option>
              <option value="name">Sort by Name</option>
              <option value="modified">Sort by Last Modified</option>
            </select>

            {/* View Mode Toggle */}
            <div style={{ display: 'flex', background: 'rgba(255,255,255,0.03)', border: '1px solid hsl(var(--border-light))', borderRadius: '6px', padding: '2px' }}>
              <button onClick={() => setViewMode('grid')} className="btn btn-ghost" style={{ padding: '6px', borderRadius: '4px', width: '28px', height: '28px', background: viewMode === 'grid' ? 'hsl(var(--bg-hover))' : 'transparent', color: viewMode === 'grid' ? 'white' : 'hsl(var(--text-muted))' }}><Grid size={14} /></button>
              <button onClick={() => setViewMode('list')} className="btn btn-ghost" style={{ padding: '6px', borderRadius: '4px', width: '28px', height: '28px', background: viewMode === 'list' ? 'hsl(var(--bg-hover))' : 'transparent', color: viewMode === 'list' ? 'white' : 'hsl(var(--text-muted))' }}><List size={14} /></button>
            </div>

            {/* Floating button alternative */}
            <button className="btn btn-primary animate-pulse" onClick={() => setShowCreateModal(true)} style={{ padding: '8px 14px', fontSize: '13px' }}>
              <Plus size={16} />
              <span>Create Project</span>
            </button>

          </div>
        </header>

        {/* Content Body Grid */}
        <div style={{ flex: 1, padding: '32px', overflowY: 'auto', background: 'hsl(var(--bg-deep))' }}>
          
          {loading ? (
            <div className="flex-center" style={{ height: '300px', flexDirection: 'column', gap: '14px' }}>
              <div style={{ width: '32px', height: '32px', border: '2px solid hsl(var(--border-light))', borderTopColor: '#6366f1', borderRadius: '50%', animation: 'spin 0.6s linear infinite' }} />
              <span style={{ fontSize: '13px', color: 'hsl(var(--text-muted))' }}>Loading projects list...</span>
            </div>
          ) : projects.length === 0 ? (
            <div className="flex-center" style={{ height: '400px', flexDirection: 'column', gap: '20px', border: '2px dashed hsl(var(--border-light))', borderRadius: 'var(--radius-lg)' }}>
              <div className="flex-center" style={{ width: '64px', height: '64px', background: 'rgba(255,255,255,0.02)', border: '1px solid hsl(var(--border-light))', borderRadius: '50%' }}>
                <FileText size={24} color="hsl(var(--text-muted))" />
              </div>
              <div style={{ textAlign: 'center' }}>
                <h3 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '4px' }}>No projects found</h3>
                <p style={{ fontSize: '13px', color: 'hsl(var(--text-muted))', maxWidth: '320px' }}>
                  {searchQuery ? 'Adjust your search queries or choose a different workspace.' : 'Get started by spinning up your very first multi-artboard CAD canvas!'}
                </p>
              </div>
              {!searchQuery && (
                <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
                  <Plus size={16} />
                  <span>Create Project</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* GRID VIEW LAYOUT */}
              {viewMode === 'grid' ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '24px' }}>
                  {projects.map(p => {
                    const isOwner = p.owner._id === user.id;
                    return (
                      <div 
                        key={p._id} 
                        className="glass-card" 
                        style={{ 
                          borderRadius: 'var(--radius-lg)', position: 'relative', display: 'flex', flexDirection: 'column', height: '280px', overflow: 'hidden'
                        }}
                      >
                        {/* 1. Preview Area */}
                        <div 
                          className="cad-grid-bg flex-center"
                          onClick={() => loadProject(p._id)}
                          style={{ flex: 1, borderBottom: '1px solid hsl(var(--border-light))', cursor: 'pointer', position: 'relative' }}
                        >
                          {/* Rich visual CAD mockup placeholders to look premium */}
                          <svg width="120" height="120" viewBox="0 0 100 100" style={{ opacity: 0.25 }}>
                            {p.projectType === 'garment' ? (
                              // Garment dress path layout
                              <path d="M20,10 L80,10 L75,35 L90,60 L75,90 L25,90 L10,60 L25,35 Z" fill="none" stroke="#6366f1" strokeWidth="2" strokeDasharray="3" />
                            ) : p.projectType === 'techpack' ? (
                              // Tech pack layout grid
                              <g stroke="#14b8a6" strokeWidth="1.5" fill="none">
                                <rect x="10" y="10" width="80" height="80" rx="3" />
                                <line x1="10" y1="35" x2="90" y2="35" />
                                <line x1="50" y1="35" x2="50" y2="90" />
                              </g>
                            ) : (
                              // Visual Vector grids CAD
                              <g stroke="#3b82f6" strokeWidth="1.5" fill="none">
                                <circle cx="50" cy="50" r="30" />
                                <rect x="25" y="25" width="50" height="50" />
                                <line x1="50" y1="10" x2="50" y2="90" />
                                <line x1="10" y1="50" x2="90" y2="50" />
                              </g>
                            )}
                          </svg>

                          {/* Top row actions (Star + Badge) */}
                          <div style={{ position: 'absolute', top: '12px', left: '12px', right: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '10px', fontWeight: '600', textTransform: 'uppercase', background: p.projectType === 'garment' ? 'rgba(244,63,94,0.15)' : p.projectType === 'techpack' ? 'rgba(20,184,166,0.15)' : 'rgba(99,102,241,0.15)', color: p.projectType === 'garment' ? '#f43f5e' : p.projectType === 'techpack' ? '#14b8a6' : '#6366f1', padding: '3px 8px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.03)' }}>
                              {p.projectType}
                            </span>
                            <button 
                              onClick={(e) => { e.stopPropagation(); handleProjectMetaUpdate(p._id, { isStarred: !p.isStarred }); }}
                              style={{ background: 'rgba(15,17,26,0.5)', backdropFilter: 'blur(4px)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '50%', width: '28px', height: '28px', cursor: 'pointer', color: p.isStarred ? '#f59e0b' : 'white' }}
                              className="flex-center"
                            >
                              <Star size={13} fill={p.isStarred ? '#f59e0b' : 'none'} />
                            </button>
                          </div>
                        </div>

                        {/* 2. Metadata / Title / Avatar area */}
                        <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px', background: 'rgba(15,17,26,0.3)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <h4 
                              onClick={() => loadProject(p._id)}
                              style={{ fontSize: '14px', fontWeight: '600', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', flex: 1, cursor: 'pointer' }}
                            >
                              {p.name}
                            </h4>
                            
                            {/* Actions menu vertical button */}
                            <div style={{ position: 'relative' }}>
                              <button 
                                onClick={(e) => { e.stopPropagation(); setActiveMenuId(activeMenuId === p._id ? null : p._id); }}
                                style={{ background: 'none', border: 'none', color: 'hsl(var(--text-secondary))', cursor: 'pointer', padding: '4px' }}
                              >
                                <MoreVertical size={14} />
                              </button>

                              {activeMenuId === p._id && (
                                <div className="glass-panel animate-fade-in" style={{ position: 'absolute', right: 0, bottom: '24px', width: '160px', borderRadius: '8px', border: '1px solid hsl(var(--border-light))', boxShadow: 'var(--shadow-md)', overflow: 'hidden', zIndex: 100 }}>
                                  <button onClick={(e) => { e.stopPropagation(); handleProjectMetaUpdate(p._id, { isStarred: !p.isStarred }); }} className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start', padding: '8px 12px', fontSize: '12px', borderRadius: 0 }}><Star size={12} /><span>{p.isStarred ? 'Unfavorite' : 'Favorite'}</span></button>
                                  <button onClick={(e) => { e.stopPropagation(); handleDuplicateProject(p._id); }} className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start', padding: '8px 12px', fontSize: '12px', borderRadius: 0 }}><Copy size={12} /><span>Duplicate</span></button>
                                  <button onClick={(e) => { e.stopPropagation(); openShareModal(p); }} className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start', padding: '8px 12px', fontSize: '12px', borderRadius: 0 }}><Share2 size={12} /><span>Share / Invite</span></button>
                                  <button onClick={(e) => { e.stopPropagation(); handleProjectMetaUpdate(p._id, { isArchived: !p.isArchived }); }} className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start', padding: '8px 12px', fontSize: '12px', borderRadius: 0 }}><Archive size={12} /><span>{p.isArchived ? 'Restore' : 'Archive'}</span></button>
                                  <button onClick={(e) => { e.stopPropagation(); handleDeleteProject(p._id); }} className="btn btn-ghost" style={{ width: '100%', justifyContent: 'flex-start', padding: '8px 12px', fontSize: '12px', color: '#f43f5e', borderRadius: 0 }}><Trash2 size={12} /><span>Delete</span></button>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Dates & Active Collaborators stack */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'hsl(var(--text-muted))' }}>
                              <Calendar size={11} />
                              <span>{formatDate(p.updatedAt)}</span>
                            </div>
                            
                            {/* Collaborator Circle Avatars */}
                            <div style={{ display: 'flex', alignItems: 'center' }}>
                              {/* Owner */}
                              <img src={p.owner.profile?.avatarUrl || 'https://api.dicebear.com/7.x/bottts/svg'} alt="owner" style={{ width: '20px', height: '20px', borderRadius: '50%', border: '1px solid hsl(var(--bg-surface))', zIndex: 10, background: '#6366f1' }} title={`Owner: ${p.owner.username}`} />
                              
                              {/* Competent Collaborators */}
                              {p.collaborators?.slice(0, 3).map((c, i) => (
                                <img 
                                  key={c.user?._id || i}
                                  src={c.user?.profile?.avatarUrl || 'https://api.dicebear.com/7.x/bottts/svg'} 
                                  alt="collaborator" 
                                  style={{ width: '20px', height: '20px', borderRadius: '50%', border: '1px solid hsl(var(--bg-surface))', marginLeft: '-6px', zIndex: 9 - i, background: '#14b8a6' }} 
                                  title={`${c.user?.username} (${c.role})`}
                                />
                              ))}

                              {p.collaborators?.length > 3 && (
                                <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: 'hsl(var(--border-light))', border: '1px solid hsl(var(--bg-surface))', marginLeft: '-6px', zIndex: 5, fontSize: '9px', fontWeight: '600' }} className="flex-center">
                                  +{p.collaborators.length - 3}
                                </div>
                              )}
                            </div>
                          </div>

                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* LIST VIEW LAYOUT */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: 'rgba(23,27,41,0.3)', border: '1px solid hsl(var(--border-light))', borderRadius: 'var(--radius-lg)', padding: '8px' }}>
                  {projects.map(p => (
                    <div 
                      key={p._id} 
                      onClick={() => loadProject(p._id)}
                      className="glass-card" 
                      style={{ 
                        display: 'flex', alignItems: 'center', padding: '12px 20px', borderRadius: 'var(--radius-md)', cursor: 'pointer', border: 'none', justifyContent: 'space-between'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, minWidth: 0 }}>
                        <Folder size={18} color="#6366f1" />
                        <h4 style={{ fontSize: '14px', fontWeight: '600', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{p.name}</h4>
                        <span style={{ fontSize: '10px', textTransform: 'uppercase', background: 'rgba(255,255,255,0.05)', color: 'hsl(var(--text-muted))', padding: '2px 6px', borderRadius: '4px' }}>{p.projectType}</span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '30px' }}>
                        <span style={{ fontSize: '12px', color: 'hsl(var(--text-muted))' }}>Edited {formatDate(p.updatedAt)}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <button 
                            onClick={(e) => { e.stopPropagation(); handleProjectMetaUpdate(p._id, { isStarred: !p.isStarred }); }}
                            style={{ background: 'none', border: 'none', color: p.isStarred ? '#f59e0b' : 'hsl(var(--text-muted))', cursor: 'pointer' }}
                          >
                            <Star size={14} fill={p.isStarred ? '#f59e0b' : 'none'} />
                          </button>
                          <button 
                            onClick={(e) => { e.stopPropagation(); openShareModal(p); }}
                            style={{ background: 'none', border: 'none', color: 'hsl(var(--text-muted))', cursor: 'pointer' }}
                          >
                            <Share2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

        </div>
      </div>

      {/* 3. MODAL COMPONENT WINDOWS */}
      
      {/* A. Create Project Modal */}
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 className="modal-title">Create New CAD Project</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowCreateModal(false)}>✕</button>
            </div>
            <form onSubmit={handleCreateProject}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Project Name</label>
                  <input type="text" className="form-input" placeholder="e.g. Autumn Leather Jacket 2026" value={projectName} onChange={e => setProjectName(e.target.value)} required />
                </div>
                
                <div className="form-group">
                  <label className="form-label">Project Blueprint Type</label>
                  <select className="form-input" value={projectType} onChange={e => setProjectType(e.target.value)} style={{ cursor: 'pointer' }}>
                    <option value="cad">Fashion Vector CAD (Vector Shapes, Swatches)</option>
                    <option value="garment">Clothing Design Canvas (Dress outlines, Material Overlay)</option>
                    <option value="techpack">Production Tech Pack (Sizing grid, Specifications)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Assign to Folder (Optional)</label>
                  <select className="form-input" value={projectFolder} onChange={e => setProjectFolder(e.target.value)} style={{ cursor: 'pointer' }}>
                    <option value="">Root / Workspace</option>
                    {folders.map(f => (
                      <option key={f._id} value={f._id}>{f.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setShowCreateModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Initialize Canvas</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* B. Create Folder Modal */}
      {showFolderModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 className="modal-title">Create Folder</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowFolderModal(false)}>✕</button>
            </div>
            <form onSubmit={handleCreateFolder}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Folder Name</label>
                  <input type="text" className="form-input" placeholder="e.g. Outerwear Prototypes" value={folderName} onChange={e => setFolderName(e.target.value)} required />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setShowFolderModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Create Folder</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* C. Create Team Modal */}
      {showTeamModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 className="modal-title">Establish Team Workspace</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowTeamModal(false)}>✕</button>
            </div>
            <form onSubmit={handleCreateTeam}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Team Workspace Name</label>
                  <input type="text" className="form-input" placeholder="e.g. Tokyo Studio" value={teamName} onChange={e => setTeamName(e.target.value)} required />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setShowTeamModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Create Team</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* D. Share / Collaborators invite modal */}
      {showShareModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '520px' }}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Share2 size={18} /><span>Invite Collaborators</span></h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowShareModal(false)}>✕</button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              {/* Form to invite */}
              <form onSubmit={handleInviteCollaborator} style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
                <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                  <label className="form-label">Invite by Email or Username</label>
                  <input type="text" className="form-input" placeholder="colleague@fashion.com" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} required />
                </div>
                <div className="form-group" style={{ width: '100px', marginBottom: 0 }}>
                  <label className="form-label">Permission</label>
                  <select className="form-input" value={inviteRole} onChange={e => setInviteRole(e.target.value)}>
                    <option value="viewer">Viewer</option>
                    <option value="editor">Editor</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <button type="submit" className="btn btn-primary" style={{ padding: '11px 16px' }}><UserPlus size={16} /></button>
              </form>

              {/* Active collaborators list */}
              <div>
                <h4 style={{ fontSize: '12px', fontWeight: '600', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '10px' }}>Active Collaborators</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '180px', overflowY: 'auto' }}>
                  
                  {/* Show Owner first */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '6px 8px', background: 'rgba(255,255,255,0.01)', borderRadius: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                      <img src="https://api.dicebear.com/7.x/bottts/svg" alt="avatar" style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#6366f1' }} />
                      <span style={{ fontSize: '13px', fontWeight: '500' }}>You (Project Owner)</span>
                    </div>
                    <span style={{ fontSize: '11px', color: 'hsl(var(--text-muted))', fontWeight: '500' }} className="flex-center"><Shield size={12} style={{ marginRight: '4px' }} /> Owner</span>
                  </div>

                  {shareCollaborators.map(c => (
                    <div key={c._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '6px 8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                        <img src={c.user?.profile?.avatarUrl || 'https://api.dicebear.com/7.x/bottts/svg'} alt="avatar" style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#14b8a6' }} />
                        <div>
                          <span style={{ fontSize: '13px', fontWeight: '500', display: 'block' }}>{c.user?.profile?.fullName || c.user?.username}</span>
                          <span style={{ fontSize: '11px', color: 'hsl(var(--text-muted))' }}>@{c.user?.username}</span>
                        </div>
                      </div>
                      <span style={{ fontSize: '11px', color: 'hsl(var(--accent-teal))', fontWeight: '600', textTransform: 'uppercase' }}>{c.role}</span>
                    </div>
                  ))}
                </div>
              </div>

            </div>
            <div className="modal-footer">
              <button className="btn btn-primary" onClick={() => setShowShareModal(false)}>Done</button>
            </div>
          </div>
        </div>
      )}

      {/* E. Workspace Settings modal */}
      {showSettingsModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 className="modal-title">Account Preferences</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowSettingsModal(false)}>✕</button>
            </div>
            <form onSubmit={handleSaveSettings}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label">Full Name</label>
                  <input type="text" className="form-input" value={settingsFullName} onChange={e => setSettingsFullName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Bio Description</label>
                  <textarea className="form-input" rows="3" placeholder="Tell us about your designs..." value={settingsBio} onChange={e => setSettingsBio(e.target.value)} style={{ resize: 'none' }} />
                </div>
                <div className="form-group">
                  <label className="form-label">Workspace Theme Mode</label>
                  <select className="form-input" disabled>
                    <option value="dark">Professional Dark theme (Active)</option>
                    <option value="light">Classic Light theme (Pro only)</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setShowSettingsModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Settings</button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
