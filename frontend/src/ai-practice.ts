// AI-практика включается явно: на GitHub Pages нужен и BORA_AI_PRACTICE_ENABLED,
// и развёрнутая Edge Function. По умолчанию страницы работают без AI.
export function canUseAiPractice(pagesBuild: boolean, configFlag: unknown) {
  return !pagesBuild || configFlag === true;
}
const pagesBuild = (import.meta as any).env?.VITE_GITHUB_PAGES === "true";
const configFlag =
  typeof window !== "undefined"
    ? (window as any).BORA_PAGES_CONFIG?.aiPractice
    : false;
export const aiPracticeAvailable = canUseAiPractice(pagesBuild, configFlag);
