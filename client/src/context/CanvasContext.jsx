import React, { createContext, useState, useEffect, useContext, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import confetti from 'canvas-confetti';

const CanvasContext = createContext(null);
const API_URL = 'http://localhost:5000/api/projects';

export function CanvasProvider({ children }) {
  const { token, user } = useAuth();
  
  // 1. Core Project & Canvas States
  const [projectId, setProjectId] = useState(null);
  const [projectMeta, setProjectMeta] = useState(null);
  const [pages, setPages] = useState([]);
  const [activePageId, setActivePageId] = useState(null);
  const [selectedLayerId, setSelectedLayerId] = useState(null);
  
  // Advanced Tools Support
  const [activeTool, setActiveTool] = useState('select'); 
  // Tools: 'select' | 'direct-select' | 'pen' | 'curve' | 'region' | 'seam' | 'measure' | 'annotation' | 'text' | 'comment'
  
  // 2. Transform & Snapping Settings
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [snapToGrid, setSnapToGrid] = useState(true);
  
  // 3. Undo/Redo queues
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  
  // 4. Advanced Fashion Industry Systems
  const [canvasMode, setCanvasMode] = useState('design'); // 'design' | 'techpack' | 'director'
  const [symmetryEnabled, setSymmetryEnabled] = useState(false);
  const [symmetryAxis, setSymmetryAxis] = useState(400); // Center X
  
  const [activeGradingSize, setActiveGradingSize] = useState('M'); // 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL'
  const [activeColorway, setActiveColorway] = useState('core'); // 'core' | 'neon' | 'pastel' | 'monochrome'
  
  // Tech Pack Tables states
  const [bomList, setBomList] = useState([]);
  const [measurementsTable, setMeasurementsTable] = useState([]);
  const [skuRegistry, setSkuRegistry] = useState([]);
  
  // 5. Multiplayer presence
  const [socket, setSocket] = useState(null);
  const [collaborators, setCollaborators] = useState([]);
  const [liveCursors, setLiveCursors] = useState({});
  const [comments, setComments] = useState([]);
  const [syncState, setSyncState] = useState('saved'); // 'saved' | 'saving' | 'offline' | 'error'
  const [historyList, setHistoryList] = useState([]);

  const socketRef = useRef(null);
  const pagesRef = useRef([]);
  const saveTimeoutRef = useRef(null);

  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  const disconnectSocket = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
      setSocket(null);
      setCollaborators([]);
      setLiveCursors({});
    }
  }, []);

  const connectSocket = useCallback((pId, currentUser) => {
    disconnectSocket();
    if (!pId || !currentUser) return;

    const newSocket = io('http://localhost:5000');
    socketRef.current = newSocket;
    setSocket(newSocket);

    newSocket.emit('join-project', { projectId: pId, user: currentUser });

    newSocket.on('presence-update', (users) => {
      const peers = users.filter(u => u.socketId !== newSocket.id);
      setCollaborators(peers);
    });

    newSocket.on('cursor-update', (data) => {
      setLiveCursors(prev => ({ ...prev, [data.socketId]: data }));
    });

    // Multiplayer synchronized ops
    newSocket.on('sync-ops', (payload) => {
      const { type, pageId, layer, layerId, pages: newPagesState, bomList: newBom, measurementsTable: newPom } = payload;
      
      if (newPagesState) {
        setPages(newPagesState);
        return;
      }
      if (newBom) setBomList(newBom);
      if (newPom) setMeasurementsTable(newPom);

      setPages(currentPages => {
        return currentPages.map(page => {
          if (page.id !== pageId) return page;

          let updatedLayers = [...page.layers];
          if (type === 'add') {
            if (!updatedLayers.some(l => l.id === layer.id)) updatedLayers.push(layer);
          } else if (type === 'update') {
            updatedLayers = updatedLayers.map(l => l.id === layer.id ? { ...l, ...layer } : l);
          } else if (type === 'delete') {
            updatedLayers = updatedLayers.filter(l => l.id !== layerId);
          }
          return { ...page, layers: updatedLayers };
        });
      });
    });

    newSocket.on('comment-notification', (comment) => {
      setComments(prev => {
        if (prev.some(c => c.id === comment.id)) {
          return prev.map(c => c.id === comment.id ? comment : c);
        }
        return [...prev, comment];
      });
    });

  }, [disconnectSocket]);

  // Load project details
  const loadProject = useCallback(async (pId) => {
    if (!token) return;
    setSyncState('saving');
    try {
      const res = await fetch(`${API_URL}/${pId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load project.');

      setProjectId(pId);
      setProjectMeta(data.project);
      
      if (data.fileState) {
        setPages(data.fileState.pages || []);
        setComments(data.fileState.comments || []);
        
        // Load Tech Pack structures
        const tp = data.fileState.techPack || {};
        setBomList(tp.bomList || []);
        setMeasurementsTable(tp.measurementsTable || []);
        setSkuRegistry(tp.skuRegistry || []);
        
        if (data.fileState.pages && data.fileState.pages.length > 0) {
          setActivePageId(data.fileState.pages[0].id);
        }
      }
      
      fetchVersions(pId);
      connectSocket(pId, user);
      setSyncState('saved');
    } catch (err) {
      console.error('[Load Project] Failed:', err);
      setSyncState('offline');
    }
  }, [token, connectSocket, user]);

  const fetchVersions = async (pId) => {
    try {
      const res = await fetch(`${API_URL}/${pId}/versions`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setHistoryList(data);
      }
    } catch (err) {
      console.error('[Versions] Fetch error:', err);
    }
  };

  // Debounced cloud save
  const saveStateToCloud = useCallback(async (currentPages, currentComments, tpData = {}) => {
    if (!projectId || !token) return;
    setSyncState('saving');
    
    const bodyPayload = {
      pages: currentPages,
      comments: currentComments,
      techPack: {
        bomList: tpData.bomList || bomList,
        measurementsTable: tpData.measurementsTable || measurementsTable,
        skuRegistry: tpData.skuRegistry || skuRegistry
      }
    };

    try {
      const res = await fetch(`${API_URL}/${projectId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(bodyPayload)
      });
      if (res.ok) {
        setSyncState('saved');
        localStorage.removeItem(`offline_cache_${projectId}`);
      } else {
        throw new Error('Save error');
      }
    } catch (err) {
      console.error('[Autosave] Offline cache generated:', err);
      setSyncState('offline');
      localStorage.setItem(`offline_cache_${projectId}`, JSON.stringify({
        ...bodyPayload,
        timestamp: Date.now()
      }));
    }
  }, [projectId, token, bomList, measurementsTable, skuRegistry]);

  const queueAutosave = useCallback((updatedPages, updatedComments, updatedTp) => {
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    setSyncState('saving');
    saveTimeoutRef.current = setTimeout(() => {
      saveStateToCloud(updatedPages, updatedComments || comments, updatedTp || {});
    }, 3000);
  }, [saveStateToCloud, comments]);

  const pushToHistory = useCallback((currentPages) => {
    setUndoStack(prev => [...prev, JSON.parse(JSON.stringify(currentPages))]);
    setRedoStack([]);
  }, []);

  const updatePagesAndSync = useCallback((newPages, syncPayload) => {
    setPages(newPages);
    queueAutosave(newPages);
    if (socketRef.current && syncPayload) {
      socketRef.current.emit('sync-ops', syncPayload);
    }
  }, [queueAutosave]);

  // Standard Layer Addition
  const addLayer = useCallback((layerType, customProps = {}) => {
    if (!activePageId) return;
    pushToHistory(pages);

    const newLayer = {
      id: `layer-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      type: layerType,
      name: `${layerType.toUpperCase()} ${pages.find(p => p.id === activePageId).layers.length + 1}`,
      x: 180 - pan.x + (Math.random() * 20 - 10),
      y: 180 - pan.y + (Math.random() * 20 - 10),
      width: 120, height: 120,
      fill: layerType === 'text' ? '#6366f1' : 'rgba(99, 102, 241, 0.15)',
      stroke: '#6366f1', strokeWidth: 2,
      opacity: 1, locked: false, visible: true,
      text: layerType === 'text' ? 'Double click text' : '',
      points: layerType === 'path' || layerType === 'garment' || layerType === 'seam' || layerType === 'measurement' ? [100,100, 250,100, 250,250, 100,250] : [],
      
      // Advanced presets
      seamType: 'none',
      stitchPattern: layerType === 'seam' ? 'dashed' : 'solid',
      regionId: '',
      isMirrored: false,
      mirrorPartnerId: '',
      manufacturingNotes: '',
      ...customProps
    };

    const newPages = pages.map(page => {
      if (page.id !== activePageId) return page;
      return { ...page, layers: [...page.layers, newLayer] };
    });

    updatePagesAndSync(newPages, {
      type: 'add',
      pageId: activePageId,
      layer: newLayer
    });
    setSelectedLayerId(newLayer.id);
  }, [pages, activePageId, pushToHistory, pan, updatePagesAndSync]);

  const updateLayer = useCallback((layerId, updates, shouldSaveHistory = true) => {
    if (!activePageId) return;
    if (shouldSaveHistory) pushToHistory(pages);

    let updatedLayer = null;
    const newPages = pages.map(page => {
      if (page.id !== activePageId) return page;
      const newLayers = page.layers.map(l => {
        if (l.id !== layerId) return l;
        updatedLayer = { ...l, ...updates };
        
        // Dynamic Symmetrical Mirror editing logic
        if (symmetryEnabled && l.isMirrored && l.mirrorPartnerId) {
          // If we modify a mirrored layer, automatically sync positions symmetrically
          setTimeout(() => {
            // Locate the mirror partner and update
            const partner = page.layers.find(p => p.id === l.mirrorPartnerId);
            if (partner) {
              const dx = l.x - partner.x;
              // Mirror transform coordinates
              const mirroredX = symmetryAxis * 2 - l.x - l.width;
              updateLayer(l.mirrorPartnerId, { x: mirroredX, y: l.y, width: l.width, height: l.height }, false);
            }
          }, 0);
        }

        return updatedLayer;
      });
      return { ...page, layers: newLayers };
    });

    updatePagesAndSync(newPages, {
      type: 'update',
      pageId: activePageId,
      layer: updatedLayer
    });
  }, [pages, activePageId, pushToHistory, updatePagesAndSync, symmetryEnabled, symmetryAxis]);

  const deleteLayer = useCallback((layerId) => {
    if (!activePageId || !layerId) return;
    pushToHistory(pages);

    const newPages = pages.map(page => {
      if (page.id !== activePageId) return page;
      return { ...page, layers: page.layers.filter(l => l.id !== layerId) };
    });

    updatePagesAndSync(newPages, {
      type: 'delete',
      pageId: activePageId,
      layerId
    });
    if (selectedLayerId === layerId) setSelectedLayerId(null);
  }, [pages, activePageId, pushToHistory, selectedLayerId, updatePagesAndSync]);

  // Size Grading Computation Engine (XS to XXL)
  const applySizeGrading = (size) => {
    if (!selectedLayerId || !activePageId) return;
    pushToHistory(pages);

    const gradingScaleMap = { XS: 0.85, S: 0.92, M: 1.00, L: 1.08, XL: 1.15, XXL: 1.25 };
    const scaleRatio = gradingScaleMap[size] / gradingScaleMap[activeGradingSize];
    setActiveGradingSize(size);

    const selected = pages.find(p => p.id === activePageId).layers.find(l => l.id === selectedLayerId);
    if (selected) {
      const newWidth = Math.round(selected.width * scaleRatio);
      const newHeight = Math.round(selected.height * scaleRatio);
      
      let newPoints = [];
      if (selected.points && selected.points.length > 0) {
        newPoints = selected.points.map((p, i) => {
          const origin = i % 2 === 0 ? selected.x : selected.y;
          return Math.round(origin + (p - origin) * scaleRatio);
        });
      }

      updateLayer(selectedLayerId, {
        width: newWidth,
        height: newHeight,
        points: newPoints
      });
    }
  };

  // Colorways System Swaps
  const applyColorway = (colorwayName) => {
    setActiveColorway(colorwayName);
    
    // Predetermined industry color palettes
    const paletteMap = {
      core: { front: 'rgba(99, 102, 241, 0.12)', left: 'rgba(99, 102, 241, 0.08)', stroke: '#6366f1' },
      neon: { front: 'rgba(20, 184, 166, 0.15)', left: 'rgba(236, 72, 153, 0.15)', stroke: '#14b8a6' },
      pastel: { front: 'rgba(253, 164, 175, 0.15)', left: 'rgba(254, 215, 170, 0.15)', stroke: '#fda4af' },
      monochrome: { front: 'rgba(255, 255, 255, 0.05)', left: 'rgba(255, 255, 255, 0.02)', stroke: '#cccccc' }
    };

    const palette = paletteMap[colorwayName] || paletteMap.core;
    pushToHistory(pages);

    const newPages = pages.map(page => {
      if (page.id !== activePageId) return page;
      
      const updatedLayers = page.layers.map(l => {
        if (l.regionId === 'front-panel') {
          return { ...l, fill: palette.front, stroke: palette.stroke };
        }
        if (l.regionId && l.regionId.includes('sleeve')) {
          return { ...l, fill: palette.left, stroke: palette.stroke };
        }
        return l;
      });

      return { ...page, layers: updatedLayers };
    });

    updatePagesAndSync(newPages, { pages: newPages });
  };

  // 6. Tech Pack Tabular BOM & Measurement CRUD Spreadsheets
  const updateBomItem = (bomId, updates) => {
    const updatedBom = bomList.map(item => item.id === bomId ? { ...item, ...updates } : item);
    setBomList(updatedBom);
    queueAutosave(pages, comments, { bomList: updatedBom });
    if (socketRef.current) socketRef.current.emit('sync-ops', { bomList: updatedBom });
  };

  const addBomItem = (category) => {
    const newItem = {
      id: `bom-item-${Date.now()}`,
      category: category || 'fabric',
      itemName: 'New Trim / Thread specifications',
      supplier: 'Primary Supplier',
      consumption: '1.0 unit',
      unitCost: 0,
      colorway: 'Default'
    };
    const updatedBom = [...bomList, newItem];
    setBomList(updatedBom);
    queueAutosave(pages, comments, { bomList: updatedBom });
    if (socketRef.current) socketRef.current.emit('sync-ops', { bomList: updatedBom });
  };

  const deleteBomItem = (bomId) => {
    const updatedBom = bomList.filter(item => item.id !== bomId);
    setBomList(updatedBom);
    queueAutosave(pages, comments, { bomList: updatedBom });
    if (socketRef.current) socketRef.current.emit('sync-ops', { bomList: updatedBom });
  };

  const updateMeasurementRow = (rowId, updates) => {
    const updatedPom = measurementsTable.map(row => row.id === rowId ? { ...row, ...updates } : row);
    setMeasurementsTable(updatedPom);
    queueAutosave(pages, comments, { measurementsTable: updatedPom });
    if (socketRef.current) socketRef.current.emit('sync-ops', { measurementsTable: updatedPom });
  };

  const addMeasurementRow = () => {
    const newRow = {
      id: `pom-row-${Date.now()}`,
      pom: 'New Point of Measurement detail',
      tolerance: '+/- 1/4"',
      sizeXS: 0, sizeS: 0, sizeM: 0, sizeL: 0, sizeXL: 0, sizeXXL: 0
    };
    const updatedPom = [...measurementsTable, newRow];
    setMeasurementsTable(updatedPom);
    queueAutosave(pages, comments, { measurementsTable: updatedPom });
    if (socketRef.current) socketRef.current.emit('sync-ops', { measurementsTable: updatedPom });
  };

  const deleteMeasurementRow = (rowId) => {
    const updatedPom = measurementsTable.filter(row => row.id !== rowId);
    setMeasurementsTable(updatedPom);
    queueAutosave(pages, comments, { measurementsTable: updatedPom });
    if (socketRef.current) socketRef.current.emit('sync-ops', { measurementsTable: updatedPom });
  };

  // 7. OpenAI Generative Design Pipeline Integrations (Simulated dispatchers)
  const aiGenerateGarment = async (promptText) => {
    if (!projectId || !token) return;
    setSyncState('saving');
    
    try {
      const res = await fetch(`${API_URL}/${projectId}/ai-generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ prompt: promptText })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      // Load generated pages and tables
      setPages(data.fileState.pages);
      setBomList(data.fileState.techPack?.bomList || []);
      setMeasurementsTable(data.fileState.techPack?.measurementsTable || []);
      setSkuRegistry(data.fileState.techPack?.skuRegistry || []);
      
      if (data.fileState.pages.length > 0) {
        setActivePageId(data.fileState.pages[data.fileState.pages.length - 1].id);
      }

      setSyncState('saved');
      confetti({ particleCount: 150, spread: 80 });

      // Notify others via Websockets
      if (socketRef.current) {
        socketRef.current.emit('sync-ops', {
          pages: data.fileState.pages,
          bomList: data.fileState.techPack?.bomList,
          measurementsTable: data.fileState.techPack?.measurementsTable
        });
      }

    } catch (err) {
      console.error('[AI CAD Generation] Error:', err);
      alert('AI Generation pipeline failed: ' + err.message);
      setSyncState('offline');
    }
  };

  const aiModifyGarment = async (promptText, layerId) => {
    if (!projectId || !token) return;
    setSyncState('saving');
    
    try {
      const res = await fetch(`${API_URL}/${projectId}/ai-modify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ prompt: promptText, selectedLayerId: layerId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setPages(data.fileState.pages);
      setSyncState('saved');
      confetti({ particleCount: 100, spread: 60 });

      if (socketRef.current) {
        socketRef.current.emit('sync-ops', { pages: data.fileState.pages });
      }
    } catch (err) {
      console.error('[AI CAD Modifier] Error:', err);
      alert('AI Modification pipeline failed: ' + err.message);
      setSyncState('offline');
    }
  };

  // Undo/Redo/Comments (preserved)
  const undo = useCallback(() => {
    if (undoStack.length === 0) return;
    const previousState = undoStack[undoStack.length - 1];
    setUndoStack(prev => prev.slice(0, -1));
    setRedoStack(prev => [...prev, JSON.parse(JSON.stringify(pages))]);
    setPages(previousState);
    queueAutosave(previousState);
    if (socketRef.current) socketRef.current.emit('sync-ops', { pages: previousState });
  }, [undoStack, pages, queueAutosave]);

  const redo = useCallback(() => {
    if (redoStack.length === 0) return;
    const nextState = redoStack[redoStack.length - 1];
    setRedoStack(prev => prev.slice(0, -1));
    setUndoStack(prev => [...prev, JSON.parse(JSON.stringify(pages))]);
    setPages(nextState);
    queueAutosave(nextState);
    if (socketRef.current) socketRef.current.emit('sync-ops', { pages: nextState });
  }, [redoStack, pages, queueAutosave]);

  const createSnapshot = async (name, description) => {
    if (!projectId || !token) return;
    try {
      const res = await fetch(`${API_URL}/${projectId}/versions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ name, description })
      });
      const data = await res.json();
      if (res.ok) {
        fetchVersions(projectId);
        return data.version;
      } else {
        throw new Error(data.error);
      }
    } catch (err) {
      console.error('[Snapshot] Failed:', err);
      alert('Failed: ' + err.message);
    }
  };

  const restoreVersion = async (versionId) => {
    if (!projectId || !token) return;
    setSyncState('saving');
    try {
      const res = await fetch(`${API_URL}/${projectId}/versions/${versionId}/restore`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setPages(data.fileState.pages);
        if (data.fileState.pages.length > 0) setActivePageId(data.fileState.pages[0].id);
        setSyncState('saved');
        fetchVersions(projectId);
        if (socketRef.current) socketRef.current.emit('sync-ops', { pages: data.fileState.pages });
        confetti({ particleCount: 150, spread: 80 });
      }
    } catch (err) {
      console.error('[Restore Version] Error:', err);
    }
  };

  const addComment = useCallback((text, x, y) => {
    if (!projectId || !token || !user) return;
    const newComment = {
      id: `comment-${Date.now()}`,
      author: user.id,
      authorName: user.profile?.fullName || user.username,
      text, x, y, resolved: false, timestamp: new Date(), replies: []
    };
    const updatedComments = [...comments, newComment];
    setComments(updatedComments);
    queueAutosave(pages, updatedComments);
    if (socketRef.current) socketRef.current.emit('new-comment', newComment);
  }, [projectId, token, user, comments, pages, queueAutosave]);

  const replyToComment = useCallback((commentId, replyText) => {
    if (!user) return;
    const reply = { authorName: user.profile?.fullName || user.username, text: replyText, timestamp: new Date() };
    const updatedComments = comments.map(c => c.id === commentId ? { ...c, replies: [...c.replies, reply] } : c);
    setComments(updatedComments);
    queueAutosave(pages, updatedComments);
    const updatedComment = updatedComments.find(c => c.id === commentId);
    if (socketRef.current && updatedComment) socketRef.current.emit('new-comment', updatedComment);
  }, [user, comments, pages, queueAutosave]);

  const resolveComment = useCallback((commentId) => {
    const updatedComments = comments.map(c => c.id === commentId ? { ...c, resolved: true } : c);
    setComments(updatedComments);
    queueAutosave(pages, updatedComments);
    const updatedComment = updatedComments.find(c => c.id === commentId);
    if (socketRef.current && updatedComment) socketRef.current.emit('new-comment', updatedComment);
  }, [comments, pages, queueAutosave]);

  const broadcastCursor = useCallback((coords) => {
    if (socketRef.current && projectId) socketRef.current.emit('cursor-move', coords);
  }, [projectId]);

  const triggerManualSave = async () => {
    await saveStateToCloud(pages, comments);
    confetti({ particleCount: 50, spread: 60 });
  };

  return (
    <CanvasContext.Provider value={{
      projectId, projectMeta, pages, activePageId, selectedLayerId, activeTool, zoom, pan,
      collaborators, liveCursors, comments, syncState, historyList,
      
      // Advanced systems
      canvasMode, symmetryEnabled, symmetryAxis, activeGradingSize, activeColorway,
      bomList, measurementsTable, skuRegistry, snapToGrid,
      
      setProjectId, setPages, setActivePageId, setSelectedLayerId, setActiveTool, setZoom, setPan,
      setCanvasMode, setSymmetryEnabled, setSymmetryAxis, setSnapToGrid,
      
      loadProject, addLayer, updateLayer, deleteLayer,
      undo, redo, undoAvailable: undoStack.length > 0, redoAvailable: redoStack.length > 0,
      createSnapshot, restoreVersion, addComment, replyToComment, resolveComment,
      broadcastCursor, triggerManualSave, disconnectSocket,
      
      // Sizing & Grading
      applySizeGrading, applyColorway,
      
      // Tech Pack spreadsheet utilities
      updateBomItem, addBomItem, deleteBomItem,
      updateMeasurementRow, addMeasurementRow, deleteMeasurementRow,
      
      // OpenAI pipelines
      aiGenerateGarment, aiModifyGarment
    }}>
      {children}
    </CanvasContext.Provider>
  );
}

export function useCanvas() {
  return useContext(CanvasContext);
}
