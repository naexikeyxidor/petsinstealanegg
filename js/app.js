(() => {
  const data = window.STEAL_AN_EGG_DATA || { passes: [], items: [] };
  const GAME_PASSES = data.passes;
  const STORE_ITEMS = data.items;
  const TOTAL_ITEMS = GAME_PASSES.length + STORE_ITEMS.length;
  const USERNAME_PATTERN = /^[A-Za-z0-9_]{1,20}$/;
  const RING_RADIUS = 46;
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

  const PRIVATE_SERVERS = [
    { id: '2e9a-4f2b', occupancy: 1, maxPlayers: 1 },
    { id: '7eed-4a9d', occupancy: 1, maxPlayers: 1 },
  ];

  const AVATAR_PRESETS = [
    { bg: '#DBEAFE', skin: '#FACC15', shirt: '#1E293B', hatColor: '#16A34A', hatStyle: 'cap' },
    { bg: '#FCE7F3', skin: '#FDE047', shirt: '#2563EB', hatColor: '#DC2626', hatStyle: 'beanie' },
    { bg: '#DCFCE7', skin: '#F5D0A9', shirt: '#334155', hatColor: '#0F172A', hatStyle: 'fedora' },
    { bg: '#EDE9FE', skin: '#FACC15', shirt: '#7C3AED', hatColor: '#4F46E5', hatStyle: 'shades' },
    { bg: '#FEF3C7', skin: '#FDE68A', shirt: '#0F172A', hatColor: '#EA580C', hatStyle: 'cap' },
    { bg: '#E0F2FE', skin: '#FDBA74', shirt: '#0369A1', hatColor: '#1E293B', hatStyle: 'fedora' },
  ];

  const state = {
    activeTab: 'store',
    slideIndex: 0,
    isCarouselPaused: false,
    favorited: false,
    vote: null,
    searchQuery: '',
    highlightedId: null,
    selectedItem: null,
    isRandomPick: false,
    modalStep: 'input',
    username: '',
    errorMsg: null,
    profile: null,
    progress: 0,
    previewFinished: false,
    abortController: null,
    preparingTimer: null,
    progressFrameId: null,
    toastTimer: null,
    highlightTimer: null,
    previousBodyOverflow: '',
  };

  const els = {
    carousel: document.getElementById('hero-carousel'),
    carouselTrack: document.getElementById('carousel-track'),
    carouselPrev: document.getElementById('carousel-prev'),
    carouselNext: document.getElementById('carousel-next'),
    playBtn: document.getElementById('play-random-btn'),
    favoriteBtn: document.getElementById('favorite-btn'),
    favoriteIcon: document.getElementById('favorite-icon'),
    favoriteLabel: document.getElementById('favorite-label'),
    voteUpBtn: document.getElementById('vote-up-btn'),
    voteUpIcon: document.getElementById('vote-up-icon'),
    voteDownBtn: document.getElementById('vote-down-btn'),
    voteDownIcon: document.getElementById('vote-down-icon'),
    ratingBar: document.getElementById('rating-bar'),
    tabButtons: Array.from(document.querySelectorAll('[data-tab]')),
    panelStore: document.getElementById('tab-panel-store'),
    panelAbout: document.getElementById('tab-panel-about'),
    panelServers: document.getElementById('tab-panel-servers'),
    passesHeading: document.getElementById('passes-heading'),
    filterCount: document.getElementById('filter-count'),
    searchInput: document.getElementById('search-input'),
    passesGrid: document.getElementById('passes-grid'),
    petsSection: document.getElementById('pets-section'),
    petsGrid: document.getElementById('pets-grid'),
    emptySearchState: document.getElementById('empty-search-state'),
    emptySearchText: document.getElementById('empty-search-text'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    serversGrid: document.getElementById('servers-grid'),
    claimModal: document.getElementById('claim-modal'),
    claimModalPanel: document.getElementById('claim-modal-panel'),
    claimModalBody: document.getElementById('claim-modal-body'),
    toastBanner: document.getElementById('toast-banner'),
  };

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message) {
    if (!els.toastBanner) return;
    window.clearTimeout(state.toastTimer);
    els.toastBanner.textContent = message;
    els.toastBanner.classList.remove('hidden');
    state.toastTimer = window.setTimeout(() => {
      els.toastBanner.classList.add('hidden');
    }, 3000);
  }

  function setActiveTab(tab) {
    state.activeTab = tab;
    els.tabButtons.forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.setAttribute('aria-selected', String(active));
      btn.classList.toggle('is-active', active);
    });
    els.panelStore.classList.toggle('hidden', tab !== 'store');
    els.panelAbout.classList.toggle('hidden', tab !== 'about');
    els.panelServers.classList.toggle('hidden', tab !== 'servers');
  }

  function openStoreAndScroll() {
    setActiveTab('store');
    window.setTimeout(() => {
      els.passesHeading?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  function renderRatingBar() {
    const ratioPercent = state.vote === 'down' ? 86 : state.vote === 'up' ? 93 : 91;
    els.ratingBar.setAttribute('aria-label', `${ratioPercent}% positive rating`);
    const fills = els.ratingBar.querySelectorAll('.rating-fill');
    fills.forEach((fill, idx) => {
      const segStart = idx * 20;
      const segFill = Math.max(0, Math.min(100, ((ratioPercent - segStart) / 20) * 100));
      fill.style.width = `${segFill}%`;
    });
  }

  function updateSlide(nextIndex) {
    const totalSlides = 4;
    state.slideIndex = ((nextIndex % totalSlides) + totalSlides) % totalSlides;
    els.carouselTrack.style.transform = `translateX(-${state.slideIndex * 100}%)`;
  }

  function createCardElement(item, options) {
    const article = document.createElement('article');
    article.dataset.itemId = String(item.id);
    article.className = 'item-card';
    if (options.isHighlighted) article.classList.add('is-highlighted');
    if (options.isCenteredLast) article.classList.add('is-centered-last');

    const thumbBtn = document.createElement('button');
    thumbBtn.type = 'button';
    thumbBtn.className = 'item-thumb-btn';
    thumbBtn.setAttribute('aria-label', `Inspect ${item.name}`);

    const img = document.createElement('img');
    img.src = item.image;
    img.alt = item.name;
    img.width = 200;
    img.height = 200;
    img.loading = options.priority ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.className = 'item-thumb-img';
    thumbBtn.appendChild(img);

    const title = document.createElement('h3');
    title.className = 'item-name';
    title.title = item.name;
    title.textContent = item.name;

    const priceRow = document.createElement('div');
    priceRow.className = 'item-price-row tabular';
    const coin = document.createElement('img');
    coin.src = 'assets/robux.webp';
    coin.alt = '';
    coin.width = 16;
    coin.height = 16;
    coin.decoding = 'async';
    coin.setAttribute('aria-hidden', 'true');
    coin.className = 'robux-coin';
    const priceSpan = document.createElement('span');
    priceSpan.textContent = item.priceText ?? 'Get';
    priceRow.append(coin, priceSpan);

    const claimBtn = document.createElement('button');
    claimBtn.type = 'button';
    claimBtn.className = 'claim-btn';
    claimBtn.textContent = item.buttonLabel ?? 'Claim';

    const handleSelect = () => openModalForItem(item, false);
    thumbBtn.addEventListener('click', handleSelect);
    claimBtn.addEventListener('click', handleSelect);

    article.append(thumbBtn, title, priceRow, claimBtn);
    return article;
  }

  function renderStoreGrids() {
    const query = state.searchQuery.trim().toLowerCase();
    const isFiltering = query.length > 0;

    const filteredPasses = isFiltering
      ? GAME_PASSES.filter((item) => item.name.toLowerCase().includes(query))
      : GAME_PASSES;
    const filteredPets = isFiltering
      ? STORE_ITEMS.filter((item) => item.name.toLowerCase().includes(query))
      : STORE_ITEMS;

    const totalMatches = filteredPasses.length + filteredPets.length;

    if (isFiltering) {
      els.filterCount.textContent = `${totalMatches} of ${TOTAL_ITEMS} items`;
      els.filterCount.classList.remove('hidden');
    } else {
      els.filterCount.classList.add('hidden');
    }

    els.passesGrid.innerHTML = '';
    els.passesGrid.classList.toggle('hidden', filteredPasses.length === 0);
    filteredPasses.forEach((pass) => {
      els.passesGrid.appendChild(
        createCardElement(pass, {
          priority: true,
          isHighlighted: state.highlightedId === pass.id,
          isCenteredLast: false,
        })
      );
    });

    els.petsGrid.innerHTML = '';
    els.petsSection.classList.toggle('hidden', filteredPets.length === 0);
    els.petsSection.classList.toggle('no-top-margin', filteredPasses.length === 0);
    filteredPets.forEach((item, idx) => {
      els.petsGrid.appendChild(
        createCardElement(item, {
          priority: idx < 10,
          isHighlighted: state.highlightedId === item.id,
          isCenteredLast: !isFiltering && idx === filteredPets.length - 1,
        })
      );
    });

    if (totalMatches === 0) {
      els.emptySearchText.innerHTML = `No passes or pets matched &ldquo;${escapeHtml(state.searchQuery)}&rdquo;.`;
      els.emptySearchState.classList.remove('hidden');
    } else {
      els.emptySearchState.classList.add('hidden');
    }
  }

  function buildServerAvatarSvg(preset) {
    let eyesSvg = `
      <g fill="#191B1D">
        <circle cx="27" cy="26" r="1.8" />
        <circle cx="37" cy="26" r="1.8" />
      </g>
    `;
    if (preset.hatStyle === 'shades') {
      eyesSvg = `
        <g>
          <rect x="22" y="23" width="9" height="6" rx="2" fill="#312E81" stroke="#111827" stroke-width="1.2" />
          <rect x="33" y="23" width="9" height="6" rx="2" fill="#312E81" stroke="#111827" stroke-width="1.2" />
          <line x1="31" y1="25" x2="33" y2="25" stroke="#111827" stroke-width="1.5" />
        </g>
      `;
    }

    let hatSvg = '';
    if (preset.hatStyle === 'cap') {
      hatSvg = `
        <g>
          <path d="M19 19 C19 11 45 11 45 19 Z" fill="${preset.hatColor}" />
          <rect x="18" y="18" width="30" height="3.5" rx="1.5" fill="${preset.hatColor}" />
        </g>
      `;
    } else if (preset.hatStyle === 'beanie') {
      hatSvg = `
        <g>
          <path d="M20 19 C20 10 44 10 44 19 Z" fill="${preset.hatColor}" />
          <rect x="19" y="17" width="26" height="4" rx="2" fill="#1F2937" opacity="0.25" />
        </g>
      `;
    } else if (preset.hatStyle === 'fedora') {
      hatSvg = `
        <g>
          <rect x="22" y="11" width="20" height="8" rx="2" fill="${preset.hatColor}" />
          <rect x="15" y="18" width="34" height="3" rx="1.5" fill="${preset.hatColor}" />
        </g>
      `;
    }

    return `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" fill="${preset.bg}" />
        <path d="M12 64 C12 48 20 44 32 44 C44 44 52 48 52 64 Z" fill="${preset.shirt}" />
        <rect x="27" y="38" width="10" height="8" rx="2" fill="${preset.skin}" />
        <rect x="20" y="16" width="24" height="24" rx="6" fill="${preset.skin}" />
        ${eyesSvg}
        <path d="M26 32 Q32 36.5 38 32" fill="none" stroke="#191B1D" stroke-width="2" stroke-linecap="round" />
        ${hatSvg}
      </svg>
    `;
  }

  function renderServers() {
    const shuffled = [...AVATAR_PRESETS];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    els.serversGrid.innerHTML = '';
    PRIVATE_SERVERS.forEach((server, idx) => {
      const card = document.createElement('div');
      card.className = 'server-card';
      card.innerHTML = `
        <div>
          <div class="server-avatar">${buildServerAvatarSvg(shuffled[idx % shuffled.length])}</div>
          <p class="server-occupancy tabular">${server.occupancy} of ${server.maxPlayers} people max</p>
          <div class="server-bar-track" aria-hidden="true">
            <div class="server-bar-fill"></div>
          </div>
        </div>
        <div class="server-card-footer">
          <button type="button" disabled aria-disabled="true" class="server-full-btn">Full</button>
          <p class="server-id tabular">ID: ${escapeHtml(server.id)}</p>
        </div>
      `;
      els.serversGrid.appendChild(card);
    });
  }

  function clearAsyncTimers() {
    if (state.abortController) {
      state.abortController.abort();
      state.abortController = null;
    }
    if (state.preparingTimer) {
      window.clearTimeout(state.preparingTimer);
      state.preparingTimer = null;
    }
    if (state.progressFrameId) {
      window.cancelAnimationFrame(state.progressFrameId);
      state.progressFrameId = null;
    }
  }

  function closeModal() {
    if (!state.selectedItem) return;
    clearAsyncTimers();
    state.selectedItem = null;
    state.isRandomPick = false;
    els.claimModal.classList.add('hidden');
    document.body.style.overflow = state.previousBodyOverflow;
  }

  function openModalForItem(item, isRandom) {
    clearAsyncTimers();
    if (!state.selectedItem) {
      state.previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    state.selectedItem = item;
    state.isRandomPick = Boolean(isRandom);
    state.modalStep = 'input';
    state.errorMsg = null;
    state.profile = null;
    state.progress = 0;

    els.claimModal.classList.remove('hidden');
    renderModalBody();
  }

  function pickRandomPet() {
    const pool =
      STORE_ITEMS.length > 1 && state.selectedItem
        ? STORE_ITEMS.filter((it) => it.id !== state.selectedItem.id)
        : STORE_ITEMS;
    const randomPet = pool[Math.floor(Math.random() * pool.length)];
    showToast(`Picked random pet: ${randomPet.name}`);
    openModalForItem(randomPet, true);
  }

  async function lookupRobloxUser(rawUsername, signal) {
    const cleaned = rawUsername.trim().replace(/^@+/, '');
    if (!USERNAME_PATTERN.test(cleaned)) {
      throw new Error('Please enter a correct username');
    }

    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 10000);

    const onExternalAbort = () => controller.abort();
    signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const response = await fetch('/api/roblox/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleaned }),
        signal: controller.signal,
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          typeof payload?.message === 'string'
            ? payload.message
            : 'Please enter a correct username'
        );
      }

      if (!payload || typeof payload.id !== 'number' || typeof payload.name !== 'string') {
        throw new Error('Unexpected profile response.');
      }

      return {
        id: payload.id,
        name: payload.name,
        displayName: typeof payload.displayName === 'string' ? payload.displayName : payload.name,
        hasVerifiedBadge: Boolean(payload.hasVerifiedBadge),
        avatarUrl: typeof payload.avatarUrl === 'string' ? payload.avatarUrl : null,
      };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error(timedOut ? 'Lookup timed out. Please try again.' : 'Lookup cancelled.');
      }
      if (error instanceof Error && error.message) {
        throw error;
      }
      throw new Error('Could not connect to lookup service. Please try again.');
    } finally {
      window.clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  function renderLoaderMarkup(label) {
    const delays = ['0ms', '120ms', '240ms', '180ms', '300ms', '420ms'];
    const blocks = delays
      .map(
        (delay) =>
          `<span class="roblox-loader-block" style="animation-delay: ${delay};"></span>`
      )
      .join('');
    return `
      <div class="roblox-loader-wrap" role="status" aria-live="polite">
        <div class="roblox-loader-grid" aria-hidden="true">${blocks}</div>
        <p class="roblox-loader-text">${escapeHtml(label)}</p>
      </div>
    `;
  }

  function startProgressStep() {
    state.previewFinished = false;
    state.modalStep = 'preparing';
    renderModalBody();

    state.preparingTimer = window.setTimeout(() => {
      state.progress = 0;
      state.modalStep = 'progress';
      renderModalBody();

      const item = state.selectedItem;
      const profile = state.profile;
      if (!item || !profile) return;

      const targetProgress = 87 + Math.floor(Math.random() * 7);
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prefersReduced) {
        state.progress = targetProgress;
        state.previewFinished = true;
        renderModalBody();
        showToast(`Catalog preview ready: ${item.name}.`);
        return;
      }

      const durationMs = 8000 + Math.random() * 4000;
      const startTime = performance.now();

      const tick = (now) => {
        if (state.modalStep !== 'progress' || !state.selectedItem || !state.profile) return;
        const t = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - t, 2.2);
        const pct = t >= 1 ? targetProgress : Math.floor(eased * targetProgress);
        state.progress = pct;

        const circleEl = document.getElementById('progress-ring-circle');
        const percentEl = document.getElementById('progress-ring-text');
        if (circleEl && percentEl) {
          const offset = RING_CIRCUMFERENCE - (pct / 100) * RING_CIRCUMFERENCE;
          circleEl.setAttribute('stroke-dashoffset', String(offset));
          percentEl.textContent = `${Math.round(pct)}%`;
        }

        if (t < 1) {
          state.progressFrameId = window.requestAnimationFrame(tick);
        } else {
          state.previewFinished = true;
          renderModalBody();
          showToast(`Catalog preview ready: ${item.name}.`);
        }
      };

      state.progressFrameId = window.requestAnimationFrame(tick);
    }, 650);
  }

  function renderModalBody() {
    const item = state.selectedItem;
    if (!item) return;

    if (state.modalStep === 'input') {
      els.claimModalBody.innerHTML = `
        <form id="lookup-form" class="modal-step">
          <div class="modal-avatar-ring">
            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="modal-item-img" />
          </div>
          <p class="modal-question">Would you like to Get &ldquo;${escapeHtml(item.name)}&rdquo;?</p>
          <input
            id="username-input"
            type="text"
            value="${escapeHtml(state.username)}"
            placeholder="Enter username"
            aria-label="Enter username"
            autocomplete="off"
            class="modal-input"
          />
          ${
            state.errorMsg
              ? `<p role="alert" class="modal-error">${escapeHtml(state.errorMsg)}</p>`
              : ''
          }
          <div class="modal-btn-row">
            <button type="button" id="modal-cancel-btn" class="modal-btn-secondary">Cancel</button>
            <button type="submit" class="modal-btn-primary">
              <img src="assets/robux.webp" alt="" aria-hidden="true" class="robux-coin-md" />
              <span>Get</span>
            </button>
          </div>
          ${
            state.isRandomPick
              ? `<button type="button" id="pick-another-btn" class="modal-text-link">Pick another random pet</button>`
              : ''
          }
          <p class="modal-disclaimer">Unofficial Roblox public profile viewer &middot; No password required</p>
        </form>
      `;

      const form = document.getElementById('lookup-form');
      const usernameInput = document.getElementById('username-input');
      const cancelBtn = document.getElementById('modal-cancel-btn');
      const pickAnotherBtn = document.getElementById('pick-another-btn');

      usernameInput.addEventListener('input', (e) => {
        state.username = e.target.value;
        if (state.errorMsg) {
          state.errorMsg = null;
          const existingErr = form.querySelector('.modal-error');
          if (existingErr) existingErr.remove();
        }
      });

      window.setTimeout(() => usernameInput.focus(), 40);

      cancelBtn.addEventListener('click', closeModal);
      pickAnotherBtn?.addEventListener('click', pickRandomPet);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const cleaned = state.username.trim().replace(/^@+/, '');
        if (!cleaned) {
          state.errorMsg = 'Please enter a correct username';
          renderModalBody();
          return;
        }

        clearAsyncTimers();
        const controller = new AbortController();
        state.abortController = controller;
        state.errorMsg = null;
        state.modalStep = 'loading';
        renderModalBody();

        const startedAt = Date.now();
        try {
          const result = await lookupRobloxUser(cleaned, controller.signal);
          if (controller.signal.aborted) return;

          const elapsed = Date.now() - startedAt;
          if (elapsed < 450) {
            await new Promise((r) => window.setTimeout(r, 450 - elapsed));
          }
          if (controller.signal.aborted) return;

          state.profile = result;
          state.modalStep = 'profile';
          renderModalBody();
        } catch (err) {
          if (controller.signal.aborted) return;
          const elapsed = Date.now() - startedAt;
          if (elapsed < 350) {
            await new Promise((r) => window.setTimeout(r, 350 - elapsed));
          }
          if (controller.signal.aborted) return;

          state.errorMsg = err instanceof Error ? err.message : 'Please enter a correct username';
          state.modalStep = 'input';
          renderModalBody();
        }
      });
      return;
    }

    if (state.modalStep === 'loading') {
      const cleanHandle = state.username.trim().replace(/^@+/, '');
      els.claimModalBody.innerHTML = renderLoaderMarkup(`Searching for @${cleanHandle}`);
      return;
    }

    if (state.modalStep === 'profile' && state.profile) {
      const p = state.profile;
      const avatarMarkup = p.avatarUrl
        ? `<img src="${escapeHtml(p.avatarUrl)}" alt="${escapeHtml(p.name)} avatar headshot" referrerpolicy="no-referrer" class="modal-user-img" />`
        : '';

      els.claimModalBody.innerHTML = `
        <div class="modal-step">
          <div class="modal-avatar-ring">${avatarMarkup}</div>
          <p class="profile-handle">
            <span>@${escapeHtml(p.name)}</span>
            ${
              p.hasVerifiedBadge
                ? `<span class="verified-badge" title="Verified Roblox account">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="12" height="12" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>`
                : ''
            }
          </p>
          <div class="profile-sub tabular">
            ${
              p.displayName !== p.name
                ? `<span>${escapeHtml(p.displayName)}</span><span aria-hidden="true"> &middot; </span>`
                : ''
            }
            <span>ID: ${escapeHtml(p.id)}</span>
          </div>
          <button type="button" id="get-item-now-btn" class="modal-btn-primary modal-btn-wide">
            Get item now
          </button>
          <div class="modal-sublinks">
            <button type="button" id="search-another-btn" class="modal-text-link">Search another username</button>
            <span class="modal-dot-sep" aria-hidden="true">&middot;</span>
            <button type="button" id="profile-cancel-btn" class="modal-sublink-plain">Cancel</button>
          </div>
        </div>
      `;

      document.getElementById('get-item-now-btn').addEventListener('click', startProgressStep);
      document.getElementById('search-another-btn').addEventListener('click', () => {
        clearAsyncTimers();
        state.profile = null;
        state.errorMsg = null;
        state.progress = 0;
        state.modalStep = 'input';
        renderModalBody();
      });
      document.getElementById('profile-cancel-btn').addEventListener('click', closeModal);
      return;
    }

    if (state.modalStep === 'preparing' && state.profile) {
      els.claimModalBody.innerHTML = renderLoaderMarkup(
        `Preparing preview for @${state.profile.name}`
      );
      return;
    }

    if (state.modalStep === 'progress' && state.profile) {
      const p = state.profile;
      const isComplete = state.previewFinished;
      const offset = RING_CIRCUMFERENCE - (state.progress / 100) * RING_CIRCUMFERENCE;
      const displayPercent = Math.round(state.progress);

      els.claimModalBody.innerHTML = `
        <div class="modal-step">
          ${isComplete ? `<div class="success-banner">ITEM READY-UNLOCK BELOW!</div>` : ''}
          <div class="progress-avatar-box ${isComplete ? 'has-banner' : ''}">
            <div class="progress-avatar-inner">
              ${
                p.avatarUrl
                  ? `<img src="${escapeHtml(p.avatarUrl)}" alt="${escapeHtml(p.name)} avatar" referrerpolicy="no-referrer" class="modal-user-img" />`
                  : ''
              }
            </div>
            <div class="progress-item-badge">
              <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" />
            </div>
          </div>
          <p class="progress-handle">@${escapeHtml(p.name)}</p>
          <p class="progress-status">
            ${
              isComplete
                ? `&ldquo;${escapeHtml(item.name)}&rdquo; is ready to view in the catalog`
                : `Loading catalog preview of &ldquo;${escapeHtml(item.name)}&rdquo;...`
            }
          </p>
          <div class="ring-wrap">
            <svg class="ring-svg" viewBox="0 0 112 112" aria-hidden="true">
              <circle cx="56" cy="56" r="${RING_RADIUS}" fill="none" stroke="#4B4E52" stroke-width="7" />
              <circle
                id="progress-ring-circle"
                cx="56"
                cy="56"
                r="${RING_RADIUS}"
                fill="none"
                stroke="#22C55E"
                stroke-width="7"
                stroke-linecap="round"
                stroke-dasharray="${RING_CIRCUMFERENCE}"
                stroke-dashoffset="${offset}"
              />
            </svg>
            <span id="progress-ring-text" class="ring-percent tabular">${displayPercent}%</span>
          </div>
          ${
            isComplete
              ? `<a
                  id="look-at-item-link"
                  href="https://apptrck.org/cl/i/l7vwej"
                  class="look-item-link"
                >
                  <span>UNLOCK <span class="look-item-name">${escapeHtml(item.name)}</span> Now!</span>
                </a>`
              : ''
          }
          <p class="modal-disclaimer">Please unlock to receive item &middot; Steal An Egg</p>
        </div>
      `;

   /*   const lookLink = document.getElementById('look-at-item-link');
      lookLink?.addEventListener('click', (event) => {
        event.preventDefault();
        const targetId = item.id;
        closeModal();
        setActiveTab('store');
        state.searchQuery = '';
        els.searchInput.value = '';
        state.highlightedId = targetId;
        renderStoreGrids();
        window.clearTimeout(state.highlightTimer);
        state.highlightTimer = window.setTimeout(() => {
          state.highlightedId = null;
          renderStoreGrids();
        }, 2400);
        window.setTimeout(() => {
          const cardEl = document.querySelector(`[data-item-id="${targetId}"]`);
          cardEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 80);
      });
     END OF NOT EXECUTE.. COMMENT */
    }
  }

  function init() {
    renderRatingBar();
    renderStoreGrids();
    renderServers();

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dest = btn.dataset.nav;
        if (dest === 'marketplace') openStoreAndScroll();
        if (dest === 'charts') setActiveTab('about');
        if (dest === 'create') setActiveTab('servers');
      });
    });

    document.querySelectorAll('[data-open-store]').forEach((btn) => {
      btn.addEventListener('click', openStoreAndScroll);
    });

    document.querySelectorAll('[data-footer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        showToast(`${btn.dataset.footer} — Steal An Egg Store catalog.`);
      });
    });

    els.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
    });

    els.carouselPrev.addEventListener('click', () => updateSlide(state.slideIndex - 1));
    els.carouselNext.addEventListener('click', () => updateSlide(state.slideIndex + 1));
    els.carousel.addEventListener('mouseenter', () => { state.isCarouselPaused = true; });
    els.carousel.addEventListener('mouseleave', () => { state.isCarouselPaused = false; });
    els.carousel.addEventListener('focusin', () => { state.isCarouselPaused = true; });
    els.carousel.addEventListener('focusout', () => { state.isCarouselPaused = false; });
    els.carousel.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') updateSlide(state.slideIndex - 1);
      if (e.key === 'ArrowRight') updateSlide(state.slideIndex + 1);
    });

    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.setInterval(() => {
        if (!state.isCarouselPaused) updateSlide(state.slideIndex + 1);
      }, 4500);
    }

    els.playBtn.addEventListener('click', pickRandomPet);

    els.favoriteBtn.addEventListener('click', () => {
      state.favorited = !state.favorited;
      els.favoriteBtn.setAttribute('aria-pressed', String(state.favorited));
      els.favoriteIcon.classList.toggle('is-favorited', state.favorited);
      els.favoriteLabel.textContent = state.favorited ? 'Favorited' : 'Favorite';
      showToast(state.favorited ? 'Added Steal An Egg to Favorites.' : 'Removed from Favorites.');
    });

    els.voteUpBtn.addEventListener('click', () => {
      state.vote = state.vote === 'up' ? null : 'up';
      els.voteUpBtn.setAttribute('aria-pressed', String(state.vote === 'up'));
      els.voteDownBtn.setAttribute('aria-pressed', 'false');
      els.voteUpIcon.classList.toggle('is-voted', state.vote === 'up');
      els.voteDownIcon.classList.remove('is-voted');
      renderRatingBar();
    });

    els.voteDownBtn.addEventListener('click', () => {
      state.vote = state.vote === 'down' ? null : 'down';
      els.voteDownBtn.setAttribute('aria-pressed', String(state.vote === 'down'));
      els.voteUpBtn.setAttribute('aria-pressed', 'false');
      els.voteDownIcon.classList.toggle('is-voted', state.vote === 'down');
      els.voteUpIcon.classList.remove('is-voted');
      renderRatingBar();
    });

    els.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderStoreGrids();
    });

    els.clearSearchBtn.addEventListener('click', () => {
      state.searchQuery = '';
      els.searchInput.value = '';
      renderStoreGrids();
    });

    els.claimModal.addEventListener('click', (e) => {
      if (e.target === els.claimModal) closeModal();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.selectedItem) closeModal();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
