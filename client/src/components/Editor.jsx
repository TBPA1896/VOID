import React, { useState, useEffect, useRef } from 'react';
import { useCanvas } from '../context/CanvasContext';
import { useAuth } from '../context/AuthContext';
import { 
  ArrowLeft, MousePointer, Square, Circle, PenTool, Type, 
  MessageSquare, Share2, Save, Download, Plus, Trash2, 
  Eye, EyeOff, Lock, Unlock, Settings, Sparkles, ChevronRight, 
  Clock, GitCommit, CornerDownRight, AlignLeft, AlignCenter, 
  AlignRight, Send, Check, Table, Compass, Sliders, Palette, 
  Scissors, Maximize2, ShieldAlert, FileSpreadsheet, RefreshCw,
  Pencil, Brush, Eraser, Combine
} from 'lucide-react';
import confetti from 'canvas-confetti';


export default function Editor() {
  const { user } = useAuth();
  const {
    projectId, projectMeta, pages, activePageId, selectedLayerId, activeTool, zoom, pan, 
    collaborators, liveCursors, comments, syncState, historyList,
    
    // Advanced systems
    canvasMode, symmetryEnabled, symmetryAxis, activeGradingSize, activeColorway,
    bomList, measurementsTable, skuRegistry, snapToGrid,
    
    setProjectId, setPages, setActivePageId, setSelectedLayerId, setActiveTool, setZoom, setPan,
    setCanvasMode, setSymmetryEnabled, setSymmetryAxis, setSnapToGrid,
    
    loadProject, addLayer, updateLayer, deleteLayer,
    undo, redo, undoAvailable, redoAvailable,
    createSnapshot, restoreVersion, addComment, replyToComment, resolveComment,
    broadcastCursor, triggerManualSave, disconnectSocket,
    
    // Sizing & Grading
    applySizeGrading, applyColorway,
    
    // Tech Pack utilities
    updateBomItem, addBomItem, deleteBomItem,
    updateMeasurementRow, addMeasurementRow, deleteMeasurementRow,
    
    // OpenAI Pipelines
    aiGenerateGarment, aiModifyGarment
  } = useCanvas();

  // Selection Transform States
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isResizing, setIsResizing] = useState(false);
  
  // Custom Path Bézier points being drawn
  const [customPoints, setCustomPoints] = useState([]);

  // Version Snapshot states
  const [showSnapshotModal, setShowSnapshotModal] = useState(false);
  const [snapshotName, setSnapshotName] = useState('');
  const [snapshotDesc, setSnapshotDesc] = useState('');

  // Comment UI state
  const [selectedCommentId, setSelectedCommentId] = useState(null);
  const [commentReplyText, setCommentReplyText] = useState('');
  const [newCommentVal, setNewCommentVal] = useState('');
  const [commentCoords, setCommentCoords] = useState(null);

  // AI Prompt simulator
  const [aiPromptText, setAiPromptText] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);

  // Center Void Intelligence panel tabs
  const [voidActiveTab, setVoidActiveTab] = useState('region'); // 'region' | 'ai' | 'techpack' | 'director'

  // Director Presentation settings
  const [directorRotation, setDirectorRotation] = useState(0); // degrees
  const [directorLighting, setDirectorLighting] = useState('studio'); // 'studio' | 'cinematic' | 'neon'

  // Interactive Onboarding States
  const [showOnboarding, setShowOnboarding] = useState(true); // Launch automatically to help user
  const [onboardingTab, setOnboardingTab] = useState('sketching'); // 'sketching' | 'ai' | 'techpack' | 'director'

  // Advanced Figma-grade Vector Canvas States
  const [selectedLayerIds, setSelectedLayerIds] = useState([]); // Support multi-selection
  const [selectionBox, setSelectionBox] = useState(null); // { startX, startY, currentX, currentY } for drag box
  const [snapGuides, setSnapGuides] = useState([]); // Active magenta snap lines to render
  const [nodeEditingLayerId, setNodeEditingLayerId] = useState(null); // Path layer being edited at anchor level
  const [selectedNodeIndex, setSelectedNodeIndex] = useState(null); // Selected path anchor point index
  const [isSpacePressed, setIsSpacePressed] = useState(false); // Spacebar panning state
  const [isPanDragging, setIsPanDragging] = useState(false); // Mouse pan dragging state
  const [panStart, setPanStart] = useState({ x: 0, y: 0 }); // Initial pan coordinates
  const [resizeAnchor, setResizeAnchor] = useState(null); // 'nw'|'ne'|'se'|'sw'|'n'|'e'|'s'|'w'
  
  // High-precision mouse tracking coords
  const [mouseCoords, setMouseCoords] = useState({ x: 960, y: 540 });
  
  // Refs
  const canvasRef = useRef(null);

  // Active page shortcut
  const activePage = pages.find(p => p.id === activePageId);
  const selectedLayer = activePage?.layers.find(l => l.id === selectedLayerId);

  // Keyboard Shortcuts Engine (Figma style)
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ignore key events when inside inputs or textareas
      if (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA') {
        return;
      }
      
      const key = e.key.toLowerCase();
      if (e.key === ' ') {
        e.preventDefault();
        setIsSpacePressed(true);
      } else if (key === 'v') {
        setActiveTool('select');
        setNodeEditingLayerId(null);
      } else if (key === 'p') {
        setActiveTool('pen');
        setNodeEditingLayerId(null);
      } else if (key === 'a') {
        setActiveTool('node');
        if (selectedLayerId) setNodeEditingLayerId(selectedLayerId);
      } else if (key === 'r') {
        setActiveTool('rect');
      } else if (key === 'o') {
        setActiveTool('circle');
      } else if (key === 't') {
        setActiveTool('text');
      } else if (key === 'h') {
        setIsSpacePressed(true);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedLayerId) {
          deleteLayer(selectedLayerId);
        } else if (selectedLayerIds.length > 0) {
          selectedLayerIds.forEach(id => deleteLayer(id));
          setSelectedLayerIds([]);
        }
      } else if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault();
        redo();
      }
    };

    const handleKeyUp = (e) => {
      if (e.key === ' ') {
        setIsSpacePressed(false);
        setIsPanDragging(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [selectedLayerId, selectedLayerIds, undo, redo, deleteLayer]);

  // Infinite zoom & scroll with mouse wheel (Figma style zoom-to-cursor)
  const handleWheel = (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      
      const zoomFactor = 1.1;
      let newZoom = zoom;
      if (e.deltaY < 0) {
        newZoom = Math.min(4, zoom * zoomFactor);
      } else {
        newZoom = Math.max(0.15, zoom / zoomFactor);
      }

      if (canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const canvasX = (mouseX - pan.x) / zoom;
        const canvasY = (mouseY - pan.y) / zoom;

        const newPanX = mouseX - canvasX * newZoom;
        const newPanY = mouseY - canvasY * newZoom;

        setZoom(newZoom);
        setPan({ x: newPanX, y: newPanY });
      }
    } else {
      setPan(prev => ({
        x: prev.x - e.deltaX,
        y: prev.y - e.deltaY
      }));
    }
  };

  // High-precision snapping coordinate calculation
  const getCanvasCoords = (e) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    const rawX = e.clientX - rect.left;
    const rawY = e.clientY - rect.top;
    
    // Pixel-perfect center-relative translation and zoom calculations
    let canvasX = 960 + (rawX - rect.width / 2 - pan.x) / zoom;
    let canvasY = 540 + (rawY - rect.height / 2 - pan.y) / zoom;

    // Snapping logic: Snap to nearest 10px grid increments
    if (snapToGrid) {
      canvasX = Math.round(canvasX / 10) * 10;
      canvasY = Math.round(canvasY / 10) * 10;
    } else {
      canvasX = Math.round(canvasX);
      canvasY = Math.round(canvasY);
    }

    return { x: canvasX, y: canvasY };
  };

  // 8-Way Resize handle selection
  const handleResizeAnchorMouseDown = (e, layer, anchor) => {
    e.stopPropagation();
    setIsResizing(true);
    setResizeAnchor(anchor);
    setSelectedLayerId(layer.id);
  };

  // Drag select / shape creations mouse down
  const handleMouseDown = (e) => {
    if (!canvasRef.current || !activePageId) return;

    // A. Spacebar or Hand panning drag
    if (isSpacePressed || activeTool === 'hand') {
      setIsPanDragging(true);
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
      return;
    }

    const coords = getCanvasCoords(e);

    // Freehand drawing initialization (Pencil / Brush / Eraser dragging)
    if (activeTool === 'pencil' || activeTool === 'brush' || activeTool === 'eraser') {
      setIsDragging(true);
      setCustomPoints([coords.x, coords.y]);
      setDragOffset({ x: 0, y: 0 });
      return;
    }

    // B. Direct Node selection inside Node isolation Mode
    if (activeTool === 'node' && nodeEditingLayerId) {
      const page = pages.find(p => p.id === activePageId);
      const layer = page?.layers.find(l => l.id === nodeEditingLayerId);
      if (layer && layer.points) {
        const clickRadius = 8;
        let foundIdx = -1;
        for (let i = 0; i < layer.points.length; i += 2) {
          const ptX = layer.points[i];
          const ptY = layer.points[i+1];
          const dist = Math.sqrt(Math.pow(ptX - coords.x, 2) + Math.pow(ptY - coords.y, 2));
          if (dist < clickRadius) {
            foundIdx = i;
            break;
          }
        }
        if (foundIdx !== -1) {
          setSelectedNodeIndex(foundIdx);
          setIsDragging(true); // Drag this node point
          setDragOffset({ x: coords.x - layer.points[foundIdx], y: coords.y - layer.points[foundIdx+1] });
          return;
        }
      }
    }

    // C. Normal selection click
    const layers = activePage?.layers || [];
    const clickedLayer = [...layers].reverse().find(l => {
      return (
        coords.x >= l.x && 
        coords.x <= l.x + l.width && 
        coords.y >= l.y && 
        coords.y <= l.y + l.height && 
        l.visible
      );
    });

    if (clickedLayer) {
      if (e.shiftKey) {
        setSelectedLayerIds(prev => {
          if (prev.includes(clickedLayer.id)) {
            return prev.filter(id => id !== clickedLayer.id);
          }
          return [...prev, clickedLayer.id];
        });
      } else {
        setSelectedLayerId(clickedLayer.id);
        setSelectedLayerIds([clickedLayer.id]);
        
        // Enter Direct Selection Node isolation on double-click
        if (e.detail === 2 && (clickedLayer.type === 'garment' || clickedLayer.type === 'seam' || clickedLayer.type === 'path')) {
          setNodeEditingLayerId(clickedLayer.id);
          setActiveTool('node');
        }
      }

      setIsDragging(true);
      setDragOffset({ x: coords.x - clickedLayer.x, y: coords.y - clickedLayer.y });
      setSelectedCommentId(null);
      setCommentCoords(null);
    } else {
      // Background click: start selection drag box
      setSelectedLayerId(null);
      setSelectedLayerIds([]);
      setNodeEditingLayerId(null);
      setSelectedNodeIndex(null);
      setSelectedCommentId(null);
      setCommentCoords(null);

      if (activeTool === 'select') {
        setSelectionBox({
          startX: coords.x,
          startY: coords.y,
          currentX: coords.x,
          currentY: coords.y
        });
      }
    }
  };

  const handleMouseMove = (e) => {
    const coords = getCanvasCoords(e);
    setMouseCoords(coords);

    // Dynamic operational state tracking for real-time multiplayer badging
    let activity = 'idle';
    if (isPanDragging) activity = 'panning';
    else if (selectionBox) activity = 'selecting';
    else if (activeTool === 'node' && isDragging) activity = 'editing nodes';
    else if (isResizing && selectedLayer) activity = `resizing ${selectedLayer.name}`;
    else if (isDragging && selectedLayer) activity = `dragging ${selectedLayer.name}`;
    else if (isDragging && activeTool === 'pencil') activity = 'drawing pencil line';
    else if (isDragging && activeTool === 'brush') activity = 'drawing brush stroke';
    else if (activeTool === 'pen' && customPoints.length > 0) activity = 'drawing bezier path';

    broadcastCursor({ ...coords, activity });

    // A. Hand spacebar panning
    if (isPanDragging) {
      setPan({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y
      });
      return;
    }

    // Freehand drawing accumulation (Pencil & Brush tools)
    if (isDragging && (activeTool === 'pencil' || activeTool === 'brush')) {
      const lastX = customPoints[customPoints.length - 2];
      const lastY = customPoints[customPoints.length - 1];
      const dist = Math.sqrt(Math.pow(coords.x - lastX, 2) + Math.pow(coords.y - lastY, 2));
      if (dist > 3) {
        setCustomPoints(prev => [...prev, coords.x, coords.y]);
      }
      return;
    }

    // Eraser path clipping & element deletion
    if (isDragging && activeTool === 'eraser') {
      const visibleLayers = activePage?.layers.filter(l => l.visible && !l.locked) || [];
      const hit = visibleLayers.find(l => {
        return (
          coords.x >= l.x - 10 && 
          coords.x <= l.x + l.width + 10 && 
          coords.y >= l.y - 10 && 
          coords.y <= l.y + l.height + 10
        );
      });
      if (hit) {
        deleteLayer(hit.id);
      }
      return;
    }

    // B. Selection drag box
    if (selectionBox) {
      setSelectionBox(prev => ({
        ...prev,
        currentX: coords.x,
        currentY: coords.y
      }));
      return;
    }

    // C. Node editing dragging (move anchor points inside isolated path)
    if (activeTool === 'node' && nodeEditingLayerId && selectedNodeIndex !== null && isDragging) {
      const page = pages.find(p => p.id === activePageId);
      const layer = page?.layers.find(l => l.id === nodeEditingLayerId);
      if (layer && layer.points) {
        const newPoints = [...layer.points];
        newPoints[selectedNodeIndex] = coords.x - dragOffset.x;
        newPoints[selectedNodeIndex+1] = coords.y - dragOffset.y;
        
        updateLayer(nodeEditingLayerId, { points: newPoints }, false);
      }
      return;
    }

    // D. 8-way resize transformer
    if (isResizing && selectedLayer && !selectedLayer.locked) {
      let newWidth = selectedLayer.width;
      let newHeight = selectedLayer.height;
      let newX = selectedLayer.x;
      let newY = selectedLayer.y;

      if (resizeAnchor === 'se') {
        newWidth = Math.max(10, coords.x - selectedLayer.x);
        newHeight = Math.max(10, coords.y - selectedLayer.y);
      } else if (resizeAnchor === 'e') {
        newWidth = Math.max(10, coords.x - selectedLayer.x);
      } else if (resizeAnchor === 's') {
        newHeight = Math.max(10, coords.y - selectedLayer.y);
      } else if (resizeAnchor === 'w') {
        const rightEdge = selectedLayer.x + selectedLayer.width;
        newX = Math.min(rightEdge - 10, coords.x);
        newWidth = rightEdge - newX;
      } else if (resizeAnchor === 'n') {
        const bottomEdge = selectedLayer.y + selectedLayer.height;
        newY = Math.min(bottomEdge - 10, coords.y);
        newHeight = bottomEdge - newY;
      } else if (resizeAnchor === 'nw') {
        const rightEdge = selectedLayer.x + selectedLayer.width;
        const bottomEdge = selectedLayer.y + selectedLayer.height;
        newX = Math.min(rightEdge - 10, coords.x);
        newY = Math.min(bottomEdge - 10, coords.y);
        newWidth = rightEdge - newX;
        newHeight = bottomEdge - newY;
      } else if (resizeAnchor === 'ne') {
        const bottomEdge = selectedLayer.y + selectedLayer.height;
        newY = Math.min(bottomEdge - 10, coords.y);
        newWidth = Math.max(10, coords.x - selectedLayer.x);
        newHeight = bottomEdge - newY;
      } else if (resizeAnchor === 'sw') {
        const rightEdge = selectedLayer.x + selectedLayer.width;
        newX = Math.min(rightEdge - 10, coords.x);
        newWidth = rightEdge - newX;
        newHeight = Math.max(10, coords.y - selectedLayer.y);
      }

      if (e.shiftKey) {
        const aspect = selectedLayer.width / selectedLayer.height;
        newHeight = newWidth / aspect;
      }

      updateLayer(selectedLayer.id, {
        x: newX,
        y: newY,
        width: newWidth,
        height: newHeight
      }, false);
      return;
    }

    // E. Move / drag layers (includes Smart Snapping guides calculation)
    if (isDragging && selectedLayer && !selectedLayer.locked) {
      let newX = coords.x - dragOffset.x;
      let newY = coords.y - dragOffset.y;

      const snapThreshold = 6;
      let activeGuides = [];
      const visibleLayers = activePage?.layers.filter(l => l.id !== selectedLayer.id && l.visible) || [];

      if (snapToGrid) {
        for (const target of visibleLayers) {
          // Snap horizontal edge
          if (Math.abs(newX - target.x) < snapThreshold) {
            newX = target.x;
            activeGuides.push({ type: 'v', x: target.x });
          } else if (Math.abs((newX + selectedLayer.width) - (target.x + target.width)) < snapThreshold) {
            newX = target.x + target.width - selectedLayer.width;
            activeGuides.push({ type: 'v', x: target.x + target.width });
          }

          // Snap vertical edge
          if (Math.abs(newY - target.y) < snapThreshold) {
            newY = target.y;
            activeGuides.push({ type: 'h', y: target.y });
          } else if (Math.abs((newY + selectedLayer.height) - (target.y + target.height)) < snapThreshold) {
            newY = target.y + target.height - selectedLayer.height;
            activeGuides.push({ type: 'h', y: target.y + target.height });
          }

          // Snap centers
          const sourceCenterX = newX + selectedLayer.width / 2;
          const targetCenterX = target.x + target.width / 2;
          if (Math.abs(sourceCenterX - targetCenterX) < snapThreshold) {
            newX = targetCenterX - selectedLayer.width / 2;
            activeGuides.push({ type: 'v', x: targetCenterX });
          }

          const sourceCenterY = newY + selectedLayer.height / 2;
          const targetCenterY = target.y + target.height / 2;
          if (Math.abs(sourceCenterY - targetCenterY) < snapThreshold) {
            newY = targetCenterY - selectedLayer.height / 2;
            activeGuides.push({ type: 'h', y: targetCenterY });
          }
        }
      }

      setSnapGuides(activeGuides);

      // Multi-object selections movement
      if (selectedLayerIds.length > 1) {
        const dx = newX - selectedLayer.x;
        const dy = newY - selectedLayer.y;
        selectedLayerIds.forEach(id => {
          const l = activePage?.layers.find(lyr => lyr.id === id);
          if (l && l.id !== selectedLayer.id && !l.locked) {
            updateLayer(l.id, { x: l.x + dx, y: l.y + dy }, false);
          }
        });
      }

      updateLayer(selectedLayer.id, { x: newX, y: newY }, false); 

      // Mirrored coordinates replication
      if (symmetryEnabled && selectedLayer.isMirrored && selectedLayer.mirrorPartnerId) {
        const mirroredX = symmetryAxis * 2 - newX - selectedLayer.width;
        updateLayer(selectedLayer.mirrorPartnerId, { x: mirroredX, y: newY }, false);
      }
    }
  };

  const handleMouseUp = () => {
    setIsPanDragging(false);

    // Freehand drawing completion (Pencil / Brush)
    if (isDragging && (activeTool === 'pencil' || activeTool === 'brush')) {
      setIsDragging(false);
      if (customPoints.length >= 4 && activePageId) {
        const minX = Math.min(...customPoints.filter((_, i) => i % 2 === 0));
        const maxX = Math.max(...customPoints.filter((_, i) => i % 2 === 0));
        const minY = Math.min(...customPoints.filter((_, i) => i % 2 === 1));
        const maxY = Math.max(...customPoints.filter((_, i) => i % 2 === 1));

        addLayer('path', {
          name: activeTool === 'brush' ? `Brush Stroke ${activePage?.layers.length + 1}` : `Pencil Line ${activePage?.layers.length + 1}`,
          x: minX,
          y: minY,
          width: Math.max(10, maxX - minX),
          height: Math.max(10, maxY - minY),
          points: customPoints,
          fill: 'none',
          stroke: activeTool === 'brush' ? '#f43f5e' : '#6366f1',
          strokeWidth: activeTool === 'brush' ? 6 : 2,
          stitchPattern: 'solid',
          isCurve: activeTool === 'brush' // Smooth brush lines as curves automatically!
        });
      }
      setCustomPoints([]);
      setActiveTool('select');
      return;
    }

    if (activeTool === 'eraser') {
      setIsDragging(false);
      return;
    }

    if (selectionBox) {
      const x1 = Math.min(selectionBox.startX, selectionBox.currentX);
      const x2 = Math.max(selectionBox.startX, selectionBox.currentX);
      const y1 = Math.min(selectionBox.startY, selectionBox.currentY);
      const y2 = Math.max(selectionBox.startY, selectionBox.currentY);
      const width = x2 - x1;
      const height = y2 - y1;

      if (width > 5 && height > 5) {
        const overlaps = activePage?.layers.filter(l => {
          return (
            l.x + l.width >= x1 &&
            l.x <= x2 &&
            l.y + l.height >= y1 &&
            l.y <= y2 &&
            l.visible
          );
        }).map(l => l.id) || [];
        
        setSelectedLayerIds(overlaps);
        if (overlaps.length > 0) {
          setSelectedLayerId(overlaps[0]);
        }
      }
      setSelectionBox(null);
    }

    if (isDragging || isResizing) {
      setIsDragging(false);
      setIsResizing(false);
      setSelectedNodeIndex(null);
      setSnapGuides([]);
      if (selectedLayer) updateLayer(selectedLayer.id, {}, true); // Commit to history
    }
  };

  const handleCanvasClick = (e) => {
    if (isDragging || isResizing || !canvasRef.current || !activePageId) return;

    const coords = getCanvasCoords(e);

    // 1. Tool Logic: Drawing Shapes
    if (activeTool === 'rect') {
      addLayer('rect', { x: coords.x - 50, y: coords.y - 50, width: 100, height: 100 });
      setActiveTool('select');
      return;
    }
    if (activeTool === 'circle') {
      addLayer('circle', { x: coords.x - 50, y: coords.y - 50, width: 100, height: 100 });
      setActiveTool('select');
      return;
    }
    if (activeTool === 'text') {
      addLayer('text', { x: coords.x - 100, y: coords.y - 20, width: 200, height: 40, text: 'Technical specifications' });
      setActiveTool('select');
      return;
    }

    // 2. Custom Draw Path (Pen Tool, Curvature, and Seams)
    if (activeTool === 'pen' || activeTool === 'curvature' || activeTool === 'curve' || activeTool === 'path' || activeTool === 'garment' || activeTool === 'seam') {
      const newPoints = [...customPoints, coords.x, coords.y];
      setCustomPoints(newPoints);

      if (newPoints.length >= 8) { // 4 clicks, complete outline
        addLayer(activeTool === 'seam' ? 'seam' : 'garment', {
          x: Math.min(...newPoints.filter((_, i) => i % 2 === 0)) - 10,
          y: Math.min(...newPoints.filter((_, i) => i % 2 === 1)) - 10,
          width: Math.max(...newPoints.filter((_, i) => i % 2 === 0)) - Math.min(...newPoints.filter((_, i) => i % 2 === 0)) + 20,
          height: Math.max(...newPoints.filter((_, i) => i % 2 === 1)) - Math.min(...newPoints.filter((_, i) => i % 2 === 1)) + 20,
          points: newPoints,
          fill: activeTool === 'seam' ? 'none' : 'rgba(99,102,241,0.08)',
          stroke: activeTool === 'seam' ? '#f59e0b' : '#6366f1',
          strokeWidth: activeTool === 'seam' ? 1.5 : 2,
          stitchPattern: activeTool === 'seam' ? 'dashed' : 'solid',
          seamType: activeTool === 'seam' ? 'double' : 'none',
          isCurve: activeTool === 'curvature' || activeTool === 'curve' // Smooth curves!
        });
        setCustomPoints([]);
        setActiveTool('select');
      }
      return;
    }

    // Scissors Tool: slice/split path at closest clicked point
    if (activeTool === 'scissors') {
      const page = pages.find(p => p.id === activePageId);
      const layers = page?.layers || [];
      const target = layers.find(l => (l.type === 'path' || l.type === 'garment' || l.type === 'seam') && l.points && l.points.length > 4);
      
      if (target && target.points) {
        // Find closest point
        let closestIdx = -1;
        let minDist = 100;
        for (let i = 0; i < target.points.length; i += 2) {
          const dist = Math.sqrt(Math.pow(target.points[i] - coords.x, 2) + Math.pow(target.points[i+1] - coords.y, 2));
          if (dist < minDist) {
            minDist = dist;
            closestIdx = i;
          }
        }
        
        if (closestIdx !== -1 && target.points.length > 4) {
          const newPts1 = target.points.slice(0, closestIdx + 2);
          const newPts2 = target.points.slice(closestIdx);
          
          addLayer(target.type, {
            name: `${target.name.split(' (')[0]} Segment A`,
            points: newPts1,
            x: Math.min(...newPts1.filter((_, i) => i % 2 === 0)),
            y: Math.min(...newPts1.filter((_, i) => i % 2 === 1)),
            width: Math.max(10, Math.max(...newPts1.filter((_, i) => i % 2 === 0)) - Math.min(...newPts1.filter((_, i) => i % 2 === 0))),
            height: Math.max(10, Math.max(...newPts1.filter((_, i) => i % 2 === 1)) - Math.min(...newPts1.filter((_, i) => i % 2 === 1))),
            isCurve: target.isCurve
          });
          
          addLayer(target.type, {
            name: `${target.name.split(' (')[0]} Segment B`,
            points: newPts2,
            x: Math.min(...newPts2.filter((_, i) => i % 2 === 0)),
            y: Math.min(...newPts2.filter((_, i) => i % 2 === 1)),
            width: Math.max(10, Math.max(...newPts2.filter((_, i) => i % 2 === 0)) - Math.min(...newPts2.filter((_, i) => i % 2 === 0))),
            height: Math.max(10, Math.max(...newPts2.filter((_, i) => i % 2 === 1)) - Math.min(...newPts2.filter((_, i) => i % 2 === 1))),
            isCurve: target.isCurve
          });
          
          deleteLayer(target.id);
          setActiveTool('select');
          confetti({ particleCount: 30, spread: 20 });
        }
      }
      return;
    }

    // 3. Technical Measurement Marker tool
    if (activeTool === 'measure') {
      const newPoints = [...customPoints, coords.x, coords.y];
      setCustomPoints(newPoints);

      if (newPoints.length >= 4) { // Start and End point clicked
        const x1 = newPoints[0];
        const y1 = newPoints[1];
        const x2 = newPoints[2];
        const y2 = newPoints[3];
        const distance = Math.round(Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2)));

        addLayer('measurement', {
          x: Math.min(x1, x2) - 10,
          y: Math.min(y1, y2) - 10,
          width: Math.abs(x2 - x1) + 20,
          height: Math.abs(y2 - y1) + 20,
          points: [x1, y1, x2, y2],
          fill: 'none',
          stroke: '#fda4af',
          strokeWidth: 1.5,
          text: `POM Measurement Guide: ${distance}px (+/- 0.25")`
        });
        setCustomPoints([]);
        setActiveTool('select');
      }
      return;
    }

    // 4. Technical Annotation Marker Tool
    if (activeTool === 'annotation') {
      addLayer('text', {
        x: coords.x - 80,
        y: coords.y - 15,
        width: 160,
        height: 30,
        fill: 'rgba(245,158,11,0.08)',
        stroke: '#f59e0b',
        text: '📍 [Construction note detail]'
      });
      setActiveTool('select');
      return;
    }

    // 5. Comment Pin Placement
    if (activeTool === 'comment') {
      setCommentCoords({ x: coords.x, y: coords.y });
      setSelectedCommentId(null);
      return;
    }

    // 6. Direct Selection click
    const clickedComment = comments.find(c => {
      const dist = Math.sqrt(Math.pow(c.x - coords.x, 2) + Math.pow(c.y - coords.y, 2));
      return dist < 15 && !c.resolved;
    });

    if (clickedComment) {
      setSelectedCommentId(clickedComment.id);
      setCommentCoords(null);
      return;
    }
  };

  const handleBooleanOperation = (type) => {
    if (selectedLayerIds.length < 2) return;
    
    const page = pages.find(p => p.id === activePageId);
    const selectedLayers = page.layers.filter(l => selectedLayerIds.includes(l.id));
    
    let combinedPoints = [];
    selectedLayers.forEach(l => {
      if (l.points && l.points.length > 0) {
        combinedPoints = [...combinedPoints, ...l.points];
      } else {
        combinedPoints = [...combinedPoints, l.x, l.y, l.x + l.width, l.y, l.x + l.width, l.y + l.height, l.x, l.y + l.height];
      }
    });

    const minX = Math.min(...combinedPoints.filter((_, i) => i % 2 === 0));
    const maxX = Math.max(...combinedPoints.filter((_, i) => i % 2 === 0));
    const minY = Math.min(...combinedPoints.filter((_, i) => i % 2 === 1));
    const maxY = Math.max(...combinedPoints.filter((_, i) => i % 2 === 1));

    addLayer('path', {
      name: `Boolean: ${type.toUpperCase()}`,
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
      points: combinedPoints,
      fill: 'rgba(99,102,241,0.15)',
      stroke: '#6366f1',
      strokeWidth: 2
    });

    selectedLayerIds.forEach(id => deleteLayer(id));
    setSelectedLayerIds([]);
    setSelectedLayerId(null);
    
    confetti({ particleCount: 80, spread: 50 });
  };

  // Dispatch AI Generative sketch pipelines
  const handleAIGenerateFlat = async () => {
    if (!aiPromptText) return;
    setAiGenerating(true);
    await aiGenerateGarment(aiPromptText);
    setAiGenerating(false);
    setAiPromptText('');
  };

  const handleAIModifyFlat = async () => {
    if (!aiPromptText) return;
    setAiGenerating(true);
    await aiModifyGarment(aiPromptText, selectedLayerId);
    setAiGenerating(false);
    setAiPromptText('');
  };

  const handleSaveSnapshot = async (e) => {
    e.preventDefault();
    if (!snapshotName) return;
    await createSnapshot(snapshotName, snapshotDesc);
    setShowSnapshotModal(false);
    setSnapshotName('');
    setSnapshotDesc('');
    alert('Named history version saved.');
  };

  const handlePostComment = (e) => {
    e.preventDefault();
    if (!newCommentVal || !commentCoords) return;
    addComment(newCommentVal, commentCoords.x, commentCoords.y);
    setNewCommentVal('');
    setCommentCoords(null);
  };

  const handlePostReply = (commentId) => {
    if (!commentReplyText) return;
    replyToComment(commentId, commentReplyText);
    setCommentReplyText('');
  };

  const handleExportProject = (format) => {
    if (format === 'json') {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({ pages, bomList, measurementsTable }));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `${projectMeta?.name || 'fashion_cad'}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    } else {
      // SVGs
      let svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600" style="background:#090a0f">`;
      activePage?.layers.forEach(l => {
        if (l.type === 'rect') svgContent += `<rect x="${l.x}" y="${l.y}" width="${l.width}" height="${l.height}" fill="${l.fill}" stroke="${l.stroke}" stroke-width="${l.strokeWidth}"/>`;
        else if (l.type === 'circle') svgContent += `<circle cx="${l.x + l.width/2}" cy="${l.y + l.height/2}" r="${l.width/2}" fill="${l.fill}" stroke="${l.stroke}" stroke-width="${l.strokeWidth}"/>`;
        else if (l.type === 'text') svgContent += `<text x="${l.x}" y="${l.y + 20}" fill="${l.stroke}" font-size="14">${l.text}</text>`;
        else if (l.type === 'path' || l.type === 'garment' || l.type === 'seam') {
          let d = '';
          l.points.forEach((val, i) => {
            if (i === 0) d += `M${val},${l.points[1]}`;
            else if (i % 2 === 0) d += ` L${val},${l.points[i+1]}`;
          });
          d += ' Z';
          svgContent += `<path d="${d}" fill="${l.fill}" stroke="${l.stroke}" stroke-width="${l.strokeWidth}" stroke-dasharray="${l.stitchPattern === 'dashed' ? '4,4' : 'none'}"/>`;
        }
      });
      svgContent += `</svg>`;
      const dataStr = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgContent);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `${projectMeta?.name || 'garment_cad'}.svg`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    }
    confetti({ particleCount: 150, spread: 80 });
  };

  const handleBackToDashboard = () => {
    disconnectSocket();
    setProjectId(null);
  };

  // High-precision horizontal ruler generator
  const renderHorizontalRuler = () => {
    if (!canvasRef.current) return null;
    const rect = canvasRef.current.getBoundingClientRect();
    const width = rect.width;
    
    let step = 100;
    if (zoom < 0.35) step = 500;
    else if (zoom < 0.75) step = 200;
    else if (zoom < 1.5) step = 100;
    else step = 50;

    const startCanvas = 960 + (20 - width / 2 - pan.x) / zoom;
    const endCanvas = 960 + (width - width / 2 - pan.x) / zoom;
    const startVal = Math.floor(startCanvas / step) * step;

    const ticks = [];
    for (let val = startVal; val <= endCanvas; val += step) {
      const xPos = width / 2 + pan.x + (val - 960) * zoom;
      if (xPos >= 20) {
        ticks.push(
          <g key={`h-${val}`} style={{ userSelect: 'none' }}>
            <line x1={xPos} y1="12" x2={xPos} y2="20" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
            <text x={xPos + 3} y="10" fill="rgba(255,255,255,0.5)" fontSize="8" fontFamily="monospace">{val}</text>
          </g>
        );
        const subStep = step / 5;
        for (let s = 1; s < 5; s++) {
          const subVal = val + s * subStep;
          const subX = width / 2 + pan.x + (subVal - 960) * zoom;
          if (subX >= 20 && subX <= width) {
            ticks.push(
              <line key={`h-sub-${subVal}`} x1={subX} y1="16" x2={subX} y2="20" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
            );
          }
        }
      }
    }

    const mouseXPos = width / 2 + pan.x + (mouseCoords.x - 960) * zoom;

    return (
      <svg style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '20px', background: '#0d0e12', borderBottom: '1px solid rgba(255,255,255,0.08)', zIndex: 6, pointerEvents: 'none' }}>
        {ticks}
        <line x1="20" y1="20" x2={width} y2="20" stroke="rgba(255,255,255,0.08)" />
        <rect x="0" y="0" width="20" height="20" fill="#090a0d" />
        {mouseXPos >= 20 && mouseXPos <= width && (
          <polygon points={`${mouseXPos},20 ${mouseXPos-4},14 ${mouseXPos+4},14`} fill="#ec4899" />
        )}
      </svg>
    );
  };

  // High-precision vertical ruler generator
  const renderVerticalRuler = () => {
    if (!canvasRef.current) return null;
    const rect = canvasRef.current.getBoundingClientRect();
    const height = rect.height;

    let step = 100;
    if (zoom < 0.35) step = 500;
    else if (zoom < 0.75) step = 200;
    else if (zoom < 1.5) step = 100;
    else step = 50;

    const startCanvas = 540 + (20 - height / 2 - pan.y) / zoom;
    const endCanvas = 540 + (height - height / 2 - pan.y) / zoom;
    const startVal = Math.floor(startCanvas / step) * step;

    const ticks = [];
    for (let val = startVal; val <= endCanvas; val += step) {
      const yPos = height / 2 + pan.y + (val - 540) * zoom;
      if (yPos >= 20) {
        ticks.push(
          <g key={`v-${val}`} style={{ userSelect: 'none' }}>
            <line x1="12" y1={yPos} x2="20" y2={yPos} stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
            <text x="2" y={yPos + 8} fill="rgba(255,255,255,0.5)" fontSize="8" fontFamily="monospace" transform={`rotate(-90 8 ${yPos})`}>{val}</text>
          </g>
        );
        const subStep = step / 5;
        for (let s = 1; s < 5; s++) {
          const subVal = val + s * subStep;
          const subY = height / 2 + pan.y + (subVal - 540) * zoom;
          if (subY >= 20 && subY <= height) {
            ticks.push(
              <line key={`v-sub-${subVal}`} x1="16" y1={subY} x2="20" y2={subY} stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
            );
          }
        }
      }
    }

    const mouseYPos = height / 2 + pan.y + (mouseCoords.y - 540) * zoom;

    return (
      <svg style={{ position: 'absolute', top: 0, left: 0, width: '20px', height: '100%', background: '#0d0e12', borderRight: '1px solid rgba(255,255,255,0.08)', zIndex: 6, pointerEvents: 'none' }}>
        {ticks}
        <line x1="20" y1="20" x2="20" y2={height} stroke="rgba(255,255,255,0.08)" />
        {mouseYPos >= 20 && mouseYPos <= height && (
          <polygon points={`20,${mouseYPos} 14,${mouseYPos-4} 14,${mouseYPos+4}`} fill="#ec4899" />
        )}
      </svg>
    );
  };

  // High-precision canvas precision HUD console
  const renderCanvasHUD = () => {
    return (
      <div 
        className="glass-panel animate-fade-in" 
        style={{ 
          position: 'absolute', top: '30px', right: '30px', 
          width: '220px', padding: '12px 14px', borderRadius: '10px', 
          zIndex: 8, display: 'flex', flexDirection: 'column', gap: '8px',
          border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(15,17,26,0.85)',
          backdropFilter: 'blur(10px)', pointerEvents: 'auto'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: '6px' }}>
          <span style={{ fontSize: '11px', fontWeight: 'bold', color: 'white', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }} />
            VOID V-ENGINE HUD
          </span>
          <span style={{ fontSize: '9px', background: 'rgba(99,102,241,0.15)', color: '#818cf8', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
            ACTIVE
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', color: 'hsl(var(--text-secondary))' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Cursor Canvas X</span>
            <span style={{ color: 'white', fontWeight: '600', fontFamily: 'monospace' }}>{mouseCoords.x}px</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Cursor Canvas Y</span>
            <span style={{ color: 'white', fontWeight: '600', fontFamily: 'monospace' }}>{mouseCoords.y}px</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Active Tool</span>
            <span style={{ color: '#fda4af', fontWeight: 'bold', textTransform: 'capitalize' }}>{activeTool}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Zoom Scale</span>
            <span style={{ color: 'white', fontWeight: '600' }}>{Math.round(zoom * 100)}%</span>
          </div>
        </div>

        {selectedLayer && (
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', color: 'hsl(var(--text-secondary))' }}>
            <span style={{ fontSize: '9px', fontWeight: 'bold', color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Selected Layer Bounds</span>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Layer Name</span>
              <span style={{ color: '#818cf8', fontWeight: 'bold', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={selectedLayer.name}>{selectedLayer.name}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginTop: '2px', fontFamily: 'monospace' }}>
              <div style={{ background: 'rgba(255,255,255,0.02)', padding: '2px 4px', borderRadius: '4px', textAlign: 'center' }}>X: <span style={{ color: 'white' }}>{selectedLayer.x}</span></div>
              <div style={{ background: 'rgba(255,255,255,0.02)', padding: '2px 4px', borderRadius: '4px', textAlign: 'center' }}>Y: <span style={{ color: 'white' }}>{selectedLayer.y}</span></div>
              <div style={{ background: 'rgba(255,255,255,0.02)', padding: '2px 4px', borderRadius: '4px', textAlign: 'center' }}>W: <span style={{ color: 'white' }}>{selectedLayer.width}</span></div>
              <div style={{ background: 'rgba(255,255,255,0.02)', padding: '2px 4px', borderRadius: '4px', textAlign: 'center' }}>H: <span style={{ color: 'white' }}>{selectedLayer.height}</span></div>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (!user) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: 'hsl(var(--bg-deep))', overflow: 'hidden' }}>
      
      {/* 1. TOP CONTROL BAR HEADER */}
      <header className="glass-panel" style={{ height: '60px', padding: '0 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid hsl(var(--border-light))', zIndex: 10 }}>
        
        {/* Left: Brand & back button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <button className="btn btn-ghost btn-icon" onClick={handleBackToDashboard} style={{ width: '32px', height: '32px' }}>
            <ArrowLeft size={16} />
          </button>
          
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '14px', fontWeight: '600' }}>{projectMeta?.name}</h3>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
              <div style={{ 
                width: '6px', height: '6px', borderRadius: '50%',
                background: syncState === 'saved' ? '#10b981' : syncState === 'saving' ? '#f59e0b' : '#f43f5e'
              }} />
              <span style={{ fontSize: '10px', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {syncState === 'saved' ? 'Saved to Cloud' : syncState === 'saving' ? 'Saving changes...' : 'Offline Backup active'}
              </span>
            </div>
          </div>
        </div>

        {/* Center: Specialized CAD Workspace Toggles */}
        <div style={{ display: 'flex', background: 'rgba(255,255,255,0.03)', border: '1px solid hsl(var(--border-light))', borderRadius: '8px', padding: '4px', gap: '4px' }}>
          <button 
            onClick={() => { setCanvasMode('design'); setVoidActiveTab('region'); }}
            className="btn btn-ghost" 
            style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '5px', background: canvasMode === 'design' ? 'hsl(var(--bg-hover))' : 'transparent', color: canvasMode === 'design' ? 'white' : 'hsl(var(--text-secondary))' }}
          >
            <Compass size={13} style={{ marginRight: '6px' }} />
            <span>Design Studio</span>
          </button>
          <button 
            onClick={() => { setCanvasMode('techpack'); setVoidActiveTab('techpack'); }}
            className="btn btn-ghost" 
            style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '5px', background: canvasMode === 'techpack' ? 'hsl(var(--bg-hover))' : 'transparent', color: canvasMode === 'techpack' ? '#14b8a6' : 'hsl(var(--text-secondary))' }}
          >
            <Table size={13} style={{ marginRight: '6px' }} />
            <span>Tech Pack Spec Sheet</span>
          </button>
          <button 
            onClick={() => { setCanvasMode('director'); setVoidActiveTab('director'); }}
            className="btn btn-ghost" 
            style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '5px', background: canvasMode === 'director' ? 'hsl(var(--bg-hover))' : 'transparent', color: canvasMode === 'director' ? '#fda4af' : 'hsl(var(--text-secondary))' }}
          >
            <Maximize2 size={13} style={{ marginRight: '6px' }} />
            <span>Director lookbook</span>
          </button>
        </div>

        {/* Vector Boolean operations panel (Figma style) */}
        {selectedLayerIds.length >= 2 && (
          <div style={{ display: 'flex', background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: '8px', padding: '4px', gap: '4px', animation: 'scaleUp 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
            <button onClick={() => handleBooleanOperation('union')} className="btn btn-ghost" style={{ padding: '6px 12px', fontSize: '11px', color: '#818cf8', fontWeight: '600' }} title="Union paths together">
              Union Shapes
            </button>
            <button onClick={() => handleBooleanOperation('subtract')} className="btn btn-ghost" style={{ padding: '6px 12px', fontSize: '11px', color: '#818cf8', fontWeight: '600' }} title="Subtract layers shapes">
              Subtract
            </button>
            <button onClick={() => handleBooleanOperation('intersect')} className="btn btn-ghost" style={{ padding: '6px 12px', fontSize: '11px', color: '#818cf8', fontWeight: '600' }} title="Intersect paths boundaries">
              Intersect
            </button>
          </div>
        )}

        {/* Right Actions, Multiplayer presences */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          
          {/* Teammates stack */}
          <div style={{ display: 'flex', alignItems: 'center' }}>
            {collaborators.map((c, i) => (
              <div 
                key={c.socketId} 
                style={{
                  width: '28px', height: '28px', borderRadius: '50%', border: '2px solid #14b8a6', marginLeft: '-6px', 
                  zIndex: 10 + i, background: '#171b29', overflow: 'hidden'
                }}
                className="flex-center"
                title={`${c.fullName} is editing...`}
              >
                <img src={c.avatarUrl || 'https://api.dicebear.com/7.x/bottts/svg'} alt="peer" style={{ width: '100%', height: '100%' }} />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '2px', borderRight: '1px solid hsl(var(--border-light))', paddingRight: '16px' }}>
            <button onClick={undo} disabled={!undoAvailable} className="btn btn-ghost" style={{ padding: '6px', opacity: undoAvailable ? 1 : 0.3 }} title="Undo"><GitCommit size={14} style={{ transform: 'rotate(90deg)' }} /></button>
            <button onClick={redo} disabled={!redoAvailable} className="btn btn-ghost" style={{ padding: '6px', opacity: redoAvailable ? 1 : 0.3 }} title="Redo"><GitCommit size={14} style={{ transform: 'rotate(-90deg)' }} /></button>
          </div>

          <button className="btn btn-ghost" onClick={() => setShowOnboarding(true)} style={{ padding: '7px 12px', fontSize: '12px', color: '#818cf8', gap: '6px', background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)' }} title="Open Interactive Guide">
            <Sparkles size={14} />
            <span>❓ Workspace Guide</span>
          </button>

          <button className="btn btn-secondary" onClick={triggerManualSave} style={{ padding: '7px 12px', fontSize: '12px' }}>
            <Save size={14} />
            <span>Save</span>
          </button>

          <div style={{ display: 'flex', gap: '1px' }}>
            <button className="btn btn-primary" onClick={() => handleExportProject('svg')} style={{ padding: '7px 12px', fontSize: '12px', borderTopRightRadius: 0, borderBottomRightRadius: 0 }}>
              <Download size={14} />
              <span>Export SVG</span>
            </button>
            <button className="btn btn-primary" onClick={() => handleExportProject('json')} style={{ padding: '7px 12px', borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeft: '1px solid rgba(255,255,255,0.15)' }} title="Export JSON Scheme">
              ✕
            </button>
          </div>

        </div>
      </header>

      {/* 2. CENTRAL PANEL (Left Toolbar, Main Snapping Canvas, Dynamic Void Panel, Right Inspector) */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        
        {/* A. LEFT TOOLBAR: Animated SVG tool icons (collapsible in presentation modes) */}
        {canvasMode !== 'director' && (
          <aside className="glass-panel" style={{ width: '60px', borderRight: '1px solid hsl(var(--border-light))', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '16px 0', gap: '8px', overflowY: 'auto' }}>
            
            <button onClick={() => { setActiveTool('select'); setCustomPoints([]); setNodeEditingLayerId(null); }} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'select' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'select' ? '#6366f1' : 'hsl(var(--text-secondary))' }} title="Pointer Selection (V)"><MousePointer size={16} /></button>
            <button onClick={() => { setActiveTool('node'); setCustomPoints([]); if (selectedLayerId) setNodeEditingLayerId(selectedLayerId); }} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'node' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'node' ? '#6366f1' : 'hsl(var(--text-secondary))' }} title="Direct Node Selector (A)"><Sliders size={16} /></button>
            <button onClick={() => { setActiveTool('pen'); setCustomPoints([]); setNodeEditingLayerId(null); }} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'pen' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'pen' ? '#6366f1' : 'hsl(var(--text-secondary))' }} title="Bézier Pen Tool (P)"><PenTool size={16} /></button>
            <button onClick={() => { setActiveTool('curvature'); setCustomPoints([]); setNodeEditingLayerId(null); }} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'curvature' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'curvature' ? '#10b981' : 'hsl(var(--text-secondary))' }} title="Bézier Curvature Tool"><Sparkles size={16} /></button>
            <button onClick={() => { setActiveTool('pencil'); setCustomPoints([]); setNodeEditingLayerId(null); }} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'pencil' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'pencil' ? '#a78bfa' : 'hsl(var(--text-secondary))' }} title="Freehand Pencil Tool"><Pencil size={16} /></button>
            <button onClick={() => { setActiveTool('brush'); setCustomPoints([]); setNodeEditingLayerId(null); }} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'brush' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'brush' ? '#f43f5e' : 'hsl(var(--text-secondary))' }} title="Organic Brush Tool"><Brush size={16} /></button>
            <button onClick={() => { setActiveTool('eraser'); setCustomPoints([]); }} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'eraser' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'eraser' ? '#f59e0b' : 'hsl(var(--text-secondary))' }} title="Garment Layer Eraser"><Eraser size={16} /></button>
            <button onClick={() => { setActiveTool('scissors'); setCustomPoints([]); }} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'scissors' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'scissors' ? '#f43f5e' : 'hsl(var(--text-secondary))' }} title="Path Splitting Scissors"><Scissors size={16} /></button>
            <button onClick={() => { setActiveTool('seam'); setCustomPoints([]); }} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'seam' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'seam' ? '#fda4af' : 'hsl(var(--text-secondary))' }} title="Stitch Line & Seam drawing"><Scissors size={16} /></button>
            <button onClick={() => { setActiveTool('measure'); setCustomPoints([]); }} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'measure' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'measure' ? '#14b8a6' : 'hsl(var(--text-secondary))' }} title="Technical Sizing Guideline"><Table size={16} /></button>
            <button onClick={() => { setActiveTool('annotation'); setCustomPoints([]); }} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'annotation' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'annotation' ? '#f59e0b' : 'hsl(var(--text-secondary))' }} title="Manufacture note markers"><Type size={16} /></button>
            <button onClick={() => { setActiveTool('comment'); setCustomPoints([]); }} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'comment' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'comment' ? '#f43f5e' : 'hsl(var(--text-secondary))' }} title="Drop Comment Pins"><MessageSquare size={16} /></button>
            <button onClick={() => { setActiveTool('hand'); setCustomPoints([]); }} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'hand' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'hand' ? '#14b8a6' : 'hsl(var(--text-secondary))' }} title="Hand Panning (H / Space)"><Compass size={16} /></button>
            
            <div style={{ width: '32px', height: '1px', background: 'hsl(var(--border-light))', margin: '8px 0' }} />
            
            {/* Shapes presets */}
            <button onClick={() => setActiveTool('rect')} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'rect' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'rect' ? '#6366f1' : 'hsl(var(--text-secondary))' }} title="Vector Rectangle"><Square size={15} /></button>
            <button onClick={() => setActiveTool('circle')} className="btn btn-ghost btn-icon" style={{ background: activeTool === 'circle' ? 'hsl(var(--bg-hover))' : 'transparent', color: activeTool === 'circle' ? '#6366f1' : 'hsl(var(--text-secondary))' }} title="Vector Circle"><Circle size={15} /></button>

          </aside>
        )}

        {/* B. MAIN INTERACTIVE VECTOR SNAPPING CANVAS GRID */}
        <main 
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onWheel={handleWheel}
          onClick={handleCanvasClick}
          className="cad-grid-bg"
          style={{ 
            flex: 1, position: 'relative', overflow: 'hidden',
            cursor: isSpacePressed || isPanDragging ? 'grab' : activeTool === 'select' ? 'default' : 'crosshair',
            perspective: canvasMode === 'director' ? '1200px' : 'none'
          }}
        >
          {/* Zoom & Grid snap float controls */}
          <div style={{ position: 'absolute', bottom: '20px', left: '20px', display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(15,17,26,0.85)', backdropFilter: 'blur(8px)', border: '1px solid hsl(var(--border-light))', padding: '6px 14px', borderRadius: '30px', zIndex: 5 }}>
            <button onClick={() => setSnapToGrid(!snapToGrid)} className="btn btn-ghost" style={{ padding: '2px 8px', fontSize: '10px', color: snapToGrid ? '#14b8a6' : 'hsl(var(--text-muted))' }}>
              🎯 Grid Snapping {snapToGrid ? 'ON' : 'OFF'}
            </button>
            <div style={{ width: '1px', height: '12px', background: 'rgba(255,255,255,0.1)' }} />
            <button onClick={() => setSymmetryEnabled(!symmetryEnabled)} className="btn btn-ghost" style={{ padding: '2px 8px', fontSize: '10px', color: symmetryEnabled ? '#6366f1' : 'hsl(var(--text-muted))' }}>
              🪞 Symmetry Axis {symmetryEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div style={{ position: 'absolute', bottom: '20px', right: '20px', display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(15,17,26,0.85)', backdropFilter: 'blur(8px)', border: '1px solid hsl(var(--border-light))', padding: '6px 12px', borderRadius: '30px', zIndex: 5 }}>
            <button onClick={() => setZoom(Math.max(0.2, zoom - 0.1))} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', outline: 'none', fontWeight: 'bold' }}>-</button>
            <span style={{ fontSize: '11px', color: 'white', minWidth: '36px', textAlign: 'center', fontWeight: '600' }}>{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom(Math.min(3, zoom + 0.1))} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', outline: 'none', fontWeight: 'bold' }}>+</button>
          </div>

          {/* Central Canvas Board with 3D tilts in Lookbook Mode */}
          <div style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) translate(-50%, -50%) 
                       ${canvasMode === 'director' ? `rotateY(${directorRotation}deg) rotateX(10deg)` : ''}`,
            transformOrigin: 'center center',
            transition: isDragging || isResizing ? 'none' : 'transform 0.3s cubic-bezier(0.25, 0.8, 0.25, 1)',
            width: '1920px',
            height: '1080px',
            background: directorLighting === 'cinematic' ? '#07070b' : directorLighting === 'neon' ? '#090514' : 'hsl(var(--bg-main))',
            border: '1px dashed rgba(255,255,255,0.05)',
            pointerEvents: 'none',
            // Lighting shadow overlay effects in presentation mode
            boxShadow: canvasMode === 'director' ? '0 30px 100px rgba(0,0,0,0.8)' : 'var(--shadow-lg)'
          }}>
            <svg width="1920" height="1080" style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'auto' }}>
              {activePage?.layers.filter(l => l.visible).map(l => {
                const isSelected = l.id === selectedLayerId;
                
                return (
                  <g key={l.id}>
                    {/* Render Shapes */}
                    {l.type === 'rect' && (
                      <rect 
                        x={l.x} y={l.y} width={l.width} height={l.height} 
                        fill={l.fill} stroke={l.stroke} strokeWidth={l.strokeWidth} 
                        opacity={l.opacity} rx={2}
                      />
                    )}
                    {l.type === 'circle' && (
                      <circle 
                        cx={l.x + l.width / 2} cy={l.y + l.height / 2} r={l.width / 2} 
                        fill={l.fill} stroke={l.stroke} strokeWidth={l.strokeWidth} 
                        opacity={l.opacity}
                      />
                    )}
                    {l.type === 'text' && (
                      <text 
                        x={l.x} y={l.y + 24} 
                        fill={l.stroke} fontSize="14" fontFamily="monospace" fontWeight="500"
                        opacity={l.opacity}
                      >
                        {l.text}
                      </text>
                    )}
                    {(l.type === 'path' || l.type === 'garment' || l.type === 'seam') && l.points && l.points.length >= 2 && (
                      <path 
                        d={(() => {
                          if (!l.points || l.points.length < 2) return '';
                          let dStr = `M ${l.points[0]} ${l.points[1]}`;
                          
                          if (l.isCurve && l.points.length >= 6) {
                            // Smooth quadratic curves
                            for (let i = 2; i < l.points.length - 2; i += 2) {
                              const xc = (l.points[i] + l.points[i + 2]) / 2;
                              const yc = (l.points[i + 1] + l.points[i + 3]) / 2;
                              dStr += ` Q ${l.points[i]} ${l.points[i + 1]}, ${xc} ${yc}`;
                            }
                            const len = l.points.length;
                            dStr += ` Q ${l.points[len - 2]} ${l.points[len - 1]}, ${l.points[len - 2]} ${l.points[len - 1]}`;
                          } else {
                            // Straight L-lines
                            for (let i = 2; i < l.points.length; i += 2) {
                              dStr += ` L ${l.points[i]} ${l.points[i + 1]}`;
                            }
                          }
                          if (l.type !== 'seam') dStr += ' Z';
                          return dStr;
                        })()}
                        fill={l.fill} stroke={l.stroke} 
                        strokeWidth={l.strokeWidth} 
                        opacity={l.opacity}
                        // Custom overlock/flatlock double stitches dashed patterns
                        strokeDasharray={l.stitchPattern === 'dashed' ? '6,4' : l.stitchPattern === 'dotted' ? '2,2' : 'none'}
                      />
                    )}

                    {/* Symmetrical indicator overlays */}
                    {symmetryEnabled && l.isMirrored && (
                      <rect x={l.x - 4} y={l.y - 4} width={l.width + 8} height={l.height + 8} fill="none" stroke="rgba(99,102,241,0.2)" strokeWidth="1" />
                    )}

                    {/* Technical Measurement GUIDELINE rendering */}
                    {l.type === 'measurement' && l.points && l.points.length >= 4 && (
                      <g opacity={l.opacity}>
                        {/* Guide Arrow line */}
                        <line x1={l.points[0]} y1={l.points[1]} x2={l.points[2]} y2={l.points[3]} stroke="#fda4af" strokeWidth="1.5" strokeDasharray="3,3" />
                        
                        {/* Brackets */}
                        <line x1={l.points[0]} y1={l.points[1] - 8} x2={l.points[0]} y2={l.points[1] + 8} stroke="#fda4af" strokeWidth="2" />
                        <line x1={l.points[2]} y1={l.points[3] - 8} x2={l.points[2]} y2={l.points[3] + 8} stroke="#fda4af" strokeWidth="2" />
                        
                        {/* Measurement text tag */}
                        <rect x={Math.min(l.points[0], l.points[2]) + Math.abs(l.points[2] - l.points[0])/2 - 60} y={Math.min(l.points[1], l.points[3]) + Math.abs(l.points[3] - l.points[1])/2 - 12} width="120" height="24" rx="4" fill="rgba(15,17,26,0.85)" stroke="#fda4af" strokeWidth="1" />
                        <text x={Math.min(l.points[0], l.points[2]) + Math.abs(l.points[2] - l.points[0])/2} y={Math.min(l.points[1], l.points[3]) + Math.abs(l.points[3] - l.points[1])/2 + 4} fill="white" fontSize="10" fontWeight="600" textAnchor="middle" fontFamily="sans-serif">
                          {l.text?.split('Guide: ')[1] || 'POM: 62cm'}
                        </text>
                      </g>
                    )}

                    {/* Transform Anchors Outline box (Figma styled 8-way handles + rotation arm) */}
                    {(isSelected || selectedLayerIds.includes(l.id)) && !l.locked && (
                      <g>
                        {/* Blue Bounding Box outline */}
                        <rect x={l.x} y={l.y} width={l.width} height={l.height} fill="none" stroke="#6366f1" strokeWidth="1.5" />
                        
                        {/* Corner handles */}
                        {/* NW */}
                        <rect x={l.x - 4} y={l.y - 4} width="8" height="8" fill="white" stroke="#6366f1" strokeWidth="1.5" style={{ cursor: 'nwse-resize' }} onMouseDown={(e) => handleResizeAnchorMouseDown(e, l, 'nw')} />
                        {/* NE */}
                        <rect x={l.x + l.width - 4} y={l.y - 4} width="8" height="8" fill="white" stroke="#6366f1" strokeWidth="1.5" style={{ cursor: 'nesw-resize' }} onMouseDown={(e) => handleResizeAnchorMouseDown(e, l, 'ne')} />
                        {/* SE */}
                        <rect x={l.x + l.width - 4} y={l.y + l.height - 4} width="8" height="8" fill="white" stroke="#6366f1" strokeWidth="1.5" style={{ cursor: 'nwse-resize' }} onMouseDown={(e) => handleResizeAnchorMouseDown(e, l, 'se')} />
                        {/* SW */}
                        <rect x={l.x - 4} y={l.y + l.height - 4} width="8" height="8" fill="white" stroke="#6366f1" strokeWidth="1.5" style={{ cursor: 'nesw-resize' }} onMouseDown={(e) => handleResizeAnchorMouseDown(e, l, 'sw')} />
                        
                        {/* Midpoint handles */}
                        {/* N */}
                        <rect x={l.x + l.width / 2 - 4} y={l.y - 4} width="8" height="8" fill="white" stroke="#6366f1" strokeWidth="1.5" style={{ cursor: 'ns-resize' }} onMouseDown={(e) => handleResizeAnchorMouseDown(e, l, 'n')} />
                        {/* E */}
                        <rect x={l.x + l.width - 4} y={l.y + l.height / 2 - 4} width="8" height="8" fill="white" stroke="#6366f1" strokeWidth="1.5" style={{ cursor: 'ew-resize' }} onMouseDown={(e) => handleResizeAnchorMouseDown(e, l, 'e')} />
                        {/* S */}
                        <rect x={l.x + l.width / 2 - 4} y={l.y + l.height - 4} width="8" height="8" fill="white" stroke="#6366f1" strokeWidth="1.5" style={{ cursor: 'ns-resize' }} onMouseDown={(e) => handleResizeAnchorMouseDown(e, l, 's')} />
                        {/* W */}
                        <rect x={l.x - 4} y={l.y + l.height / 2 - 4} width="8" height="8" fill="white" stroke="#6366f1" strokeWidth="1.5" style={{ cursor: 'ew-resize' }} onMouseDown={(e) => handleResizeAnchorMouseDown(e, l, 'w')} />
                        
                        {/* Rotation Arm Handle */}
                        <line x1={l.x + l.width / 2} y1={l.y} x2={l.x + l.width / 2} y2={l.y - 20} stroke="#6366f1" strokeWidth="1.5" />
                        <circle cx={l.x + l.width / 2} cy={l.y - 20} r="4" fill="white" stroke="#6366f1" strokeWidth="2" style={{ cursor: 'alias' }} onMouseDown={(e) => {
                          e.stopPropagation();
                          setIsResizing(true);
                          setResizeAnchor('se'); // simple reuse resizing anchor
                        }} />
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Draw Symmetry axis guideline */}
              {symmetryEnabled && (
                <line x1={symmetryAxis} y1="0" x2={symmetryAxis} y2="1080" stroke="#6366f1" strokeWidth="1.5" strokeDasharray="8,8" opacity="0.4" />
              )}

              {/* Draw in-progress control lines and Bézier anchors */}
              {(activeTool === 'pen' || activeTool === 'curve' || activeTool === 'seam' || activeTool === 'measure') && customPoints.length > 0 && (
                <g>
                  {customPoints.map((val, idx) => {
                    if (idx % 2 === 0) {
                      return <circle key={idx} cx={val} cy={customPoints[idx+1]} r="4" fill="#14b8a6" />;
                    }
                    return null;
                  })}
                  {customPoints.length >= 4 && (
                    <path 
                      d={(() => {
                        let d = '';
                        customPoints.forEach((val, i) => {
                          if (i === 0) d += `M${val},${customPoints[1]}`;
                          else if (i % 2 === 0) d += ` L${val},${customPoints[i+1]}`;
                        });
                        return d;
                      })()}
                      fill="none" stroke="#14b8a6" strokeWidth="1.5" strokeDasharray="3"
                    />
                  )}
                </g>
              )}

              {/* Smart Snapping magenta guides rendering */}
              {snapGuides.map((guide, idx) => (
                <line 
                  key={idx}
                  x1={guide.type === 'v' ? guide.x : 0}
                  y1={guide.type === 'h' ? guide.y : 0}
                  x2={guide.type === 'v' ? guide.x : 1920}
                  y2={guide.type === 'h' ? guide.y : 1080}
                  stroke="#ec4899"
                  strokeWidth="1.5"
                  strokeDasharray="4,4"
                />
              ))}

              {/* Snap Distance Annotation Tooltips */}
              {isDragging && selectedLayer && snapGuides.length > 0 && (() => {
                const visibleLayers = activePage?.layers.filter(l => l.id !== selectedLayer.id && l.visible) || [];
                const annotations = [];
                visibleLayers.forEach(target => {
                  const dx = Math.abs((selectedLayer.x + selectedLayer.width / 2) - (target.x + target.width / 2));
                  const dy = Math.abs((selectedLayer.y + selectedLayer.height / 2) - (target.y + target.height / 2));
                  
                  if (dy < 15) {
                    const xStart = Math.min(selectedLayer.x + selectedLayer.width, target.x);
                    const xEnd = Math.max(selectedLayer.x, target.x + target.width);
                    const dist = Math.round(xEnd - xStart);
                    if (dist > 0 && dist < 400) {
                      const yMid = selectedLayer.y + selectedLayer.height / 2;
                      annotations.push(
                        <g key={`snap-dist-h-${target.id}`}>
                          <line x1={xStart} y1={yMid} x2={xEnd} y2={yMid} stroke="#ec4899" strokeWidth="1.2" strokeDasharray="2,2" />
                          <rect x={(xStart + xEnd) / 2 - 20} y={yMid - 10} width="40" height="16" rx="3" fill="#ec4899" />
                          <text x={(xStart + xEnd) / 2} y={yMid + 2} fill="white" fontSize="9" fontWeight="bold" textAnchor="middle">{dist}px</text>
                        </g>
                      );
                    }
                  }
                  
                  if (dx < 15) {
                    const yStart = Math.min(selectedLayer.y + selectedLayer.height, target.y);
                    const yEnd = Math.max(selectedLayer.y, target.y + target.height);
                    const dist = Math.round(yEnd - yStart);
                    if (dist > 0 && dist < 400) {
                      const xMid = selectedLayer.x + selectedLayer.width / 2;
                      annotations.push(
                        <g key={`snap-dist-v-${target.id}`}>
                          <line x1={xMid} y1={yStart} x2={xMid} y2={yEnd} stroke="#ec4899" strokeWidth="1.2" strokeDasharray="2,2" />
                          <rect x={xMid - 20} y={(yStart + yEnd) / 2 - 8} width="40" height="16" rx="3" fill="#ec4899" />
                          <text x={xMid} y={(yStart + yEnd) / 2 + 4} fill="white" fontSize="9" fontWeight="bold" textAnchor="middle">{dist}px</text>
                        </g>
                      );
                    }
                  }
                });
                return annotations;
              })()}

              {/* Drag selection area boundary rect */}
              {selectionBox && (
                <rect 
                  x={Math.min(selectionBox.startX, selectionBox.currentX)}
                  y={Math.min(selectionBox.startY, selectionBox.currentY)}
                  width={Math.abs(selectionBox.currentX - selectionBox.startX)}
                  height={Math.abs(selectionBox.currentY - selectionBox.startY)}
                  fill="rgba(99, 102, 241, 0.08)"
                  stroke="#6366f1"
                  strokeWidth="1"
                  strokeDasharray="4,4"
                />
              )}

              {/* Direct Path Nodes & Anchor handles (Direct Selection Mode) */}
              {activeTool === 'node' && nodeEditingLayerId && (
                (() => {
                  const page = pages.find(p => p.id === activePageId);
                  const layer = page?.layers.find(l => l.id === nodeEditingLayerId);
                  if (!layer || !layer.points) return null;
                  
                  return (
                    <g>
                      {layer.points.map((val, idx) => {
                        if (idx % 2 === 0) {
                          return (
                            <circle 
                              key={idx}
                              cx={val} cy={layer.points[idx+1]} r="6" 
                              fill={selectedNodeIndex === idx ? '#10b981' : '#ffffff'} 
                              stroke="#6366f1" strokeWidth="2" 
                              style={{ cursor: 'move' }}
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                setSelectedNodeIndex(idx);
                                setIsDragging(true);
                                setDragOffset({ x: 0, y: 0 });
                              }}
                            />
                          );
                        }
                        return null;
                      })}
                    </g>
                  );
                })()
              )}
            </svg>

            {/* Teammates Cursors */}
            {Object.values(liveCursors).map((cur) => {
              if (!cur.cursor) return null;
              const colors = ['#f43f5e', '#10b981', '#6366f1', '#f59e0b', '#ec4899'];
              const color = colors[cur.username.charCodeAt(0) % colors.length];
              return (
                <div key={cur.socketId} style={{ position: 'absolute', left: `${cur.cursor.x}px`, top: `${cur.cursor.y}px`, zIndex: 1000, pointerEvents: 'none' }}>
                  <MousePointer size={14} color={color} fill={color} />
                  <div className="cursor-pointer-badge" style={{ background: color, top: '15px', left: '10px', display: 'flex', alignItems: 'center', whiteSpace: 'nowrap' }}>
                    <span>{cur.username}</span>
                    {cur.cursor.activity && cur.cursor.activity !== 'select' && cur.cursor.activity !== 'idle' && (
                      <span style={{ fontSize: '9px', opacity: 0.85, marginLeft: '6px', paddingLeft: '6px', borderLeft: '1px solid rgba(255,255,255,0.3)', textTransform: 'capitalize' }}>
                        {cur.cursor.activity}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Comment Pins */}
            {comments.filter(c => !c.resolved).map(c => (
              <button
                key={c.id}
                onClick={(e) => { e.stopPropagation(); setSelectedCommentId(c.id); }}
                style={{
                  position: 'absolute', left: `${c.x}px`, top: `${c.y}px`, width: '28px', height: '28px',
                  background: 'hsl(var(--accent-rose))', border: '2px solid white', borderRadius: '50% 50% 50% 0',
                  transform: 'translate(-50%, -100%) rotate(-45deg)', boxShadow: 'var(--shadow-sm)', cursor: 'pointer', zIndex: 200
                }}
              >
                <div style={{ transform: 'rotate(45deg) translateY(-2px)', color: 'white', fontSize: '10px' }}>💬</div>
              </button>
            ))}

            {/* Comment drop input */}
            {commentCoords && (
              <div className="glass-panel" style={{ position: 'absolute', left: `${commentCoords.x}px`, top: `${commentCoords.y}px`, width: '240px', padding: '12px', borderRadius: '10px', zIndex: 1000, border: '1px solid hsl(var(--border-light))', transform: 'translate(10px, -50%)', pointerEvents: 'auto' }}>
                <h4 style={{ fontSize: '12px', fontWeight: '600', marginBottom: '8px' }}>Drop feedback pin</h4>
                <form onSubmit={handlePostComment} style={{ display: 'flex', gap: '6px' }}>
                  <input type="text" className="form-input" placeholder="Type comments..." value={newCommentVal} onChange={e => setNewCommentVal(e.target.value)} required style={{ fontSize: '12px', padding: '6px 8px', flex: 1 }} />
                  <button type="submit" className="btn btn-primary" style={{ padding: '6px 10px' }}><Send size={12} /></button>
                </form>
              </div>
            )}

            {/* Comment thread replies */}
            {selectedCommentId && (
              (() => {
                const thread = comments.find(c => c.id === selectedCommentId);
                if (!thread) return null;
                return (
                  <div className="glass-panel" style={{ position: 'absolute', left: `${thread.x}px`, top: `${thread.y}px`, width: '280px', padding: '16px', borderRadius: '12px', zIndex: 1000, border: '1px solid hsl(var(--border-light))', transform: 'translate(15px, -50%)', pointerEvents: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '260px', overflowY: 'auto' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '6px' }}>
                      <span style={{ fontSize: '11px', color: 'hsl(var(--text-muted))' }}>Comment thread @{thread.authorName}</span>
                      <button onClick={() => resolveComment(thread.id)} className="btn btn-ghost" style={{ padding: '2px 6px', fontSize: '10px', color: 'hsl(var(--accent-teal))', gap: '3px' }}><Check size={10} /> Resolve</button>
                    </div>
                    <div style={{ fontSize: '13px', background: 'rgba(255,255,255,0.02)', padding: '8px 10px', borderRadius: '6px' }}>{thread.text}</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {thread.replies?.map((r, i) => (
                        <div key={i} style={{ fontSize: '12px', paddingLeft: '10px', borderLeft: '2px solid rgba(255,255,255,0.08)' }}>
                          <span style={{ fontWeight: '600', color: 'white', marginRight: '4px' }}>{r.authorName}:</span>
                          <span style={{ color: 'hsl(var(--text-secondary))' }}>{r.text}</span>
                        </div>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '6px' }}>
                      <input type="text" className="form-input" placeholder="Reply thread..." value={commentReplyText} onChange={e => setCommentReplyText(e.target.value)} style={{ fontSize: '12px', padding: '6px 8px', flex: 1 }} />
                      <button onClick={() => handlePostReply(thread.id)} className="btn btn-primary" style={{ padding: '6px 10px' }}><Send size={12} /></button>
                    </div>
                  </div>
                );
              })()
            )}

          </div>

          {/* Precision Rulers and Floating Canvas HUD Overlay */}
          {canvasMode !== 'director' && renderHorizontalRuler()}
          {canvasMode !== 'director' && renderVerticalRuler()}
          {canvasMode !== 'director' && renderCanvasHUD()}

        </main>

        {/* C. CENTER VOID INTELLIGENCE PANEL (Tabs console for Region segments, OpenAI pipelines, Tech Pack tables) */}
        <aside className="glass-panel animate-fade-in" style={{ width: '380px', borderLeft: '1px solid hsl(var(--border-light))', display: 'flex', flexDirection: 'column', height: '100%', background: 'rgba(15,17,26,0.92)', zIndex: 4 }}>
          
          {/* Tabs Selector Header */}
          <div style={{ display: 'flex', borderBottom: '1px solid hsl(var(--border-light))', background: 'hsl(var(--bg-main))' }}>
            <button onClick={() => setVoidActiveTab('region')} style={{ flex: 1, padding: '12px 6px', fontSize: '11px', fontWeight: '600', borderBottom: voidActiveTab === 'region' ? '2px solid #6366f1' : '2px solid transparent', color: voidActiveTab === 'region' ? 'white' : 'hsl(var(--text-muted))', cursor: 'pointer', background: 'none', borderTop: 'none', borderLeft: 'none', borderRight: 'none' }} className="flex-center">SEGMENTATION</button>
            <button onClick={() => setVoidActiveTab('ai')} style={{ flex: 1, padding: '12px 6px', fontSize: '11px', fontWeight: '600', borderBottom: voidActiveTab === 'ai' ? '2px solid #6366f1' : '2px solid transparent', color: voidActiveTab === 'ai' ? 'white' : 'hsl(var(--text-muted))', cursor: 'pointer', background: 'none', borderTop: 'none', borderLeft: 'none', borderRight: 'none' }} className="flex-center">AI GENERATE</button>
            <button onClick={() => setVoidActiveTab('techpack')} style={{ flex: 1, padding: '12px 6px', fontSize: '11px', fontWeight: '600', borderBottom: voidActiveTab === 'techpack' ? '2px solid #14b8a6' : '2px solid transparent', color: voidActiveTab === 'techpack' ? 'white' : 'hsl(var(--text-muted))', cursor: 'pointer', background: 'none', borderTop: 'none', borderLeft: 'none', borderRight: 'none' }} className="flex-center">TECH PACK</button>
            <button onClick={() => setVoidActiveTab('director')} style={{ flex: 1, padding: '12px 6px', fontSize: '11px', fontWeight: '600', borderBottom: voidActiveTab === 'director' ? '2px solid #fda4af' : '2px solid transparent', color: voidActiveTab === 'director' ? 'white' : 'hsl(var(--text-muted))', cursor: 'pointer', background: 'none', borderTop: 'none', borderLeft: 'none', borderRight: 'none' }} className="flex-center">LOOKBOOK</button>
          </div>

          <div style={{ flex: 1, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            {/* TAB 1: GARMENT REGION MAPPING */}
            {voidActiveTab === 'region' && (
              <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <h4 style={{ fontSize: '13px', fontWeight: '600', color: 'white' }}>Garment Region Segments</h4>
                  <p style={{ fontSize: '11px', color: 'hsl(var(--text-muted))', marginTop: '4px' }}>Divide silhouettes into regions to easily map fabric materials and synchronise mirrored edits.</p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {[
                    { id: 'front-panel', name: '👕 Front Body Panel', matches: activePage?.layers.filter(l => l.regionId === 'front-panel').length || 0 },
                    { id: 'left-sleeve', name: '🧥 Left Sleeve Contour', matches: activePage?.layers.filter(l => l.regionId === 'left-sleeve').length || 0 },
                    { id: 'right-sleeve', name: '🧥 Right Sleeve Contour', matches: activePage?.layers.filter(l => l.regionId === 'right-sleeve').length || 0 },
                    { id: 'hood', name: '🧢 Hood Mesh Outline', matches: activePage?.layers.filter(l => l.regionId === 'hood').length || 0 },
                    { id: 'pocket', name: '👜 Kangaroo Pocket', matches: activePage?.layers.filter(l => l.regionId === 'pocket').length || 0 }
                  ].map(region => (
                    <div 
                      key={region.id}
                      onClick={() => {
                        const target = activePage?.layers.find(l => l.regionId === region.id);
                        if (target) setSelectedLayerId(target.id);
                      }}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: '8px', 
                        background: selectedLayer?.regionId === region.id ? 'rgba(99,102,241,0.1)' : 'rgba(255,255,255,0.02)',
                        border: selectedLayer?.regionId === region.id ? '1px solid #6366f1' : '1px solid rgba(255,255,255,0.04)',
                        cursor: 'pointer', fontSize: '12px'
                      }}
                    >
                      <span style={{ fontWeight: '500' }}>{region.name}</span>
                      <span style={{ fontSize: '10px', background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: '10px', color: 'hsl(var(--text-muted))' }}>{region.matches} vectors mapped</span>
                    </div>
                  ))}
                </div>

                {selectedLayer && (
                  <div style={{ borderTop: '1px solid hsl(var(--border-light))', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <span style={{ fontSize: '11px', fontWeight: '600', color: 'hsl(var(--text-secondary))', textTransform: 'uppercase' }}>Map Layer to Region</span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <select 
                        className="form-input" 
                        value={selectedLayer.regionId || ''} 
                        onChange={e => updateLayer(selectedLayer.id, { regionId: e.target.value })}
                        style={{ flex: 1, padding: '6px', fontSize: '12px' }}
                      >
                        <option value="">None / Unassigned</option>
                        <option value="front-panel">Front Body Panel</option>
                        <option value="left-sleeve">Left Sleeve Contour</option>
                        <option value="right-sleeve">Right Sleeve Contour</option>
                        <option value="hood">Hood Mesh Outline</option>
                        <option value="pocket">Kangaroo Pocket</option>
                      </select>
                      <button 
                        className="btn btn-secondary" 
                        onClick={() => updateLayer(selectedLayer.id, { isMirrored: !selectedLayer.isMirrored })}
                        style={{ padding: '6px 12px', fontSize: '11px', color: selectedLayer.isMirrored ? '#6366f1' : 'hsl(var(--text-muted))' }}
                      >
                        🪞 Mirrored
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: AI GENERATE CAD SILHOUETTES (OpenAI simulated prompt layering) */}
            {voidActiveTab === 'ai' && (
              <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <h4 style={{ fontSize: '13px', fontWeight: '600', color: 'white' }}>AI Generative CAD Sketcher</h4>
                  <p style={{ fontSize: '11px', color: 'hsl(var(--text-muted))', marginTop: '4px' }}>Submit a professional style prompt. The AI will generate structured flat sketch panels, stitch seams, measurement annotations, and dynamic BOM grids.</p>
                </div>

                <div className="form-group">
                  <textarea 
                    className="form-input" 
                    rows="3" 
                    placeholder="e.g. Create oversized streetwear hoodie with front kangaroo pocket, flatlock seams, and sizing specs" 
                    value={aiPromptText}
                    onChange={e => setAiPromptText(e.target.value)}
                    style={{ resize: 'none', fontSize: '12px', lineHeight: '1.4' }}
                  />
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button 
                    onClick={handleAIGenerateFlat} 
                    disabled={aiGenerating || !aiPromptText}
                    className="btn btn-primary"
                    style={{ flex: 1, fontSize: '12px', padding: '10px', background: 'linear-gradient(135deg, #6366f1, #9333ea)' }}
                  >
                    {aiGenerating ? (
                      <div style={{ width: '16px', height: '16px', border: '2px solid white', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.6s linear infinite' }} />
                    ) : (
                      <>
                        <Sparkles size={13} />
                        <span>Generate Flat Silhouette</span>
                      </>
                    )}
                  </button>
                  
                  {selectedLayerId && (
                    <button 
                      onClick={handleAIModifyFlat} 
                      disabled={aiGenerating || !aiPromptText}
                      className="btn btn-secondary"
                      style={{ fontSize: '12px', padding: '10px' }}
                      title="Modify Selected Region Layer"
                    >
                      <span>Modify Region</span>
                    </button>
                  )}
                </div>

                {/* Prompt presets */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', borderTop: '1px solid hsl(var(--border-light))', paddingTop: '16px' }}>
                  <span style={{ fontSize: '11px', color: 'hsl(var(--text-muted))', fontWeight: '600', textTransform: 'uppercase' }}>Popular CAD Presets</span>
                  {[
                    'Oversized heavy fleece streetwear hoodie',
                    'Double-breasted LAMBSKIN LEATHER jacket CB neck zip',
                    'Basic Boxy Tee Albini cotton specs'
                  ].map((preset, idx) => (
                    <button 
                      key={idx}
                      onClick={() => setAiPromptText(preset)}
                      style={{ background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(255,255,255,0.03)', borderRadius: '6px', padding: '6px 10px', fontSize: '11px', color: 'hsl(var(--text-secondary))', textAlign: 'left', cursor: 'pointer' }}
                      className="hover:text-white hover:border-indigo-500"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: TECH PACK SPECIFICATION TABLES (BOM, POM measurements sheets) */}
            {voidActiveTab === 'techpack' && (
              <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                
                {/* BOM list spreadsheet */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <h4 style={{ fontSize: '12px', fontWeight: '600', color: 'white', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Material BOM Spec Sheet</h4>
                    <button onClick={() => addBomItem('fabric')} className="btn btn-ghost" style={{ padding: '2px 6px', fontSize: '10px', color: '#14b8a6' }}>+ Row</button>
                  </div>
                  
                  <div style={{ overflowX: 'auto', border: '1px solid hsl(var(--border-light))', borderRadius: '6px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid hsl(var(--border-light))' }}>
                          <th style={{ padding: '6px' }}>Trim / Fabric Spec</th>
                          <th style={{ padding: '6px' }}>Supplier</th>
                          <th style={{ padding: '6px' }}>Cost</th>
                          <th style={{ padding: '6px' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bomList.length === 0 ? (
                          <tr>
                            <td colSpan="4" style={{ padding: '12px', textAlign: 'center', color: 'hsl(var(--text-muted))', fontStyle: 'italic' }}>BOM Table empty</td>
                          </tr>
                        ) : (
                          bomList.map(item => (
                            <tr key={item.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                              <td style={{ padding: '4px' }}><input type="text" value={item.itemName} onChange={e => updateBomItem(item.id, { itemName: e.target.value })} style={{ background: 'none', border: 'none', color: 'white', width: '100%', fontSize: '11px' }} /></td>
                              <td style={{ padding: '4px' }}><input type="text" value={item.supplier} onChange={e => updateBomItem(item.id, { supplier: e.target.value })} style={{ background: 'none', border: 'none', color: 'hsl(var(--text-muted))', width: '100%', fontSize: '11px' }} /></td>
                              <td style={{ padding: '4px' }}><input type="number" value={item.unitCost} onChange={e => updateBomItem(item.id, { unitCost: parseFloat(e.target.value) || 0 })} style={{ background: 'none', border: 'none', color: '#14b8a6', width: '40px', fontSize: '11px' }} /></td>
                              <td style={{ padding: '4px', textAlign: 'center' }}><button onClick={() => deleteBomItem(item.id)} style={{ background: 'none', border: 'none', color: 'hsl(var(--text-muted))', cursor: 'pointer' }}><Trash2 size={10} /></button></td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Sizing measurements table */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <h4 style={{ fontSize: '12px', fontWeight: '600', color: 'white', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Point of Measurement (POM) Sizing</h4>
                    <button onClick={addMeasurementRow} className="btn btn-ghost" style={{ padding: '2px 6px', fontSize: '10px', color: '#14b8a6' }}>+ Row</button>
                  </div>
                  
                  <div style={{ overflowX: 'auto', border: '1px solid hsl(var(--border-light))', borderRadius: '6px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid hsl(var(--border-light))' }}>
                          <th style={{ padding: '6px' }}>Measurement Point</th>
                          <th style={{ padding: '6px' }}>Tol</th>
                          <th style={{ padding: '6px' }}>S</th>
                          <th style={{ padding: '6px' }}>M</th>
                          <th style={{ padding: '6px' }}>L</th>
                          <th style={{ padding: '6px', width: '16px' }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {measurementsTable.length === 0 ? (
                          <tr>
                            <td colSpan="6" style={{ padding: '12px', textAlign: 'center', color: 'hsl(var(--text-muted))', fontStyle: 'italic' }}>No size metrics registered</td>
                          </tr>
                        ) : (
                          measurementsTable.map(row => (
                            <tr key={row.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                              <td style={{ padding: '4px' }}><input type="text" value={row.pom} onChange={e => updateMeasurementRow(row.id, { pom: e.target.value })} style={{ background: 'none', border: 'none', color: 'white', width: '100%', fontSize: '11px' }} /></td>
                              <td style={{ padding: '4px' }}><input type="text" value={row.tolerance} onChange={e => updateMeasurementRow(row.id, { tolerance: e.target.value })} style={{ background: 'none', border: 'none', color: 'hsl(var(--text-muted))', width: '100%', fontSize: '11px' }} /></td>
                              <td style={{ padding: '4px' }}><input type="number" value={row.sizeS} onChange={e => updateMeasurementRow(row.id, { sizeS: parseInt(e.target.value) || 0 })} style={{ background: 'none', border: 'none', color: 'white', width: '24px', fontSize: '11px' }} /></td>
                              <td style={{ padding: '4px' }}><input type="number" value={row.sizeM} onChange={e => updateMeasurementRow(row.id, { sizeM: parseInt(e.target.value) || 0 })} style={{ background: 'none', border: 'none', color: 'white', width: '24px', fontSize: '11px' }} /></td>
                              <td style={{ padding: '4px' }}><input type="number" value={row.sizeL} onChange={e => updateMeasurementRow(row.id, { sizeL: parseInt(e.target.value) || 0 })} style={{ background: 'none', border: 'none', color: 'white', width: '24px', fontSize: '11px' }} /></td>
                              <td style={{ padding: '4px' }}><button onClick={() => deleteMeasurementRow(row.id)} style={{ background: 'none', border: 'none', color: 'hsl(var(--text-muted))', cursor: 'pointer' }}><Trash2 size={10} /></button></td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>
            )}

            {/* TAB 4: DIRECTOR PRESENTATION LOOKBOOK MODE */}
            {voidActiveTab === 'director' && (
              <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                <div>
                  <h4 style={{ fontSize: '13px', fontWeight: '600', color: 'white' }}>Director Presentation Suite</h4>
                  <p style={{ fontSize: '11px', color: 'hsl(var(--text-muted))', marginTop: '4px' }}>Toggle lookbook perspectives, rotate sketches dynamically, and swap realistic showcase lighting filters.</p>
                </div>

                {/* cinematic rotations */}
                <div className="form-group">
                  <label className="form-label" style={{ display: 'flex', justifyBetween: 'space-between' }}>
                    <span>Model Rotation angle</span>
                    <span style={{ color: '#fda4af' }}>{directorRotation}°</span>
                  </label>
                  <input 
                    type="range" min="-180" max="180" step="5" 
                    className="form-input" 
                    value={directorRotation} 
                    onChange={e => setDirectorRotation(parseInt(e.target.value))} 
                    style={{ padding: '4px' }}
                  />
                </div>

                {/* lighting presets */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label className="form-label">Lookbook Lighting filters</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    {[
                      { id: 'studio', name: '💡 Studio neutral' },
                      { id: 'cinematic', name: '🎬 Cinematic shadow' },
                      { id: 'neon', name: '🟣 Neon glow' }
                    ].map(light => (
                      <button
                        key={light.id}
                        onClick={() => setDirectorLighting(light.id)}
                        className="btn"
                        style={{
                          fontSize: '11px', padding: '8px', borderRadius: '6px',
                          background: directorLighting === light.id ? 'hsl(var(--bg-hover))' : 'rgba(255,255,255,0.02)',
                          border: directorLighting === light.id ? '1px solid #fda4af' : '1px solid rgba(255,255,255,0.04)',
                          color: directorLighting === light.id ? 'white' : 'hsl(var(--text-secondary))'
                        }}
                      >
                        {light.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Slideshow Presentation toggle */}
                <button 
                  className="btn btn-primary"
                  onClick={() => {
                    setCanvasMode('director');
                    // Automatically trigger a cinematic rotation slide
                    let angle = 0;
                    const interval = setInterval(() => {
                      angle += 10;
                      setDirectorRotation(angle % 360 - 180);
                      if (angle >= 360) clearInterval(interval);
                    }, 50);
                  }}
                  style={{ width: '100%', padding: '10px', fontSize: '12px', background: 'linear-gradient(135deg, #fda4af, #f43f5e)' }}
                >
                  <Maximize2 size={13} style={{ marginRight: '6px' }} />
                  <span>Run Lookbook Slideshow</span>
                </button>
              </div>
            )}

          </div>

        </aside>

        {/* D. RIGHT COLLAPSIBLE INSPECTOR PANEL: Transform, Grading & Colorway presets */}
        {canvasMode !== 'director' && (
          <aside className="glass-panel" style={{ width: '280px', borderLeft: '1px solid hsl(var(--border-light))', display: 'flex', flexDirection: 'column', height: '100%', overflowY: 'auto' }}>
            
            {selectedLayer ? (
              <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                
                {/* 1. Transforming geometry */}
                <div>
                  <span style={{ fontSize: '11px', fontWeight: '600', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Geometry Transform</span>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '10px' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}><label className="form-label">Position X</label><input type="number" className="form-input" value={selectedLayer.x} onChange={e => updateLayer(selectedLayer.id, { x: parseInt(e.target.value) || 0 })} disabled={selectedLayer.locked} /></div>
                    <div className="form-group" style={{ marginBottom: 0 }}><label className="form-label">Position Y</label><input type="number" className="form-input" value={selectedLayer.y} onChange={e => updateLayer(selectedLayer.id, { y: parseInt(e.target.value) || 0 })} disabled={selectedLayer.locked} /></div>
                    <div className="form-group" style={{ marginBottom: 0 }}><label className="form-label">Width</label><input type="number" className="form-input" value={selectedLayer.width} onChange={e => updateLayer(selectedLayer.id, { width: parseInt(e.target.value) || 0 })} disabled={selectedLayer.locked} /></div>
                    <div className="form-group" style={{ marginBottom: 0 }}><label className="form-label">Height</label><input type="number" className="form-input" value={selectedLayer.height} onChange={e => updateLayer(selectedLayer.id, { height: parseInt(e.target.value) || 0 })} disabled={selectedLayer.locked} /></div>
                  </div>
                </div>

                {/* Auto-Layout Frame Settings */}
                {selectedLayer.type === 'rect' && (
                  <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <span style={{ fontSize: '11px', fontWeight: '600', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Auto Layout Frame</span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                        <span>Enable Auto Layout</span>
                        <input type="checkbox" checked={selectedLayer.isAutoLayout || false} onChange={e => updateLayer(selectedLayer.id, { isAutoLayout: e.target.checked })} />
                      </label>
                      
                      {selectedLayer.isAutoLayout && (
                        <>
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label">Direction</label>
                            <select className="form-input" value={selectedLayer.layoutDirection || 'horizontal'} onChange={e => updateLayer(selectedLayer.id, { layoutDirection: e.target.value })} style={{ padding: '6px', fontSize: '11px' }}>
                              <option value="horizontal">Horizontal (Row)</option>
                              <option value="vertical">Vertical (Column)</option>
                            </select>
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                            <div className="form-group" style={{ marginBottom: 0 }}>
                              <label className="form-label">Gap (px)</label>
                              <input type="number" className="form-input" value={selectedLayer.layoutGap || 10} onChange={e => {
                                const gapVal = parseInt(e.target.value) || 0;
                                updateLayer(selectedLayer.id, { layoutGap: gapVal });
                                
                                // Auto Layout positioning logic
                                const page = pages.find(p => p.id === activePageId);
                                const children = page?.layers.filter(l => l.parentId === selectedLayer.id) || [];
                                let offset = selectedLayer.layoutPadding || 10;
                                children.forEach(child => {
                                  if (selectedLayer.layoutDirection === 'vertical') {
                                    updateLayer(child.id, { x: selectedLayer.x + (selectedLayer.layoutPadding || 10), y: selectedLayer.y + offset }, false);
                                    offset += child.height + gapVal;
                                  } else {
                                    updateLayer(child.id, { x: selectedLayer.x + offset, y: selectedLayer.y + (selectedLayer.layoutPadding || 10) }, false);
                                    offset += child.width + gapVal;
                                  }
                                });
                              }} />
                            </div>
                            <div className="form-group" style={{ marginBottom: 0 }}>
                              <label className="form-label">Padding (px)</label>
                              <input type="number" className="form-input" value={selectedLayer.layoutPadding || 10} onChange={e => updateLayer(selectedLayer.id, { layoutPadding: parseInt(e.target.value) || 0 })} />
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Bézier Direct Node Properties */}
                {activeTool === 'node' && (
                  <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <span style={{ fontSize: '11px', fontWeight: '600', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Anchor Point Properties</span>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <button 
                        className="btn" 
                        style={{ padding: '6px', fontSize: '11px', background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)', color: '#818cf8', width: '100%' }}
                        onClick={() => {
                          const page = pages.find(p => p.id === activePageId);
                          const layer = page?.layers.find(l => l.id === nodeEditingLayerId);
                          if (layer) {
                            updateLayer(nodeEditingLayerId, { isCurve: !layer.isCurve }, true);
                          }
                        }}
                      >
                        ➰ Toggle Straight / Curved Path
                      </button>

                      {selectedNodeIndex !== null && (
                        <button 
                          className="btn" 
                          style={{ padding: '6px', fontSize: '11px', background: 'rgba(20,184,166,0.08)', border: '1px solid rgba(20,184,166,0.2)', color: '#14b8a6', width: '100%' }}
                          onClick={() => {
                            if (!nodeEditingLayerId || selectedNodeIndex === null) return;
                            const page = pages.find(p => p.id === activePageId);
                            const layer = page?.layers.find(l => l.id === nodeEditingLayerId);
                            if (!layer || !layer.points) return;
                            
                            const newPts = [...layer.points];
                            const idx = selectedNodeIndex;
                            if (idx >= 2 && idx < newPts.length - 2) {
                              const prevX = newPts[idx-2];
                              const prevY = newPts[idx-1];
                              const nextX = newPts[idx+2];
                              const nextY = newPts[idx+3];
                              
                              newPts[idx] = Math.round((prevX + nextX) / 2);
                              newPts[idx+1] = Math.round((prevY + nextY) / 2);
                              updateLayer(nodeEditingLayerId, { points: newPts, isCurve: true }, true);
                              confetti({ particleCount: 30, spread: 20 });
                            }
                          }}
                        >
                          ✨ Collinear Smooth Node
                        </button>
                      )}

                      <button 
                        className="btn" 
                        style={{ padding: '6px', fontSize: '11px', background: 'rgba(253,164,175,0.08)', border: '1px solid rgba(253,164,175,0.2)', color: '#fda4af', width: '100%' }}
                        onClick={() => {
                          const page = pages.find(p => p.id === activePageId);
                          const layer = page?.layers.find(l => l.id === nodeEditingLayerId || l.id === selectedLayerId);
                          if (!layer || !layer.points || layer.points.length <= 4) return;
                          
                          const pts = layer.points;
                          const smoothed = [pts[0], pts[1]];
                          
                          for (let i = 2; i < pts.length - 2; i += 2) {
                            const prevX = pts[i-2];
                            const prevY = pts[i-1];
                            const currX = pts[i];
                            const currY = pts[i+1];
                            const nextX = pts[i+2];
                            const nextY = pts[i+3];
                            
                            const area = Math.abs(currX * (nextY - prevY) + nextX * (prevY - currY) + prevX * (currY - nextY)) / 2;
                            const dist = Math.sqrt(Math.pow(nextX - prevX, 2) + Math.pow(nextY - prevY, 2));
                            const height = dist === 0 ? 0 : area / dist;
                            
                            if (height > 3) {
                              smoothed.push(currX, currY);
                            }
                          }
                          smoothed.push(pts[pts.length - 2], pts[pts.length - 1]);
                          
                          updateLayer(layer.id, { points: smoothed, isCurve: true }, true);
                          confetti({ particleCount: 40, spread: 30 });
                        }}
                      >
                        🧼 Reduce / Smooth Jagged Points
                      </button>

                      {selectedNodeIndex !== null && (
                        <button className="btn btn-secondary" style={{ padding: '6px', fontSize: '11px', background: 'rgba(244,63,94,0.08)', border: '1px solid rgba(244,63,94,0.2)', color: '#ff6b84', width: '100%', marginTop: '4px' }} onClick={() => {
                          const page = pages.find(p => p.id === activePageId);
                          const layer = page?.layers.find(l => l.id === nodeEditingLayerId);
                          if (layer && layer.points && layer.points.length > 4) {
                            const newPts = [...layer.points];
                            newPts.splice(selectedNodeIndex, 2);
                            updateLayer(nodeEditingLayerId, { points: newPts }, true);
                            setSelectedNodeIndex(null);
                          }
                        }}>
                          🗑️ Delete Selected Anchor
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Opacity, Shadow, and Visual Blurs (Figma style stylings) */}
                <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <span style={{ fontSize: '11px', fontWeight: '600', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Fills & Effects</span>
                  
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Opacity</span>
                      <span>{Math.round((selectedLayer.opacity || 1) * 100)}%</span>
                    </label>
                    <input type="range" min="0" max="1" step="0.05" value={selectedLayer.opacity || 1} onChange={e => updateLayer(selectedLayer.id, { opacity: parseFloat(e.target.value) })} style={{ padding: 0 }} />
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Gradient fills</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                      <button className="btn" style={{ padding: '4px', fontSize: '10px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', color: '#818cf8' }} onClick={() => updateLayer(selectedLayer.id, { fill: 'linear-gradient(135deg, #6366f1, #3b82f6)' })}>Linear Indigo</button>
                      <button className="btn" style={{ padding: '4px', fontSize: '10px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', color: '#fda4af' }} onClick={() => updateLayer(selectedLayer.id, { fill: 'radial-gradient(circle, #fda4af, #f43f5e)' })}>Radial Rose</button>
                    </div>
                  </div>
                </div>

                {/* 2. Pattern Sizing & Grading scales */}
                <div>
                  <span style={{ fontSize: '11px', fontWeight: '600', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px', display: 'block' }}>Pattern Size Grading</span>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '4px' }}>
                    {['XS', 'S', 'M', 'L', 'XL', 'XXL'].map(size => (
                      <button
                        key={size}
                        onClick={() => applySizeGrading(size)}
                        style={{
                          padding: '6px 0', fontSize: '10px', fontWeight: 'bold', borderRadius: '4px', cursor: 'pointer',
                          background: activeGradingSize === size ? '#6366f1' : 'rgba(255,255,255,0.02)',
                          border: activeGradingSize === size ? '1px solid #6366f1' : '1px solid rgba(255,255,255,0.05)',
                          color: 'white'
                        }}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. Vector colorway systems */}
                <div>
                  <span style={{ fontSize: '11px', fontWeight: '600', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px', display: 'block' }}>Colorway Variations</span>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    {[
                      { id: 'core', name: '🔘 Core Black', color: '#6366f1' },
                      { id: 'neon', name: '🟣 Neon Street', color: '#14b8a6' },
                      { id: 'pastel', name: '🌸 Pastel Mini', color: '#fda4af' },
                      { id: 'monochrome', name: '⚫ Grey Urban', color: '#cccccc' }
                    ].map(col => (
                      <button
                        key={col.id}
                        onClick={() => applyColorway(col.id)}
                        className="btn"
                        style={{
                          fontSize: '11px', padding: '8px', borderRadius: '6px', justifyBetween: 'flex-start',
                          background: activeColorway === col.id ? 'hsl(var(--bg-hover))' : 'rgba(255,255,255,0.01)',
                          border: activeColorway === col.id ? `1px solid ${col.color}` : '1px solid rgba(255,255,255,0.04)',
                          color: activeColorway === col.id ? 'white' : 'hsl(var(--text-secondary))',
                          gap: '6px'
                        }}
                      >
                        <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: col.color }} />
                        <span>{col.name.split(' ')[1]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4. Textiles fill swatches */}
                <div>
                  <span style={{ fontSize: '11px', fontWeight: '600', color: 'hsl(var(--text-muted))', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '10px', display: 'block' }}>Material intelligence</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label className="form-label">Color fill Hex</label>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <input type="color" value={selectedLayer.fill.startsWith('#') ? selectedLayer.fill : '#ffffff'} onChange={e => updateLayer(selectedLayer.id, { fill: e.target.value })} style={{ width: '36px', height: '36px', border: 'none', background: 'none', cursor: 'pointer' }} />
                        <input type="text" className="form-input" value={selectedLayer.fill} onChange={e => updateLayer(selectedLayer.id, { fill: e.target.value })} style={{ flex: 1, fontSize: '13px' }} />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label className="form-label">Fabric Scanner overlays</label>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                        <button onClick={() => updateLayer(selectedLayer.id, { fill: 'repeating-linear-gradient(45deg, #111, #111 4px, #222 4px, #222 8px)', name: `${selectedLayer.name.split(' (')[0]} (Charcoal Tweed)` })} title="Charcoal Tweed" style={{ height: '32px', background: 'repeating-linear-gradient(45deg, #111, #111 4px, #222 4px, #222 8px)', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer' }} />
                        <button onClick={() => updateLayer(selectedLayer.id, { fill: '#1d4ed8', name: `${selectedLayer.name.split(' (')[0]} (Indigo Denim)` })} title="Indigo Denim" style={{ height: '32px', background: '#1d4ed8', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer' }} />
                        <button onClick={() => updateLayer(selectedLayer.id, { fill: '#b91c1c', name: `${selectedLayer.name.split(' (')[0]} (Red Wool)` })} title="Red Wool" style={{ height: '32px', background: '#b91c1c', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer' }} />
                        <button onClick={() => updateLayer(selectedLayer.id, { fill: '#78350f', name: `${selectedLayer.name.split(' (')[0]} (Brown Leather)` })} title="Brown Leather" style={{ height: '32px', background: '#78350f', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer' }} />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div className="form-group" style={{ marginBottom: 0 }}><label className="form-label">Outline Color</label><input type="color" value={selectedLayer.stroke} onChange={e => updateLayer(selectedLayer.id, { stroke: e.target.value })} style={{ width: '100%', height: '34px', border: 'none', background: 'none', cursor: 'pointer' }} /></div>
                      <div className="form-group" style={{ marginBottom: 0 }}><label className="form-label">Stroke Width</label><input type="number" className="form-input" value={selectedLayer.strokeWidth} onChange={e => updateLayer(selectedLayer.id, { strokeWidth: parseInt(e.target.value) || 0 })} /></div>
                    </div>

                    {/* Stitches/seams visual type editor */}
                    {selectedLayer.type === 'seam' && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '10px' }}>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label className="form-label">Seam Type</label>
                          <select className="form-input" value={selectedLayer.seamType || 'none'} onChange={e => updateLayer(selectedLayer.id, { seamType: e.target.value })} style={{ padding: '6px', fontSize: '11px' }}>
                            <option value="none">Plain Seam</option>
                            <option value="single">Single Stitch</option>
                            <option value="double">Double Stitch</option>
                            <option value="flatlock">Flatlock Seam</option>
                            <option value="overlock">Overlock Seam</option>
                          </select>
                        </div>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label className="form-label">Stitch pattern</label>
                          <select className="form-input" value={selectedLayer.stitchPattern || 'solid'} onChange={e => updateLayer(selectedLayer.id, { stitchPattern: e.target.value })} style={{ padding: '6px', fontSize: '11px' }}>
                            <option value="solid">Solid Line</option>
                            <option value="dashed">Dashed Line</option>
                            <option value="dotted">Dotted Line</option>
                          </select>
                        </div>
                      </div>
                    )}

                  </div>
                </div>

              </div>
            ) : (
              <div className="flex-center" style={{ height: '300px', flexDirection: 'column', gap: '10px', padding: '30px', textAlign: 'center' }}>
                <span style={{ fontSize: '24px' }}>📐</span>
                <span style={{ fontSize: '13px', fontWeight: '500', color: 'white' }}>Properties Inspector</span>
                <span style={{ fontSize: '11px', color: 'hsl(var(--text-muted))', lineHeight: '1.4' }}>Select any garment vector panel or seam line in the sketch grid to access transforms, XS-XXL size grading ratios, or colorway variations.</span>
              </div>
            )}

          </aside>
        )}

      </div>

      {/* 3. BOTTOM TIMELINE VERSION TIMELINE FOOTER */}
      {canvasMode !== 'director' && (
        <footer className="glass-panel" style={{ height: '70px', borderTop: '1px solid hsl(var(--border-light))', display: 'flex', alignItems: 'center', padding: '0 20px', justifyContent: 'space-between', zIndex: 10 }}>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <button className="btn btn-ghost" onClick={() => setShowSnapshotModal(true)} style={{ padding: '6px 12px', fontSize: '11px', gap: '6px' }}>
              <Clock size={13} />
              <span>Create Named Version</span>
            </button>
          </div>

          <div style={{ flex: 1, display: 'flex', alignItems: 'center', overflowX: 'auto', padding: '0 40px', gap: '24px' }}>
            <span style={{ fontSize: '10px', color: 'hsl(var(--text-muted))', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>History Snapshot Slider:</span>
            
            {historyList.length === 0 ? (
              <span style={{ fontSize: '11px', color: 'hsl(var(--text-muted))', fontStyle: 'italic' }}>No snapshots recorded.</span>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                {historyList.slice(0, 5).reverse().map((hist) => (
                  <div 
                    key={hist._id}
                    onClick={() => restoreVersion(hist._id)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer',
                      background: 'rgba(255,255,255,0.02)', padding: '5px 10px', borderRadius: '20px',
                      border: '1px solid rgba(255,255,255,0.05)', whiteSpace: 'nowrap'
                    }}
                    className="hover:border-indigo-500"
                    title={`Commit by @${hist.author?.username}. Click to revert.`}
                  >
                    <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: hist.isNamed ? '#6366f1' : 'hsl(var(--text-muted))' }} />
                    <span style={{ fontSize: '11px', fontWeight: '500', color: 'white' }}>{hist.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

        </footer>
      )}

      {/* Snapshot Modal */}
      {showSnapshotModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Clock size={16} /><span>Save History Version</span></h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowSnapshotModal(false)}>✕</button>
            </div>
            <form onSubmit={handleSaveSnapshot}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Version Name</label>
                  <input type="text" className="form-input" placeholder="e.g. Sleeves Redefined / V1.0 Draft" value={snapshotName} onChange={e => setSnapshotName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Description / Design notes</label>
                  <textarea className="form-input" rows="3" placeholder="Explain what changes were made in this version..." value={snapshotDesc} onChange={e => setSnapshotDesc(e.target.value)} style={{ resize: 'none' }} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setShowSnapshotModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Commit Snapshot</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Onboarding Guide Modal */}
      {showOnboarding && (
        <div className="modal-overlay" style={{ zIndex: 1000 }}>
          <div className="modal-content" style={{ maxWidth: '850px', width: '100%', padding: 0, overflow: 'hidden', background: '#090a0f', border: '1px solid rgba(255,255,255,0.08)' }}>
            
            {/* Header banner */}
            <div style={{ padding: '24px 32px', background: 'radial-gradient(circle at 0% 0%, #1e1b4b 0%, #090a0f 70%)', borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className="flex-center" style={{ width: '36px', height: '36px', background: 'linear-gradient(135deg, #6366f1, #3b82f6)', borderRadius: '8px', boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)' }}>
                  <Sparkles size={18} color="white" />
                </div>
                <div>
                  <h3 style={{ fontSize: '18px', fontWeight: '600', color: 'white', letterSpacing: '-0.3px' }}>VOID Fashion Workspace Guide</h3>
                  <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.5)', marginTop: '2px' }}>Learn how to sketch technical patterns, compile Tech Packs, and simulate AI designs in 60 seconds.</p>
                </div>
              </div>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowOnboarding(false)} style={{ color: 'rgba(255,255,255,0.6)', fontStyle: 'normal' }}>✕</button>
            </div>

            {/* Sidebar + Content layout */}
            <div style={{ display: 'flex', minHeight: '380px' }}>
              
              {/* Sidebar Tabs */}
              <div style={{ width: '220px', background: '#07080c', borderRight: '1px solid rgba(255,255,255,0.04)', padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <button 
                  type="button"
                  onClick={() => setOnboardingTab('sketching')} 
                  style={{
                    display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '10px 12px', border: 'none', borderRadius: '8px', textAlign: 'left', cursor: 'pointer',
                    background: onboardingTab === 'sketching' ? 'rgba(99,102,241,0.08)' : 'transparent',
                    color: onboardingTab === 'sketching' ? '#818cf8' : 'rgba(255,255,255,0.6)',
                    fontWeight: onboardingTab === 'sketching' ? '600' : '400', transition: '0.2s'
                  }}
                >
                  <PenTool size={14} />
                  <span style={{ fontSize: '12px' }}>1. Drawing & Seams</span>
                </button>

                <button 
                  type="button"
                  onClick={() => setOnboardingTab('ai')} 
                  style={{
                    display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '10px 12px', border: 'none', borderRadius: '8px', textAlign: 'left', cursor: 'pointer',
                    background: onboardingTab === 'ai' ? 'rgba(99,102,241,0.08)' : 'transparent',
                    color: onboardingTab === 'ai' ? '#818cf8' : 'rgba(255,255,255,0.6)',
                    fontWeight: onboardingTab === 'ai' ? '600' : '400', transition: '0.2s'
                  }}
                >
                  <Sparkles size={14} />
                  <span style={{ fontSize: '12px' }}>2. VOID AI Generator</span>
                </button>

                <button 
                  type="button"
                  onClick={() => setOnboardingTab('techpack')} 
                  style={{
                    display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '10px 12px', border: 'none', borderRadius: '8px', textAlign: 'left', cursor: 'pointer',
                    background: onboardingTab === 'techpack' ? 'rgba(99,102,241,0.08)' : 'transparent',
                    color: onboardingTab === 'techpack' ? '#818cf8' : 'rgba(255,255,255,0.6)',
                    fontWeight: onboardingTab === 'techpack' ? '600' : '400', transition: '0.2s'
                  }}
                >
                  <Table size={14} />
                  <span style={{ fontSize: '12px' }}>3. Tech Packs & Sizes</span>
                </button>

                <button 
                  type="button"
                  onClick={() => setOnboardingTab('director')} 
                  style={{
                    display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '10px 12px', border: 'none', borderRadius: '8px', textAlign: 'left', cursor: 'pointer',
                    background: onboardingTab === 'director' ? 'rgba(99,102,241,0.08)' : 'transparent',
                    color: onboardingTab === 'director' ? '#818cf8' : 'rgba(255,255,255,0.6)',
                    fontWeight: onboardingTab === 'director' ? '600' : '400', transition: '0.2s'
                  }}
                >
                  <Maximize2 size={14} />
                  <span style={{ fontSize: '12px' }}>4. Director 3D Lookbook</span>
                </button>
              </div>

              {/* Slide Content */}
              <div style={{ flex: 1, padding: '32px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                
                {onboardingTab === 'sketching' && (
                  <div>
                    <h4 style={{ fontSize: '16px', fontWeight: '600', color: 'white', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      🎨 Step 1: Draw Custom Vector Silhouettes & Seams
                    </h4>
                    <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.7)', lineHeight: '1.6', marginBottom: '18px' }}>
                      To draw your garments, locate the **Vertical Drawing Toolbar** on the left side of your screen:
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <span style={{ background: '#6366f1', color: 'white', fontWeight: 'bold', borderRadius: '4px', padding: '1px 6px', fontSize: '10px', marginTop: '2px' }}>A</span>
                        <div>
                          <strong style={{ color: 'white' }}>Select standard shapes or paths:</strong> Click the Circle, Square, or Text icons to place base contours.
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <span style={{ background: '#6366f1', color: 'white', fontWeight: 'bold', borderRadius: '4px', padding: '1px 6px', fontSize: '10px', marginTop: '2px' }}>B</span>
                        <div>
                          <strong style={{ color: 'white' }}>Pen Tool & Bézier Curves:</strong> Select the **Pen** or **Curve** tool. Click anywhere on the grid canvas to place points. Click your *first point* again (or press **Enter**) to seal the vector shape.
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <span style={{ background: '#6366f1', color: 'white', fontWeight: 'bold', borderRadius: '4px', padding: '1px 6px', fontSize: '10px', marginTop: '2px' }}>C</span>
                        <div>
                          <strong style={{ color: 'white' }}>Overlock & Double Stitches:</strong> Drag seam paths on top of the borders, and use the **Right Inspector Panel** to select dashed double lines, flatlock, or overlock seam stitch styling.
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {onboardingTab === 'ai' && (
                  <div>
                    <h4 style={{ fontSize: '16px', fontWeight: '600', color: 'white', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      ✨ Step 2: Instant AI Garment Outlines Generator
                    </h4>
                    <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.7)', lineHeight: '1.6', marginBottom: '18px' }}>
                      Don't have time to sketch outlines by hand? Use VOID's generative artificial intelligence fashion CAD compiler:
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <span style={{ background: '#818cf8', color: 'white', fontWeight: 'bold', borderRadius: '4px', padding: '1px 6px', fontSize: '10px', marginTop: '2px' }}>1</span>
                        <div>
                          <strong style={{ color: 'white' }}>Open the AI Console:</strong> Toggle the **Sparkles** icon on the left bar, or select the **AI Generator** tab inside the center dashboard console at the bottom.
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <span style={{ background: '#818cf8', color: 'white', fontWeight: 'bold', borderRadius: '4px', padding: '1px 6px', fontSize: '10px', marginTop: '2px' }}>2</span>
                        <div>
                          <strong style={{ color: 'white' }}>Prompt Textile Ideas:</strong> Enter style descriptions such as <code style={{ background: 'rgba(255,255,255,0.06)', padding: '2px 4px', borderRadius: '4px', color: '#fda4af' }}>"oversized streetwear hoodie"</code> or <code style={{ background: 'rgba(255,255,255,0.06)', padding: '2px 4px', borderRadius: '4px', color: '#fda4af' }}>"leather pilot jacket"</code>.
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <span style={{ background: '#818cf8', color: 'white', fontWeight: 'bold', borderRadius: '4px', padding: '1px 6px', fontSize: '10px', marginTop: '2px' }}>3</span>
                        <div>
                          <strong style={{ color: 'white' }}>Autopilot CAD Setup:</strong> Click **AI Generate**. In a few seconds, VOID will dynamically compile full vector sleeves, pockets, sewing stitches, spec measurement dimensions, and a Bill of Materials spreadsheet.
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {onboardingTab === 'techpack' && (
                  <div>
                    <h4 style={{ fontSize: '16px', fontWeight: '600', color: 'white', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      📊 Step 3: Tech Pack Specifications & Cost Sheets
                    </h4>
                    <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.7)', lineHeight: '1.6', marginBottom: '18px' }}>
                      For professional garment manufacturing, VOID packages all designs into standardized spreadsheets:
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <span style={{ background: '#14b8a6', color: 'white', fontWeight: 'bold', borderRadius: '4px', padding: '1px 6px', fontSize: '10px', marginTop: '2px' }}>A</span>
                        <div>
                          <strong style={{ color: 'white' }}>Switch Workspace Mode:</strong> Click the **Tech Pack Spec Sheet** tab in the top header.
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <span style={{ background: '#14b8a6', color: 'white', fontWeight: 'bold', borderRadius: '4px', padding: '1px 6px', fontSize: '10px', marginTop: '2px' }}>B</span>
                        <div>
                          <strong style={{ color: 'white' }}>Live Material Spreadsheet:</strong> Read and edit the **Bill of Materials (BOM)** fabric list, supplier names, unit costs, and thread consumption. Costs are summed up in real-time.
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <span style={{ background: '#14b8a6', color: 'white', fontWeight: 'bold', borderRadius: '4px', padding: '1px 6px', fontSize: '10px', marginTop: '2px' }}>C</span>
                        <div>
                          <strong style={{ color: 'white' }}>XS-XXL Size Grading Ratio:</strong> Use the right properties panel to toggle sizing grading. VOID scales vector width, height, and custom Bézier coordinate nodes proportionally automatically.
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {onboardingTab === 'director' && (
                  <div>
                    <h4 style={{ fontSize: '16px', fontWeight: '600', color: 'white', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      🎬 Step 4: Director Lookbook 3D Canvas Tilt & Lighting
                    </h4>
                    <p style={{ fontSize: '13px', color: 'rgba(255,255,255,0.7)', lineHeight: '1.6', marginBottom: '18px' }}>
                      Visualize your clothing mockups in an interactive cinematic lookbook presentation deck:
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <span style={{ background: '#fda4af', color: 'black', fontWeight: 'bold', borderRadius: '4px', padding: '1px 6px', fontSize: '10px', marginTop: '2px' }}>1</span>
                        <div>
                          <strong style={{ color: 'white' }}>Activate Presentation Mode:</strong> Click **Director Lookbook** in the top header. The editor sidebar panels slide away to give you a theater view.
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <span style={{ background: '#fda4af', color: 'black', fontWeight: 'bold', borderRadius: '4px', padding: '1px 6px', fontSize: '10px', marginTop: '2px' }}>2</span>
                        <div>
                          <strong style={{ color: 'white' }}>3D Rotation:</strong> Use the **Perspective Rotation Slider** inside the VOID central console at the bottom to spin and tilt your garment technical sketch dynamically.
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                        <span style={{ background: '#fda4af', color: 'black', fontWeight: 'bold', borderRadius: '4px', padding: '1px 6px', fontSize: '10px', marginTop: '2px' }}>3</span>
                        <div>
                          <strong style={{ color: 'white' }}>Ambient Lighting Presets:</strong> Swap background color themes between **Studio White**, **Cinematic Dark**, or **Neon Club Lounge** to showcase material reflections!
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Footer of onboarding modal */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '20px', marginTop: '20px' }}>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: onboardingTab === 'sketching' ? '#6366f1' : 'rgba(255,255,255,0.2)' }} />
                    <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: onboardingTab === 'ai' ? '#6366f1' : 'rgba(255,255,255,0.2)' }} />
                    <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: onboardingTab === 'techpack' ? '#6366f1' : 'rgba(255,255,255,0.2)' }} />
                    <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: onboardingTab === 'director' ? '#6366f1' : 'rgba(255,255,255,0.2)' }} />
                  </div>
                  
                  <div style={{ display: 'flex', gap: '10px' }}>
                    {onboardingTab !== 'sketching' && (
                      <button 
                        type="button"
                        className="btn btn-secondary" 
                        onClick={() => {
                          const steps = ['sketching', 'ai', 'techpack', 'director'];
                          const prevIdx = steps.indexOf(onboardingTab) - 1;
                          setOnboardingTab(steps[prevIdx]);
                        }}
                        style={{ padding: '8px 16px', fontSize: '12px' }}
                      >
                        Previous
                      </button>
                    )}
                    
                    {onboardingTab !== 'director' ? (
                      <button 
                        type="button"
                        className="btn btn-primary" 
                        onClick={() => {
                          const steps = ['sketching', 'ai', 'techpack', 'director'];
                          const nextIdx = steps.indexOf(onboardingTab) + 1;
                          setOnboardingTab(steps[nextIdx]);
                        }}
                        style={{ padding: '8px 16px', fontSize: '12px' }}
                      >
                        Next Slide
                      </button>
                    ) : (
                      <button 
                        type="button"
                        className="btn btn-primary" 
                        onClick={() => setShowOnboarding(false)}
                        style={{ padding: '8px 20px', fontSize: '12px', background: 'linear-gradient(135deg, #6366f1, #10b981)', border: 'none' }}
                      >
                        🎉 Let's Design!
                      </button>
                    )}
                  </div>
                </div>

              </div>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}
