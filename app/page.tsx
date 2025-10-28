'use client';

import { useState, useRef, useEffect } from 'react';

type SensitivityLevel = 'low' | 'medium' | 'high';
type Mode = 'drawing' | 'locating';

interface Rectangle {
  id: string;
  // Normalized coordinates (0-1)
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  sensitivity: SensitivityLevel;
}

interface Point {
  x: number;
  y: number;
}

export default function Home() {
  const [rectangles, setRectangles] = useState<Rectangle[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPoint, setStartPoint] = useState<Point | null>(null);
  const [endPoint, setEndPoint] = useState<Point | null>(null);
  const [nearestRect, setNearestRect] = useState<string | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [showLabelModal, setShowLabelModal] = useState(false);
  const [tempRect, setTempRect] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [label, setLabel] = useState('');
  const [sensitivity, setSensitivity] = useState<SensitivityLevel>('medium');
  const [mode, setMode] = useState<Mode>('drawing');
  
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  // Load rectangles from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('redaction-rectangles');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setRectangles(parsed);
      } catch (e) {
        console.error('Failed to load rectangles:', e);
      }
    }
  }, []);

  // Save rectangles to localStorage whenever they change
  useEffect(() => {
    if (rectangles.length > 0) {
      localStorage.setItem('redaction-rectangles', JSON.stringify(rectangles));
    } else {
      localStorage.removeItem('redaction-rectangles');
    }
  }, [rectangles]);

  const getRelativeCoordinates = (e: React.MouseEvent): Point => {
    if (!containerRef.current || !imageRef.current) return { x: 0, y: 0 };
    
    const imageRect = imageRef.current.getBoundingClientRect();
    const x = e.clientX - imageRect.left;
    const y = e.clientY - imageRect.top;
    
    return { x, y };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (mode === 'drawing') {
      const point = getRelativeCoordinates(e);
      console.log('Mouse down:', point);
      setStartPoint(point);
      setEndPoint(point);
      setIsDrawing(true);
      setNearestRect(null);
      setDistance(null);
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDrawing || !startPoint) return;
    const point = getRelativeCoordinates(e);
    setEndPoint(point);
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (!isDrawing || !startPoint || !imageRef.current) return;
    
    const point = getRelativeCoordinates(e);
    const imageWidth = imageRef.current.offsetWidth;
    const imageHeight = imageRef.current.offsetHeight;
    
    const x = Math.min(startPoint.x, point.x);
    const y = Math.min(startPoint.y, point.y);
    const width = Math.abs(point.x - startPoint.x);
    const height = Math.abs(point.y - startPoint.y);
    
    console.log('Drawing complete:', { x, y, width, height, imageWidth, imageHeight });
    
    if (width > 5 && height > 5) {
      setTempRect({ x, y, width, height });
      setShowLabelModal(true);
    }
    
    setIsDrawing(false);
    setStartPoint(null);
    setEndPoint(null);
  };

  const handleClick = (e: React.MouseEvent) => {
    if (isDrawing || mode !== 'locating') return;
    
    const point = getRelativeCoordinates(e);
    if (!imageRef.current) return;
    
    const imageWidth = imageRef.current.offsetWidth;
    const imageHeight = imageRef.current.offsetHeight;
    
    const normalizedPoint = {
      x: point.x / imageWidth,
      y: point.y / imageHeight
    };
    
    const result = findNearestRectangle(normalizedPoint, rectangles);
    setNearestRect(result?.rectangle.id || null);
    setDistance(result?.distance ?? null);
  };

  const saveRectangle = () => {
    if (!tempRect || !label.trim() || !imageRef.current) {
      alert('Please enter a label');
      return;
    }

    if (label.length > 80) {
      alert('Label must be 80 characters or less');
      return;
    }

    const imageWidth = imageRef.current.offsetWidth;
    const imageHeight = imageRef.current.offsetHeight;

    // Convert pixel coordinates to normalized coordinates (0-1)
    const normalizedRect: Rectangle = {
      id: `rect-${Date.now()}`,
      x: tempRect.x / imageWidth,
      y: tempRect.y / imageHeight,
      width: tempRect.width / imageWidth,
      height: tempRect.height / imageHeight,
      label: label.trim(),
      sensitivity: sensitivity
    };

    console.log('Saving rectangle:', normalizedRect);
    setRectangles([...rectangles, normalizedRect]);
    setShowLabelModal(false);
    setTempRect(null);
    setLabel('');
    setSensitivity('medium');
  };

  const cancelRectangle = () => {
    setShowLabelModal(false);
    setTempRect(null);
    setLabel('');
    setSensitivity('medium');
  };

  const findNearestRectangle = (point: Point, rects: Rectangle[]): { rectangle: Rectangle; distance: number } | null => {
    if (rects.length === 0) return null;

    let minDistance = Infinity;
    let nearestRect: Rectangle | null = null;

    rects.forEach(rect => {
      const distance = calculateDistanceToRectangle(point, rect);
      if (distance < minDistance) {
        minDistance = distance;
        nearestRect = rect;
      }
    });

    return nearestRect ? { rectangle: nearestRect, distance: minDistance } : null;
  };

  const calculateDistanceToRectangle = (point: Point, rect: Rectangle): number => {
    // Check if point is inside the rectangle
    if (point.x >= rect.x && point.x <= rect.x + rect.width &&
        point.y >= rect.y && point.y <= rect.y + rect.height) {
      return 0;
    }
    
    // Calculate distance to nearest edge
    let dx = 0;
    let dy = 0;
    
    // Horizontal distance
    if (point.x < rect.x) {
      dx = rect.x - point.x;
    } else if (point.x > rect.x + rect.width) {
      dx = point.x - (rect.x + rect.width);
    }
    
    // Vertical distance
    if (point.y < rect.y) {
      dy = rect.y - point.y;
    } else if (point.y > rect.y + rect.height) {
      dy = point.y - (rect.y + rect.height);
    }
    
    return Math.sqrt(dx * dx + dy * dy);
  };

  const getSensitivityColor = (sensitivity: SensitivityLevel): string => {
    switch (sensitivity) {
      case 'low':
        return '#10b981';
      case 'medium':
        return '#f59e0b';
      case 'high':
        return '#ef4444';
    }
  };

  const clearRectangles = () => {
    setRectangles([]);
    setNearestRect(null);
    setDistance(null);
  };

  const getCurrentRect = () => {
    if (!isDrawing || !startPoint || !endPoint) return null;
    
    return {
      x: Math.min(startPoint.x, endPoint.x),
      y: Math.min(startPoint.y, endPoint.y),
      width: Math.abs(endPoint.x - startPoint.x),
      height: Math.abs(endPoint.y - startPoint.y)
    };
  };

  const currentRect = getCurrentRect();

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Left side - Document viewer */}
      <div className="w-2/3 p-6 flex flex-col">
        <div className="bg-white rounded-lg shadow-lg p-4 flex-1 flex flex-col">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-bold text-gray-800">Document Viewer</h2>
            
            {/* Mode Toggle */}
            <div className="flex gap-2 bg-gray-100 p-1 rounded-lg">
              <button
                onClick={() => {
                  setMode('drawing');
                  setNearestRect(null);
                  setDistance(null);
                }}
                className={`px-4 py-2 rounded-md font-semibold transition-all ${
                  mode === 'drawing'
                    ? 'bg-blue-500 text-white shadow-md'
                    : 'text-gray-600 hover:bg-gray-200'
                }`}
              >
                ✏️ Draw Mode
              </button>
              <button
                onClick={() => {
                  setMode('locating');
                  setIsDrawing(false);
                  setStartPoint(null);
                  setEndPoint(null);
                }}
                className={`px-4 py-2 rounded-md font-semibold transition-all ${
                  mode === 'locating'
                    ? 'bg-purple-500 text-white shadow-md'
                    : 'text-gray-600 hover:bg-gray-200'
                }`}
              >
                📍 Locate Mode
              </button>
            </div>
          </div>
          
          <div className="relative flex-1 overflow-auto bg-gray-50">
            <div className="relative inline-block">
              <div 
                ref={containerRef}
                className={`relative ${mode === 'drawing' ? 'cursor-crosshair' : 'cursor-pointer'}`}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onClick={handleClick}
                style={{ userSelect: 'none', display: 'inline-block' }}
              >
                <img
                  ref={imageRef}
                  src="/document.jpeg"
                  alt="Document"
                  className="block max-w-full h-auto select-none"
                  draggable={false}
                  onLoad={() => {
                    // Force re-render after image loads to get correct dimensions
                    setRectangles([...rectangles]);
                  }}
                />
                
                {/* SVG overlay for rectangles */}
                {imageRef.current && (
                  <svg
                    style={{ 
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      pointerEvents: 'none',
                      zIndex: 999
                    }}
                    viewBox={`0 0 ${imageRef.current.offsetWidth} ${imageRef.current.offsetHeight}`}
                    preserveAspectRatio="none"
                  >
                {/* Draw saved rectangles */}
                {imageRef.current && rectangles.map((rect) => {
                  const imageWidth = imageRef.current!.offsetWidth;
                  const imageHeight = imageRef.current!.offsetHeight;
                  
                  const x = rect.x * imageWidth;
                  const y = rect.y * imageHeight;
                  const width = rect.width * imageWidth;
                  const height = rect.height * imageHeight;
                  
                  const isNearest = nearestRect === rect.id;
                  const color = isNearest ? '#9333ea' : getSensitivityColor(rect.sensitivity);
                  
                  return (
                    <g key={rect.id}>
                      <rect
                        x={x}
                        y={y}
                        width={width}
                        height={height}
                        fill="rgba(0, 0, 0, 0.7)"
                        stroke={color}
                        strokeWidth={isNearest ? 4 : 3}
                      />
                      {isNearest && (
                        <rect
                          x={x}
                          y={y}
                          width={width}
                          height={height}
                          fill="rgba(147, 51, 234, 0.2)"
                          stroke="none"
                        />
                      )}
                    </g>
                  );
                })}
                
                {/* Draw current rectangle being drawn */}
                {currentRect && mode === 'drawing' && (
                  <rect
                    x={currentRect.x}
                    y={currentRect.y}
                    width={currentRect.width}
                    height={currentRect.height}
                    fill="rgba(59, 130, 246, 0.1)"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    strokeDasharray="5,5"
                  />
                )}
                  </svg>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right side - Controls and info */}
      <div className="w-1/3 p-6 flex flex-col gap-4">
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h2 className="text-2xl font-bold mb-4 text-gray-800">Redaction Tool</h2>
          
          <div className="mb-6">
            <h3 className="font-semibold text-gray-700 mb-2">
              {mode === 'drawing' ? '✏️ Draw Mode' : '📍 Locate Mode'}
            </h3>
            <ul className="text-sm text-gray-600 space-y-1 list-disc list-inside">
              {mode === 'drawing' ? (
                <>
                  <li>Click and drag to draw a redaction box</li>
                  <li>Add a label and sensitivity level</li>
                </>
              ) : (
                <>
                  <li>Click anywhere on the document</li>
                  <li>View the nearest box and distance</li>
                  <li>Distance is 0 if inside a rectangle</li>
                </>
              )}
            </ul>
          </div>

          <button
            onClick={clearRectangles}
            className="w-full bg-red-500 hover:bg-red-600 text-white font-semibold py-2 px-4 rounded-lg transition-colors"
          >
            Clear All Rectangles
          </button>
        </div>

        {/* Distance Display */}
        {mode === 'locating' && nearestRect && distance !== null && (
          <div className="bg-white rounded-lg shadow-lg p-6 border-2 border-purple-500">
            <h3 className="font-semibold text-gray-700 mb-3">📏 Distance to Nearest</h3>
            <div className="text-center py-4 bg-purple-50 rounded-lg mb-3">
              {distance === 0 ? (
                <>
                  <div className="text-4xl font-bold text-green-600 mb-2">0</div>
                  <div className="inline-flex items-center gap-2 bg-green-100 text-green-700 px-3 py-1 rounded-full text-sm font-semibold">
                    ✓ Inside Rectangle
                  </div>
                </>
              ) : (
                <>
                  <div className="text-4xl font-bold text-purple-600 mb-2">{distance.toFixed(4)}</div>
                  <div className="text-xs text-gray-600">Normalized distance (0-1 scale)</div>
                </>
              )}
            </div>
            {rectangles.find(r => r.id === nearestRect) && (
              <div className="bg-gray-50 rounded-lg p-3">
                <div className="text-xs text-gray-500 mb-1">Nearest Rectangle:</div>
                <div className="font-semibold text-gray-800">{rectangles.find(r => r.id === nearestRect)?.label}</div>
              </div>
            )}
          </div>
        )}

        <div className="bg-white rounded-lg shadow-lg p-6 flex-1 overflow-auto">
          <h3 className="font-semibold text-gray-700 mb-3">Redaction Boxes ({rectangles.length})</h3>
          
          {rectangles.length === 0 ? (
            <p className="text-sm text-gray-500 italic">No rectangles drawn yet</p>
          ) : (
            <div className="space-y-3">
              {rectangles.map((rect, index) => (
                <div
                  key={rect.id}
                  className={`p-3 rounded-lg border-2 transition-all ${
                    nearestRect === rect.id
                      ? 'border-purple-500 bg-purple-50'
                      : 'border-gray-200 bg-gray-50'
                  }`}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-semibold text-sm text-gray-700">
                          {rect.label}
                        </span>
                        {nearestRect === rect.id && (
                          <span className="text-xs text-purple-600 font-bold">NEAREST</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          rect.sensitivity === 'high' 
                            ? 'bg-red-100 text-red-700' 
                            : rect.sensitivity === 'medium'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-green-100 text-green-700'
                        }`}>
                          {rect.sensitivity.toUpperCase()}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setRectangles(rectangles.filter(r => r.id !== rect.id));
                        if (nearestRect === rect.id) {
                          setNearestRect(null);
                          setDistance(null);
                        }
                      }}
                      className="text-red-500 hover:text-red-700 text-xs ml-2"
                    >
                      Delete
                    </button>
                  </div>
                  <div className="text-xs text-gray-600 space-y-0.5">
                    <div>Position: ({rect.x.toFixed(3)}, {rect.y.toFixed(3)})</div>
                    <div>Size: {rect.width.toFixed(3)} × {rect.height.toFixed(3)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-lg shadow-lg p-4">
          <h3 className="font-semibold text-gray-700 mb-2 text-sm">Sensitivity Levels:</h3>
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-green-500 bg-black"></div>
              <span className="text-gray-600">Low</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-amber-500 bg-black"></div>
              <span className="text-gray-600">Medium</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-red-500 bg-black"></div>
              <span className="text-gray-600">High</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-purple-500 bg-black"></div>
              <span className="text-gray-600">Selected</span>
            </div>
          </div>
        </div>
      </div>

      {/* Label Modal */}
      {showLabelModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={(e) => {
          if (e.target === e.currentTarget) {
            // Don't close on backdrop click to prevent accidental closes
          }
        }}>
          <div className="bg-white rounded-xl shadow-2xl p-8 w-[480px] max-w-[90vw]">
            <h3 className="text-2xl font-bold mb-6 text-gray-800">Add Redaction Details</h3>
            
            <div className="mb-6">
              <label className="block text-base font-semibold text-gray-700 mb-3">
                What information are you redacting?
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={80}
                placeholder="e.g., Social Security Number, Email Address, Name"
                className="w-full px-4 py-3 text-base border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all"
                autoFocus
              />
              <div className="flex justify-between items-center mt-2">
                <span className="text-xs text-gray-500">Required field</span>
                <span className="text-xs text-gray-500 font-medium">
                  {label.length}/80 characters
                </span>
              </div>
            </div>

            <div className="mb-8">
              <label className="block text-base font-semibold text-gray-700 mb-3">
                Select Sensitivity Level
                <span className="ml-2 text-sm font-normal text-gray-500">
                  (Currently: <span className={`font-semibold ${
                    sensitivity === 'low' ? 'text-green-600' : 
                    sensitivity === 'medium' ? 'text-amber-600' : 
                    'text-red-600'
                  }`}>{sensitivity.toUpperCase()}</span>)
                </span>
              </label>
              <div className="grid grid-cols-3 gap-3">
                <button
                  onClick={() => setSensitivity('low')}
                  className={`relative py-3 px-4 rounded-lg border-2 transition-all text-sm font-semibold ${
                    sensitivity === 'low'
                      ? 'border-green-500 bg-green-50 text-green-700 shadow-lg scale-105'
                      : 'border-gray-300 bg-white text-gray-700 hover:border-green-400 hover:bg-green-50'
                  }`}
                >
                  {sensitivity === 'low' && (
                    <div className="absolute -top-2 -right-2 bg-green-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold">
                      ✓
                    </div>
                  )}
                  <div className="text-lg mb-1">🟢</div>
                  Low
                </button>
                <button
                  onClick={() => setSensitivity('medium')}
                  className={`relative py-3 px-4 rounded-lg border-2 transition-all text-sm font-semibold ${
                    sensitivity === 'medium'
                      ? 'border-amber-500 bg-amber-50 text-amber-700 shadow-lg scale-105'
                      : 'border-gray-300 bg-white text-gray-700 hover:border-amber-400 hover:bg-amber-50'
                  }`}
                >
                  {sensitivity === 'medium' && (
                    <div className="absolute -top-2 -right-2 bg-amber-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold">
                      ✓
                    </div>
                  )}
                  <div className="text-lg mb-1">🟡</div>
                  Medium
                </button>
                <button
                  onClick={() => setSensitivity('high')}
                  className={`relative py-3 px-4 rounded-lg border-2 transition-all text-sm font-semibold ${
                    sensitivity === 'high'
                      ? 'border-red-500 bg-red-50 text-red-700 shadow-lg scale-105'
                      : 'border-gray-300 bg-white text-gray-700 hover:border-red-400 hover:bg-red-50'
                  }`}
                >
                  {sensitivity === 'high' && (
                    <div className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold">
                      ✓
                    </div>
                  )}
                  <div className="text-lg mb-1">🔴</div>
                  High
                </button>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={cancelRectangle}
                className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold py-3 px-6 rounded-lg transition-all border-2 border-gray-300"
              >
                Cancel
              </button>
              <button
                onClick={saveRectangle}
                disabled={!label.trim()}
                className={`flex-1 font-semibold py-3 px-6 rounded-lg transition-all ${
                  label.trim()
                    ? 'bg-blue-500 hover:bg-blue-600 text-white shadow-md'
                    : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                }`}
              >
                Save Redaction
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
