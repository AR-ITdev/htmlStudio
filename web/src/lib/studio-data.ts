export const activities = [
  { id: "professionisti", label: "Professionisti e consulenti", symbol: "01" },
  { id: "locali", label: "Attività locali e servizi", symbol: "02" },
  { id: "ristorazione", label: "Ristorazione", symbol: "03" },
  { id: "ospitalita", label: "Ospitalità e turismo", symbol: "04" },
  { id: "creativi", label: "Creativi e portfolio", symbol: "05" },
  { id: "corsi", label: "Corsi ed eventi", symbol: "06" },
  { id: "benessere", label: "Benessere e sport", symbol: "07" },
] as const;

export type ActivityId = (typeof activities)[number]["id"];
export type ContentKey = "title" | "body" | "button";
export type StartMode = "suggested" | "blank";

export const sectionDefinitions = {
  hero: {
    label: "Apertura · titolo e pulsante",
    fields: ["title", "body", "button"],
  },
  about: {
    label: "Presentazione dell'attività",
    fields: ["title", "body"],
  },
  services: {
    label: "Servizi o prodotti",
    fields: ["title", "body"],
  },
  contact: {
    label: "Contatti",
    fields: ["title", "body", "button"],
  },
  gallery: {
    label: "Galleria",
    fields: ["title", "body"],
  },
  testimonials: {
    label: "Recensioni",
    fields: ["title", "body"],
  },
  faq: {
    label: "Domande frequenti",
    fields: ["title", "body"],
  },
  hours: {
    label: "Orari e informazioni",
    fields: ["title", "body"],
  },
  portfolio: {
    label: "Progetti e portfolio",
    fields: ["title", "body"],
  },
} as const satisfies Record<string, { label: string; fields: readonly ContentKey[] }>;

export type SectionId = keyof typeof sectionDefinitions;
export type SectionContent = Partial<Record<ContentKey, string>>;
export type ProjectContent = {
  brand: string;
  sections: Partial<Record<SectionId, SectionContent>>;
};
export type SectionTextAlignment = "left" | "center" | "right";
export type SectionSpacing = "compact" | "comfortable" | "spacious";
export type SectionAlignmentOverrides = Partial<
  Record<SectionId, Partial<Record<Device, SectionTextAlignment>>>
>;
export type SectionSpacingOverrides = Partial<
  Record<SectionId, Partial<Record<Device, SectionSpacing>>>
>;
export type SectionBackground = "paper" | "ink" | "accent";
export type SectionBackgrounds = Partial<Record<SectionId, SectionBackground>>;
export type SectionButtonLink = { href: string; openInNewTab: boolean };
export type SectionButtonLinks = Partial<Record<SectionId, SectionButtonLink>>;
export type SectionFieldOrders = Partial<Record<SectionId, ContentKey[]>>;
export type LayerTextColor = "ink" | "muted" | "accent" | "light";
export type LayerTextSize = "small" | "normal" | "large";
export type LayerTextStyle = {
  color?: LayerTextColor;
  size?: LayerTextSize;
};
export type LayerStyleId =
  | `section:${SectionId}`
  | "element:brand"
  | `element:${SectionId}:${ContentKey}`;
export type LayerTextStyles = Partial<Record<LayerStyleId, LayerTextStyle>>;
export type ImageMimeType = "image/png" | "image/jpeg" | "image/webp" | "image/gif" | "image/svg+xml";
export type ProjectImageAsset = {
  id: string;
  name: string;
  mimeType: ImageMimeType;
  content: Uint8Array;
};
export type PreviewImageAsset = ProjectImageAsset & { previewUrl: string };
export type SectionImage = { assetId: string; altText: string };
export type SectionImages = Partial<Record<SectionId, SectionImage>>;
export type Theme = "navy" | "olive" | "plum";
export type Layout = "spacious" | "compact";
export type Device = "desktop" | "tablet" | "phone";
export type VisualEditorState = {
  activity: ActivityId | "";
  startMode: StartMode;
  metaDescription: string;
  sections: SectionId[];
  hiddenLayerIds: string[];
  lockedLayerIds: string[];
  sectionAlignments: SectionAlignmentOverrides;
  sectionBackgrounds: SectionBackgrounds;
  sectionButtonLinks: SectionButtonLinks;
  sectionSpacings: SectionSpacingOverrides;
  sectionFieldOrders: SectionFieldOrders;
  layerTextStyles: LayerTextStyles;
  sectionImages: SectionImages;
  content: ProjectContent;
  theme: Theme;
  layout: Layout;
};
export type EditorMode = "visual" | "code";
export type ProjectAsset = { name: string; content: string };
export type EditableCode = {
  html: string;
  htmlName: string;
  css: ProjectAsset[];
  js: ProjectAsset[];
};

export const suggestedSections: SectionId[] = ["hero", "about", "services", "contact"];

export const fieldLabels: Record<ContentKey, string> = {
  title: "Titolo della sezione",
  body: "Testo",
  button: "Testo del pulsante",
};

export function isSafeLinkTarget(value: string) {
  const target = value.trim();
  if (!target || /[\u0000-\u001f\u007f]/.test(target)) return false;
  if (target.startsWith("#")) return true;

  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(target)?.[1]?.toLocaleLowerCase("en");
  if (scheme === "http" || scheme === "https") {
    try {
      const url = new URL(target);
      return url.protocol === `${scheme}:` && Boolean(url.hostname) && !url.username && !url.password;
    } catch {
      return false;
    }
  }
  if (scheme === "mailto") return target.slice("mailto:".length).trim().length > 0;
  if (scheme === "tel") return /[0-9]/.test(target.slice("tel:".length));
  if (scheme) return false;

  try {
    return new URL(target, "https://landing-builder.invalid").origin === "https://landing-builder.invalid";
  } catch {
    return false;
  }
}

export const fieldHints: Record<string, Partial<Record<ContentKey, string>>> = {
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

type HintOverrides = Partial<
  Record<ActivityId, Partial<Record<SectionId, Partial<Record<ContentKey, string>>>>>
>;

export const activityHints: HintOverrides = {
  professionisti: {
    hero: {
      title: "Es. Consulenza chiara per il tuo prossimo passo",
      body: "Presenta il tuo approccio e a chi si rivolge il tuo supporto.",
      button: "Es. Richiedi un colloquio",
    },
    about: {
      title: "Es. Il tuo metodo di lavoro",
      body: "Racconta competenze, esperienza e modo di accompagnare i clienti.",
    },
    services: {
      title: "Es. Aree di consulenza",
      body: "Descrivi i servizi o gli ambiti in cui puoi aiutare.",
    },
  },
  locali: {
    hero: {
      title: "Es. Un servizio vicino alle tue esigenze",
      body: "Spiega in modo semplice cosa offri e a chi è utile.",
      button: "Es. Chiedi informazioni",
    },
    about: {
      title: "Es. La tua attività",
      body: "Racconta cosa rende speciale il tuo servizio o punto vendita.",
    },
    services: {
      title: "Es. Cosa trovi da noi",
      body: "Presenta i servizi o i prodotti principali.",
    },
  },
  ristorazione: {
    hero: {
      title: "Es. Sapori da condividere",
      body: "Invita le persone a scoprire la tua cucina e la tua atmosfera.",
      button: "Es. Scopri il menu",
    },
    about: {
      title: "Es. La nostra cucina",
      body: "Racconta la filosofia, gli ingredienti o la storia del locale.",
    },
    services: {
      title: "Es. Menu e proposte",
      body: "Descrivi le proposte che vuoi far conoscere.",
    },
  },
  ospitalita: {
    hero: {
      title: "Es. Il tuo prossimo soggiorno ti aspetta",
      body: "Presenta il luogo e le esperienze che gli ospiti possono vivere.",
      button: "Es. Scopri la struttura",
    },
    about: {
      title: "Es. Un luogo da vivere",
      body: "Racconta la struttura, il territorio o l'accoglienza.",
    },
    services: {
      title: "Es. Servizi e esperienze",
      body: "Descrivi cosa rende speciale il soggiorno o la visita.",
    },
  },
  creativi: {
    hero: {
      title: "Es. Idee che prendono forma",
      body: "Presenta il tuo lavoro e il tipo di progetti che realizzi.",
      button: "Es. Guarda i progetti",
    },
    about: {
      title: "Es. Il mio approccio creativo",
      body: "Racconta la tua ricerca, il tuo percorso o il tuo modo di lavorare.",
    },
    services: {
      title: "Es. Cosa posso realizzare",
      body: "Descrivi le discipline o i servizi creativi che offri.",
    },
  },
  corsi: {
    hero: {
      title: "Es. Impara qualcosa di nuovo",
      body: "Spiega a chi si rivolge il corso e cosa si può imparare.",
      button: "Es. Scopri il programma",
    },
    about: {
      title: "Es. Un percorso per crescere",
      body: "Racconta il metodo, i docenti o l'esperienza formativa.",
    },
    services: {
      title: "Es. Corsi e attività",
      body: "Presenta i percorsi, le date o i livelli disponibili.",
    },
  },
  benessere: {
    hero: {
      title: "Es. Il tuo prossimo passo verso il benessere",
      body: "Presenta le attività e il supporto che offri alle persone.",
      button: "Es. Scopri le attività",
    },
    about: {
      title: "Es. Il nostro approccio",
      body: "Racconta la tua filosofia e il modo in cui accompagni le persone.",
    },
    services: {
      title: "Es. Attività e percorsi",
      body: "Descrivi corsi, trattamenti o programmi disponibili.",
    },
  },
};
