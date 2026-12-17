import { useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "planner-metas-2027:v1";
const CATEGORIES = [
  "Carreira",
  "Finanças",
  "Saúde",
  "Relacionamentos",
  "Desenvolvimento pessoal",
  "Lazer",
  "Casa",
  "Outros",
] as const;

type Category = (typeof CATEGORIES)[number];
type TrackingType = "completion" | "percentage" | "quantity";
type GoalEvent = {
  id: string;
  at: string;
  value: number;
  action: "completion" | "progress" | "unit";
};
type Goal = {
  id: string;
  title: string;
  description: string;
  category: Category;
  trackingType: TrackingType;
  target: number;
  completed: number;
  unit: string;
  createdAt: string;
  history: GoalEvent[];
};
type View = "home" | "goals" | "stats";
type GoalDraft = Omit<Goal, "id" | "completed" | "createdAt" | "history">;

function isGoal(value: unknown): value is Goal {
  if (!value || typeof value !== "object") return false;
  const goal = value as Record<string, unknown>;
  return (
    typeof goal.id === "string" &&
    typeof goal.title === "string" &&
    typeof goal.description === "string" &&
    CATEGORIES.includes(goal.category as Category) &&
    ["completion", "percentage", "quantity"].includes(String(goal.trackingType)) &&
    typeof goal.target === "number" &&
    typeof goal.completed === "number" &&
    typeof goal.unit === "string" &&
    typeof goal.createdAt === "string" &&
    Array.isArray(goal.history) &&
    goal.history.every((event) => {
      if (!event || typeof event !== "object") return false;
      const item = event as Record<string, unknown>;
      return typeof item.id === "string" &&
        typeof item.at === "string" &&
        typeof item.value === "number" &&
        ["completion", "progress", "unit"].includes(String(item.action));
    })
  );
}

function loadGoals(): { goals: Goal[]; error: string | null } {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return { goals: [], error: null };
    const value: unknown = JSON.parse(stored);
    if (!Array.isArray(value) || !value.every(isGoal)) {
      return { goals: [], error: "Os dados salvos parecem inválidos. Eles não foram alterados." };
    }
    return { goals: value, error: null };
  } catch {
    return { goals: [], error: "Não foi possível ler os dados salvos neste navegador." };
  }
}

function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function progressOf(goal: Goal) {
  if (goal.trackingType === "completion") return goal.completed ? 100 : 0;
  if (goal.trackingType === "percentage") return Math.min(100, Math.max(0, goal.completed));
  return Math.min(100, Math.round((goal.completed / goal.target) * 100));
}

function eventFor(action: GoalEvent["action"], value: number): GoalEvent {
  return { id: newId(), at: new Date().toISOString(), value, action };
}

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    goals: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8 12 2.5 2.5L16 9" /></>,
    stats: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 6-7" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4 4" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="m5 7 1 13h12l1-13M9 7V4h6v3" /></>,
    edit: <><path d="m14 5 5 5M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16z" /></>,
    back: <><path d="M19 12H5M11 18l-6-6 6-6" /></>,
    spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" /></>,
  };
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name] ?? paths.spark}
    </svg>
  );
}

function Modal({ title, onClose, children, className = "" }: { title: string; onClose: () => void; children: React.ReactNode; className?: string }) {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-heading">
          <div><span className="eyebrow">PLANNER 2027</span><h2 id="modal-title">{title}</h2></div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Fechar janela"><Icon name="close" /></button>
        </div>
        {children}
      </section>
    </div>
  );
}

function App() {
  const initial = useMemo(loadGoals, []);
  const [goals, setGoals] = useState<Goal[]>(initial.goals);
  const [storageError, setStorageError] = useState(initial.error);
  const [view, setView] = useState<View>("home");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("Todas as categorias");
  const [statusFilter, setStatusFilter] = useState("Todas");
  const [editor, setEditor] = useState<Goal | "new" | null>(null);
  const [selected, setSelected] = useState<Goal | null>(null);
  const [deleting, setDeleting] = useState<Goal | null>(null);
  const [notice, setNotice] = useState("");

  const saveGoals = (next: Goal[]) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setGoals(next);
      setStorageError(null);
      setNotice("");
      return true;
    } catch {
      setStorageError("Não foi possível salvar. Verifique o espaço disponível e as permissões do navegador.");
      return false;
    }
  };

  const completedGoals = goals.filter((goal) => progressOf(goal) >= 100).length;
  const overallProgress = goals.length
    ? Math.round(goals.reduce((sum, goal) => sum + progressOf(goal), 0) / goals.length)
    : 0;
  const filteredGoals = goals.filter((goal) => {
    const matchesText = `${goal.title} ${goal.description}`.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR"));
    const matchesCategory = categoryFilter === "Todas as categorias" || goal.category === categoryFilter;
    const isComplete = progressOf(goal) >= 100;
    const matchesStatus = statusFilter === "Todas" || (statusFilter === "Concluídas" ? isComplete : !isComplete);
    return matchesText && matchesCategory && matchesStatus;
  });

  const recordGoal = (id: string, transform: (goal: Goal) => Goal) => {
    const next = goals.map((goal) => goal.id === id ? transform(goal) : goal);
    if (!saveGoals(next)) return;
    setSelected((current) => current?.id === id ? next.find((goal) => goal.id === id) ?? null : current);
  };

  const createGoal = (draft: GoalDraft) => {
    const goal: Goal = {
      ...draft,
      id: newId(),
      completed: 0,
      createdAt: new Date().toISOString(),
      history: [],
    };
    if (saveGoals([...goals, goal])) setEditor(null);
  };

  const updateGoal = (id: string, draft: GoalDraft) => {
    const next = goals.map((goal) => goal.id === id ? { ...goal, ...draft } : goal);
    if (saveGoals(next)) {
      setEditor(null);
      setSelected(next.find((goal) => goal.id === id) ?? null);
    }
  };

  const deleteGoal = () => {
    if (!deleting) return;
    if (saveGoals(goals.filter((goal) => goal.id !== deleting.id))) {
      setDeleting(null);
      if (selected?.id === deleting.id) setSelected(null);
    }
  };

  const toggleComplete = (goal: Goal) => {
    const completed = goal.completed ? 0 : 1;
    recordGoal(goal.id, (current) => ({
      ...current,
      completed,
      history: [eventFor("completion", completed), ...current.history],
    }));
  };

  const addUnit = (goal: Goal, direction: 1 | -1) => {
    const completed = Math.min(goal.target, Math.max(0, goal.completed + direction));
    if (completed === goal.completed) return;
    recordGoal(goal.id, (current) => ({
      ...current,
      completed,
      history: [eventFor("unit", direction), ...current.history],
    }));
  };

  const savePercentage = (goal: Goal, percentage: number) => {
    const completed = Math.min(100, Math.max(0, percentage));
    if (completed === goal.completed) return;
    recordGoal(goal.id, (current) => ({
      ...current,
      completed,
      history: [eventFor("progress", completed), ...current.history],
    }));
  };

  const navItems: { id: View; label: string; icon: string }[] = [
    { id: "home", label: "Início", icon: "home" },
    { id: "goals", label: "Minhas metas", icon: "goals" },
    { id: "stats", label: "Estatísticas", icon: "stats" },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setView("home"); }} aria-label="Planner 2027, início">
          <span className="brand-mark"><Icon name="spark" size={23} /></span>
          <span className="brand-name">meu ano<span>planner pessoal · 2027</span></span>
        </a>
        <nav className="side-nav" aria-label="Navegação principal">
          <span className="nav-caption">ESPAÇO PESSOAL</span>
          {navItems.map((item) => (
            <button key={item.id} className={`nav-link ${view === item.id ? "active" : ""}`} onClick={() => setView(item.id)} aria-current={view === item.id ? "page" : undefined}>
              <Icon name={item.icon} size={19} /><span>{item.label}</span>
              {item.id === "goals" && goals.length > 0 && <span className="nav-count">{goals.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-note">
          <span className="note-icon"><Icon name="spark" size={18} /></span>
          <p>Um passo de cada vez.<br /><strong>Seu ano, do seu jeito.</strong></p>
        </div>
        <p className="sidebar-footer">SEUS DADOS FICAM NESTE DISPOSITIVO</p>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <span>Seu espaço de planejamento</span>
          <span className="year-pill"><span /> 2027</span>
        </header>
        <div className="page-content">
          {storageError && <div className="alert" role="alert">{storageError}</div>}
          {notice && <div className="alert success" role="status">{notice}</div>}

          {view === "home" && (
            <HomeView
              goals={goals}
              completedGoals={completedGoals}
              overallProgress={overallProgress}
              onCreate={() => setEditor("new")}
              onGoals={() => setView("goals")}
              onSelect={setSelected}
            />
          )}

          {view === "goals" && (
            <section>
              <div className="page-title-row">
                <div><span className="eyebrow">SEU CAMINHO, NO SEU RITMO</span><h1>Minhas metas</h1><p className="page-subtitle">Acompanhe cada intenção e celebre cada avanço.</p></div>
                <button className="button primary" onClick={() => setEditor("new")}><Icon name="plus" size={18} /> Nova meta</button>
              </div>
              {goals.length > 0 && (
                <div className="filter-bar">
                  <label className="search-field"><Icon name="search" size={18} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar metas" aria-label="Buscar metas" /></label>
                  <label className="select-wrap"><span className="sr-only">Filtrar por categoria</span><select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option>Todas as categorias</option>{CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></label>
                  <label className="select-wrap"><span className="sr-only">Filtrar por status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>{["Todas", "Em andamento", "Concluídas"].map((status) => <option key={status}>{status}</option>)}</select></label>
                </div>
              )}
              {goals.length === 0 ? <EmptyState onCreate={() => setEditor("new")} /> : filteredGoals.length === 0 ? <div className="empty-filter"><span>Nenhuma meta encontrada</span><p>Tente mudar os filtros ou o termo buscado.</p></div> : (
                <div className="goal-grid">{filteredGoals.map((goal) => <GoalCard key={goal.id} goal={goal} onSelect={setSelected} onToggle={toggleComplete} onAddUnit={addUnit} />)}</div>
              )}
            </section>
          )}

          {view === "stats" && <StatsView goals={goals} completedGoals={completedGoals} overallProgress={overallProgress} />}
        </div>
      </main>

      <nav className="mobile-nav" aria-label="Navegação principal">
        {navItems.map((item) => <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => setView(item.id)} aria-current={view === item.id ? "page" : undefined}><Icon name={item.icon} size={20} /><span>{item.label}</span></button>)}
      </nav>

      {editor && (
        <Modal title={editor === "new" ? "Uma nova intenção" : "Editar meta"} onClose={() => setEditor(null)}>
          <GoalForm
            goal={editor === "new" ? undefined : editor}
            onCancel={() => setEditor(null)}
            onSave={(draft) => editor === "new" ? createGoal(draft) : updateGoal(editor.id, draft)}
          />
        </Modal>
      )}
      {selected && (
        <GoalDetails
          goal={goals.find((goal) => goal.id === selected.id) ?? selected}
          onClose={() => setSelected(null)}
          onEdit={(goal) => setEditor(goal)}
          onDelete={setDeleting}
          onToggle={toggleComplete}
          onAddUnit={addUnit}
          onSavePercentage={savePercentage}
        />
      )}
      {deleting && (
        <Modal title="Excluir esta meta?" onClose={() => setDeleting(null)} className="confirm-modal">
          <p className="confirm-copy">A meta <strong>“{deleting.title}”</strong> e seu histórico serão removidos permanentemente deste dispositivo.</p>
          <div className="form-actions"><button className="button secondary" onClick={() => setDeleting(null)}>Manter meta</button><button className="button danger" onClick={deleteGoal}><Icon name="trash" size={17} /> Excluir meta</button></div>
        </Modal>
      )}
    </div>
  );
}

function HomeView({ goals, completedGoals, overallProgress, onCreate, onGoals, onSelect }: {
  goals: Goal[]; completedGoals: number; overallProgress: number; onCreate: () => void; onGoals: () => void; onSelect: (goal: Goal) => void;
}) {
  const activeGoals = goals.filter((goal) => progressOf(goal) < 100).slice(0, 3);
  return (
    <section>
      <div className="welcome-row">
        <div><span className="eyebrow">SEU PLANNER PESSOAL · 2027</span><h1>Um novo ano,<br /><em>novas possibilidades.</em></h1><p className="page-subtitle">O futuro que você deseja começa com o que faz hoje.</p></div>
        <div className="welcome-flower" aria-hidden="true"><span>✳</span></div>
      </div>
      <div className="overview-grid">
        <article className="overview-card progress-card">
          <div className="card-kicker">SEU PROGRESSO GERAL <span className="small-spark"><Icon name="spark" size={15} /></span></div>
          <div className="progress-summary"><strong>{overallProgress}<small>%</small></strong><span>do caminho percorrido</span></div>
          <div className="progress-track"><span style={{ width: `${overallProgress}%` }} /></div>
          <p>{goals.length === 0 ? "Seu progresso começa quando você definir uma meta." : `${completedGoals} de ${goals.length} ${goals.length === 1 ? "meta concluída" : "metas concluídas"}`}</p>
        </article>
        <article className="overview-card intention-card">
          <span className="intention-mark"><Icon name="spark" size={20} /></span>
          <span className="eyebrow">LEMBRETE DO SEU ANO</span>
          <p>Grandes mudanças nascem de <em>pequenos passos.</em></p>
          <span className="intention-line" />
        </article>
      </div>
      <div className="section-heading">
        <div><span className="eyebrow">PASSO A PASSO</span><h2>Metas em andamento</h2></div>
        <button className="text-button" onClick={onGoals}>Ver todas <Icon name="arrow" size={16} /></button>
      </div>
      {goals.length === 0 ? <EmptyState onCreate={onCreate} compact /> : activeGoals.length === 0 ? (
        <div className="all-done-card"><span className="done-badge"><Icon name="check" /></span><div><strong>Você concluiu todas as suas metas!</strong><p>Que tal definir uma nova intenção para continuar avançando?</p></div><button className="button secondary" onClick={onCreate}><Icon name="plus" size={17} /> Nova meta</button></div>
      ) : <div className="goal-grid">{activeGoals.map((goal) => <GoalCard key={goal.id} goal={goal} onSelect={onSelect} onToggle={() => onSelect(goal)} onAddUnit={() => onSelect(goal)} />)}</div>}
    </section>
  );
}

function EmptyState({ onCreate, compact = false }: { onCreate: () => void; compact?: boolean }) {
  return (
    <div className={`empty-state ${compact ? "compact" : ""}`}>
      <span className="empty-flower"><Icon name="spark" size={27} /></span>
      <span className="eyebrow">TUDO COMEÇA COM UMA INTENÇÃO</span>
      <h3>Ainda não há metas por aqui.</h3>
      <p>Escolha algo que importa para você e transforme esse desejo em um plano possível.</p>
      <button className="button primary" onClick={onCreate}><Icon name="plus" size={18} /> Criar minha primeira meta</button>
    </div>
  );
}

function GoalCard({ goal, onSelect, onToggle, onAddUnit }: {
  goal: Goal; onSelect: (goal: Goal) => void; onToggle: (goal: Goal) => void; onAddUnit: (goal: Goal, direction: 1 | -1) => void;
}) {
  const progress = progressOf(goal);
  const isComplete = progress >= 100;
  const eventCount = goal.history.length;
  return (
    <article className="goal-card">
      <div className="goal-card-top"><span className="category-pill">{goal.category}</span><button className="card-open" aria-label={`Ver detalhes de ${goal.title}`} onClick={() => onSelect(goal)}><Icon name="arrow" size={17} /></button></div>
      <button className="goal-card-title" onClick={() => onSelect(goal)}>{goal.title}</button>
      <p className="goal-description">{goal.description || "Um objetivo importante para o seu ano."}</p>
      <div className="goal-progress-label"><span>{goal.trackingType === "quantity" ? `${goal.completed} de ${goal.target} ${goal.unit}` : isComplete ? "Concluída" : "Em andamento"}</span><strong>{progress}%</strong></div>
      <div className="progress-track goal-track"><span style={{ width: `${progress}%` }} /></div>
      <div className="goal-card-bottom">
        <span className="activity-count">{eventCount === 0 ? "Ainda sem registros" : `${eventCount} ${eventCount === 1 ? "registro" : "registros"}`}</span>
        {goal.trackingType === "completion" ? (
          <button className={`mini-check ${isComplete ? "checked" : ""}`} onClick={() => onToggle(goal)} aria-label={isComplete ? `Desmarcar ${goal.title} como concluída` : `Marcar ${goal.title} como concluída`}><Icon name="check" size={15} /></button>
        ) : goal.trackingType === "quantity" ? (
          <div className="unit-stepper"><button onClick={() => onAddUnit(goal, -1)} disabled={goal.completed <= 0} aria-label={`Desfazer uma unidade de ${goal.title}`}>−</button><button onClick={() => onAddUnit(goal, 1)} disabled={goal.completed >= goal.target} aria-label={`Registrar uma unidade de ${goal.title}`}>+</button></div>
        ) : <button className="mini-action" onClick={() => onSelect(goal)}>Atualizar</button>}
      </div>
    </article>
  );
}

function GoalForm({ goal, onSave, onCancel }: { goal?: Goal; onSave: (draft: GoalDraft) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(goal?.title ?? "");
  const [description, setDescription] = useState(goal?.description ?? "");
  const [category, setCategory] = useState<Category>(goal?.category ?? CATEGORIES[0]);
  const [trackingType, setTrackingType] = useState<TrackingType>(goal?.trackingType ?? "completion");
  const [target, setTarget] = useState(String(goal?.target ?? 10));
  const [unit, setUnit] = useState(goal?.unit ?? "vezes");
  const [error, setError] = useState("");

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedTarget = trackingType === "quantity" ? Number(target) : trackingType === "percentage" ? 100 : 1;
    if (!title.trim()) { setError("Dê um nome para sua meta."); return; }
    if (trackingType === "quantity" && (!Number.isInteger(parsedTarget) || parsedTarget < Math.max(1, goal?.completed ?? 0) || parsedTarget > 100000)) {
      setError(`Informe uma quantidade inteira entre ${Math.max(1, goal?.completed ?? 0)} e 100.000.`); return;
    }
    if (trackingType === "quantity" && !unit.trim()) { setError("Informe a unidade que deseja acompanhar."); return; }
    onSave({ title: title.trim(), description: description.trim(), category, trackingType, target: parsedTarget, unit: trackingType === "quantity" ? unit.trim() : trackingType === "percentage" ? "%" : "meta" });
  };

  return (
    <form className="goal-form" onSubmit={submit} noValidate>
      <label className="field-label">Nome da meta <span aria-hidden="true">*</span><input autoFocus maxLength={80} value={title} onChange={(event) => { setTitle(event.target.value); setError(""); }} placeholder="Ex.: Ler mais durante o ano" required /></label>
      <label className="field-label">Uma intenção por trás dela <span className="optional">(opcional)</span><textarea maxLength={240} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="O que torna essa meta importante para você?" /></label>
      <label className="field-label">Categoria<select value={category} onChange={(event) => setCategory(event.target.value as Category)}>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></label>
      <fieldset className="tracking-field">
        <legend>Como deseja acompanhar?</legend>
        <label className={`tracking-option ${trackingType === "completion" ? "selected" : ""}`}><input type="radio" name="tracking" value="completion" checked={trackingType === "completion"} disabled={Boolean(goal)} onChange={() => setTrackingType("completion")} /><span><strong>Concluir</strong><small>Marcar como feita ou em andamento</small></span></label>
        <label className={`tracking-option ${trackingType === "percentage" ? "selected" : ""}`}><input type="radio" name="tracking" value="percentage" checked={trackingType === "percentage"} disabled={Boolean(goal)} onChange={() => setTrackingType("percentage")} /><span><strong>Percentual</strong><small>Atualizar o progresso de 0 a 100%</small></span></label>
        <label className={`tracking-option ${trackingType === "quantity" ? "selected" : ""}`}><input type="radio" name="tracking" value="quantity" checked={trackingType === "quantity"} disabled={Boolean(goal)} onChange={() => setTrackingType("quantity")} /><span><strong>Quantidade</strong><small>Registrar unidades até sua meta</small></span></label>
      </fieldset>
      {trackingType === "quantity" && <div className="form-inline"><label className="field-label">Quero alcançar<input type="number" min={Math.max(1, goal?.completed ?? 0)} max="100000" step="1" value={target} onChange={(event) => { setTarget(event.target.value); setError(""); }} required /></label><label className="field-label">Unidade<input maxLength={24} value={unit} onChange={(event) => { setUnit(event.target.value); setError(""); }} placeholder="livros, treinos..." required /></label></div>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions"><button className="button secondary" type="button" onClick={onCancel}>Cancelar</button><button className="button primary" type="submit">{goal ? "Salvar alterações" : "Criar meta"}</button></div>
    </form>
  );
}

function GoalDetails({ goal, onClose, onEdit, onDelete, onToggle, onAddUnit, onSavePercentage }: {
  goal: Goal; onClose: () => void; onEdit: (goal: Goal) => void; onDelete: (goal: Goal) => void;
  onToggle: (goal: Goal) => void; onAddUnit: (goal: Goal, direction: 1 | -1) => void; onSavePercentage: (goal: Goal, percentage: number) => void;
}) {
  const [percentageDraft, setPercentageDraft] = useState(String(goal.completed));
  useEffect(() => setPercentageDraft(String(goal.completed)), [goal.completed]);
  const progress = progressOf(goal);
  const formattedDate = (date: string) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(date));
  const historyLabel = (event: GoalEvent) => {
    if (event.action === "completion") return event.value ? "Meta marcada como concluída" : "Meta voltou para em andamento";
    if (event.action === "unit") return event.value > 0 ? `1 ${goal.unit} registrada` : `1 ${goal.unit} desfeita`;
    return `Progresso atualizado para ${event.value}%`;
  };
  return (
    <Modal title="Detalhes da meta" onClose={onClose} className="detail-modal">
      <div className="detail-content">
        <div className="detail-topline"><span className="category-pill">{goal.category}</span><span className="detail-created">Criada em {formattedDate(goal.createdAt)}</span></div>
        <h3 className="detail-title">{goal.title}</h3>
        {goal.description && <p className="detail-description">{goal.description}</p>}
        <div className="detail-progress"><div className="goal-progress-label"><span>Seu progresso</span><strong>{progress}%</strong></div><div className="progress-track"><span style={{ width: `${progress}%` }} /></div></div>
        <div className="tracking-control">
          {goal.trackingType === "completion" && <button className={`button ${progress >= 100 ? "secondary" : "primary"}`} onClick={() => onToggle(goal)}><Icon name="check" size={17} />{progress >= 100 ? "Marcar como em andamento" : "Marcar como concluída"}</button>}
          {goal.trackingType === "quantity" && <><div className="quantity-summary"><strong>{goal.completed}</strong><span>de {goal.target} {goal.unit}</span></div><div className="quantity-actions"><button className="button secondary" onClick={() => onAddUnit(goal, -1)} disabled={goal.completed <= 0}>− Desfazer unidade</button><button className="button primary" onClick={() => onAddUnit(goal, 1)} disabled={goal.completed >= goal.target}><Icon name="plus" size={17} /> Registrar unidade</button></div></>}
          {goal.trackingType === "percentage" && <form className="percentage-form" onSubmit={(event) => { event.preventDefault(); onSavePercentage(goal, Number(percentageDraft)); }}><label className="field-label">Progresso atual (%)<input type="number" min="0" max="100" step="1" value={percentageDraft} onChange={(event) => setPercentageDraft(event.target.value)} required /></label><button className="button primary" type="submit">Salvar progresso</button></form>}
        </div>
        <div className="detail-actions"><button className="text-button" onClick={() => onEdit(goal)}><Icon name="edit" size={16} /> Editar</button><button className="text-button delete-link" onClick={() => onDelete(goal)}><Icon name="trash" size={16} /> Excluir</button></div>
        <section className="history-section"><div className="history-heading"><div><span className="eyebrow">SEU CAMINHO</span><h3>Histórico</h3></div><span className="history-total">{goal.history.length} {goal.history.length === 1 ? "registro" : "registros"}</span></div>
          {goal.history.length === 0 ? <p className="history-empty">Seus registros de progresso aparecerão aqui.</p> : <ol className="history-list">{goal.history.map((event) => <li key={event.id}><span className="history-dot" /><span className="history-event">{historyLabel(event)}<small>{formattedDate(event.at)}</small></span></li>)}</ol>}
        </section>
      </div>
    </Modal>
  );
}

function StatsView({ goals, completedGoals, overallProgress }: { goals: Goal[]; completedGoals: number; overallProgress: number }) {
  const categoryStats = CATEGORIES.map((category) => {
    const items = goals.filter((goal) => goal.category === category);
    return { category, count: items.length, progress: items.length ? Math.round(items.reduce((sum, goal) => sum + progressOf(goal), 0) / items.length) : 0 };
  }).filter((item) => item.count > 0).sort((a, b) => b.count - a.count);
  const totalEvents = goals.reduce((sum, goal) => sum + goal.history.length, 0);
  return (
    <section>
      <div className="page-title-row stats-title"><div><span className="eyebrow">OLHE O QUANTO VOCÊ JÁ CAMINHOU</span><h1>Estatísticas</h1><p className="page-subtitle">Um retrato real das metas que você escolheu.</p></div><span className="stats-spark"><Icon name="spark" size={29} /></span></div>
      {goals.length === 0 ? <div className="empty-state stats-empty"><span className="empty-flower"><Icon name="stats" size={27} /></span><span className="eyebrow">SEU PROGRESSO, NO SEU TEMPO</span><h3>Suas estatísticas começam com uma meta.</h3><p>Quando criar suas metas, seus avanços aparecerão aqui.</p></div> : <>
        <div className="stats-cards"><article className="stat-card stat-primary"><span>PROGRESSO GERAL</span><strong>{overallProgress}<small>%</small></strong><p>Média de avanço das suas metas</p></article><article className="stat-card"><span>METAS CONCLUÍDAS</span><strong>{completedGoals}<small>/{goals.length}</small></strong><p>{goals.length === completedGoals ? "Todas concluídas. Parabéns!" : "Cada avanço conta."}</p></article><article className="stat-card"><span>REGISTROS DE PROGRESSO</span><strong>{totalEvents}</strong><p>Passos registrados por você</p></article></div>
        <section className="stats-panel"><div className="section-heading"><div><span className="eyebrow">POR CATEGORIA</span><h2>Onde estão suas intenções</h2></div></div><div className="category-stats">{categoryStats.map((item) => <div className="category-stat" key={item.category}><div className="category-stat-heading"><strong>{item.category}</strong><span>{item.count} {item.count === 1 ? "meta" : "metas"} · {item.progress}%</span></div><div className="progress-track"><span style={{ width: `${item.progress}%` }} /></div></div>)}</div></section>
      </>}
    </section>
  );
}

export default App;
