const activities = [
  { id: "professionisti", label: "Professionisti e consulenti", symbol: "01" },
  { id: "locali", label: "Attività locali e servizi", symbol: "02" },
  { id: "ristorazione", label: "Ristorazione", symbol: "03" },
  { id: "ospitalita", label: "Ospitalità e turismo", symbol: "04" },
  { id: "creativi", label: "Creativi e portfolio", symbol: "05" },
  { id: "corsi", label: "Corsi ed eventi", symbol: "06" },
  { id: "benessere", label: "Benessere e sport", symbol: "07" },
];

const sectionDefinitions = {
  hero: { label: "Apertura · titolo e pulsante", type: "hero", fields: ["title", "body", "button"] },
  about: { label: "Presentazione dell'attività", type: "content", fields: ["title", "body"] },
  services: { label: "Servizi o prodotti", type: "content", fields: ["title", "body"] },
  contact: { label: "Contatti", type: "contact", fields: ["title", "body", "button"] },
  gallery: { label: "Galleria", type: "content", fields: ["title", "body"] },
  testimonials: { label: "Recensioni", type: "content", fields: ["title", "body"] },
  faq: { label: "Domande frequenti", type: "content", fields: ["title", "body"] },
  hours: { label: "Orari e informazioni", type: "content", fields: ["title", "body"] },
  portfolio: { label: "Progetti e portfolio", type: "content", fields: ["title", "body"] },
};

const fieldLabels = {
  title: "Titolo della sezione",
  body: "Testo",
  button: "Testo del pulsante",
};

const fieldHints = {
  hero: {
    title: "Es. Un servizio pensato intorno a te",
    body: "In poche parole, racconta cosa fai e a chi ti rivolgi.",
    button: "Es. Chiedi informazioni",
  },
  about: {
    title: "Es. Chi siamo",
    body: "Racconta la tua attività, il tuo approccio o la tua storia.",
  },
  services: {
    title: "Es. I nostri servizi",
    body: "Descrivi i servizi o i prodotti che vuoi presentare.",
  },
  contact: {
    title: "Es. Parliamone",
    body: "Aggiungi i recapiti o spiega come possono contattarti.",
    button: "Es. Scrivici",
  },
  default: {
    title: "Aggiungi un titolo chiaro per questa sezione",
    body: "Scrivi le informazioni che vuoi condividere con i visitatori.",
  },
};

const activityHints = {
  professionisti: {
    hero: { title: "Es. Consulenza chiara per il tuo prossimo passo", body: "Presenta il tuo approccio e a chi si rivolge il tuo supporto.", button: "Es. Richiedi un colloquio" },
    about: { title: "Es. Il tuo metodo di lavoro", body: "Racconta competenze, esperienza e modo di accompagnare i clienti." },
    services: { title: "Es. Aree di consulenza", body: "Descrivi i servizi o gli ambiti in cui puoi aiutare." },
  },
  locali: {
    hero: { title: "Es. Un servizio vicino alle tue esigenze", body: "Spiega in modo semplice cosa offri e a chi è utile.", button: "Es. Chiedi informazioni" },
    about: { title: "Es. La tua attività", body: "Racconta cosa rende speciale il tuo servizio o punto vendita." },
    services: { title: "Es. Cosa trovi da noi", body: "Presenta i servizi o i prodotti principali." },
  },
  ristorazione: {
    hero: { title: "Es. Sapori da condividere", body: "Invita le persone a scoprire la tua cucina e la tua atmosfera.", button: "Es. Scopri il menu" },
    about: { title: "Es. La nostra cucina", body: "Racconta la filosofia, gli ingredienti o la storia del locale." },
    services: { title: "Es. Menu e proposte", body: "Descrivi le proposte che vuoi far conoscere." },
  },
  ospitalita: {
    hero: { title: "Es. Il tuo prossimo soggiorno ti aspetta", body: "Presenta il luogo e le esperienze che gli ospiti possono vivere.", button: "Es. Scopri la struttura" },
    about: { title: "Es. Un luogo da vivere", body: "Racconta la struttura, il territorio o l'accoglienza." },
    services: { title: "Es. Servizi e esperienze", body: "Descrivi cosa rende speciale il soggiorno o la visita." },
  },
  creativi: {
    hero: { title: "Es. Idee che prendono forma", body: "Presenta il tuo lavoro e il tipo di progetti che realizzi.", button: "Es. Guarda i progetti" },
    about: { title: "Es. Il mio approccio creativo", body: "Racconta la tua ricerca, il tuo percorso o il tuo modo di lavorare." },
    services: { title: "Es. Cosa posso realizzare", body: "Descrivi le discipline o i servizi creativi che offri." },
  },
  corsi: {
    hero: { title: "Es. Impara qualcosa di nuovo", body: "Spiega a chi si rivolge il corso e cosa si può imparare.", button: "Es. Scopri il programma" },
    about: { title: "Es. Un percorso per crescere", body: "Racconta il metodo, i docenti o l'esperienza formativa." },
    services: { title: "Es. Corsi e attività", body: "Presenta i percorsi, le date o i livelli disponibili." },
  },
  benessere: {
    hero: { title: "Es. Il tuo prossimo passo verso il benessere", body: "Presenta le attività e il supporto che offri alle persone.", button: "Es. Scopri le attività" },
    about: { title: "Es. Il nostro approccio", body: "Racconta la tua filosofia e il modo in cui accompagni le persone." },
    services: { title: "Es. Attività e percorsi", body: "Descrivi corsi, trattamenti o programmi disponibili." },
  },
};

const suggestedSections = ["hero", "about", "services", "contact"];

const state = {
  step: 1,
  maxStep: 1,
  activity: "",
  search: "",
  startMode: "suggested",
  sections: [...suggestedSections],
  content: {
    brand: "",
    sections: {},
  },
  theme: "navy",
  layout: "spacious",
  device: "desktop",
  codeMode: false,
};

const activityOptions = document.querySelector("#activity-options");
const activitySearch = document.querySelector("#activity-search");
const activityStatus = document.querySelector("#activity-status");
const sectionList = document.querySelector("#section-list");
const sectionPicker = document.querySelector("#section-picker");
const structureStatus = document.querySelector("#structure-status");
const contentFields = document.querySelector("#content-fields");
const previewContent = document.querySelector("#preview-content");
const previewPage = document.querySelector("#preview-page");
const previewStage = document.querySelector("#preview-stage");
const codePreview = document.querySelector("#code-preview");
const codeSample = document.querySelector("#code-sample");
const brandNameInput = document.querySelector("#brand-name");
const nextButton = document.querySelector("#next-step");
const previousButton = document.querySelector("#previous-step");
const finishButton = document.querySelector("#finish-demo");

function getActivity() {
  return activities.find((activity) => activity.id === state.activity);
}

function getSectionContent(id) {
  if (!state.content.sections[id]) {
    state.content.sections[id] = { title: "", body: "", button: "" };
  }
  return state.content.sections[id];
}

function renderActivities() {
  const search = state.search.trim().toLocaleLowerCase("it");
  const visibleActivities = activities.filter((activity) =>
    activity.label.toLocaleLowerCase("it").includes(search),
  );
  activityOptions.replaceChildren();

  if (visibleActivities.length === 0) {
    const empty = document.createElement("p");
    empty.className = "activity-empty";
    empty.textContent = "Nessuna corrispondenza. Prova un termine più generale.";
    activityOptions.append(empty);
    activityStatus.textContent = "Puoi cercare una delle sette famiglie di attività disponibili.";
    return;
  }

  for (const activity of visibleActivities) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "activity-card";
    button.setAttribute("aria-pressed", String(activity.id === state.activity));
    button.addEventListener("click", () => {
      state.activity = activity.id;
      activityStatus.textContent = `Punto di partenza: ${activity.label}. Potrai cambiare struttura e contenuti.`;
      renderActivities();
      updatePreview();
      updateNavigation();
    });

    const symbol = document.createElement("span");
    symbol.className = "activity-symbol";
    symbol.setAttribute("aria-hidden", "true");
    symbol.textContent = activity.symbol;

    const label = document.createElement("span");
    label.textContent = activity.label;
    button.append(symbol, label);
    activityOptions.append(button);
  }

  activityStatus.textContent = state.activity
    ? `Punto di partenza: ${getActivity().label}. Potrai cambiare struttura e contenuti.`
    : "Puoi cambiare questa scelta più avanti.";
}

function renderSections() {
  sectionList.replaceChildren();
  document.querySelector("#section-count-badge").textContent = String(state.sections.length);
  document.querySelector("#section-count").textContent = state.sections.length
    ? "Puoi riordinarle o modificarle."
    : "La pagina è vuota: aggiungi le sezioni che ti servono.";

  if (state.sections.length === 0) {
    const empty = document.createElement("p");
    empty.className = "section-empty";
    empty.textContent = "Hai scelto di partire da zero. Aggiungi le sezioni nell'ordine che preferisci.";
    sectionList.append(empty);
  }

  state.sections.forEach((sectionId, index) => {
    const definition = sectionDefinitions[sectionId];
    if (!definition) return;

    const row = document.createElement("div");
    row.className = "section-row";

    const label = document.createElement("span");
    label.className = "section-row-label";
    const number = document.createElement("span");
    number.setAttribute("aria-hidden", "true");
    number.textContent = String(index + 1).padStart(2, "0");
    const name = document.createElement("span");
    name.textContent = definition.label;
    label.append(number, name);

    const actions = document.createElement("div");
    actions.className = "section-row-actions";

    const moveUp = document.createElement("button");
    moveUp.type = "button";
    moveUp.textContent = "Su";
    moveUp.setAttribute("aria-label", `Sposta ${definition.label} in alto`);
    moveUp.disabled = index === 0;
    moveUp.addEventListener("click", () => moveSection(index, -1));

    const moveDown = document.createElement("button");
    moveDown.type = "button";
    moveDown.textContent = "Giù";
    moveDown.setAttribute("aria-label", `Sposta ${definition.label} in basso`);
    moveDown.disabled = index === state.sections.length - 1;
    moveDown.addEventListener("click", () => moveSection(index, 1));

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Rimuovi";
    remove.setAttribute("aria-label", `Rimuovi ${definition.label}`);
    remove.addEventListener("click", () => {
      state.sections.splice(index, 1);
      renderSections();
      renderContentFields();
      updatePreview();
      structureStatus.textContent = `${definition.label} rimossa dalla struttura.`;
    });

    actions.append(moveUp, moveDown, remove);
    row.append(label, actions);
    sectionList.append(row);
  });

  for (const option of sectionPicker.options) {
    if (option.value) {
      option.hidden = state.sections.includes(option.value);
    }
  }

  updateReview();
}

function moveSection(index, direction) {
  const destination = index + direction;
  if (destination < 0 || destination >= state.sections.length) return;
  [state.sections[index], state.sections[destination]] = [
    state.sections[destination],
    state.sections[index],
  ];
  renderSections();
  updatePreview();
  structureStatus.textContent = "Ordine delle sezioni aggiornato.";
}

function setStartMode(mode) {
  state.startMode = mode;
  state.sections = mode === "suggested" ? [...suggestedSections] : [];
  document.querySelectorAll("[data-start-mode]").forEach((button) => {
    const selected = button.dataset.startMode === mode;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  structureStatus.textContent = mode === "suggested"
    ? "Struttura suggerita pronta da personalizzare."
    : "Pagina vuota pronta. Aggiungi le sezioni che ti servono.";
  renderSections();
  renderContentFields();
  updatePreview();
}

function addSection() {
  const id = sectionPicker.value;
  if (!id || !sectionDefinitions[id] || state.sections.includes(id)) return;
  state.sections.push(id);
  sectionPicker.value = "";
  renderSections();
  renderContentFields();
  updatePreview();
  structureStatus.textContent = `${sectionDefinitions[id].label} aggiunta alla pagina.`;
}

function createField(sectionId, key) {
  const definition = sectionDefinitions[sectionId];
  const hint = fieldHints[sectionId] ?? fieldHints.default;
  const contextualHint = activityHints[state.activity]?.[sectionId]?.[key];
  const fieldId = `content-${sectionId}-${key}`;
  const label = document.createElement("label");
  label.htmlFor = fieldId;
  label.textContent = fieldLabels[key];

  const value = getSectionContent(sectionId)[key];
  let input;
  if (key === "body") {
    input = document.createElement("textarea");
    input.rows = 2;
  } else {
    input = document.createElement("input");
    input.type = "text";
  }
  input.id = fieldId;
  input.dataset.section = sectionId;
  input.dataset.contentKey = key;
  input.placeholder = contextualHint ?? hint[key] ?? fieldHints.default[key];
  input.value = value;
  input.setAttribute("aria-label", `${fieldLabels[key]}: ${definition.label}`);
  label.append(input);
  return label;
}

function renderContentFields() {
  contentFields.replaceChildren();
  const brandField = document.querySelector("#brand-name").closest(".form-field");
  brandField.hidden = !state.sections.length;
  if (state.sections.length === 0) {
    const empty = document.createElement("p");
    empty.className = "content-empty-note";
    empty.textContent = "Prima aggiungi almeno una sezione nella struttura. Poi potrai inserire testi e contenuti.";
    contentFields.append(empty);
    return;
  }

  for (const sectionId of state.sections) {
    const definition = sectionDefinitions[sectionId];
    const group = document.createElement("fieldset");
    group.className = "content-section-fields";
    const legend = document.createElement("legend");
    legend.textContent = definition.label;
    group.append(legend);

    for (const key of definition.fields) {
      group.append(createField(sectionId, key));
    }
    contentFields.append(group);
  }
}

function renderPreview() {
  const brand = state.content.brand.trim() || "Il nome della tua attività";
  document.querySelector("#preview-brand").textContent = brand;
  document.querySelector("#preview-footer-brand").textContent = brand;
  previewPage.dataset.theme = state.theme;
  previewPage.dataset.layout = state.layout;
  previewPage.dataset.device = state.device;
  document.querySelector("#device-caption").textContent = state.device === "phone" ? "telefono" : state.device;

  previewContent.replaceChildren();
  if (state.sections.length === 0) {
    const empty = document.createElement("div");
    empty.className = "preview-section";
    empty.innerHTML = '<span class="preview-section-kicker">Il tuo spazio</span><h3>La tua pagina è pronta a prendere forma</h3><p class="preview-placeholder">Aggiungi una sezione per iniziare a costruire l’anteprima.</p>';
    previewContent.append(empty);
    updateCodeSample();
    return;
  }

  const activity = getActivity();
  for (const sectionId of state.sections) {
    const definition = sectionDefinitions[sectionId];
    const values = getSectionContent(sectionId);
    const section = document.createElement("section");
    section.className = sectionId === "hero" ? "preview-section preview-hero" : "preview-section";

    const kicker = document.createElement("span");
    kicker.className = "preview-section-kicker";
    kicker.textContent = sectionId === "hero" ? (activity?.label ?? "La tua attività") : definition.label;
    section.append(kicker);

    const heading = document.createElement("h3");
    heading.textContent = values.title.trim() || (sectionId === "hero" ? "Il titolo della tua landing page" : "Titolo della sezione");
    if (!values.title.trim()) heading.classList.add("preview-placeholder");
    section.append(heading);

    if (definition.fields.includes("body")) {
      const paragraph = document.createElement("p");
      paragraph.textContent = values.body.trim() || "Aggiungi qui le informazioni che vuoi condividere.";
      if (!values.body.trim()) paragraph.classList.add("preview-placeholder");
      section.append(paragraph);
    }

    if (definition.fields.includes("button")) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = values.button.trim() || "Il tuo pulsante";
      section.append(button);
    }

    previewContent.append(section);
  }
  updateCodeSample();
}

function updateCodeSample() {
  const activity = getActivity()?.label ?? "La tua attività";
  const brand = state.content.brand.trim() || "Il nome della tua attività";
  const content = state.sections.map((id) => {
    const values = getSectionContent(id);
    const heading = values.title.trim() || "Titolo della sezione";
    return `  <section>\n    <h2>${heading}</h2>\n  </section>`;
  }).join("\n");
  codeSample.textContent = `<!-- Anteprima dimostrativa: ${activity} -->\n<header>${brand}</header>\n<main>\n${content || "  <!-- Aggiungi una sezione per vedere la struttura -->"}\n</main>\n<link rel="stylesheet" href="style.css">\n<script src="script.js"></script>`;
}

function updatePreview() {
  renderPreview();
  updateReview();
}

function updateReview() {
  const activity = getActivity();
  document.querySelector("#review-activity").textContent = activity?.label ?? "Da scegliere";
  document.querySelector("#review-structure").textContent = state.startMode === "suggested" ? "Struttura suggerita" : "Pagina vuota";
  document.querySelector("#review-sections").textContent = state.sections.length
    ? state.sections.map((id) => sectionDefinitions[id].label).join(", ")
    : "Nessuna sezione";
  const themeLabels = { navy: "Blu & oro", olive: "Oliva", plum: "Prugna" };
  const layoutLabels = { spacious: "Aria", compact: "Compatta" };
  document.querySelector("#review-style").textContent = `${themeLabels[state.theme]} · ${layoutLabels[state.layout]}`;
}

function updateNavigation() {
  document.querySelectorAll("[data-step-nav]").forEach((button) => {
    const step = Number(button.dataset.stepNav);
    const current = step === state.step;
    button.classList.toggle("is-current", current);
    button.classList.toggle("is-complete", step < state.step);
    button.disabled = step > state.maxStep;
    if (current) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  });

  document.querySelectorAll("[data-step-panel]").forEach((panel) => {
    panel.hidden = Number(panel.dataset.stepPanel) !== state.step;
  });

  const headings = {
    1: ["PASSAGGIO 01 DI 05", "Da dove partiamo?"],
    2: ["PASSAGGIO 02 DI 05", "Definiamo lo scheletro"],
    3: ["PASSAGGIO 03 DI 05", "I tuoi contenuti"],
    4: ["PASSAGGIO 04 DI 05", "Personalizza l'aspetto"],
    5: ["PASSAGGIO 05 DI 05", "Controlla la pagina"],
  };
  document.querySelector("#step-kicker").textContent = headings[state.step][0];
  document.querySelector("#step-heading").textContent = headings[state.step][1];
  document.querySelector("#footer-step-count").textContent = `${state.step} di 5`;
  previousButton.disabled = state.step === 1;
  nextButton.hidden = state.step === 5;
  finishButton.hidden = state.step !== 5;
  nextButton.disabled = state.step === 1 && !state.activity;
}

function goToStep(step) {
  if (step < 1 || step > 5 || step > state.maxStep) return;
  if (state.codeMode && step !== 4) {
    state.codeMode = false;
    document.querySelector("#code-mode-toggle").setAttribute("aria-pressed", "false");
    document.querySelector("#code-mode-toggle").textContent = "Mostra demo codice";
    previewPage.hidden = false;
    codePreview.hidden = true;
  }
  state.step = step;
  if (step === 3) renderContentFields();
  if (step === 5) updateReview();
  updateNavigation();
  document.querySelector("#step-heading").focus?.({ preventScroll: true });
}

activitySearch.addEventListener("input", (event) => {
  state.search = event.target.value;
  renderActivities();
});

document.querySelectorAll("[data-start-mode]").forEach((button) => {
  button.addEventListener("click", () => setStartMode(button.dataset.startMode));
});

document.querySelector("#add-section").addEventListener("click", addSection);
sectionPicker.addEventListener("change", () => {
  structureStatus.textContent = sectionPicker.value
    ? `Aggiungi “${sectionDefinitions[sectionPicker.value].label}” alla struttura.`
    : "";
});

brandNameInput.addEventListener("input", (event) => {
  state.content.brand = event.target.value;
  updatePreview();
});

contentFields.addEventListener("input", (event) => {
  const { section, contentKey } = event.target.dataset;
  if (!section || !contentKey) return;
  getSectionContent(section)[contentKey] = event.target.value;
  updatePreview();
});

document.querySelectorAll(".palette-options [data-theme]").forEach((button) => {
  button.addEventListener("click", () => {
    state.theme = button.dataset.theme;
    document.querySelectorAll(".palette-options [data-theme]").forEach((option) => {
      const selected = option === button;
      option.classList.toggle("is-selected", selected);
      option.setAttribute("aria-pressed", String(selected));
    });
    updatePreview();
  });
});

document.querySelectorAll(".layout-options [data-layout]").forEach((button) => {
  button.addEventListener("click", () => {
    state.layout = button.dataset.layout;
    document.querySelectorAll(".layout-options [data-layout]").forEach((option) => {
      const selected = option === button;
      option.classList.toggle("is-selected", selected);
      option.setAttribute("aria-pressed", String(selected));
    });
    updatePreview();
  });
});

document.querySelectorAll(".device-switcher [data-device]").forEach((button) => {
  button.addEventListener("click", () => {
    state.device = button.dataset.device;
    document.querySelectorAll(".device-switcher [data-device]").forEach((option) => {
      option.setAttribute("aria-pressed", String(option === button));
    });
    previewStage.dataset.device = state.device;
    renderPreview();
  });
});

document.querySelector("#code-mode-toggle").addEventListener("click", (event) => {
  state.codeMode = !state.codeMode;
  event.currentTarget.setAttribute("aria-pressed", String(state.codeMode));
  event.currentTarget.textContent = state.codeMode ? "Torna all'anteprima" : "Mostra demo codice";
  previewPage.hidden = state.codeMode;
  codePreview.hidden = !state.codeMode;
});

document.querySelectorAll("[data-step-nav]").forEach((button) => {
  button.addEventListener("click", () => goToStep(Number(button.dataset.stepNav)));
});

previousButton.addEventListener("click", () => goToStep(state.step - 1));

nextButton.addEventListener("click", () => {
  if (state.step === 1 && !state.activity) {
    activityStatus.textContent = "Scegli un'attività per continuare.";
    return;
  }
  state.maxStep = Math.max(state.maxStep, state.step + 1);
  goToStep(state.step + 1);
});

finishButton.addEventListener("click", () => {
  document.querySelector("#demo-feedback").textContent = "Hai completato la simulazione. L'esportazione dei file non è attiva in questo prototipo.";
});

renderActivities();
renderSections();
renderContentFields();
renderPreview();
updateNavigation();
