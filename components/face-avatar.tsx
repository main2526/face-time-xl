"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { FaceLandmarker, FilesetResolver, DrawingUtils } from "@mediapipe/tasks-vision";
import { 
  Video, Mic, Play, Settings, Download, Camera, ScanFace, 
  Sparkles, Layers, Activity, Maximize, AlertCircle, Upload,
  Menu, X, ChevronDown
} from "lucide-react";

// --- Realistic Avatar Mock Data ---
const AVATARS = [
  { id: "a1", name: "Elena (Professional)", url: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=800&q=80" },
  { id: "a2", name: "Marcus (News Anchor)", url: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=800&q=80" },
  { id: "a3", name: "Sophia (Casual)", url: "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=800&q=80" },
];


export default function DecartStudioClone() {
  // UI State
  const [activeTab, setActiveTab] = useState<string>("realtime");
  const [selectedAvatar, setSelectedAvatar] = useState<typeof AVATARS[0]>(AVATARS[0]);
  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [renderProgress, setRenderProgress] = useState<number>(0);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);

  // AI/Camera State
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const rafRef = useRef<number | undefined>(undefined);
  const lastVideoTimeRef = useRef<number>(-1);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [status, setStatus] = useState<string>("idle");
  const [error, setError] = useState<string>("");
  const [customAvatarUrl, setCustomAvatarUrl] = useState<string | null>(null);
  const [faceFound, setFaceFound] = useState<boolean>(false);
  const [faceData, setFaceData] = useState<{
    mouthOpen: number;
    leftEyeOpen: number;
    rightEyeOpen: number;
    headRotationX: number;
    headRotationY: number;
    headRotationZ: number;
  }>({
    mouthOpen: 0,
    leftEyeOpen: 1,
    rightEyeOpen: 1,
    headRotationX: 0,
    headRotationY: 0,
    headRotationZ: 0,
  });

  // Start Camera & MediaPipe
  const startCamera = async (): Promise<void> => {
    setStatus("loading");
    setError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera access is not supported.");
      }

      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.34/wasm"
      );

      landmarkerRef.current = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      });

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 640, height: 480 },
        audio: false,
      });
      
      const video = videoRef.current as HTMLVideoElement | null;
      if (video) {
        (video as HTMLVideoElement).srcObject = stream;
        (video as HTMLVideoElement).onloadedmetadata = () => {
          (video as HTMLVideoElement).play();
          setStatus("ready");
          loop();
        };
      }
    } catch (e) {
      console.error(e);
      setError("Failed to initialize AI Engine or Camera.");
      setStatus("error");
    }
  };

  const stopCamera = (): void => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const v = videoRef.current as HTMLVideoElement | null;
    if (v && v.srcObject) {
      (v.srcObject as MediaStream).getTracks().forEach((t: MediaStreamTrack) => t.stop());
      v.srcObject = null;
    }
    setStatus("idle");
    setFaceFound(false);
  };

  // Main Detection Loop
  const loop = (): void => {
    const video = videoRef.current as HTMLVideoElement | null;
    const canvas = canvasRef.current as HTMLCanvasElement | null;
    const landmarker = landmarkerRef.current as FaceLandmarker | null;

    if (video && canvas && landmarker && video.readyState >= 2) {
      if (canvas.width !== video.videoWidth) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      if (video.currentTime !== lastVideoTimeRef.current) {
        lastVideoTimeRef.current = video.currentTime;
        const result = landmarker.detectForVideo(video, performance.now());
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (result.faceLandmarks && result.faceLandmarks.length > 0) {
          setFaceFound(true);
          const landmarks = result.faceLandmarks[0];
          const blendshapes = result.faceBlendshapes?.[0]?.categories || [];

          const drawingUtils = new DrawingUtils(ctx);
          ctx.lineWidth = 1.5;

          ctx.strokeStyle = "rgba(0, 255, 170, 0.4)";
          drawingUtils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_TESSELATION, { color: "rgba(0, 255, 170, 0.15)", lineWidth: 1 });
          drawingUtils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE, { color: "#00ffa2", lineWidth: 2 });
          drawingUtils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, { color: "#00ffa2", lineWidth: 2 });
          drawingUtils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_FACE_OVAL, { color: "#00ffa2", lineWidth: 2 });
          drawingUtils.drawConnectors(landmarks, FaceLandmarker.FACE_LANDMARKS_LIPS, { color: "#ff007f", lineWidth: 2 });

          const getBlendshape = (name: string): number => {
            return (blendshapes.find((s: { categoryName: string; score: number }) => s.categoryName === name)?.score) || 0;
          };

          const nose = landmarks[1];
          const leftEye = landmarks[33];
          const rightEye = landmarks[263];

          const headRotationY = (nose.x - 0.5) * 2;
          const headRotationX = (nose.y - 0.5) * 2;
          const eyeAngle = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);

          setFaceData({
            mouthOpen: getBlendshape("jawOpen"),
            leftEyeOpen: 1 - getBlendshape("eyeBlinkLeft"),
            rightEyeOpen: 1 - getBlendshape("eyeBlinkRight"),
            headRotationX,
            headRotationY,
            headRotationZ: eyeAngle,
          });
        } else {
          setFaceFound(false);
        }
      }
    }
    rafRef.current = requestAnimationFrame(loop);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      const newAvatar = { id: "custom", name: "Mi Foto", url: url };
      setCustomAvatarUrl(url);
      setSelectedAvatar(newAvatar);
    }
  };

  const handleRender = () => {
    setIsRendering(true);
    setRenderProgress(0);
    const interval = setInterval(() => {
      setRenderProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setTimeout(() => setIsRendering(false), 500);
          return 100;
        }
        return prev + 2;
      });
    }, 100);
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans flex flex-col overflow-hidden">
      {/* Top Navbar */}
      <header className="h-14 sm:h-16 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur-md flex items-center justify-between px-3 sm:px-6 shrink-0 z-30">
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Mobile menu button */}
          <button 
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-zinc-800 transition-colors"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-tr from-emerald-400 to-cyan-500 flex items-center justify-center">
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-zinc-950" />
          </div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight">Face<span className="font-light text-zinc-400">Time</span></h1>
        </div>
        <div className="flex items-center gap-2 sm:gap-4">
          <span className="hidden sm:flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full bg-zinc-900 border border-zinc-800">
            <Activity className="w-3 h-3 text-emerald-400" /> System Online
          </span>
          <button className="bg-zinc-100 hover:bg-white text-zinc-900 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center gap-1.5 sm:gap-2">
            <Download className="w-4 h-4" /> 
            <span className="hidden xs:inline">Export Video</span>
            <span className="xs:hidden">Export</span>
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 flex overflow-hidden relative">
        
        {/* Mobile sidebar overlay */}
        {sidebarOpen && (
          <div 
            className="lg:hidden fixed inset-0 bg-black/60 z-30 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
        )}
        
        {/* Left Sidebar - Avatars */}
        <aside className={`
          fixed lg:relative inset-y-0 left-0 z-40 lg:z-auto
          w-72 sm:w-80 lg:w-72 xl:w-80
          border-r border-zinc-800 bg-zinc-900/95 lg:bg-zinc-900/30 
          backdrop-blur-md lg:backdrop-blur-none
          p-4 flex flex-col overflow-y-auto
          transform transition-transform duration-300 ease-in-out
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
          pt-16 lg:pt-4
        `}>
          <h2 className="text-xs font-bold text-zinc-500 uppercase tracking-wider mb-4 flex items-center gap-2">
            <ScanFace className="w-4 h-4" /> Avatares Realistas
          </h2>

          <div className="mb-4">
            <input 
              type="file" 
              accept="image/*" 
              className="hidden" 
              ref={fileInputRef} 
              onChange={handleFileUpload} 
            />
            <button 
              onClick={() => fileInputRef.current && fileInputRef.current.click()}
              className="w-full flex items-center justify-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 py-3 rounded-xl border border-zinc-700 transition-colors text-sm font-semibold shadow-md"
            >
              <Upload className="w-4 h-4" /> Subir mi propia foto
            </button>
          </div>

          <div className="space-y-3">
            {customAvatarUrl && (
              <button
                onClick={() => {
                  setSelectedAvatar({ id: "custom", name: "Mi Foto", url: customAvatarUrl });
                  setSidebarOpen(false);
                }}
                className={`relative w-full aspect-[4/3] rounded-xl overflow-hidden border-2 transition-all group ${
                  selectedAvatar.id === "custom" ? "border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.3)]" : "border-transparent hover:border-zinc-700"
                }`}
              >
                <img src={customAvatarUrl} alt="Mi Foto" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-left">
                  <span className="text-sm font-medium flex items-center gap-2">
                    <Sparkles className="w-3 h-3 text-emerald-400" /> Mi Foto
                  </span>
                </div>
              </button>
            )}
            {AVATARS.map((avatar) => (
              <button
                key={avatar.id}
                onClick={() => {
                  setSelectedAvatar(avatar);
                  setSidebarOpen(false);
                }}
                className={`relative w-full aspect-[4/3] rounded-xl overflow-hidden border-2 transition-all group ${
                  selectedAvatar.id === avatar.id ? "border-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.3)]" : "border-transparent hover:border-zinc-700"
                }`}
              >
                <img src={avatar.url} alt={avatar.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-left">
                  <span className="text-sm font-medium">{avatar.name}</span>
                </div>
              </button>
            ))}
          </div>
          
          <div className="mt-auto pt-6">
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm">
              <AlertCircle className="w-5 h-5 mb-2" />
              <strong>Architecture Note:</strong> This is a demo interface showcasing real-time face tracking and avatar animation capabilities.
            </div>
          </div>
        </aside>

        {/* Center Panel - Viewport */}
        <section className="flex-1 flex flex-col bg-zinc-950 relative min-w-0">
          
          {/* Mode Switcher */}
          <div className="absolute top-3 sm:top-6 left-1/2 -translate-x-1/2 z-20 flex p-1 bg-zinc-900 rounded-lg border border-zinc-800 shadow-2xl">
            <button 
              onClick={() => setActiveTab("text")}
              className={`px-3 sm:px-6 py-2 rounded-md text-xs sm:text-sm font-medium transition-all flex items-center gap-1.5 sm:gap-2 ${activeTab === "text" ? "bg-zinc-800 text-white shadow" : "text-zinc-400 hover:text-zinc-200"}`}
            >
              <Mic className="w-4 h-4" /> 
              <span className="hidden xs:inline">Text to Video</span>
              <span className="xs:hidden">Text</span>
            </button>
            <button 
              onClick={() => setActiveTab("realtime")}
              className={`px-3 sm:px-6 py-2 rounded-md text-xs sm:text-sm font-medium transition-all flex items-center gap-1.5 sm:gap-2 ${activeTab === "realtime" ? "bg-zinc-800 text-white shadow" : "text-zinc-400 hover:text-zinc-200"}`}
            >
              <Camera className="w-4 h-4" /> 
              <span className="hidden xs:inline">Realtime Driving</span>
              <span className="xs:hidden">Realtime</span>
            </button>
          </div>

          <div className="flex-1 p-3 sm:p-6 pt-16 sm:pt-24 flex items-start sm:items-center justify-center relative overflow-y-auto">
            
            {/* --- REALTIME DRIVING MODE --- */}
            {activeTab === "realtime" && (
              <div className="w-full max-w-5xl flex flex-col lg:grid lg:grid-cols-2 gap-4 sm:gap-8 items-stretch">
                
                {/* Camera / MoCap View */}
                <div className="flex flex-col gap-3">
                  <div className="flex justify-between items-end">
                    <h3 className="text-xs sm:text-sm font-medium text-zinc-400 flex items-center gap-2">
                      <Layers className="w-4 h-4" /> MoCap Input
                    </h3>
                    {status === "ready" && <span className="flex w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>}
                  </div>
                  
                  <div className="relative aspect-video rounded-xl sm:rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 ring-1 ring-white/5">
                    <video 
                      ref={videoRef} 
                      className="absolute inset-0 w-full h-full object-cover scale-x-[-1]" 
                      playsInline 
                      muted 
                    />
                    <canvas 
                      ref={canvasRef} 
                      className="absolute inset-0 w-full h-full object-cover scale-x-[-1] z-10"
                    />
                    
                    {status !== "ready" && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-900/90 backdrop-blur-sm z-20 p-4">
                        {status === "loading" ? (
                          <div className="flex flex-col items-center gap-4">
                            <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
                            <span className="text-zinc-400 text-xs sm:text-sm text-center">Loading Neural Engine...</span>
                          </div>
                        ) : (
                          <button 
                            onClick={startCamera}
                            className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl font-semibold flex items-center gap-2 transition-all shadow-[0_0_20px_rgba(16,185,129,0.2)] text-sm sm:text-base"
                          >
                            <Camera className="w-4 h-4 sm:w-5 sm:h-5" /> 
                            <span className="hidden sm:inline">Enable Camera Driver</span>
                            <span className="sm:hidden">Enable Camera</span>
                          </button>
                        )}
                        {error && <p className="text-red-400 mt-4 text-xs sm:text-sm max-w-xs text-center">{error}</p>}
                      </div>
                    )}
                  </div>

                  {/* MoCap Telemetry */}
                  {status === "ready" && faceFound && (
                    <div className="grid grid-cols-4 gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-mono">
                      <div className="bg-zinc-900 p-1.5 sm:p-2 rounded-lg border border-zinc-800">
                        <div className="text-zinc-500 mb-0.5 sm:mb-1">YAW</div>
                        <div className="text-emerald-400">{(faceData.headRotationY * 100).toFixed(0)}</div>
                      </div>
                      <div className="bg-zinc-900 p-1.5 sm:p-2 rounded-lg border border-zinc-800">
                        <div className="text-zinc-500 mb-0.5 sm:mb-1">PITCH</div>
                        <div className="text-emerald-400">{(faceData.headRotationX * 100).toFixed(0)}</div>
                      </div>
                      <div className="bg-zinc-900 p-1.5 sm:p-2 rounded-lg border border-zinc-800">
                        <div className="text-zinc-500 mb-0.5 sm:mb-1">MOUTH</div>
                        <div className="text-emerald-400">{(faceData.mouthOpen * 100).toFixed(0)}%</div>
                      </div>
                      <div className="bg-zinc-900 p-1.5 sm:p-2 rounded-lg border border-zinc-800">
                        <div className="text-zinc-500 mb-0.5 sm:mb-1">EYES</div>
                        <div className="text-emerald-400">{(((faceData.leftEyeOpen + faceData.rightEyeOpen)/2) * 100).toFixed(0)}%</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* AI Output / Pseudo 3D View */}
                <div className="flex flex-col gap-3">
                  <h3 className="text-xs sm:text-sm font-medium text-zinc-400 flex items-center gap-2">
                    <Video className="w-4 h-4" /> Live AI Render (Simulation)
                  </h3>
                  
                  <div className="relative aspect-video rounded-xl sm:rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 flex items-center justify-center shadow-2xl" style={{ perspective: '1000px' }}>
                    
                    {/* The Pseudo-3D Realistic Avatar */}
                    <div 
                      className="w-full h-full absolute inset-0 transition-all duration-75 ease-out"
                      style={{
                        transform: status === "ready" ? `
                          translate3d(${faceData.headRotationY * -40}px, ${faceData.headRotationX * -20}px, 0)
                          rotateY(${faceData.headRotationY * 35}deg) 
                          rotateX(${-faceData.headRotationX * 25}deg)
                          rotateZ(${faceData.headRotationZ}rad)
                          scale(1.25)
                        ` : 'none',
                        transformOrigin: 'center center',
                      }}
                    >
                      <img 
                        src={selectedAvatar.url} 
                        alt="Avatar Rendering" 
                        className="w-full h-full object-cover shadow-2xl"
                      />
                      
                      {/* Dynamic 3D Lighting */}
                      {status === "ready" && (
                        <div 
                          className="absolute inset-0 mix-blend-overlay transition-opacity duration-75 pointer-events-none"
                          style={{
                            background: `radial-gradient(circle at ${50 + faceData.headRotationY * 80}% ${50 + faceData.headRotationX * 80}%, rgba(255,255,255,0.25) 0%, rgba(0,0,0,0.6) 100%)`
                          }}
                        />
                      )}

                      {/* Jaw depth shadow */}
                      <div 
                        className="absolute bottom-0 left-0 w-full h-1/2 bg-gradient-to-t from-black via-black/40 to-transparent mix-blend-multiply transition-all duration-75 pointer-events-none"
                        style={{ 
                          opacity: faceData.mouthOpen * 0.8,
                          transform: `translateY(${faceData.mouthOpen * 15}px)`
                        }}
                      />
                    </div>

                    {/* Video Call UI Overlay */}
                    <div className="absolute top-2 sm:top-4 left-2 sm:left-4 flex gap-2 z-10 pointer-events-none">
                      <div className="bg-black/50 backdrop-blur-md px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg border border-white/10 flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-medium text-white shadow-lg">
                        <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                        <span className="hidden xs:inline">LIVE ENCODING</span>
                        <span className="xs:hidden">LIVE</span>
                      </div>
                    </div>

                    {status === "ready" && !faceFound && (
                      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-20 p-4">
                        <span className="text-zinc-300 font-medium tracking-widest uppercase text-xs sm:text-sm text-center">Face not detected</span>
                      </div>
                    )}
                  </div>
                  
                  {status === "ready" && (
                     <button onClick={stopCamera} className="w-full py-2.5 sm:py-3 bg-red-500/10 text-red-400 hover:bg-red-500/20 rounded-xl font-medium transition-colors border border-red-500/20 text-xs sm:text-sm">
                       Stop Streaming
                     </button>
                  )}
                </div>
              </div>
            )}


            {/* --- TEXT TO VIDEO MODE --- */}
            {activeTab === "text" && (
              <div className="w-full max-w-4xl flex flex-col gap-4 sm:gap-6">
                
                {/* Main Video Player Placeholder */}
                <div className="relative w-full aspect-video sm:aspect-[21/9] bg-zinc-900 rounded-xl sm:rounded-3xl overflow-hidden border border-zinc-800 shadow-2xl flex items-center justify-center group">
                  <img src={selectedAvatar.url} alt="Video Canvas" className="absolute inset-0 w-full h-full object-cover opacity-60" />
                  
                  {isRendering ? (
                    <div className="absolute inset-0 bg-zinc-950/80 backdrop-blur-md flex flex-col items-center justify-center gap-4 sm:gap-6 p-4">
                      <div className="w-48 sm:w-64 h-2 bg-zinc-800 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-gradient-to-r from-emerald-400 to-cyan-500 transition-all duration-100 ease-linear"
                          style={{ width: `${renderProgress}%` }}
                        />
                      </div>
                      <p className="text-zinc-300 font-mono text-xs sm:text-sm">Rendering Neural Frames... {renderProgress}%</p>
                    </div>
                  ) : (
                    <button className="relative w-14 h-14 sm:w-20 sm:h-20 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center group-hover:scale-110 group-hover:bg-white/20 transition-all">
                      <Play className="w-6 h-6 sm:w-8 sm:h-8 text-white fill-white ml-0.5 sm:ml-1" />
                    </button>
                  )}
                  
                  <div className="absolute top-2 sm:top-4 right-2 sm:right-4 flex gap-1.5 sm:gap-2">
                    <button className="p-1.5 sm:p-2 bg-black/40 backdrop-blur-md rounded-lg hover:bg-black/60 transition-colors">
                      <Settings className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-zinc-300" />
                    </button>
                    <button className="p-1.5 sm:p-2 bg-black/40 backdrop-blur-md rounded-lg hover:bg-black/60 transition-colors">
                      <Maximize className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-zinc-300" />
                    </button>
                  </div>
                </div>

                {/* Script Input Panel */}
                <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl sm:rounded-2xl p-3 sm:p-4 flex flex-col gap-3 sm:gap-4">
                  <div className="flex items-center justify-between">
                    <label className="text-xs sm:text-sm font-medium text-zinc-400">Script Generation</label>
                    <span className="text-[10px] sm:text-xs text-zinc-500">0 / 1000 characters</span>
                  </div>
                  <textarea 
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg sm:rounded-xl p-3 sm:p-4 text-sm sm:text-base text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/50 resize-none h-24 sm:h-32"
                    placeholder="Type what you want the realistic avatar to say here..."
                    defaultValue="Hello there! I am a hyper-realistic AI avatar. Type a script here, and I will generate a broadcast-quality video saying your exact words."
                  />
                  <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 sm:gap-0 mt-1 sm:mt-2">
                    <div className="flex items-center gap-2 sm:gap-3">
                       <button className="flex-1 sm:flex-none px-3 sm:px-4 py-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-xs sm:text-sm font-medium transition-colors border border-zinc-700 flex items-center justify-center gap-2">
                         <Mic className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                         <span className="hidden xs:inline">Select Voice</span>
                         <span className="xs:hidden">Voice</span>
                       </button>
                       <span className="text-xs sm:text-sm text-zinc-400 hidden sm:block">Current: Experiment</span>
                    </div>
                    <button 
                      onClick={handleRender}
                      disabled={isRendering}
                      className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 px-6 sm:px-8 py-2.5 sm:py-3 rounded-xl font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm sm:text-base"
                    >
                      {isRendering ? "Generating..." : "Generate Video"}
                    </button>
                  </div>
                </div>
              </div>
            )}

          </div>
        </section>
      </main>
    </div>
  );
}
