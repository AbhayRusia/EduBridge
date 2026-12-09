import React, { useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { VideoScene } from '../types/edubridge';

interface VideoGuidePlayerProps {
  title: string;
  scenes: VideoScene[];
}

export const VideoGuidePlayer: React.FC<VideoGuidePlayerProps> = ({
  title,
  scenes,
}) => {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedInScene, setElapsedInScene] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const currentScene = scenes[sceneIdx] || scenes[0];

  useEffect(() => {
    setSceneIdx(0);
    setElapsedInScene(0);
    setIsPlaying(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, [title, scenes]);

  useEffect(() => {
    if (!isPlaying || !currentScene) return;
    const timer = window.setInterval(() => {
      setElapsedInScene((prev) => {
        if (prev + 0.2 >= currentScene.durationSec) {
          if (sceneIdx + 1 < scenes.length) {
            setSceneIdx((i) => i + 1);
            return 0;
          }
          setIsPlaying(false);
          return currentScene.durationSec;
        }
        return prev + 0.2;
      });
    }, 200);
    return () => window.clearInterval(timer);
  }, [isPlaying, sceneIdx, currentScene, scenes.length]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    if (isPlaying && voiceEnabled && currentScene) {
      const utter = new SpeechSynthesisUtterance(currentScene.narrationScript);
      utter.rate = 1.02;
      window.speechSynthesis.speak(utter);
    }
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [isPlaying, voiceEnabled, sceneIdx, currentScene]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !currentScene) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const progress = Math.min(1, elapsedInScene / Math.max(1, currentScene.durationSec));

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f2744');
    grad.addColorStop(0.6, '#173761');
    grad.addColorStop(1, '#0f2744');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(28, 24, 240, 26);
    ctx.fillStyle = '#bfdbfe';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(
      `SCENE ${currentScene.sceneNumber} OF ${scenes.length} · ${currentScene.title}`,
      38,
      41
    );

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(currentScene.visualHeadline.slice(0, 56), 28, 86);

    ctx.font = '14px system-ui, sans-serif';
    currentScene.bulletPoints.forEach((pt, idx) => {
      const y = 128 + idx * 34;
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(36, y - 5, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f1f5f9';
      ctx.fillText(pt.slice(0, 72), 52, y);
    });

    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(28, h - 76, w - 56, 46);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.6)';
    ctx.strokeRect(28, h - 76, w - 56, 46);
    ctx.fillStyle = '#6ee7b7';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('COACH TIP:', 40, h - 49);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(currentScene.coachingTip.slice(0, 82), 120, h - 49);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(0, h - 6, w, 6);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(0, h - 6, w * progress, 6);
  }, [currentScene, elapsedInScene, scenes.length]);

  if (!currentScene) return null;

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <canvas
          ref={canvasRef}
          width={760}
          height={310}
          aria-label={`Interactive video slide: ${currentScene.title}`}
          className="h-auto w-full bg-[#0f2744]"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous scene"
              disabled={sceneIdx === 0}
              onClick={() => {
                setSceneIdx((i) => Math.max(0, i - 1));
                setElapsedInScene(0);
              }}
              className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:border-blue-600 disabled:opacity-40"
            >
              <SkipBack className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173761] whitespace-nowrap"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-4 w-4" aria-hidden="true" /> Pause Guide
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" aria-hidden="true" /> Play Video Guide
                </>
              )}
            </button>

            <button
              type="button"
              aria-label="Next scene"
              disabled={sceneIdx >= scenes.length - 1}
              onClick={() => {
                setSceneIdx((i) => Math.min(scenes.length - 1, i + 1));
                setElapsedInScene(0);
              }}
              className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:border-blue-600 disabled:opacity-40"
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs tabular-nums text-slate-600">
              Scene {sceneIdx + 1}/{scenes.length} · {Math.floor(elapsedInScene)}s /{' '}
              {currentScene.durationSec}s
            </span>
            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              aria-pressed={voiceEnabled}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                voiceEnabled
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              {voiceEnabled ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> Voiceover On
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" /> Voiceover Off
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {scenes.map((s, idx) => (
          <button
            key={s.sceneNumber}
            type="button"
            onClick={() => {
              setSceneIdx(idx);
              setElapsedInScene(0);
            }}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              idx === sceneIdx
                ? 'border-blue-600 bg-blue-50 text-blue-900'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
            }`}
          >
            {s.sceneNumber}. {s.title}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="text-xs font-semibold text-blue-900">
          Synchronized Narration Script
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
          {currentScene.narrationScript}
        </p>
      </div>
    </div>
  );
};
