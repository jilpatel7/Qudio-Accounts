"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

const poster = "/media/ribbons-still-v1.webp";
const movie = "/media/ribbons-loop-v1.mp4";

export function RibbonBackground({ animated = false, compact = false }: { animated?: boolean; compact?: boolean }) {
  const scene = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const manuallyPaused = useRef(false);
  const syncPlayback = useRef<() => void>(() => {});
  const [paused, setPaused] = useState(false);
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    const player = video.current;
    const container = scene.current;
    if (!animated || !player || !container) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection;
    let visible = false;
    let disposed = false;
    let failed = false;
    const sync = () => {
      const allowed = !motion.matches && !connection?.saveData && !failed;
      setAvailable(allowed);
      if (!allowed || !visible || document.hidden || manuallyPaused.current) {
        player.pause();
        if (!allowed && player.hasAttribute("src")) {
          player.removeAttribute("src");
          player.load();
        }
        return;
      }
      if (!player.hasAttribute("src")) player.src = movie;
      void player.play().catch((error: DOMException) => {
        if (!disposed && error.name !== "AbortError") {
          failed = true;
          sync();
        }
      });
    };
    syncPlayback.current = sync;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }, { threshold: 0.01 });
    observer.observe(container);
    motion.addEventListener("change", sync);
    connection?.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      disposed = true;
      observer.disconnect();
      motion.removeEventListener("change", sync);
      connection?.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      syncPlayback.current = () => {};
      player.pause();
      player.removeAttribute("src");
      player.load();
    };
  }, [animated]);

  return <>
    <div ref={scene} className={`ribbon-scene${compact ? " ribbon-scene-compact" : ""}`} aria-hidden="true">
      {animated && <video ref={video} className="ribbon-video" poster={poster} width={1280} height={720} preload="none" muted loop playsInline disablePictureInPicture tabIndex={-1} />}
      <div className="ribbon-fog" />
    </div>
    {animated && available && <button className="ribbon-toggle" type="button" onClick={() => {
      manuallyPaused.current = !manuallyPaused.current;
      setPaused(manuallyPaused.current);
      syncPlayback.current();
    }}>
      {paused ? <Play size={12} aria-hidden="true" /> : <Pause size={12} aria-hidden="true" />}
      {paused ? "Play background" : "Pause background"}
    </button>}
  </>;
}
