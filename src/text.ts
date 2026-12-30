/** Counts characters outside the Basic Multilingual Plane, such as emoji, once and not twice. */
export function characterCount(text: string): number {
  return [...text].length;
}
