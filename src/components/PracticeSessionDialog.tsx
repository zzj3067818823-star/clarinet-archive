import { useEffect, useRef, useState } from "react";
import { ClipboardEdit, Pause, Play, RotateCcw, Save, Timer, X } from "lucide-react";
import type { ScoreView } from "@contracts/score";
import { makePracticeSession, type PracticeSession } from "@/lib/practice";
import { formatScoreTitle } from "@/lib/catalogue";

type Props = {
  scores: ScoreView[];
  initialScore?: ScoreView | null;
  onClose: () => void;
  onSaved: (session: PracticeSession) => void;
};

function localDateInput(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function timerText(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts = [minutes, seconds].map((part) => String(part).padStart(2, "0"));
  if (hours) parts.unshift(String(hours).padStart(2, "0"));
  return parts.join(":");
}

export function PracticeSessionDialog({ scores, initialScore, onClose, onSaved }: Props) {
  const [selectedId, setSelectedId] = useState(initialScore?.id ?? scores[0]?.id ?? 0);
  const [mode, setMode] = useState<"timer" | "manual">("timer");
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [minutes, setMinutes] = useState(30);
  const [tempo, setTempo] = useState("");
  const [notes, setNotes] = useState("");
  const [practiceDate, setPracticeDate] = useState(localDateInput());
  const [error, setError] = useState("");
  const startedAt = useRef<number | null>(null);
  const elapsedBeforeStart = useRef(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const selectedScore = scores.find((score) => score.id === selectedId) ?? initialScore ?? null;

  useEffect(() => {
    if (!running) return;
    const update = () => {
      if (startedAt.current !== null) {
        setElapsed(elapsedBeforeStart.current + Math.floor((Date.now() - startedAt.current) / 1000));
      }
    };
    update();
    const interval = window.setInterval(update, 500);
    return () => window.clearInterval(interval);
  }, [running]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  function pauseTimer() {
    if (startedAt.current !== null) {
      elapsedBeforeStart.current += Math.floor((Date.now() - startedAt.current) / 1000);
      setElapsed(elapsedBeforeStart.current);
    }
    startedAt.current = null;
    setRunning(false);
  }

  function toggleTimer() {
    if (running) {
      pauseTimer();
    } else {
      startedAt.current = Date.now();
      setRunning(true);
    }
    setError("");
  }

  function resetTimer() {
    setRunning(false);
    startedAt.current = null;
    elapsedBeforeStart.current = 0;
    setElapsed(0);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!selectedScore) return setError("请选择本次练习的曲谱。");
    const sessionMinutes = mode === "timer" ? Math.ceil(elapsed / 60) : Math.round(minutes);
    if (!sessionMinutes || sessionMinutes < 1) return setError(mode === "timer" ? "请先开始计时，或改用手动记录。" : "练习时长至少为 1 分钟。");
    if (sessionMinutes > 1440) return setError("单次练习时长不能超过 1440 分钟。");
    const parsedTempo = tempo ? Number(tempo) : null;
    if (parsedTempo !== null && (!Number.isFinite(parsedTempo) || parsedTempo < 20 || parsedTempo > 300)) return setError("速度应在 20–300 BPM 之间。");
    if (mode === "manual" && (!practiceDate || practiceDate > localDateInput())) return setError("练习日期不能晚于今天。");
    const practicedAt = mode === "manual" ? new Date(`${practiceDate}T12:00:00`) : new Date();
    if (Number.isNaN(practicedAt.getTime())) return setError("请输入有效的练习日期。");
    setRunning(false);
    onSaved(makePracticeSession({ score: selectedScore, minutes: sessionMinutes, tempo: parsedTempo, notes, practicedAt }));
  }

  return (
    <div className="overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="practice-dialog" role="dialog" aria-modal="true" aria-labelledby="practice-dialog-title" tabIndex={-1} ref={dialogRef}>
        <div className="dialog-heading">
          <div><span className="mono-label">PRACTICE LOG</span><h2 id="practice-dialog-title">记录一次练习</h2></div>
          <button className="icon-button" onClick={onClose} aria-label="关闭练习记录"><X size={20} /></button>
        </div>
        <form onSubmit={submit} className="practice-form">
          <label className="field wide"><span>练习曲谱</span><select value={selectedId} onChange={(event) => setSelectedId(Number(event.target.value))}>{scores.map((score) => <option value={score.id} key={score.id}>{formatScoreTitle(score)} · {score.composer}</option>)}</select></label>
          <div className="mode-tabs practice-mode-tabs" role="tablist" aria-label="记录方式">
            <button type="button" role="tab" aria-selected={mode === "timer"} className={mode === "timer" ? "active" : ""} onClick={() => { setMode("timer"); setError(""); }}><Timer size={17} />计时练习</button>
            <button type="button" role="tab" aria-selected={mode === "manual"} className={mode === "manual" ? "active" : ""} onClick={() => { setMode("manual"); pauseTimer(); setError(""); }}><ClipboardEdit size={17} />手动补记</button>
          </div>
          {mode === "timer" ? (
            <section className="timer-panel" aria-label="练习计时器">
              <span className="timer-display" role="timer" aria-live="off">{timerText(elapsed)}</span>
              <p>{running ? "正在计时，保持专注。" : elapsed ? "已暂停，可以继续或保存。" : "准备好后开始计时。"}</p>
              <div className="timer-actions">
                <button type="button" className="button primary" onClick={toggleTimer}>{running ? <Pause size={18} /> : <Play size={18} />}{running ? "暂停" : elapsed ? "继续" : "开始练习"}</button>
                <button type="button" className="button secondary" onClick={resetTimer} disabled={!elapsed && !running}><RotateCcw size={17} />重置</button>
              </div>
            </section>
          ) : (
            <div className="form-grid manual-session-fields">
              <label className="field"><span>练习时长（分钟）*</span><input type="number" min="1" max="1440" required value={minutes} onChange={(event) => setMinutes(Number(event.target.value))} /></label>
              <label className="field"><span>练习日期 *</span><input type="date" required max={localDateInput()} value={practiceDate} onChange={(event) => setPracticeDate(event.target.value)} /></label>
            </div>
          )}
          <div className="form-grid practice-extra-fields">
            <label className="field"><span>速度（BPM，选填）</span><input type="number" min="20" max="300" value={tempo} onChange={(event) => setTempo(event.target.value)} placeholder="例如 96" /></label>
            <label className="field wide"><span>练习备注</span><textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="例如：第二乐章 32–48 小节，注意换气和连音。" maxLength={1000} /></label>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions"><button type="button" className="button secondary" onClick={onClose}>取消</button><button className="button primary" disabled={!selectedScore}><Save size={17} />保存练习记录</button></div>
        </form>
      </div>
    </div>
  );
}
