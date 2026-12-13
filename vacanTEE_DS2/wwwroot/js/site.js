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

    function chevronSvg() {
        return '<svg class="icon-xs algo-chevron-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    }

    function algoIconSvg(kind, cssClass = 'icon-sm') {
        const cls = escapeHtml(cssClass);
        switch (kind) {
            case 'layers':
                return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`;
            case 'shuffle':
                return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>`;
            case 'clock':
                return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`;
            case 'shield':
                return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`;
            case 'calendar':
                return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
            case 'sparkles':
            default:
                return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>`;
        }
    }

    function timeInputToMins(hhmm) {
        if (!hhmm || typeof hhmm !== 'string' || !hhmm.includes(':')) return 480;
        const [hStr, mStr] = hhmm.split(':');
        const h = parseInt(hStr, 10);
        const m = parseInt(mStr, 10);
        if (Number.isNaN(h) || Number.isNaN(m)) return 480;
        return Math.max(0, Math.min(1439, h * 60 + m));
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
        el.getBoundingClientRect();
        window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
                el.classList.add('is-open');
                refreshAllSegmentSliders();
            });
        });
    }

    function closeAnimatedOverlay(el, durationMs = 240) {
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

    function formatMins12h(mins) {
        const clamped = Math.max(0, Math.min(1439, Number(mins) || 0));
        const h24 = Math.floor(clamped / 60);
        const m = clamped % 60;
        const suffix = h24 >= 12 ? 'PM' : 'AM';
        const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
        return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
    }

    function buildValidationTableRowsHtml(results) {
        return results
            .map((tc) => {
                const cat = String(tc.category || 'Validation');
                const catCls = cat.toLowerCase().includes('invalid')
                    ? 'is-invalid'
                    : cat.toLowerCase().includes('minimum')
                        ? 'is-min'
                        : cat.toLowerCase().includes('max')
                            ? 'is-max'
                            : '';
                return `
                    <tr data-is-core="${tc.isCoreValidation ? 'true' : 'false'}">
                        <td>
                            <div class="validation-cat-tag ${catCls}">${escapeHtml(cat)}</div>
                            <div class="ds2-test-id">${escapeHtml(tc.name)}</div>
                            <div class="text-muted-xs">${escapeHtml(tc.plainScenario || tc.description || '')}</div>
                        </td>
                        <td class="validation-plain-cell">${escapeHtml(tc.plainInput || tc.inputSummary || tc.description || '')}</td>
                        <td class="validation-plain-cell">${escapeHtml(tc.plainExpected || tc.expectedOutput || '')}</td>
                        <td class="validation-plain-cell">
                            <div>${escapeHtml(tc.plainActual || tc.actualOutput || '')}</div>
                            <div class="validation-tech-note">${escapeHtml(tc.id)} &middot; ${escapeHtml(tc.actualOutput || '')}</div>
                        </td>
                        <td>
                            <span class="status-pill ${tc.passed ? 'is-emerald' : 'is-red'}">
                                ${tc.passed ? 'Pass' : 'Fail'}
                            </span>
                        </td>
                    </tr>
                `;
            })
            .join('');
    }

    function buildStructuredAlgorithmHtml(e1, e2, activeSeq, arrivalMins, opts) {
        const fullHeight = Boolean(opts && opts.fullHeight);
        const concise = Boolean(opts && opts.concise);
        const stackCls = `algo-proof-stack ${fullHeight ? 'is-full-height' : ''} ${concise ? 'is-concise' : ''}`.trim();
        const arrivalLabel = formatMins12h(arrivalMins);

        if (!e1 || e1.status === 'ERROR') {
            return `
                <div class="${stackCls}">
                    <div class="algo-inspector-group">
                        <div class="algo-inspector-head">
                            <span class="algo-inspector-title">Pre-Check Guard Triggered &middot; Why the Search Paused</span>
                            <span class="algo-inspector-metric is-fail">Stopped Early</span>
                        </div>
                        <div class="algo-inspector-body">
                            <div class="algo-subblock">
                                <span class="algo-subblock-label">What Happened in Plain English</span>
                                <p class="algo-inspector-note">
                                    Before trying to match clinic time slots, the planner runs a quick safety check. It removes any slot that is already taken by another patient, closed by the clinic, or scheduled earlier than your arrival time (<strong>${escapeHtml(arrivalLabel)}</strong>). Think of it like trying to book <strong>${escapeHtml(e1 ? e1.requiredCount : 0)} separate errands</strong> today when only <strong>${escapeHtml(e1 ? e1.eligibleSlotCount : 0)} open time windows</strong> are left &mdash; or when a duplicate/unknown clinic code was entered. Because you cannot fill ${escapeHtml(e1 ? e1.requiredCount : 0)} different clinic stops without enough open slots, the engine stops safely instead of guessing.
                                </p>
                            </div>
                            <div class="algo-subblock">
                                <span class="algo-subblock-label">Rule Being Checked</span>
                                <div class="algo-formula-line">Clinics Requested (r = ${escapeHtml(e1 ? e1.requiredCount : 0)}) &le; Usable Open Slots (n = ${escapeHtml(e1 ? e1.eligibleSlotCount : 0)})</div>
                            </div>
                            <div class="algo-error-box">
                                <span>${escapeHtml((e1 && e1.errorMessage) || 'Please adjust your clinic selection and try again.')}</span>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }

        const isSuccess = e2 && e2.status === 'SUCCESS' && activeSeq;
        const fmt = (value) => Number(value).toLocaleString('en-US');
        const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
        const n = e1.eligibleSlotCount;
        const r = e1.requiredCount;
        const rFact = r === 0 ? 1 : Array.from({ length: r }, (_, i) => i + 1).reduce((a, b) => a * b, 1);

        const actualChainText = isSuccess
            ? (activeSeq.steps || [])
                  .map((st) => `${st.deptShortName || st.deptCode} (${st.timeLabel})`)
                  .join(' → ')
            : 'No conflict-free path in this exact clinic order';

        let html = `<div class="${stackCls}">`;

        // Applied Summary Card
        html += isSuccess
            ? `
                <div class="algo-inspector-group">
                    <div class="algo-inspector-head">
                        <span class="algo-inspector-title">Big Picture: Why This Schedule Won</span>
                        <span class="algo-inspector-metric tabular-nums">${escapeHtml(activeSeq.totalWaitMins)}m wait &middot; Ends ${escapeHtml(activeSeq.finishLabel)}</span>
                    </div>
                    <div class="algo-inspector-body">
                        <div class="algo-formula-line">${escapeHtml(actualChainText)}</div>
                        <p class="algo-inspector-note">
                            When you need <strong>${escapeHtml(plural(r, 'clinic'))}</strong> in a single hospital trip starting at <strong>${escapeHtml(arrivalLabel)}</strong>, picking slots at random often causes two headaches: <em>overlapping appointments</em> (being due at two rooms at once) or <em>multi-hour hallway waits</em>. Here, the scheduler gathered all <strong>${escapeHtml(n)} usable open slots</strong>, checked every possible sequence, threw out any path where times overlap, added up the exact waiting minutes between every door, and picked this chain because it gives you the lowest total idle time (<strong>${escapeHtml(activeSeq.totalWaitMins)} mins</strong>) and gets you finished by <strong>${escapeHtml(activeSeq.finishLabel)}</strong>.
                        </p>
                    </div>
                </div>
              `
            : `
                <div class="algo-inspector-group">
                    <div class="algo-inspector-head">
                        <span class="algo-inspector-title">Big Picture: Why This Exact Order Did Not Fit</span>
                        <span class="algo-inspector-metric is-warn">0 Valid Plans</span>
                    </div>
                    <div class="algo-inspector-body">
                        <p class="algo-inspector-note">
                            ${escapeHtml((e2 && e2.errorMessage) || `We tested all ${fmt(e1.permutationTotal)} ordered timelines across ${n} open slots starting at ${arrivalLabel}, but in this exact visit order every combination collides on the clock (one clinic's appointment is still running when the next one starts) or a needed clinic has no slots left.`)}
                        </p>
                    </div>
                </div>
              `;

        // Concept 1: Fundamental Counting Principle (FCP)
        html += `
            <section class="algo-inspector-group">
                <div class="algo-inspector-head">
                    <span class="algo-inspector-title">1. Fundamental Counting Principle (Counting All Raw Pairings)</span>
                    <span class="algo-inspector-metric">${escapeHtml(fmt(e1.fcpTotal))} ${e1.fcpTotal === 1 ? 'pairing' : 'pairings'}</span>
                </div>
                <div class="algo-inspector-body">
                    <div class="algo-subblock">
                        <span class="algo-subblock-label">Plain-English Background</span>
                        <p class="algo-inspector-note">
                            Suppose you are getting dressed with 2 shirts, 2 pants, and 3 pairs of shoes &mdash; you multiply 2 &times; 2 &times; 3 to find all 12 possible outfits. The exact same rule applies here! Before worrying about whether clinic times overlap, the engine counts how many open slots exist in each of your <strong>${escapeHtml(plural(r, 'clinic'))}</strong> at or after <strong>${escapeHtml(arrivalLabel)}</strong> (slots already booked by other patients are excluded first) and multiplies those counts together. That gives <strong>${escapeHtml(fmt(e1.fcpTotal))} total pairings</strong> as our starting map.
                        </p>
                    </div>
                    <div class="algo-subblock">
                        <span class="algo-subblock-label">Formula &amp; Live Numbers</span>
                        <div class="algo-formula-line">Total Raw Pairings = n<sub>1</sub> &times; n<sub>2</sub> &times; &hellip; &times; n<sub>${escapeHtml(r)}</sub> &rarr; ${escapeHtml(e1.fcpCalculation)}</div>
                    </div>
                </div>
            </section>
        `;

        // Concept 2: Permutation & Combination
        html += `
            <section class="algo-inspector-group">
                <div class="algo-inspector-head">
                    <span class="algo-inspector-title">2. Combinations &amp; Permutations (Order Matters on a Clock)</span>
                    <span class="algo-inspector-metric">${escapeHtml(plural(e1.validCount, 'clean timeline'))}</span>
                </div>
                <div class="algo-inspector-body">
                    <div class="algo-subblock">
                        <span class="algo-subblock-label">Plain-English Background</span>
                        <p class="algo-inspector-note">
                            Out of <strong>${escapeHtml(n)} usable slots</strong>, a <strong>Combination C(${escapeHtml(n)}, ${escapeHtml(r)})</strong> simply asks: <em>"How many different groups of ${escapeHtml(r)} slots could I pick if order didn't matter?"</em> &mdash; which gives <strong>${escapeHtml(fmt(e1.combinationTotal))} groups</strong>. However, on a hospital schedule, <strong>order matters enormously</strong>: doing a 15-minute Lab at 8:00 AM and an X-Ray at 8:20 AM works smoothly, whereas trying to do the 8:20 AM X-Ray <em>before</em> the 8:00 AM Lab is impossible without a time machine! A <strong>Permutation P(${escapeHtml(n)}, ${escapeHtml(r)})</strong> tests every possible visiting order (${escapeHtml(fmt(rFact))} ways per group = <strong>${escapeHtml(fmt(e1.permutationTotal))} timelines</strong>), checks that each stop matches the clinic order and starts only after the previous stop ends, and throws out every overlapping timeline &mdash; leaving <strong>${escapeHtml(plural(e1.validCount, 'conflict-free plan'))}</strong>.
                        </p>
                    </div>
                    <div class="algo-subblock">
                        <span class="algo-subblock-label">Formula &amp; Live Numbers</span>
                        <div class="algo-formula-line">P(n, r) = n! / (n &minus; r)! &nbsp;&middot;&nbsp; C(n, r) = P(n, r) / r!</div>
                        <div class="algo-comp-block">
                            <div class="algo-comp-line">${escapeHtml(e1.permutationCalculation)}</div>
                            <div class="algo-comp-line">${escapeHtml(e1.combinationCalculation)}</div>
                        </div>
                    </div>
                </div>
            </section>
        `;

        // Concept 3: Recursion (Queue Recurrence)
        if (isSuccess) {
            const traceItems = (activeSeq.steps || [])
                .map((st, idx) => {
                    const msg =
                        idx === 0
                            ? `Stop ${st.stepNumber} (${st.deptShortName || st.deptCode} at ${st.timeLabel}): Wait ${st.stepWaitMins}m after arriving at ${arrivalLabel} → Running total: ${st.cumulativeWaitMins}m`
                            : `Stop ${st.stepNumber} (${st.deptShortName || st.deptCode} at ${st.timeLabel}): +${st.stepWaitMins}m hallway gap after Stop ${idx} → Running total: ${st.cumulativeWaitMins}m`;
                    return `<li class="tabular-nums">${escapeHtml(msg)}</li>`;
                })
                .join('');
            html += `
                <section class="algo-inspector-group">
                    <div class="algo-inspector-head">
                        <span class="algo-inspector-title">3. Recursion (Adding Hallway Wait Time Stop-by-Stop)</span>
                        <span class="algo-inspector-metric">Shortest: ${escapeHtml(activeSeq.totalWaitMins)}m</span>
                    </div>
                    <div class="algo-inspector-body">
                        <div class="algo-subblock">
                            <span class="algo-subblock-label">Plain-English Background</span>
                            <p class="algo-inspector-note">
                                Once we know which timelines have zero overlaps, how do we pick the least exhausting one? <strong>Recursion</strong> solves the trip one door at a time, like passing a relay baton. At Stop #1, it measures how long you wait between your arrival (<strong>${escapeHtml(arrivalLabel)}</strong>) and your first appointment. Then it hands your finish time to Stop #2, measures the hallway gap until Stop #2 begins, and adds it to your running total. It repeats that chain for every valid plan and ranks them from shortest wait to longest, making <strong>${escapeHtml(actualChainText)}</strong> the winner.
                            </p>
                        </div>
                        <div class="algo-subblock">
                            <span class="algo-subblock-label">Formula (W<sub>0</sub> = 0 minutes at ${escapeHtml(arrivalLabel)})</span>
                            <div class="algo-formula-line">W<sub>k</sub> = W<sub>k&minus;1</sub> + max(0, Start<sub>k</sub> &minus; End<sub>k&minus;1</sub>) &nbsp;(Previous wait + gap before next clinic)</div>
                        </div>
                        <ol class="algo-trace-list">${traceItems}</ol>
                    </div>
                </section>
            `;
        } else {
            html += `
                <section class="algo-inspector-group">
                    <div class="algo-inspector-head">
                        <span class="algo-inspector-title">3. Recursion (Adding Hallway Wait Time Stop-by-Stop)</span>
                        <span class="algo-inspector-metric is-warn">Needs Conflict-Free Chain</span>
                    </div>
                    <div class="algo-inspector-body">
                        <div class="algo-subblock">
                            <span class="algo-subblock-label">Plain-English Background</span>
                            <p class="algo-inspector-note">
                                Recursion passes each clinic's finish time forward to measure how many idle minutes sit before the next clinic begins. Because this exact sequence has overlapping times, there is no conflict-free chain to measure yet &mdash; changing the clinic order or choosing another day unlocks a clean timeline.
                            </p>
                        </div>
                        <div class="algo-subblock">
                            <span class="algo-subblock-label">Formula</span>
                            <div class="algo-formula-line">W<sub>k</sub> = W<sub>k&minus;1</sub> + max(0, Start<sub>k</sub> &minus; End<sub>k&minus;1</sub>)</div>
                        </div>
                    </div>
                </section>
            `;
        }

        // Concept 4: Mathematical Induction
        if (isSuccess) {
            const check = activeSeq.inductionCheck || {};
            const stepWaitSumExpr = (activeSeq.steps || []).map((st) => `${st.stepWaitMins}m`).join(' + ');
            const traceRows = (activeSeq.steps || [])
                .map((st, idx) => {
                    const prevDesc = idx === 0 ? `arrival (${arrivalLabel})` : `stop #${idx} ends`;
                    const waitMsg =
                        st.stepWaitMins === 0
                            ? `Starts right as ${prevDesc}`
                            : `${st.stepWaitMins} min gap after ${prevDesc}`;
                    return `
                        <tr>
                            <td><strong>#${escapeHtml(st.stepNumber)}</strong></td>
                            <td>
                                <div><strong>${escapeHtml(st.deptShortName || st.deptCode)}</strong> &middot; ${escapeHtml(st.timeRange || st.timeLabel)}</div>
                                <div class="text-muted-xs">${escapeHtml(waitMsg)}</div>
                            </td>
                            <td class="tabular-nums">+${escapeHtml(st.stepWaitMins)}m</td>
                            <td class="tabular-nums"><strong>${escapeHtml(st.cumulativeWaitMins)}m</strong></td>
                        </tr>
                    `;
                })
                .join('');

            html += `
                <section class="algo-inspector-group">
                    <div class="algo-inspector-head">
                        <span class="algo-inspector-title">4. Mathematical Induction (Double-Checking the Guarantee)</span>
                        <span class="algo-inspector-metric">${check.closedFormMatches ? 'Proven Minimal &amp; Valid' : 'Checked'}</span>
                    </div>
                    <div class="algo-inspector-body">
                        <div class="algo-subblock">
                            <span class="algo-subblock-label">Plain-English Background</span>
                            <p class="algo-inspector-note">
                                How can you be 100% sure there isn't a hidden overlap or a miscounted gap anywhere in the chain? <strong>Mathematical Induction</strong> acts like a two-part safety audit from your first clinic to your last: <strong>(1) Base Check:</strong> Stop #1 starts at or after you arrive (${escapeHtml(arrivalLabel)}), so your starting wait (${escapeHtml((activeSeq.steps && activeSeq.steps[0] && activeSeq.steps[0].stepWaitMins) || 0)} mins) is never negative. <strong>(2) Step-by-Step Check:</strong> Every clinic you add begins only after the previous one finishes (End<sub>k&minus;1</sub> &le; Start<sub>k</sub>), so wait time can only stay flat or grow &mdash; never go backward. Adding every individual gap (${escapeHtml(stepWaitSumExpr)} = <strong>${escapeHtml(activeSeq.totalWaitMins)}m</strong>) matches the recursive total to the exact minute.
                            </p>
                        </div>
                        <div class="algo-subblock">
                            <span class="algo-subblock-label">Formula</span>
                            <div class="algo-formula-line">W<sub>r</sub> = &Sigma; w<sub>k</sub> = w<sub>1</sub> + w<sub>2</sub> + &hellip; + w<sub>${escapeHtml(r)}</sub> &nbsp;|&nbsp; Every Start<sub>k</sub> &ge; End<sub>k&minus;1</sub></div>
                        </div>
                        <table class="induction-table">
                            <thead><tr><th>Stop</th><th>Clinic &amp; Transition</th><th>Gap</th><th>Total Wait</th></tr></thead>
                            <tbody>${traceRows}</tbody>
                        </table>
                        <div class="algo-outcome-line">
                            ${check.isContiguous
                                ? `Back-to-back ideal: every transition gap is 0 mins, proving 0 mins total wait.`
                                : `Guaranteed conflict-free: total wait (${escapeHtml(activeSeq.totalWaitMins)} mins) is the lowest possible across all valid slot combinations.`}
                        </div>
                    </div>
                </section>
            `;
        } else {
            html += `
                <section class="algo-inspector-group">
                    <div class="algo-inspector-head">
                        <span class="algo-inspector-title">4. Mathematical Induction (Double-Checking the Guarantee)</span>
                        <span class="algo-inspector-metric is-warn">Needs Valid Chain</span>
                    </div>
                    <div class="algo-inspector-body">
                        <div class="algo-subblock">
                            <span class="algo-subblock-label">Plain-English Background</span>
                            <p class="algo-inspector-note">
                                Induction is the final audit that confirms every step starts after the previous one ends (Start<sub>k</sub> &ge; End<sub>k&minus;1</sub>) and that adding all individual waiting gaps equals the total wait time. Once at least one overlap-free route exists, this check verifies the winning plan automatically.
                            </p>
                        </div>
                        <div class="algo-subblock">
                            <span class="algo-subblock-label">Formula</span>
                            <div class="algo-formula-line">W<sub>r</sub> = w<sub>1</sub> + w<sub>2</sub> + &hellip; + w<sub>r</sub> &nbsp;|&nbsp; Start<sub>k</sub> &ge; End<sub>k&minus;1</sub></div>
                        </div>
                    </div>
                </section>
            `;
        }

        html += `</div>`;
        return html;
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

        const filterTabs = document.querySelectorAll('[data-validation-filter]');
        let currentFilter = 'core';

        function applyValidationRowFilter() {
            if (!cardsView) return;
            cardsView.querySelectorAll('tbody tr').forEach((tr) => {
                const isCore = tr.getAttribute('data-is-core') === 'true';
                tr.classList.toggle('hidden', currentFilter === 'core' && !isCore);
            });
        }

        filterTabs.forEach((btn) => {
            btn.addEventListener('click', () => {
                currentFilter = btn.getAttribute('data-validation-filter') || 'core';
                filterTabs.forEach((b) => b.classList.toggle('is-active', b === btn));
                applyValidationRowFilter();
            });
        });

        applyValidationRowFilter();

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
                        const tbody = cardsView.querySelector('tbody');
                        if (tbody) {
                            tbody.innerHTML = buildValidationTableRowsHtml(results);
                            applyValidationRowFilter();
                        }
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
        const activeAppointments = catalog.activeAppointments || [];

        const state = {
            selectedDayIndex: catalog.initialDayIndex || 0,
            requiredDepts: [],
            arrivalMins: 480,
            selectedDoctor: 'ALL',
            searchQuery: '',
            deptPopoverOpen: false,
            explainExpanded: false,
            showValidationDrawer: false,
            validationResults: null,
            customValInput: 'LAB, LAB',
            customValResult: null,
            viewMode: 'slots', // 'slots' | 'doctors'
            slotsDateScope: 'selected', // 'selected' | 'all'
            collapsedDepts: new Set(),
            collapsedDoctorDepts: new Set(),
            selectedRank: 1,
            activeSuggestionIndex: 0,
            suggestedCombinations: [],
            alternativeDays: [],
            separateBookingOptions: null,
            availabilityNotice: null,
            engine1: null,
            engine2: null,
            loading: false,
            feedback: null,
        };

        // DOM references inside ScheduleModal
        const daySelect = document.getElementById('modal-day-select');
        const searchCombo = document.getElementById('modal-search-combo');
        const searchInput = document.getElementById('modal-search-input');
        const searchClearBtn = document.getElementById('modal-search-clear');
        const deptToggleBtn = document.getElementById('modal-dept-toggle');
        const deptTriggerLabel = document.getElementById('modal-dept-trigger-label');
        const deptPopover = document.getElementById('modal-dept-popover');
        const deptClearAllBtn = document.getElementById('modal-dept-clear-all');
        const deptDoneBtn = document.getElementById('modal-dept-done');
        const deptPillsWrap = document.getElementById('modal-dept-pills');

        const doctorSelect = document.getElementById('modal-doctor-select');
        const reorderRow = document.getElementById('modal-reorder-sequence');

        const feedbackBanner = document.getElementById('modal-feedback-banner');
        const feedbackText = document.getElementById('modal-feedback-text');
        const feedbackClose = document.getElementById('modal-feedback-close');

        const workspaceGrid = document.getElementById('modal-workspace-grid');
        const leftHeading = document.getElementById('modal-left-heading');
        const clearDoctorBadge = document.getElementById('modal-clear-doctor-badge');
        const clearDoctorName = document.getElementById('modal-clear-doctor-name');
        const leftContent = document.getElementById('modal-left-content');

        const planSummary = document.getElementById('modal-plan-summary');
        const submitOptimalBtn = document.getElementById('modal-submit-optimal-btn');
        const exitPrimaryBtn = document.getElementById('modal-exit-primary-btn');
        const explainJumpBtn = document.getElementById('modal-explain-jump-btn');
        const explainJumpLabel = document.getElementById('modal-explain-jump-label');
        const explainDrawer = document.getElementById('modal-explain-drawer');
        const explainRibbon = document.getElementById('modal-explain-ribbon');
        let explainCloseTimer = null;
        let explainOpenTimer = null;
        let deptPopoverCloseTimer = null;
        let reorderAnimTimer = null;
        let loadingIndicatorTimer = null;
        let deptRowElements = null;

        const confirmBackdrop = document.getElementById('schedule-confirm-backdrop');
        const confirmBadge = document.getElementById('schedule-confirm-badge');
        const confirmEyebrow = document.getElementById('schedule-confirm-eyebrow');
        const confirmTitle = document.getElementById('schedule-confirm-title');
        const confirmMessage = document.getElementById('schedule-confirm-message');
        const confirmDetails = document.getElementById('schedule-confirm-details');
        const confirmConflicts = document.getElementById('schedule-confirm-conflicts');
        const confirmActions = document.getElementById('schedule-confirm-actions');
        const confirmCloseBtn = document.getElementById('schedule-confirm-close');

        const singleSlotForm = document.getElementById('modal-single-slot-form');
        const singleSlotIdInput = document.getElementById('modal-single-slot-id');
        const singleDayIndexInput = document.getElementById('modal-single-day-index');
        const singleArrivalInput = document.getElementById('modal-single-arrival-mins');

        const itineraryForm = document.getElementById('modal-itinerary-form');
        const itineraryDayInput = document.getElementById('modal-itinerary-day-index');
        const itineraryArrivalInput = document.getElementById('modal-itinerary-arrival-mins');
        const itineraryInputsWrap = document.getElementById('modal-itinerary-inputs');

        let activeRequestCounter = 0;
        let activeComputeController = null;

        function getDeptTintClass(code) {
            const c = String(code || '').toUpperCase();
            if (c === 'LAB') return 'is-dept-lab';
            if (c === 'ECG') return 'is-dept-ecg';
            if (c === 'RAD') return 'is-dept-rad';
            if (c === 'PUL') return 'is-dept-pul';
            return 'is-dept-con';
        }

        function getPersonInitials(name) {
            const parts = String(name || '')
                .trim()
                .split(/\s+/)
                .filter(Boolean);
            if (parts.length === 0) return 'DR';
            if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
            return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
        }

        async function computeFromServer() {
            if (loadingIndicatorTimer) {
                window.clearTimeout(loadingIndicatorTimer);
                loadingIndicatorTimer = null;
            }
            if (activeComputeController) {
                activeComputeController.abort();
                activeComputeController = null;
            }

            if (state.requiredDepts.length === 0) {
                activeRequestCounter++;
                state.engine1 = null;
                state.engine2 = null;
                state.suggestedCombinations = [];
                state.alternativeDays = [];
                state.separateBookingOptions = null;
                state.availabilityNotice = null;
                state.activeSuggestionIndex = 0;
                state.loading = false;
                renderAll({ preserveScroll: true, animateSummary: true });
                return;
            }

            const reqId = ++activeRequestCounter;
            const controller = new AbortController();
            activeComputeController = controller;
            state.loading = false;
            loadingIndicatorTimer = window.setTimeout(() => {
                if (reqId === activeRequestCounter && activeComputeController === controller) {
                    state.loading = true;
                    renderAlgoPanel({ animateSummary: true });
                }
            }, 110);

            try {
                const res = await fetch('/Schedule/Compute', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    signal: controller.signal,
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
                if (reqId !== activeRequestCounter) return;
                state.engine1 = data.engine1;
                state.engine2 = data.engine2;
                state.suggestedCombinations = Array.isArray(data.suggestedCombinations) ? data.suggestedCombinations : [];
                state.alternativeDays = Array.isArray(data.alternativeDays) ? data.alternativeDays : [];
                state.separateBookingOptions = data.separateBookingOptions || null;
                state.availabilityNotice = data.availabilityNotice || null;
                state.activeSuggestionIndex = 0;
                state.selectedRank = 1;
            } catch (err) {
                if (err && err.name === 'AbortError') return;
                if (reqId === activeRequestCounter) {
                    setEngineFailure('Unable to reach the schedule service. Check your connection and try again.');
                }
            } finally {
                if (loadingIndicatorTimer) {
                    window.clearTimeout(loadingIndicatorTimer);
                    loadingIndicatorTimer = null;
                }
                if (activeComputeController === controller) {
                    activeComputeController = null;
                }
                if (reqId === activeRequestCounter) {
                    state.loading = false;
                    renderAll({ preserveScroll: true, pulseHighlighted: true, animateSummary: true });
                }
            }
        }

        function setEngineFailure(message) {
            state.engine1 = { status: 'ERROR', errorMessage: message };
            state.engine2 = null;
            state.suggestedCombinations = [];
            state.alternativeDays = [];
            state.separateBookingOptions = null;
            state.availabilityNotice = message;
            state.activeSuggestionIndex = 0;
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
            (seq.steps || []).forEach((step) => {
                const idIn = document.createElement('input');
                idIn.type = 'hidden';
                idIn.name = 'slotIds';
                idIn.value = step.slotId;
                itineraryInputsWrap.appendChild(idIn);
            });
            itineraryForm.submit();
        }

        function getActiveSuggestion() {
            const suggestions = state.suggestedCombinations || [];
            if (suggestions.length === 0) return null;
            return suggestions[state.activeSuggestionIndex] || suggestions[0] || null;
        }

        function getActiveSequence() {
            if (state.requiredDepts.length >= 2 && state.suggestedCombinations.length > 0) {
                const activeSug = getActiveSuggestion();
                if (activeSug && activeSug.schedule) return activeSug.schedule;
            }
            if (!state.engine2 || state.engine2.status !== 'SUCCESS') {
                const activeSug = getActiveSuggestion();
                return activeSug ? activeSug.schedule : null;
            }
            const list = state.engine2.evaluatedSchedules || [];
            return list.find((s) => s.rank === state.selectedRank) || list[0] || null;
        }

        function findBookedAppointmentsForSlot(slotObj) {
            if (!slotObj || activeAppointments.length === 0) return [];
            return activeAppointments.filter((appt) => appt.slotId && appt.slotId === slotObj.slotId);
        }

        function findScheduleConflictsForSlot(slotObj) {
            if (!slotObj || activeAppointments.length === 0) return [];
            const proposedStart = Number(slotObj.startMins) || 0;
            const proposedEnd = proposedStart + (Number(slotObj.durationMins) || 30);
            return activeAppointments.filter((appt) => {
                if (appt.slotId && appt.slotId === slotObj.slotId) return false;
                if (appt.dayIndex !== slotObj.dayIndex) return false;
                const existingStart = Number(appt.startMins) || 0;
                const existingEnd = existingStart + (Number(appt.durationMins) || 30);
                return proposedStart < existingEnd && proposedEnd > existingStart;
            });
        }

        function isSlotOpenAndBookable(slotObj) {
            return Boolean(slotObj) && slotObj.isBookable !== false && slotObj.isOpen !== false && !slotObj.isDisabled;
        }

        function getSlotStatusFlags(slotObj) {
            const bookedList = findBookedAppointmentsForSlot(slotObj);
            const conflictList = findScheduleConflictsForSlot(slotObj);
            const isBooked = bookedList.length > 0;
            const hasConflict = conflictList.length > 0;
            const isUnavailable = !isBooked && Boolean(slotObj) && !isSlotOpenAndBookable(slotObj);
            const isClosed = isUnavailable && Boolean(slotObj.isDisabled);
            const isTaken = isUnavailable && !isClosed;
            return {
                isBooked,
                hasConflict,
                isUnavailable,
                isTaken,
                isClosed,
                bookedList,
                conflictList,
            };
        }

        function findScheduleConflictsForItinerary(seq) {
            if (!seq || !Array.isArray(seq.steps) || activeAppointments.length === 0) return [];
            const seenKeys = new Set();
            const hits = [];
            seq.steps.forEach((step) => {
                const matchedSlot = availableSlots.find((s) => s.slotId === step.slotId);
                const probe = matchedSlot || {
                    slotId: step.slotId,
                    dayIndex: state.selectedDayIndex,
                    startMins: Number(step.startMins) || 0,
                    durationMins: Number(step.durationMins) || 30,
                };
                const { bookedList, conflictList } = getSlotStatusFlags(probe);
                [...bookedList, ...conflictList].forEach((conflict) => {
                    const key = `${conflict.id}:${step.slotId}`;
                    if (!seenKeys.has(key)) {
                        seenKeys.add(key);
                        hits.push({ step, conflict });
                    }
                });
            });
            return hits;
        }

        function closeConfirmPrompt() {
            if (confirmBackdrop) {
                closeAnimatedOverlay(confirmBackdrop, 240);
            }
        }

        function renderConfirmDetailRows(rows) {
            return rows
                .map(
                    ([label, value]) => `
                    <div class="confirm-detail-row">
                        <span class="confirm-detail-label">${escapeHtml(label)}</span>
                        <span class="confirm-detail-value">${escapeHtml(value)}</span>
                    </div>`
                )
                .join('');
        }

        function openConfirmPrompt(config) {
            if (!confirmBackdrop || !confirmDetails || !confirmActions || !confirmTitle) {
                if (typeof config.onConfirm === 'function') config.onConfirm();
                return;
            }

            const isUnavailable = Boolean(config.isUnavailable);
            const isClosed = Boolean(config.isClosed);
            const hasConflicts = !isUnavailable && Array.isArray(config.conflicts) && config.conflicts.length > 0;
            const isBookedOnly = !isUnavailable && Boolean(config.isBookedOnly) && hasConflicts;
            const statusTone = isUnavailable
                ? 'is-unavailable'
                : isBookedOnly
                    ? 'is-booked'
                    : hasConflicts
                        ? 'is-conflict'
                        : 'is-blue';

            if (confirmBadge) {
                confirmBadge.className = `confirm-prompt-icon ${statusTone}`;
            }
            if (confirmEyebrow) {
                confirmEyebrow.className = `confirm-prompt-eyebrow ${statusTone}`;
                confirmEyebrow.textContent = isUnavailable
                    ? isClosed
                        ? 'SLOT CLOSED'
                        : 'SLOT ALREADY TAKEN'
                    : isBookedOnly
                        ? 'ALREADY BOOKED'
                        : hasConflicts
                            ? 'SCHEDULE CONFLICT DETECTED'
                            : 'CONFIRM APPOINTMENT';
            }

            confirmTitle.textContent = isUnavailable
                ? isClosed
                    ? 'This slot is closed by the clinic'
                    : 'This slot is already taken'
                : isBookedOnly
                    ? 'You already booked this slot'
                    : hasConflicts
                        ? 'Schedule conflict detected'
                        : 'Are you sure you want to schedule this?';

            if (confirmMessage) {
                confirmMessage.classList.remove('hidden', 'is-booked', 'is-unavailable');
                if (isUnavailable) {
                    confirmMessage.textContent = isClosed
                        ? 'This clinic slot is currently closed and unavailable. Please pick another open slot.'
                        : 'This slot has already been taken and approved for another patient. Please pick another open slot.';
                    confirmMessage.classList.add('is-unavailable');
                } else if (isBookedOnly) {
                    confirmMessage.textContent =
                        'This slot is already in your schedule. Manage it from Appointments or choose another open time.';
                    confirmMessage.classList.add('is-booked');
                } else if (hasConflicts) {
                    confirmMessage.textContent =
                        'This time overlaps an existing appointment in your schedule. Choose another slot or update your appointments.';
                } else {
                    confirmMessage.textContent = '';
                    confirmMessage.classList.add('hidden');
                }
            }

            confirmDetails.innerHTML = renderConfirmDetailRows(config.detailRows || []);

            if (confirmConflicts) {
                if (hasConflicts) {
                    const itemsHtml = config.conflicts
                        .map((c) => {
                            const dayLabel = (weekDays[c.dayIndex] && weekDays[c.dayIndex].fullDate) || c.dateLabel || 'Scheduled Day';
                            const serviceLabel = c.title || c.deptCode || 'Scheduled Appointment';
                            const doctorLabel = c.personInCharge ? `Dr. ${c.personInCharge}` : 'Clinic Doctor';
                            const endMins = (Number(c.startMins) || 0) + (Number(c.durationMins) || 30);
                            const rangeLabel = `${formatMins12h(c.startMins)} – ${formatMins12h(endMins)}`;
                            return `<div class="confirm-conflict-item">&bull; <strong>${escapeHtml(serviceLabel)}</strong> with ${escapeHtml(doctorLabel)} (${escapeHtml(dayLabel)}, ${escapeHtml(rangeLabel)} &middot; ${escapeHtml(c.status)})</div>`;
                        })
                        .join('');
                    confirmConflicts.className = `confirm-prompt-conflicts ${isBookedOnly ? 'is-booked' : ''}`;
                    confirmConflicts.innerHTML = `
                        <div class="confirm-conflict-heading">${isBookedOnly ? 'Your active booking' : `Conflicting schedule (${config.conflicts.length})`}</div>
                        ${itemsHtml}
                    `;
                    confirmConflicts.classList.remove('hidden');
                } else {
                    confirmConflicts.innerHTML = '';
                    confirmConflicts.className = 'confirm-prompt-conflicts hidden';
                }
            }

            confirmActions.innerHTML = '';

            if (isUnavailable) {
                const pickAnotherBtn = document.createElement('button');
                pickAnotherBtn.type = 'button';
                pickAnotherBtn.className = 'btn-confirm-primary';
                pickAnotherBtn.textContent = 'Pick Another Slot';
                pickAnotherBtn.addEventListener('click', closeConfirmPrompt);
                confirmActions.appendChild(pickAnotherBtn);
            } else if (hasConflicts) {
                const chooseAnotherBtn = document.createElement('button');
                chooseAnotherBtn.type = 'button';
                chooseAnotherBtn.className = 'btn-confirm-cancel';
                chooseAnotherBtn.textContent = 'Choose Another Slot';
                chooseAnotherBtn.addEventListener('click', closeConfirmPrompt);

                const editProposedLink = document.createElement('a');
                editProposedLink.href = '/Appointments';
                editProposedLink.className = 'btn-confirm-primary';
                editProposedLink.textContent = isBookedOnly ? 'View in Appointments' : 'Edit Proposed Appointments';

                confirmActions.appendChild(chooseAnotherBtn);
                confirmActions.appendChild(editProposedLink);
            } else {
                const cancelBtn = document.createElement('button');
                cancelBtn.type = 'button';
                cancelBtn.className = 'btn-confirm-cancel';
                cancelBtn.textContent = 'Cancel';
                cancelBtn.addEventListener('click', closeConfirmPrompt);

                const confirmBtn = document.createElement('button');
                confirmBtn.type = 'button';
                confirmBtn.className = 'btn-confirm-primary';
                confirmBtn.textContent = config.confirmLabel || 'Confirm & Schedule';
                confirmBtn.addEventListener('click', () => {
                    closeConfirmPrompt();
                    if (typeof config.onConfirm === 'function') config.onConfirm();
                });

                confirmActions.appendChild(cancelBtn);
                confirmActions.appendChild(confirmBtn);
            }

            openAnimatedOverlay(confirmBackdrop);
        }

        function requestSingleSlotConfirm(slotObj) {
            if (!slotObj) return;
            const dayMeta = weekDays[slotObj.dayIndex] || { fullDate: 'Selected Day' };
            const deptObj = departments[slotObj.deptCode];
            const deptFull = (deptObj && deptObj.name) || slotObj.deptName || slotObj.deptCode;
            const waitMins = Math.max(0, (Number(slotObj.startMins) || 0) - state.arrivalMins);
            const { isBooked, hasConflict, isUnavailable, isClosed, bookedList, conflictList } = getSlotStatusFlags(slotObj);
            const combined = [...bookedList, ...conflictList];

            const statusText = hasConflict
                ? isBooked
                    ? 'Booked · Conflict with another appointment'
                    : 'Conflict with your schedule'
                : isUnavailable
                    ? isClosed
                        ? 'Closed by clinic'
                        : 'Taken (approved for another patient)'
                    : isBooked
                        ? 'Booked by you'
                        : 'Open';

            openConfirmPrompt({
                conflicts: combined,
                isBookedOnly: isBooked && !hasConflict,
                isUnavailable,
                isClosed,
                confirmLabel: 'Confirm & Schedule',
                detailRows: [
                    ['Date', dayMeta.fullDate || 'Selected Day'],
                    ['Time & Duration', `${slotObj.compactTimeRange} (${slotObj.durationMins} mins)`],
                    ['Department', `${deptFull} (${slotObj.deptCode})`],
                    ['Doctor', `Dr. ${slotObj.doctorName}`],
                    ['Slot Code', `${slotObj.slotId} · ${slotObj.session || 'Clinic'} Session`],
                    ['Status', statusText],
                    ['Clinic Wait Est.', `${waitMins} mins from clinic open`],
                ],
                onConfirm: () => submitSingleSlot(slotObj.slotId, slotObj.dayIndex),
            });
        }

        function requestItineraryConfirm(seq) {
            if (!seq) return;
            const dayMeta = weekDays[state.selectedDayIndex] || { fullDate: 'Selected Day' };
            const conflictHits = findScheduleConflictsForItinerary(seq);
            const uniqueConflicts = [];
            const seenIds = new Set();
            let allExactBooked = conflictHits.length > 0;
            conflictHits.forEach(({ step, conflict }) => {
                if (conflict.slotId !== step.slotId) allExactBooked = false;
                if (!seenIds.has(conflict.id)) {
                    seenIds.add(conflict.id);
                    uniqueConflicts.push(conflict);
                }
            });

            const stopsSummary = (seq.steps || [])
                .map((st) => `${st.stepNumber}. ${st.deptShortName} (${st.timeRange})`)
                .join(' → ');

            openConfirmPrompt({
                conflicts: uniqueConflicts,
                isBookedOnly: allExactBooked,
                confirmLabel: `Confirm & Schedule (${(seq.steps || []).length} Stops)`,
                detailRows: [
                    ['Date', dayMeta.fullDate || 'Selected Day'],
                    ['Itinerary Sequence', stopsSummary || 'Optimal Sequence'],
                    ['Doctors', (seq.steps || []).map((st) => `Dr. ${st.doctorName}`).join(', ')],
                    ['Arrival & Finish', `${formatMins12h(state.arrivalMins)} → ${seq.finishLabel}`],
                    ['Total Waiting Time', `${seq.totalWaitMins} mins (Option #${seq.rank})`],
                ],
                onConfirm: () => submitItinerary(seq),
            });
        }

        function renderHeaderControls() {
            document.querySelectorAll('[data-modal-view]').forEach((btn) => {
                const mode = btn.getAttribute('data-modal-view');
                btn.classList.toggle('is-active', mode === state.viewMode);
            });
            refreshAllSegmentSliders();

            if (daySelect) daySelect.value = String(state.selectedDayIndex);
            if (doctorSelect) doctorSelect.value = state.selectedDoctor;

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
                    clearDoctorName.textContent = `Dr. ${state.selectedDoctor}`;
                    clearDoctorBadge.classList.remove('hidden');
                } else {
                    clearDoctorBadge.classList.add('hidden');
                }
            }

            if (leftHeading) {
                leftHeading.textContent = state.viewMode === 'doctors' ? 'By Doctor' : 'Slot Available';
            }

            if (explainJumpBtn && explainJumpLabel) {
                explainJumpBtn.classList.toggle('is-active', state.explainExpanded);
                explainJumpBtn.setAttribute('aria-expanded', state.explainExpanded ? 'true' : 'false');
                explainJumpLabel.textContent = state.explainExpanded ? 'Hide Algorithm Info' : 'Algorithm Info';
            }
        }

        function setDeptPopoverOpen(nextOpen, immediate = false) {
            state.deptPopoverOpen = Boolean(nextOpen);
            if (deptPopoverCloseTimer) {
                window.clearTimeout(deptPopoverCloseTimer);
                deptPopoverCloseTimer = null;
            }
            if (deptToggleBtn) {
                deptToggleBtn.setAttribute('aria-expanded', state.deptPopoverOpen ? 'true' : 'false');
                deptToggleBtn.classList.toggle('is-open', state.deptPopoverOpen);
            }
            if (!deptPopover) return;

            if (state.deptPopoverOpen) {
                const wasHidden = deptPopover.classList.contains('hidden');
                const wasLeaving = deptPopover.classList.contains('is-leaving');
                deptPopover.classList.remove('hidden', 'is-leaving');
                if (wasHidden || wasLeaving) {
                    deptPopover.style.animation = 'none';
                    void deptPopover.offsetWidth;
                    deptPopover.style.animation = '';
                }
                return;
            }

            if (immediate) {
                deptPopover.classList.remove('is-leaving');
                deptPopover.classList.add('hidden');
                return;
            }

            if (!deptPopover.classList.contains('hidden') && !deptPopover.classList.contains('is-leaving')) {
                deptPopover.classList.add('is-leaving');
                deptPopoverCloseTimer = window.setTimeout(() => {
                    if (!state.deptPopoverOpen && deptPopover) {
                        deptPopover.classList.add('hidden');
                        deptPopover.classList.remove('is-leaving');
                    }
                }, 170);
            }
        }

        function renderDeptStrip() {
            if (deptToggleBtn) {
                deptToggleBtn.setAttribute('aria-expanded', state.deptPopoverOpen ? 'true' : 'false');
                deptToggleBtn.classList.toggle('is-open', state.deptPopoverOpen);
                deptToggleBtn.classList.toggle('has-selection', state.requiredDepts.length > 0);
            }
            if (deptTriggerLabel) {
                deptTriggerLabel.textContent =
                    state.requiredDepts.length > 0
                        ? `Departments (${state.requiredDepts.length})`
                        : 'Departments';
            }
            if (deptClearAllBtn) {
                deptClearAllBtn.classList.toggle('hidden', state.requiredDepts.length === 0);
            }

            if (deptPillsWrap) {
                if (!deptRowElements || deptPillsWrap.children.length === 0) {
                    deptRowElements = new Map();
                    deptPillsWrap.innerHTML = '';
                    Object.values(departments).forEach((dept) => {
                        const btn = document.createElement('button');
                        btn.type = 'button';
                        btn.setAttribute('data-dept-code', dept.code);
                        btn.className = `dept-option-row ${getDeptTintClass(dept.code)}`;
                        btn.innerHTML = `
                            <span class="dept-option-left">
                                <span class="dept-pill-badge">+</span>
                                <span class="dept-option-text">
                                    <span class="dept-option-name">${escapeHtml(dept.shortName)}</span>
                                    <span class="dept-option-full">${escapeHtml(dept.name)} &middot; ${escapeHtml(dept.durationMins)}m</span>
                                </span>
                            </span>
                            <span class="dept-option-check" aria-hidden="true">&#10003;</span>
                        `;
                        btn.addEventListener('click', () => {
                            state.feedback = null;
                            const currentlySelected = state.requiredDepts.includes(dept.code);
                            if (currentlySelected) {
                                state.requiredDepts = state.requiredDepts.filter((c) => c !== dept.code);
                            } else {
                                state.requiredDepts = [...state.requiredDepts, dept.code];
                            }
                            renderDeptStrip();
                            renderReorderRow();
                            void computeFromServer();
                        });
                        deptRowElements.set(dept.code, btn);
                        deptPillsWrap.appendChild(btn);
                    });
                }

                Object.values(departments).forEach((dept) => {
                    const btn = deptRowElements.get(dept.code);
                    if (!btn) return;
                    const orderIdx = state.requiredDepts.indexOf(dept.code);
                    const selected = orderIdx !== -1;
                    const nextBadgeText = selected ? String(orderIdx + 1) : '+';

                    btn.classList.toggle('is-selected', selected);
                    btn.setAttribute('aria-pressed', selected ? 'true' : 'false');

                    const badgeEl = btn.querySelector('.dept-pill-badge');
                    if (badgeEl && badgeEl.textContent !== nextBadgeText) {
                        badgeEl.textContent = nextBadgeText;
                        badgeEl.classList.remove('is-popping');
                        void badgeEl.offsetWidth;
                        badgeEl.classList.add('is-popping');
                    }
                });
            }
        }

        function renderReorderRow(options = {}) {
            if (!reorderRow) return;
            const immediate = Boolean(options.immediate);

            if (reorderAnimTimer) {
                window.clearTimeout(reorderAnimTimer);
                reorderAnimTimer = null;
            }

            if (state.requiredDepts.length === 0) {
                const isAlreadyHidden =
                    reorderRow.classList.contains('hidden') || reorderRow.classList.contains('is-collapsed');
                if (immediate || isAlreadyHidden) {
                    reorderRow.classList.add('hidden');
                    reorderRow.classList.remove('is-collapsed');
                    reorderRow.style.height = '';
                    reorderRow.innerHTML = '';
                    return;
                }

                const startH = reorderRow.getBoundingClientRect().height || reorderRow.scrollHeight;
                reorderRow.style.height = `${startH}px`;
                void reorderRow.offsetHeight;
                window.requestAnimationFrame(() => {
                    if (state.requiredDepts.length === 0 && reorderRow) {
                        reorderRow.classList.add('is-collapsed');
                        reorderRow.style.height = '0px';
                    }
                });
                reorderAnimTimer = window.setTimeout(() => {
                    if (state.requiredDepts.length === 0 && reorderRow) {
                        reorderRow.classList.add('hidden');
                        reorderRow.classList.remove('is-collapsed');
                        reorderRow.style.height = '';
                        reorderRow.innerHTML = '';
                    }
                }, 235);
                return;
            }

            const wasCollapsed =
                reorderRow.classList.contains('hidden') || reorderRow.classList.contains('is-collapsed');
            const prevRects = new Map();
            if (!wasCollapsed) {
                reorderRow.querySelectorAll('[data-chip-code]').forEach((el) => {
                    const code = el.getAttribute('data-chip-code');
                    if (code) prevRects.set(code, el.getBoundingClientRect());
                });
            }
            const prevCodes = new Set(prevRects.keys());

            const startH = reorderRow.classList.contains('hidden')
                ? 0
                : reorderRow.getBoundingClientRect().height;

            reorderRow.classList.remove('hidden', 'is-collapsed');
            reorderRow.style.height = 'auto';

            const showOrderHint = state.requiredDepts.length >= 2;
            reorderRow.innerHTML = `<span class="reorder-label">${showOrderHint ? 'Visit Order' : 'Selected Clinic'}</span>`;
            const newlyRenderedChips = [];
            state.requiredDepts.forEach((code, idx) => {
                const deptObj = departments[code];
                const label = (deptObj && deptObj.shortName) || code;
                const isNewChip = !wasCollapsed && !prevCodes.has(code);
                const chip = document.createElement('span');
                chip.setAttribute('data-chip-code', code);
                chip.className = `reorder-chip ${idx === 0 ? 'is-primary' : 'is-light'}${isNewChip ? ' is-chip-entering' : ''}`;
                chip.innerHTML = `
                    ${showOrderHint ? `<span class="reorder-step-badge">${idx + 1}</span>` : ''}
                    <span class="reorder-chip-name">${escapeHtml(label)}</span>
                    ${showOrderHint && idx > 0 ? `<button type="button" class="reorder-arrow-btn" data-move-idx="${idx}" data-move-dir="-1" title="Move earlier">&larr;</button>` : ''}
                    ${showOrderHint && idx < state.requiredDepts.length - 1 ? `<button type="button" class="reorder-arrow-btn" data-move-idx="${idx}" data-move-dir="1" title="Move later">&rarr;</button>` : ''}
                    <button type="button" class="reorder-arrow-btn is-remove" data-remove-dept="${escapeHtml(code)}" title="Remove ${escapeHtml(label)}">&times;</button>
                `;
                reorderRow.appendChild(chip);
                newlyRenderedChips.push({ code, el: chip });
            });

            const endH = reorderRow.scrollHeight;
            if (!immediate && (wasCollapsed || Math.abs(endH - startH) > 1)) {
                if (wasCollapsed) {
                    reorderRow.classList.add('is-collapsed');
                }
                reorderRow.style.height = `${startH}px`;
                void reorderRow.offsetHeight;
                window.requestAnimationFrame(() => {
                    if (state.requiredDepts.length > 0 && reorderRow) {
                        reorderRow.classList.remove('is-collapsed');
                        reorderRow.style.height = `${endH}px`;
                    }
                });
                reorderAnimTimer = window.setTimeout(() => {
                    if (state.requiredDepts.length > 0 && reorderRow) {
                        reorderRow.style.height = '';
                    }
                }, 240);
            } else {
                reorderRow.style.height = '';
            }

            // FLIP glide for surviving chips changing order/position
            if (!wasCollapsed && prevRects.size > 0) {
                const moving = [];
                newlyRenderedChips.forEach(({ code, el }) => {
                    const prev = prevRects.get(code);
                    if (!prev) return;
                    const next = el.getBoundingClientRect();
                    const dx = prev.left - next.left;
                    const dy = prev.top - next.top;
                    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
                        el.style.transition = 'none';
                        el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
                        moving.push(el);
                    }
                });
                if (moving.length > 0) {
                    void reorderRow.offsetWidth;
                    window.requestAnimationFrame(() => {
                        moving.forEach((el) => {
                            el.style.transition = 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)';
                            el.style.transform = 'translate3d(0, 0, 0)';
                        });
                        window.setTimeout(() => {
                            moving.forEach((el) => {
                                el.style.transition = '';
                                el.style.transform = '';
                            });
                        }, 250);
                    });
                }
            }

            reorderRow.querySelectorAll('[data-move-idx]').forEach((btn) => {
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

            reorderRow.querySelectorAll('[data-remove-dept]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const code = btn.getAttribute('data-remove-dept');
                    state.requiredDepts = state.requiredDepts.filter((c) => c !== code);
                    renderDeptStrip();
                    renderReorderRow();
                    void computeFromServer();
                });
            });
        }

        function buildCleanExplanationHtml() {
            const dayInfo = weekDays[state.selectedDayIndex] || weekDays[0] || { fullDate: 'Selected Day' };
            const arrivalLabel = formatMins12h(state.arrivalMins);
            const hasDepts = state.requiredDepts.length > 0;

            function nCrCount(nVal, rVal) {
                if (rVal < 0 || rVal > nVal) return 0;
                if (rVal === 0 || rVal === nVal) return 1;
                const k = Math.min(rVal, nVal - rVal);
                let res = 1;
                for (let i = 1; i <= k; i++) {
                    res = (res * (nVal - k + i)) / i;
                }
                return Math.round(res);
            }

            function buildRecoveryBreakdownHtml(requestedDepts, arrivalStr) {
                const sep = state.separateBookingOptions || null;
                const availDepts = (sep && Array.isArray(sep.availableDepts)) ? sep.availableDepts : [];
                const unavailDepts = (sep && Array.isArray(sep.unavailableDepts)) ? sep.unavailableDepts : [];
                const partialPlan = sep && sep.partialPlan ? sep.partialPlan : null;
                const altDays = Array.isArray(state.alternativeDays) ? state.alternativeDays : [];
                const totalReq = requestedDepts.length;
                const availCount = availDepts.length;

                const statusChips = [
                    ...availDepts.map(
                        (d) => `<span class="explain-clinic-chip is-open-chip"><span>${escapeHtml(d.deptShortName)}: <strong>${escapeHtml(d.openCount)} open</strong></span></span>`
                    ),
                    ...unavailDepts.map(
                        (u) => `<span class="explain-clinic-chip is-unavailable-chip"><span>${escapeHtml(u.deptShortName)}: <strong>${u.reason === 'taken' ? 'Taken' : u.reason === 'closed' ? 'Closed' : 'None left'}</strong></span></span>`
                    ),
                ].join('');

                let subsetBodyHtml = '';
                let subsetFormulaExpr = '';
                let subsetBadge = 'No Subset';

                if (availCount >= 2) {
                    const subsetSize = partialPlan && Array.isArray(partialPlan.deptOrder)
                        ? partialPlan.deptOrder.length
                        : Math.min(availCount, Math.max(2, totalReq - 1));
                    const testedCombos = nCrCount(availCount, subsetSize);
                    const slotProduct = availDepts.map((d) => `${d.openCount} (${d.deptShortName})`).join(' × ');
                    subsetBadge = partialPlan
                        ? `${subsetSize} of ${totalReq} Match`
                        : `${availCount} Open · Collide`;

                    subsetFormulaExpr =
                        availCount < totalReq
                            ? `Open clinics m = ${availCount} of ${totalReq} → C(${availCount}, ${subsetSize}) = ${testedCombos} subset${testedCombos === 1 ? '' : 's'} checked via P(n, ${subsetSize}) & W${subsetSize}`
                            : `All ${totalReq} overlap → Step down s = ${subsetSize}: C(${availCount}, ${subsetSize}) = ${testedCombos} subset${testedCombos === 1 ? '' : 's'} checked via P(n, ${subsetSize}) & W${subsetSize}`;

                    if (partialPlan && partialPlan.schedule) {
                        const pSteps = partialPlan.schedule.steps || [];
                        const pChain = pSteps.map((st) => `${st.deptShortName} (${st.timeLabel})`).join(' → ');
                        subsetBodyHtml = `
                            <p class="explain-step-copy">
                                ${availCount < totalReq ? `Because only <strong>${escapeHtml(availCount)} of your ${escapeHtml(totalReq)}</strong> chosen clinics still have open unbooked windows today` : `Because all <strong>${escapeHtml(totalReq)}</strong> clinics cannot fit on the same day without overlapping each other`}, the planner doesn&rsquo;t just give up. Instead, it steps down to groups of <strong>${escapeHtml(subsetSize)} clinics</strong> from the ones that <em>are</em> open (${escapeHtml(slotProduct)}), tests every valid visiting order, and measures the hallway waiting time so you can still knock out most of your checkups today.
                            </p>
                            <div class="explain-formula-box">
                                <div class="explain-formula-label">Partial Subset Check &middot; C(m, s) + Wait Recurrence</div>
                                <div class="explain-formula-math tabular-nums">${escapeHtml(subsetFormulaExpr)}</div>
                                <div class="explain-formula-meaning">In plain English: out of ${escapeHtml(availCount)} open clinics, test all ${escapeHtml(testedCombos)} smaller ${escapeHtml(subsetSize)}-clinic group${testedCombos === 1 ? '' : 's'} and pick the fastest overlap-free route.</div>
                            </div>
                            <div class="explain-recovery-result">
                                <div class="explain-recovery-meta">
                                    <strong>${escapeHtml(partialPlan.summaryLabel)}</strong>
                                    <span class="status-pill is-blue tabular-nums">${partialPlan.schedule.totalWaitMins === 0 ? '0m wait' : `${escapeHtml(partialPlan.schedule.totalWaitMins)}m wait`} &middot; Ends ${escapeHtml(partialPlan.schedule.finishLabel)}</span>
                                </div>
                                <div class="explain-recovery-chain tabular-nums">${escapeHtml(pChain)}</div>
                                <div class="explain-inline-cta">
                                    <button type="button" class="btn-soft-blue-sm" data-explain-apply-partial>
                                        Check &amp; Apply ${escapeHtml(partialPlan.deptLabels.join(' + '))}
                                    </button>
                                </div>
                            </div>
                        `;
                    } else {
                        subsetBodyHtml = `
                            <p class="explain-step-copy">
                                Even when stepping down to smaller groups of <strong>${escapeHtml(subsetSize)} clinics</strong> (testing all <strong>C(${escapeHtml(availCount)}, ${escapeHtml(subsetSize)}) = ${escapeHtml(testedCombos)}</strong> subset${testedCombos === 1 ? '' : 's'} across ${escapeHtml(slotProduct)}), the remaining slots still happen at overlapping clock hours &mdash; so the planner offers each open slot individually instead.
                            </p>
                            <div class="explain-formula-box">
                                <div class="explain-formula-label">Partial Subset Check</div>
                                <div class="explain-formula-math tabular-nums">${escapeHtml(subsetFormulaExpr)} &rarr; 0 non-overlapping pairs</div>
                            </div>
                        `;
                    }
                } else if (availCount === 1) {
                    const solo = availDepts[0];
                    subsetBadge = `1 of ${totalReq} Open`;
                    subsetFormulaExpr = `m = 1 open clinic (${solo.openCount} slot${solo.openCount === 1 ? '' : 's'}) < 2 required for pairing → pick min(Start₁ − ${arrivalStr})`;
                    subsetBodyHtml = `
                        <p class="explain-step-copy">
                            You need at least 2 open clinics on the same day to pair stops together. Today only <strong>1 of your ${escapeHtml(totalReq)}</strong> selected clinics (${escapeHtml(solo.deptShortName)}) still has open windows, so pairing is skipped and its earliest open window (${escapeHtml(solo.firstTimeRange)} with Dr. ${escapeHtml(solo.doctorName)}) is offered directly.
                        </p>
                        <div class="explain-formula-box">
                            <div class="explain-formula-label">Single-Clinic Fallback</div>
                            <div class="explain-formula-math tabular-nums">${escapeHtml(subsetFormulaExpr)}</div>
                        </div>
                    `;
                } else {
                    subsetBadge = `0 of ${totalReq} Open`;
                    subsetFormulaExpr = `m = 0 open clinics on this day → subset search skipped, scanning remaining dates`;
                    subsetBodyHtml = `
                        <p class="explain-step-copy">
                            Once taken and closed windows at or after ${escapeHtml(arrivalStr)} are filtered out, <strong>0 of your ${escapeHtml(totalReq)}</strong> chosen clinics have open slots left today. Because nothing can be paired locally, the engine immediately moves on to scan the rest of the 7-day calendar.
                        </p>
                        <div class="explain-formula-box">
                            <div class="explain-formula-label">Pre-Check Exclusion</div>
                            <div class="explain-formula-math tabular-nums">${escapeHtml(subsetFormulaExpr)}</div>
                        </div>
                    `;
                }

                const altDaysRowsHtml = altDays.length > 0
                    ? `
                        <div class="explain-alt-days-list">
                            ${altDays
                                .slice(0, 4)
                                .map(
                                    (d) => `
                                <button type="button" class="explain-alt-day-row" data-explain-switch-day="${escapeHtml(d.dayIndex)}">
                                    <span class="explain-alt-day-top">
                                        <strong>${escapeHtml(d.fullDate)}</strong>
                                        <span class="status-pill is-blue tabular-nums">${d.totalWaitMins === 0 ? '0m wait' : `${escapeHtml(d.totalWaitMins)}m wait`} &middot; Ends ${escapeHtml(d.finishLabel)}</span>
                                    </span>
                                    <span class="explain-alt-day-sub tabular-nums">${escapeHtml(d.stopSummary)}</span>
                                </button>
                            `
                                )
                                .join('')}
                        </div>
                    `
                    : `<p class="explain-step-copy">None of the remaining ${escapeHtml(Math.max(0, weekDays.length - 1))} days have a conflict-free full route for all ${escapeHtml(totalReq)} clinics after ${escapeHtml(arrivalStr)}.</p>`;

                return `
                    <section class="explain-stage-card is-stage-recovery">
                        <div class="explain-stage-head">
                            <div class="explain-stage-title-wrap">
                                <span class="explain-stage-icon">${algoIconSvg('shuffle', 'icon-sm')}</span>
                                <div>
                                    <span class="explain-stage-kicker">Fallback A &middot; Partial Subset Recovery</span>
                                    <h4 class="explain-stage-title">Rescue What Can Still Fit Today (${escapeHtml(availCount)}/${escapeHtml(totalReq)} Open)</h4>
                                </div>
                            </div>
                            <span class="explain-stage-badge">${escapeHtml(subsetBadge)}</span>
                        </div>
                        ${statusChips ? `<div class="explain-clinic-chips">${statusChips}</div>` : ''}
                        ${subsetBodyHtml}
                    </section>

                    <section class="explain-stage-card is-stage-fcp">
                        <div class="explain-stage-head">
                            <div class="explain-stage-title-wrap">
                                <span class="explain-stage-icon">${algoIconSvg('calendar', 'icon-sm')}</span>
                                <div>
                                    <span class="explain-stage-kicker">Fallback B &middot; 7-Day Calendar Rescan</span>
                                    <h4 class="explain-stage-title">How Better Alternative Dates Are Found</h4>
                                </div>
                            </div>
                            <span class="explain-stage-badge tabular-nums">${escapeHtml(altDays.length)} ${altDays.length === 1 ? 'date fits' : 'dates fit'}</span>
                        </div>
                        <p class="explain-step-copy">
                            Just like checking tomorrow if your favorite store is sold out today, the planner automatically runs the exact same 4-stage check on every other day of the week. For each day <em>d</em>, it checks whether all <strong>${escapeHtml(totalReq)} clinics</strong> have open slots after <strong>${escapeHtml(arrivalStr)}</strong>, removes overlaps, measures hallway wait times, and sorts the winning dates from shortest wait to longest.
                        </p>
                        <div class="explain-formula-box">
                            <div class="explain-formula-label">Cross-Day Selection Rule</div>
                            <div class="explain-formula-math tabular-nums">&forall; day d &ne; current (n<sub>d,i</sub> &ge; 1): keep valid P(n<sub>d</sub>, ${escapeHtml(totalReq)}) &rarr; sort by min(W<sub>${escapeHtml(totalReq)}</sub>), earliest End<sub>${escapeHtml(totalReq)}</sub></div>
                            <div class="explain-formula-meaning">In plain English: test every other day where all chosen clinics are open, throw out overlapping times, and show the day with the shortest wait and earliest finish time first.</div>
                        </div>
                        ${altDaysRowsHtml}
                    </section>
                `;
            }

            if (!hasDepts) {
                return `
                    <div class="explain-stack">
                        <div class="explain-hero-card is-highlight">
                            <div class="explain-hero-top">
                                <div class="explain-hero-id">
                                    <span class="explain-hero-icon">${algoIconSvg('sparkles', 'icon-sm')}</span>
                                    <div>
                                        <div class="explain-hero-eyebrow">Plain-English Guide &middot; How the Scheduler Thinks</div>
                                        <div class="explain-hero-title">How we turn multiple hospital visits into one calm, fast trip</div>
                                    </div>
                                </div>
                            </div>
                            <p class="explain-hero-desc">
                                Suppose you visit UP-PGH on <strong>${escapeHtml(dayInfo.fullDate)}</strong> needing two or three procedures in one day &mdash; for example, a <strong>Blood Lab</strong>, an <strong>X-Ray</strong>, and a <strong>Doctor Consultation</strong>. If you just book slots one by one, it is easy to accidentally overlap two appointments at the same time, or end up sitting in a hallway for hours between stops. Even swapping the order of two clinics (doing X-Ray <em>before</em> Lab instead of Lab <em>before</em> X-Ray) can turn a 3-hour wait into a 0-minute walk-in!
                            </p>
                            <p class="explain-hero-desc">
                                To solve this automatically, our planner runs a <strong>5-stage step-by-step pipeline</strong>. Select any clinics from <strong>Departments</strong> above whenever you want to watch these exact steps run live on your real slots &mdash; or read the full plain-English walkthrough below.
                            </p>
                            <div class="explain-decoder-grid">
                                <div class="explain-decoder-item">
                                    <span class="explain-decoder-term">r = Clinics You Picked</span>
                                    <span class="explain-decoder-desc">How many departments you want to finish in one trip (e.g., r = 3 for Lab + X-Ray + Consult).</span>
                                </div>
                                <div class="explain-decoder-item">
                                    <span class="explain-decoder-term">n = Usable Open Slots</span>
                                    <span class="explain-decoder-desc">Total unbooked windows left across those clinics at or after you arrive (taken/closed slots excluded).</span>
                                </div>
                                <div class="explain-decoder-item">
                                    <span class="explain-decoder-term">Start<sub>k</sub> &amp; End<sub>k</sub> = Clock Times</span>
                                    <span class="explain-decoder-desc">When stop #k starts and finishes (Start + duration). You cannot enter stop #k until stop #k&minus;1 ends.</span>
                                </div>
                                <div class="explain-decoder-item">
                                    <span class="explain-decoder-term">W<sub>k</sub> = Running Wait Time</span>
                                    <span class="explain-decoder-desc">Total minutes spent waiting from arrival up through stop #k. Our goal is to make final W<sub>r</sub> as small as possible.</span>
                                </div>
                            </div>
                        </div>

                        <div class="explain-stage-list">
                            <section class="explain-stage-card is-stage-fcp">
                                <div class="explain-stage-head">
                                    <div class="explain-stage-title-wrap">
                                        <span class="explain-stage-icon">${algoIconSvg('layers', 'icon-sm')}</span>
                                        <div>
                                            <span class="explain-stage-kicker">Stage 01 &middot; Counting All Raw Options</span>
                                            <h4 class="explain-stage-title">Fundamental Counting Principle (FCP)</h4>
                                        </div>
                                    </div>
                                    <span class="explain-stage-badge">n<sub>1</sub> &times; n<sub>2</sub> &times; &hellip; &times; n<sub>r</sub></span>
                                </div>
                                <div class="explain-analogy-box">
                                    <span class="explain-analogy-label">Everyday Analogy</span>
                                    <p class="explain-analogy-text">
                                        Imagine picking an outfit from <strong>2 shirts</strong>, <strong>2 pairs of pants</strong>, and <strong>3 pairs of shoes</strong>. You have 2 &times; 2 &times; 3 = 12 possible outfits. Hospital slots work the same way when you pick one time slot from each clinic.
                                    </p>
                                </div>
                                <ul class="explain-detail-list">
                                    <li><strong>First, clean up the pool:</strong> Any slot already booked/approved for another patient, marked closed, or starting before your arrival time is thrown out right away. If a clinic has 0 slots left, the planner catches it immediately.</li>
                                    <li><strong>Multiply to see the full map:</strong> Say Lab has 2 open slots, X-Ray has 2, and Consult has 3. Multiplying <strong>2 &times; 2 &times; 3 = 12</strong> tells us there are 12 raw ways to pick one slot from each clinic before we check the clock.</li>
                                </ul>
                                <div class="explain-formula-box">
                                    <div class="explain-formula-label">Formula in Plain Words</div>
                                    <div class="explain-formula-math tabular-nums">Total Raw Pairings = (Open in Clinic 1) &times; (Open in Clinic 2) &times; &hellip; &times; (Open in Clinic r)</div>
                                    <div class="explain-formula-meaning">Gives the exact size of the starting pool so no legitimate appointment combination can ever be overlooked.</div>
                                </div>
                            </section>

                            <section class="explain-stage-card is-stage-perm">
                                <div class="explain-stage-head">
                                    <div class="explain-stage-title-wrap">
                                        <span class="explain-stage-icon">${algoIconSvg('shuffle', 'icon-sm')}</span>
                                        <div>
                                            <span class="explain-stage-kicker">Stage 02 &middot; Testing Order &amp; Removing Overlaps</span>
                                            <h4 class="explain-stage-title">Combinations &amp; Permutations</h4>
                                        </div>
                                    </div>
                                    <span class="explain-stage-badge">P(n, r) &amp; C(n, r)</span>
                                </div>
                                <div class="explain-analogy-box">
                                    <span class="explain-analogy-label">Why Order Changes Everything</span>
                                    <p class="explain-analogy-text">
                                        Putting 3 errands on a checklist (<strong>Combination</strong>) is different from deciding which errand to do 1st, 2nd, and 3rd (<strong>Permutation</strong>). You cannot walk into an 8:20 AM X-Ray <em>before</em> an 8:00 AM Blood Lab &mdash; even though doing Lab at 8:00 AM and X-Ray at 8:20 AM works perfectly!
                                    </p>
                                </div>
                                <ul class="explain-detail-list">
                                    <li><strong>Combinations C(n, r):</strong> Counts how many unordered sets of <em>r</em> slots exist out of <em>n</em> total open slots (for example, choosing any 3 slots out of 7 open windows gives C(7, 3) = 35 groups).</li>
                                    <li><strong>Permutations P(n, r):</strong> Expands each group into every visiting order (3! = 6 orders per group, so 35 &times; 6 = 210 ordered timelines).</li>
                                    <li><strong>Overlap Pruning:</strong> The engine checks every timeline against the clock and throws out any route where a slot starts before the previous slot ends, or where a slot belongs to the wrong clinic step.</li>
                                </ul>
                                <div class="explain-formula-box">
                                    <div class="explain-formula-label">Formula in Plain Words</div>
                                    <div class="explain-formula-math tabular-nums">P(n, r) = n! / (n &minus; r)! &nbsp;&middot;&nbsp; C(n, r) = P(n, r) / r! &nbsp;&middot;&nbsp; Keep only if End<sub>k&minus;1</sub> &le; Start<sub>k</sub></div>
                                    <div class="explain-formula-meaning">P(n, r) tests all ordered routes; dividing by r! gives unordered groups C(n, r); only non-overlapping timelines survive.</div>
                                </div>
                            </section>

                            <section class="explain-stage-card is-stage-rec">
                                <div class="explain-stage-head">
                                    <div class="explain-stage-title-wrap">
                                        <span class="explain-stage-icon">${algoIconSvg('clock', 'icon-sm')}</span>
                                        <div>
                                            <span class="explain-stage-kicker">Stage 03 &middot; Measuring Hallway Waiting Minutes</span>
                                            <h4 class="explain-stage-title">Queue Wait Recurrence (Step-by-Step Relay)</h4>
                                        </div>
                                    </div>
                                    <span class="explain-stage-badge">W<sub>k</sub> = W<sub>k&minus;1</sub> + gap</span>
                                </div>
                                <div class="explain-analogy-box">
                                    <span class="explain-analogy-label">Concrete Walkthrough (8:00 AM Arrival)</span>
                                    <p class="explain-analogy-text">
                                        Suppose you arrive at <strong>8:00 AM</strong>:
                                        <br />&bull; <strong>Stop 1 (Blood Lab 8:00&ndash;8:15 AM):</strong> Starts right when you arrive &rarr; <strong>0m wait</strong>. Running total W<sub>1</sub> = 0m.
                                        <br />&bull; <strong>Stop 2 (X-Ray 8:20&ndash;8:40 AM):</strong> Lab ends at 8:15, X-Ray starts at 8:20 &rarr; <strong>+5m hallway gap</strong>. W<sub>2</sub> = 0 + 5 = 5m.
                                        <br />&bull; <strong>Stop 3 (Consult 8:45&ndash;9:15 AM):</strong> X-Ray ends at 8:40, Consult starts at 8:45 &rarr; <strong>+5m hallway gap</strong>. W<sub>3</sub> = 5 + 5 = <strong>10m total wait!</strong>
                                    </p>
                                </div>
                                <ul class="explain-detail-list">
                                    <li><strong>How Recursion works:</strong> Each stop takes the finish time of the previous stop, finds the idle gap until the next appointment starts, and adds that gap onto the running wait total.</li>
                                    <li><strong>How the winner is chosen:</strong> After scoring every clean timeline this way, the planner ranks them by <strong>smallest total wait first</strong>, then earliest finish time, so you get home as soon as possible.</li>
                                </ul>
                                <div class="explain-formula-box">
                                    <div class="explain-formula-label">Formula in Plain Words</div>
                                    <div class="explain-formula-math tabular-nums">W<sub>k</sub> = W<sub>k&minus;1</sub> + max(0, Start<sub>k</sub> &minus; End<sub>k&minus;1</sub>)</div>
                                    <div class="explain-formula-meaning">Running wait after stop k = wait built up so far (W<sub>k&minus;1</sub>) + idle minutes waiting between stop k&minus;1 ending and stop k starting.</div>
                                </div>
                            </section>

                            <section class="explain-stage-card is-stage-ind">
                                <div class="explain-stage-head">
                                    <div class="explain-stage-title-wrap">
                                        <span class="explain-stage-icon">${algoIconSvg('shield', 'icon-sm')}</span>
                                        <div>
                                            <span class="explain-stage-kicker">Stage 04 &middot; Proving Nothing Was Missed</span>
                                            <h4 class="explain-stage-title">Mathematical Induction (The Safety Audit)</h4>
                                        </div>
                                    </div>
                                    <span class="explain-stage-badge">End<sub>k&minus;1</sub> &le; Start<sub>k</sub></span>
                                </div>
                                <div class="explain-analogy-box">
                                    <span class="explain-analogy-label">Why We Double-Check With Induction</span>
                                    <p class="explain-analogy-text">
                                        Think of dominoes standing in a line: if the first domino is safe and every domino cleanly follows the one before it, the whole row is guaranteed safe no matter how many clinics you book (1 clinic, 3 clinics, or all 5!).
                                    </p>
                                </div>
                                <ul class="explain-detail-list">
                                    <li><strong>Base Case (Stop #1):</strong> Confirms your first appointment never starts before your arrival time, so initial wait w<sub>1</sub> &ge; 0.</li>
                                    <li><strong>Inductive Step (Every Next Stop):</strong> Confirms every clinic begins at or after the previous one ends (End<sub>k&minus;1</sub> &le; Start<sub>k</sub>), proving zero double-booking and ensuring wait never turns negative.</li>
                                    <li><strong>Zero-Delay Guarantee:</strong> Proves that adding all separate gaps (w<sub>1</sub> + w<sub>2</sub> + &hellip; + w<sub>r</sub>) equals W<sub>r</sub> exactly, and that 0-minute waits only happen when every door connects back-to-back with zero gaps.</li>
                                </ul>
                                <div class="explain-formula-box">
                                    <div class="explain-formula-label">Audit Check</div>
                                    <div class="explain-formula-math tabular-nums">W<sub>r</sub> = w<sub>1</sub> + w<sub>2</sub> + &hellip; + w<sub>r</sub> &nbsp;&amp;&nbsp; W<sub>r</sub> = 0 &hArr; Start<sub>k</sub> = End<sub>k&minus;1</sub> for all k</div>
                                    <div class="explain-formula-meaning">Guarantees the total waiting time shown on screen is mathematically exact and completely conflict-free.</div>
                                </div>
                            </section>

                            <section class="explain-stage-card is-stage-recovery">
                                <div class="explain-stage-head">
                                    <div class="explain-stage-title-wrap">
                                        <span class="explain-stage-icon">${algoIconSvg('calendar', 'icon-sm')}</span>
                                        <div>
                                            <span class="explain-stage-kicker">Stage 05 &middot; What Happens If a Clinic Is Full</span>
                                            <h4 class="explain-stage-title">Automatic Backup Plans (Subsets &amp; 7-Day Rescan)</h4>
                                        </div>
                                    </div>
                                    <span class="explain-stage-badge">C(m, s) + 7d Scan</span>
                                </div>
                                <div class="explain-analogy-box">
                                    <span class="explain-analogy-label">Real-Life Backup Plan</span>
                                    <p class="explain-analogy-text">
                                        If you wanted Blood Lab, X-Ray, and Consult today, but Consult is already fully booked, you don&rsquo;t want a dead-end error message. A helpful assistant either books Lab + X-Ray today or tells you which other day this week has all three open!
                                    </p>
                                </div>
                                <ul class="explain-detail-list">
                                    <li><strong>Fallback A &mdash; Partial Subsets C(m, s):</strong> Looks at the <em>m</em> clinics that <em>do</em> still have open windows today and runs Stages 1&ndash;4 on smaller groups (like 2 of 3 clinics) to find the fastest partial visit.</li>
                                    <li><strong>Fallback B &mdash; 7-Day Calendar Scan:</strong> Re-runs Stages 1&ndash;4 across the rest of the week so you can jump to the nearest date where all chosen clinics fit with minimal waiting.</li>
                                </ul>
                            </section>
                        </div>

                        <div class="explain-checks-footer">
                            <button type="button"
                                    id="modal-inline-validation-toggle"
                                    aria-expanded="${state.showValidationDrawer ? 'true' : 'false'}"
                                    class="algo-expand-btn ${state.showValidationDrawer ? 'is-open' : ''}">
                                <span class="algo-expand-btn-left">
                                    <span>${state.showValidationDrawer ? 'Hide Rule Checks' : 'Test Clinic Rules & Validation'}</span>
                                </span>
                                ${chevronSvg()}
                            </button>
                            ${state.showValidationDrawer ? buildModalValidationDrawerHtml() : ''}
                        </div>
                    </div>
                `;
            }

            if (state.loading) {
                return `
                    <div class="explain-stack">
                        <div class="explain-hero-card is-highlight">
                            <div class="explain-hero-id">
                                <span class="explain-hero-icon">${algoIconSvg('sparkles', 'icon-sm')}</span>
                                <div>
                                    <div class="explain-hero-eyebrow">Computing Live Breakdown</div>
                                    <div class="explain-hero-title">Applying combinatorics &amp; wait recurrence for ${escapeHtml(dayInfo.fullDate)}&hellip;</div>
                                </div>
                            </div>
                            <p class="explain-hero-desc">Evaluating open slots, testing clinic visit orders, removing clock overlaps, and measuring minute-by-minute hallway gaps.</p>
                        </div>
                    </div>
                `;
            }

            const e1 = state.engine1;
            const e2 = state.engine2;

            if (!e1 || e1.status === 'ERROR') {
                const sep = state.separateBookingOptions;
                const unavailable = (sep && Array.isArray(sep.unavailableDepts)) ? sep.unavailableDepts : [];
                const statusChips = unavailable.length > 0
                    ? `<div class="explain-clinic-chips">${unavailable
                          .map(
                              (u) => `
                            <span class="explain-clinic-chip is-unavailable-chip">
                                <span>${escapeHtml(u.deptShortName)}: <strong>${u.reason === 'taken' ? 'Taken (Approved)' : u.reason === 'closed' ? 'Closed' : 'None after arrival'}</strong></span>
                            </span>`
                          )
                          .join('')}</div>`
                    : '';

                return `
                    <div class="explain-stack">
                        <div class="modal-validation-strip is-error">
                            <span><strong>Incomplete Selection:</strong> ${escapeHtml(state.availabilityNotice || (e1 && e1.errorMessage) || 'Please adjust your clinic selection.')}</span>
                            <span class="status-pill is-red">Check Availability</span>
                        </div>
                        <section class="explain-stage-card is-stage-ind">
                            <div class="explain-stage-head">
                                <div class="explain-stage-title-wrap">
                                    <span class="explain-stage-icon">${algoIconSvg('shield', 'icon-sm')}</span>
                                    <div>
                                        <span class="explain-stage-kicker">Pre-Check Guard &middot; Why the Full Trip Paused</span>
                                        <h4 class="explain-stage-title">Not Enough Open Slots Left Today</h4>
                                    </div>
                                </div>
                                <span class="explain-stage-badge">Stopped Early</span>
                            </div>
                            ${statusChips}
                            <p class="explain-step-copy">
                                Before building a multi-stop schedule, the planner removes any slot that has already been taken/approved by another patient, closed by the clinic, or scheduled earlier than your arrival time (<strong>${escapeHtml(arrivalLabel)}</strong>). Right now, you asked for <strong>r = ${escapeHtml(e1 ? e1.requiredCount : 0)} clinics</strong>, but only <strong>n = ${escapeHtml(e1 ? e1.eligibleSlotCount : 0)} usable open slot${(e1 && e1.eligibleSlotCount === 1) ? '' : 's'}</strong> remain (or a required clinic has 0 open windows). Just like you cannot fit 3 separate errands into 1 open time window, the full route pauses safely and immediately checks the backup options below.
                            </p>
                            <div class="explain-formula-box">
                                <div class="explain-formula-label">Pre-Check Rule</div>
                                <div class="explain-formula-math tabular-nums">Selected Clinics (r = ${escapeHtml(e1 ? e1.requiredCount : 0)}) &le; Open Unbooked Slots (n = ${escapeHtml(e1 ? e1.eligibleSlotCount : 0)})</div>
                                <div class="explain-formula-meaning">Every chosen clinic needs at least one open window on this day before multi-stop pairing can succeed.</div>
                            </div>
                        </section>
                        ${buildRecoveryBreakdownHtml(state.requiredDepts, arrivalLabel)}
                        <div class="explain-checks-footer">
                            <button type="button"
                                    id="modal-inline-validation-toggle"
                                    aria-expanded="${state.showValidationDrawer ? 'true' : 'false'}"
                                    class="algo-expand-btn ${state.showValidationDrawer ? 'is-open' : ''}">
                                <span class="algo-expand-btn-left">
                                    <span>${state.showValidationDrawer ? 'Hide Rule Checks' : 'Test Clinic Rules & Validation'}</span>
                                </span>
                                ${chevronSvg()}
                            </button>
                            ${state.showValidationDrawer ? buildModalValidationDrawerHtml() : ''}
                        </div>
                    </div>
                `;
            }

            const activeSeq = getActiveSequence();
            const isSuccess = Boolean(activeSeq);
            const activeSug = getActiveSuggestion();
            const activeE1 =
                state.requiredDepts.length >= 2 && activeSug && activeSug.engine1Summary
                    ? { ...e1, ...activeSug.engine1Summary }
                    : e1;

            const fmt = (value) => Number(value).toLocaleString('en-US');
            const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
            const n = activeE1.eligibleSlotCount;
            const r = activeE1.requiredCount;
            const rFact = r <= 1 ? 1 : Array.from({ length: r }, (_, idx) => idx + 1).reduce((acc, cur) => acc * cur, 1);

            const deptOrder =
                state.requiredDepts.length >= 2 && activeSug && Array.isArray(activeSug.deptOrder) && activeSug.deptOrder.length > 0
                    ? activeSug.deptOrder
                    : state.requiredDepts;

            const clinicSlotBreakdown = deptOrder.map((code) => {
                const count = availableSlots.filter(
                    (s) =>
                        isSlotOpenAndBookable(s) &&
                        s.dayIndex === state.selectedDayIndex &&
                        s.deptCode === code &&
                        s.startMins >= state.arrivalMins &&
                        (state.selectedDoctor === 'ALL' || s.doctorName === state.selectedDoctor)
                ).length;
                const deptObj = departments[code];
                return {
                    code,
                    shortName: (deptObj && deptObj.shortName) || code,
                    count,
                };
            });

            const computedFcpFromBreakdown = clinicSlotBreakdown.reduce((acc, item) => acc * item.count, 1);
            const fcpFormulaLine =
                clinicSlotBreakdown.length > 0 && computedFcpFromBreakdown === activeE1.fcpTotal
                    ? `${clinicSlotBreakdown.map((item) => `${item.count} (${item.shortName})`).join(' × ')} = ${fmt(activeE1.fcpTotal)} pairings`
                    : activeE1.fcpCalculation;

            const clinicChipsHtml = clinicSlotBreakdown
                .map(
                    (item, idx) => `
                    <span class="explain-clinic-chip ${getDeptTintClass(item.code)}">
                        <span class="explain-clinic-step">${idx + 1}</span>
                        <span>${escapeHtml(item.shortName)}: <strong class="tabular-nums">${escapeHtml(item.count)}</strong> open</span>
                    </span>
                `
                )
                .join('');

            const chainText = isSuccess
                ? (activeSeq.steps || []).map((st) => `${st.deptShortName || st.deptCode} (${st.timeLabel})`).join(' → ')
                : state.availabilityNotice || 'No overlap-free route on this day';

            const steps = isSuccess ? activeSeq.steps || [] : [];
            const traceItemsHtml = isSuccess
                ? steps
                      .map((st, idx) => {
                          const prevEndMins =
                              idx === 0
                                  ? state.arrivalMins
                                  : (Number(steps[idx - 1].startMins) || 0) + (Number(steps[idx - 1].durationMins) || 30);
                          const prevWaitMins = idx === 0 ? 0 : Number(steps[idx - 1].cumulativeWaitMins) || 0;
                          const prevLabel = idx === 0 ? `${arrivalLabel} arrival` : `${formatMins12h(prevEndMins)} stop #${idx} end`;
                          const startLabel = formatMins12h(st.startMins);
                          const calcExpr = `max(0, ${startLabel} − ${prevLabel}) = ${st.stepWaitMins}m`;
                          const recExpr =
                              idx === 0
                                  ? `W₁ = 0m + ${st.stepWaitMins}m = ${st.cumulativeWaitMins}m`
                                  : `W${st.stepNumber} = ${prevWaitMins}m + ${st.stepWaitMins}m = ${st.cumulativeWaitMins}m`;

                          return `
                            <div class="explain-trace-row">
                                <span class="explain-trace-stop tabular-nums">${escapeHtml(st.stepNumber)}</span>
                                <div class="explain-trace-info">
                                    <div class="explain-trace-name">${escapeHtml(st.deptShortName || st.deptCode)} &middot; <span class="tabular-nums">${escapeHtml(st.timeRange || st.timeLabel)}</span></div>
                                    <div class="explain-trace-math tabular-nums">${escapeHtml(calcExpr)}</div>
                                    <div class="explain-trace-rec tabular-nums">${escapeHtml(recExpr)}</div>
                                </div>
                                <span class="explain-trace-total tabular-nums">${st.stepWaitMins === 0 ? '0m gap' : `+${escapeHtml(st.stepWaitMins)}m`}</span>
                            </div>
                          `;
                      })
                      .join('')
                : `<p class="explain-step-copy">No conflict-free timeline exists on this day (${activeE1.fcpTotal === 0 ? 'at least one chosen clinic has 0 open slots after taken bookings' : 'every ordering overlaps in time'}), so the engine skips full-chain wait recurrence and evaluates partial subsets and alternative dates below.</p>`;

            const check = (activeSeq && activeSeq.inductionCheck) || {};
            const firstStep = steps[0] || null;
            const sumExpr = steps.length > 0 ? steps.map((st) => `${st.stepWaitMins}m`).join(' + ') : '0m';

            const verifyRows = isSuccess
                ? steps
                      .map((st, idx) => {
                          const prevEndMins =
                              idx === 0
                                  ? state.arrivalMins
                                  : (Number(steps[idx - 1].startMins) || 0) + (Number(steps[idx - 1].durationMins) || 30);
                          const boundExpr = `${formatMins12h(prevEndMins)} ≤ ${formatMins12h(st.startMins)}`;
                          return `
                            <tr>
                                <td class="tabular-nums"><strong>#${escapeHtml(st.stepNumber)}</strong></td>
                                <td>
                                    <div class="explain-table-clinic">${escapeHtml(st.deptShortName || st.deptCode)}</div>
                                    <div class="explain-table-time tabular-nums">${escapeHtml(st.timeRange || st.timeLabel)}</div>
                                </td>
                                <td class="tabular-nums"><span class="explain-bound-ok">${escapeHtml(boundExpr)}</span></td>
                                <td class="tabular-nums">+${escapeHtml(st.stepWaitMins)}m &rarr; <strong>${escapeHtml(st.cumulativeWaitMins)}m</strong></td>
                            </tr>
                          `;
                      })
                      .join('')
                : '';

            const reorderedNotice =
                state.requiredDepts.length >= 2 && activeSug && !activeSug.isExactUserOrder
                    ? `Order adjusted to <strong>${escapeHtml(deptOrder.map((c) => (departments[c] && departments[c].shortName) || c).join(' → '))}</strong> (${escapeHtml(activeSug.label)}) to avoid overlapping clinic windows.`
                    : `Using your selected clinic order: <strong>${escapeHtml(deptOrder.map((c) => (departments[c] && departments[c].shortName) || c).join(' → '))}</strong>.`;

            return `
                <div class="explain-stack">
                    <!-- Top Applied Overview -->
                    <div class="explain-hero-card ${isSuccess ? 'is-highlight' : 'is-warn'}">
                        <div class="explain-hero-top">
                            <div class="explain-hero-id">
                                <span class="explain-hero-icon">${algoIconSvg('sparkles', 'icon-sm')}</span>
                                <div>
                                    <div class="explain-hero-eyebrow">${isSuccess ? `${escapeHtml((activeSug && state.requiredDepts.length >= 2 ? activeSug.label : 'Applied Walkthrough'))} · ${escapeHtml(dayInfo.fullDate)}` : `No Full Route Today · ${escapeHtml(dayInfo.fullDate)}`}</div>
                                    <div class="explain-hero-title tabular-nums">${escapeHtml(chainText)}</div>
                                </div>
                            </div>
                            <span class="status-pill ${isSuccess ? 'is-blue' : 'is-slate'} tabular-nums">
                                ${isSuccess ? (activeSeq.totalWaitMins === 0 ? '0m wait' : `${escapeHtml(activeSeq.totalWaitMins)}m wait`) : '0 valid plans'}
                            </span>
                        </div>
                        <p class="explain-hero-desc">
                            ${isSuccess
                                ? `Out of <strong>${escapeHtml(fmt(activeE1.fcpTotal))} raw slot pairings</strong> across your <strong>${escapeHtml(plural(r, 'clinic'))}</strong>, the scheduler threw out every double-booked or overlapping clock route, kept the <strong>${escapeHtml(plural(activeE1.validCount, 'conflict-free path'))}</strong> in this order, and selected this route because ${activeSeq.totalWaitMins === 0 ? `every appointment starts the instant the previous one ends (<strong>0 minutes of hallway waiting</strong>)` : `it trims your total hallway waiting down to just <strong>${escapeHtml(activeSeq.totalWaitMins)} minutes</strong>`} and finishes by <strong>${escapeHtml(activeSeq.finishLabel)}</strong>.`
                                : `The planner checked every possible slot pairing and clinic order on <strong>${escapeHtml(dayInfo.fullDate)}</strong>, but no single route avoids overlapping appointment windows for all ${escapeHtml(r)} clinics at once. See the exact breakdown and automatic backup options below.`}
                        </p>
                        <div class="explain-kpi-strip">
                            <div class="explain-kpi-item">
                                <span class="explain-kpi-label">Clinics (r)</span>
                                <span class="explain-kpi-val tabular-nums">${escapeHtml(r)}</span>
                            </div>
                            <div class="explain-kpi-item">
                                <span class="explain-kpi-label">Open Slots (n)</span>
                                <span class="explain-kpi-val tabular-nums">${escapeHtml(n)}</span>
                            </div>
                            <div class="explain-kpi-item">
                                <span class="explain-kpi-label">Valid Routes</span>
                                <span class="explain-kpi-val tabular-nums">${escapeHtml(fmt(activeE1.validCount))}</span>
                            </div>
                            <div class="explain-kpi-item">
                                <span class="explain-kpi-label">Finishes</span>
                                <span class="explain-kpi-val tabular-nums">${isSuccess ? escapeHtml(activeSeq.finishLabel) : '—'}</span>
                            </div>
                        </div>
                    </div>

                    <div class="explain-stage-list">
                        <!-- Stage 1: Apple Blue (FCP) -->
                        <section class="explain-stage-card is-stage-fcp">
                            <div class="explain-stage-head">
                                <div class="explain-stage-title-wrap">
                                    <span class="explain-stage-icon">${algoIconSvg('layers', 'icon-sm')}</span>
                                    <div>
                                        <span class="explain-stage-kicker">Stage 01 · Fundamental Counting Principle</span>
                                        <h4 class="explain-stage-title">Count Every Possible Slot Pairing</h4>
                                    </div>
                                </div>
                                <span class="explain-stage-badge tabular-nums">${escapeHtml(fmt(activeE1.fcpTotal))} ${activeE1.fcpTotal === 1 ? 'pairing' : 'pairings'}</span>
                            </div>
                            <div class="explain-clinic-chips">${clinicChipsHtml}</div>
                            <p class="explain-step-copy">
                                First, the planner hides any slot already taken by another patient, closed, or earlier than your <strong>${escapeHtml(arrivalLabel)}</strong> arrival. Then, just like multiplying shirt &times; pants &times; shoes to count outfits, it multiplies how many open slots remain in each of your ${escapeHtml(plural(r, 'clinic'))} to see every possible combination before checking clock overlaps.
                            </p>
                            <div class="explain-formula-box">
                                <div class="explain-formula-label">Applied Formula · n<sub>1</sub> &times; n<sub>2</sub> &times; &hellip; &times; n<sub>${escapeHtml(r)}</sub></div>
                                <div class="explain-formula-math tabular-nums">${escapeHtml(fcpFormulaLine)}</div>
                                <div class="explain-formula-meaning">In plain English: picking 1 open window from each clinic gives ${escapeHtml(fmt(activeE1.fcpTotal))} raw pairings to examine.</div>
                            </div>
                        </section>

                        <!-- Stage 2: Deep Royal Blue (Permutations & Combinations) -->
                        <section class="explain-stage-card is-stage-perm">
                            <div class="explain-stage-head">
                                <div class="explain-stage-title-wrap">
                                    <span class="explain-stage-icon">${algoIconSvg('shuffle', 'icon-sm')}</span>
                                    <div>
                                        <span class="explain-stage-kicker">Stage 02 · Permutations &amp; Combination Pruning</span>
                                        <h4 class="explain-stage-title">Filter Overlaps &amp; Test Visit Order</h4>
                                    </div>
                                </div>
                                <span class="explain-stage-badge tabular-nums">${escapeHtml(plural(activeE1.validCount, 'clean plan'))}</span>
                            </div>
                            <div class="explain-funnel-row">
                                <div class="explain-funnel-cell">
                                    <span class="explain-funnel-lbl">Groups C(${escapeHtml(n)}, ${escapeHtml(r)})</span>
                                    <strong class="explain-funnel-val tabular-nums">${escapeHtml(fmt(activeE1.combinationTotal))}</strong>
                                </div>
                                <div class="explain-funnel-cell">
                                    <span class="explain-funnel-lbl">Ordered P(${escapeHtml(n)}, ${escapeHtml(r)})</span>
                                    <strong class="explain-funnel-val tabular-nums">${escapeHtml(fmt(activeE1.permutationTotal))}</strong>
                                </div>
                                <div class="explain-funnel-cell is-accent">
                                    <span class="explain-funnel-lbl">Conflict-Free Kept</span>
                                    <strong class="explain-funnel-val tabular-nums">${escapeHtml(fmt(activeE1.validCount))}</strong>
                                </div>
                            </div>
                            <p class="explain-step-copy">
                                ${reorderedNotice} Out of <strong>${escapeHtml(n)} total open slots</strong>, there are <strong>${escapeHtml(fmt(activeE1.combinationTotal))}</strong> unordered groups of ${escapeHtml(r)} slots &mdash; that is <strong>C(${escapeHtml(n)}, ${escapeHtml(r)})</strong>. Because the order you walk between rooms matters on a clock, each group can be arranged in <strong>${escapeHtml(fmt(rFact))} different visit orders</strong> (${escapeHtml(r)}!), producing <strong>${escapeHtml(fmt(activeE1.permutationTotal))}</strong> ordered timelines &mdash; <strong>P(${escapeHtml(n)}, ${escapeHtml(r)})</strong>. Throwing away every timeline where appointments overlap leaves <strong>${escapeHtml(fmt(activeE1.validCount))}</strong> genuinely bookable plan${activeE1.validCount === 1 ? '' : 's'}.
                            </p>
                            <div class="explain-formula-box">
                                <div class="explain-formula-label">Applied Substitution</div>
                                <div class="explain-formula-math tabular-nums">P(${escapeHtml(n)}, ${escapeHtml(r)}) = ${escapeHtml(fmt(activeE1.permutationTotal))} &nbsp;&middot;&nbsp; C(${escapeHtml(n)}, ${escapeHtml(r)}) = P(${escapeHtml(n)}, ${escapeHtml(r)}) / ${escapeHtml(r)}! = ${escapeHtml(fmt(activeE1.combinationTotal))}</div>
                                <div class="explain-formula-meaning">In plain English: P counts ordered routes (where 1st, 2nd, 3rd matters); C counts unordered slot baskets; only routes with zero clock collisions survive.</div>
                            </div>
                        </section>

                        ${
                            !isSuccess
                                ? buildRecoveryBreakdownHtml(state.requiredDepts, arrivalLabel)
                                : ''
                        }

                        <!-- Stage 3: Sky Azure (Queue Wait Recurrence) -->
                        <section class="explain-stage-card is-stage-rec">
                            <div class="explain-stage-head">
                                <div class="explain-stage-title-wrap">
                                    <span class="explain-stage-icon">${algoIconSvg('clock', 'icon-sm')}</span>
                                    <div>
                                        <span class="explain-stage-kicker">Stage 03 · Recursive Queue Wait</span>
                                        <h4 class="explain-stage-title">Accumulate Wait Time Stop-by-Stop</h4>
                                    </div>
                                </div>
                                <span class="explain-stage-badge tabular-nums">${isSuccess ? `Shortest: ${escapeHtml(activeSeq.totalWaitMins)}m` : 'No fit'}</span>
                            </div>
                            <p class="explain-step-copy">
                                Next, the planner simulates your walk through each valid route like a relay race. Starting from <strong>0 minutes waited at ${escapeHtml(arrivalLabel)}</strong>, each clinic takes the previous clinic&rsquo;s finish time, subtracts it from the next start time to measure the hallway wait, and adds it to your running total. Comparing these totals across every clean route reveals the fastest option.
                            </p>
                            <div class="explain-formula-box">
                                <div class="explain-formula-label">Recurrence Relation (W<sub>0</sub> = 0 at ${escapeHtml(arrivalLabel)})</div>
                                <div class="explain-formula-math tabular-nums">W<sub>k</sub> = W<sub>k&minus;1</sub> + max(0, Start<sub>k</sub> &minus; End<sub>k&minus;1</sub>)</div>
                                <div class="explain-formula-meaning">In plain English: your wait after stop k equals your wait so far plus any empty minutes between stop k&minus;1 finishing and stop k starting.</div>
                            </div>
                            <div class="explain-trace-list">${traceItemsHtml}</div>
                        </section>

                        <!-- Stage 4: Cool Steel Blue (Mathematical Induction) -->
                        <section class="explain-stage-card is-stage-ind">
                            <div class="explain-stage-head">
                                <div class="explain-stage-title-wrap">
                                    <span class="explain-stage-icon">${algoIconSvg('shield', 'icon-sm')}</span>
                                    <div>
                                        <span class="explain-stage-kicker">Stage 04 · Mathematical Induction</span>
                                        <h4 class="explain-stage-title">Verify Overlap-Free &amp; Exact Sum</h4>
                                    </div>
                                </div>
                                <span class="explain-stage-badge">${isSuccess && check.closedFormMatches ? 'Proven Valid' : 'Rule Check'}</span>
                            </div>
                            <p class="explain-step-copy">
                                Finally, Mathematical Induction acts as a built-in safety check across the entire chain. It verifies that your first clinic starts after you arrive (base case), that every next clinic starts only after the previous one ends (so you are never double-booked), and that adding every gap separately equals the exact total wait shown above.
                            </p>
                            ${
                                isSuccess && firstStep
                                    ? `
                                        <div class="explain-proof-grid">
                                            <div class="explain-proof-item">
                                                <span class="explain-proof-tag">Base Case (k = 1)</span>
                                                <div class="explain-proof-body tabular-nums">
                                                    ${escapeHtml(firstStep.deptShortName || firstStep.deptCode)} starts at ${escapeHtml(formatMins12h(firstStep.startMins))} &ge; ${escapeHtml(arrivalLabel)} &rArr; w<sub>1</sub> = ${escapeHtml(firstStep.stepWaitMins)}m &ge; 0
                                                </div>
                                            </div>
                                            <div class="explain-proof-item">
                                                <span class="explain-proof-tag">Inductive Step (k &gt; 1)</span>
                                                <div class="explain-proof-body">
                                                    Every step enforces End<sub>k&minus;1</sub> &le; Start<sub>k</sub>, ensuring zero overlap and non-negative wait additions.
                                                </div>
                                            </div>
                                            <div class="explain-proof-item">
                                                <span class="explain-proof-tag">Closed-Form Check</span>
                                                <div class="explain-proof-body tabular-nums">
                                                    W<sub>${escapeHtml(r)}</sub> = ${escapeHtml(sumExpr)} = <strong>${escapeHtml(activeSeq.totalWaitMins)}m</strong>
                                                </div>
                                            </div>
                                        </div>
                                        <table class="explain-mini-table">
                                            <thead><tr><th>Stop</th><th>Clinic &amp; Window</th><th>End<sub>k&minus;1</sub> &le; Start<sub>k</sub></th><th>Gap &rarr; Total</th></tr></thead>
                                            <tbody>${verifyRows}</tbody>
                                        </table>
                                        <p class="explain-verify-note">
                                            ${check.isContiguous
                                                ? 'Back-to-back ideal: every transition gap is 0 mins, yielding 0 mins total wait.'
                                                : `Verified conflict-free: ${escapeHtml(activeSeq.totalWaitMins)} mins is the minimum wait across all valid slot chains.`}
                                        </p>
                                      `
                                    : `<p class="explain-step-copy">Induction requires a valid chain where every stop starts at or after the previous stop finishes (Start<sub>k</sub> &ge; End<sub>k&minus;1</sub>).</p>`
                            }
                        </section>
                    </div>

                    <div class="explain-checks-footer">
                        <button type="button"
                                id="modal-inline-validation-toggle"
                                aria-expanded="${state.showValidationDrawer ? 'true' : 'false'}"
                                class="algo-expand-btn ${state.showValidationDrawer ? 'is-open' : ''}">
                            <span class="algo-expand-btn-left">
                                <span>${state.showValidationDrawer ? 'Hide Rule Checks' : 'Test Clinic Rules & Validation'}</span>
                            </span>
                            ${chevronSvg()}
                        </button>
                        ${state.showValidationDrawer ? buildModalValidationDrawerHtml() : ''}
                    </div>
                </div>
            `;
        }

        function renderLeftColumn(options = {}) {
            if (!leftContent) return;
            const animateEntrance = Boolean(options.animate);
            const preserveScroll = Boolean(options.preserveScroll);
            const pulseHighlighted = Boolean(options.pulseHighlighted);
            const prevScrollEl = preserveScroll ? leftContent.querySelector('.slots-dept-scroll') : null;
            const prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;

            const activeSeq = getActiveSequence();
            const activeStepNumberBySlotId = new Map();
            if (activeSeq && Array.isArray(activeSeq.steps)) {
                activeSeq.steps.forEach((st) => {
                    activeStepNumberBySlotId.set(st.slotId, st.stepNumber);
                });
            }

            const activeStepDepts = [];
            const deptStepLabels = new Map();
            if (activeSeq && Array.isArray(activeSeq.steps)) {
                activeSeq.steps.forEach((st) => {
                    if (!activeStepDepts.includes(st.deptCode)) activeStepDepts.push(st.deptCode);
                    const arr = deptStepLabels.get(st.deptCode) || [];
                    arr.push(st.stepNumber);
                    deptStepLabels.set(st.deptCode, arr);
                });
            }
            const hasSelectedDepts = state.requiredDepts.length > 0;

            if (state.viewMode === 'doctors') {
                const q = state.searchQuery.trim().toLowerCase();
                const selectedDayMeta = weekDays[state.selectedDayIndex] || { short: 'Today', shortDate: 'Selected Date' };
                const matchingDocs = doctors
                    .filter((doc) => {
                        if (state.selectedDoctor !== 'ALL' && doc.name !== state.selectedDoctor) {
                            return false;
                        }
                        if (!q) return true;
                        const deptObj = departments[doc.deptCode];
                        const deptShort = ((deptObj && deptObj.shortName) || doc.deptCode).toLowerCase();
                        const deptFull = ((deptObj && deptObj.name) || '').toLowerCase();
                        return (
                            doc.name.toLowerCase().includes(q) ||
                            doc.deptCode.toLowerCase().includes(q) ||
                            deptShort.includes(q) ||
                            deptFull.includes(q) ||
                            doc.specialty.toLowerCase().includes(q)
                        );
                    })
                    .sort((a, b) => a.name.localeCompare(b.name));

                if (matchingDocs.length === 0) {
                    leftContent.innerHTML = `
                        <div class="slots-require-dept-card">
                            <div class="slots-require-dept-title">No matching doctors</div>
                            <p class="slots-require-dept-sub">Try clearing your search or selecting another clinic above.</p>
                        </div>
                    `;
                    return;
                }

                const docsByDept = new Map();
                matchingDocs.forEach((doc) => {
                    if (!docsByDept.has(doc.deptCode)) docsByDept.set(doc.deptCode, []);
                    docsByDept.get(doc.deptCode).push(doc);
                });

                const orderedDoctorDepts = Array.from(docsByDept.keys()).sort((a, b) => {
                    if (hasSelectedDepts) {
                        const aInPlan = activeStepDepts.indexOf(a);
                        const bInPlan = activeStepDepts.indexOf(b);
                        if ((aInPlan !== -1) !== (bInPlan !== -1)) return aInPlan !== -1 ? -1 : 1;
                        if (aInPlan !== -1 && bInPlan !== -1 && aInPlan !== bInPlan) return aInPlan - bInPlan;

                        const aSel = state.requiredDepts.indexOf(a);
                        const bSel = state.requiredDepts.indexOf(b);
                        if ((aSel !== -1) !== (bSel !== -1)) return aSel !== -1 ? -1 : 1;
                        if (aSel !== -1 && bSel !== -1 && aSel !== bSel) return aSel - bSel;
                    }
                    const aShort = (departments[a] && departments[a].shortName) || a;
                    const bShort = (departments[b] && departments[b].shortName) || b;
                    return aShort.localeCompare(bShort);
                });

                const wrapper = document.createElement('div');
                wrapper.className = 'slots-list-wrapper';

                const toolbar = document.createElement('div');
                toolbar.className = 'slots-sort-bar';
                toolbar.innerHTML = `
                    <span class="slots-sort-caption">Grouped by Department &middot; Shifts shown for ${escapeHtml(selectedDayMeta.shortDate || 'Selected Date')}</span>
                `;
                wrapper.appendChild(toolbar);

                const deptScroll = document.createElement('div');
                deptScroll.className = 'slots-dept-scroll';

                orderedDoctorDepts.forEach((deptCode, deptIdx) => {
                    const deptDocs = docsByDept.get(deptCode) || [];
                    const deptObj = departments[deptCode];
                    const deptShort = (deptObj && deptObj.shortName) || deptCode;
                    const deptFull = (deptObj && deptObj.name) || deptShort;
                    const isCollapsed = state.collapsedDoctorDepts.has(deptCode);

                    const openOnDayCount = availableSlots.filter(
                        (s) =>
                            s.deptCode === deptCode &&
                            s.dayIndex === state.selectedDayIndex &&
                            s.startMins >= state.arrivalMins &&
                            isSlotOpenAndBookable(s)
                    ).length;

                    const stepNums = deptStepLabels.get(deptCode) || [];
                    const isUserSelected = state.requiredDepts.includes(deptCode);
                    let roleBadgeHtml = '';
                    if (stepNums.length > 0) {
                        roleBadgeHtml = `<span class="slots-dept-tag is-suggested">Suggested &middot; Step ${escapeHtml(stepNums.join(', '))}</span>`;
                    } else if (isUserSelected) {
                        roleBadgeHtml =
                            hasSelectedDepts && !activeSeq
                                ? `<span class="slots-dept-tag is-warn">Selected &middot; Not Suggested</span>`
                                : hasSelectedDepts && activeSeq
                                    ? `<span class="slots-dept-tag is-warn">Not in Route</span>`
                                    : `<span class="slots-dept-tag is-suggested">Selected</span>`;
                    } else if (hasSelectedDepts) {
                        roleBadgeHtml = `<span class="slots-dept-tag is-not-suggested">Not Suggested</span>`;
                    }

                    const section = document.createElement('section');
                    section.className = `slots-dept-section ${getDeptTintClass(deptCode)} ${isCollapsed ? 'is-collapsed' : ''}`;

                    const headerBtn = document.createElement('button');
                    headerBtn.type = 'button';
                    headerBtn.className = `slots-dept-header dept-glass-header ${getDeptTintClass(deptCode)}`;
                    headerBtn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
                    headerBtn.setAttribute('data-toggle-doctor-dept', deptCode);
                    headerBtn.innerHTML = `
                        <span class="slots-dept-header-left">
                            <span class="slots-dept-code ${getDeptTintClass(deptCode)}">${escapeHtml(deptCode)}</span>
                            <span class="slots-dept-title-wrap">
                                <span class="slots-dept-name dept-glass-title">${escapeHtml(deptShort)}</span>
                                <span class="slots-dept-sub tabular-nums">${escapeHtml(deptDocs.length)} ${deptDocs.length === 1 ? 'doctor' : 'doctors'} &middot; ${escapeHtml(openOnDayCount)} open on ${escapeHtml(selectedDayMeta.short || 'day')}</span>
                            </span>
                        </span>
                        <span class="slots-dept-header-right">
                            ${roleBadgeHtml}
                            ${chevronSvg()}
                        </span>
                    `;
                    section.appendChild(headerBtn);

                    if (!isCollapsed) {
                        const body = document.createElement('div');
                        body.className = 'slots-dept-body';

                        const deptCaption = document.createElement('div');
                        deptCaption.className = 'doctor-dept-subtitle';
                        deptCaption.textContent = deptFull;
                        body.appendChild(deptCaption);

                        const grid = document.createElement('div');
                        grid.className = 'doctor-cards-grid';

                        deptDocs.forEach((doc, idx) => {
                            const isPinned = state.selectedDoctor === doc.name;
                            const docDaySlots = availableSlots
                                .filter(
                                    (s) =>
                                        s.doctorName === doc.name &&
                                        s.dayIndex === state.selectedDayIndex &&
                                        s.startMins >= state.arrivalMins
                                )
                                .sort((a, b) => a.startMins - b.startMins);
                            const allDocSlots = availableSlots
                                .filter((s) => s.doctorName === doc.name && s.startMins >= state.arrivalMins)
                                .sort((a, b) => (a.dayIndex !== b.dayIndex ? a.dayIndex - b.dayIndex : a.startMins - b.startMins));

                            const displaySlots = docDaySlots.length > 0 ? docDaySlots.slice(0, 6) : allDocSlots.slice(0, 2);
                            let shiftLine = '';
                            if (docDaySlots.length > 0) {
                                const firstStart = formatMins12h(docDaySlots[0].startMins);
                                const lastSlot = docDaySlots[docDaySlots.length - 1];
                                const lastEnd = formatMins12h(lastSlot.startMins + lastSlot.durationMins);
                                const openDayCount = docDaySlots.filter((s) => isSlotOpenAndBookable(s)).length;
                                shiftLine = `${selectedDayMeta.short || 'Day'} clinic: ${firstStart} – ${lastEnd} · ${openDayCount} open`;
                            } else if (allDocSlots.length > 0) {
                                const nextSlot = allDocSlots[0];
                                const nextDay = (weekDays[nextSlot.dayIndex] || {}).shortDate || 'Upcoming';
                                shiftLine = `Off on ${selectedDayMeta.short || 'this day'} · Next open ${nextDay}, ${formatMins12h(nextSlot.startMins)}`;
                            } else {
                                shiftLine = 'No upcoming hours scheduled this week';
                            }

                            const card = document.createElement('div');
                            card.className = `doctor-card ${isPinned ? 'is-pinned-card' : ''} ${animateEntrance ? 'is-entering' : ''}`;
                            if (animateEntrance) {
                                card.style.animationDelay = `${Math.min((deptIdx * 2 + idx) * 20, 120)}ms`;
                            }
                            card.innerHTML = `
                                <div class="doctor-card-top">
                                    <div class="doctor-card-id">
                                        <span class="doctor-avatar-badge ${getDeptTintClass(doc.deptCode)}">${escapeHtml(getPersonInitials(doc.name))}</span>
                                        <div class="doctor-card-info">
                                            <div class="doctor-card-name">Dr. ${escapeHtml(doc.name)}</div>
                                            <div class="doctor-card-spec">${escapeHtml(doc.specialty)}</div>
                                            <div class="doctor-shift-summary tabular-nums ${docDaySlots.length === 0 ? 'is-off' : ''}">${escapeHtml(shiftLine)}</div>
                                        </div>
                                    </div>
                                    <button type="button" class="doctor-pin-btn ${isPinned ? 'is-pinned' : ''}" data-pin-doctor="${escapeHtml(doc.name)}">
                                        ${isPinned ? 'Pinned' : 'Pin'}
                                    </button>
                                </div>
                                <div class="doctor-slot-chips">
                                    ${
                                        displaySlots.length === 0
                                            ? `<span class="text-muted-xs">No open slots available</span>`
                                            : displaySlots
                                                  .map((s) => {
                                                    const dayShort = (weekDays[s.dayIndex] || {}).short || 'Day';
                                                    const stepNum = activeStepNumberBySlotId.get(s.slotId);
                                                    const { isBooked, hasConflict, isUnavailable, isClosed } = getSlotStatusFlags(s);
                                                    const statusCls = hasConflict
                                                        ? 'is-conflict'
                                                        : isUnavailable
                                                            ? 'is-unavailable'
                                                            : isBooked
                                                                ? 'is-booked'
                                                                : stepNum
                                                                    ? `is-highlighted${pulseHighlighted ? ' is-plan-pulse' : ''}`
                                                                    : '';
                                                    const prefix = hasConflict
                                                        ? isBooked
                                                            ? 'Booked · Conflict · '
                                                            : 'Conflict · '
                                                        : isUnavailable
                                                            ? isClosed
                                                                ? 'Closed · '
                                                                : 'Taken · '
                                                            : isBooked
                                                                ? 'Booked · '
                                                                : stepNum
                                                                    ? `Step ${stepNum} · `
                                                                    : '';
                                                    return `<button type="button" class="doctor-slot-chip ${statusCls}" data-quick-book="${escapeHtml(s.slotId)}" data-quick-day="${s.dayIndex}">${escapeHtml(prefix)}${escapeHtml(dayShort)} &middot; ${escapeHtml(s.compactTimeRange)}</button>`;
                                                  })
                                                  .join('')
                                    }
                                </div>
                            `;
                            grid.appendChild(card);
                        });

                        body.appendChild(grid);
                        section.appendChild(body);
                    }

                    deptScroll.appendChild(section);
                });

                wrapper.appendChild(deptScroll);
                leftContent.innerHTML = '';
                leftContent.appendChild(wrapper);
                if (preserveScroll && prevScrollTop > 0) {
                    deptScroll.scrollTop = prevScrollTop;
                }

                wrapper.querySelectorAll('[data-toggle-doctor-dept]').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        const code = btn.getAttribute('data-toggle-doctor-dept');
                        if (!code) return;
                        if (state.collapsedDoctorDepts.has(code)) {
                            state.collapsedDoctorDepts.delete(code);
                        } else {
                            state.collapsedDoctorDepts.add(code);
                        }
                        renderLeftColumn();
                    });
                });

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
                        const slotObj = availableSlots.find((s) => s.slotId === slotId);
                        if (slotObj) requestSingleSlotConfirm(slotObj);
                    });
                });
                return;
            }

            // Default: 'slots' view — sorted by Department and Dates so users can also pick slots on non-suggested departments & other dates
            const q = state.searchQuery.trim().toLowerCase();
            const selectedDayMeta = weekDays[state.selectedDayIndex] || { shortDate: 'Selected Date', fullDate: 'Selected Day' };

            const filteredSlots = availableSlots
                .filter((s) => {
                    if (s.startMins < state.arrivalMins) return false;
                    if (state.slotsDateScope === 'selected' && s.dayIndex !== state.selectedDayIndex) return false;
                    if (state.selectedDoctor !== 'ALL' && s.doctorName !== state.selectedDoctor) return false;
                    if (q) {
                        const deptObj = departments[s.deptCode];
                        const deptShort = (deptObj && deptObj.shortName) || '';
                        const dayMeta = weekDays[s.dayIndex] || {};
                        const haystack = [
                            s.deptName,
                            deptShort,
                            s.deptCode,
                            s.doctorName,
                            s.compactTimeRange,
                            dayMeta.fullDate || '',
                            dayMeta.shortDate || '',
                        ]
                            .join(' ')
                            .toLowerCase();
                        if (!haystack.includes(q)) return false;
                    }
                    return true;
                })
                .sort((a, b) => {
                    const aDept = (departments[a.deptCode] && departments[a.deptCode].shortName) || a.deptCode;
                    const bDept = (departments[b.deptCode] && departments[b.deptCode].shortName) || b.deptCode;
                    const deptCmp = aDept.localeCompare(bDept);
                    if (deptCmp !== 0) return deptCmp;
                    if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
                    return a.startMins - b.startMins;
                });

            const slotsByDept = new Map();
            filteredSlots.forEach((s) => {
                if (!slotsByDept.has(s.deptCode)) slotsByDept.set(s.deptCode, []);
                slotsByDept.get(s.deptCode).push(s);
            });

            const allDeptCodes = Array.from(
                new Set([
                    ...Object.keys(departments),
                    ...Array.from(slotsByDept.keys()),
                ])
            );

            const orderedDeptCodes = allDeptCodes
                .filter((code) => (slotsByDept.get(code) || []).length > 0)
                .sort((a, b) => {
                    if (hasSelectedDepts) {
                        const aInPlan = activeStepDepts.indexOf(a);
                        const bInPlan = activeStepDepts.indexOf(b);
                        if ((aInPlan !== -1) !== (bInPlan !== -1)) return aInPlan !== -1 ? -1 : 1;
                        if (aInPlan !== -1 && bInPlan !== -1 && aInPlan !== bInPlan) return aInPlan - bInPlan;

                        const aSel = state.requiredDepts.indexOf(a);
                        const bSel = state.requiredDepts.indexOf(b);
                        if ((aSel !== -1) !== (bSel !== -1)) return aSel !== -1 ? -1 : 1;
                        if (aSel !== -1 && bSel !== -1 && aSel !== bSel) return aSel - bSel;
                    }
                    const aShort = (departments[a] && departments[a].shortName) || a;
                    const bShort = (departments[b] && departments[b].shortName) || b;
                    return aShort.localeCompare(bShort);
                });

            const wrapper = document.createElement('div');
            wrapper.className = 'slots-list-wrapper';

            function bindSlotScopeToggle() {
                wrapper.querySelectorAll('[data-slots-scope]').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        const nextScope = btn.getAttribute('data-slots-scope') === 'selected' ? 'selected' : 'all';
                        if (state.slotsDateScope !== nextScope) {
                            state.slotsDateScope = nextScope;
                            renderLeftColumn();
                        }
                    });
                });
                refreshAllSegmentSliders();
            }

            const toolbar = document.createElement('div');
            toolbar.className = 'slots-sort-bar';
            toolbar.innerHTML = `
                <span class="slots-sort-caption">${
                    state.slotsDateScope === 'selected'
                        ? `Sorted by Department &middot; ${escapeHtml(selectedDayMeta.shortDate || 'Selected Date')}`
                        : 'Sorted by Department &amp; Dates'
                }</span>
                <div class="segmented-control slots-scope-control" role="group" aria-label="Date range filter">
                    <button type="button" class="segment-btn ${state.slotsDateScope === 'selected' ? 'is-active' : ''}" data-slots-scope="selected">${escapeHtml(selectedDayMeta.shortDate || 'Selected')}</button>
                    <button type="button" class="segment-btn ${state.slotsDateScope === 'all' ? 'is-active' : ''}" data-slots-scope="all">All Dates (${weekDays.length}d)</button>
                </div>
            `;
            wrapper.appendChild(toolbar);

            if (orderedDeptCodes.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'slots-day-empty';
                empty.textContent = 'No matching slots found. Try clearing your search, switching to All Dates, or picking another doctor.';
                wrapper.appendChild(empty);
                leftContent.innerHTML = '';
                leftContent.appendChild(wrapper);
                bindSlotScopeToggle();
                return;
            }

            const deptScroll = document.createElement('div');
            deptScroll.className = 'slots-dept-scroll';

            orderedDeptCodes.forEach((deptCode, deptIdx) => {
                const deptSlots = slotsByDept.get(deptCode) || [];
                const deptObj = departments[deptCode];
                const deptShort = (deptObj && deptObj.shortName) || deptCode;
                const deptDuration = (deptObj && deptObj.durationMins) || (deptSlots[0] && deptSlots[0].durationMins) || 20;
                const openCount = deptSlots.filter((s) => isSlotOpenAndBookable(s)).length;
                const isCollapsed = state.collapsedDepts.has(deptCode);

                const stepNums = deptStepLabels.get(deptCode) || [];
                const isUserSelected = state.requiredDepts.includes(deptCode);
                let roleBadgeHtml = '';
                if (stepNums.length > 0) {
                    roleBadgeHtml = `<span class="slots-dept-tag is-suggested">Suggested &middot; Step ${escapeHtml(stepNums.join(', '))}</span>`;
                } else if (isUserSelected) {
                    roleBadgeHtml =
                        hasSelectedDepts && !activeSeq
                            ? `<span class="slots-dept-tag is-warn">Selected &middot; Not Suggested</span>`
                            : hasSelectedDepts && activeSeq
                                ? `<span class="slots-dept-tag is-warn">Not in Route</span>`
                                : `<span class="slots-dept-tag is-suggested">Selected</span>`;
                } else if (hasSelectedDepts) {
                    roleBadgeHtml = `<span class="slots-dept-tag is-not-suggested">Not Suggested</span>`;
                }

                const section = document.createElement('section');
                section.className = `slots-dept-section ${getDeptTintClass(deptCode)} ${isCollapsed ? 'is-collapsed' : ''}`;

                const headerBtn = document.createElement('button');
                headerBtn.type = 'button';
                headerBtn.className = `slots-dept-header dept-glass-header ${getDeptTintClass(deptCode)}`;
                headerBtn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
                headerBtn.setAttribute('data-toggle-dept-group', deptCode);
                headerBtn.innerHTML = `
                    <span class="slots-dept-header-left">
                        <span class="slots-dept-code ${getDeptTintClass(deptCode)}">${escapeHtml(deptCode)}</span>
                        <span class="slots-dept-title-wrap">
                            <span class="slots-dept-name dept-glass-title">${escapeHtml(deptShort)}</span>
                            <span class="slots-dept-sub tabular-nums">${escapeHtml(deptDuration)}m &middot; ${escapeHtml(openCount)} open</span>
                        </span>
                    </span>
                    <span class="slots-dept-header-right">
                        ${roleBadgeHtml}
                        ${chevronSvg()}
                    </span>
                `;
                section.appendChild(headerBtn);

                if (!isCollapsed) {
                    const body = document.createElement('div');
                    body.className = 'slots-dept-body';

                    const slotsByDay = new Map();
                    deptSlots.forEach((s) => {
                        if (!slotsByDay.has(s.dayIndex)) slotsByDay.set(s.dayIndex, []);
                        slotsByDay.get(s.dayIndex).push(s);
                    });

                    const sortedDays = Array.from(slotsByDay.keys()).sort((a, b) => a - b);
                    sortedDays.forEach((dayIdx) => {
                        const dayMeta = weekDays[dayIdx] || { shortDate: `Day ${dayIdx + 1}`, fullDate: `Day ${dayIdx + 1}` };
                        const daySlots = (slotsByDay.get(dayIdx) || []).sort((a, b) => a.startMins - b.startMins);
                        const dayOpenCount = daySlots.filter((s) => isSlotOpenAndBookable(s)).length;
                        const isActiveDay = dayIdx === state.selectedDayIndex;

                        const dateGroup = document.createElement('div');
                        dateGroup.className = `slots-date-group ${isActiveDay ? 'is-active-date' : ''}`;

                        const dateHeading = document.createElement('div');
                        dateHeading.className = 'slots-date-heading';
                        dateHeading.innerHTML = `
                            <span class="slots-date-label">
                                <span>${escapeHtml(dayMeta.fullDate || dayMeta.shortDate || 'Date')}</span>
                                ${isActiveDay ? '<span class="slots-date-active-tag">Selected Date</span>' : ''}
                            </span>
                            <span class="slots-date-count tabular-nums">${dayOpenCount > 0 ? `${escapeHtml(dayOpenCount)} open` : 'Unavailable'}</span>
                        `;
                        dateGroup.appendChild(dateHeading);

                        const cardGrid = document.createElement('div');
                        cardGrid.className = 'slots-card-grid';

                        daySlots.forEach((s, idx) => {
                            const stepNum = activeStepNumberBySlotId.get(s.slotId);
                            const { isBooked, hasConflict, isUnavailable, isClosed } = getSlotStatusFlags(s);
                            const isHighlighted = Boolean(stepNum) && !hasConflict && !isUnavailable;

                            const btn = document.createElement('button');
                            btn.type = 'button';
                            if (animateEntrance) {
                                btn.style.animationDelay = `${Math.min((deptIdx * 2 + idx) * 14, 90)}ms`;
                            }
                            const stateClasses = [
                                isHighlighted ? 'is-highlighted' : '',
                                isHighlighted && pulseHighlighted ? 'is-plan-pulse' : '',
                                hasConflict ? 'is-conflict' : isUnavailable ? 'is-unavailable' : isBooked ? 'is-booked' : '',
                                animateEntrance ? 'is-entering' : '',
                            ]
                                .filter(Boolean)
                                .join(' ');
                            btn.className = `slot-card-btn ${stateClasses}`;
                            const actionSymbol = hasConflict
                                ? '!'
                                : isUnavailable
                                    ? '&times;'
                                    : isBooked
                                        ? '&#10003;'
                                        : isHighlighted
                                            ? '&#10003;'
                                            : '+';
                            btn.innerHTML = `
                                <div class="slot-card-left">
                                    <div class="slot-card-text">
                                        <div class="slot-card-top-row">
                                            <span class="slot-card-time tabular-nums">${escapeHtml(s.compactTimeRange)}</span>
                                            ${isHighlighted ? `<span class="slot-step-badge">Step ${escapeHtml(stepNum)}</span>` : ''}
                                            ${
                                                hasConflict
                                                    ? `<span class="slot-conflict-badge">${isBooked ? 'Booked &middot; Conflict' : 'Conflict'}</span>`
                                                    : isUnavailable
                                                        ? `<span class="slot-unavailable-badge">${isClosed ? 'Closed' : 'Taken'}</span>`
                                                        : isBooked
                                                            ? `<span class="slot-booked-badge">Booked</span>`
                                                            : ''
                                            }
                                        </div>
                                        <div class="slot-card-meta">${escapeHtml(deptShort)} &middot; ${escapeHtml(s.doctorName)}</div>
                                    </div>
                                </div>
                                <span class="slot-plus-circle" aria-hidden="true">${actionSymbol}</span>
                            `;
                            btn.addEventListener('click', () => requestSingleSlotConfirm(s));
                            cardGrid.appendChild(btn);
                        });

                        dateGroup.appendChild(cardGrid);
                        body.appendChild(dateGroup);
                    });

                    section.appendChild(body);
                }

                deptScroll.appendChild(section);
            });

            wrapper.appendChild(deptScroll);
            leftContent.innerHTML = '';
            leftContent.appendChild(wrapper);
            if (preserveScroll && prevScrollTop > 0) {
                deptScroll.scrollTop = prevScrollTop;
            }

            bindSlotScopeToggle();

            wrapper.querySelectorAll('[data-toggle-dept-group]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const code = btn.getAttribute('data-toggle-dept-group');
                    if (!code) return;
                    if (state.collapsedDepts.has(code)) {
                        state.collapsedDepts.delete(code);
                    } else {
                        state.collapsedDepts.add(code);
                    }
                    renderLeftColumn();
                });
            });
        }

        async function loadModalValidationCases() {
            try {
                const res = await fetch('/Queue/VerificationTests');
                if (res.ok) {
                    const data = await res.json();
                    state.validationResults = Array.isArray(data.results) ? data.results : [];
                    if (state.explainExpanded) {
                        renderExplainRibbon();
                    }
                }
            } catch {
                // ignore transient network failure
            }
        }

        async function runModalCustomValidation(rawDeptsText) {
            const depts = String(rawDeptsText || '')
                .split(/[\s,;>]+/)
                .map((s) => s.trim())
                .filter((s) => s.length > 0);
            state.customValInput = rawDeptsText;
            try {
                const res = await fetch('/Schedule/Compute', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        requiredDepts: depts,
                        arrivalMins: state.arrivalMins,
                        dayIndex: state.selectedDayIndex,
                        selectedDoctor: state.selectedDoctor,
                    }),
                });
                if (res.ok) {
                    state.customValResult = await res.json();
                    if (state.explainExpanded) {
                        renderExplainRibbon();
                    }
                }
            } catch {
                // ignore transient network error
            }
        }

        function buildModalValidationDrawerHtml() {
            const coreCases = (state.validationResults || []).filter((tc) => tc.isCoreValidation);
            const custom = state.customValResult;
            let customSummaryHtml = '';
            if (custom) {
                const ce1 = custom.engine1;
                const ce2 = custom.engine2;
                const cSuggestions = Array.isArray(custom.suggestedCombinations) ? custom.suggestedCombinations : [];
                const isErr = !ce1 || ce1.status === 'ERROR';
                const cSeq =
                    (cSuggestions[0] && cSuggestions[0].schedule) ||
                    (ce2 && ce2.status === 'SUCCESS' && ce2.evaluatedSchedules ? ce2.evaluatedSchedules[0] : null);
                customSummaryHtml = isErr
                    ? `<div class="modal-validation-strip is-error"><span><strong>Blocked Safely:</strong> ${escapeHtml((ce1 && ce1.errorMessage) || 'Invalid input')}</span><span class="status-pill is-red">Error Guard</span></div>`
                    : cSeq
                        ? `<div class="modal-validation-strip"><span><strong>Valid Plan Found:</strong> ${(cSeq.steps || []).map((s) => `${s.deptShortName} (${s.timeLabel})`).join(' &rarr; ')} &middot; ${escapeHtml(cSeq.totalWaitMins)}m wait</span><span class="status-pill is-blue">Pass</span></div>`
                        : `<div class="modal-validation-strip is-warn"><span><strong>No Fit:</strong> ${escapeHtml((ce2 && ce2.errorMessage) || '0 valid sequences')}</span><span class="status-pill is-slate">No Fit</span></div>`;
            }

            const rowsHtml =
                coreCases.length === 0
                    ? '<div class="text-muted-xs">Loading validation checks...</div>'
                    : coreCases
                          .map(
                              (tc) => `
                        <div class="modal-val-mini-row">
                            <div class="modal-val-mini-top">
                                <strong>${escapeHtml(tc.name)} <span class="text-muted-xs">(${escapeHtml(tc.category)})</span></strong>
                                <span class="status-pill ${tc.passed ? 'is-blue' : 'is-red'}">${tc.passed ? 'Pass' : 'Fail'}</span>
                            </div>
                            <div class="text-muted-xs">${escapeHtml(tc.plainInput || tc.inputSummary || '')}</div>
                            <div class="text-muted-xs"><strong>Result:</strong> ${escapeHtml(tc.plainActual || tc.actualOutput || '')}</div>
                        </div>
                    `
                          )
                          .join('');

            return `
                <div id="modal-validation-drawer" class="modal-validation-drawer">
                    <div class="algo-box-label">Rule &amp; Edge-Case Checks</div>
                    <div class="modal-val-test-bar">
                        <input type="text"
                               id="modal-val-custom-input"
                               value="${escapeHtml(state.customValInput)}"
                               placeholder="Try LAB, RAD, CON or LAB, LAB"
                               class="modal-val-test-input" />
                        <button type="button" id="modal-val-custom-run" class="btn-apple-primary-xs">Test</button>
                    </div>
                    <div class="admin-preset-bar">
                        <button type="button" class="admin-preset-chip" data-modal-val-preset="LAB, RAD, CON">3 Clinics</button>
                        <button type="button" class="admin-preset-chip" data-modal-val-preset="CON">1 Clinic</button>
                        <button type="button" class="admin-preset-chip" data-modal-val-preset="LAB, RAD, CON, PUL, ECG">All 5</button>
                        <button type="button" class="admin-preset-chip is-invalid-preset" data-modal-val-preset="LAB, LAB">Duplicate</button>
                        <button type="button" class="admin-preset-chip is-invalid-preset" data-modal-val-preset="LAB, XYZ">Bad Code</button>
                    </div>
                    ${customSummaryHtml}
                    <div class="modal-val-mini-list">${rowsHtml}</div>
                </div>
            `;
        }

        function bindModalValidationEvents() {
            const scope = explainRibbon || document;
            scope.querySelectorAll('[data-explain-switch-day]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const nextDay = parseInt(btn.getAttribute('data-explain-switch-day') || '0', 10);
                    if (!Number.isNaN(nextDay)) {
                        state.selectedDayIndex = nextDay;
                        state.feedback = null;
                        renderAll({ animate: true });
                        void computeFromServer();
                    }
                });
            });
            const applyPartialBtn = scope.querySelector('[data-explain-apply-partial]');
            if (applyPartialBtn && state.separateBookingOptions && state.separateBookingOptions.partialPlan) {
                applyPartialBtn.addEventListener('click', () => {
                    const order = state.separateBookingOptions.partialPlan.deptOrder || [];
                    if (order.length > 0) {
                        state.requiredDepts = [...order];
                        state.feedback = null;
                        renderDeptStrip();
                        renderReorderRow();
                        void computeFromServer();
                    }
                });
            }
            const valBtn = document.getElementById('modal-inline-validation-toggle');
            if (valBtn) {
                valBtn.addEventListener('click', () => {
                    state.showValidationDrawer = !state.showValidationDrawer;
                    if (state.showValidationDrawer && !state.validationResults) {
                        void loadModalValidationCases();
                    }
                    renderExplainRibbon();
                });
            }
            const customRunBtn = document.getElementById('modal-val-custom-run');
            const customIn = document.getElementById('modal-val-custom-input');
            if (customRunBtn && customIn) {
                customRunBtn.addEventListener('click', () => {
                    void runModalCustomValidation(customIn.value);
                });
            }
            scope.querySelectorAll('[data-modal-val-preset]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const raw = btn.getAttribute('data-modal-val-preset') || '';
                    if (customIn) customIn.value = raw;
                    void runModalCustomValidation(raw);
                });
            });
        }

        function renderExplainRibbon(options = {}) {
            if (!explainRibbon) return;
            if (explainCloseTimer) {
                window.clearTimeout(explainCloseTimer);
                explainCloseTimer = null;
            }
            if (explainOpenTimer) {
                window.clearTimeout(explainOpenTimer);
                explainOpenTimer = null;
            }

            if (!state.explainExpanded) {
                if (explainDrawer) {
                    const isCurrentlyOpen =
                        explainDrawer.classList.contains('is-open') ||
                        (explainDrawer.style.height !== '' && explainDrawer.style.height !== '0px');
                    explainDrawer.setAttribute('aria-hidden', 'true');
                    if (!isCurrentlyOpen) {
                        if (explainRibbon.innerHTML !== '') explainRibbon.innerHTML = '';
                        explainDrawer.style.height = '0px';
                        return;
                    }
                    const currentH = explainDrawer.scrollHeight;
                    explainDrawer.style.height = `${currentH}px`;
                    window.requestAnimationFrame(() => {
                        if (!state.explainExpanded && explainDrawer) {
                            explainDrawer.classList.remove('is-open');
                            explainDrawer.style.height = '0px';
                        }
                    });
                    explainCloseTimer = window.setTimeout(() => {
                        if (!state.explainExpanded && explainRibbon) {
                            explainRibbon.innerHTML = '';
                        }
                    }, 280);
                } else {
                    explainRibbon.classList.add('hidden');
                    explainRibbon.innerHTML = '';
                }
                return;
            }

            const wasOpen = explainDrawer
                ? explainDrawer.classList.contains('is-open')
                : !explainRibbon.classList.contains('hidden');
            explainRibbon.classList.remove('hidden');
            explainRibbon.innerHTML = buildCleanExplanationHtml();
            if (options.animatePlanSwitch) {
                const stackEl = explainRibbon.querySelector('.explain-stack');
                if (stackEl) stackEl.classList.add('is-plan-switching');
            }
            bindModalValidationEvents();

            if (explainDrawer) {
                explainDrawer.setAttribute('aria-hidden', 'false');
                if (!wasOpen) {
                    explainDrawer.classList.remove('is-open');
                    explainDrawer.style.height = '0px';
                    const innerEl = explainDrawer.querySelector('.algo-explain-drawer-inner');
                    const targetH = innerEl ? innerEl.scrollHeight : explainDrawer.scrollHeight;
                    window.requestAnimationFrame(() => {
                        if (!state.explainExpanded || !explainDrawer) return;
                        explainDrawer.classList.add('is-open');
                        explainDrawer.style.height = `${targetH}px`;
                        explainOpenTimer = window.setTimeout(() => {
                            if (state.explainExpanded && explainDrawer) {
                                explainDrawer.style.height = 'auto';
                            }
                        }, 280);
                    });
                } else {
                    explainDrawer.style.height = 'auto';
                }
            }
        }

        function buildFallbackSuggestionsHtml() {
            const altDays = Array.isArray(state.alternativeDays) ? state.alternativeDays : [];
            const sep = state.separateBookingOptions || null;
            const availDepts = (sep && Array.isArray(sep.availableDepts)) ? sep.availableDepts : [];
            const unavailDepts = (sep && Array.isArray(sep.unavailableDepts)) ? sep.unavailableDepts : [];
            const partialPlan = sep && sep.partialPlan ? sep.partialPlan : null;

            if (altDays.length === 0 && availDepts.length === 0 && unavailDepts.length === 0 && !partialPlan) {
                return '';
            }

            const unavailChips = unavailDepts
                .map(
                    (u) => `
                    <span class="fallback-status-tag is-unavailable">
                        ${escapeHtml(u.deptShortName)}: ${u.reason === 'taken' ? 'Taken' : u.reason === 'closed' ? 'Closed' : 'None left'}
                    </span>`
                )
                .join('');

            const altDaysHtml =
                altDays.length > 0
                    ? `
                    <div class="fallback-group">
                        <div class="fallback-group-title">Try another day (${altDays.length} available)</div>
                        <div class="fallback-chip-list">
                            ${altDays
                                .slice(0, 3)
                                .map(
                                    (d) => `
                                <button type="button" class="fallback-day-chip" data-switch-alt-day="${escapeHtml(d.dayIndex)}">
                                    <span class="fallback-day-top">
                                        <strong>${escapeHtml(d.shortDate)}</strong>
                                        <span class="fallback-day-meta tabular-nums">${d.totalWaitMins === 0 ? '0m wait' : `${escapeHtml(d.totalWaitMins)}m wait`} &middot; Ends ${escapeHtml(d.finishLabel)}</span>
                                    </span>
                                    <span class="fallback-day-sub tabular-nums">${escapeHtml(d.stopSummary)}</span>
                                </button>`
                                )
                                .join('')}
                        </div>
                    </div>`
                    : '';

            const partialHtml = partialPlan
                ? `
                <button type="button" class="fallback-separate-btn is-partial" data-apply-partial-plan>
                    <span class="fallback-sep-main">
                        <strong>Use ${escapeHtml(partialPlan.deptLabels.join(' + '))} on this day</strong>
                        <span class="fallback-sep-sub">${escapeHtml(partialPlan.summaryLabel)} &middot; ${partialPlan.schedule.totalWaitMins === 0 ? '0m wait' : `${escapeHtml(partialPlan.schedule.totalWaitMins)}m wait`}</span>
                    </span>
                    <span class="fallback-sep-cta">Apply</span>
                </button>`
                : '';

            const singleAvailHtml = availDepts
                .map(
                    (d) => `
                    <button type="button" class="fallback-separate-btn" data-quick-book-separate="${escapeHtml(d.firstSlotId)}">
                        <span class="fallback-sep-main">
                            <strong>Book ${escapeHtml(d.deptShortName)} separately</strong>
                            <span class="fallback-sep-sub tabular-nums">${escapeHtml(d.openCount)} open &middot; Next ${escapeHtml(d.firstTimeRange)} (Dr. ${escapeHtml(d.doctorName)})</span>
                        </span>
                        <span class="fallback-sep-cta">Book</span>
                    </button>`
                )
                .join('');

            const sepGroupHtml =
                partialHtml || singleAvailHtml
                    ? `
                    <div class="fallback-group">
                        <div class="fallback-group-title">Or book remaining open slots separately</div>
                        <div class="fallback-chip-list">
                            ${partialHtml}
                            ${singleAvailHtml}
                        </div>
                    </div>`
                    : '';

            return `
                <div class="fallback-suggestions-box">
                    ${unavailChips ? `<div class="fallback-status-row">${unavailChips}</div>` : ''}
                    ${altDaysHtml}
                    ${sepGroupHtml}
                </div>
            `;
        }

        function bindFallbackSuggestionEvents() {
            if (!planSummary) return;
            planSummary.querySelectorAll('[data-switch-alt-day]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const nextDay = parseInt(btn.getAttribute('data-switch-alt-day') || '0', 10);
                    if (!Number.isNaN(nextDay)) {
                        state.selectedDayIndex = nextDay;
                        state.feedback = null;
                        renderAll({ animate: true });
                        void computeFromServer();
                    }
                });
            });

            const partialBtn = planSummary.querySelector('[data-apply-partial-plan]');
            if (partialBtn && state.separateBookingOptions && state.separateBookingOptions.partialPlan) {
                partialBtn.addEventListener('click', () => {
                    const order = state.separateBookingOptions.partialPlan.deptOrder || [];
                    if (order.length > 0) {
                        state.requiredDepts = [...order];
                        state.feedback = null;
                        renderDeptStrip();
                        renderReorderRow();
                        void computeFromServer();
                    }
                });
            }

            planSummary.querySelectorAll('[data-quick-book-separate]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const slotId = btn.getAttribute('data-quick-book-separate');
                    const slotObj = availableSlots.find((s) => s.slotId === slotId);
                    if (slotObj) requestSingleSlotConfirm(slotObj);
                });
            });
        }

        function renderPlanSummaryCard(dayInfo, hasDepts, e1, e2, activeSeq, options = {}) {
            if (!planSummary) return;
            const animateSummary = Boolean(options.animateSummary);
            const switchCls = animateSummary ? ' is-plan-switching' : '';
            const dayTag = `${String(dayInfo.short || 'DAY').toUpperCase()} ${dayInfo.day || ''}`.trim();
            const dateHeader = escapeHtml(dayInfo.fullDate || dayTag);

            if (!hasDepts) {
                const openDaySlots = availableSlots.filter(
                    (s) =>
                        isSlotOpenAndBookable(s) &&
                        s.dayIndex === state.selectedDayIndex &&
                        s.startMins >= state.arrivalMins &&
                        (state.selectedDoctor === 'ALL' || s.doctorName === state.selectedDoctor)
                );
                const docCount = new Set(openDaySlots.map((s) => s.doctorName)).size;

                planSummary.innerHTML = `
                    <div class="summary-kicker-blue">CLINIC SUMMARY &middot; ${escapeHtml(dayTag)}</div>
                    <p class="summary-intro-copy">
                        Tap any slot on the left for instant booking on ${dateHeader}.
                    </p>
                    <div class="summary-availability-box">
                        <div class="summary-availability-eyebrow">LIVE AVAILABILITY</div>
                        <div class="summary-availability-metric tabular-nums">${escapeHtml(openDaySlots.length)} open ${openDaySlots.length === 1 ? 'slot' : 'slots'} &middot; ${escapeHtml(docCount)} ${docCount === 1 ? 'doctor' : 'doctors'}</div>
                        <p class="summary-availability-sub">Select 2+ Departments above to build multi-stop plans.</p>
                    </div>
                `;
                return;
            }

            if (state.loading) {
                planSummary.innerHTML = `
                    <div class="summary-hero-box is-idle${switchCls}">
                        <div class="summary-hero-eyebrow">${dateHeader}</div>
                        <div class="summary-hero-metric">Building plans&hellip;</div>
                        <p class="summary-hero-sub">Scanning slot windows and shortest waiting times.</p>
                    </div>
                `;
                return;
            }

            if (!e1 || e1.status === 'ERROR') {
                const noticeText = state.availabilityNotice || (e1 && e1.errorMessage) || 'Adjust your clinic selection to continue.';
                planSummary.innerHTML = `
                    <div class="summary-hero-box is-warn${switchCls}">
                        <div class="summary-hero-eyebrow">${dateHeader}</div>
                        <div class="summary-hero-metric">Selection incomplete</div>
                        <p class="summary-hero-sub">${escapeHtml(noticeText)}</p>
                    </div>
                    ${buildFallbackSuggestionsHtml()}
                `;
                bindFallbackSuggestionEvents();
                return;
            }

            const suggestions = state.suggestedCombinations || [];
            const activeSug = getActiveSuggestion();

            if (activeSeq) {
                const steps = activeSeq.steps || [];
                const buildTimelineRows = (stList, animateRows = false) =>
                    (stList || [])
                        .map(
                            (st, rowIdx) => `
                            <div class="algo-timeline-row"${animateRows ? ` style="animation-delay:${Math.min(rowIdx * 24, 120)}ms"` : ''}>
                                <span class="algo-timeline-left">
                                    <span class="algo-timeline-idx">${escapeHtml(st.stepNumber)}</span>
                                    <span class="algo-timeline-dept">${escapeHtml(st.deptShortName || st.deptCode)}</span>
                                    <span class="algo-timeline-time">${escapeHtml(st.timeLabel)}</span>
                                </span>
                                <span class="algo-timeline-wait">${st.stepWaitMins === 0 ? 'No wait' : `+${escapeHtml(st.stepWaitMins)}m`}</span>
                            </div>
                        `
                        )
                        .join('');

                const timelineHtml = buildTimelineRows(steps, animateSummary);

                let suggestionsHtml = '';
                if (state.requiredDepts.length >= 2 && suggestions.length > 0) {
                    const visiblePlans = suggestions.slice(0, 4);
                    const itemsHtml = visiblePlans
                        .map((sug, idx) => {
                            const isSelected = idx === state.activeSuggestionIndex;
                            const stopChain = (sug.schedule.steps || [])
                                .map((st) => `${st.deptCode} ${st.timeLabel}`)
                                .join(' → ');
                            const waitLabel =
                                sug.schedule.totalWaitMins === 0
                                    ? '0m wait'
                                    : `${escapeHtml(sug.schedule.totalWaitMins)}m wait`;
                            return `
                                <button type="button"
                                        class="combo-mini-item ${isSelected ? 'is-active' : ''}"
                                        data-summary-pick-suggestion="${idx}">
                                    <span class="combo-radio-circle ${isSelected ? 'is-checked' : ''}" aria-hidden="true">${isSelected ? '&#10003;' : ''}</span>
                                    <span class="combo-mini-content">
                                        <span class="combo-mini-top">
                                            <span class="combo-mini-label">${escapeHtml(sug.label)}</span>
                                            <span class="combo-mini-metric ${sug.schedule.totalWaitMins === 0 ? 'is-zero' : ''} tabular-nums">${waitLabel}</span>
                                        </span>
                                        <span class="combo-mini-chain tabular-nums">${escapeHtml(stopChain)}</span>
                                    </span>
                                </button>
                            `;
                        })
                        .join('');

                    suggestionsHtml = `
                        <div class="combo-mini-wrap">
                            <div class="combo-mini-head">
                                <span>Plans (${visiblePlans.length})</span>
                                <span class="combo-mini-sub">Ends ${escapeHtml(activeSeq.finishLabel)}</span>
                            </div>
                            <div class="combo-mini-list">${itemsHtml}</div>
                        </div>
                    `;
                }

                const headerTag =
                    state.requiredDepts.length >= 2 && activeSug
                        ? `${activeSug.label} · ${dateHeader}`
                        : `Best Match · ${dateHeader}`;

                planSummary.innerHTML = `
                    <div class="summary-hero-box is-active-plan${switchCls}">
                        <div class="summary-hero-eyebrow">${escapeHtml(headerTag)}</div>
                        <div class="summary-hero-metric tabular-nums">${activeSeq.totalWaitMins === 0 ? 'Zero wait' : `${escapeHtml(activeSeq.totalWaitMins)} min wait`}</div>
                        <div class="summary-hero-meta tabular-nums">${steps.length} ${steps.length === 1 ? 'stop' : 'stops'} &middot; Finishes ${escapeHtml(activeSeq.finishLabel)}</div>
                    </div>
                    <div class="algo-summary-timeline${switchCls}">${timelineHtml}</div>
                    ${suggestionsHtml}
                `;

                const switchActiveSuggestion = (idx) => {
                    if (Number.isNaN(idx) || idx === state.activeSuggestionIndex) return;
                    state.activeSuggestionIndex = idx;

                    const nextSug = getActiveSuggestion();
                    const nextSeq = getActiveSequence();
                    if (!nextSeq) {
                        renderLeftColumn({ preserveScroll: true });
                        renderAlgoPanel();
                        return;
                    }

                    const nextSteps = nextSeq.steps || [];
                    const nextHeaderTag =
                        state.requiredDepts.length >= 2 && nextSug
                            ? `${nextSug.label} · ${dayInfo.fullDate || dayTag}`
                            : `Best Match · ${dayInfo.fullDate || dayTag}`;

                    const heroBox = planSummary.querySelector('.summary-hero-box');
                    if (heroBox) {
                        const eyebrowEl = heroBox.querySelector('.summary-hero-eyebrow');
                        const metricEl = heroBox.querySelector('.summary-hero-metric');
                        const metaEl = heroBox.querySelector('.summary-hero-meta');
                        if (eyebrowEl) eyebrowEl.textContent = nextHeaderTag;
                        if (metricEl) metricEl.textContent = nextSeq.totalWaitMins === 0 ? 'Zero wait' : `${nextSeq.totalWaitMins} min wait`;
                        if (metaEl) metaEl.textContent = `${nextSteps.length} ${nextSteps.length === 1 ? 'stop' : 'stops'} · Finishes ${nextSeq.finishLabel}`;
                        heroBox.classList.remove('is-plan-switching');
                        void heroBox.offsetWidth;
                        heroBox.classList.add('is-plan-switching');
                    }

                    const timelineEl = planSummary.querySelector('.algo-summary-timeline');
                    if (timelineEl) {
                        timelineEl.innerHTML = buildTimelineRows(nextSteps, true);
                        timelineEl.classList.remove('is-plan-switching');
                        void timelineEl.offsetWidth;
                        timelineEl.classList.add('is-plan-switching');
                    }

                    const finishSubEl = planSummary.querySelector('.combo-mini-sub');
                    if (finishSubEl) {
                        finishSubEl.textContent = `Ends ${nextSeq.finishLabel}`;
                    }

                    planSummary.querySelectorAll('[data-summary-pick-suggestion]').forEach((itemBtn) => {
                        const bIdx = parseInt(itemBtn.getAttribute('data-summary-pick-suggestion') || '-1', 10);
                        const selectedNow = bIdx === state.activeSuggestionIndex;
                        itemBtn.classList.toggle('is-active', selectedNow);
                        const radioCircle = itemBtn.querySelector('.combo-radio-circle');
                        if (radioCircle) {
                            radioCircle.classList.toggle('is-checked', selectedNow);
                            radioCircle.innerHTML = selectedNow ? '&#10003;' : '';
                        }
                    });

                    if (submitOptimalBtn && exitPrimaryBtn) {
                        submitOptimalBtn.classList.remove('hidden');
                        submitOptimalBtn.textContent = `Schedule Selected Plan (${nextSteps.length} · ${nextSeq.totalWaitMins}m wait)`;
                        submitOptimalBtn.onclick = () => requestItineraryConfirm(nextSeq);
                        exitPrimaryBtn.classList.add('hidden');
                    }

                    renderLeftColumn({ preserveScroll: true, pulseHighlighted: true });

                    if (state.explainExpanded) {
                        renderExplainRibbon({ animatePlanSwitch: true });
                    }
                };

                planSummary.querySelectorAll('[data-summary-pick-suggestion]').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        const idx = parseInt(btn.getAttribute('data-summary-pick-suggestion') || '0', 10);
                        switchActiveSuggestion(idx);
                    });
                });
                return;
            }

            const noPlanText = state.availabilityNotice || (e2 && e2.errorMessage) || 'Try adjusting the Visit Order above or picking another date.';
            planSummary.innerHTML = `
                <div class="summary-hero-box is-warn${switchCls}">
                    <div class="summary-hero-eyebrow">${dateHeader}</div>
                    <div class="summary-hero-metric">No combination fits today</div>
                    <p class="summary-hero-sub">${escapeHtml(noPlanText)}</p>
                </div>
                ${buildFallbackSuggestionsHtml()}
            `;
            bindFallbackSuggestionEvents();
        }

        function renderAlgoPanel(options = {}) {
            const dayInfo = weekDays[state.selectedDayIndex] || weekDays[0] || { short: 'DAY', day: '', fullDate: 'Selected Day' };
            const hasDepts = state.requiredDepts.length > 0;
            const seqForStatus = getActiveSequence();

            renderPlanSummaryCard(dayInfo, hasDepts, state.engine1, state.engine2, seqForStatus, options);

            if (submitOptimalBtn && exitPrimaryBtn) {
                if (seqForStatus) {
                    submitOptimalBtn.classList.remove('hidden');
                    submitOptimalBtn.textContent = `Schedule Selected Plan (${seqForStatus.steps.length} · ${seqForStatus.totalWaitMins}m wait)`;
                    submitOptimalBtn.onclick = () => requestItineraryConfirm(seqForStatus);
                    exitPrimaryBtn.classList.add('hidden');
                } else {
                    submitOptimalBtn.classList.add('hidden');
                    submitOptimalBtn.onclick = null;
                    exitPrimaryBtn.classList.remove('hidden');
                }
            }

            renderExplainRibbon();
        }

        function renderAll(options = {}) {
            renderHeaderControls();
            renderDeptStrip();
            renderReorderRow(options);
            renderLeftColumn(options);
            renderAlgoPanel(options);
        }

        function openModal(initialDayIdx) {
            state.selectedDayIndex = Number.isInteger(initialDayIdx) ? initialDayIdx : 0;
            state.requiredDepts = [];
            state.arrivalMins = 480;
            state.selectedDoctor = 'ALL';
            state.searchQuery = '';
            setDeptPopoverOpen(false, true);
            state.explainExpanded = false;
            state.showValidationDrawer = false;
            state.customValResult = null;
            state.viewMode = 'slots';
            state.slotsDateScope = 'selected';
            state.collapsedDepts = new Set();
            state.collapsedDoctorDepts = new Set();
            if (loadingIndicatorTimer) {
                window.clearTimeout(loadingIndicatorTimer);
                loadingIndicatorTimer = null;
            }
            if (explainCloseTimer) {
                window.clearTimeout(explainCloseTimer);
                explainCloseTimer = null;
            }
            if (explainOpenTimer) {
                window.clearTimeout(explainOpenTimer);
                explainOpenTimer = null;
            }
            if (explainDrawer) {
                explainDrawer.classList.remove('is-open');
                explainDrawer.style.height = '0px';
                explainDrawer.setAttribute('aria-hidden', 'true');
            }
            state.selectedRank = 1;
            state.activeSuggestionIndex = 0;
            state.suggestedCombinations = [];
            state.alternativeDays = [];
            state.separateBookingOptions = null;
            state.availabilityNotice = null;
            state.engine1 = null;
            state.engine2 = null;
            state.loading = false;
            state.feedback = null;
            if (confirmBackdrop) {
                confirmBackdrop.classList.add('hidden');
                confirmBackdrop.classList.remove('is-open', 'is-leaving');
            }
            if (searchInput) searchInput.value = '';
            renderAll({ animate: true, immediate: true });
            openAnimatedOverlay(backdrop);
        }

        function closeModal() {
            setDeptPopoverOpen(false, true);
            closeConfirmPrompt();
            closeAnimatedOverlay(backdrop, 240);
        }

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

        if (confirmCloseBtn) {
            confirmCloseBtn.addEventListener('click', closeConfirmPrompt);
        }

        if (confirmBackdrop) {
            confirmBackdrop.addEventListener('click', (e) => {
                if (e.target === confirmBackdrop) closeConfirmPrompt();
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (state.deptPopoverOpen) {
                    setDeptPopoverOpen(false);
                    return;
                }
                if (confirmBackdrop && !confirmBackdrop.classList.contains('hidden')) {
                    closeConfirmPrompt();
                    return;
                }
                if (!backdrop.classList.contains('hidden')) {
                    closeModal();
                }
            }
        });

        document.addEventListener('click', (e) => {
            if (state.deptPopoverOpen && searchCombo && !searchCombo.contains(e.target)) {
                setDeptPopoverOpen(false);
            }
        });

        document.querySelectorAll('[data-modal-view]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const targetMode = btn.getAttribute('data-modal-view') || 'slots';
                const nextMode = targetMode === 'doctors' ? 'doctors' : 'slots';
                const switched = state.viewMode !== nextMode;
                state.viewMode = nextMode;
                renderAll({ animate: switched });
            });
        });

        if (deptToggleBtn) {
            deptToggleBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                setDeptPopoverOpen(!state.deptPopoverOpen);
                if (state.deptPopoverOpen) {
                    renderDeptStrip();
                }
            });
        }

        if (deptDoneBtn) {
            deptDoneBtn.addEventListener('click', () => {
                setDeptPopoverOpen(false);
            });
        }

        if (deptClearAllBtn) {
            deptClearAllBtn.addEventListener('click', () => {
                state.requiredDepts = [];
                state.feedback = null;
                renderAll({ preserveScroll: true });
                void computeFromServer();
            });
        }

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

        if (daySelect) {
            daySelect.addEventListener('change', () => {
                state.selectedDayIndex = parseInt(daySelect.value, 10) || 0;
                state.feedback = null;
                renderAll({ animate: true });
                void computeFromServer();
            });
        }

        if (doctorSelect) {
            doctorSelect.addEventListener('change', () => {
                state.selectedDoctor = doctorSelect.value || 'ALL';
                renderAll();
                void computeFromServer();
            });
        }

        if (clearDoctorBadge) {
            clearDoctorBadge.addEventListener('click', () => {
                state.selectedDoctor = 'ALL';
                renderAll();
                void computeFromServer();
            });
        }

        if (explainJumpBtn) {
            explainJumpBtn.addEventListener('click', () => {
                if (state.deptPopoverOpen) {
                    setDeptPopoverOpen(false);
                }
                state.explainExpanded = !state.explainExpanded;
                explainJumpBtn.classList.toggle('is-active', state.explainExpanded);
                explainJumpBtn.setAttribute('aria-expanded', state.explainExpanded ? 'true' : 'false');
                if (explainJumpLabel) {
                    explainJumpLabel.textContent = state.explainExpanded ? 'Hide Algorithm Info' : 'Algorithm Info';
                }
                renderExplainRibbon();
            });
        }

        if (feedbackClose) {
            feedbackClose.addEventListener('click', () => {
                state.feedback = null;
                renderHeaderControls();
            });
        }
    }

    /* =========================================================================
       6. ADMIN ALGORITHMS, PROOFS & VALIDATION SUITE
       ========================================================================= */
    function initAdminAlgorithmsConsole() {
        const simRoot = document.getElementById('admin-algo-simulator');
        const valToggleBtn = document.getElementById('admin-validation-toggle');
        const valPanel = document.getElementById('admin-validation-panel');
        const valTbody = document.getElementById('admin-validation-tbody');
        const valRerunBtn = document.getElementById('admin-validation-rerun');
        const valFilterBtns = document.querySelectorAll('[data-admin-val-filter]');

        let adminValFilter = 'core';
        function applyAdminValFilter() {
            if (!valTbody) return;
            valTbody.querySelectorAll('tr').forEach((tr) => {
                const isCore = tr.getAttribute('data-is-core') === 'true';
                tr.classList.toggle('hidden', adminValFilter === 'core' && !isCore);
            });
        }

        if (valToggleBtn && valPanel) {
            valToggleBtn.addEventListener('click', () => {
                const willShow = valPanel.classList.contains('hidden');
                valPanel.classList.toggle('hidden', !willShow);
                valToggleBtn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
                valToggleBtn.classList.toggle('is-open', willShow);
                const lbl = valToggleBtn.querySelector('[data-toggle-label]');
                if (lbl) lbl.textContent = willShow ? 'Hide Validation Test Cases' : 'Expand Validation Test Cases';
                if (willShow) window.setTimeout(refreshAllSegmentSliders, 30);
            });
        }

        valFilterBtns.forEach((btn) => {
            btn.addEventListener('click', () => {
                adminValFilter = btn.getAttribute('data-admin-val-filter') || 'core';
                valFilterBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
                refreshAllSegmentSliders();
                applyAdminValFilter();
            });
        });

        applyAdminValFilter();

        if (valRerunBtn) {
            valRerunBtn.addEventListener('click', async () => {
                valRerunBtn.disabled = true;
                try {
                    const res = await fetch('/Queue/VerificationTests');
                    if (res.ok && valTbody) {
                        const data = await res.json();
                        const results = Array.isArray(data.results) ? data.results : [];
                        valTbody.innerHTML = buildValidationTableRowsHtml(results);
                        applyAdminValFilter();
                    }
                } finally {
                    valRerunBtn.disabled = false;
                }
            });
        }

        // Overview quick expandable card
        const overviewProofBtn = document.getElementById('admin-overview-ds2-toggle');
        const overviewProofPanel = document.getElementById('admin-overview-ds2-panel');
        if (overviewProofBtn && overviewProofPanel) {
            overviewProofBtn.addEventListener('click', () => {
                const willShow = overviewProofPanel.classList.contains('hidden');
                overviewProofPanel.classList.toggle('hidden', !willShow);
                overviewProofBtn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
                overviewProofBtn.classList.toggle('is-open', willShow);
                const lbl = overviewProofBtn.querySelector('[data-toggle-label]');
                if (lbl) lbl.textContent = willShow ? 'Hide Validation Summary' : 'Expand Validation Summary';
            });
        }

        if (!simRoot) return;

        const daySel = document.getElementById('admin-sim-day');
        const arrivalIn = document.getElementById('admin-sim-arrival');
        const deptsIn = document.getElementById('admin-sim-depts');
        const runBtn = document.getElementById('admin-sim-run');
        const summaryBox = document.getElementById('admin-sim-summary');
        const proofToggle = document.getElementById('admin-sim-proof-toggle');
        const proofBody = document.getElementById('admin-sim-proof-body');

        let simState = {
            expanded: false,
            lastData: null,
            arrivalMins: 480,
        };

        function parseDeptList(raw) {
            if (!raw || !raw.trim()) return [];
            return raw
                .split(/[\s,;>]+/)
                .map((s) => s.trim())
                .filter((s) => s.length > 0);
        }

        function renderSimulator() {
            if (!summaryBox || !proofToggle || !proofBody) return;
            const data = simState.lastData;
            if (!data) {
                summaryBox.innerHTML = '<div class="text-muted-xs">Enter department codes or pick an example and click <strong>Compute</strong>.</div>';
                proofToggle.classList.add('hidden');
                proofBody.classList.add('hidden');
                return;
            }

            const e1 = data.engine1;
            const e2 = data.engine2;
            const suggestions = Array.isArray(data.suggestedCombinations) ? data.suggestedCombinations : [];
            const activeSeq =
                (e2 && e2.status === 'SUCCESS' && Array.isArray(e2.evaluatedSchedules) && e2.evaluatedSchedules[0]) ||
                (suggestions[0] && suggestions[0].schedule) ||
                null;

            if (!e1 || e1.status === 'ERROR') {
                summaryBox.innerHTML = `
                    <div class="algo-error-box">
                        <span><strong>Input Check Blocked Request:</strong> ${escapeHtml((e1 && e1.errorMessage) || 'Invalid input.')}</span>
                    </div>
                `;
            } else if (activeSeq) {
                const chain = (activeSeq.steps || [])
                    .map((st) => `${st.deptShortName || st.deptCode} (${st.timeLabel})`)
                    .join(' → ');
                const sugCount = suggestions.length;
                summaryBox.innerHTML = `
                    <div class="algo-summary-card">
                        <div class="algo-box-label">RECOMMENDED SCHEDULE · ${escapeHtml(e1.validCount)} VALID IN THIS ORDER${sugCount > 1 ? ` · ${escapeHtml(sugCount)} SUGGESTED COMBINATIONS` : ''}</div>
                        <div class="algo-box-formula tabular-nums">${escapeHtml(chain)} &middot; ${escapeHtml(activeSeq.totalWaitMins)} mins total wait (Finishes ${escapeHtml(activeSeq.finishLabel)})</div>
                    </div>
                `;
            } else {
                summaryBox.innerHTML = `
                    <div class="algo-error-box">
                        <span>${escapeHtml((e2 && e2.errorMessage) || 'No valid non-overlapping schedule found.')}</span>
                    </div>
                `;
            }

            proofToggle.classList.remove('hidden');
            proofToggle.setAttribute('aria-expanded', simState.expanded ? 'true' : 'false');
            proofToggle.classList.toggle('is-open', simState.expanded);
            const lbl = proofToggle.querySelector('[data-toggle-label]');
            if (lbl) lbl.textContent = simState.expanded ? 'Hide Plain-English Step Breakdown & Formulas' : 'Expand Plain-English Step Breakdown & Formulas';

            if (simState.expanded) {
                proofBody.classList.remove('hidden');
                proofBody.innerHTML = buildStructuredAlgorithmHtml(e1, e2, activeSeq, simState.arrivalMins, { fullHeight: true });
            } else {
                proofBody.classList.add('hidden');
                proofBody.innerHTML = '';
            }
        }

        async function runSimulatorCompute(keepCollapsed) {
            if (keepCollapsed) {
                simState.expanded = false;
            }
            const dayIndex = daySel ? parseInt(daySel.value, 10) || 0 : 0;
            const arrivalMins = arrivalIn ? timeInputToMins(arrivalIn.value) : 480;
            const requiredDepts = deptsIn ? parseDeptList(deptsIn.value) : ['LAB', 'RAD', 'CON'];
            simState.arrivalMins = arrivalMins;

            try {
                const res = await fetch('/Schedule/Compute', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        requiredDepts,
                        arrivalMins,
                        dayIndex,
                        selectedDoctor: 'ALL',
                    }),
                });
                if (res.ok) {
                    simState.lastData = await res.json();
                    renderSimulator();
                }
            } catch {
                // ignore transient network issue
            }
        }

        if (runBtn) {
            runBtn.addEventListener('click', () => {
                void runSimulatorCompute(false);
            });
        }

        if (proofToggle) {
            proofToggle.addEventListener('click', () => {
                simState.expanded = !simState.expanded;
                renderSimulator();
            });
        }

        document.querySelectorAll('[data-sim-preset]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const depts = btn.getAttribute('data-preset-depts') ?? '';
                const arrival = btn.getAttribute('data-preset-arrival') || '08:00';
                const day = btn.getAttribute('data-preset-day') || '0';
                if (deptsIn) deptsIn.value = depts;
                if (arrivalIn) arrivalIn.value = arrival;
                if (daySel) daySel.value = day;
                void runSimulatorCompute(true);
            });
        });

        // Initial compute with proof hidden by default
        void runSimulatorCompute(true);
    }

    document.addEventListener('DOMContentLoaded', () => {
        initAuthAndPrivacy();
        initWorkspaceShell();
        initAppointmentsView();
        initQueueAndAdminLive();
        initScheduleModal();
        initAdminAlgorithmsConsole();
        refreshAllSegmentSliders();
        window.addEventListener('resize', refreshAllSegmentSliders);
    });
})();
