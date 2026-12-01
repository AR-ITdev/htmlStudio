"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  activities,
  activityHints,
  fieldHints,
  fieldLabels,
  sectionDefinitions,
  suggestedSections,
  type ActivityId,
  type ContentKey,
  type Device,
  type EditableCode,
  type Layout,
  type ProjectContent,
  type SectionId,
  type Theme,
} from "@/lib/studio-data";
import {
  createCodePreviewDocument,
  createEditableCode,
  createVisualPreviewDocument,
} from "@/lib/preview-document";
import {
  createProjectZip,
  getProjectExportFiles,
  importProjectFiles,
  type ProjectExportFile,
} from "@/lib/project-files";

type Step = 1 | 2 | 3 | 4 | 5;
type StartMode = "suggested" | "blank";

const steps: Step[] = [1, 2, 3, 4, 5];

const stepCopy: Record<Step, { kicker: string; heading: string; label: string }> = {
  1: { kicker: "PASSAGGIO 01 DI 05", heading: "Da dove partiamo?", label: "Attività" },
  2: { kicker: "PASSAGGIO 02 DI 05", heading: "Definiamo lo scheletro", label: "Struttura" },
  3: { kicker: "PASSAGGIO 03 DI 05", heading: "I tuoi contenuti", label: "Contenuti" },
  4: { kicker: "PASSAGGIO 04 DI 05", heading: "Personalizza l'aspetto", label: "Aspetto" },
  5: { kicker: "PASSAGGIO 05 DI 05", heading: "Controlla la pagina", label: "Anteprima" },
};

const themes: { id: Theme; label: string; accessibleLabel: string }[] = [
  { id: "navy", label: "Blu & oro", accessibleLabel: "Seleziona palette blu e oro" },
  { id: "olive", label: "Oliva", accessibleLabel: "Seleziona palette verde oliva" },
  { id: "plum", label: "Prugna", accessibleLabel: "Seleziona palette prugna" },
];

const layouts: { id: Layout; label: string; description: string }[] = [
  { id: "spacious", label: "Aria", description: "Più spazio tra le sezioni" },
  { id: "compact", label: "Compatta", description: "Contenuti più vicini" },
];

const devices: { id: Device; label: string; caption: string }[] = [
  { id: "desktop", label: "Desktop", caption: "desktop" },
  { id: "tablet", label: "Tablet", caption: "tablet" },
  { id: "phone", label: "Telefono", caption: "telefono" },
];

const extraSections: SectionId[] = ["gallery", "testimonials", "faq", "hours", "portfolio"];

function getSectionValues(content: ProjectContent, sectionId: SectionId) {
  return content.sections[sectionId] ?? {};
}

export function StudioApp() {
  const [step, setStep] = useState<Step>(1);
  const [maxStep, setMaxStep] = useState<Step>(1);
  const [activity, setActivity] = useState<ActivityId | "">("");
  const [search, setSearch] = useState("");
  const [startMode, setStartMode] = useState<StartMode>("suggested");
  const [sections, setSections] = useState<SectionId[]>([...suggestedSections]);
  const [sectionToAdd, setSectionToAdd] = useState<SectionId | "">("");
  const [content, setContent] = useState<ProjectContent>({ brand: "", sections: {} });
  const [theme, setTheme] = useState<Theme>("navy");
  const [layout, setLayout] = useState<Layout>("spacious");
  const [device, setDevice] = useState<Device>("desktop");
  const [codeMode, setCodeMode] = useState(false);
  const [draftCode, setDraftCode] = useState<EditableCode>({
    html: "",
    htmlName: "index.html",
    css: [],
    js: [],
  });
  const [codeDirty, setCodeDirty] = useState(false);
  const [pendingStep, setPendingStep] = useState<Step | null>(null);
  const [activityMessage, setActivityMessage] = useState("");
  const [structureMessage, setStructureMessage] = useState("");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [importError, setImportError] = useState("");
  const [fileMessage, setFileMessage] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const selectedActivity = activities.find((item) => item.id === activity);
  const filteredActivities = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("it");
    return activities.filter((item) => item.label.toLocaleLowerCase("it").includes(query));
  }, [search]);

  const visualPreview = useMemo(
    () =>
      createVisualPreviewDocument({
        activity: selectedActivity?.label ?? "",
        content,
        layout,
        sections,
        theme,
      }),
    [content, layout, sections, selectedActivity?.label, theme],
  );
  const codePreview = useMemo(
    () => createCodePreviewDocument(draftCode),
    [draftCode],
  );
  const exportFiles = useMemo(
    () => getProjectExportFiles(
      codeMode
        ? draftCode
        : createEditableCode({
            activity: selectedActivity?.label ?? "",
            content,
            layout,
            sections,
            theme,
          }),
    ),
    [codeMode, content, draftCode, layout, sections, selectedActivity?.label, theme],
  );
  const previewDocument = codeMode ? codePreview : visualPreview;
  const previewWidth =
    device === "desktop" ? "100%" : device === "tablet" ? "min(100%, 420px)" : "min(100%, 230px)";

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [hasUnsavedChanges]);

  function markUnsaved() {
    setHasUnsavedChanges(true);
    setFileMessage("");
    setImportError("");
  }

  function updateSectionContent(sectionId: SectionId, key: ContentKey, value: string) {
    setContent((current) => ({
      ...current,
      sections: {
        ...current.sections,
        [sectionId]: {
          ...current.sections[sectionId],
          [key]: value,
        },
      },
    }));
    markUnsaved();
  }

  function createCurrentCode(): EditableCode {
    return createEditableCode({
      activity: selectedActivity?.label ?? "",
      content,
      layout,
      sections,
      theme,
    });
  }

  function leaveCodeMode(targetStep: Step) {
    if (codeDirty) {
      setPendingStep(targetStep);
      return;
    }

    setCodeMode(false);
    if (targetStep !== step) setStep(targetStep);
  }

  function goToStep(targetStep: Step) {
    if (targetStep > maxStep) return;
    if (codeMode && targetStep === 5) {
      setStep(targetStep);
      return;
    }
    if (codeMode && targetStep !== 4) {
      leaveCodeMode(targetStep);
      return;
    }
    setStep(targetStep);
  }

  function advanceStep() {
    if (step === 1 && !activity) {
      setActivityMessage("Scegli un'attività per continuare.");
      return;
    }

    const targetStep = Math.min(5, step + 1) as Step;
    setMaxStep((current) => Math.max(current, targetStep) as Step);
    if (codeMode && targetStep === 5) {
      setStep(targetStep);
      return;
    }
    if (codeMode && targetStep !== 4) {
      leaveCodeMode(targetStep);
      return;
    }
    setStep(targetStep);
  }

  function returnToVisualEditor() {
    setCodeMode(false);
    setCodeDirty(false);
    setPendingStep(null);
    if (pendingStep !== null && pendingStep !== 4) setStep(pendingStep);
  }

  function changeStartMode(mode: StartMode) {
    setStartMode(mode);
    setSections(mode === "suggested" ? [...suggestedSections] : []);
    setSectionToAdd("");
    setStructureMessage(
      mode === "suggested"
        ? "Struttura suggerita pronta da personalizzare."
        : "Pagina vuota pronta. Aggiungi le sezioni che ti servono.",
    );
    markUnsaved();
  }

  function addSection() {
    if (!sectionToAdd || sections.includes(sectionToAdd)) return;
    setSections((current) => [...current, sectionToAdd]);
    setSectionToAdd("");
    setStructureMessage(`${sectionDefinitions[sectionToAdd].label} aggiunta alla pagina.`);
    markUnsaved();
  }

  function moveSection(index: number, direction: -1 | 1) {
    const destination = index + direction;
    if (destination < 0 || destination >= sections.length) return;

    setSections((current) => {
      const next = [...current];
      [next[index], next[destination]] = [next[destination], next[index]];
      return next;
    });
    setStructureMessage("Ordine delle sezioni aggiornato.");
    markUnsaved();
  }

  function removeSection(index: number) {
    const removed = sections[index];
    if (!removed) return;
    setSections((current) => current.filter((_, currentIndex) => currentIndex !== index));
    setStructureMessage(`${sectionDefinitions[removed].label} rimossa dalla struttura.`);
    markUnsaved();
  }

  function toggleCodeMode() {
    if (!codeMode) {
      setDraftCode(createCurrentCode());
      setCodeDirty(false);
      setCodeMode(true);
      return;
    }

    leaveCodeMode(step);
  }

  function updateCodeHtml(value: string) {
    setDraftCode((current) => ({ ...current, html: value }));
    setCodeDirty(true);
    markUnsaved();
  }

  function updateCodeAsset(kind: "css" | "js", index: number, value: string) {
    setDraftCode((current) => ({
      ...current,
      [kind]: current[kind].map((asset, assetIndex) =>
        assetIndex === index ? { ...asset, content: value } : asset,
      ),
    }));
    setCodeDirty(true);
    markUnsaved();
  }

  function addCodeAsset(kind: "css" | "js") {
    const extension = kind === "css" ? "css" : "js";
    const baseName = kind === "css" ? "styles" : "script";
    const existing = new Set(draftCode[kind].map((asset) => asset.name.toLocaleLowerCase("en")));
    let index = 1;
    let name = `${baseName}.${extension}`;
    while (existing.has(name.toLocaleLowerCase("en"))) {
      index += 1;
      name = `${baseName}-${index}.${extension}`;
    }

    setDraftCode((current) => ({
      ...current,
      [kind]: [...current[kind], { name, content: "" }],
    }));
    setCodeDirty(true);
    markUnsaved();
  }

  async function handleImportFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length) return;

    if (hasUnsavedChanges && !window.confirm("Importare un nuovo progetto sostituirà le modifiche non salvate. Vuoi continuare?")) {
      return;
    }

    setIsImporting(true);
    setImportError("");
    setImportWarnings([]);
    setFileMessage("");
    try {
      const imported = await importProjectFiles(files);
      setDraftCode(imported.code);
      setCodeMode(true);
      setCodeDirty(true);
      setPendingStep(null);
      setStep(4);
      setMaxStep(5);
      setImportWarnings(imported.warnings);
      setHasUnsavedChanges(true);
      setFileMessage(`Progetto "${imported.code.htmlName}" importato. Puoi modificarlo in modalità codice ed esportarlo dal passaggio Anteprima.`);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Importazione non riuscita.");
    } finally {
      setIsImporting(false);
    }
  }

  function downloadProjectFile(file: ProjectExportFile) {
    try {
      const blob = new Blob([file.content], { type: file.mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setImportError("");
      setFileMessage(`Scaricato ${file.name}. Per salvare l'intero progetto, scarica anche gli altri file o l'archivio ZIP.`);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : `Download di "${file.name}" non riuscito.`);
    }
  }

  async function downloadProjectArchive() {
    setIsExportingZip(true);
    setImportError("");
    setFileMessage("");
    try {
      const archive = await createProjectZip(exportFiles);
      const htmlName = exportFiles[0]?.name ?? "index.html";
      const archiveName = `${htmlName.replace(/\.html?$/i, "") || "landing-page"}.zip`;
      const blob = new Blob([new Uint8Array(archive)], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = archiveName;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setHasUnsavedChanges(false);
      setCodeDirty(false);
      setFileMessage(`Archivio ${archiveName} scaricato sul tuo computer.`);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Creazione dell'archivio ZIP non riuscita.");
    } finally {
      setIsExportingZip(false);
    }
  }

  const reviewSections = sections.length
    ? sections.map((sectionId) => sectionDefinitions[sectionId].label).join(", ")
    : "Nessuna sezione";
  const reviewStyle = `${themes.find((item) => item.id === theme)?.label} · ${layouts.find((item) => item.id === layout)?.label}`;

  return (
    <div className="studio-page">
      <header className="studio-header">
        <Link className="brand-lockup brand-lockup-light" href="/" onClick={(event) => {
          if (hasUnsavedChanges && !window.confirm("Le modifiche restano solo in questa scheda. Vuoi uscire senza salvarle?")) {
            event.preventDefault();
          }
        }}>
          <span className="brand-mark" aria-hidden="true">LB</span>
          <span className="brand-name">Landing Builder</span>
        </Link>
        <div className="studio-header-center">
          <span className="prototype-tag"><i aria-hidden="true" /> Editor visuale</span>
          <span className="prototype-note">
            {hasUnsavedChanges ? "Modifiche non salvate" : "Dati solo in questa scheda"}
          </span>
        </div>
        <Link className="studio-back-link" href="/" onClick={(event) => {
          if (hasUnsavedChanges && !window.confirm("Le modifiche restano solo in questa scheda. Vuoi uscire senza salvarle?")) {
            event.preventDefault();
          }
        }}>
          <span aria-hidden="true">←</span> Presentazione
        </Link>
      </header>

      <main className="studio-main">
        <div className="studio-intro">
          <div>
            <p className="eyebrow eyebrow-on-dark">Il tuo spazio di lavoro</p>
            <h1>Costruiamo la tua pagina<span>.</span></h1>
          </div>
          <p className="studio-intro-copy">
            Un passaggio alla volta. Le modifiche aggiornano l&apos;anteprima e restano in questa scheda.
          </p>
        </div>

        <nav className="stepper" aria-label="Passaggi per creare la pagina">
          {steps.map((stepNumber) => {
            const isCurrent = stepNumber === step;
            const isComplete = stepNumber < step;
            return (
              <button
                className={`stepper-item${isCurrent ? " is-current" : ""}${isComplete ? " is-complete" : ""}`}
                type="button"
                key={stepNumber}
                data-step-nav={stepNumber}
                aria-current={isCurrent ? "step" : undefined}
                disabled={stepNumber > maxStep}
                onClick={() => goToStep(stepNumber)}
              >
                <span className="stepper-number">{String(stepNumber).padStart(2, "0")}</span>
                <span className="stepper-label">{stepCopy[stepNumber].label}</span>
              </button>
            );
          })}
        </nav>

        <div className="studio-layout">
          <section className="editor-panel" aria-label="Configurazione della pagina">
            <div className="editor-panel-top">
              <div>
                <span className="editor-kicker">{stepCopy[step].kicker}</span>
                <h2 id="step-heading" ref={headingRef} tabIndex={-1}>{stepCopy[step].heading}</h2>
              </div>
              <span className="editor-save-note" role="status">
                <i aria-hidden="true" />
                {hasUnsavedChanges ? "Non salvato" : "In questa scheda"}
              </span>
            </div>

            <div className="step-content">
              {importError && <p className="project-file-error" role="alert">{importError}</p>}
              {importWarnings.map((warning) => (
                <p className="project-file-warning" role="status" key={warning}>{warning}</p>
              ))}
              {fileMessage && <p className="project-file-message" role="status" aria-live="polite">{fileMessage}</p>}

              {step === 1 && (
                <section className="step-panel" aria-labelledby="activity-title">
                  <div className="panel-intro">
                    <h3 id="activity-title">Di cosa ti occupi?</h3>
                    <p>Scegli l&apos;attività più vicina alla tua. Ti mostriamo una struttura di partenza che potrai cambiare come vuoi.</p>
                  </div>
                  <div className="project-import-card">
                    <div>
                      <b>Hai già una landing page?</b>
                      <p>Seleziona un file HTML e gli eventuali CSS o JavaScript associati. I file restano sul tuo computer.</p>
                    </div>
                    <input
                      ref={importInputRef}
                      className="visually-hidden"
                      type="file"
                      accept=".html,.htm,.css,.js,text/html,text/css,application/javascript,text/javascript"
                      multiple
                      tabIndex={-1}
                      aria-label="Seleziona file HTML, CSS e JavaScript del progetto"
                      onChange={handleImportFiles}
                    />
                    <button
                      className="button button-code"
                      type="button"
                      disabled={isImporting}
                      onClick={() => importInputRef.current?.click()}
                    >
                      {isImporting ? "Importazione..." : "Importa progetto"}
                    </button>
                  </div>
                  <label className="field-label" htmlFor="activity-search">Cerca un&apos;attività o una professione</label>
                  <div className="search-field">
                    <span aria-hidden="true">⌕</span>
                    <input
                      id="activity-search"
                      type="search"
                      value={search}
                      placeholder="Es. studio, negozio, corso"
                      autoComplete="off"
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                  <div className="activity-grid" role="group" aria-label="Attività disponibili">
                    {filteredActivities.map((item) => (
                      <button
                        className="activity-card"
                        type="button"
                        key={item.id}
                        aria-pressed={activity === item.id}
                        onClick={() => {
                          setActivity(item.id);
                          setActivityMessage(`Punto di partenza: ${item.label}. Potrai cambiare struttura e contenuti.`);
                          markUnsaved();
                        }}
                      >
                        <span className="activity-symbol" aria-hidden="true">{item.symbol}</span>
                        <span>{item.label}</span>
                      </button>
                    ))}
                    {filteredActivities.length === 0 && (
                      <p className="activity-empty">Nessuna corrispondenza. Prova un termine più generale.</p>
                    )}
                  </div>
                  <p className="field-hint" role="status" aria-live="polite">
                    {activityMessage || (activity ? `Punto di partenza: ${selectedActivity?.label}. Potrai cambiare struttura e contenuti.` : "Puoi cambiare questa scelta più avanti.")}
                  </p>
                </section>
              )}

              {step === 2 && (
                <section className="step-panel" aria-labelledby="structure-title">
                  <div className="panel-intro">
                    <h3 id="structure-title">Definiamo lo scheletro</h3>
                    <p>Parti da una proposta guidata o da una pagina vuota. Prima organizzi le sezioni, poi aggiungi i tuoi contenuti.</p>
                  </div>
                  <div className="start-options" role="group" aria-label="Punto di partenza">
                    <button
                      className={`start-option${startMode === "suggested" ? " is-selected" : ""}`}
                      type="button"
                      data-start-mode="suggested"
                      aria-pressed={startMode === "suggested"}
                      onClick={() => changeStartMode("suggested")}
                    >
                      <span className="start-option-icon" aria-hidden="true">✳</span>
                      <span><b>Usa una struttura suggerita</b><small>Una base da personalizzare per la tua attività.</small></span>
                      <span className="option-radio" aria-hidden="true" />
                    </button>
                    <button
                      className={`start-option${startMode === "blank" ? " is-selected" : ""}`}
                      type="button"
                      data-start-mode="blank"
                      aria-pressed={startMode === "blank"}
                      onClick={() => changeStartMode("blank")}
                    >
                      <span className="start-option-icon start-option-icon-blank" aria-hidden="true">＋</span>
                      <span><b>Parti da una pagina vuota</b><small>Scegli tu ogni sezione, senza una struttura iniziale.</small></span>
                      <span className="option-radio" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="section-list-heading">
                    <div>
                      <h4>Le sezioni della pagina</h4>
                      <p>{sections.length ? "Puoi riordinarle o modificarle." : "La pagina è vuota: aggiungi le sezioni che ti servono."}</p>
                    </div>
                    <span className="section-count-badge" aria-label={`${sections.length} sezioni`}>{sections.length}</span>
                  </div>
                  <div className="section-list" aria-live="polite">
                    {sections.length === 0 && (
                      <p className="section-empty">Hai scelto di partire da zero. Aggiungi le sezioni nell&apos;ordine che preferisci.</p>
                    )}
                    {sections.map((sectionId, index) => (
                      <div className="section-row" key={sectionId}>
                        <span className="section-row-label">
                          <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                          <span>{sectionDefinitions[sectionId].label}</span>
                        </span>
                        <div className="section-row-actions">
                          <button
                            type="button"
                            aria-label={`Sposta ${sectionDefinitions[sectionId].label} in alto`}
                            disabled={index === 0}
                            onClick={() => moveSection(index, -1)}
                          >Su</button>
                          <button
                            type="button"
                            aria-label={`Sposta ${sectionDefinitions[sectionId].label} in basso`}
                            disabled={index === sections.length - 1}
                            onClick={() => moveSection(index, 1)}
                          >Giù</button>
                          <button
                            type="button"
                            aria-label={`Rimuovi ${sectionDefinitions[sectionId].label}`}
                            onClick={() => removeSection(index)}
                          >Rimuovi</button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="add-section-row">
                    <label className="visually-hidden" htmlFor="section-picker">Seleziona una sezione da aggiungere</label>
                    <select
                      id="section-picker"
                      value={sectionToAdd}
                      onChange={(event) => setSectionToAdd(event.target.value as SectionId | "")}
                    >
                      <option value="">Aggiungi una sezione…</option>
                      {extraSections.map((sectionId) => (
                        <option value={sectionId} key={sectionId} hidden={sections.includes(sectionId)}>
                          {sectionDefinitions[sectionId].label}
                        </option>
                      ))}
                    </select>
                    <button className="button button-quiet" type="button" disabled={!sectionToAdd} onClick={addSection}>Aggiungi</button>
                  </div>
                  <p className="field-hint" role="status" aria-live="polite">{structureMessage}</p>
                </section>
              )}

              {step === 3 && (
                <section className="step-panel" aria-labelledby="content-title">
                  <div className="panel-intro">
                    <h3 id="content-title">Metti le tue parole</h3>
                    <p>I campi sono vuoti apposta. Gli esempi nei segnaposto ti aiutano a capire cosa inserire; i testi restano tuoi.</p>
                  </div>
                  <div className="form-field" hidden={sections.length === 0}>
                    <label className="field-label" htmlFor="brand-name">Nome dell&apos;attività</label>
                    <input
                      className="text-input"
                      id="brand-name"
                      type="text"
                      value={content.brand}
                      placeholder="Es. Studio Aurora"
                      autoComplete="organization"
                      onChange={(event) => {
                        setContent((current) => ({ ...current, brand: event.target.value }));
                        markUnsaved();
                      }}
                    />
                    <span className="field-hint">Il nome che apparirà nella navigazione della pagina.</span>
                  </div>
                  {sections.length === 0 ? (
                    <p className="content-empty-note">Prima aggiungi almeno una sezione nella struttura. Poi potrai inserire testi e contenuti.</p>
                  ) : (
                    <div className="content-fields">
                      {sections.map((sectionId) => (
                        <fieldset className="content-section-fields" key={sectionId}>
                          <legend>{sectionDefinitions[sectionId].label}</legend>
                          {sectionDefinitions[sectionId].fields.map((key) => {
                            const hint =
                              (activity && activityHints[activity]?.[sectionId]?.[key]) ??
                              fieldHints[sectionId]?.[key] ??
                              fieldHints.default?.[key];
                            const value = getSectionValues(content, sectionId)[key] ?? "";
                            const id = `content-${sectionId}-${key}`;
                            return (
                              <label htmlFor={id} key={key}>
                                {fieldLabels[key]}
                                {key === "body" ? (
                                  <textarea
                                    id={id}
                                    rows={2}
                                    value={value}
                                    placeholder={hint}
                                    onChange={(event) => updateSectionContent(sectionId, key, event.target.value)}
                                  />
                                ) : (
                                  <input
                                    id={id}
                                    type="text"
                                    value={value}
                                    placeholder={hint}
                                    onChange={(event) => updateSectionContent(sectionId, key, event.target.value)}
                                  />
                                )}
                              </label>
                            );
                          })}
                        </fieldset>
                      ))}
                    </div>
                  )}
                  <p className="field-hint">Puoi tornare qui in qualsiasi momento e cambiare i contenuti.</p>
                </section>
              )}

              {step === 4 && (
                <section className="step-panel" aria-labelledby="appearance-title">
                  <div className="panel-intro">
                    <h3 id="appearance-title">Scegli il tuo stile</h3>
                    <p>Prova colori e disposizione: l&apos;anteprima si aggiorna subito.</p>
                  </div>
                  {!codeMode ? (
                    <>
                      <fieldset className="appearance-fieldset">
                        <legend>Palette colore</legend>
                        <div className="palette-options">
                          {themes.map((item) => (
                            <button
                              className={`palette-option${theme === item.id ? " is-selected" : ""}`}
                              type="button"
                              key={item.id}
                              data-theme={item.id}
                              aria-label={item.accessibleLabel}
                              aria-pressed={theme === item.id}
                              onClick={() => {
                                setTheme(item.id);
                                markUnsaved();
                              }}
                            >
                              <span className={`palette-swatch swatch-${item.id}`} aria-hidden="true"><i /><i /><i /></span>
                              <span>{item.label}</span>
                            </button>
                          ))}
                        </div>
                      </fieldset>
                      <fieldset className="appearance-fieldset layout-fieldset">
                        <legend>Disposizione dei contenuti</legend>
                        <div className="layout-options">
                          {layouts.map((item) => (
                            <button
                              className={`layout-option${layout === item.id ? " is-selected" : ""}`}
                              type="button"
                              key={item.id}
                              data-layout={item.id}
                              aria-pressed={layout === item.id}
                              onClick={() => {
                                setLayout(item.id);
                                markUnsaved();
                              }}
                            >
                              <span className={`layout-icon layout-icon-${item.id}`} aria-hidden="true"><i /><i /><i /></span>
                              <span><b>{item.label}</b><small>{item.description}</small></span>
                            </button>
                          ))}
                        </div>
                      </fieldset>
                      <div className="advanced-code-card">
                        <div>
                          <span className="code-symbol" aria-hidden="true">&lt;/&gt;</span>
                          <span><b>Vuoi più controllo?</b><small>Modifica HTML, CSS e JavaScript in una modalità avanzata con anteprima isolata.</small></span>
                        </div>
                        <button className="button button-code" type="button" aria-pressed="false" onClick={toggleCodeMode}>Apri modalità codice</button>
                      </div>
                    </>
                  ) : (
                    <div className="code-editor-card">
                      <p>Il codice viene eseguito solo nell&apos;anteprima isolata. Le modifiche non vengono sincronizzate con i campi visuali.</p>
                      <div className="code-editor-grid">
                        <label className="code-editor-field" htmlFor="code-html">
                          HTML · {draftCode.htmlName}
                          <textarea
                            id="code-html"
                            spellCheck={false}
                            value={draftCode.html}
                            onChange={(event) => updateCodeHtml(event.target.value)}
                          />
                        </label>
                        {draftCode.css.map((asset, index) => (
                          <label className="code-editor-field" htmlFor={`code-css-${index}`} key={`css-${asset.name}`}>
                            CSS · {asset.name}
                            <textarea
                              id={`code-css-${index}`}
                              spellCheck={false}
                              value={asset.content}
                              onChange={(event) => updateCodeAsset("css", index, event.target.value)}
                            />
                          </label>
                        ))}
                        {draftCode.js.map((asset, index) => (
                          <label className="code-editor-field" htmlFor={`code-js-${index}`} key={`js-${asset.name}`}>
                            JavaScript · {asset.name}
                            <textarea
                              id={`code-js-${index}`}
                              spellCheck={false}
                              value={asset.content}
                              onChange={(event) => updateCodeAsset("js", index, event.target.value)}
                            />
                          </label>
                        ))}
                      </div>
                      <div className="code-asset-actions">
                        <button className="button button-code" type="button" onClick={() => addCodeAsset("css")}>Aggiungi CSS</button>
                        <button className="button button-code" type="button" onClick={() => addCodeAsset("js")}>Aggiungi JavaScript</button>
                      </div>
                      <button className="button button-code" type="button" aria-pressed="true" onClick={toggleCodeMode}>Torna all&apos;editor visuale</button>
                    </div>
                  )}

                  {pendingStep !== null && (
                    <div className="code-mode-warning" role="alert" aria-live="assertive">
                      <p>Le modifiche al codice non vengono sincronizzate con l&apos;editor visuale. Se torni al visuale, perderai le modifiche al codice. Puoi restare qui oppure scartarle esplicitamente.</p>
                      <div className="code-mode-warning-actions">
                        <button className="button button-quiet" type="button" onClick={() => setPendingStep(null)}>Resta nel codice</button>
                        <button className="button button-accent" type="button" onClick={returnToVisualEditor}>Scarta codice e continua</button>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {step === 5 && (
                <section className="step-panel" aria-labelledby="review-title">
                  <div className="panel-intro">
                    <h3 id="review-title">Dai un ultimo sguardo</h3>
                    <p>Controlla la struttura e l&apos;aspetto nelle tre anteprime, poi scarica i file singolarmente o come archivio ZIP.</p>
                  </div>
                  <div className="review-card">
                    <div className="review-heading">
                      <span className="review-check" aria-hidden="true">✓</span>
                      <div><b>{codeMode ? draftCode.htmlName : "La tua pagina"}</b><small>{codeMode ? "Progetto in modalità codice" : "Riepilogo delle scelte"}</small></div>
                    </div>
                    {codeMode ? (
                      <dl className="review-list">
                        <div><dt>Modalità</dt><dd>Codice</dd></div>
                        <div><dt>File da scaricare</dt><dd>{exportFiles.length}</dd></div>
                      </dl>
                    ) : (
                      <dl className="review-list">
                        <div><dt>Attività</dt><dd>{selectedActivity?.label ?? "Da scegliere"}</dd></div>
                        <div><dt>Struttura</dt><dd>{startMode === "suggested" ? "Struttura suggerita" : "Pagina vuota"}</dd></div>
                        <div><dt>Sezioni</dt><dd>{reviewSections}</dd></div>
                        <div><dt>Stile</dt><dd>{reviewStyle}</dd></div>
                      </dl>
                    )}
                  </div>
                  <div className="export-preview-card">
                    <div className="export-file-icon" aria-hidden="true">&lt;/&gt;</div>
                    <div className="project-export-content">
                      <b>File del progetto</b>
                      <p>L&apos;esportazione viene preparata nel browser. Scarica i file separatamente oppure usa il pulsante in basso per creare lo ZIP.</p>
                      <ul className="project-export-files">
                        {exportFiles.map((file) => (
                          <li key={file.name}>
                            <span>{file.name}</span>
                            <button
                              className="button button-quiet"
                              type="button"
                              aria-label={`Scarica ${file.name}`}
                              onClick={() => downloadProjectFile(file)}
                            >
                              Scarica
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>
              )}
            </div>

            <div className="editor-footer">
              <button className="button button-quiet" type="button" disabled={step === 1} onClick={() => goToStep((step - 1) as Step)}>
                <span aria-hidden="true">←</span> Indietro
              </button>
              <span className="footer-step-count">{step} di 5</span>
              {step < 5 ? (
                <button className="button button-accent" type="button" disabled={step === 1 && !activity} onClick={advanceStep}>
                  Continua <span aria-hidden="true">→</span>
                </button>
              ) : (
                <button
                  className="button button-accent"
                  type="button"
                  disabled={isExportingZip}
                  onClick={downloadProjectArchive}
                >
                  {isExportingZip ? "Creo lo ZIP..." : "Scarica ZIP"} <span aria-hidden="true">↓</span>
                </button>
              )}
            </div>
          </section>

          <section className="preview-panel" aria-label="Anteprima live">
            <div className="preview-toolbar">
              <div>
                <span className="preview-kicker">ANTEPRIMA LIVE</span>
                <h2>La tua pagina</h2>
              </div>
              <div className="device-switcher" role="group" aria-label="Formato dell'anteprima">
                {devices.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    data-device={item.id}
                    aria-label={`Anteprima ${item.label.toLocaleLowerCase("it")}`}
                    aria-pressed={device === item.id}
                    onClick={() => setDevice(item.id)}
                  >
                    <span className={`device-icon device-${item.id}`} aria-hidden="true" />
                    <span className="device-label">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="preview-stage" data-device={device}>
              <iframe
                className="preview-frame"
                title="Anteprima isolata della landing page"
                sandbox=""
                srcDoc={previewDocument}
                style={{ width: previewWidth }}
              />
            </div>
            <div className="preview-caption">
              <span className="live-indicator" aria-hidden="true" />
              <span>{codeMode ? "Gli script del progetto non vengono eseguiti nell'anteprima" : "Le modifiche si riflettono qui in tempo reale"}</span>
              <span className="preview-zoom">Vista <b>{devices.find((item) => item.id === device)?.caption}</b></span>
            </div>
          </section>
        </div>
        <p className="prototype-disclaimer">I progetti vengono elaborati nel browser. Non sono caricati su server; salva il lavoro scaricando i file o l&apos;archivio ZIP.</p>
      </main>
    </div>
  );
}
