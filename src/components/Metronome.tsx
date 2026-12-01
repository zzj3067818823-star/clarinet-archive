import { useEffect, useRef, useState } from "react";
import { AudioLines, Play, Square, Volume2 } from "lucide-react";

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(Number.isFinite(value) ? value : min)));
}

export function Metronome({ compact = false }: { compact?: boolean }) {
  const [numerator, setNumerator] = useState(4);
  const [denominator, setDenominator] = useState(4);
  const [bpm, setBpm] = useState(80);
  const [volume, setVolume] = useState(0.7);
  const [accentBeat, setAccentBeat] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [activeBeat, setActiveBeat] = useState(-1);
  const timers = useRef<number[]>([]);
  const volumeRef = useRef(volume);
  const accentBeatRef = useRef(accentBeat);

  useEffect(() => { volumeRef.current = volume; }, [volume]);
  useEffect(() => { accentBeatRef.current = accentBeat; }, [accentBeat]);

  useEffect(() => {
    if (!playing || bpm <= 0) return;
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) return;
    const context = new AudioContextConstructor();
    let beat = 0;
    let nextBeatTime = context.currentTime + 0.06;
    const schedule = () => {
      while (nextBeatTime < context.currentTime + 0.12) {
        const currentBeat = beat;
        const accented = currentBeat + 1 === accentBeatRef.current;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = accented ? 1180 : 820;
        gain.gain.setValueAtTime(0.0001, nextBeatTime);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, (accented ? 0.32 : 0.2) * volumeRef.current), nextBeatTime + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, nextBeatTime + 0.075);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(nextBeatTime);
        oscillator.stop(nextBeatTime + 0.08);
        const timer = window.setTimeout(() => setActiveBeat(currentBeat), Math.max(0, (nextBeatTime - context.currentTime) * 1000));
        timers.current.push(timer);
        nextBeatTime += 60 / bpm;
        beat = (beat + 1) % numerator;
      }
    };
    void context.resume();
    schedule();
    const interval = window.setInterval(schedule, 25);
    return () => {
      window.clearInterval(interval);
      timers.current.forEach(window.clearTimeout);
      timers.current = [];
      setActiveBeat(-1);
      void context.close();
    };
  }, [playing, bpm, numerator]);

  function updateTempo(value: number) {
    const next = clamp(value, 0, 500);
    setBpm(next);
    if (next === 0) setPlaying(false);
  }

  function updateNumerator(value: number) {
    const next = clamp(value, 1, 8);
    setNumerator(next);
    setAccentBeat((current) => current > next ? 1 : current);
  }

  return (
    <section className={`metronome ${compact ? "compact" : ""}`} aria-label="节拍器">
      <div className="metronome-heading"><div><span className="mono-label">METRONOME</span><h2><AudioLines size={20} />节拍器</h2></div><span className="metronome-state">{playing ? "进行中" : "已停止"}</span></div>
      <div className="metronome-console">
        <div className="metronome-readout">
          <div className="tempo-readout"><strong>{bpm}</strong><span>BPM</span></div>
          <div className="time-signature" aria-label={`拍号 ${numerator}/${denominator}`}><strong>{numerator}</strong><span>/</span><strong>{denominator}</strong></div>
        </div>
        <div className="beat-indicator" aria-label={`共 ${numerator} 拍，当前第 ${activeBeat + 1} 拍`}>
          {Array.from({ length: numerator }, (_, index) => <span key={index} className={activeBeat === index ? `active ${index + 1 === accentBeat ? "accent" : ""}` : ""} />)}
        </div>
        <div className="metronome-settings">
          <label><span>每小节拍数（1–8）</span><input aria-label="拍号分子" type="number" min="1" max="8" step="1" value={numerator} onChange={(event) => updateNumerator(Number(event.target.value))} /></label>
          <label><span>音符时值（1–8）</span><input aria-label="拍号分母" type="number" min="1" max="8" step="1" value={denominator} onChange={(event) => setDenominator(clamp(Number(event.target.value), 1, 8))} /></label>
          <label className="tempo-input"><span>速度（0–500 BPM）</span><input aria-label="节拍器速度" type="number" min="0" max="500" step="1" value={bpm} onChange={(event) => updateTempo(Number(event.target.value))} /></label>
          <label className="accent-input"><span>重拍位置</span><select aria-label="重拍位置" value={accentBeat} onChange={(event) => setAccentBeat(Number(event.target.value))}><option value={0}>无重拍</option>{Array.from({ length: numerator }, (_, index) => <option key={index + 1} value={index + 1}>第 {index + 1} 拍</option>)}</select></label>
        </div>
        <input className="tempo-slider" aria-label="拖动调整速度" type="range" min="0" max="500" step="1" value={bpm} onChange={(event) => updateTempo(Number(event.target.value))} />
        <div className="volume-control">
          <label htmlFor={compact ? "compact-metronome-volume" : "metronome-volume"}><Volume2 size={17} /><span>音量</span></label>
          <input id={compact ? "compact-metronome-volume" : "metronome-volume"} aria-label="节拍器音量" type="range" min="0" max="1" step="0.01" value={volume} onChange={(event) => setVolume(Number(event.target.value))} />
          <small>跟随设备系统音量</small>
        </div>
        <div className="metronome-footer"><span>{bpm === 0 ? "速度为 0 时节拍器保持停止" : `按 ${numerator}/${denominator} 拍，每分钟 ${bpm} 拍`}</span><button className={`button ${playing ? "secondary" : "primary"}`} onClick={() => setPlaying((value) => !value)} disabled={bpm === 0}>{playing ? <Square size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}{playing ? "停止" : "开始"}</button></div>
      </div>
    </section>
  );
}
