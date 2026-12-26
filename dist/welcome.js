(() => {
  const photo = (name) => `assets/brazil/${name}.jpg`;
  const routeArt = (name) => `assets/routes/${name}.webp`;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const SLIDES = [
    {
      img: "cristo-redentor",
      pos: "center 44%",
      title: ["BORA", "VIVER O", "BRASIL"],
      kicker: "БРАЗИЛИЯ · ПОРТУГАЛЬСКИЙ · PT-BR",
      heading: "Португальский, который звучит как жизнь",
      text: "Начни с первых фраз и дойди до разговоров о Рио, Салвадоре и повседневной Бразилии.",
    },
    {
      img: "copacabana-aerea",
      pos: "center 56%",
      title: ["FALE", "COM", "CONFIANÇA"],
      kicker: "СЛОВА · ФРАЗЫ · ЖИВАЯ РЕЧЬ",
      heading: "Говори без страха ошибиться",
      text: "Короткие уроки, настоящие ситуации и простая практика: от «Oi» до разговора о себе и своих планах.",
    },
    {
      img: "amazonia-aerial",
      pos: "center 55%",
      title: ["UMA", "VIAGEM", "QUE FICA"],
      kicker: "КУЛЬТУРА · МУЗЫКА · ЛЮДИ",
      heading: "Учись через Бразилию",
      text: "Кофе, фейжоада, карнавал, архитектура Бразилиа и ритмы Амазонии — язык становится живым.",
    },
  ];

  // Six content stages of the 52-lesson course. Each card is a real preview
  // linking to the same filtered stage in the learner app.
  const ROUTES = [
    { id: "start", image: "oi", title: "Старт", badge: "24 урока", place: "Приветствия · знакомство · числа" },
    { id: "first-phrases", image: "origem", title: "Первые фразы", badge: "4 урока", place: "О себе · артикли · отрицание" },
    { id: "everyday", image: "familia", title: "Повседневная жизнь", badge: "6 уроков", place: "Семья · распорядок · вкусы" },
    { id: "independence", image: "compras", title: "Самостоятельность", badge: "6 уроков", place: "Кафе · покупки · город" },
    { id: "stories-plans", image: "historias", title: "Истории и планы", badge: "6 уроков", place: "Прошлое · будущее · сравнения" },
    { id: "connected-speech", image: "opiniao", title: "Связная речь", badge: "6 уроков", place: "Мнение · письмо · пересказ" },
  ];

  /* Hero slides */
  const slidesEl = $("#slides");
  SLIDES.forEach((slide, i) => {
    const el = document.createElement("div");
    el.className = "slide" + (i === 0 ? " on" : "");
    el.dataset.i = i;
    const ph = document.createElement("div");
    ph.className = "ph";
    ph.style.backgroundImage = `url("${photo(slide.img)}")`;
    ph.style.backgroundPosition = slide.pos;
    el.appendChild(ph);
    slidesEl.appendChild(el);
  });
  const slideEls = $$(".slide");
  const rail = $("#rail");
  const thumbs = SLIDES.map((slide, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "thumb" + (i === 0 ? " on" : "");
    btn.setAttribute("aria-label", "Слайд: " + slide.heading);
    btn.setAttribute("aria-pressed", i === 0 ? "true" : "false");
    btn.style.backgroundImage = `url("${photo(slide.img)}")`;
    btn.addEventListener("click", () => { show(i); restart(); });
    rail.appendChild(btn);
    return btn;
  });
  const dots = document.createElement("div");
  dots.className = "rail-dots";
  dots.setAttribute("aria-hidden", "true");
  SLIDES.forEach(() => dots.appendChild(document.createElement("i")));
  rail.appendChild(dots);
  const dotEls = $$(".rail-dots i");

  let current = 0;
  let timer = null;
  function show(i) {
    current = (i + SLIDES.length) % SLIDES.length;
    const data = SLIDES[current];
    slideEls.forEach((el, k) => el.classList.toggle("on", k === current));
    thumbs.forEach((btn, k) => {
      btn.classList.toggle("on", k === current);
      btn.setAttribute("aria-pressed", k === current ? "true" : "false");
    });
    dotEls.forEach((dot, k) => dot.classList.toggle("on", k === current));
    const titleEl = $("#hero-title");
    titleEl.replaceChildren(...data.title.map((line) => {
      const span = document.createElement("span");
      span.className = "line";
      span.textContent = line;
      return span;
    }));
    $("#hero-kicker").textContent = data.kicker;
    $("#hero-heading").textContent = data.heading;
    $("#hero-text").textContent = data.text;
  }
  function restart() {
    clearTimeout(timer);
    if (reduceMotion) return;
    timer = setTimeout(() => { show(current + 1); restart(); }, 6500);
  }
  show(0);
  restart();
  const hero = $("#hero");
  hero.addEventListener("pointerenter", () => clearTimeout(timer));
  hero.addEventListener("pointerleave", restart);
  hero.addEventListener("focusin", () => clearTimeout(timer));
  hero.addEventListener("focusout", restart);
  window.addEventListener("keydown", (e) => {
    if (/input|textarea|select/i.test(document.activeElement?.tagName || "")) return;
    if (e.key === "ArrowRight") { show(current + 1); restart(); }
    if (e.key === "ArrowLeft") { show(current - 1); restart(); }
  });

  /* Scroll state */
  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("solid", window.scrollY > 46);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* Cards */
  function cardHTML(route, i) {
    return `<a class="card" data-i="${i}" href="learn/#/program?stage=${route.id}" aria-label="${route.title}: ${route.badge}. ${route.place}. Открыть уроки ступени">
      <div class="im" style="background-image:url('${routeArt(route.image)}')"></div>
      <div class="shade"></div>
      <span class="badge">${route.badge}</span>
      <span class="go" aria-hidden="true">↗</span>
      <div class="meta"><div class="pt">Ступень ${String(i + 1).padStart(2, "0")}</div><h3>${route.title}</h3><div class="loc">${route.place}</div></div>
    </a>`;
  }
  $("#g1").innerHTML = ROUTES.map((r, i) => cardHTML(r, i)).join("");

  const cards = $$(".card");
  if ("IntersectionObserver" in window && !reduceMotion) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        el.style.transitionDelay = `${(+el.dataset.i % 6) * 0.07}s`;
        el.classList.add("in");
        setTimeout(() => { el.style.transitionDelay = ""; }, 1000);
        observer.unobserve(el);
      });
    }, { threshold: 0.12 });
    cards.forEach((card) => observer.observe(card));
  } else {
    cards.forEach((card) => card.classList.add("in"));
  }

})();
