"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { FaceLandmarker, FilesetResolver, DrawingUtils } from "@mediapipe/tasks-vision";
import { Button } from "@/components/ui/button";

type Status = "idle" | "loading" | "ready" | "error";

interface FaceData {
  mouthOpen: number;
  leftEyeOpen: number;
  rightEyeOpen: number;
  leftEyebrowRaise: number;
  rightEyebrowRaise: number;
  headRotationX: number;
  headRotationY: number;
  headRotationZ: number;
}

const FaceAvatar = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const avatarCanvasRef = useRef<HTMLCanvasElement>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const rafRef = useRef<number | undefined>(undefined);
  const lastVideoTimeRef = useRef(-1);

  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string>("");
  const [faceFound, setFaceFound] = useState(false);
  const [faceData, setFaceData] = useState<FaceData>({
    mouthOpen: 0,
    leftEyeOpen: 1,
    rightEyeOpen: 1,
    leftEyebrowRaise: 0,
    rightEyebrowRaise: 0,
    headRotationX: 0,
    headRotationY: 0,
    headRotationZ: 0,
  });

  const getErrorMessage = (error: unknown) => {
    if (error instanceof Error) return error.message;
    if (typeof error === "string") return error;
    try {
      return JSON.stringify(error) || "Could not start camera";
    } catch {
      return "Could not start camera";
    }
  };

  const drawAvatar = useCallback((data: FaceData) => {
    const canvas = avatarCanvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const centerX = w / 2 + data.headRotationY * 50;
    const centerY = h / 2 + data.headRotationX * 30;

    // Clear canvas
    ctx.clearRect(0, 0, w, h);

    // Save context for head rotation
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(data.headRotationZ * 0.3);

    // Head - soft gradient
    const headGradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 120);
    headGradient.addColorStop(0, "#FFE5B4");
    headGradient.addColorStop(1, "#FFDAA0");
    
    ctx.beginPath();
    ctx.ellipse(0, 0, 100, 120, 0, 0, Math.PI * 2);
    ctx.fillStyle = headGradient;
    ctx.fill();
    ctx.strokeStyle = "#E8C090";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Hair
    ctx.fillStyle = "#4A3728";
    ctx.beginPath();
    ctx.ellipse(0, -85, 90, 50, 0, Math.PI, 0);
    ctx.fill();
    
    // Hair sides
    ctx.beginPath();
    ctx.ellipse(-85, -30, 25, 60, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(85, -30, 25, 60, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Eyebrows
    const leftEyebrowY = -45 - data.leftEyebrowRaise * 15;
    const rightEyebrowY = -45 - data.rightEyebrowRaise * 15;
    
    ctx.strokeStyle = "#5D4037";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    
    // Left eyebrow
    ctx.beginPath();
    ctx.moveTo(-55, leftEyebrowY + 5);
    ctx.quadraticCurveTo(-40, leftEyebrowY - 5, -25, leftEyebrowY);
    ctx.stroke();
    
    // Right eyebrow
    ctx.beginPath();
    ctx.moveTo(55, rightEyebrowY + 5);
    ctx.quadraticCurveTo(40, rightEyebrowY - 5, 25, rightEyebrowY);
    ctx.stroke();

    // Eyes
    const eyeY = -20;
    const leftEyeHeight = 18 * data.leftEyeOpen;
    const rightEyeHeight = 18 * data.rightEyeOpen;

    // Left eye white
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.ellipse(-40, eyeY, 22, Math.max(leftEyeHeight, 2), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#D0C0B0";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Right eye white
    ctx.beginPath();
    ctx.ellipse(40, eyeY, 22, Math.max(rightEyeHeight, 2), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pupils (follow head rotation slightly)
    const pupilOffsetX = data.headRotationY * 8;
    const pupilOffsetY = data.headRotationX * 5;
    
    if (data.leftEyeOpen > 0.3) {
      ctx.fillStyle = "#2E1810";
      ctx.beginPath();
      ctx.arc(-40 + pupilOffsetX, eyeY + pupilOffsetY, 10, 0, Math.PI * 2);
      ctx.fill();
      
      // Eye highlight
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(-44 + pupilOffsetX, eyeY - 4 + pupilOffsetY, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (data.rightEyeOpen > 0.3) {
      ctx.fillStyle = "#2E1810";
      ctx.beginPath();
      ctx.arc(40 + pupilOffsetX, eyeY + pupilOffsetY, 10, 0, Math.PI * 2);
      ctx.fill();
      
      // Eye highlight
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(36 + pupilOffsetX, eyeY - 4 + pupilOffsetY, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nose
    ctx.strokeStyle = "#D4A574";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.quadraticCurveTo(10, 20, 0, 30);
    ctx.stroke();

    // Cheeks (blush)
    ctx.fillStyle = "rgba(255, 150, 150, 0.3)";
    ctx.beginPath();
    ctx.ellipse(-55, 20, 20, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(55, 20, 20, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Mouth
    const mouthY = 55;
    const mouthOpenAmount = data.mouthOpen * 25;
    
    if (data.mouthOpen > 0.15) {
      // Open mouth
      ctx.fillStyle = "#8B4513";
      ctx.beginPath();
      ctx.ellipse(0, mouthY, 30, mouthOpenAmount, 0, 0, Math.PI * 2);
      ctx.fill();
      
      // Tongue
      if (data.mouthOpen > 0.4) {
        ctx.fillStyle = "#E57373";
        ctx.beginPath();
        ctx.ellipse(0, mouthY + mouthOpenAmount * 0.3, 18, mouthOpenAmount * 0.5, 0, 0, Math.PI);
        ctx.fill();
      }
      
      // Teeth
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.ellipse(0, mouthY - mouthOpenAmount * 0.4, 25, Math.min(mouthOpenAmount * 0.3, 8), 0, Math.PI, 0);
      ctx.fill();
      
      // Lips outline
      ctx.strokeStyle = "#CC7777";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, mouthY, 32, mouthOpenAmount + 3, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Closed mouth - smile
      ctx.strokeStyle = "#CC7777";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-25, mouthY);
      ctx.quadraticCurveTo(0, mouthY + 15, 25, mouthY);
      ctx.stroke();
    }

    // Ears
    ctx.fillStyle = "#FFDAA0";
    ctx.strokeStyle = "#E8C090";
    ctx.lineWidth = 2;
    
    // Left ear
    ctx.beginPath();
    ctx.ellipse(-100, -10, 15, 25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    
    // Right ear
    ctx.beginPath();
    ctx.ellipse(100, -10, 15, 25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }, []);

  const start = async () => {
    setStatus("loading");
    setError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera access is not supported in this browser.");
      }

      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.34/wasm"
      );

      const createLandmarker = async (delegate: "GPU" | "CPU") =>
        FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate,
          },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        });

      try {
        landmarkerRef.current = await createLandmarker("GPU");
      } catch (innerError) {
        console.warn("GPU delegate unavailable, falling back to CPU:", innerError);
        landmarkerRef.current = await createLandmarker("CPU");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 640, height: 480 },
        audio: false,
      });
      const video = videoRef.current!;
      video.srcObject = stream;
      await new Promise<void>((res) => {
        video.onloadedmetadata = () => {
          video.play();
          res();
        };
      });
      setStatus("ready");
      loop();
    } catch (e: unknown) {
      console.error("FaceAvatar start error:", e);
      setError(getErrorMessage(e));
      setStatus("error");
    }
  };

  const stop = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const v = videoRef.current;
    if (v?.srcObject) {
      (v.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      v.srcObject = null;
    }
    setStatus("idle");
    setFaceFound(false);
  };

  const loop = () => {
    const video = videoRef.current!;
    const landmarker = landmarkerRef.current!;

    if (video.readyState >= 2) {
      if (video.currentTime !== lastVideoTimeRef.current) {
        lastVideoTimeRef.current = video.currentTime;
        const result = landmarker.detectForVideo(video, performance.now());
        
        if (result.faceLandmarks && result.faceLandmarks.length > 0) {
          setFaceFound(true);
          
          const landmarks = result.faceLandmarks[0];
          const blendshapes = result.faceBlendshapes?.[0]?.categories || [];
          
          // Get blendshape values
          const getBlendshape = (name: string) => {
            const shape = blendshapes.find(s => s.categoryName === name);
            return shape?.score || 0;
          };

          // Calculate head rotation from landmarks
          const nose = landmarks[1];
          const leftEye = landmarks[33];
          const rightEye = landmarks[263];
          const forehead = landmarks[10];
          const chin = landmarks[152];

          // Head rotation Y (left-right)
          const headRotationY = (nose.x - 0.5) * 2;
          
          // Head rotation X (up-down)
          const headRotationX = (nose.y - 0.5) * 2;
          
          // Head rotation Z (tilt)
          const eyeAngle = Math.atan2(
            rightEye.y - leftEye.y,
            rightEye.x - leftEye.x
          );

          const newFaceData: FaceData = {
            mouthOpen: getBlendshape("jawOpen"),
            leftEyeOpen: 1 - getBlendshape("eyeBlinkLeft"),
            rightEyeOpen: 1 - getBlendshape("eyeBlinkRight"),
            leftEyebrowRaise: getBlendshape("browOuterUpLeft") + getBlendshape("browInnerUp") * 0.5,
            rightEyebrowRaise: getBlendshape("browOuterUpRight") + getBlendshape("browInnerUp") * 0.5,
            headRotationX,
            headRotationY,
            headRotationZ: eyeAngle,
          };

          setFaceData(newFaceData);
          drawAvatar(newFaceData);
        } else {
          setFaceFound(false);
        }
      }
    }
    rafRef.current = requestAnimationFrame(loop);
  };

  useEffect(() => {
    // Set canvas size
    const canvas = avatarCanvasRef.current;
    if (canvas) {
      canvas.width = 400;
      canvas.height = 400;
      // Draw initial avatar
      drawAvatar(faceData);
    }
  }, [drawAvatar, faceData]);

  useEffect(() => () => stop(), []);

  return (
    <div className="flex flex-col items-center gap-8 p-6">
      <h1 className="text-3xl font-bold text-foreground">Face Avatar Mirror</h1>
      <p className="text-muted-foreground text-center max-w-md">
        Your avatar will mimic your facial expressions in real-time - open your mouth, blink, raise your eyebrows!
      </p>
      
      <div className="flex flex-col md:flex-row gap-6 items-center">
        {/* Video preview (small) */}
        <div className="relative">
          <div className="w-48 h-36 rounded-xl overflow-hidden bg-muted border-2 border-border shadow-sm">
            <video 
              ref={videoRef} 
              className="w-full h-full object-cover scale-x-[-1]" 
              playsInline 
              muted 
            />
            {status !== "ready" && (
              <div className="absolute inset-0 flex items-center justify-center bg-muted">
                <span className="text-muted-foreground text-sm">Camera off</span>
              </div>
            )}
          </div>
          <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-xs text-muted-foreground">
            Your camera
          </span>
        </div>

        {/* Avatar display */}
        <div className="relative">
          <div className="w-80 h-80 rounded-2xl overflow-hidden bg-gradient-to-br from-sky-100 to-indigo-100 dark:from-sky-900 dark:to-indigo-900 border-4 border-primary/20 shadow-lg">
            <canvas 
              ref={avatarCanvasRef} 
              className="w-full h-full"
            />
          </div>
          {status === "ready" && (
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-4 py-1 text-xs font-medium text-primary-foreground shadow-md">
              {faceFound ? "Face detected" : "Looking for face..."}
            </div>
          )}
          <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-xs text-muted-foreground">
            Your avatar
          </span>
        </div>
      </div>

      {status === "error" && (
        <div className="bg-destructive/10 text-destructive px-4 py-2 rounded-lg text-sm">
          {error}
        </div>
      )}

      <div className="flex gap-3 mt-4">
        {status !== "ready" ? (
          <Button
            size="lg"
            onClick={start}
            disabled={status === "loading"}
            className="px-8"
          >
            {status === "loading" ? "Loading model..." : "Start Camera"}
          </Button>
        ) : (
          <Button
            size="lg"
            variant="secondary"
            onClick={stop}
            className="px-8"
          >
            Stop
          </Button>
        )}
      </div>

      {status === "ready" && faceFound && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm text-muted-foreground mt-4">
          <div className="bg-muted/50 rounded-lg px-3 py-2 text-center">
            <div className="font-medium text-foreground">Mouth</div>
            <div>{Math.round(faceData.mouthOpen * 100)}%</div>
          </div>
          <div className="bg-muted/50 rounded-lg px-3 py-2 text-center">
            <div className="font-medium text-foreground">Left Eye</div>
            <div>{Math.round(faceData.leftEyeOpen * 100)}%</div>
          </div>
          <div className="bg-muted/50 rounded-lg px-3 py-2 text-center">
            <div className="font-medium text-foreground">Right Eye</div>
            <div>{Math.round(faceData.rightEyeOpen * 100)}%</div>
          </div>
          <div className="bg-muted/50 rounded-lg px-3 py-2 text-center">
            <div className="font-medium text-foreground">Eyebrows</div>
            <div>{Math.round(((faceData.leftEyebrowRaise + faceData.rightEyebrowRaise) / 2) * 100)}%</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FaceAvatar;
