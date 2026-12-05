import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const STORAGE_KEY = "bpmpanda_bpm";

function readSavedBpm(defaultBpm) {
  const saved = localStorage.getItem(STORAGE_KEY);
  const parsed = saved ? parseInt(saved, 10) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : defaultBpm;
}

function useMetronome(active, bpm) {
  const schedulerRef = useRef(null);
  const audioRef = useRef(null);
  const prevActiveRef = useRef(false);
  const sampleBufferRef = useRef(null);
  const nextTimeRef = useRef(0);

  const initAudio = () => {
    if (!audioRef.current) {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      audioRef.current = ctx;
    }
    // resume if suspended (iOS)
    if (audioRef.current.state === "suspended") {
      audioRef.current.resume();
    }
  };

  const ensureSample = async () => {
    if (!audioRef.current || sampleBufferRef.current) return;
    try {
      const res = await fetch("/tick.wav");
      if (!res.ok) return;
      const arr = await res.arrayBuffer();
      const buf = await audioRef.current.decodeAudioData(arr.slice(0));
      sampleBufferRef.current = buf;
    } catch {
      // Leave the sample unset so playback can try loading it again next time.
    }
  };

  const schedule = () => {
    const ctx = audioRef.current;
    const buf = sampleBufferRef.current;
    if (!ctx || !buf) return;
    const scheduleAheadTime = 0.12; // seconds
    const increment = 60 / bpm; // seconds per beat
    const tailTrim = 0.67;
    while (nextTimeRef.current < ctx.currentTime + scheduleAheadTime) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(nextTimeRef.current);
      src.stop(nextTimeRef.current + buf.duration * tailTrim);
      nextTimeRef.current += increment;
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (!active) {
      if (schedulerRef.current) clearInterval(schedulerRef.current);
      schedulerRef.current = null;
      prevActiveRef.current = active;
      return;
    }
    initAudio();
    (async () => {
      await ensureSample();
      if (cancelled) return;
      const ctx = audioRef.current;
      // Start slightly ahead to stabilize first ticks
      const startOffset = 0.03;
      nextTimeRef.current = Math.max(ctx.currentTime + startOffset, nextTimeRef.current || 0);
      if (schedulerRef.current) clearInterval(schedulerRef.current);
      schedule();
      schedulerRef.current = setInterval(schedule, 25);
      prevActiveRef.current = active;
    })();
    return () => {
      cancelled = true;
      if (schedulerRef.current) clearInterval(schedulerRef.current);
      schedulerRef.current = null;
    };
  }, [active, bpm]);
}

export default function App() {
  const initialBpm = useMemo(() => readSavedBpm(60), []);
  const [bpm, setBpm] = useState(initialBpm);
  const [minBpm, setMinBpm] = useState(() => Math.max(0, Math.min(30, initialBpm)));
  const [maxBpm, setMaxBpm] = useState(() => Math.max(400, initialBpm));
  const [running, setRunning] = useState(false);
  const [, setTapTimes] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [draftBpm, setDraftBpm] = useState(initialBpm);

  // persist BPM
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, String(bpm));
  }, [bpm]);

  // Drive metronome directly from committed BPM
  useMetronome(running, bpm);

  const setBpmExpand = useCallback((v) => {
    const next = Math.max(0, Math.round(v));
    setMinBpm((m) => (next < m ? next : m));
    setMaxBpm((M) => (next > M ? next : M));
    setBpm(next);
  }, []);

  const handleSliderChange = (e) => {
    if (!dragging) return;
    setDraftBpm(Number(e.target.value));
  };

  const handleSliderPointerDown = () => setDragging(true);
  const handleSliderPointerUp = (e) => {
    setDragging(false);
    setBpmExpand(Number(e.target.value));
  };

  // Keep draft in sync when bpm changes from other controls
  useEffect(() => {
    if (!dragging) setDraftBpm(bpm);
  }, [bpm, dragging]);

  const adjust = (delta) => () => setBpmExpand(bpm + delta);

  // Tap tempo handling: rolling window of past 5s
  const MIN_TAP_INTERVAL_MS = 120;
  const onTap = useCallback(() => {
    const now = performance.now();
    setTapTimes((prev) => {
      const windowed = prev.filter((t) => now - t <= 3000).concat(now);
      const intervals = [];
      for (let i = 1; i < windowed.length; i++) {
        const d = windowed[i] - windowed[i - 1];
        if (d >= MIN_TAP_INTERVAL_MS) intervals.push(d);
      }
      if (intervals.length >= 1) {
        const sorted = intervals.slice().sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
        const bpmCalc = 60_000 / median;
        if (Number.isFinite(bpmCalc) && bpmCalc > 0) setBpmExpand(bpmCalc);
      }
      return windowed;
    });
  }, [setBpmExpand]);

  // Keyboard support for debugging/desktop
  useEffect(() => {
    const h = (e) => {
      if (e.key === " ") {
        e.preventDefault();
        setRunning((r) => !r);
      }
      if (e.key === "Enter") onTap();
      if (e.key === "ArrowUp") setBpmExpand(bpm + 1);
      if (e.key === "ArrowDown") setBpmExpand(bpm - 1);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [bpm, onTap, setBpmExpand]);

  const Panel = useMemo(() => {
    return (
      <div className="panel">
        <div className="header">
          <div className="title">BPM Panda</div>
          <div className="bpm-display" aria-live="polite">
            {dragging ? draftBpm : bpm} BPM
          </div>
        </div>

        <div className="slider-section">
          <input
            type="range"
            min={minBpm}
            max={maxBpm}
            step="1"
            value={dragging ? draftBpm : bpm}
            onChange={handleSliderChange}
            onPointerDown={handleSliderPointerDown}
            onPointerUp={handleSliderPointerUp}
            aria-label="BPM"
          />
          <div className="ticks">
            <span>{minBpm}</span>
            <span>{Math.round((minBpm + maxBpm) / 2)}</span>
            <span>{maxBpm}</span>
          </div>
        </div>

        <div className="adjust-buttons">
          <button onClick={adjust(-10)}>-10</button>
          <button onClick={adjust(-1)}>-1</button>
          <button onClick={adjust(1)}>+1</button>
          <button onClick={adjust(10)}>+10</button>
        </div>

        <div className="tap-section">
          <button className="tap-zone" onPointerDown={onTap} aria-label="Tap Tempo">
            Tap BPM
          </button>
        </div>

        <div className="play-section">
          <button className={`play ${running ? "stop" : ""}`} onClick={() => setRunning((r) => !r)}>
            {running ? "Stop" : "Play"}
          </button>
        </div>
      </div>
    );
  }, [
    bpm,
    running,
    adjust,
    handleSliderChange,
    handleSliderPointerDown,
    handleSliderPointerUp,
    onTap,
    minBpm,
    maxBpm,
    dragging,
    draftBpm,
  ]);

  return <div className="app-root">{Panel}</div>;
}
