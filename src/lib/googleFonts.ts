export interface FontOption {
  id: string;
  label: string;
  family: string;
}

export const FONT_OPTIONS: FontOption[] = [
  { id: "space", label: "Space Grotesk", family: "'Space Grotesk Variable', 'Golos Text', sans-serif" },
  { id: "fraunces", label: "Fraunces", family: "'Fraunces Variable', 'Lora', serif" },
  { id: "lora", label: "Lora", family: "'Lora', Georgia, serif" },
  { id: "golos", label: "Golos Text", family: "'Golos Text', sans-serif" },
  { id: "inter", label: "Inter", family: "'Inter Variable', system-ui, sans-serif" },
  { id: "system", label: "System UI", family: "system-ui, 'Segoe UI', sans-serif" },
  { id: "georgia", label: "Georgia", family: "Georgia, 'Times New Roman', serif" },
  { id: "consolas", label: "Consolas", family: "Consolas, 'Courier New', monospace" },
  { id: "mono", label: "JetBrains Mono", family: "'JetBrains Mono Variable', Consolas, monospace" },
  { id: "orbitron", label: "Orbitron", family: "'Orbitron Variable', sans-serif" },
  { id: "playfair", label: "Playfair Display", family: "'Playfair Display Variable', Georgia, serif" },
  { id: "bebas", label: "Bebas Neue", family: "'Bebas Neue', sans-serif" },
  { id: "oswald", label: "Oswald", family: "'Oswald Variable', sans-serif" },
  { id: "pacifico", label: "Pacifico", family: "'Pacifico', cursive" },
];

export function fontFamilyFor(fontId: string): string {
  return FONT_OPTIONS.find((f) => f.id === fontId)?.family ?? FONT_OPTIONS[0].family;
}
