import {
  CalendarDays,
  Clock3,
  Flame,
  Library,
  ListMusic,
  Play,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import type { ScoreView } from "@contracts/score";
import { Metronome } from "@/components/Metronome";
import {
  formatDuration,
  formatPracticeDate,
  getPracticeStats,
  PRACTICE_STATUS,
  type PracticePlan,
  type PracticeSession,
  type PracticeStatus,
} from "@/lib/practice";

type Props = {
  scores: ScoreView[];
  plans: PracticePlan[];
  sessions: PracticeSession[];
  onUpdatePlan: (plan: PracticePlan) => void;
  onRecord: (score?: ScoreView) => void;
  onBrowse: () => void;
  onDeleteSession: (id: string) => void;
};

function localDayKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function PracticeStudio({ scores, plans, sessions, onUpdatePlan, onRecord, onBrowse, onDeleteSession }: Props) {
  const stats = getPracticeStats(sessions);
  const weeklyTarget = plans.reduce((sum, plan) => sum + plan.targetMinutes, 0);
  const weeklyProgress = weeklyTarget ? Math.min(100, Math.round((stats.weekMinutes / weeklyTarget) * 100)) : 0;
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const key = localDayKey(date);
    const minutes = sessions
      .filter((session) => localDayKey(new Date(session.practicedAt)) === key)
      .reduce((sum, session) => sum + session.minutes, 0);
    return {
      key,
      label: new Intl.DateTimeFormat("zh-CN", { weekday: "short" }).format(date),
      day: date.getDate(),
      minutes,
    };
  });
  const chartMax = Math.max(60, ...days.map((day) => day.minutes));

  return (
    <div className="practice-studio">
      <section className="practice-hero">
        <div>
          <span className="mono-label">PRACTICE STUDIO</span>
          <h1>把练习，积累成看得见的进度。</h1>
          <p>为每份曲谱设定阶段和周目标，用计时或补记留下练习轨迹。数据仅保存在当前浏览器。</p>
        </div>
        <div className="practice-hero-actions">
          {scores.length > 0 && <button className="button primary" onClick={() => onRecord()}><Plus size={18} />记录练习</button>}
          <button className="button secondary" onClick={onBrowse}><Library size={17} />去曲谱库选择</button>
        </div>
      </section>

      <div className="practice-tools"><Metronome /></div>

      <section className="practice-stats" aria-label="练习统计">
        <article><Clock3 size={19} /><div><strong>{formatDuration(stats.weekMinutes)}</strong><span>本周练习</span></div></article>
        <article><CalendarDays size={19} /><div><strong>{stats.weekSessions} 次</strong><span>本周次数</span></div></article>
        <article><ListMusic size={19} /><div><strong>{formatDuration(stats.totalMinutes)}</strong><span>累计练习</span></div></article>
        <article><Flame size={19} /><div><strong>{stats.streakDays} 天</strong><span>连续练习</span></div></article>
      </section>

      <section className="practice-overview" aria-labelledby="practice-overview-title">
        <div className="weekly-target">
          <div className="section-heading compact">
            <div><span className="mono-label">WEEKLY TARGET</span><h2 id="practice-overview-title">本周目标</h2></div>
            <Target size={22} />
          </div>
          {weeklyTarget > 0 ? (
            <>
              <p><strong>{formatDuration(stats.weekMinutes)}</strong><span> / {formatDuration(weeklyTarget)}</span></p>
              <div className="target-track" role="progressbar" aria-label="本周练习目标" aria-valuemin={0} aria-valuemax={100} aria-valuenow={weeklyProgress}><span style={{ width: `${weeklyProgress}%` }} /></div>
              <small>{weeklyProgress >= 100 ? "本周目标已达成，保持自己的节奏。" : `已完成 ${weeklyProgress}%，还差 ${formatDuration(Math.max(0, weeklyTarget - stats.weekMinutes))}。`}</small>
            </>
          ) : (
            <div className="target-empty"><p>还没有设置每周目标。</p><button onClick={onBrowse}>从曲谱详情创建计划</button></div>
          )}
        </div>
        <div className="week-chart-block">
          <div className="section-heading compact"><div><span className="mono-label">LAST 7 DAYS</span><h2>最近七天</h2></div><span className="chart-total">{formatDuration(days.reduce((sum, day) => sum + day.minutes, 0))}</span></div>
          <div className="week-chart" role="img" aria-label={`最近七天共练习 ${days.reduce((sum, day) => sum + day.minutes, 0)} 分钟`}>
            {days.map((day) => (
              <div className="day-bar" key={day.key} title={`${day.key}：${formatDuration(day.minutes)}`}>
                <span className="bar-value">{day.minutes ? `${day.minutes}′` : ""}</span>
                <div className="bar-track"><span style={{ height: `${day.minutes ? Math.max(8, (day.minutes / chartMax) * 100) : 0}%` }} /></div>
                <span className="bar-label">{day.label}</span><small>{day.day} 日</small>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="practice-columns">
        <section className="practice-plans" aria-labelledby="practice-plans-title">
          <div className="section-heading">
            <div><span className="mono-label">MY REPERTOIRE</span><h2 id="practice-plans-title">练习计划</h2></div>
            <span>{plans.length} 份曲谱</span>
          </div>
          {plans.length === 0 ? (
            <div className="practice-empty"><ListMusic size={28} /><h3>从一份曲谱开始</h3><p>在曲谱详情中设置练习阶段与每周目标，它会出现在这里。</p><button className="button secondary" onClick={onBrowse}>去曲谱库选择</button></div>
          ) : (
            <div className="plan-list">
              {plans.map((plan) => {
                const score = scores.find((item) => item.id === plan.scoreId);
                const planMinutes = sessions
                  .filter((session) => session.scoreId === plan.scoreId && Date.parse(session.practicedAt) >= (() => { const date = new Date(); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() - ((date.getDay() + 6) % 7)); return date.getTime(); })())
                  .reduce((sum, session) => sum + session.minutes, 0);
                return (
                  <article className="plan-card" key={plan.scoreId}>
                    <div className="plan-title"><div><strong>{plan.title}</strong><span>{plan.composer}</span></div>{score && <button className="plan-record" onClick={() => onRecord(score)} aria-label={`记录${plan.title}练习`}><Play size={16} fill="currentColor" />记录</button>}</div>
                    <div className="plan-controls">
                      <label><span>练习阶段</span><select value={plan.status} onChange={(event) => onUpdatePlan({ ...plan, status: event.target.value as PracticeStatus, updatedAt: new Date().toISOString() })}>{Object.entries(PRACTICE_STATUS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
                      <label><span>每周目标（分钟）</span><input type="number" min="0" max="10080" step="5" value={plan.targetMinutes} onChange={(event) => onUpdatePlan({ ...plan, targetMinutes: Math.min(10080, Math.max(0, Number(event.target.value) || 0)), updatedAt: new Date().toISOString() })} /></label>
                    </div>
                    <p className="plan-progress">本周已练 {formatDuration(planMinutes)}{plan.targetMinutes > 0 ? ` · 目标 ${formatDuration(plan.targetMinutes)}` : " · 未设时长目标"}</p>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="practice-history" aria-labelledby="practice-history-title">
          <div className="section-heading">
            <div><span className="mono-label">PRACTICE LOG</span><h2 id="practice-history-title">最近记录</h2></div>
            {scores.length > 0 && <button className="section-add" onClick={() => onRecord()}><Plus size={16} />补记</button>}
          </div>
          {sessions.length === 0 ? (
            <div className="practice-empty"><Clock3 size={28} /><h3>第一条练习记录</h3><p>完成一次计时，或手动补记今天的练习。</p>{scores.length > 0 ? <button className="button primary" onClick={() => onRecord()}>记录一次练习</button> : <button className="button secondary" onClick={onBrowse}>去曲谱库选择</button>}</div>
          ) : (
            <ol className="session-list">
              {sessions.slice(0, 12).map((session) => (
                <li key={session.id}>
                  <div className="session-date"><strong>{formatPracticeDate(session.practicedAt)}</strong><span>{formatDuration(session.minutes)}{session.tempo ? ` · ${session.tempo} BPM` : ""}</span></div>
                  <div className="session-copy"><strong>{session.title}</strong><span>{session.composer}</span>{session.notes && <p>{session.notes}</p>}</div>
                  <button className="session-delete" aria-label={`删除${session.title}在${formatPracticeDate(session.practicedAt)}的练习记录`} onClick={() => { if (window.confirm("删除这条练习记录？此操作无法撤销。")) onDeleteSession(session.id); }}><Trash2 size={16} /></button>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
      <footer className="library-footer"><p>练习计划与记录只保存在当前浏览器，不会上传或自动同步。</p><span>LOCAL PRACTICE · KEEP PLAYING</span></footer>
    </div>
  );
}
