/** Surname for a pitch label: "Gabriel Jesus" is "Jesus", "Pedri" stays. */
export function pitchName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts[parts.length - 1];
}
