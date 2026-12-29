import type { Step } from "./lesson-engine";
import type { UnitContent } from "./types";

export function moduleSteps(unit: UnitContent, kind: string): Step[] {
  const { phrases, rule, text, translation, question, options } = unit;
  const words: Step = { kind: "words", title: "Фразы в контексте", pairs: phrases };
  const grammar: Step = { kind: "rule", title: "Как это работает", text: rule };
  const dialogue: Step = {
    kind: "dialogue", title: "Прочитай диалог по ролям",
    pairs: phrases.map(([pt, ru], i) => [i % 2 ? "B" : "A", pt, ru]),
  };
  const match = (i: number, mode: "listen" | "pt" | "ru"): Step => {
    const side = mode === "pt" ? 1 : 0;
    return {
      kind: "choice",
      title: mode === "listen" ? "Послушай и выбери смысл реплики" : phrases[i][side],
      listen: mode === "listen" ? phrases[i][0] : undefined,
      options: phrases.map(pair => pair[1 - side]),
      correct: i, why: phrases[i].join(" — "),
    };
  };
  const build = (i: number): Step => {
    const [pt, ru] = phrases[i];
    const tokens = pt.split(/\s+/);
    if (tokens.length < 3) return match(i, "pt");
    // Keep multi-word chunks manageable for longer, advanced utterances.
    const size = Math.ceil(tokens.length / 8);
    const chunks: string[] = [];
    for (let n = 0; n < tokens.length; n += size)
      chunks.push(tokens.slice(n, n + size).join(" "));
    return { kind: "build", title: "Собери реплику", text: ru,
      options: chunks.reverse(), answers: [pt], why: pt + " — " + ru };
  };
  const recall = (i: number): Step => {
    const [pt, ru] = phrases[i];
    const tokens = pt.split(/\s+/);
    const index = tokens.findIndex((t, j) => j > 0 && t.length >= 4);
    if (index < 0) return build(i);
    const [answer] = tokens.splice(index, 1, "___");
    return { kind: "short", title: "Вспомни пропущенное слово из диалога",
      text: tokens.join(" ") + "\n" + ru, answers: [answer], why: pt };
  };
  const read: Step = { kind: "rule", title: "Прочитай и выдели главное", text, translation };
  const understand: Step = { kind: "choice", title: question, text, options, correct: 0,
    why: options[0] + ". " + translation };
  const write: Step = {
    kind: "writing", title: "Напиши своими словами", text: unit.prompt,
    model: [unit.model], checklist: [
      "Я учёл адресата и выполнил просьбу из задания.",
      "Я использовал выражения по теме и проверил формы слов.",
      "Моя главная мысль понятна без пояснений.",
    ],
  };
  switch (kind) {
    case "vocabulary":
      return [words, match(0, "ru"), match(1, "pt"), dialogue, match(2, "ru"), build(3)];
    case "grammar":
      return [words, grammar, build(0), recall(1), build(2), recall(3)];
    case "listening":
      return [{ ...words, title: "Перед прослушиванием", pairs: phrases.slice(0, 1) },
        match(2, "listen"), match(0, "listen"), match(3, "listen"), match(1, "listen"), dialogue];
    case "reading":
      return [words, read, understand, match(3, "pt"), recall(2),
        { kind: "rule", title: "Перескажи без текста", text: "Кто участвовал в ситуации? Что произошло? Передай главное двумя фразами." }];
    case "writing":
      return [words, grammar, match(2, "pt"), build(1), recall(0), write];
    case "review":
      return [{ ...words, title: "Вспомни разговор", pairs: phrases.slice(0, 1) },
        match(1, "listen"), build(2), understand, recall(3),
        { kind: "rule", title: "Ответь вслух без образца", text: unit.oral }];
    default: throw new Error("Unknown lesson type: " + kind);
  }
}
