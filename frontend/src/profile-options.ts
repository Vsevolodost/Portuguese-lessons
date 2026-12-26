export const GOAL_OPTIONS = [
  {
    value: "Общение с бразильцами",
    title: "Говорить с близкими и друзьями",
    hint: "Тёплые бытовые фразы, семья, знакомства и разговоры о себе.",
  },
  {
    value: "Поездка в Бразилию",
    title: "Путешествие и повседневная жизнь",
    hint: "Кафе, магазины, дорога, город и всё, что помогает чувствовать себя увереннее.",
  },
  {
    value: "Общение и подготовка к Celpe-Bras",
    title: "Язык и подготовка к Celpe-Bras",
    hint: "Больше практики письма, мнений и развёрнутых ответов.",
  },
  {
    value: "Работа и учёба",
    title: "Работа и учёба",
    hint: "Понятные объяснения, рабочие ситуации и уверенная письменная речь.",
  },
  {
    value: "Культура и музыка",
    title: "Культура, музыка и люди",
    hint: "Португальский через истории, ритмы и повседневность Бразилии.",
  },
  {
    value: "Пока определяюсь",
    title: "Пока определяюсь",
    hint: "Начнём с простых фраз и выберем направление по ходу занятий.",
  },
] as const;

export const MINUTE_OPTIONS = [
  { value: "10", title: "10 минут", hint: "Короткий ежедневный шаг" },
  { value: "15", title: "15 минут", hint: "Спокойный комфортный темп" },
  { value: "25", title: "25 минут", hint: "Время на урок и повторение" },
  { value: "30", title: "30 минут", hint: "Глубокое погружение" },
] as const;

export const EXPERIENCE_OPTIONS = [
  { value: "С нуля", title: "С нуля", hint: "Совсем не знаю португальский — начнём с первых слов." },
  { value: "Знаю отдельные слова", title: "Знаю отдельные слова", hint: "Уже встречал Oi, obrigado или café." },
  { value: "Немного говорю", title: "Немного говорю", hint: "Могу поддержать простую беседу." },
  { value: "Уверенно читаю", title: "Уверенно читаю", hint: "Понимаю тексты и хочу говорить свободнее." },
] as const;

export function normalizeGoal(value: string) {
  return GOAL_OPTIONS.some((item) => item.value === value) ? value : GOAL_OPTIONS[0].value;
}
export function normalizeMinutes(value: string) {
  return MINUTE_OPTIONS.some((item) => item.value === value) ? value : "15";
}
export function normalizeExperience(value: string) {
  return EXPERIENCE_OPTIONS.some((item) => item.value === value) ? value : EXPERIENCE_OPTIONS[0].value;
}
