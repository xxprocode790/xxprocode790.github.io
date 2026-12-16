(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Normalize text for accent-insensitive search
  const normalize = (str) =>
    String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  // =========================================================================
  // Toast helper
  // =========================================================================
  let toastTimer = null;
  const showToast = (message) => {
    let toast = $('.toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
  };

  // =========================================================================
  // Scroll progress bar, sticky header compact state & back-to-top
  // =========================================================================
  const progressBar = $('.scroll-progress');
  const header = $('.header');
  const backToTop = $('.back-to-top');
  let scrollTicking = false;

  const onScroll = () => {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(() => {
      const scrollY = window.scrollY || window.pageYOffset;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (progressBar && docHeight > 0) {
        const pct = Math.min(100, Math.max(0, (scrollY / docHeight) * 100));
        progressBar.style.width = `${pct}%`;
      }
      if (header) header.classList.toggle('is-scrolled', scrollY > 24);
      if (backToTop) backToTop.classList.toggle('is-visible', scrollY > 420);
      scrollTicking = false;
    });
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (backToTop) {
    backToTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    });
  }

  // =========================================================================
  // Accessible mobile navigation
  // =========================================================================
  const toggle = $('.nav-toggle');
  const nav = $('.site-nav');
  if (toggle && nav) {
    const setOpen = (open) => {
      document.body.classList.toggle('menu-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
      toggle.innerHTML = open
        ? '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 5 19 19M19 5 5 19"/></svg>'
        : '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
    };

    toggle.addEventListener('click', () => setOpen(!document.body.classList.contains('menu-open')));
    $$('.site-nav a').forEach((a) => a.addEventListener('click', () => setOpen(false)));

    window.addEventListener('resize', () => {
      if (window.innerWidth > 920 && document.body.classList.contains('menu-open')) setOpen(false);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('menu-open')) {
        setOpen(false);
        toggle.focus();
      }
    });
  }

  // =========================================================================
  // Scroll reveal & animated metric counters
  // =========================================================================
  const revealItems = $$('.reveal');
  if (revealItems.length && 'IntersectionObserver' in window && !prefersReducedMotion) {
    document.documentElement.classList.add('js-reveal');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px 40px 0px' }
    );
    revealItems.forEach((el) => observer.observe(el));
  }

  const counters = $$('[data-count]');
  if (counters.length && 'IntersectionObserver' in window && !prefersReducedMotion) {
    const animateCount = (el) => {
      const target = Number(el.dataset.count);
      const prefix = el.dataset.prefix || '';
      const suffix = el.dataset.suffix || '';
      const duration = 900;
      const start = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const current = Math.round(eased * target);
        el.textContent = `${prefix}${current}${suffix}`;
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };

    const countObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            animateCount(entry.target);
            countObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.35 }
    );
    counters.forEach((el) => countObserver.observe(el));
  }

  // =========================================================================
  // One-click copy buttons
  // =========================================================================
  $$('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const text = btn.dataset.copy;
      const label = btn.dataset.copyLabel || text;
      try {
        await navigator.clipboard.writeText(text);
        showToast(`Copiado: ${label}`);
      } catch {
        const tmp = document.createElement('textarea');
        tmp.value = text;
        tmp.setAttribute('readonly', '');
        tmp.style.position = 'fixed';
        tmp.style.opacity = '0';
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand('copy');
        tmp.remove();
        showToast(`Copiado: ${label}`);
      }
    });
  });

  // =========================================================================
  // Portfolio filters + live search
  // =========================================================================
  const cards = $$('.project-card');
  const filters = $$('.filter-btn');
  const searchInput = $('#gallery-search-input');
  const emptyState = $('#gallery-empty');
  const resetBtn = $('#gallery-reset');
  const countEl = $('[data-gallery-count]');

  if (cards.length && (filters.length || searchInput)) {
    let activeCategory = 'todos';
    let query = '';

    const applyFilters = () => {
      const q = normalize(query.trim());
      let visible = 0;

      cards.forEach((card) => {
        const matchesCat = activeCategory === 'todos' || card.dataset.category === activeCategory;
        const haystack = normalize(
          `${card.dataset.title || ''} ${card.dataset.location || ''} ${card.dataset.categoryLabel || ''}`
        );
        const matchesQuery = !q || haystack.includes(q);
        const show = matchesCat && matchesQuery;
        card.hidden = !show;
        if (show) visible++;
      });

      if (countEl) countEl.textContent = String(visible);
      if (emptyState) emptyState.hidden = visible > 0;
    };

    filters.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.filter || 'todos';
        filters.forEach((item) => {
          const selected = item === btn;
          item.classList.toggle('is-active', selected);
          item.setAttribute('aria-pressed', String(selected));
        });
        applyFilters();
      });
    });

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        query = searchInput.value;
        applyFilters();
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        activeCategory = 'todos';
        query = '';
        if (searchInput) searchInput.value = '';
        filters.forEach((item) => {
          const isAll = item.dataset.filter === 'todos';
          item.classList.toggle('is-active', isAll);
          item.setAttribute('aria-pressed', String(isAll));
        });
        applyFilters();
      });
    }
  }

  // =========================================================================
  // Lightbox viewer with keyboard & touch swipe support
  // =========================================================================
  const lightbox = $('#gallery-lightbox');
  if (lightbox && cards.length) {
    const photo = $('.lightbox-photo', lightbox);
    const titleEl = $('#lightbox-title', lightbox);
    const placeEl = $('#lightbox-place', lightbox);
    const counterEl = $('#lightbox-counter', lightbox);
    const closeBtn = $('.lightbox-close', lightbox);
    const getVisible = () => cards.filter((card) => !card.hidden);
    let activeIndex = 0;
    let previousFocus = null;
    let touchStartX = 0;

    const render = () => {
      const visible = getVisible();
      if (!visible.length) return;
      activeIndex = (activeIndex + visible.length) % visible.length;
      const card = visible[activeIndex];
      photo.src = card.dataset.image;
      photo.alt = `Fotografia do acervo técnico: ${card.dataset.title} (${card.dataset.location})`;
      titleEl.textContent = card.dataset.title;
      placeEl.textContent = `${card.dataset.location} · ${card.dataset.categoryLabel}`;
      counterEl.textContent = `${activeIndex + 1} / ${visible.length}`;
    };

    const show = (card) => {
      previousFocus = document.activeElement;
      activeIndex = getVisible().indexOf(card);
      render();
      lightbox.hidden = false;
      document.body.classList.add('lightbox-open');
      closeBtn.focus();
    };

    const hide = () => {
      lightbox.hidden = true;
      photo.src = '';
      document.body.classList.remove('lightbox-open');
      if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
    };

    cards.forEach((card) => card.addEventListener('click', () => show(card)));
    $$('[data-close-lightbox]', lightbox).forEach((btn) => btn.addEventListener('click', hide));
    $('[data-lightbox-prev]', lightbox).addEventListener('click', () => { activeIndex--; render(); });
    $('[data-lightbox-next]', lightbox).addEventListener('click', () => { activeIndex++; render(); });

    lightbox.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0].screenX;
    }, { passive: true });

    lightbox.addEventListener('touchend', (e) => {
      const delta = e.changedTouches[0].screenX - touchStartX;
      if (Math.abs(delta) > 45) {
        activeIndex += delta < 0 ? 1 : -1;
        render();
      }
    }, { passive: true });

    document.addEventListener('keydown', (e) => {
      if (lightbox.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); hide(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); activeIndex++; render(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); activeIndex--; render(); }
      else if (e.key === 'Tab') {
        const tabbables = $$('button:not([disabled])', lightbox);
        if (!tabbables.length) return;
        const first = tabbables[0];
        const last = tabbables[tabbables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  // =========================================================================
  // Dual-channel Contact Form (Email + WhatsApp + Copy Message + Phone mask)
  // =========================================================================
  const form = $('#orcamento-form');
  if (form) {
    const phoneInput = $('#telefone', form);
    if (phoneInput) {
      phoneInput.addEventListener('input', () => {
        const digits = phoneInput.value.replace(/\D/g, '').slice(0, 11);
        if (digits.length > 6) {
          const split = digits.length > 10 ? 7 : 6;
          phoneInput.value = `(${digits.slice(0, 2)}) ${digits.slice(2, split)}-${digits.slice(split)}`;
        } else if (digits.length > 2) {
          phoneInput.value = `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
        } else if (digits.length > 0) {
          phoneInput.value = `(${digits}`;
        }
      });
    }

    const buildPayload = () => {
      const data = new FormData(form);
      const val = (key) => String(data.get(key) || '').trim();
      const subject = `Solicitação de orçamento INSTEC — ${val('assunto')}`;
      const body = [
        'Olá, equipe INSTEC!',
        '',
        'Gostaria de solicitar uma avaliação/orçamento com os seguintes dados:',
        '',
        `Nome: ${val('nome')}`,
        `Empresa: ${val('empresa') || 'Não informado'}`,
        `E-mail: ${val('email')}`,
        `Telefone: ${val('telefone') || 'Não informado'}`,
        `Tipo de serviço: ${val('assunto')}`,
        '',
        'Descrição:',
        val('mensagem'),
        '',
        'Mensagem preparada pelo site instec.eng.br.'
      ].join('\n');
      return { subject, body };
    };

    const feedback = $('.form-feedback', form);

    const setFeedback = (msg) => {
      if (!feedback) return;
      feedback.hidden = false;
      feedback.textContent = msg;
    };

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const { subject, body } = buildPayload();
      const mailto = `mailto:obras@instec.eng.br?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      setFeedback('Seu aplicativo de e-mail deverá abrir com a mensagem pronta para obras@instec.eng.br. Confira os dados e clique em Enviar.');
      window.location.href = mailto;
    });

    const waBtn = $('#btn-send-whatsapp', form);
    if (waBtn) {
      waBtn.addEventListener('click', () => {
        if (!form.reportValidity()) return;
        const { body } = buildPayload();
        const url = `https://wa.me/5551981420071?text=${encodeURIComponent(body)}`;
        setFeedback('Abrindo o WhatsApp com os dados do seu orçamento preenchidos para envio rápido.');
        window.open(url, '_blank', 'noopener,noreferrer');
      });
    }

    const copyMsgBtn = $('#btn-copy-message', form);
    if (copyMsgBtn) {
      copyMsgBtn.addEventListener('click', async () => {
        if (!form.reportValidity()) return;
        const { subject, body } = buildPayload();
        const fullText = `Para: obras@instec.eng.br\nAssunto: ${subject}\n\n${body}`;
        try {
          await navigator.clipboard.writeText(fullText);
        } catch {
          const tmp = document.createElement('textarea');
          tmp.value = fullText;
          document.body.appendChild(tmp);
          tmp.select();
          document.execCommand('copy');
          tmp.remove();
        }
        setFeedback('Mensagem copiada! Basta colar no seu webmail (Gmail, Outlook, etc.) e enviar para obras@instec.eng.br.');
        showToast('Mensagem copiada para a área de transferência!');
      });
    }
  }

  // =========================================================================
  // Dynamic Year
  // =========================================================================
  $$('[data-current-year]').forEach((el) => {
    el.textContent = String(new Date().getFullYear());
  });
})();
