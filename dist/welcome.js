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

  const ROUTES = [
    { id: "oi", alt: "Два друга машут друг другу на рассвете в Рио-де-Жанейро; в облачках — «Oi!» и «Tudo bem?»", title: "Первое приветствие", pt: "Oi! Tudo bem?", place: "Рио-де-Жанейро · Старт", badge: "7 минут", desc: "Поздороваться так, как здороваются в Бразилии: просто, тепло и без лишних слов. Oi и Olá — два обычных способа сказать «привет». В ответ достаточно сказать Oi или Olá.", inside: ["Когда говорить Oi, а когда Olá", "Как ответить на приветствие", "Первая короткая реплика на pt-BR"] },
    { id: "cafe", alt: "Большая чашка кофе с сердечком из пенки, ветки кофе, сырные булочки и записка «Um café, por favor»", title: "Заказать в кафе", pt: "Eu quero um café, por favor.", place: "Минас-Жерайс · Вкус Бразилии", badge: "8 минут", desc: "Заказать кофе и попросить без сахара: Eu quero — «я хочу», por favor — «пожалуйста», com açúcar / sem açúcar — «с сахаром / без сахара».", inside: ["Eu quero и вежливое por favor", "Вопрос Tem…? — «Есть…?»", "Локальные вкусы и напитки"] },
    { id: "familia", alt: "Семья из четырёх человек обнимается на улице Салвадора среди разноцветных домов Пелоуринью; облачко «Essa é minha família»", title: "Рассказать о близких", pt: "Essa é minha família.", place: "Салвадор · Люди и дом", badge: "9 минут", desc: "Meu irmão и minha irmã — «мой брат» и «моя сестра». Форма зависит от предмета, поэтому слова сразу запоминаются вместе.", inside: ["Meu / minha и seu / sua", "Слова о семье и друзьях", "Как уточнить dele / dela"] },
    { id: "compras", alt: "Разноцветные пакеты с покупками и смартфон с QR-кодом Pix на фоне небоскрёбов Сан-Паулу; облачко «Aceita Pix?»", title: "Купить нужное", pt: "Quanto custa? Aceita Pix?", place: "Сан-Паулу · Большой город", badge: "10 минут", desc: "Попросить нужный размер и цвет, спросить о цене и оплате. В Бразилии часто спрашивают Aceita Pix? — принимаете Pix?", inside: ["Quero и мягкое Queria", "Цвет, размер и слово tamanho", "Покупки без лишних деталей"] },
    { id: "numeros", alt: "Золотая монета с номиналом 5 реалов и вопросом «Quanto custa?» над прилавком с ананасом, бананами и манго; рядом монеты 1, 2 и 3", title: "Числа и цена", pt: "Um café custa cinco reais.", place: "Вся Бразилия · Каждый день", badge: "8 минут", desc: "Маленький набор чисел от um до dez, вопрос Quanto custa? и слова real / reais. Этого достаточно, чтобы чувствовать себя уверенно у кассы.", inside: ["Числа 1–10", "Сколько стоит: Quanto custa?", "Real, reais и бразильский обед"] },
    { id: "gostar", alt: "Танцовщица самбы в коралловой юбке и музыканты с пандейру и кавакиньо на ночной сцене Рио; облачко «Eu gosto de samba»", title: "Рассказать, что нравится", pt: "Eu gosto de samba.", place: "Рио-де-Жанейро · Музыка", badge: "9 минут", desc: "Gostar de — «любить / нравиться». Eu gosto de café, eu gosto de samba, eu gosto de estudar. Маленькое de — мостик к тому, что вам нравится.", inside: ["Eu gosto de…", "Слияние de + o → do", "Музыка, еда и любимые занятия"] },
    { id: "origem", alt: "Туристка с чемоданом и улыбающаяся бразильянка машут друг другу на фоне белых башен Национального конгресса в Бразилиа; облачка «Sou da Rússia» и «E você?»", title: "Сказать, откуда ты", pt: "Eu sou da Rússia. E você?", place: "Бразилиа · Знакомство", badge: "8 минут", desc: "Sou de… — «Я из…». Перед словом Rússia появляется a, и de + a сливаются в da: eu sou da Rússia. С Москвой артикль не нужен: sou de Moscou.", inside: ["Sou de / sou da", "Страны, города и национальности", "Как спросить E você?"] },
    { id: "opiniao", alt: "Водопад Игуасу с радугой и путешественница с рюкзаком на смотровой площадке; облачка «Na minha opinião…», «Acho que…» и «Por outro lado…»", title: "Выразить мнение", pt: "Na minha opinião…", place: "Игуасу · Смелая речь", badge: "11 минут", desc: "Не просто сказать, а объяснить: Na minha opinião… Acho que… Por outro lado… Позиция, причина и пример — коротко и по делу.", inside: ["Na minha opinião и acho que", "Причина и пример", "Por outro lado — другая точка зрения"] },
  ];

  const ICON = {
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/></svg>',
    arrow: '<span aria-hidden="true">→</span>',
  };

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
    if ($("#detail").hidden === false) return;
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
    return `<article class="card" data-i="${i}" tabindex="0" role="button" aria-label="Открыть маршрут «${route.title}»">
      <div class="im" style="background-image:url('${routeArt(route.id)}')"></div>
      <div class="shade"></div>
      <span class="badge">${route.badge}</span>
      <button class="heart" type="button" aria-pressed="false" aria-label="Сохранить маршрут «${route.title}»">${ICON.heart}</button>
      <div class="meta"><div class="pt">${route.pt}</div><h3>${route.title}</h3><div class="loc">${ICON.pin}${route.place}</div></div>
    </article>`;
  }
  $("#g1").innerHTML = ROUTES.slice(0, 4).map((r, i) => cardHTML(r, i)).join("");
  $("#g2").innerHTML = ROUTES.slice(4).map((r, i) => cardHTML(r, i + 4)).join("");

  const cards = $$(".card");
  if ("IntersectionObserver" in window && !reduceMotion) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        el.style.transitionDelay = `${(+el.dataset.i % 4) * 0.08}s`;
        el.classList.add("in");
        setTimeout(() => { el.style.transitionDelay = ""; }, 1000);
        observer.unobserve(el);
      });
    }, { threshold: 0.12 });
    cards.forEach((card) => observer.observe(card));
  } else {
    cards.forEach((card) => card.classList.add("in"));
  }

  document.addEventListener("click", (event) => {
    const heart = event.target.closest(".heart");
    if (heart) {
      event.stopPropagation();
      const on = heart.getAttribute("aria-pressed") !== "true";
      heart.setAttribute("aria-pressed", on ? "true" : "false");
      return;
    }
    const card = event.target.closest(".card");
    if (card) openDetail(ROUTES[+card.dataset.i], card);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (event.target.closest?.(".heart, a, button")) return;
    const card = event.target.closest?.(".card");
    if (!card) return;
    event.preventDefault();
    openDetail(ROUTES[+card.dataset.i], card);
  });

  /* Detail panel */
  const detail = $("#detail");
  const detailBody = $("#detail-body");
  let returnFocus = null;
  function openDetail(route, cardEl) {
    returnFocus = cardEl || document.activeElement;
    const more = ROUTES.filter((r) => r.id !== route.id).slice(0, 3);
    detailBody.innerHTML = `<div class="crumb"><a href="#">Bora</a><i>›</i><span>Маршруты</span><i>›</i><span>${route.place}</span></div>
      <div class="dgrid">
        <div class="dmain"><img src="${routeArt(route.id)}" alt="${route.title}. ${route.alt}" width="1200" height="1500" decoding="async"></div>
        <div class="dinfo">
          <div class="pt">${route.pt}</div>
          <h1 id="detail-title">${route.title}</h1>
          <p class="lead">${route.desc}</p>
          <div class="facts"><span>${ICON.pin}${route.place}</span><span>◷ ${route.badge}</span><span>pt-BR</span></div>
          <div class="inside"><h2>Что внутри</h2><ul>${route.inside.map((x) => `<li>${x}</li>`).join("")}</ul></div>
          <a class="dcta" href="learn/#/lesson/${route.id}">Открыть урок в Bora ${ICON.arrow}</a>
        </div>
      </div>
      <div class="dmore"><h2>Посмотреть другие маршруты</h2><div class="dmore-grid">${more.map((r) => `<a class="dmore-card" href="learn/#/lesson/${r.id}"><img src="${routeArt(r.id)}" alt="" width="1200" height="1500" loading="lazy"><span><b>${r.pt}</b><small>${r.title} · ${r.badge}</small></span></a>`).join("")}</div></div>`;
    detail.hidden = false;
    document.body.style.overflow = "hidden";
    detail.scrollTop = 0;
    $("#detail-close").focus();
  }
  function closeDetail() {
    detail.hidden = true;
    document.body.style.overflow = "";
    if (returnFocus && typeof returnFocus.focus === "function") returnFocus.focus();
  }
  $("#detail-close").addEventListener("click", closeDetail);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !detail.hidden) closeDetail();
  });
  detail.addEventListener("click", (event) => {
    if (event.target === detail) closeDetail();
  });
})();
