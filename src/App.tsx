import { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  Archive,
  ArrowUpDown,
  Bookmark,
  ChevronRight,
  Download,
  HardDrive,
  Library,
  LockKeyhole,
  KeyRound,
  Music2,
  Plus,
  Search,
  SlidersHorizontal,
  Timer,
  X,
} from "lucide-react";
import { OPTIONS, type ScoreView } from "@contracts/score";
import { trpc } from "@/providers/trpc";
import { UploadDialog } from "@/components/UploadDialog";
import { BackupDialog } from "@/components/BackupDialog";
import { ScoreDetail } from "@/components/ScoreDetail";
import { ScoreViewer } from "@/components/ScoreViewer";
import { PracticeSessionDialog } from "@/components/PracticeSessionDialog";
import { PracticeStudio } from "@/components/PracticeStudio";
import { cacheCatalogue, getOfflineScores, readCachedCatalogue } from "@/lib/offline";
import {
  addPracticeSession,
  deletePracticeSession,
  readPracticePlans,
  readPracticeSessions,
  savePracticePlan,
  type PracticePlan,
} from "@/lib/practice";
import {
  downloadScoresCsv,
  formatScoreTitle,
  matchesCatalogue,
  sortScores,
  type CatalogueFilters,
  type ScoreSort,
} from "@/lib/catalogue";
import { EXAMPLE_SCORES } from "@/lib/examples";
import { useActivation } from "@/providers/activationContext";
import { ContactAuthor } from "@/components/ContactAuthor";
import { DeactivationDialog } from "@/components/DeactivationDialog";
import { UpdateAnnouncement } from "@/components/UpdateAnnouncement";

const emptyFilters: CatalogueFilters = {
  instrumentation: "",
  period: "",
  genre: "",
  relation: "",
  clarinetType: "",
};

const filterLabels: Record<keyof CatalogueFilters, string> = {
  instrumentation: "演奏形式",
  period: "创作时期",
  genre: "体裁",
  relation: "原作关系",
  clarinetType: "单簧管类型",
};

function readFavorites() {
  try {
    return new Set<number>(JSON.parse(localStorage.getItem("clarinet-favorites") ?? "[]"));
  } catch {
    return new Set<number>();
  }
}

export default function App() {
  const { activated, deviceInfo, requestActivation, deactivate } = useActivation();
  const [deactivationConfirmOpen, setDeactivationConfirmOpen] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [filters, setFilters] = useState<CatalogueFilters>(emptyFilters);
  const [sort, setSort] = useState<ScoreSort>("default");
  const [visibleCount, setVisibleCount] = useState(60);
  const [favorites, setFavorites] = useState<Set<number>>(readFavorites);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selected, setSelected] = useState<ScoreView | null>(null);
  const [viewerScore, setViewerScore] = useState<ScoreView | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [uploadPrefill, setUploadPrefill] = useState<ScoreView | null>(null);
  const [mobileFilters, setMobileFilters] = useState(false);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [practiceDialogOpen, setPracticeDialogOpen] = useState(false);
  const [practiceScore, setPracticeScore] = useState<ScoreView | null>(null);
  const [plans, setPlans] = useState(readPracticePlans);
  const [sessions, setSessions] = useState(readPracticeSessions);
  const [toast, setToast] = useState("");
  const [offlineScores, setOfflineScores] = useState<ScoreView[]>([]);
  const [offlineVersion, setOfflineVersion] = useState(0);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const staticOnly = import.meta.env.VITE_STATIC_ONLY === "true";
  const list = trpc.scores.list.useQuery(
    { q: deferredQuery, ...filters },
    { retry: 1, enabled: isOnline && !staticOnly },
  );
  const stats = trpc.scores.stats.useQuery(undefined, { retry: 1, enabled: isOnline && !staticOnly });

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    if (!mobileFilters) return;
    const closeOnEscape = (event: KeyboardEvent) => event.key === "Escape" && setMobileFilters(false);
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [mobileFilters]);

  useEffect(() => {
    getOfflineScores().then(setOfflineScores).catch(() => setOfflineScores([]));
  }, [offlineVersion]);

  useEffect(() => {
    if (list.data && !deferredQuery && !Object.values(filters).some(Boolean)) {
      cacheCatalogue(list.data);
    }
  }, [list.data, deferredQuery, filters]);

  const cachedCatalogue = useMemo(() => readCachedCatalogue(), []);
  const usingLocalCatalogue = staticOnly || !isOnline || list.isError;
  const fallbackCatalogue = cachedCatalogue.length ? cachedCatalogue : EXAMPLE_SCORES;
  const remoteScores = list.data ?? fallbackCatalogue.filter(
    (score) => matchesCatalogue(score, deferredQuery, filters),
  );
  const localMatches = offlineScores.filter((score) => matchesCatalogue(score, deferredQuery, filters));
  const allScores = [...localMatches, ...remoteScores];
  const practiceScores = [...offlineScores, ...(list.data ?? fallbackCatalogue)];
  const visibleScores = allScores.filter((score) => !favoritesOnly || favorites.has(score.id));
  const scores = sortScores(visibleScores, sort);
  const catalogueTotal = stats.data?.total ?? fallbackCatalogue.length;
  const totalCount = catalogueTotal + offlineScores.length;
  const composerCount = stats.data?.composers
    ?? new Set([...fallbackCatalogue, ...offlineScores].map((score) => score.composer)).size;
  const groupCount = stats.data?.groups
    ?? new Set([...fallbackCatalogue, ...offlineScores].map((score) => score.instrumentation)).size;
  const activeCount = Object.values(filters).filter(Boolean).length;

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3200);
  }

  function toggleFavorite(id: number) {
    setFavorites((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      localStorage.setItem("clarinet-favorites", JSON.stringify([...next]));
      return next;
    });
  }

  function clearFilters() {
    setFilters(emptyFilters);
    setQuery("");
    setFavoritesOnly(false);
    setSort("default");
  }

  function exportResults() {
    downloadScoresCsv(scores);
    notify(`已导出 ${scores.length} 条曲谱记录`);
  }

  function showCatalogue(showFavorites = false) {
    setPracticeOpen(false);
    setFavoritesOnly(showFavorites);
  }

  function showPracticeStudio() {
    clearFilters();
    setSelected(null);
    setPracticeOpen(true);
  }

  function recordPractice(score?: ScoreView) {
    setPracticeScore(score ?? null);
    setPracticeDialogOpen(true);
  }

  function updatePracticePlan(plan: PracticePlan) {
    setPlans(savePracticePlan(plan));
  }

  const filterContent = (
    <>
      <div className="filter-heading">
        <span>演奏形式</span>
        {activeCount > 0 && <button onClick={() => setFilters(emptyFilters)}>清除</button>}
      </div>
      <div className="filter-list">
        <button className={!filters.instrumentation ? "active" : ""} onClick={() => setFilters((current) => ({ ...current, instrumentation: "" }))}>
          <span>全部形式</span><ChevronRight size={15} />
        </button>
        {OPTIONS.instrumentation.map((item) => (
          <button
            key={item}
            className={filters.instrumentation === item ? "active" : ""}
            onClick={() => {
              setFilters((current) => ({ ...current, instrumentation: item }));
              setFavoritesOnly(false);
            }}
          >
            <span>{item}</span><ChevronRight size={15} />
          </button>
        ))}
      </div>
      <div className="filter-heading"><span>创作时期</span></div>
      <div className="period-cloud">
        {OPTIONS.period.map((item) => (
          <button
            key={item}
            className={filters.period === item ? "active" : ""}
            aria-pressed={filters.period === item}
            onClick={() => setFilters((current) => ({ ...current, period: current.period === item ? "" : item }))}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="archive-note"><HardDrive size={17} /><p>本机曲谱保存在当前浏览器中。清除数据前，请在详情页下载备份。</p></div>
    </>
  );

  return (
    <div className={`app-shell ${activated ? "is-activated" : "is-locked has-contact-bar"}`} onClickCapture={(event) => {
      if (activated) return;
      const target = event.target instanceof Element ? event.target.closest('[data-requires-activation="true"]') : null;
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      requestActivation();
    }}>
      <a className="skip-link" href="#library">{practiceOpen ? "跳到练习台" : "跳到曲谱目录"}</a>
      <ContactAuthor />
      {activated && <div className="device-status-bar" aria-label={`当前设备 ${deviceInfo.deviceName}，已激活设备 ${deviceInfo.deviceCount}/${deviceInfo.maxDevices}`}>
        <span className="device-status-name"><HardDrive size={15} />当前设备：{deviceInfo.deviceName}</span>
        <span className="device-status-count">已激活设备 {deviceInfo.deviceCount}/{deviceInfo.maxDevices}</span>
      </div>}
      <header className="topbar">
        <button className="brand" onClick={() => { clearFilters(); setPracticeOpen(false); }} aria-label="返回全部曲谱">
          <span className="brand-mark"><Music2 size={21} /></span>
          <strong>单簧管曲谱库</strong>
        </button>
        <div className="topbar-meta"><span className="status-dot" />{isOnline ? "本机优先 · 离线可用" : "当前离线 · 本机目录"}</div>
        <nav className="top-actions" aria-label="主要操作">
          {activated ? (
            <button className="activation-open-button deactivation-button" onClick={() => setDeactivationConfirmOpen(true)} aria-label="取消激活"><KeyRound size={17} /><span>取消激活</span></button>
          ) : (
            <button className="activation-open-button" onClick={requestActivation} aria-label="输入激活码"><KeyRound size={17} /><span>激活</span></button>
          )}
          <button className="practice-open-button" onClick={showPracticeStudio} aria-label="打开练习台" aria-disabled={!activated} data-requires-activation={!activated}><Timer size={18} /><span>练习台</span></button>
          <button className="backup-open-button" onClick={() => setBackupOpen(true)} aria-label="备份与恢复"><Archive size={17} /><span>备份</span></button>
          <button className="upload-button" onClick={() => { setUploadPrefill(null); setUploadOpen(true); }} aria-disabled={!activated} data-requires-activation={!activated}><Plus size={17} />收录曲谱</button>
        </nav>
      </header>

      <aside className="sidebar">
        <nav className="main-nav" aria-label="曲谱视图">
          <button className={!practiceOpen && !favoritesOnly ? "active" : ""} onClick={() => showCatalogue(false)}><Library size={18} />全部曲谱<span>{totalCount}</span></button>
          <button className={!practiceOpen && favoritesOnly ? "active" : ""} onClick={() => showCatalogue(true)}><Bookmark size={18} />我的收藏<span>{favorites.size}</span></button>
          <button className={practiceOpen ? "active practice-nav" : "practice-nav"} onClick={showPracticeStudio} aria-disabled={!activated} data-requires-activation={!activated}><Timer size={18} />练习台<span>{sessions.length}</span></button>
        </nav>
        {!practiceOpen && filterContent}
      </aside>

      <main id="library" className="main-content">
        {!activated && <section className="activation-banner" aria-label="参观模式提示">
          <div><LockKeyhole size={22} /><div><strong>当前为参观模式</strong><p>可以浏览、搜索和筛选曲谱目录；激活后可查看文件、下载、收录、收藏、导出，并使用练习台与节拍器。</p></div></div>
          <button className="button primary" onClick={requestActivation}><KeyRound size={17} />输入激活码</button>
        </section>}
        {practiceOpen ? (
          <PracticeStudio
            scores={practiceScores}
            plans={plans}
            sessions={sessions}
            onUpdatePlan={updatePracticePlan}
            onRecord={recordPractice}
            onBrowse={() => showCatalogue(false)}
            onDeleteSession={(id) => { setSessions(deletePracticeSession(id)); notify("已删除练习记录"); }}
          />
        ) : (
          <>
        <section className="library-intro">
          <div>
            <span className="mono-label">CLARINET ARCHIVE</span>
            <h1>{favoritesOnly ? "我的收藏" : "找到下一份要练的谱。"}</h1>
            <p>按作品、作曲家、编制与时期整理你的单簧管曲目。公开来源与本机文件各归其位，练习时不再翻找。</p>
          </div>
          <div className="intro-stats" aria-label="曲谱库统计">
            <div><strong>{totalCount}</strong><span>收录作品</span></div>
            <div><strong>{composerCount}</strong><span>位作曲家</span></div>
            <div><strong>{groupCount}</strong><span>种演奏形式</span></div>
          </div>
        </section>

        <section className="search-panel" aria-label="搜索和筛选">
          <div className="search-row">
            <div className="search-box">
              <Search size={21} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索作品、作曲家或作品号，例如莫扎特、K.622" aria-label="搜索曲谱" />
              {query && <button onClick={() => setQuery("")} aria-label="清空搜索"><X size={17} /></button>}
            </div>
            <button className="mobile-filter-button" onClick={() => setMobileFilters(true)}><SlidersHorizontal size={18} />筛选{activeCount ? ` ${activeCount}` : ""}</button>
          </div>
          <div className="quick-filters">
            <label>体裁<select value={filters.genre} onChange={(event) => setFilters((current) => ({ ...current, genre: event.target.value }))}><option value="">全部体裁</option>{OPTIONS.genre.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label>原作关系<select value={filters.relation} onChange={(event) => setFilters((current) => ({ ...current, relation: event.target.value }))}><option value="">原作与改编</option>{OPTIONS.relation.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label>乐器<select value={filters.clarinetType} onChange={(event) => setFilters((current) => ({ ...current, clarinetType: event.target.value }))}><option value="">全部单簧管</option>{OPTIONS.clarinetType.map((item) => <option key={item}>{item}</option>)}</select></label>
          </div>
        </section>

        {usingLocalCatalogue && (
          <div className="local-mode-note"><HardDrive size={15} /><span>正在使用本机目录；新收录的内容可仅保存在此浏览器。</span>{isOnline && <button onClick={() => list.refetch()}>重新连接</button>}</div>
        )}

        <div className="results-toolbar">
          <p><strong>{scores.length}</strong> 条结果{deferredQuery && <span> · “{deferredQuery}”</span>}</p>
          <div className="results-actions">
            <label className="sort-control"><ArrowUpDown size={14} /><span className="sr-only">排序方式</span><select value={sort} onChange={(event) => setSort(event.target.value as ScoreSort)} aria-label="排序方式"><option value="default">默认排序</option><option value="title">按作品名</option><option value="composer">按作曲家</option><option value="difficulty">按难度</option></select></label>
            <button onClick={exportResults} disabled={!scores.length} aria-disabled={!activated} data-requires-activation={!activated}><Download size={15} />导出 CSV</button>
          </div>
        </div>

        {(activeCount > 0 || favoritesOnly) && (
          <div className="active-filters" aria-label="当前筛选条件">
            {favoritesOnly && <button onClick={() => setFavoritesOnly(false)}>我的收藏<X size={13} /></button>}
            {(Object.keys(filters) as (keyof CatalogueFilters)[]).filter((key) => filters[key]).map((key) => (
              <button key={key} onClick={() => setFilters((current) => ({ ...current, [key]: "" }))}><span>{filterLabels[key]}：{filters[key]}</span><X size={13} /></button>
            ))}
            <button className="clear-all" onClick={clearFilters}>全部清除</button>
          </div>
        )}

        {list.isPending && !usingLocalCatalogue && allScores.length === 0 ? (
          <div className="loading-list" aria-label="正在加载">{[1, 2, 3, 4].map((number) => <div key={number} />)}</div>
        ) : scores.length === 0 ? (
          <div className="empty-state"><Search size={30} /><h2>{favoritesOnly ? "收藏夹还是空的" : "没有找到对应曲谱"}</h2><p>{favoritesOnly ? "在曲谱条目上点击收藏，就能在这里快速找到。" : "试试减少筛选条件，或收录一份新曲谱。"}</p><button className="button primary" onClick={clearFilters}>查看全部曲谱</button></div>
        ) : (
          <section className="score-list" aria-label="曲谱搜索结果">
            <div className="score-list-header"><span>作品</span><span>分类</span><span>来源</span><span>操作</span></div>
            {scores.slice(0, visibleCount).map((score) => (
              <article className="score-row" key={score.id}>
                <button className="score-main" onClick={() => setSelected(score)} aria-label={`查看${score.title}详情`}>
                  <span className="catalogue-number">{score.id < 0 ? "LOCAL" : score.catalogue || String(score.id).padStart(4, "0")}</span>
                  <span><strong>{formatScoreTitle(score)}</strong><small>{score.composer}</small></span>
                </button>
                <div className="score-category"><span>{score.instrumentation}</span><small>{score.period} · {score.genre} · {score.difficulty}</small></div>
                <div className="score-source"><span>{score.id < 0 ? "本机曲谱" : score.sourceName}</span><small>{score.id < 0 ? "点击详情 · 可离线" : score.fileKey ? "已存文件" : "来源目录"}</small></div>
                <div className="row-actions">
                  <button className={favorites.has(score.id) ? "favorite active" : "favorite"} onClick={() => toggleFavorite(score.id)} aria-label={favorites.has(score.id) ? `取消收藏${score.title}` : `收藏${score.title}`} aria-pressed={favorites.has(score.id)} aria-disabled={!activated} data-requires-activation={!activated}><Bookmark size={18} fill={favorites.has(score.id) ? "currentColor" : "none"} /></button>
                  <button className="view-score" onClick={() => setSelected(score)} aria-label={`查看${score.title}详情`}>详情<ChevronRight size={16} /></button>
                </div>
              </article>
            ))}
          </section>
        )}
        {visibleCount < scores.length && (
          <div className="load-more"><p>已显示 {Math.min(visibleCount, scores.length)} / {scores.length} 条</p><button className="button secondary" onClick={() => setVisibleCount((count) => count + 60)}>再显示 60 条</button></div>
        )}
        <footer className="library-footer"><p>只整理目录与你拥有权利的文件，请回到原始来源核对版本许可。</p><span>LOCAL-FIRST · CLARINET ARCHIVE</span></footer>
          </>
        )}
      </main>

      {mobileFilters && (
        <div className="overlay mobile-filter-overlay" onMouseDown={(event) => event.target === event.currentTarget && setMobileFilters(false)}>
          <aside className="mobile-filter-panel" role="dialog" aria-modal="true" aria-labelledby="mobile-filter-title">
            <div className="dialog-heading"><h2 id="mobile-filter-title">筛选曲谱</h2><button className="icon-button" onClick={() => setMobileFilters(false)} aria-label="关闭筛选"><X size={20} /></button></div>
            {filterContent}
            <button className="button primary apply-filter" onClick={() => setMobileFilters(false)}>查看 {scores.length} 条结果</button>
          </aside>
        </div>
      )}
      <UploadDialog key={uploadPrefill?.id ?? "general"} open={uploadOpen} prefillScore={uploadPrefill} onClose={() => setUploadOpen(false)} onSaved={(message) => { setOfflineVersion((version) => version + 1); notify(message); }} />
      <BackupDialog
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        onNotify={notify}
        onRestored={() => {
          setOfflineVersion((version) => version + 1);
          setPlans(readPracticePlans());
          setSessions(readPracticeSessions());
          setFavorites(readFavorites());
        }}
      />
      <ScoreDetail
        key={selected?.id ?? "closed"}
        score={selected}
        onClose={() => setSelected(null)}
        onView={(score) => { setSelected(null); setViewerScore(score); }}
        favorite={selected ? favorites.has(selected.id) : false}
        onFavorite={() => selected && toggleFavorite(selected.id)}
        onError={notify}
        onOfflineDeleted={() => { setOfflineVersion((version) => version + 1); notify("已从本机删除曲谱"); }}
        practicePlan={selected ? plans.find((plan) => plan.scoreId === selected.id) : undefined}
        onSavePracticePlan={(plan) => { updatePracticePlan(plan); notify("练习计划已保存"); }}
        onStartPractice={() => { if (!selected) return; const score = selected; setSelected(null); recordPractice(score); }}
        onUploadDownloaded={(score) => { setSelected(null); setUploadPrefill(score); setUploadOpen(true); }}
      />
      {viewerScore && <ScoreViewer score={viewerScore} onClose={() => { setSelected(viewerScore); setViewerScore(null); }} onNotify={notify} />}
      {practiceDialogOpen && (
        <PracticeSessionDialog
          scores={practiceScores}
          initialScore={practiceScore}
          onClose={() => { setPracticeDialogOpen(false); setPracticeScore(null); }}
          onSaved={(session) => {
            setSessions(addPracticeSession(session));
            setPracticeDialogOpen(false);
            setPracticeScore(null);
            notify(`已记录 ${session.minutes} 分钟练习`);
          }}
        />
      )}
      <DeactivationDialog
        open={deactivationConfirmOpen}
        deviceName={deviceInfo.deviceName}
        onClose={() => setDeactivationConfirmOpen(false)}
        onConfirm={() => {
          deactivate();
          setDeactivationConfirmOpen(false);
          notify("已在此设备取消激活，当前为参观模式");
        }}
      />
      <UpdateAnnouncement />
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
