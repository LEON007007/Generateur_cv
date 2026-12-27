// Le cadre de sélection reste pour le clavier (touche Tab), jamais après un clic.
addEventListener('pointerdown', () => { document.documentElement.dataset.pointer = ''; }, true);
addEventListener('keydown', (event) => { if (event.key === 'Tab') delete document.documentElement.dataset.pointer; }, true);

document.addEventListener('DOMContentLoaded', () => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const progressBar = document.getElementById('progress-bar');
  const stories = [
    { track: document.getElementById('hero-track'), image: document.getElementById('anim-img'), total: 118, path: '/sequences/hero/f-' }
  ].filter((story) => story.track && story.image);

  const menuButton = document.querySelector('.menu-toggle');
  const mobileMenu = document.getElementById('mobile-menu');

  const closeMenu = () => {
    if (!menuButton || !mobileMenu) return;
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Ouvrir le menu');
    mobileMenu.classList.remove('is-open');
    mobileMenu.inert = true;
    document.body.classList.remove('menu-open');
  };

  if (menuButton && mobileMenu) {
    menuButton.addEventListener('click', () => {
      const isOpen = menuButton.getAttribute('aria-expanded') === 'true';
      if (isOpen) {
        closeMenu();
        return;
      }
      menuButton.setAttribute('aria-expanded', 'true');
      menuButton.setAttribute('aria-label', 'Fermer le menu');
      mobileMenu.classList.add('is-open');
      mobileMenu.inert = false;
      document.body.classList.add('menu-open');
      mobileMenu.querySelector('a')?.focus();
    });
    mobileMenu.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        closeMenu();
        menuButton.focus();
      }
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 760) closeMenu();
    }, { passive: true });
  }

  document.querySelectorAll('[data-reveal-words]').forEach((title) => {
    let wordIndex = 0;
    title.querySelectorAll('[data-word-line]').forEach((line) => {
      const words = line.textContent.trim().split(/\s+/);
      line.replaceChildren();
      words.forEach((word) => {
        const wordElement = document.createElement('span');
        const underlineWord = line.dataset.underlineWord?.toLocaleLowerCase('fr');
        const normalizedWord = word.toLocaleLowerCase('fr').replace(/[.,!?;:]/g, '');
        wordElement.className = normalizedWord === underlineWord ? 'word word-highlight' : 'word';
        wordElement.textContent = word;
        wordElement.style.transitionDelay = `${wordIndex * 65}ms`;
        wordElement.style.setProperty('--word-delay', `${wordIndex * 65}ms`);
        line.append(wordElement, document.createTextNode(' '));
        wordIndex += 1;
      });
    });

    const revealTitle = () => title.classList.add('is-visible');
    if (reduceMotion) revealTitle();
    else window.setTimeout(revealTitle, 40);
  });

  const iconBadge = document.querySelector('.icon-badge');
  if (iconBadge && !reduceMotion) {
    const morphIcons = [...iconBadge.querySelectorAll('.morph-icon')];
    let activeIcon = 0;
    let morphTimer = 0;

    const startMorph = () => {
      if (morphTimer || document.hidden || morphIcons.length < 2) return;
      morphTimer = window.setInterval(() => {
        morphIcons[activeIcon].classList.remove('active');
        activeIcon = (activeIcon + 1) % morphIcons.length;
        morphIcons[activeIcon].classList.add('active');
      }, 1800);
    };

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        window.clearInterval(morphTimer);
        morphTimer = 0;
      } else {
        startMorph();
      }
    });
    startMorph();
  }

  const revealItems = document.querySelectorAll('.reveal');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealItems.forEach((element) => element.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14, rootMargin: '0px 0px -35px 0px' });
    revealItems.forEach((element) => revealObserver.observe(element));
  }

  const atsCompatibility = document.getElementById('ats-compatibility');
  const atsCompatibilityCount = atsCompatibility?.querySelector('[data-count-to]');
  const animateAtsCompatibility = () => {
    if (!atsCompatibilityCount || atsCompatibility.dataset.animated === 'true') return;
    atsCompatibility.dataset.animated = 'true';
    const target = Number(atsCompatibilityCount.dataset.countTo) || 98;
    const duration = reduceMotion ? 0 : 1200;
    const startedAt = performance.now();
    const updateCount = (now) => {
      const progress = duration === 0 ? 1 : Math.min(1, (now - startedAt) / duration);
      const eased = 1 - ((1 - progress) ** 3);
      atsCompatibilityCount.textContent = String(Math.round(target * eased));
      atsCompatibility.style.setProperty('--ats-progress', `${eased * 100}%`);
      if (progress < 1) window.requestAnimationFrame(updateCount);
    };
    window.requestAnimationFrame(updateCount);
  };

  if (atsCompatibility && 'IntersectionObserver' in window && !reduceMotion) {
    const atsCompatibilityObserver = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        animateAtsCompatibility();
        atsCompatibilityObserver.disconnect();
      }
    }, { threshold: 0.35 });
    atsCompatibilityObserver.observe(atsCompatibility);
  } else {
    animateAtsCompatibility();
  }

  // ─── Arrière-plans animés au défilement ──────────────────────────────────────
  // Les images de chaque séquence sont préchargées en arrière-plan (d'abord quelques images
  // réparties sur toute la séquence, puis les autres), et dessinées sur un canvas : le défilement
  // n'attend plus jamais le réseau. Tant qu'une image manque, la plus proche déjà chargée s'affiche.
  const frameUrl = (story, index) => `${story.path}${String(index).padStart(3, '0')}.webp`;

  // Ordre de chargement : 1, puis une image sur 16, sur 8, sur 4, sur 2, puis toutes.
  const loadOrder = (total) => {
    const order = [];
    const seen = new Set();
    [total, 16, 8, 4, 2, 1].forEach((step) => {
      for (let i = 1; i <= total; i += step) {
        if (!seen.has(i)) { seen.add(i); order.push(i); }
      }
    });
    return order;
  };

  stories.forEach((story) => {
    story.frames = new Array(story.total + 1);
    story.canvas = document.createElement('canvas');
    story.canvas.className = 'story-frame story-canvas';
    story.canvas.setAttribute('aria-hidden', 'true');
    story.image.after(story.canvas);
    story.context = story.canvas.getContext('2d');
    story.loading = false;
  });

  const loadFrames = (story, indexes) => {
    const queue = indexes.filter((index) => !story.frames[index]);
    const worker = async () => {
      while (queue.length) {
        const index = queue.shift();
        const image = new Image();
        image.decoding = 'async';
        image.src = frameUrl(story, index);
        try {
          await image.decode();
          story.frames[index] = image;
          if (Math.abs(index - (story.target || 1)) <= 16) requestDraw();
        } catch { /* image manquante : la plus proche la remplacera */ }
      }
    };
    return Promise.all(Array.from({ length: 6 }, worker));
  };
  const preload = (story) => {
    if (story.loading) return Promise.resolve();
    story.loading = true;
    return loadFrames(story, loadOrder(story.total));
  };

  // Ouverture animée (intro.js) : elle attend une image sur deux de la séquence, les images de la page et celles de Léon, le guide.
  // On télécharge seulement ; le décodage, qui ferait saccader l'animation, attend la fin.
  const loadForIntro = async () => {
    // D'abord une image sur quatre : si l'attente est coupée, le défilement est déjà correct.
    const half = (story) => loadOrder(story.total).slice(0, Math.ceil(story.total / 2));
    const guide = ['salut', 'salut-ferme', 'neutre', 'neutre-parle', 'presente', 'presente-parle', 'pointe', 'pointe-parle', 'astuce', 'astuce-parle', 'reflechit', 'bravo', 'fete'].map((name) => `/guide/${name}.webp`);
    const pictures = [...new Set([...document.querySelectorAll('main img[src]')].map((image) => image.getAttribute('src')))];
    const total = stories.reduce((sum, story) => sum + half(story).length, pictures.length + guide.length);
    let done = 0;
    const count = () => { done += 1; window.douzcvIntro?.progress(done / total); };
    // Le logo 3D d'abord : sur une connexion lente, les images lui prendraient toute la place.
    await Promise.race([window.douzcvLogo, window.douzcvIntro.done]).catch(() => {});
    const queue = [...stories.flatMap((story) => half(story).map((index) => frameUrl(story, index))), ...pictures, ...guide];
    const worker = async () => {
      while (queue.length) {
        try { await (await fetch(queue.shift())).blob(); } catch { /* elle sera redemandée au défilement */ }
        count();
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
  };

  // Image chargée la plus proche de celle demandée.
  const nearestFrame = (story, index) => {
    for (let offset = 0; offset <= story.total; offset += 1) {
      const before = story.frames[index - offset];
      if (before) return before;
      const after = story.frames[index + offset];
      if (after) return after;
    }
    return null;
  };

  // Dessin « cover » avec le même cadrage que l'image d'origine (object-position).
  const drawStory = (story, index) => {
    const image = nearestFrame(story, index);
    if (!image) return;
    const { canvas, context } = story;
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.round(box.width * ratio);
    const height = Math.round(box.height * ratio);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const [posX, posY] = getComputedStyle(story.image).objectPosition.split(' ').map((value) => (parseFloat(value) || 50) / 100);
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    context.drawImage(image, (width - drawWidth) * posX, (height - drawHeight) * posY, drawWidth, drawHeight);
    story.drawn = index;
    if (!story.shown) { story.shown = true; story.track.classList.add('has-story-canvas'); }
  };

  let activeStories = new Set();
  if ('IntersectionObserver' in window) {
    const storyObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const story = stories.find((item) => item.track === entry.target);
        if (entry.isIntersecting) { activeStories.add(story); preload(story); }
        else activeStories.delete(story);
      });
      requestUpdate();
    }, { rootMargin: '150% 0px' });
    const observe = () => stories.forEach(({ track }) => storyObserver.observe(track));
    if (window.douzcvIntro) { loadForIntro(); window.douzcvIntro.done.then(observe); } else observe();
  } else {
    activeStories = new Set(stories);
    stories.forEach(preload);
  }

  let frameRequest = 0;
  let drawRequest = 0;

  // Le cadre affiché rattrape le cadre visé en douceur (lissage du défilement).
  const animateStories = () => {
    drawRequest = 0;
    let pending = false;
    activeStories.forEach((story) => {
      if (story.target === undefined) return;
      const current = story.current ?? story.target;
      const remaining = story.target - current;
      story.current = Math.abs(remaining) < 0.5 ? story.target : current + remaining * 0.35;
      drawStory(story, Math.round(story.current));
      if (story.current !== story.target) pending = true;
    });
    if (pending) drawRequest = window.requestAnimationFrame(animateStories);
  };
  function requestDraw() {
    if (!drawRequest) drawRequest = window.requestAnimationFrame(animateStories);
  }

  const updateOnScroll = () => {
    frameRequest = 0;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    if (progressBar) progressBar.style.width = `${maxScroll > 0 ? (window.scrollY / maxScroll) * 100 : 0}%`;

    activeStories.forEach((story) => {
      if (reduceMotion) { story.target = Math.ceil(story.total / 2); return; }
      const distance = story.track.offsetHeight - window.innerHeight;
      const scrolled = distance > 0 ? Math.min(distance, Math.max(0, -story.track.getBoundingClientRect().top)) : 0;
      story.target = distance > 0 ? Math.round(1 + (scrolled / distance) * (story.total - 1)) : 1;
    });
    requestDraw();
  };

  function requestUpdate() {
    if (!frameRequest) frameRequest = window.requestAnimationFrame(updateOnScroll);
  }
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', () => {
    stories.forEach((story) => { story.current = undefined; });
    requestUpdate();
  }, { passive: true });
  requestUpdate();
});
