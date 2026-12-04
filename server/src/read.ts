export function readField(data: unknown, key: string): unknown {
  if (typeof data !== "object" || data === null) return undefined;
  return (data as Record<string, unknown>)[key];
}

// Renvoie le texte sans espaces autour, ou une chaîne vide si ce n'est pas du texte
export function readText(data: unknown, key: string) {
  const value = readField(data, key);
  return typeof value === "string" ? value.trim() : "";
}
