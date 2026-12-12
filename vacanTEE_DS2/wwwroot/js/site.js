(() => {
    'use strict';

    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function timeInputToMins(hhmm) {
        if (!hhmm || typeof hhmm !== 'string' || !hhmm.includes(':')) return 480;
        const [hStr, mStr] = hhmm.split(':');
        const h = parseInt(hStr, 10);
        const m = parseInt(mStr, 10);
        if (Number.isNaN(h) || Number.isNaN(m)) return 480;
        return Math.max(420, Math.min(1080, h * 60 + m));
    }

    function minsToTimeInput(mins) {
        const clamped = Math.max(0, Math.min(1439, mins));
        const h = Math.floor(clamped / 60);
        const m = clamped % 60;
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }

    const overlayTimers = new WeakMap();

    function openAnimatedOverlay(el) {
        if (!el) return;
        const prev = overlayTimers.get(el);
        if (prev) window.clearTimeout(prev);

        el.classList.remove('hidden', 'is-leaving');
        void el.offsetWidth;
        window.requestAnimationFrame(() => {
            el.classList.add('is-open');
            refreshAllSegmentSliders();
        });
    }

    function closeAnimatedOverlay(el, durationMs = 260) {
        if (!el || el.classList.contains('hidden')) return;
        const prev = overlayTimers.get(el);
        if (prev) window.clearTimeout(prev);

        el.classList.remove('is-open');
        el.classList.add('is-leaving');

        const tid = window.setTimeout(() => {
            el.classList.add('hidden');
            el.classList.remove('is-leaving');
        }, durationMs);
        overlayTimers.set(el, tid);
    }

    function setCollapsiblePanel(panel, show) {
        if (!panel) return;
        panel.classList.add('smooth-collapse-panel');
        if (show) {
            panel.classList.remove('hidden');
            panel.classList.add('is-collapsed');
            panel.style.maxHeight = '0px';
            void panel.offsetHeight;
            const targetH = Math.max(panel.scrollHeight + 24, 320);
            panel.classList.remove('is-collapsed');
            panel.style.maxHeight = `${targetH}px`;
            window.setTimeout(() => {
                if (!panel.classList.contains('is-collapsed')) {
                    panel.style.maxHeight = 'none';
                }
            }, 340);
        } else {
            const currentH = panel.scrollHeight;
            panel.style.maxHeight = `${currentH}px`;
            void panel.offsetHeight;
            panel.classList.add('is-collapsed');
            panel.style.maxHeight = '0px';
            window.setTimeout(() => {
                if (panel.classList.contains('is-collapsed')) {
                    panel.classList.add('hidden');
                }
            }, 340);
        }
    }

    function positionSegmentSlider(container) {
        if (!container) return;
        const slider = container.querySelector(':scope > .segment-slider');
        const activeBtn = container.querySelector('.is-active');
        if (!slider || !activeBtn || container.offsetParent === null) return;
        const x = activeBtn.offsetLeft;
        const w = activeBtn.offsetWidth;
        if (w <= 0) return;
        slider.style.width = `${w}px`;
        slider.style.transform = `translateX(${x}px)`;
    }

    function refreshAllSegmentSliders() {
        document
            .querySelectorAll('.segmented-control, .auth-role-tabs, .ticket-type-toggle, .filter-pill-group')
            .forEach((container) => {
                container.classList.add('has-segment-slider');
                if (!container.querySelector(':scope > .segment-slider')) {
                    const slider = document.createElement('span');
                    slider.className = 'segment-slider';
                    slider.setAttribute('aria-hidden', 'true');
                    container.prepend(slider);
                }
                positionSegmentSlider(container);
            });
    }

    /* =========================================================================
       1. AUTH VIEW & PRIVACY MODAL
       ========================================================================= */
    function initAuthAndPrivacy() {
        const heroPanel = document.querySelector('[data-auth-hero]');
        const roleInput = document.getElementById('auth-role-input');
        const doctorSelect = document.getElementById('admin-doctor-select');
        const doctorGroup = document.getElementById('admin-doctor-group');
        const emailInput = document.getElementById('login-email');
        const submitBtn = document.getElementById('auth-submit-btn');
        const infoBanner = document.getElementById('auth-info-banner');
        const infoText = document.getElementById('auth-info-text');

        function applyRoleUI(role) {
            const isAdmin = role === 'Admin';
            if (roleInput) roleInput.value = role;

            document.querySelectorAll('[data-switch-role]').forEach((tab) => {
                tab.classList.toggle('is-active', tab.getAttribute('data-switch-role') === role);
            });

            if (heroPanel) {
                heroPanel.classList.toggle('is-admin-theme', isAdmin);
                heroPanel.classList.toggle('is-patient-theme', !isAdmin);
            }

            document.querySelectorAll('[data-role-patient]').forEach((el) => {
                el.classList.toggle('hidden', isAdmin);
            });
            document.querySelectorAll('[data-role-admin]').forEach((el) => {
                el.classList.toggle('hidden', !isAdmin);
            });

            if (doctorGroup) {
                doctorGroup.classList.toggle('hidden', !isAdmin);
            }

            if (emailInput) {
                emailInput.placeholder = isAdmin ? 'admin@gmail.com' : 'you@example.com';
            }

            if (submitBtn) {
                const selectedDoc = doctorSelect ? doctorSelect.value : 'Adriel Pajaron';
                submitBtn.textContent = isAdmin ? `Log in as Dr. ${selectedDoc}` : 'Log in';
            }
        }

        if (roleInput) {
            applyRoleUI(roleInput.value || 'Patient');
        }

        document.querySelectorAll('[data-switch-role]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const nextRole = btn.getAttribute('data-switch-role') || 'Patient';
                applyRoleUI(nextRole);
                refreshAllSegmentSliders();
                if (infoBanner) infoBanner.classList.add('hidden');
            });
        });

        if (doctorSelect && submitBtn) {
            doctorSelect.addEventListener('change', () => {
                if (roleInput && roleInput.value === 'Admin') {
                    submitBtn.textContent = `Log in as Dr. ${doctorSelect.value}`;
                }
            });
        }

        document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const targetId = btn.getAttribute('data-toggle-password');
                const input = targetId ? document.getElementById(targetId) : null;
                if (!input) return;
                const willShow = input.type === 'password';
                input.type = willShow ? 'text' : 'password';
                const showSpan = btn.querySelector('[data-pw-show]');
                const hideSpan = btn.querySelector('[data-pw-hide]');
                if (showSpan) showSpan.classList.toggle('hidden', willShow);
                if (hideSpan) hideSpan.classList.toggle('hidden', !willShow);
            });
        });

        function showAuthInfo(message) {
            if (!infoBanner || !infoText) return;
            infoText.textContent = message;
            infoBanner.classList.remove('hidden');
        }

        document.querySelectorAll('[data-support-trigger]').forEach((btn) => {
            btn.addEventListener('click', () => {
                showAuthInfo('Clinic Support: UP-PGH Outpatient Desk · (02) 8554-8400 or support@vacantee.clinic');
            });
        });

        document.querySelectorAll('[data-forgot-password]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const isAdmin = roleInput && roleInput.value === 'Admin';
                if (isAdmin) {
                    showAuthInfo('Admin Console accounts are managed by the UP-PGH Outpatient Clinic Operations Lead.');
                    return;
                }
                const targetBase = btn.getAttribute('data-forgot-url') || '/Account/ForgotPassword';
                const currentEmail = emailInput ? emailInput.value.trim() : '';
                const query = currentEmail ? `?email=${encodeURIComponent(currentEmail)}` : '';
                window.location.href = `${targetBase}${query}`;
            });
        });

        document.querySelectorAll('[data-terms-trigger]').forEach((btn) => {
            btn.addEventListener('click', () => {
                showAuthInfo('Terms of Service: Approved appointments require a schedule change ticket for rescheduling or cancellation.');
            });
        });

        // Privacy Modal
        const privacyBackdrop = document.getElementById('privacy-modal-backdrop');
        if (privacyBackdrop) {
            const closePrivacy = () => closeAnimatedOverlay(privacyBackdrop, 260);

            document.querySelectorAll('[data-privacy-open]').forEach((btn) => {
                btn.addEventListener('click', () => openAnimatedOverlay(privacyBackdrop));
            });
            document.querySelectorAll('[data-privacy-close]').forEach((btn) => {
                btn.addEventListener('click', closePrivacy);
            });
            privacyBackdrop.addEventListener('click', (e) => {
                if (e.target === privacyBackdrop) closePrivacy();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && !privacyBackdrop.classList.contains('hidden')) {
                    closePrivacy();
                }
            });
        }
    }

    /* =========================================================================
       2. WORKSPACE SHELL (Mobile Drawer + Notification Popover)
       ========================================================================= */
    function initWorkspaceShell() {
        const sidebar = document.querySelector('[data-sidebar]');
        const mobileBackdrop = document.querySelector('[data-mobile-backdrop]');
        const mobileToggle = document.querySelector('[data-mobile-menu-toggle]');

        function setMobileMenu(open) {
            if (!sidebar || !mobileBackdrop) return;
            sidebar.classList.toggle('is-open', open);
            mobileBackdrop.classList.toggle('hidden', !open);
            if (mobileToggle) {
                const openIcon = mobileToggle.querySelector('.menu-icon-open');
                const closeIcon = mobileToggle.querySelector('.menu-icon-close');
                if (openIcon) openIcon.classList.toggle('hidden', open);
                if (closeIcon) closeIcon.classList.toggle('hidden', !open);
            }
        }

        if (mobileToggle) {
            mobileToggle.addEventListener('click', () => {
                const isOpen = sidebar ? sidebar.classList.contains('is-open') : false;
                setMobileMenu(!isOpen);
            });
        }
        if (mobileBackdrop) {
            mobileBackdrop.addEventListener('click', () => setMobileMenu(false));
        }

        // Notification popovers (mobile header + desktop top bar)
        document.querySelectorAll('[data-notif-root]').forEach((root) => {
            const toggle = root.querySelector('[data-notif-toggle]');
            const panel = root.querySelector('[data-notif-panel]');
            const closeBtn = root.querySelector('[data-notif-close]');
            if (!toggle || !panel) return;

            toggle.addEventListener('click', (e) => {
                e.stopPropagation();
                const willOpen = panel.classList.contains('hidden') || panel.classList.contains('is-leaving');
                document.querySelectorAll('[data-notif-panel]').forEach((p) => closeAnimatedOverlay(p, 210));
                document.querySelectorAll('[data-notif-toggle]').forEach((t) => t.setAttribute('aria-expanded', 'false'));
                if (willOpen) {
                    openAnimatedOverlay(panel);
                    toggle.setAttribute('aria-expanded', 'true');
                }
            });

            if (closeBtn) {
                closeBtn.addEventListener('click', () => {
                    closeAnimatedOverlay(panel, 210);
                    toggle.setAttribute('aria-expanded', 'false');
                });
            }
        });

        document.addEventListener('click', (e) => {
            document.querySelectorAll('[data-notif-root]').forEach((root) => {
                const panel = root.querySelector('[data-notif-panel]');
                const toggle = root.querySelector('[data-notif-toggle]');
                if (panel && !panel.classList.contains('hidden') && !root.contains(e.target)) {
                    closeAnimatedOverlay(panel, 210);
                    if (toggle) toggle.setAttribute('aria-expanded', 'false');
                }
            });
        });

        document.querySelectorAll('[data-dismiss-alert]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const alert = btn.closest('[data-dismissible-alert]');
                if (alert) alert.classList.add('hidden');
            });
        });
    }

    /* =========================================================================
       3. APPOINTMENTS VIEW (Ticket Composer)
       ========================================================================= */
    function initAppointmentsView() {
        const slotsScript = document.getElementById('appointments-slots-json');
        const panel = document.getElementById('ticket-composer-panel');
        if (!slotsScript || !panel) return;

        let allSlots = [];
        try {
            allSlots = JSON.parse(slotsScript.textContent || '[]');
        } catch {
            allSlots = [];
        }

        const aptIdInput = document.getElementById('ticket-apt-id');
        const requestTypeInput = document.getElementById('ticket-request-type');
        const headingEl = document.getElementById('ticket-composer-heading');
        const daySelect = document.getElementById('ticket-day-select');
        const slotSelect = document.getElementById('ticket-slot-select');
        const reasonInput = document.getElementById('ticket-reason-input');
        const closeBtn = document.getElementById('ticket-composer-close');

        let activeDeptCode = '';

        function populateSlotOptions(preferredSlotId) {
            if (!slotSelect) return;
            const dayIdx = daySelect ? parseInt(daySelect.value, 10) : 0;
            const matches = allSlots.filter(
                (s) => s.dayIndex === dayIdx && (!activeDeptCode || s.deptCode === activeDeptCode)
            );
            const fallback = matches.length > 0 ? matches : allSlots.filter((s) => s.dayIndex === dayIdx);
            const list = fallback.length > 0 ? fallback : allSlots;

            slotSelect.innerHTML = '';
            list.forEach((s) => {
                const opt = document.createElement('option');
                opt.value = s.slotId;
                opt.textContent = `${s.range} · ${s.doctorName}`;
                if (preferredSlotId && s.slotId === preferredSlotId) {
                    opt.selected = true;
                }
                slotSelect.appendChild(opt);
            });
        }

        function setTicketType(type) {
            if (requestTypeInput) requestTypeInput.value = type;
            document.querySelectorAll('[data-ticket-type]').forEach((btn) => {
                btn.classList.toggle('is-active', btn.getAttribute('data-ticket-type') === type);
            });
            document.querySelectorAll('[data-reschedule-fields]').forEach((el) => {
                el.classList.toggle('hidden', type === 'Cancel');
            });
            refreshAllSegmentSliders();
        }

        document.querySelectorAll('[data-open-ticket-composer]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const aptId = btn.getAttribute('data-apt-id') || '';
                const aptTitle = btn.getAttribute('data-apt-title') || '';
                const aptDate = btn.getAttribute('data-apt-date') || '';
                const aptTime = btn.getAttribute('data-apt-time') || '';
                const aptDept = btn.getAttribute('data-apt-dept') || '';
                const aptDay = btn.getAttribute('data-apt-day') || '0';
                const aptSlot = btn.getAttribute('data-apt-slot') || '';

                activeDeptCode = aptDept;
                if (aptIdInput) aptIdInput.value = aptId;
                if (headingEl) headingEl.textContent = `${aptTitle} — ${aptDate} · ${aptTime}`;
                if (daySelect) daySelect.value = aptDay;
                if (reasonInput) reasonInput.value = '';

                setTicketType('Reschedule');
                populateSlotOptions(aptSlot);
                setCollapsiblePanel(panel, true);
                window.setTimeout(refreshAllSegmentSliders, 50);
                panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            });
        });

        document.querySelectorAll('[data-ticket-type]').forEach((btn) => {
            btn.addEventListener('click', () => {
                setTicketType(btn.getAttribute('data-ticket-type') || 'Reschedule');
            });
        });

        if (daySelect) {
            daySelect.addEventListener('change', () => populateSlotOptions());
        }

        if (closeBtn) {
            closeBtn.addEventListener('click', () => setCollapsiblePanel(panel, false));
        }
    }

    /* =========================================================================
       4. QUEUE VIEW (DS2 Verification Suite + Live Polling)
       ========================================================================= */
    function initQueueAndAdminLive() {
        // Expandable DS2 Verification Panel
        const toggleTestsBtn = document.getElementById('toggle-ds2-tests-btn');
        const panel = document.getElementById('ds2-verification-panel');
        const cardsView = document.getElementById('ds2-tests-cards-view');
        const consoleView = document.getElementById('ds2-tests-console-view');
        const rerunBtn = document.getElementById('rerun-ds2-tests-btn');
        let consoleLoaded = false;

        async function loadConsoleReport() {
            if (!consoleView) return;
            try {
                const res = await fetch('/Home/Test');
                if (res.ok) {
                    consoleView.textContent = await res.text();
                    consoleLoaded = true;
                }
            } catch {
                consoleView.textContent = 'Unable to load /Home/Test output.';
            }
        }

        if (toggleTestsBtn && panel) {
            toggleTestsBtn.addEventListener('click', () => {
                const willShow = panel.classList.contains('hidden') || panel.classList.contains('is-collapsed');
                setCollapsiblePanel(panel, willShow);
                toggleTestsBtn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
                toggleTestsBtn.classList.toggle('is-active', willShow);
                if (willShow) window.setTimeout(refreshAllSegmentSliders, 40);
            });
        }

        document.querySelectorAll('[data-test-tab]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const mode = btn.getAttribute('data-test-tab');
                document.querySelectorAll('[data-test-tab]').forEach((b) => {
                    b.classList.toggle('is-active', b === btn);
                });
                refreshAllSegmentSliders();
                if (cardsView) cardsView.classList.toggle('hidden', mode !== 'cards');
                if (consoleView) consoleView.classList.toggle('hidden', mode !== 'console');
                if (mode === 'console' && !consoleLoaded) {
                    void loadConsoleReport();
                }
            });
        });

        if (rerunBtn) {
            rerunBtn.addEventListener('click', async () => {
                rerunBtn.disabled = true;
                try {
                    const [jsonRes] = await Promise.all([
                        fetch('/Queue/VerificationTests'),
                        loadConsoleReport(),
                    ]);
                    if (jsonRes.ok && cardsView) {
                        const data = await jsonRes.json();
                        const results = Array.isArray(data.results) ? data.results : [];
                        cardsView.innerHTML = results
                            .map((tc) => {
                                const formulaLine =
                                    tc.status === 'ERROR'
                                        ? `Guard: ${escapeHtml(tc.errorMessage)}`
                                        : `${escapeHtml(tc.fcpCalculation)} | ${escapeHtml(tc.permutationCalculation)} | ${escapeHtml(tc.combinationCalculation)}`;
                                const waitBadge =
                                    tc.engine2Status === 'SUCCESS'
                                        ? `<div class="ds2-test-wait tabular-nums">Wait W_r = ${escapeHtml(tc.totalWaitMins)} mins</div>`
                                        : '';
                                return `
                                    <div class="ds2-test-row">
                                        <div>
                                            <div class="ds2-test-title-row">
                                                <span class="ds2-pass-badge">${tc.passed ? 'PASS' : 'FAIL'}</span>
                                                <span class="ds2-test-id">${escapeHtml(tc.id)}</span>
                                                <span class="ds2-test-name">${escapeHtml(tc.name)}</span>
                                            </div>
                                            <p class="ds2-test-formula">${formulaLine}</p>
                                        </div>
                                        ${waitBadge}
                                    </div>
                                `;
                            })
                            .join('');
                    }
                } finally {
                    rerunBtn.disabled = false;
                }
            });
        }

        // Live auto-queue polling when AutoAdvanceEnabled == true
        const liveRoot = document.querySelector('[data-live-queue-root]');
        if (liveRoot && liveRoot.getAttribute('data-auto-enabled') === 'true') {
            const nowServingEl = document.getElementById('queue-now-serving');
            const totalIssuedEl = document.getElementById('queue-total-issued');
            const waitSubtextEl = document.getElementById('queue-wait-subtext');

            window.setInterval(async () => {
                try {
                    const res = await fetch('/Queue/LiveStatus');
                    if (!res.ok) return;
                    const qs = await res.json();
                    if (nowServingEl && typeof qs.nowServing === 'number') {
                        const nextVal = String(qs.nowServing);
                        if (nowServingEl.textContent !== nextVal) {
                            nowServingEl.textContent = nextVal;
                            nowServingEl.classList.remove('is-number-pop');
                            void nowServingEl.offsetWidth;
                            nowServingEl.classList.add('is-number-pop');
                        }
                    }
                    if (totalIssuedEl && typeof qs.totalIssued === 'number') {
                        const nextTotal = String(qs.totalIssued);
                        if (totalIssuedEl.textContent !== nextTotal) {
                            totalIssuedEl.textContent = nextTotal;
                            totalIssuedEl.classList.remove('is-number-pop');
                            void totalIssuedEl.offsetWidth;
                            totalIssuedEl.classList.add('is-number-pop');
                        }
                    }
                    if (waitSubtextEl && typeof qs.totalIssued === 'number' && typeof qs.nowServing === 'number') {
                        const ahead = Math.max(0, qs.totalIssued - qs.nowServing);
                        waitSubtextEl.textContent =
                            qs.totalIssued === 0
                                ? 'Queue idle — no active tickets'
                                : ahead === 0
                                    ? 'Now serving active ticket'
                                    : `${ahead} ahead · ~${ahead * 3} mins est. wait`;
                    }
                } catch {
                    // ignore transient polling failure
                }
            }, 1500);
        }

        // Admin inline ticket edit toggles
        document.querySelectorAll('[data-toggle-ticket-edit]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-toggle-ticket-edit');
                const form = id ? document.getElementById(`edit-ticket-form-${id}`) : null;
                if (!form) return;
                const willShow = form.classList.contains('hidden') || form.classList.contains('is-collapsed');
                setCollapsiblePanel(form, willShow);
            });
        });

        document.querySelectorAll('[data-cancel-ticket-edit]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-cancel-ticket-edit');
                const form = id ? document.getElementById(`edit-ticket-form-${id}`) : null;
                if (form) setCollapsiblePanel(form, false);
            });
        });

        // Admin Add Slot: auto-match attending doctor to selected department
        const adminDeptSelect = document.getElementById('admin-add-dept');
        const adminDoctorSelect = document.getElementById('admin-add-doctor');
        if (adminDeptSelect && adminDoctorSelect) {
            adminDeptSelect.addEventListener('change', () => {
                const code = adminDeptSelect.value;
                const matchingOpt = Array.from(adminDoctorSelect.options).find((o) =>
                    o.text.includes(`(${code})`)
                );
                if (matchingOpt) {
                    adminDoctorSelect.value = matchingOpt.value;
                }
            });
        }
    }

    /* =========================================================================
       5. SCHEDULE MODAL (Calls C# CombinatoricsEngine & QueueRecurrenceEngine)
       ========================================================================= */
    function initScheduleModal() {
        const dataScript = document.getElementById('schedule-modal-data');
        const backdrop = document.getElementById('schedule-modal-backdrop');
        if (!dataScript || !backdrop) return;

        let catalog;
        try {
            catalog = JSON.parse(dataScript.textContent || '{}');
        } catch {
            return;
        }

        const weekDays = catalog.weekDays || [];
        const doctors = catalog.doctors || [];
        const departments = catalog.departments || {};
        const availableSlots = catalog.availableSlots || [];

        const state = {
            selectedDayIndex: catalog.initialDayIndex || 0,
            requiredDepts: [],
            arrivalMins: 480,
            selectedDoctor: 'ALL',
            searchQuery: '',
            deptStripOpen: false, // Untoggled by default
            showProofDetails: false, // Untoggled by default
            viewMode: 'slots', // 'slots' | 'doctors' | 'optimal'
            selectedRank: 1,
            engine1: null,
            engine2: null,
            loading: false,
            optimizing: false,
            feedback: null,
        };

        // DOM references inside ScheduleModal
        const searchInput = document.getElementById('modal-search-input');
        const searchClearBtn = document.getElementById('modal-search-clear');
        const deptToggleBtn = document.getElementById('modal-dept-toggle');
        const deptToggleLabel = document.getElementById('modal-dept-toggle-label');
        const chevronDown = document.getElementById('modal-dept-chevron-down');
        const chevronUp = document.getElementById('modal-dept-chevron-up');
        const deptStrip = document.getElementById('modal-dept-strip');
        const deptPillsWrap = document.getElementById('modal-dept-pills');
        const autoOptimizeBtn = document.getElementById('modal-auto-optimize-btn');
        const autoOptimizeLabel = document.getElementById('modal-auto-optimize-label');

        const daySelect = document.getElementById('modal-day-select');
        const arrivalInput = document.getElementById('modal-arrival-input');
        const doctorSelect = document.getElementById('modal-doctor-select');
        const reorderRow = document.getElementById('modal-reorder-sequence');

        const feedbackBanner = document.getElementById('modal-feedback-banner');
        const feedbackText = document.getElementById('modal-feedback-text');
        const feedbackClose = document.getElementById('modal-feedback-close');

        const leftHeading = document.getElementById('modal-left-heading');
        const clearDoctorBadge = document.getElementById('modal-clear-doctor-badge');
        const clearDoctorName = document.getElementById('modal-clear-doctor-name');
        const leftContent = document.getElementById('modal-left-content');

        const algoTitle = document.getElementById('modal-algo-title');
        const proofToggleBtn = document.getElementById('modal-proof-toggle');
        const proofToggleLabel = document.getElementById('modal-proof-toggle-label');
        const algoBody = document.getElementById('modal-algo-body');
        const submitOptimalBtn = document.getElementById('modal-submit-optimal-btn');

        const singleSlotForm = document.getElementById('modal-single-slot-form');
        const singleSlotIdInput = document.getElementById('modal-single-slot-id');
        const singleDayIndexInput = document.getElementById('modal-single-day-index');
        const singleArrivalInput = document.getElementById('modal-single-arrival-mins');

        const itineraryForm = document.getElementById('modal-itinerary-form');
        const itineraryDayInput = document.getElementById('modal-itinerary-day-index');
        const itineraryArrivalInput = document.getElementById('modal-itinerary-arrival-mins');
        const itineraryInputsWrap = document.getElementById('modal-itinerary-inputs');

        let activeRequestCounter = 0;

        async function computeFromServer() {
            if (state.requiredDepts.length === 0) {
                state.engine1 = null;
                state.engine2 = null;
                state.loading = false;
                renderAll();
                return;
            }

            const reqId = ++activeRequestCounter;
            state.loading = true;
            renderAlgoPanel();

            try {
                const res = await fetch('/Schedule/Compute', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        requiredDepts: state.requiredDepts,
                        arrivalMins: state.arrivalMins,
                        dayIndex: state.selectedDayIndex,
                        selectedDoctor: state.selectedDoctor,
                    }),
                });
                if (reqId !== activeRequestCounter) return;
                if (!res.ok) {
                    setEngineFailure('The schedule service could not process this request. Please adjust your selection and try again.');
                    return;
                }
                const data = await res.json();
                state.engine1 = data.engine1;
                state.engine2 = data.engine2;
                state.selectedRank = 1;
            } catch {
                if (reqId === activeRequestCounter) {
                    setEngineFailure('Unable to reach the schedule service. Check your connection and try again.');
                }
            } finally {
                if (reqId === activeRequestCounter) {
                    state.loading = false;
                    renderAll();
                }
            }
        }

        function setEngineFailure(message) {
            state.engine1 = { status: 'ERROR', errorMessage: message };
            state.engine2 = null;
        }

        async function optimizeOrderFromServer() {
            if (state.requiredDepts.length < 2 || state.requiredDepts.length > 5) return;
            state.optimizing = true;
            state.feedback = null;
            renderDeptStrip();

            try {
                const res = await fetch('/Schedule/OptimizeOrder', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        requiredDepts: state.requiredDepts,
                        arrivalMins: state.arrivalMins,
                        dayIndex: state.selectedDayIndex,
                        selectedDoctor: state.selectedDoctor,
                    }),
                });
                if (!res.ok) {
                    setEngineFailure('Unable to optimize the department order for this selection.');
                    return;
                }
                const data = await res.json();
                if (Array.isArray(data.bestDepts)) {
                    state.requiredDepts = data.bestDepts;
                    state.engine1 = data.engine1;
                    state.engine2 = data.engine2;
                    state.selectedRank = 1;
                    state.viewMode = 'optimal';
                    if (data.engine2 && data.engine2.status === 'SUCCESS') {
                        state.feedback = `Evaluated ${data.testedOrdersCount} orderings — best sequence achieves ${data.engine2.totalWaitMins}m wait.`;
                    }
                }
            } catch {
                setEngineFailure('Unable to reach the schedule service. Check your connection and try again.');
            } finally {
                state.optimizing = false;
                renderAll();
            }
        }

        function submitSingleSlot(slotId, dayIndex) {
            if (!singleSlotForm || !singleSlotIdInput || !singleDayIndexInput || !singleArrivalInput) return;
            singleSlotIdInput.value = slotId;
            singleDayIndexInput.value = String(dayIndex);
            singleArrivalInput.value = String(state.arrivalMins);
            singleSlotForm.submit();
        }

        function submitItinerary(seq) {
            if (!itineraryForm || !itineraryDayInput || !itineraryInputsWrap || !seq) return;
            itineraryDayInput.value = String(state.selectedDayIndex);
            if (itineraryArrivalInput) itineraryArrivalInput.value = String(state.arrivalMins);
            itineraryInputsWrap.innerHTML = '';
            // Only slot IDs are posted; the server re-validates the itinerary and recomputes every wait time.
            (seq.steps || []).forEach((step) => {
                const idIn = document.createElement('input');
                idIn.type = 'hidden';
                idIn.name = 'slotIds';
                idIn.value = step.slotId;
                itineraryInputsWrap.appendChild(idIn);
            });
            itineraryForm.submit();
        }

        function getActiveSequence() {
            if (!state.engine2 || state.engine2.status !== 'SUCCESS') return null;
            const list = state.engine2.evaluatedSchedules || [];
            return list.find((s) => s.rank === state.selectedRank) || list[0] || null;
        }

        function renderHeaderControls() {
            document.querySelectorAll('[data-modal-view]').forEach((btn) => {
                btn.classList.toggle('is-active', btn.getAttribute('data-modal-view') === state.viewMode);
            });
            refreshAllSegmentSliders();

            if (daySelect) daySelect.value = String(state.selectedDayIndex);
            if (arrivalInput) arrivalInput.value = minsToTimeInput(state.arrivalMins);
            if (doctorSelect) doctorSelect.value = state.selectedDoctor;

            document.querySelectorAll('.quick-arrival-btn').forEach((btn) => {
                const mins = parseInt(btn.getAttribute('data-arrival-mins') || '480', 10);
                btn.classList.toggle('is-active', mins === state.arrivalMins);
            });

            if (searchClearBtn) {
                searchClearBtn.classList.toggle('hidden', !state.searchQuery.trim());
            }

            if (feedbackBanner && feedbackText) {
                if (state.feedback) {
                    feedbackText.textContent = state.feedback;
                    feedbackBanner.classList.remove('hidden');
                } else {
                    feedbackBanner.classList.add('hidden');
                }
            }

            if (clearDoctorBadge && clearDoctorName) {
                if (state.selectedDoctor !== 'ALL') {
                    clearDoctorName.textContent = `Doctor: ${state.selectedDoctor}`;
                    clearDoctorBadge.classList.remove('hidden');
                } else {
                    clearDoctorBadge.classList.add('hidden');
                }
            }

            if (leftHeading) {
                leftHeading.textContent =
                    state.viewMode === 'slots'
                        ? 'Slot Available'
                        : state.viewMode === 'doctors'
                            ? 'Available Doctors'
                            : 'Optimal Sequence (Engine 2)';
            }
        }

        function renderDeptStrip() {
            if (deptToggleBtn && deptToggleLabel && chevronDown && chevronUp && deptStrip) {
                deptToggleBtn.setAttribute('aria-expanded', state.deptStripOpen ? 'true' : 'false');
                if (state.deptStripOpen) {
                    if (deptStrip.classList.contains('hidden')) {
                        deptStrip.classList.remove('hidden');
                        deptStrip.classList.add('is-entering');
                        window.requestAnimationFrame(() => {
                            deptStrip.classList.remove('is-entering');
                            deptStrip.classList.add('is-open');
                        });
                    }
                } else {
                    deptStrip.classList.remove('is-open', 'is-entering');
                    deptStrip.classList.add('hidden');
                }
                chevronDown.classList.toggle('hidden', state.deptStripOpen);
                chevronUp.classList.toggle('hidden', !state.deptStripOpen);

                deptToggleLabel.textContent =
                    state.requiredDepts.length > 0
                        ? `Departments (${state.requiredDepts.length})`
                        : 'Departments';
            }

            if (deptPillsWrap) {
                deptPillsWrap.innerHTML = '';
                Object.values(departments).forEach((dept) => {
                    const orderIdx = state.requiredDepts.indexOf(dept.code);
                    const selected = orderIdx !== -1;

                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = `dept-pill ${selected ? 'is-selected' : ''}`;
                    btn.innerHTML = `
                        <span class="dept-pill-badge">${selected ? orderIdx + 1 : '+'}</span>
                        <span>${escapeHtml(dept.shortName)}</span>
                    `;
                    btn.addEventListener('click', () => {
                        state.feedback = null;
                        if (selected) {
                            state.requiredDepts = state.requiredDepts.filter((c) => c !== dept.code);
                        } else {
                            state.requiredDepts = [...state.requiredDepts, dept.code];
                        }
                        renderDeptStrip();
                        renderReorderRow();
                        void computeFromServer();
                    });
                    deptPillsWrap.appendChild(btn);
                });
            }

            if (autoOptimizeBtn && autoOptimizeLabel) {
                const canOptimize = state.requiredDepts.length >= 2 && state.requiredDepts.length <= 5;
                autoOptimizeBtn.classList.toggle('hidden', !canOptimize);
                autoOptimizeBtn.disabled = state.optimizing;
                autoOptimizeLabel.textContent = state.optimizing ? 'Optimizing...' : 'Auto-Optimize';
            }
        }

        function renderReorderRow() {
            if (!reorderRow) return;
            if (state.requiredDepts.length <= 1) {
                reorderRow.classList.add('hidden');
                reorderRow.innerHTML = '';
                return;
            }

            reorderRow.classList.remove('hidden');
            reorderRow.innerHTML = '';
            state.requiredDepts.forEach((code, idx) => {
                const chip = document.createElement('span');
                chip.className = 'reorder-chip';
                chip.innerHTML = `
                    <span>${idx + 1}. ${escapeHtml(code)}</span>
                    ${idx > 0 ? `<button type="button" class="reorder-arrow-btn" data-move-idx="${idx}" data-move-dir="-1" title="Move earlier">←</button>` : ''}
                    ${idx < state.requiredDepts.length - 1 ? `<button type="button" class="reorder-arrow-btn" data-move-idx="${idx}" data-move-dir="1" title="Move later">→</button>` : ''}
                `;
                reorderRow.appendChild(chip);
            });

            reorderRow.querySelectorAll('.reorder-arrow-btn').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const idx = parseInt(btn.getAttribute('data-move-idx') || '0', 10);
                    const dir = parseInt(btn.getAttribute('data-move-dir') || '0', 10);
                    const nextIdx = idx + dir;
                    if (nextIdx < 0 || nextIdx >= state.requiredDepts.length) return;
                    const copy = [...state.requiredDepts];
                    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
                    state.requiredDepts = copy;
                    renderDeptStrip();
                    renderReorderRow();
                    void computeFromServer();
                });
            });
        }

        function renderLeftColumn() {
            if (!leftContent) return;

            if (state.viewMode === 'doctors') {
                const q = state.searchQuery.trim().toLowerCase();
                const matchingDocs = doctors.filter((doc) => {
                    if (!q) return true;
                    return (
                        doc.name.toLowerCase().includes(q) ||
                        doc.deptCode.toLowerCase().includes(q) ||
                        doc.specialty.toLowerCase().includes(q)
                    );
                });

                const grid = document.createElement('div');
                grid.className = 'doctor-cards-grid';

                matchingDocs.forEach((doc) => {
                    const isPinned = state.selectedDoctor === doc.name;
                    const docSlots = availableSlots.filter(
                        (s) => s.doctorName === doc.name && s.dayIndex === state.selectedDayIndex
                    );
                    const fallbackSlots =
                        docSlots.length > 0
                            ? docSlots
                            : availableSlots.filter((s) => s.doctorName === doc.name).slice(0, 4);

                    const card = document.createElement('div');
                    card.className = 'doctor-card';
                    card.innerHTML = `
                        <div class="doctor-card-top">
                            <div>
                                <div class="doctor-card-name">Dr. ${escapeHtml(doc.name)}</div>
                                <div class="doctor-card-spec">${escapeHtml(doc.deptCode)} · ${escapeHtml(doc.specialty)}</div>
                            </div>
                            <button type="button" class="doctor-pin-btn ${isPinned ? 'is-pinned' : ''}" data-pin-doctor="${escapeHtml(doc.name)}">
                                ${isPinned ? 'Pinned' : 'Pin Doctor'}
                            </button>
                        </div>
                        <div class="doctor-slot-chips">
                            ${
                                fallbackSlots.length === 0
                                    ? '<span class="text-muted-xs">No open slots</span>'
                                    : fallbackSlots
                                          .map((s) => {
                                              const dayShort = (weekDays[s.dayIndex] || {}).short || 'Day';
                                              return `<button type="button" class="doctor-slot-chip" data-quick-book="${escapeHtml(s.slotId)}" data-quick-day="${s.dayIndex}">${escapeHtml(dayShort)} · ${escapeHtml(s.compactTimeRange)}</button>`;
                                          })
                                          .join('')
                            }
                        </div>
                    `;
                    grid.appendChild(card);
                });

                leftContent.innerHTML = '';
                leftContent.appendChild(grid);

                leftContent.querySelectorAll('[data-pin-doctor]').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        const docName = btn.getAttribute('data-pin-doctor') || 'ALL';
                        state.selectedDoctor = state.selectedDoctor === docName ? 'ALL' : docName;
                        renderHeaderControls();
                        renderLeftColumn();
                        void computeFromServer();
                    });
                });

                leftContent.querySelectorAll('[data-quick-book]').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        const slotId = btn.getAttribute('data-quick-book');
                        const dayIdx = parseInt(btn.getAttribute('data-quick-day') || '0', 10);
                        if (slotId) submitSingleSlot(slotId, dayIdx);
                    });
                });
                return;
            }

            if (state.viewMode === 'optimal') {
                const seq = getActiveSequence();
                if (!seq) {
                    leftContent.innerHTML = `
                        <div class="optimal-empty-box">
                            Select 1 or more service departments from the <strong>Departments</strong> drawer above to compute the minimum-wait optimal itinerary via Engine 1 &amp; Engine 2.
                        </div>
                    `;
                    return;
                }

                const schedules = (state.engine2 && state.engine2.evaluatedSchedules) || [];
                const rankTabsHtml = schedules
                    .slice(0, 4)
                    .map((s) => {
                        const isActive = s.rank === seq.rank;
                        return `<button type="button" class="rank-tab-btn ${isActive ? 'is-active' : ''}" data-select-rank="${s.rank}">
                            ${s.isOptimal ? 'Optimal' : `Option #${s.rank}`} (${s.totalWaitMins}m wait)
                        </button>`;
                    })
                    .join('');

                const stepsHtml = (seq.steps || [])
                    .map(
                        (st) => `
                        <div class="optimal-step-row">
                            <div style="display:flex;align-items:center;gap:0.625rem;min-width:0;">
                                <span class="optimal-step-num">${st.stepNumber}</span>
                                <div style="min-width:0;">
                                    <div class="slot-card-time">${escapeHtml(st.deptShortName)} · ${escapeHtml(st.timeRange)}</div>
                                    <div class="slot-card-meta">${escapeHtml(st.slotId)} · Dr. ${escapeHtml(st.doctorName)}</div>
                                </div>
                            </div>
                            <span class="status-pill is-blue tabular-nums">+${st.stepWaitMins}m wait</span>
                        </div>
                    `
                    )
                    .join('');

                leftContent.innerHTML = `
                    <div class="optimal-ranks-bar">${rankTabsHtml}</div>
                    <div class="optimal-steps-card">
                        ${stepsHtml}
                        <div class="text-muted-xs" style="padding-top:0.25rem;">
                            Total waiting time W_r = <strong>${seq.totalWaitMins} mins</strong> · Finishes at <strong>${escapeHtml(seq.finishLabel)}</strong>
                        </div>
                    </div>
                `;

                leftContent.querySelectorAll('[data-select-rank]').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        state.selectedRank = parseInt(btn.getAttribute('data-select-rank') || '1', 10);
                        renderLeftColumn();
                        renderAlgoPanel();
                    });
                });
                return;
            }

            // Default: 'slots' 2-column date view
            const day1Idx = state.selectedDayIndex;
            const day2Idx = (day1Idx + 1) % weekDays.length;
            const dayCols = [day1Idx, day2Idx];
            const activeSeq = getActiveSequence();
            const activeStepSlotIds = new Set((activeSeq && activeSeq.steps ? activeSeq.steps : []).map((st) => st.slotId));
            const q = state.searchQuery.trim().toLowerCase();

            const grid = document.createElement('div');
            grid.className = 'slots-two-day-grid';

            dayCols.forEach((dIdx) => {
                const dayMeta = weekDays[dIdx] || { fullDate: 'November 23, 2026' };
                let daySlots = availableSlots.filter((s) => s.dayIndex === dIdx);

                if (state.requiredDepts.length > 0) {
                    daySlots = daySlots.filter((s) => state.requiredDepts.includes(s.deptCode));
                }
                if (state.selectedDoctor !== 'ALL') {
                    daySlots = daySlots.filter((s) => s.doctorName === state.selectedDoctor);
                }
                if (q) {
                    daySlots = daySlots.filter(
                        (s) =>
                            s.deptName.toLowerCase().includes(q) ||
                            s.deptCode.toLowerCase().includes(q) ||
                            s.doctorName.toLowerCase().includes(q) ||
                            s.compactTimeRange.toLowerCase().includes(q)
                    );
                }

                const col = document.createElement('div');
                col.className = 'slot-day-col';
                col.innerHTML = `<div class="slot-day-col-title">${escapeHtml(dayMeta.fullDate)}</div>`;

                if (daySlots.length === 0) {
                    col.innerHTML += `<div class="text-muted-xs" style="padding:0.5rem 0;">No matching open slots.</div>`;
                } else {
                    daySlots.slice(0, 6).forEach((s, idx) => {
                        const isHighlighted = activeStepSlotIds.has(s.slotId);
                        const deptObj = departments[s.deptCode];
                        const deptShort = (deptObj && deptObj.shortName) || s.deptCode;

                        const btn = document.createElement('button');
                        btn.type = 'button';
                        btn.style.animationDelay = `${Math.min(idx * 35, 180)}ms`;
                        btn.className = `slot-card-btn ${isHighlighted ? 'is-highlighted' : ''}`;
                        btn.innerHTML = `
                            <div>
                                <div class="slot-card-time tabular-nums">${escapeHtml(s.compactTimeRange)}</div>
                                <div class="slot-card-meta">${escapeHtml(deptShort)} · ${escapeHtml(s.doctorName)}</div>
                            </div>
                            <span class="slot-plus-circle" aria-hidden="true">+</span>
                        `;
                        btn.addEventListener('click', () => submitSingleSlot(s.slotId, s.dayIndex));
                        col.appendChild(btn);
                    });
                }

                grid.appendChild(col);
            });

            leftContent.innerHTML = '';
            leftContent.appendChild(grid);
        }

        function renderAlgoPanel() {
            const dayInfo = weekDays[state.selectedDayIndex] || { short: 'Mon', day: 23 };
            if (algoTitle) {
                algoTitle.textContent = `ALGORITHM INFO · ${String(dayInfo.short).toUpperCase()} ${dayInfo.day}`;
            }

            const hasDepts = state.requiredDepts.length > 0;
            if (proofToggleBtn && proofToggleLabel) {
                proofToggleBtn.classList.toggle('hidden', !hasDepts);
                proofToggleBtn.setAttribute('aria-expanded', state.showProofDetails ? 'true' : 'false');
                proofToggleLabel.textContent = state.showProofDetails ? 'Hide Proof' : 'Proof';
            }

            if (submitOptimalBtn) {
                const seq = getActiveSequence();
                if (seq) {
                    submitOptimalBtn.classList.remove('hidden');
                    submitOptimalBtn.textContent = `Schedule Optimal Itinerary (${seq.steps.length} · ${seq.totalWaitMins}m wait)`;
                    submitOptimalBtn.onclick = () => submitItinerary(seq);
                } else {
                    submitOptimalBtn.classList.add('hidden');
                    submitOptimalBtn.onclick = null;
                }
            }

            if (!algoBody) return;

            if (!hasDepts) {
                const daySlotsCount = availableSlots.filter(
                    (s) =>
                        s.dayIndex === state.selectedDayIndex &&
                        (state.selectedDoctor === 'ALL' || s.doctorName === state.selectedDoctor)
                ).length;

                algoBody.innerHTML = `
                    <p class="algo-summary-lead">
                        Slots shown on the left are ready for direct 1-click booking on <strong>${escapeHtml(dayInfo.fullDate || 'selected day')}</strong>.
                    </p>
                    <div class="algo-box">
                        <div class="algo-box-label">LIVE CLINIC AVAILABILITY</div>
                        <div class="algo-box-formula tabular-nums">${daySlotsCount} open slots · ${doctors.length} doctors</div>
                        <div class="algo-box-sub">Open Departments above to run FCP, P(n,r), C(n,r), and W_k optimization on C# Engine 1 &amp; 2.</div>
                    </div>
                `;
                return;
            }

            if (state.loading) {
                algoBody.innerHTML = `<p class="algo-summary-lead">Computing schedule combinations and recursive waits on server...</p>`;
                return;
            }

            const e1 = state.engine1;
            const e2 = state.engine2;

            if (!e1 || e1.status === 'ERROR') {
                algoBody.innerHTML = `
                    <div class="algo-error-box">
                        <span>${escapeHtml((e1 && e1.errorMessage) || 'No feasible schedule found for this date/arrival time.')}</span>
                    </div>
                `;
                return;
            }

            const activeSeq = getActiveSequence();
            const isSuccess = e2 && e2.status === 'SUCCESS' && activeSeq;
            const fmt = (value) => Number(value).toLocaleString('en-US');
            const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

            // RESULTS SECTION: every figure below is computed by C# Engine 1 / Engine 2 on the server.
            let html = `
                <div class="algo-section-title">Results</div>
                <div class="algo-box">
                    <div class="algo-box-label">01 · FCP (Fundamental Counting Principle)</div>
                    <div class="algo-box-formula tabular-nums">${escapeHtml(e1.fcpCalculation)}</div>
                </div>
                <div class="algo-box">
                    <div class="algo-box-label keep-case">02 · P(n, r) · n = ${escapeHtml(plural(e1.eligibleSlotCount, 'open slot'))}, r = ${escapeHtml(plural(e1.requiredCount, 'procedure'))}</div>
                    <div class="algo-box-formula tabular-nums">${escapeHtml(e1.permutationCalculation)}</div>
                </div>
                <div class="algo-box">
                    <div class="algo-box-label keep-case">03 · C(n, r) cross-check</div>
                    <div class="algo-box-formula tabular-nums">${escapeHtml(e1.combinationCalculation)}</div>
                    <div class="algo-box-sub">Each unordered selection can be arranged r! ways, so C(n, r) × r! = P(n, r).</div>
                </div>
                <div class="algo-box">
                    <div class="algo-box-label">04 · Valid schedules</div>
                    <div class="algo-box-formula tabular-nums">${escapeHtml(plural(e1.validCount, 'valid schedule'))} of ${escapeHtml(fmt(e1.permutationTotal))} ordered arrangements</div>
                    <div class="algo-box-sub">Valid = exact department order, first start ≥ arrival, and no overlapping intervals.</div>
                </div>
            `;

            if (isSuccess) {
                const check = activeSeq.inductionCheck || {};
                const summaryLines = String(activeSeq.inductionProofSummary || e2.inductionProofSummary || '')
                    .split(/\r?\n/)
                    .filter((line) => line.trim().length > 0);
                const traceItems = (activeSeq.recursiveTrace || [])
                    .map((line) => `<li class="tabular-nums">${escapeHtml(line)}</li>`)
                    .join('');
                const closedBadge = check.closedFormMatches ? 'Verified' : 'Mismatch';
                const zeroBadge = check.zeroDelayTheoremHolds ? 'Verified' : 'Violated';

                html += `
                    <div class="algo-box">
                        <div class="algo-box-label">05 · Optimal schedule · rank ${escapeHtml(activeSeq.rank)} of ${escapeHtml(e1.validCount)}</div>
                        <div class="algo-box-formula tabular-nums">
                            Total Wait W_r = ${escapeHtml(activeSeq.totalWaitMins)} mins · finishes ${escapeHtml(activeSeq.finishLabel)}
                        </div>
                        <div class="algo-box-sub">Ranked by lowest W_r, then earliest finish, then slot ID.</div>
                    </div>

                    <div class="algo-section-title">Explanation</div>
                    <div class="algo-box">
                        <div class="algo-box-label keep-case">06 · Recursive W_k trace</div>
                        <div class="algo-box-sub">W_1 = max(0, Start_1 − T_arrival) · W_k = W_(k−1) + max(0, Start_k − End_(k−1))</div>
                        <ol class="algo-trace-list">${traceItems}</ol>
                    </div>
                    <div class="algo-box">
                        <div class="algo-box-label">07 · Closed form · ${escapeHtml(closedBadge)}</div>
                        <div class="algo-box-formula tabular-nums">${escapeHtml(check.closedFormExplanation || '')}</div>
                    </div>
                    <div class="algo-box">
                        <div class="algo-box-label">08 · Induction · zero-delay check · ${escapeHtml(zeroBadge)}</div>
                        <div class="algo-box-formula">${escapeHtml(check.zeroDelayExplanation || '')}</div>
                        <div class="algo-box-sub">${escapeHtml(summaryLines[0] || '')}</div>
                    </div>
                `;

                if (state.showProofDetails) {
                    const si = e2.structuralInduction;
                    const traceRows = (activeSeq.steps || [])
                        .map(
                            (st) => `
                            <tr>
                                <td>Step ${escapeHtml(st.stepNumber)}</td>
                                <td>${escapeHtml(st.deptCode)} (${escapeHtml(st.timeLabel)})</td>
                                <td class="tabular-nums">+${escapeHtml(st.stepWaitMins)}m</td>
                                <td class="tabular-nums">${escapeHtml(st.cumulativeWaitMins)}m</td>
                            </tr>
                        `
                        )
                        .join('');
                    const summaryHtml = summaryLines.map((line) => `<div>${escapeHtml(line)}</div>`).join('');
                    const structuralHtml = si
                        ? `
                            <div><strong>Property:</strong> ${escapeHtml(si.property)}</div>
                            <div><strong>Basis:</strong> ${escapeHtml(si.basisStep)}</div>
                            <div><strong>Hypothesis:</strong> ${escapeHtml(si.inductiveHypothesis)}</div>
                            <div><strong>Step:</strong> ${escapeHtml(si.structuralStep)}</div>
                            <div><strong>Conclusion:</strong> ${escapeHtml(si.conclusion)}</div>
                        `
                        : '';

                    html += `
                        <div class="proof-drawer">
                            ${summaryHtml}
                            ${structuralHtml}
                            <table class="induction-table">
                                <thead>
                                    <tr><th>k</th><th>Slot</th><th>w_k</th><th>W_k</th></tr>
                                </thead>
                                <tbody>${traceRows}</tbody>
                            </table>
                        </div>
                    `;
                }
            } else {
                html += `
                    <div class="algo-error-box">
                        <span>${escapeHtml((e2 && e2.errorMessage) || 'No valid schedule exists for this date, arrival time, and department order.')}</span>
                    </div>
                `;
            }

            algoBody.innerHTML = html;
        }

        function renderAll() {
            renderHeaderControls();
            renderDeptStrip();
            renderReorderRow();
            renderLeftColumn();
            renderAlgoPanel();
        }

        function openModal(initialDayIdx) {
            state.selectedDayIndex = Number.isInteger(initialDayIdx) ? initialDayIdx : 0;
            state.requiredDepts = [];
            state.arrivalMins = 480;
            state.selectedDoctor = 'ALL';
            state.searchQuery = '';
            state.deptStripOpen = false;
            state.showProofDetails = false;
            state.viewMode = 'slots';
            state.selectedRank = 1;
            state.engine1 = null;
            state.engine2 = null;
            state.feedback = null;
            if (searchInput) searchInput.value = '';
            openAnimatedOverlay(backdrop);
            renderAll();
        }

        function closeModal() {
            closeAnimatedOverlay(backdrop, 280);
        }

        // Bind global triggers to open ScheduleModal
        document.querySelectorAll('[data-open-schedule-modal]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const rawDay = btn.getAttribute('data-open-schedule-modal');
                const dayIdx = rawDay ? parseInt(rawDay, 10) : 0;
                openModal(Number.isNaN(dayIdx) ? 0 : dayIdx);
            });
        });

        document.querySelectorAll('[data-close-schedule-modal]').forEach((btn) => {
            btn.addEventListener('click', closeModal);
        });

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) closeModal();
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) {
                closeModal();
            }
        });

        document.querySelectorAll('[data-modal-view]').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.viewMode = btn.getAttribute('data-modal-view') || 'slots';
                renderAll();
            });
        });

        if (searchInput) {
            searchInput.addEventListener('input', () => {
                state.searchQuery = searchInput.value;
                renderHeaderControls();
                renderLeftColumn();
            });
        }

        if (searchClearBtn && searchInput) {
            searchClearBtn.addEventListener('click', () => {
                state.searchQuery = '';
                searchInput.value = '';
                renderHeaderControls();
                renderLeftColumn();
            });
        }

        if (deptToggleBtn) {
            deptToggleBtn.addEventListener('click', () => {
                state.deptStripOpen = !state.deptStripOpen;
                renderDeptStrip();
            });
        }

        if (autoOptimizeBtn) {
            autoOptimizeBtn.addEventListener('click', () => {
                void optimizeOrderFromServer();
            });
        }

        if (daySelect) {
            daySelect.addEventListener('change', () => {
                state.selectedDayIndex = parseInt(daySelect.value, 10) || 0;
                state.feedback = null;
                renderLeftColumn();
                void computeFromServer();
            });
        }

        document.querySelectorAll('.quick-arrival-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.arrivalMins = parseInt(btn.getAttribute('data-arrival-mins') || '480', 10);
                state.feedback = null;
                renderHeaderControls();
                void computeFromServer();
            });
        });

        if (arrivalInput) {
            arrivalInput.addEventListener('change', () => {
                state.arrivalMins = timeInputToMins(arrivalInput.value);
                state.feedback = null;
                renderHeaderControls();
                void computeFromServer();
            });
        }

        if (doctorSelect) {
            doctorSelect.addEventListener('change', () => {
                state.selectedDoctor = doctorSelect.value || 'ALL';
                renderHeaderControls();
                renderLeftColumn();
                void computeFromServer();
            });
        }

        if (clearDoctorBadge) {
            clearDoctorBadge.addEventListener('click', () => {
                state.selectedDoctor = 'ALL';
                renderHeaderControls();
                renderLeftColumn();
                void computeFromServer();
            });
        }

        if (feedbackClose) {
            feedbackClose.addEventListener('click', () => {
                state.feedback = null;
                renderHeaderControls();
            });
        }

        if (proofToggleBtn) {
            proofToggleBtn.addEventListener('click', () => {
                state.showProofDetails = !state.showProofDetails;
                renderAlgoPanel();
            });
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        initAuthAndPrivacy();
        initWorkspaceShell();
        initAppointmentsView();
        initQueueAndAdminLive();
        initScheduleModal();
        refreshAllSegmentSliders();
        window.addEventListener('resize', refreshAllSegmentSliders);
    });
})();
