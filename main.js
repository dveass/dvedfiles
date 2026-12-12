/**
 * DVEDFILES Portfolio Interactions
 * Handles Smooth Scrolling, Cinema Video Lightbox, Interactive Play Buttons,
 * and Drag-and-Drop Media Replacement.
 */

document.addEventListener('DOMContentLoaded', () => {
  // ========================================================
  // 1. Smooth scroll & section transitions
  // ========================================================
  const scrollTrigger = document.getElementById('scrollTrigger');
  const targetSection = document.getElementById('motion-graphics');
  const videoModal = document.getElementById('videoModal');

  // Global pointer drag-to-scroll state
  let isPointerDown = false;
  let hasDragged = false;
  let suppressClick = false;
  let suppressClickTimer = null;
  let activePointerId = null;
  let activeCaptureTarget = null;
  let startX = 0;
  let startY = 0;
  let dragStartScrollY = 0;
  let lastX = 0;
  let lastY = 0;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let momentumRaf = null;
  let wheelRaf = null;
  let wheelCurrentY = 0;
  let wheelTargetY = 0;
  let wheelVelocity = 0;
  let lastWheelTime = 0;
  let snapRaf = null;
  let snapTargetY = 0;
  let snapLastY = 0;
  let snapVelocity = 0;
  let snapProgress = 0;
  let lastLockedDownWheelTime = 0;
  let pendingUnlockDelta = 0;
  let moveHistory = [];

  function stopMomentum() {
    if (momentumRaf) {
      cancelAnimationFrame(momentumRaf);
      momentumRaf = null;
    }
  }

  function stopSnapGlide() {
    if (snapRaf !== null) {
      cancelAnimationFrame(snapRaf);
      snapRaf = null;
    }
    snapVelocity = 0;
    snapProgress = 0;
    lastLockedDownWheelTime = 0;
    pendingUnlockDelta = 0;
  }

  function stopWheelSmooth() {
    stopSnapGlide();
    if (wheelRaf !== null) {
      cancelAnimationFrame(wheelRaf);
      wheelRaf = null;
    }
    wheelVelocity = 0;
  }

  const gridLayer = document.getElementById('portfolioGridLayer');
  const GRID_SCROLL_SPEED = 0.35;

  function updateGridPosition(explicitScrollY) {
    if (!gridLayer || prefersReducedMotion) return;
    const scrollY = typeof explicitScrollY === 'number'
      ? explicitScrollY
      : (window.scrollY || document.documentElement.scrollTop || 0);
    const cell = window.innerWidth <= 480 ? 72 : 96;
    const offsetY = -scrollY * GRID_SCROLL_SPEED;
    const wrappedScrollY = ((offsetY % cell) + cell) % cell - cell / 2;
    gridLayer.style.transform = `translate3d(0, ${wrappedScrollY.toFixed(3)}px, 0)`;
  }

  const footerRevealTrack = document.getElementById('footerRevealTrack');
  const siteFooter = document.getElementById('siteFooter');
  const aboutGridLayer = document.getElementById('aboutGridLayer');
  const aboutFallingStage = document.getElementById('aboutFallingStage');
  const aboutBand = document.getElementById('about');
  const aboutBandInner = aboutBand ? aboutBand.querySelector('.footer-band-inner') : null;
  const contactBand = document.getElementById('contact');
  const contactSubtitle = document.getElementById('contactSubtitle');
  const contactSubtitleTyped = document.getElementById('contactSubtitleTyped');
  const contactSubtitleFullText = contactSubtitle ? (contactSubtitle.dataset.text || '').trim() : '';
  const contactDotsLayer = document.getElementById('contactDotsLayer');
  const footerLowerDrawer = document.getElementById('footerLowerDrawer');
  const footerEndWrap = document.getElementById('footerEndWrap');
  const footerEndWrapInner = footerEndWrap ? footerEndWrap.querySelector('.footer-end-wrap-inner') : null;
  const endProgressTrack = document.getElementById('endProgressTrack');
  const endProgressBar = document.getElementById('endProgressBar');
  const CONTACT_PEEK = 32;
  const CONTACT_DOT_CELL = 10;
  const ABOUT_GRID_CELL = 16;
  const END_REVEAL_DELAY_MS = 5000;
  let endRevealed = false;
  let endUnlocked = false;
  let endRevealStartTime = null;
  let endRevealProgressRaf = null;
  let endRevealDotsRaf = null;
  let endRevealTransitionCleanup = null;
  let contactTypingTimer = null;
  let contactTypingCaretTimer = null;
  let contactTypingStarted = false;
  let contactTypingIndex = 0;

  const PERSONAL_WORK_PREVIEWS = [
    'assets/images/righthere.jpeg',
    'assets/images/takeyourmaskoff.jpg',
    'assets/images/newjeans.jpg',
    'assets/images/thatswhatilike.jpg',
    'assets/images/bedchem.jpeg',
    'assets/images/stillwithyou.jpeg',
    'assets/images/sayyes.jpeg',
  ];
  let aboutCardsDropped = false;
  let fallingRaf = null;
  let fallingLastTime = 0;
  let fallingDropStart = 0;
  let fallingIdleFrames = 0;
  const fallingCards = [];

  if (aboutFallingStage) {
    PERSONAL_WORK_PREVIEWS.forEach((src, index) => {
      const cardEl = document.createElement('div');
      cardEl.className = 'about-falling-card';
      const imgEl = document.createElement('img');
      imgEl.src = src;
      imgEl.alt = '';
      imgEl.className = 'about-falling-card-img';
      imgEl.loading = 'eager';
      imgEl.draggable = false;
      cardEl.appendChild(imgEl);
      aboutFallingStage.appendChild(cardEl);
      fallingCards.push({
        el: cardEl,
        slotIdx: index,
        size: 96,
        x: 0,
        y: -140,
        vx: 0,
        vy: 0,
        angle: 0,
        omega: 0,
        restAngle: 0,
        delayMs: 0,
        released: false,
      });
    });
  }

  function getAboutFloorY() {
    if (revealMetrics.active && siteFooter) {
      return Math.max(180, siteFooter.offsetHeight - CONTACT_PEEK);
    }
    if (aboutBand) {
      return Math.max(160, aboutBand.offsetHeight);
    }
    return Math.max(180, window.innerHeight - CONTACT_PEEK);
  }

  function getCardHalfExtent(size, angle) {
    return (size * 0.5) * (Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle)));
  }

  function getCardCorners(card) {
    const half = card.size * 0.5;
    const c = Math.cos(card.angle);
    const s = Math.sin(card.angle);
    return [
      { cx: card.x + (-half * c - -half * s), cy: card.y + (-half * s + -half * c) },
      { cx: card.x + (half * c - -half * s), cy: card.y + (half * s + -half * c) },
      { cx: card.x + (half * c - half * s), cy: card.y + (half * s + half * c) },
      { cx: card.x + (-half * c - half * s), cy: card.y + (-half * s + half * c) },
    ];
  }

  function renderFallingCard(card) {
    const tx = card.x - card.size * 0.5;
    const ty = card.y - card.size * 0.5;
    card.el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${card.angle.toFixed(3)}rad)`;
  }

  function layoutFallingCardsOnFloor() {
    if (!aboutFallingStage || !siteFooter || fallingCards.length === 0) return;
    const stageW = siteFooter.clientWidth || window.innerWidth;
    const floorY = getAboutFloorY();
    const size = Math.round(Math.max(115, Math.min(250, stageW * 0.165)));
    const count = fallingCards.length;
    const minX = size * 0.55 + 8;
    const maxX = Math.max(minX + 1, stageW - size * 0.55 - 8);
    const span = maxX - minX;

    fallingCards.forEach((card) => {
      card.size = size;
      card.el.style.width = `${size}px`;
      card.el.style.height = `${size}px`;
      const ratio = count > 1 ? card.slotIdx / (count - 1) : 0.5;
      const halfW = getCardHalfExtent(size, card.restAngle);
      card.angle = card.restAngle;
      card.x = Math.max(halfW + 12, Math.min(stageW - halfW - 12, minX + ratio * span));
      card.y = floorY - halfW;
      card.vx = 0;
      card.vy = 0;
      card.omega = 0;
      card.released = true;
      card.el.classList.add('is-active');
      renderFallingCard(card);
    });
  }

  function dropAboutCards() {
    if (!aboutFallingStage || !siteFooter || fallingCards.length === 0 || aboutCardsDropped) return;
    aboutCardsDropped = true;

    const stageW = siteFooter.clientWidth || window.innerWidth;
    const floorY = getAboutFloorY();
    const size = Math.round(Math.max(115, Math.min(250, stageW * 0.165)));
    const count = fallingCards.length;
    const minX = size * 0.55 + 8;
    const maxX = Math.max(minX + 1, stageW - size * 0.55 - 8);
    const laneStep = count > 1 ? (maxX - minX) / (count - 1) : 0;

    // Shuffle lane assignments so preview order along the floor feels natural
    const slots = fallingCards.map((_, i) => i);
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = slots[i];
      slots[i] = slots[j];
      slots[j] = tmp;
    }

    fallingCards.forEach((card, idx) => {
      const slot = slots[idx];
      card.slotIdx = slot;
      card.size = size;
      card.el.style.width = `${size}px`;
      card.el.style.height = `${size}px`;
      const jitter = (Math.random() - 0.5) * Math.min(36, laneStep * 0.36);
      const startX = minX + slot * laneStep + jitter;
      card.restAngle = 0;
      card.angle = (Math.random() < 0.5 ? -1 : 1) * (0.18 + Math.random() * 0.34);
      const halfW = getCardHalfExtent(size, card.angle);
      card.x = Math.max(halfW + 12, Math.min(stageW - halfW - 12, startX));
      card.y = -size * 0.85 - Math.random() * 70;
      card.vx = (Math.random() - 0.5) * 140;
      card.vy = Math.random() * 45;
      card.omega = (Math.random() - 0.5) * 2.8;
      card.delayMs = idx * 95 + Math.random() * 55;
      card.released = false;
      card.el.classList.remove('is-active');
    });

    if (prefersReducedMotion) {
      layoutFallingCardsOnFloor();
      return;
    }

    if (fallingRaf !== null) {
      cancelAnimationFrame(fallingRaf);
      fallingRaf = null;
    }

    fallingDropStart = performance.now();
    fallingLastTime = fallingDropStart;
    fallingIdleFrames = 0;

    function stepFallingCards(now) {
      const dt = Math.min(Math.max((now - fallingLastTime) / 1000, 0.001), 0.032);
      fallingLastTime = now;

      const curStageW = siteFooter.clientWidth || window.innerWidth;
      const curFloorY = getAboutFloorY();
      const gravity = 3200;
      const SUBSTEPS = 4;
      const subDt = dt / SUBSTEPS;
      const elapsed = now - fallingDropStart;
      let allReleased = true;
      let allCalm = true;

      for (let i = 0; i < fallingCards.length; i++) {
        const card = fallingCards[i];
        if (!card.released) {
          if (elapsed >= card.delayMs) {
            card.released = true;
            card.el.classList.add('is-active');
          } else {
            allReleased = false;
            allCalm = false;
          }
        }
      }

      for (let step = 0; step < SUBSTEPS; step++) {
        for (let i = 0; i < fallingCards.length; i++) {
          const card = fallingCards[i];
          if (!card.released) continue;

          const inertia = (card.size * card.size) / 6;

          card.vy += gravity * subDt;
          card.vx *= 1 - 0.08 * subDt;
          card.omega *= 1 - 0.12 * subDt;
          card.x += card.vx * subDt;
          card.y += card.vy * subDt;
          card.angle += card.omega * subDt;

          // Readable upright guard so thumbnails never flip upside down
          if (Math.abs(card.angle) > 0.72) {
            card.angle = Math.sign(card.angle) * 0.72;
            card.omega *= -0.3;
          }

          // 4-corner floor impact & corner-slap torque
          const corners = getCardCorners(card);
          let maxPen = 0;
          let contactSumX = 0;
          let contactSumY = 0;
          let contactCount = 0;

          for (let k = 0; k < 4; k++) {
            const corner = corners[k];
            if (corner.cy >= curFloorY - 0.5) {
              const pen = corner.cy - curFloorY;
              if (pen > maxPen) maxPen = pen;
              contactSumX += corner.cx;
              contactSumY += corner.cy;
              contactCount += 1;
            }
          }

          if (maxPen > 0) {
            card.y -= maxPen;
          }

          if (contactCount > 0) {
            const contactX = contactSumX / contactCount;
            const contactY = (contactSumY / contactCount) - maxPen;
            const rx = contactX - card.x;
            const ry = contactY - card.y;
            const vCornerX = card.vx - card.omega * ry;
            const vCornerY = card.vy + card.omega * rx;

            if (vCornerY > 0) {
              const restitution = vCornerY > 220 ? 0.34 : (vCornerY > 75 ? 0.14 : 0);
              const denomN = 1 + (rx * rx) / inertia;
              const jn = -(1 + restitution) * vCornerY / denomN;
              card.vy += jn;
              card.omega += (rx * jn) / inertia;

              const mu = 0.55;
              const denomT = 1 + (ry * ry) / inertia;
              const rawJt = -vCornerX / denomT;
              const maxJt = mu * Math.abs(jn);
              const jt = Math.max(-maxJt, Math.min(maxJt, rawJt));
              card.vx += jt;
              card.omega -= (ry * jt) / inertia;
            }

            if (Math.abs(vCornerY) <= 55) {
              card.vx *= Math.pow(0.04, subDt);
              card.omega *= Math.pow(0.06, subDt);
              if (Math.abs(card.vx) < 2) card.vx = 0;
              if (contactCount >= 2 && Math.abs(card.omega) < 0.06 && card.vx === 0) {
                card.omega = 0;
              }
            }
          }

          // Left/Right wall bounds
          const halfExtent = getCardHalfExtent(card.size, card.angle);
          if (card.x - halfExtent < 12) {
            card.x = 12 + halfExtent;
            card.vx = Math.abs(card.vx) * 0.38;
            card.omega *= 0.65;
          } else if (card.x + halfExtent > curStageW - 12) {
            card.x = curStageW - 12 - halfExtent;
            card.vx = -Math.abs(card.vx) * 0.38;
            card.omega *= 0.65;
          }
        }

        // Card-to-card impact collisions
        for (let i = 0; i < fallingCards.length; i++) {
          const cardA = fallingCards[i];
          if (!cardA.released) continue;
          for (let j = i + 1; j < fallingCards.length; j++) {
            const cardB = fallingCards[j];
            if (!cardB.released) continue;
            const minDist = cardA.size * 0.68;
            const dx = cardB.x - cardA.x;
            const dy = cardB.y - cardA.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < minDist * minDist) {
              const dist = distSq > 0.001 ? Math.sqrt(distSq) : 0.001;
              const nx = distSq > 0.001 ? dx / dist : 1;
              const ny = distSq > 0.001 ? dy / dist : 0;
              const overlap = (minDist - dist) * 0.5;
              cardA.x -= nx * overlap;
              cardA.y -= ny * overlap;
              cardB.x += nx * overlap;
              cardB.y += ny * overlap;

              const cornersA = getCardCorners(cardA);
              let penA = 0;
              for (let k = 0; k < 4; k++) {
                const p = cornersA[k].cy - curFloorY;
                if (p > penA) penA = p;
              }
              if (penA > 0) cardA.y -= penA;

              const cornersB = getCardCorners(cardB);
              let penB = 0;
              for (let k = 0; k < 4; k++) {
                const p = cornersB[k].cy - curFloorY;
                if (p > penB) penB = p;
              }
              if (penB > 0) cardB.y -= penB;

              const halfA = getCardHalfExtent(cardA.size, cardA.angle);
              const halfB = getCardHalfExtent(cardB.size, cardB.angle);
              cardA.x = Math.max(halfA + 12, Math.min(curStageW - halfA - 12, cardA.x));
              cardB.x = Math.max(halfB + 12, Math.min(curStageW - halfB - 12, cardB.x));

              const rvx = cardB.vx - cardA.vx;
              const rvy = cardB.vy - cardA.vy;
              const rvn = rvx * nx + rvy * ny;
              if (rvn < 0) {
                const impulse = -(1 + 0.26) * rvn * 0.5;
                cardA.vx -= impulse * nx;
                cardA.vy -= impulse * ny;
                cardB.vx += impulse * nx;
                cardB.vy += impulse * ny;
                const tx = -ny;
                const ty = nx;
                const rvt = rvx * tx + rvy * ty;
                const spinNudge = (rvt * 0.003) + (impulse * nx * 0.0018);
                cardA.omega = Math.max(-4, Math.min(4, cardA.omega - spinNudge));
                cardB.omega = Math.max(-4, Math.min(4, cardB.omega + spinNudge));
              }
            }
          }
        }
      }

      for (let i = 0; i < fallingCards.length; i++) {
        const card = fallingCards[i];
        if (!card.released) continue;
        const corners = getCardCorners(card);
        let maxCy = corners[0].cy;
        for (let k = 1; k < 4; k++) {
          if (corners[k].cy > maxCy) maxCy = corners[k].cy;
        }
        if (
          Math.abs(curFloorY - maxCy) > 2.5 ||
          Math.abs(card.vx) >= 4 ||
          Math.abs(card.vy) >= 4 ||
          Math.abs(card.omega) >= 0.04
        ) {
          allCalm = false;
        }
        renderFallingCard(card);
      }

      if (allReleased && allCalm) {
        fallingIdleFrames += 1;
      } else {
        fallingIdleFrames = 0;
      }

      if (fallingIdleFrames >= 20 || elapsed > 5500) {
        fallingCards.forEach((card) => {
          card.released = true;
          card.el.classList.add('is-active');
          card.vx = 0;
          card.vy = 0;
          card.omega = 0;
          const halfExtent = getCardHalfExtent(card.size, card.angle);
          card.x = Math.max(halfExtent + 12, Math.min(curStageW - halfExtent - 12, card.x));
          const corners = getCardCorners(card);
          let maxCy = corners[0].cy;
          for (let k = 1; k < 4; k++) {
            if (corners[k].cy > maxCy) maxCy = corners[k].cy;
          }
          if (maxCy > curFloorY) {
            card.y -= (maxCy - curFloorY);
          } else if (curFloorY - maxCy > 2) {
            card.y += (curFloorY - maxCy);
          }
          card.restAngle = card.angle;
          renderFallingCard(card);
        });
        fallingRaf = null;
        return;
      }

      fallingRaf = requestAnimationFrame(stepFallingCards);
    }

    fallingRaf = requestAnimationFrame(stepFallingCards);
  }
  const revealMetrics = {
    active: false,
    trackTop: 0,
    travel: 1,
    lowerH: 0,
    contactH: 0,
    endFullH: 0,
  };

  function applyContactDotsOffset(contactTop) {
    if (!contactDotsLayer || prefersReducedMotion) return;
    const shiftY = ((-contactTop % CONTACT_DOT_CELL) + CONTACT_DOT_CELL) % CONTACT_DOT_CELL;
    contactDotsLayer.style.transform = `translate3d(0, ${shiftY.toFixed(3)}px, 0)`;
  }

  function syncContactDotsFromRect() {
    if (!contactBand || !contactDotsLayer || prefersReducedMotion) return;
    applyContactDotsOffset(contactBand.getBoundingClientRect().top);
  }

  function syncAboutGridFromRect() {
    if (!siteFooter || !aboutGridLayer || prefersReducedMotion) return;
    const footerTop = siteFooter.getBoundingClientRect().top;
    const shiftY = ((-footerTop % ABOUT_GRID_CELL) + ABOUT_GRID_CELL) % ABOUT_GRID_CELL;
    aboutGridLayer.style.transform = `translate3d(0, ${shiftY.toFixed(3)}px, 0)`;
  }

  function startEndRevealDotsSync() {
    if (endRevealTransitionCleanup) {
      endRevealTransitionCleanup();
    }
    if (!contactBand || !contactDotsLayer || prefersReducedMotion) return;
    let stopped = false;
    let trailingRaf = null;
    const start = performance.now();

    function cleanup() {
      stopped = true;
      if (endRevealDotsRaf !== null) {
        cancelAnimationFrame(endRevealDotsRaf);
        endRevealDotsRaf = null;
      }
      if (trailingRaf !== null) {
        cancelAnimationFrame(trailingRaf);
        trailingRaf = null;
      }
      if (footerEndWrap) {
        footerEndWrap.removeEventListener('transitionend', onTransitionEnd);
      }
      if (endRevealTransitionCleanup === cleanup) {
        endRevealTransitionCleanup = null;
      }
    }

    function onTransitionEnd(e) {
      if (e.target === footerEndWrap && e.propertyName === 'height') {
        stopped = true;
        if (endRevealDotsRaf !== null) {
          cancelAnimationFrame(endRevealDotsRaf);
          endRevealDotsRaf = null;
        }
        footerEndWrap.removeEventListener('transitionend', onTransitionEnd);
        syncContactDotsFromRect();
        trailingRaf = requestAnimationFrame(() => {
          trailingRaf = null;
          if (endRevealTransitionCleanup === cleanup) {
            endRevealTransitionCleanup = null;
          }
          syncContactDotsFromRect();
        });
      }
    }

    function stepDots(now) {
      if (stopped) return;
      syncContactDotsFromRect();
      if (now - start < 3500) {
        endRevealDotsRaf = requestAnimationFrame(stepDots);
      } else {
        cleanup();
      }
    }

    endRevealTransitionCleanup = cleanup;
    if (footerEndWrap) {
      footerEndWrap.addEventListener('transitionend', onTransitionEnd);
    }
    endRevealDotsRaf = requestAnimationFrame(stepDots);
  }

  function resetEndProgress() {
    if (endRevealProgressRaf !== null) {
      cancelAnimationFrame(endRevealProgressRaf);
      endRevealProgressRaf = null;
    }
    endRevealStartTime = null;
    if (endProgressTrack) {
      endProgressTrack.classList.remove('is-running');
    }
    if (endProgressBar) {
      endProgressBar.style.transform = 'scaleX(0)';
    }
  }

  function startEndProgress() {
    if (endRevealed || endUnlocked || endRevealProgressRaf !== null) return;
    endRevealStartTime = performance.now();
    if (endProgressTrack) {
      endProgressTrack.classList.add('is-running');
    }
    function stepProgress(now) {
      if (endRevealed || endUnlocked || endRevealStartTime === null) {
        endRevealProgressRaf = null;
        return;
      }
      const progress = Math.min(1, (now - endRevealStartTime) / END_REVEAL_DELAY_MS);
      if (endProgressBar) {
        endProgressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
      }
      if (progress >= 1) {
        endRevealProgressRaf = null;
        endRevealStartTime = null;
        endUnlocked = true;
      } else {
        endRevealProgressRaf = requestAnimationFrame(stepProgress);
      }
    }
    endRevealProgressRaf = requestAnimationFrame(stepProgress);
  }

  function isAtContact(scrollY) {
    if (revealMetrics.active) {
      return Math.max(0, Math.min(1, (scrollY - revealMetrics.trackTop) / revealMetrics.travel)) >= 0.85;
    }
    if (contactBand) {
      return contactBand.getBoundingClientRect().top < window.innerHeight * 0.75;
    }
    return false;
  }

  function tryRevealEndOnScrollDown() {
    if (!endUnlocked || endRevealed) return false;
    const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    if (!isAtContact(scrollY)) return false;
    revealEndAndUpdate();
    return true;
  }

  function revealEndAndUpdate() {
    if (endRevealed) return;
    endRevealed = true;
    if (endRevealProgressRaf !== null) {
      cancelAnimationFrame(endRevealProgressRaf);
      endRevealProgressRaf = null;
    }
    endRevealStartTime = null;
    if (endProgressBar) {
      endProgressBar.style.transform = 'scaleX(1)';
    }
    if (endProgressTrack) {
      endProgressTrack.classList.remove('is-running');
    }
    if (footerRevealTrack) {
      footerRevealTrack.classList.add('is-end-revealed');
    }
    if (footerEndWrap) {
      footerEndWrap.setAttribute('aria-hidden', 'false');
    }
    if (revealMetrics.active) {
      revealMetrics.lowerH = revealMetrics.contactH + revealMetrics.endFullH;
      if (footerRevealTrack) {
        footerRevealTrack.style.setProperty('--footer-lower-h', `${revealMetrics.lowerH}px`);
      }
      updateFooterReveal();

      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const currentScroll = window.scrollY || document.documentElement.scrollTop || 0;
      if (currentScroll < maxScroll - 1) {
        if (prefersReducedMotion) {
          window.scrollTo(0, maxScroll);
          syncScrollVisuals(maxScroll);
        } else {
          stopMomentum();
          if (wheelRaf === null) {
            wheelCurrentY = currentScroll;
            wheelVelocity = 0;
            lastWheelTime = performance.now();
          }
          wheelTargetY = maxScroll;
          if (wheelRaf === null) {
            wheelRaf = requestAnimationFrame(stepWheelSmooth);
          }
        }
      }
    }
    startEndRevealDotsSync();
  }

  function checkEndRevealTimer(scrollY) {
    if (endRevealed || endUnlocked || !footerRevealTrack) return;
    if (isAtContact(scrollY)) {
      startEndProgress();
    } else {
      resetEndProgress();
    }
  }

  function startContactTyping() {
    if (!contactSubtitle || !contactSubtitleTyped || contactTypingStarted) return;
    contactTypingStarted = true;

    if (prefersReducedMotion) {
      contactSubtitleTyped.textContent = contactSubtitleFullText;
      return;
    }

    contactTypingIndex = 0;
    contactSubtitleTyped.textContent = '';
    contactSubtitle.classList.add('is-typing');

    function typeNextChar() {
      if (!contactTypingStarted) {
        contactTypingTimer = null;
        return;
      }
      contactTypingIndex += 1;
      contactSubtitleTyped.textContent = contactSubtitleFullText.slice(0, contactTypingIndex);

      if (contactTypingIndex < contactSubtitleFullText.length) {
        const lastChar = contactSubtitleFullText[contactTypingIndex - 1];
        const delay = lastChar === '?' ? 180 : 32;
        contactTypingTimer = window.setTimeout(typeNextChar, delay);
      } else {
        contactTypingTimer = null;
        contactTypingCaretTimer = window.setTimeout(() => {
          contactTypingCaretTimer = null;
          if (contactSubtitle) {
            contactSubtitle.classList.remove('is-typing');
          }
        }, 650);
      }
    }

    contactTypingTimer = window.setTimeout(typeNextChar, 32);
  }

  function updateFooterTextAnimations(scrollY) {
    if (siteFooter && aboutBand) {
      const footerTop = siteFooter.getBoundingClientRect().top;
      if (prefersReducedMotion || footerTop < window.innerHeight * 0.72) {
        aboutBand.classList.add('is-text-visible');
        dropAboutCards();
      }
    }

    if (contactSubtitle && contactSubtitleTyped) {
      let inContact = false;
      if (revealMetrics.active) {
        const rawP = Math.max(0, Math.min(1, (scrollY - revealMetrics.trackTop) / revealMetrics.travel));
        inContact = rawP >= 0.45;
      } else if (contactBand) {
        inContact = contactBand.getBoundingClientRect().top < window.innerHeight * 0.8;
      }

      if (prefersReducedMotion || inContact) {
        startContactTyping();
      }
    }
  }

  function updateFooterReveal(explicitScrollY) {
    const scrollY = typeof explicitScrollY === 'number'
      ? explicitScrollY
      : (window.scrollY || document.documentElement.scrollTop || 0);
    checkEndRevealTimer(scrollY);
    if (!revealMetrics.active || !aboutBand || !footerLowerDrawer) {
      syncAboutGridFromRect();
      syncContactDotsFromRect();
      updateFooterTextAnimations(scrollY);
      return;
    }
    const rawP = Math.max(0, Math.min(1, (scrollY - revealMetrics.trackTop) / revealMetrics.travel));
    const maxDrawerShift = Math.max(0, revealMetrics.lowerH - CONTACT_PEEK);

    const aboutY = (maxDrawerShift / 2) * (1 - rawP);
    const drawerY = maxDrawerShift * (1 - rawP);
    const drawerYRounded = Math.round(drawerY * 100) / 100;

    aboutBand.style.transform = `translate3d(0, ${aboutY.toFixed(2)}px, 0)`;
    footerLowerDrawer.style.transform = `translate3d(0, ${drawerYRounded.toFixed(2)}px, 0)`;

    syncAboutGridFromRect();
    syncContactDotsFromRect();
    updateFooterTextAnimations(scrollY);
  }

  function setupFooterReveal() {
    if (!footerRevealTrack || !aboutBand || !aboutBandInner || !contactBand || !footerLowerDrawer) return;
    footerRevealTrack.classList.remove('is-reveal-active');
    aboutBand.style.transform = '';
    footerLowerDrawer.style.transform = '';
    if (aboutGridLayer) {
      aboutGridLayer.style.transform = '';
    }
    if (contactDotsLayer) {
      contactDotsLayer.style.transform = '';
    }

    const baseEndFullH = footerEndWrapInner ? footerEndWrapInner.offsetHeight : 0;
    footerRevealTrack.style.setProperty('--footer-end-h', `${baseEndFullH}px`);

    if (prefersReducedMotion || window.innerWidth < 769 || window.innerHeight < 680) {
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      revealMetrics.active = false;
      syncAboutGridFromRect();
      syncContactDotsFromRect();
      checkEndRevealTimer(scrollY);
      return;
    }

    footerRevealTrack.classList.add('is-reveal-active');

    const contactH = contactBand.offsetHeight;
    const endFullH = footerEndWrapInner ? footerEndWrapInner.offsetHeight : 0;
    footerRevealTrack.style.setProperty('--footer-end-h', `${endFullH}px`);
    const aboutInnerH = aboutBandInner.offsetHeight;
    if (aboutInnerH + 40 + contactH + endFullH > window.innerHeight) {
      footerRevealTrack.classList.remove('is-reveal-active');
      const fallbackEndFullH = footerEndWrapInner ? footerEndWrapInner.offsetHeight : 0;
      footerRevealTrack.style.setProperty('--footer-end-h', `${fallbackEndFullH}px`);
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      revealMetrics.active = false;
      syncAboutGridFromRect();
      syncContactDotsFromRect();
      checkEndRevealTimer(scrollY);
      return;
    }

    const lowerH = endRevealed ? (contactH + endFullH) : contactH;
    footerRevealTrack.style.setProperty('--footer-lower-h', `${lowerH}px`);

    const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    revealMetrics.active = true;
    revealMetrics.contactH = contactH;
    revealMetrics.endFullH = endFullH;
    revealMetrics.lowerH = lowerH;
    revealMetrics.trackTop = footerRevealTrack.getBoundingClientRect().top + scrollY;
    revealMetrics.travel = Math.max(1, footerRevealTrack.offsetHeight - window.innerHeight);

    updateFooterReveal(scrollY);
    if (aboutCardsDropped && fallingRaf === null) {
      layoutFallingCardsOnFloor();
    }
  }

  function syncScrollVisuals(explicitScrollY) {
    updateGridPosition(explicitScrollY);
    updateFooterReveal(explicitScrollY);
  }

  function getMotionGraphicsTop() {
    if (!targetSection) return window.innerHeight;
    return Math.round(
      targetSection.getBoundingClientRect().top + (window.scrollY || document.documentElement.scrollTop || 0)
    );
  }

  function createCubicBezier(x1, y1, x2, y2) {
    const ax = 1 - 3 * x2 + 3 * x1;
    const bx = 3 * x2 - 6 * x1;
    const cx = 3 * x1;
    const ay = 1 - 3 * y2 + 3 * y1;
    const by = 3 * y2 - 6 * y1;
    const cy = 3 * y1;

    function sampleX(t) {
      return ((ax * t + bx) * t + cx) * t;
    }
    function sampleY(t) {
      return ((ay * t + by) * t + cy) * t;
    }
    function sampleDX(t) {
      return (3 * ax * t + 2 * bx) * t + cx;
    }

    return function solve(u) {
      if (u <= 0) return 0;
      if (u >= 1) return 1;
      let t = u;
      for (let i = 0; i < 6; i++) {
        const err = sampleX(t) - u;
        if (Math.abs(err) < 1e-5) return sampleY(t);
        const dx = sampleDX(t);
        if (Math.abs(dx) < 1e-6) break;
        t = Math.max(0, Math.min(1, t - err / dx));
      }
      let lo = 0;
      let hi = 1;
      t = u;
      for (let i = 0; i < 12; i++) {
        const x = sampleX(t);
        if (Math.abs(x - u) < 1e-5) break;
        if (u > x) lo = t;
        else hi = t;
        t = 0.5 * (lo + hi);
      }
      return sampleY(t);
    };
  }

  // Exact After Effects Flow Z-graph curve: cubic-bezier(0.77, 0.01, 0.25, 1.00)
  const easeZGraph = createCubicBezier(0.77, 0.01, 0.25, 1.0);

  function glideToY(targetY, { isSnap = false, duration = 1700 } = {}) {
    stopMomentum();
    stopWheelSmooth();

    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const clampedTarget = Math.max(0, Math.min(maxScroll, targetY));
    const startY = window.scrollY || document.documentElement.scrollTop || 0;
    const distance = clampedTarget - startY;

    if (Math.abs(distance) < 2) return;

    if (prefersReducedMotion || duration <= 0) {
      window.scrollTo(0, clampedTarget);
      syncScrollVisuals(clampedTarget);
      return;
    }

    snapTargetY = clampedTarget;
    snapLastY = startY;
    snapVelocity = 0;
    snapProgress = 0;
    lastLockedDownWheelTime = 0;
    pendingUnlockDelta = 0;

    let startTime = null;
    let prevTime = null;

    function stepSnap(now) {
      snapRaf = null;
      if (startTime === null) {
        startTime = now;
        prevTime = now;
      }

      const elapsed = now - startTime;
      const dtSec = Math.max((now - prevTime) / 1000, 0.001);
      prevTime = now;

      const progress = Math.min(elapsed / duration, 1);
      snapProgress = progress;
      const eased = easeZGraph(progress);
      const nextY = startY + distance * eased;

      snapVelocity = (nextY - snapLastY) / dtSec;
      snapLastY = nextY;

      window.scrollTo(0, nextY);
      syncScrollVisuals(nextY);

      // Unlock smoothly right as we reach Motion Graphics if user is still scrolling
      if (isSnap && progress >= 0.62 && progress < 1 && lastLockedDownWheelTime > 0 && (now - lastLockedDownWheelTime) <= 280) {
        handoffSnapToSmoothWheel(Math.min(pendingUnlockDelta, 140) * WHEEL_STEP_SCALE);
        return;
      }

      if (progress < 1) {
        snapRaf = requestAnimationFrame(stepSnap);
      } else {
        snapVelocity = 0;
        snapProgress = 0;
        lastLockedDownWheelTime = 0;
        pendingUnlockDelta = 0;
        window.scrollTo(0, clampedTarget);
        syncScrollVisuals(clampedTarget);
      }
    }

    snapRaf = requestAnimationFrame(stepSnap);
  }

  function handoffSnapToSmoothWheel(extraDelta = 0) {
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const handoffY = snapLastY;
    const handoffV = extraDelta > 0
      ? Math.max(-780, Math.min(780, Math.max(snapVelocity, 420)))
      : Math.max(-780, Math.min(780, snapVelocity));
    const prevTarget = snapTargetY;
    stopSnapGlide();

    wheelCurrentY = handoffY;
    wheelVelocity = handoffV;
    wheelTargetY = extraDelta >= 0
      ? Math.min(maxScroll, Math.max(prevTarget, handoffY) + extraDelta)
      : Math.max(0, handoffY + extraDelta);
    lastWheelTime = performance.now();
    wheelRaf = requestAnimationFrame(stepWheelSmooth);
  }

  function snapToMotionGraphics() {
    if (!targetSection) return;
    glideToY(getMotionGraphicsTop(), { isSnap: true, duration: 1700 });
  }

  function performScrollDown() {
    if (!targetSection) return;
    glideToY(getMotionGraphicsTop(), { isSnap: false, duration: 1700 });
  }

  if (scrollTrigger) {
    scrollTrigger.addEventListener('click', (e) => {
      e.preventDefault();
      performScrollDown();
    });
  }

  // ========================================================
  // 2. Cinema Video Modal Player (Custom Controls: Photos 1 & 2)
  // ========================================================
  const modalVideoPlayer = document.getElementById('modalVideoPlayer');
  const modalVideoTitle = document.getElementById('modalVideoTitle');
  const modalVideoMeta = document.getElementById('modalVideoMeta');
  const modalCloseBtn = document.getElementById('modalCloseBtn');

  // Custom Controls Elements
  const cinemaVideoWrapper = videoModal ? videoModal.querySelector('.cinema-video-wrapper') : null;
  const cinemaControls = document.getElementById('cinemaControls');
  const cinemaFullscreenBtn = document.getElementById('cinemaFullscreenBtn');
  const cinemaVolumeBtn = document.getElementById('cinemaVolumeBtn');
  const cinemaTimelineContainer = document.getElementById('cinemaTimelineContainer');
  const cinemaTimelineTrack = document.getElementById('cinemaTimelineTrack');
  const timelineHoverBar = document.getElementById('timelineHoverBar');
  const timelinePlayedBar = document.getElementById('timelinePlayedBar');
  const cinemaTimeTooltip = document.getElementById('cinemaTimeTooltip');
  const cinemaTimeText = document.getElementById('cinemaTimeText');
  const cinemaPlayFeedback = document.getElementById('cinemaPlayFeedback');
  const cinemaLoader = document.getElementById('cinemaLoader');
  const cinemaLoaderError = document.getElementById('cinemaLoaderError');

  function showVideoLoader(errorMsg = '') {
    if (!cinemaLoader) return;
    if (errorMsg) {
      cinemaLoader.classList.add('is-error');
      cinemaLoader.setAttribute('aria-busy', 'false');
      if (cinemaLoaderError) {
        cinemaLoaderError.textContent = errorMsg;
        cinemaLoaderError.hidden = false;
      }
    } else {
      cinemaLoader.classList.remove('is-error');
      cinemaLoader.setAttribute('aria-busy', 'true');
      if (cinemaLoaderError) {
        cinemaLoaderError.hidden = true;
        cinemaLoaderError.textContent = '';
      }
    }
    cinemaLoader.classList.add('is-active');
  }

  function hideVideoLoader() {
    if (!cinemaLoader) return;
    cinemaLoader.classList.remove('is-active', 'is-error');
    cinemaLoader.setAttribute('aria-busy', 'false');
    if (cinemaLoaderError) {
      cinemaLoaderError.hidden = true;
      cinemaLoaderError.textContent = '';
    }
  }

  let isTimelineScrubbing = false;
  let timelineRaf = null;
  let controlsIdleTimer = null;
  let feedbackTimer = null;
  let savedVolume = 1;

  function setPlayedProgress(ratio) {
    if (!timelinePlayedBar) return;
    const clamped = Math.max(0, Math.min(1, ratio || 0));
    timelinePlayedBar.style.transform = `scaleX(${clamped})`;
  }

  function syncPlayedBar() {
    if (!modalVideoPlayer || isTimelineScrubbing) return;
    const duration = getDuration();
    const current = modalVideoPlayer.currentTime || 0;
    setPlayedProgress(duration > 0 ? current / duration : 0);
  }

  function stopTimelineLoop() {
    if (timelineRaf !== null) {
      cancelAnimationFrame(timelineRaf);
      timelineRaf = null;
    }
  }

  function tickTimelineLoop() {
    timelineRaf = null;
    if (!modalVideoPlayer || modalVideoPlayer.paused || modalVideoPlayer.ended || !videoModal || !videoModal.open) {
      return;
    }
    syncPlayedBar();
    timelineRaf = requestAnimationFrame(tickTimelineLoop);
  }

  function startTimelineLoop() {
    if (timelineRaf === null) {
      timelineRaf = requestAnimationFrame(tickTimelineLoop);
    }
  }

  function formatTime(seconds) {
    if (isNaN(seconds) || !isFinite(seconds) || seconds < 0) return '0:00';
    const total = Math.floor(seconds);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const padSecs = secs < 10 ? `0${secs}` : `${secs}`;

    if (hrs > 0) {
      const padMins = mins < 10 ? `0${mins}` : `${mins}`;
      return `${hrs}:${padMins}:${padSecs}`;
    }
    return `${mins}:${padSecs}`;
  }

  function getDuration() {
    if (!modalVideoPlayer) return 0;
    const d = modalVideoPlayer.duration;
    return (!isNaN(d) && isFinite(d) && d > 0) ? d : 0;
  }

  function flashPlayFeedback(type) {
    if (!cinemaPlayFeedback) return;
    if (feedbackTimer) clearTimeout(feedbackTimer);
    cinemaPlayFeedback.classList.remove('show-play', 'show-pause', 'flash');
    void cinemaPlayFeedback.offsetWidth; // force reflow
    cinemaPlayFeedback.classList.add(type === 'play' ? 'show-play' : 'show-pause', 'flash');
    feedbackTimer = setTimeout(() => {
      cinemaPlayFeedback.classList.remove('flash');
    }, 380);
  }

  function togglePlayPause() {
    if (!modalVideoPlayer) return;
    if (modalVideoPlayer.paused) {
      modalVideoPlayer.play().catch(() => {});
      flashPlayFeedback('play');
    } else {
      modalVideoPlayer.pause();
      flashPlayFeedback('pause');
    }
  }

  function toggleFullscreen() {
    if (!cinemaVideoWrapper) return;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (cinemaVideoWrapper.requestFullscreen) {
        cinemaVideoWrapper.requestFullscreen().catch(() => {});
      } else if (cinemaVideoWrapper.webkitRequestFullscreen) {
        cinemaVideoWrapper.webkitRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    }
  }

  function handleFullscreenChange() {
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    if (cinemaFullscreenBtn) {
      const iconFs = cinemaFullscreenBtn.querySelector('.icon-fullscreen');
      const iconExit = cinemaFullscreenBtn.querySelector('.icon-exit-fullscreen');
      if (iconFs && iconExit) {
        iconFs.style.display = isFs ? 'none' : 'block';
        iconExit.style.display = isFs ? 'block' : 'none';
      }
    }
  }

  document.addEventListener('fullscreenchange', handleFullscreenChange);
  document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

  function updateVolumeIcon(isMuted) {
    if (!cinemaVolumeBtn) return;
    const iconVol = cinemaVolumeBtn.querySelector('.icon-volume');
    const iconMuted = cinemaVolumeBtn.querySelector('.icon-muted');
    if (iconVol && iconMuted) {
      iconVol.style.display = isMuted ? 'none' : 'block';
      iconMuted.style.display = isMuted ? 'block' : 'none';
    }
  }

  function toggleVolume() {
    if (!modalVideoPlayer) return;
    if (modalVideoPlayer.muted || modalVideoPlayer.volume === 0) {
      modalVideoPlayer.muted = false;
      modalVideoPlayer.volume = savedVolume > 0 ? savedVolume : 1;
      updateVolumeIcon(false);
    } else {
      savedVolume = modalVideoPlayer.volume || 1;
      modalVideoPlayer.muted = true;
      updateVolumeIcon(true);
    }
  }

  function wakeControls() {
    if (!cinemaVideoWrapper) return;
    cinemaVideoWrapper.classList.remove('controls-idle');
    if (controlsIdleTimer) clearTimeout(controlsIdleTimer);

    if (modalVideoPlayer && !modalVideoPlayer.paused) {
      controlsIdleTimer = setTimeout(() => {
        if (!isTimelineScrubbing) {
          cinemaVideoWrapper.classList.add('controls-idle');
        }
      }, 2800);
    }
  }

  // Timeline hover & position tracker (Photo 2)
  function updateTimelineHover(e) {
    if (!cinemaTimelineTrack || !cinemaTimeTooltip || !cinemaTimeText || !timelineHoverBar) return;
    const rect = cinemaTimelineTrack.getBoundingClientRect();
    if (rect.width <= 0) return;

    const clientX = e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : 0);
    const offsetX = Math.max(0, Math.min(clientX - rect.left, rect.width));
    const percent = offsetX / rect.width;
    const duration = getDuration();
    const hoverTime = percent * duration;

    // Time text: 0:09 / 0:18
    cinemaTimeText.textContent = `${formatTime(hoverTime)} / ${formatTime(duration)}`;

    // Clamp tooltip position so it stays horizontally centered on cursor and within container bounds
    const tooltipWidth = cinemaTimeTooltip.offsetWidth || 76;
    const halfWidth = tooltipWidth / 2;
    const clampedX = Math.max(halfWidth, Math.min(offsetX, rect.width - halfWidth));
    cinemaTimeTooltip.style.left = `${clampedX}px`;

    // Time length / preview bar follows cursor
    timelineHoverBar.style.width = `${percent * 100}%`;
  }

  function seekTimeline(e) {
    if (!cinemaTimelineTrack || !modalVideoPlayer) return;
    const rect = cinemaTimelineTrack.getBoundingClientRect();
    if (rect.width <= 0) return;

    const clientX = e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : 0);
    const offsetX = Math.max(0, Math.min(clientX - rect.left, rect.width));
    const percent = offsetX / rect.width;
    const duration = getDuration();

    if (duration > 0) {
      modalVideoPlayer.currentTime = percent * duration;
    }
    setPlayedProgress(percent);
    updateTimelineHover(e);
  }

  // Setup Timeline Interactions
  if (cinemaTimelineContainer && cinemaTimelineTrack) {
    cinemaTimelineContainer.addEventListener('pointerenter', (e) => {
      cinemaTimelineContainer.classList.add('is-hovering');
      updateTimelineHover(e);
      wakeControls();
    });

    cinemaTimelineContainer.addEventListener('pointermove', (e) => {
      updateTimelineHover(e);
      if (isTimelineScrubbing) {
        seekTimeline(e);
      }
      wakeControls();
    });

    cinemaTimelineContainer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      isTimelineScrubbing = true;
      cinemaTimelineContainer.classList.add('is-scrubbing');
      seekTimeline(e);
      wakeControls();

      try {
        cinemaTimelineContainer.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    function finishScrubbing(e) {
      if (isTimelineScrubbing) {
        isTimelineScrubbing = false;
        cinemaTimelineContainer.classList.remove('is-scrubbing');
        try {
          if (e && e.pointerId && cinemaTimelineContainer.hasPointerCapture(e.pointerId)) {
            cinemaTimelineContainer.releasePointerCapture(e.pointerId);
          }
        } catch (_) {}
        wakeControls();
      }
    }

    cinemaTimelineContainer.addEventListener('pointerup', finishScrubbing);
    cinemaTimelineContainer.addEventListener('pointercancel', finishScrubbing);

    cinemaTimelineContainer.addEventListener('pointerleave', () => {
      if (!isTimelineScrubbing) {
        cinemaTimelineContainer.classList.remove('is-hovering');
        if (timelineHoverBar) timelineHoverBar.style.width = '0%';
      }
    });
  }

  // Playback Progress
  if (modalVideoPlayer) {
    modalVideoPlayer.addEventListener('timeupdate', () => {
      syncPlayedBar();
    });

    modalVideoPlayer.addEventListener('seeked', () => {
      syncPlayedBar();
    });

    modalVideoPlayer.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePlayPause();
      wakeControls();
    });

    modalVideoPlayer.addEventListener('play', () => {
      syncPlayedBar();
      startTimelineLoop();
      wakeControls();
    });

    modalVideoPlayer.addEventListener('pause', () => {
      stopTimelineLoop();
      if (cinemaVideoWrapper) cinemaVideoWrapper.classList.remove('controls-idle');
      if (controlsIdleTimer) clearTimeout(controlsIdleTimer);
    });

    modalVideoPlayer.addEventListener('ended', () => {
      stopTimelineLoop();
    });

    modalVideoPlayer.addEventListener('loadstart', () => {
      if (!videoModal || !videoModal.open) return;
      showVideoLoader();
    });

    modalVideoPlayer.addEventListener('waiting', () => {
      if (!videoModal || !videoModal.open) return;
      showVideoLoader();
    });

    modalVideoPlayer.addEventListener('playing', () => {
      hideVideoLoader();
      if (cinemaVideoWrapper) cinemaVideoWrapper.classList.add('has-video-loaded');
      syncPlayedBar();
      startTimelineLoop();
    });

    modalVideoPlayer.addEventListener('canplay', () => {
      if (modalVideoPlayer.currentTime > 0 || modalVideoPlayer.readyState >= 3) {
        hideVideoLoader();
      }
      if (cinemaVideoWrapper) cinemaVideoWrapper.classList.add('has-video-loaded');
    });

    modalVideoPlayer.addEventListener('canplaythrough', () => {
      hideVideoLoader();
    });

    modalVideoPlayer.addEventListener('error', () => {
      if (!videoModal || !videoModal.open) return;
      showVideoLoader('Unable to load video.');
    });

    modalVideoPlayer.addEventListener('loadedmetadata', () => {
      const d = getDuration();
      if (cinemaTimeText) {
        cinemaTimeText.textContent = `0:00 / ${formatTime(d)}`;
      }
      if (cinemaVideoWrapper) cinemaVideoWrapper.classList.add('has-video-loaded');
      syncPlayedBar();
    });
  }

  // Action Buttons
  if (cinemaFullscreenBtn) {
    cinemaFullscreenBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFullscreen();
      wakeControls();
    });
  }

  if (cinemaVolumeBtn) {
    cinemaVolumeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleVolume();
      wakeControls();
    });
  }

  // Wrapper Mouse Activity (Auto-hide controls)
  if (cinemaVideoWrapper) {
    ['mousemove', 'pointermove', 'pointerdown'].forEach((evt) => {
      cinemaVideoWrapper.addEventListener(evt, wakeControls, { passive: true });
    });

    cinemaVideoWrapper.addEventListener('mouseleave', () => {
      if (modalVideoPlayer && !modalVideoPlayer.paused && !isTimelineScrubbing) {
        if (controlsIdleTimer) clearTimeout(controlsIdleTimer);
        cinemaVideoWrapper.classList.add('controls-idle');
      }
    });
  }

  // Keyboard Shortcuts while Modal is Open
  window.addEventListener('keydown', (e) => {
    if (!videoModal || !videoModal.open) return;
    if (e.target && ['input', 'textarea', 'select'].includes(e.target.tagName.toLowerCase())) return;

    if (e.key === ' ' || e.key === 'k' || e.key === 'K') {
      e.preventDefault();
      togglePlayPause();
      wakeControls();
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      toggleFullscreen();
      wakeControls();
    } else if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      toggleVolume();
      wakeControls();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (modalVideoPlayer) {
        modalVideoPlayer.currentTime = Math.max(0, modalVideoPlayer.currentTime - 5);
      }
      wakeControls();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (modalVideoPlayer) {
        modalVideoPlayer.currentTime = Math.min(getDuration(), modalVideoPlayer.currentTime + 5);
      }
      wakeControls();
    } else if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
    }
  });

  function openVideoModal(videoSrc, titleText, metaText, aspectType = 'widescreen') {
    if (!videoModal || !modalVideoPlayer || !videoSrc) return;
    stopMomentum();
    stopWheelSmooth();
    document.documentElement.classList.add('modal-open');

    // Reset any ongoing drag states so cursor is clean
    isPointerDown = false;
    hasDragged = false;
    document.body.classList.remove('is-dragging');

    if (modalVideoTitle) {
      modalVideoTitle.textContent = titleText || 'VIDEO SHOWCASE';
    }
    if (modalVideoMeta) {
      modalVideoMeta.textContent = metaText || '';
    }

    // Set wrapper aspect placeholder before video loads
    if (cinemaVideoWrapper) {
      cinemaVideoWrapper.classList.remove('has-video-loaded', 'is-vertical', 'is-square', 'is-widescreen');
      if (aspectType === 'vertical' || aspectType === '9-16') {
        cinemaVideoWrapper.classList.add('is-vertical');
      } else if (aspectType === 'square' || aspectType === '1-1') {
        cinemaVideoWrapper.classList.add('is-square');
      } else {
        cinemaVideoWrapper.classList.add('is-widescreen');
      }
    }

    // Activate loading screen immediately
    showVideoLoader();

    modalVideoPlayer.controls = false;
    modalVideoPlayer.loop = true;
    modalVideoPlayer.src = videoSrc;
    modalVideoPlayer.load();

    // Reset UI state
    stopTimelineLoop();
    setPlayedProgress(0);
    if (timelineHoverBar) timelineHoverBar.style.width = '0%';
    if (cinemaTimelineContainer) cinemaTimelineContainer.classList.remove('is-hovering', 'is-scrubbing');
    if (cinemaVideoWrapper) cinemaVideoWrapper.classList.remove('controls-idle');
    updateVolumeIcon(modalVideoPlayer.muted);

    videoModal.classList.remove('is-closing');
    isClosingModal = false;

    if (typeof videoModal.showModal === 'function') {
      videoModal.showModal();
    } else {
      videoModal.setAttribute('open', '');
    }

    modalVideoPlayer.onended = () => {
      modalVideoPlayer.currentTime = 0;
      modalVideoPlayer.play().catch(() => {});
    };

    modalVideoPlayer.play().then(() => {
      wakeControls();
    }).catch(() => {
      // Browser autoplay policy might require manual user tap on play
      wakeControls();
    });
  }

  let isClosingModal = false;

  function finalizeModalClose() {
    hideVideoLoader();
    if (modalVideoPlayer) {
      modalVideoPlayer.pause();
      modalVideoPlayer.currentTime = 0;
    }
    if (controlsIdleTimer) {
      clearTimeout(controlsIdleTimer);
      controlsIdleTimer = null;
    }
    if (cinemaVideoWrapper) {
      cinemaVideoWrapper.classList.remove('controls-idle', 'has-video-loaded', 'is-vertical', 'is-square', 'is-widescreen');
    }
    if (cinemaTimelineContainer) {
      cinemaTimelineContainer.classList.remove('is-hovering', 'is-scrubbing');
    }
    if (timelineHoverBar) timelineHoverBar.style.width = '0%';
    stopTimelineLoop();
    setPlayedProgress(0);
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      try {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } catch (_) {}
    }
    if (typeof videoModal.close === 'function' && videoModal.open) {
      videoModal.close();
    } else {
      videoModal.removeAttribute('open');
    }
    if (modalVideoPlayer) {
      modalVideoPlayer.removeAttribute('src');
      modalVideoPlayer.load();
    }
    videoModal.classList.remove('is-closing');
    document.documentElement.classList.remove('modal-open');
    isClosingModal = false;
  }

  function closeVideoModal() {
    if (!videoModal || isClosingModal) return;
    if (!videoModal.open) {
      finalizeModalClose();
      return;
    }
    isClosingModal = true;
    stopTimelineLoop();
    if (modalVideoPlayer) {
      modalVideoPlayer.pause();
    }
    videoModal.classList.add('is-closing');
    setTimeout(finalizeModalClose, 190);
  }

  if (modalCloseBtn) {
    modalCloseBtn.addEventListener('click', closeVideoModal);
  }

  if (videoModal) {
    videoModal.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeVideoModal();
    });

    videoModal.addEventListener('close', () => {
      isClosingModal = false;
      stopTimelineLoop();
      videoModal.classList.remove('is-closing');
      document.documentElement.classList.remove('modal-open');
      if (modalVideoPlayer) {
        modalVideoPlayer.pause();
      }
      if (controlsIdleTimer) {
        clearTimeout(controlsIdleTimer);
        controlsIdleTimer = null;
      }
    });

    // Light-dismiss click outside video wrapper (on backdrop)
    videoModal.addEventListener('click', (event) => {
      const wrapper = videoModal.querySelector('.cinema-video-wrapper');
      if (!wrapper) return;
      const rect = wrapper.getBoundingClientRect();
      const isInsideWrapper = (
        rect.top <= event.clientY &&
        event.clientY <= rect.bottom &&
        rect.left <= event.clientX &&
        event.clientX <= rect.right
      );
      if (!isInsideWrapper) {
        closeVideoModal();
      }
    });
  }

  // ========================================================
  // 3. Play Button & Media Box Click Triggers
  // ========================================================
  const mediaBoxes = document.querySelectorAll('.media-box');

  mediaBoxes.forEach((box) => {
    // If this box is a hyperlink or lacks a video source, skip video modal trigger
    if (box.tagName === 'A' || box.hasAttribute('href') || !box.dataset.video) {
      return;
    }

    const playBtn = box.querySelector('.play-btn');

    function triggerPlay(e) {
      if (e) e.stopPropagation();
      const workItem = box.closest('article');
      const titleEl = workItem ? workItem.querySelector('.item-title') : null;
      const metaEl = workItem ? (workItem.querySelector('.item-desc') || workItem.querySelector('.item-meta')) : null;

      const videoSrc = box.dataset.video || 'assets/video/takeyourmaskoff.mp4';
      const titleText = titleEl ? titleEl.textContent.trim() : 'VIDEO SHOWCASE';
      const metaText = metaEl ? metaEl.textContent.trim() : '';

      let aspectType = 'widescreen';
      if (box.classList.contains('aspect-9-16')) {
        aspectType = 'vertical';
      } else if (box.classList.contains('aspect-1-1')) {
        aspectType = 'square';
      }

      openVideoModal(videoSrc, titleText, metaText, aspectType);
    }

    if (playBtn) {
      playBtn.addEventListener('click', triggerPlay);
    }

    // Also clicking anywhere on the media card triggers playback
    box.addEventListener('click', triggerPlay);

    // Image error fallback handling: if an image path is missing, keep card clean
    const img = box.querySelector('.media-thumb');
    if (img) {
      img.addEventListener('error', () => {
        img.classList.add('img-fallback');
      });
    }

    // ========================================================
    // 4. Drag-and-drop replacement for quick testing
    // ========================================================
    box.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
      box.style.borderColor = '#fbbf24';
    });

    box.addEventListener('dragleave', (e) => {
      e.preventDefault();
      e.stopPropagation();
      box.style.borderColor = '';
    });

    box.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      box.style.borderColor = '';

      const files = e.dataTransfer.files;
      if (files && files.length > 0) {
        const file = files[0];
        const fileUrl = URL.createObjectURL(file);

        if (file.type.startsWith('video/')) {
          // Update the video path for this slot
          box.dataset.video = fileUrl;
          const workItem = box.closest('article');
          const titleEl = workItem ? workItem.querySelector('.item-title') : null;
          const metaEl = workItem ? workItem.querySelector('.item-meta') : null;
          let aspectType = box.classList.contains('aspect-9-16') ? 'vertical' : (box.classList.contains('aspect-1-1') ? 'square' : 'widescreen');
          openVideoModal(fileUrl, titleEl ? titleEl.textContent.trim() : file.name, metaEl ? metaEl.textContent.trim() : 'Local File Preview', aspectType);
        } else if (file.type.startsWith('image/')) {
          // Update the thumbnail image
          let thumb = box.querySelector('.media-thumb');
          if (!thumb) {
            thumb = document.createElement('img');
            thumb.className = 'media-thumb';
            box.insertBefore(thumb, box.firstChild);
          }
          thumb.draggable = false;
          thumb.oncontextmenu = () => false;
          thumb.classList.remove('img-fallback');
          thumb.src = fileUrl;
          thumb.alt = file.name;
        }
      }
    });
  });

  // ========================================================
  // 5. Drag and drop for the Hero Banner photo
  // ========================================================
  const heroWrapper = document.querySelector('.hero-media-wrapper');
  const heroImg = document.getElementById('heroBannerImg');

  if (heroWrapper && heroImg) {
    heroWrapper.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
      heroWrapper.style.outline = '2px dashed #fbbf24';
      heroWrapper.style.outlineOffset = '8px';
    });

    heroWrapper.addEventListener('dragleave', (e) => {
      e.preventDefault();
      e.stopPropagation();
      heroWrapper.style.outline = '';
    });

    heroWrapper.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      heroWrapper.style.outline = '';

      const files = e.dataTransfer.files;
      if (files && files.length > 0 && files[0].type.startsWith('image/')) {
        heroImg.src = URL.createObjectURL(files[0]);
      }
    });
    // Easter Egg: 5 Clicks on hero banner photo plays deepmeow.mp3 & displays Minecraft achievement (triggers once)
    let heroClickCount = 0;
    let heroClickResetTimer = null;
    let toastTimeout = null;
    let meowAudio = null;
    let achievementTriggered = false;

    function playEasterEggSound() {
      try {
        if (!meowAudio) {
          meowAudio = new Audio('assets/sound/deepmeow.mp3');
          meowAudio.preload = 'auto';
        }
        meowAudio.currentTime = 0;
        meowAudio.play().catch((err) => {
          console.warn('Audio playback prevented:', err);
        });
      } catch (err) {
        console.warn('Audio initialization error:', err);
      }
    }

    function showMinecraftAchievement() {
      if (achievementTriggered) return;
      achievementTriggered = true;

      // Remove listener so it can never trigger again
      heroWrapper.removeEventListener('click', handleHeroBannerClick);

      playEasterEggSound();

      const toast = document.getElementById('minecraftToast');
      if (toast) {
        if (toastTimeout) {
          clearTimeout(toastTimeout);
        }
        toast.classList.add('show');
        toast.setAttribute('aria-hidden', 'false');

        // Displays like a Minecraft achievement toast then slides back up
        toastTimeout = setTimeout(() => {
          toast.classList.remove('show');
          toast.setAttribute('aria-hidden', 'true');
          toastTimeout = null;
        }, 4200);
      }
    }

    function handleHeroBannerClick(e) {
      if (achievementTriggered) return;
      if (e && e.button !== 0) return;
      if (hasDragged || suppressClick) return;

      heroClickCount += 1;

      if (heroClickResetTimer) {
        clearTimeout(heroClickResetTimer);
      }

      if (heroClickCount >= 5) {
        heroClickCount = 0;
        showMinecraftAchievement();
      } else {
        // Reset counter if taps pause for 2.5 seconds
        heroClickResetTimer = setTimeout(() => {
          heroClickCount = 0;
          heroClickResetTimer = null;
        }, 2500);
      }
    }

    heroWrapper.addEventListener('click', handleHeroBannerClick);
  }

  // ========================================================
  // 6. Drag-To-Scroll (Smooth 1:1 Left-Click Mouse Dragging with Natural Inertia)
  // ========================================================

  function startMomentum(initialVelocity) {
    stopMomentum();
    if (Math.abs(initialVelocity) < 0.08) return;

    // initialVelocity is in px/ms; convert to per-frame delta (~16.67ms)
    let currentVelocity = initialVelocity * 16.67;
    const maxVelocity = 65;
    currentVelocity = Math.max(-maxVelocity, Math.min(maxVelocity, currentVelocity));

    let lastFrameTime = performance.now();

    function step(timestamp) {
      if (isPointerDown) {
        return;
      }

      const elapsed = Math.min(timestamp - lastFrameTime, 32);
      lastFrameTime = timestamp;

      // Tight, natural friction decay
      const friction = Math.pow(0.92, elapsed / 16.67);
      currentVelocity *= friction;

      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const currentScroll = window.scrollY || document.documentElement.scrollTop;

      // Hard stop cleanly at boundaries
      if ((currentScroll <= 0.5 && currentVelocity < 0) || (currentScroll >= maxScroll - 1 && currentVelocity > 0)) {
        currentVelocity = 0;
      }

      if (Math.abs(currentVelocity) > 0.3) {
        window.scrollBy(0, currentVelocity);
        syncScrollVisuals();
        momentumRaf = requestAnimationFrame(step);
      } else {
        momentumRaf = null;
      }
    }

    momentumRaf = requestAnimationFrame(step);
  }

  function activateClickSuppression() {
    suppressClick = true;
    if (suppressClickTimer) {
      clearTimeout(suppressClickTimer);
    }
    // Auto-expire after 350ms just in case the browser did not dispatch a click event
    suppressClickTimer = setTimeout(() => {
      suppressClick = false;
      suppressClickTimer = null;
    }, 350);
  }

  // Multiplier so left-click drag feels as swift and responsive as mouse scroll wheel
  const DRAG_SPEED_MULTIPLIER = 2.4;

  function endDrag() {
    if (!isPointerDown) return;
    isPointerDown = false;

    // Safely release pointer capture
    if (activeCaptureTarget && activePointerId !== null) {
      try {
        if (typeof activeCaptureTarget.hasPointerCapture === 'function' &&
          activeCaptureTarget.hasPointerCapture(activePointerId)) {
          activeCaptureTarget.releasePointerCapture(activePointerId);
        }
      } catch (_) { }
      activeCaptureTarget = null;
      activePointerId = null;
    }

    document.body.classList.remove('is-dragging');

    if (hasDragged) {
      activateClickSuppression();

      const now = performance.now();
      let releaseVelocity = 0;
      const recentMoves = moveHistory.filter(m => (now - m.time) <= 60);

      if (recentMoves.length >= 2) {
        const oldest = recentMoves[0];
        const latest = recentMoves[recentMoves.length - 1];
        const dt = latest.time - oldest.time;
        // Only trigger momentum if pointer was actively moving when released (not paused/held still)
        if ((now - latest.time) <= 45 && dt >= 15) {
          const dy = latest.y - oldest.y;
          // Dragging up (dy < 0) scrolls down (positive velocity), scaled to scroll-wheel speed
          releaseVelocity = (-dy / dt) * DRAG_SPEED_MULTIPLIER;
        }
      }

      moveHistory = [];

      const currentScroll = window.scrollY || document.documentElement.scrollTop || 0;
      const motionTop = getMotionGraphicsTop();
      if (dragStartScrollY < motionTop - 20 && currentScroll > dragStartScrollY + 15 && currentScroll < motionTop - 20) {
        snapToMotionGraphics();
      } else if (Math.abs(releaseVelocity) > 0.08) {
        startMomentum(releaseVelocity);
      }
    } else {
      moveHistory = [];
    }
  }

  window.addEventListener('pointerdown', (e) => {
    // Only primary left mouse button (or pen). Mobile touch uses native compositor touch scroll.
    if (e.button !== 0 || e.pointerType === 'touch') return;

    // Do not initiate drag-scroll inside video modal dialog or form controls
    if (videoModal && videoModal.open) return;
    if (e.target.closest('#videoModal, input, textarea, select')) return;

    stopMomentum();
    stopWheelSmooth();

    isPointerDown = true;
    hasDragged = false;
    dragStartScrollY = window.scrollY || document.documentElement.scrollTop || 0;
    startX = e.clientX;
    startY = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;
    const now = performance.now();
    moveHistory = [{ y: e.clientY, time: now }];

    // Request pointer capture so drag is never lost even if mouse leaves window or crosses over cards
    try {
      e.target.setPointerCapture(e.pointerId);
      activeCaptureTarget = e.target;
      activePointerId = e.pointerId;
    } catch (_) { }
  });

  window.addEventListener('pointermove', (e) => {
    if (!isPointerDown) return;

    const totalDeltaX = e.clientX - startX;
    const totalDeltaY = e.clientY - startY;

    if (!hasDragged) {
      // 5px threshold to separate clicks from drag intent
      if (Math.hypot(totalDeltaX, totalDeltaY) >= 5) {
        hasDragged = true;
        // Align last position so the first scroll delta doesn't jump
        lastY = e.clientY;
        lastX = e.clientX;
        const now = performance.now();
        moveHistory = [{ y: e.clientY, time: now }];

        document.body.classList.add('is-dragging');
        window.getSelection()?.removeAllRanges();
      }
    }

    if (hasDragged) {
      // Prevent browser default actions (native text selection, drag-and-drop initiation, gesture navigation)
      e.preventDefault();

      const deltaY = e.clientY - lastY;
      if (deltaY !== 0) {
        if (deltaY < 0) {
          tryRevealEndOnScrollDown();
        }
        window.scrollBy(0, -deltaY * DRAG_SPEED_MULTIPLIER);
        syncScrollVisuals();
      }

      const now = performance.now();
      moveHistory.push({ y: e.clientY, time: now });
      if (moveHistory.length > 8) {
        moveHistory = moveHistory.filter(m => (now - m.time) <= 70);
      }

      lastY = e.clientY;
      lastX = e.clientX;
    }
  }, { passive: false });

  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  window.addEventListener('lostpointercapture', endDrag);
  window.addEventListener('mouseup', endDrag);
  window.addEventListener('blur', endDrag);

  let endTouchStartY = 0;
  window.addEventListener('touchstart', (e) => {
    if (e.touches.length > 0) {
      endTouchStartY = e.touches[0].clientY;
    }
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (e.touches.length > 0 && endTouchStartY - e.touches[0].clientY > 18) {
      tryRevealEndOnScrollDown();
    }
  }, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (videoModal && videoModal.open) return;
    if (
      e.key === 'ArrowDown' ||
      e.key === 'PageDown' ||
      e.key === 'End' ||
      (e.key === ' ' && !e.target.closest('button, a, input, textarea, select'))
    ) {
      tryRevealEndOnScrollDown();
    }
  });

  // Critically damped Z-graph spring for balanced, responsive smooth scrolling
  const SPRING_OMEGA = 3.8;
  const WHEEL_STEP_SCALE = 0.85;
  const MAX_WHEEL_RUNWAY = 480;
  const MAX_WHEEL_VELOCITY = 1050;

  function stepWheelSmooth(now) {
    wheelRaf = null;
    const dt = Math.min(Math.max(now - lastWheelTime, 1), 48);
    lastWheelTime = now;
    const dtSec = dt / 1000;

    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    wheelTargetY = Math.max(0, Math.min(maxScroll, wheelTargetY));

    const displacement = wheelCurrentY - wheelTargetY;
    if (Math.abs(displacement) < 0.25 && Math.abs(wheelVelocity) < 5) {
      wheelCurrentY = wheelTargetY;
      wheelVelocity = 0;
      window.scrollTo(0, wheelTargetY);
      syncScrollVisuals(wheelTargetY);
      return;
    }

    const exp = Math.exp(-SPRING_OMEGA * dtSec);
    const nextY = wheelTargetY + (displacement + (wheelVelocity + SPRING_OMEGA * displacement) * dtSec) * exp;
    const nextV = (wheelVelocity - SPRING_OMEGA * (wheelVelocity + SPRING_OMEGA * displacement) * dtSec) * exp;

    wheelCurrentY = Math.max(0, Math.min(maxScroll, nextY));
    wheelVelocity = (wheelCurrentY === 0 || wheelCurrentY === maxScroll) && nextY !== wheelCurrentY
      ? 0
      : Math.max(-MAX_WHEEL_VELOCITY, Math.min(MAX_WHEEL_VELOCITY, nextV));

    window.scrollTo(0, wheelCurrentY);
    syncScrollVisuals(wheelCurrentY);
    wheelRaf = requestAnimationFrame(stepWheelSmooth);
  }

  window.addEventListener('wheel', (e) => {
    stopMomentum();
    if (e.ctrlKey || e.metaKey) return;
    if (videoModal && videoModal.open) {
      e.preventDefault();
      return;
    }
    if (Math.abs(e.deltaY) < 0.01) return;

    let delta = e.deltaY;
    if (e.deltaMode === 1) {
      delta *= 40;
    } else if (e.deltaMode === 2) {
      delta *= window.innerHeight;
    }

    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    if (snapRaf !== null) {
      if (prefersReducedMotion) return;
      e.preventDefault();

      if (delta > 0) {
        if (snapProgress < 0.62) {
          // Stay locked on the Flow Z-graph until reaching Motion Graphics; remember scroll intent for seamless unlock
          lastLockedDownWheelTime = performance.now();
          pendingUnlockDelta = Math.min(180, delta);
          return;
        }
        handoffSnapToSmoothWheel(delta * WHEEL_STEP_SCALE);
        return;
      }

      // User reversed upward: hand off smoothly back up
      handoffSnapToSmoothWheel(delta * WHEEL_STEP_SCALE);
      return;
    }

    if (delta > 0) {
      if (tryRevealEndOnScrollDown()) {
        e.preventDefault();
        return;
      }

      const currentScroll = window.scrollY || document.documentElement.scrollTop || 0;
      const refScroll = wheelRaf !== null ? wheelTargetY : currentScroll;

      if (refScroll < getMotionGraphicsTop() - 20) {
        e.preventDefault();
        snapToMotionGraphics();
        return;
      }
    }

    if (prefersReducedMotion) return;

    e.preventDefault();

    if (wheelRaf === null) {
      wheelCurrentY = window.scrollY || document.documentElement.scrollTop || 0;
      wheelTargetY = wheelCurrentY;
      wheelVelocity = 0;
      lastWheelTime = performance.now();
    }

    const scaledDelta = delta * WHEEL_STEP_SCALE;
    if ((scaledDelta < 0 && wheelTargetY > wheelCurrentY) || (scaledDelta > 0 && wheelTargetY < wheelCurrentY)) {
      wheelTargetY = wheelCurrentY;
    }

    const nextTarget = wheelTargetY + scaledDelta;
    const minRunway = Math.max(0, wheelCurrentY - MAX_WHEEL_RUNWAY);
    const maxRunway = Math.min(maxScroll, wheelCurrentY + MAX_WHEEL_RUNWAY);
    wheelTargetY = Math.max(minRunway, Math.min(maxRunway, nextTarget));

    if (wheelRaf === null) {
      wheelRaf = requestAnimationFrame(stepWheelSmooth);
    }
  }, { passive: false });

  let touchStartY = 0;
  let touchStartScrollY = 0;

  window.addEventListener('touchstart', (e) => {
    stopWheelSmooth();
    if (e.touches && e.touches.length === 1) {
      touchStartY = e.touches[0].clientY;
      touchStartScrollY = window.scrollY || document.documentElement.scrollTop || 0;
    }
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (videoModal && videoModal.open) {
      e.preventDefault();
      return;
    }
    if (!e.touches || e.touches.length !== 1) return;
    const swipeDelta = touchStartY - e.touches[0].clientY;
    if (swipeDelta > 24 && touchStartScrollY < getMotionGraphicsTop() - 20) {
      e.preventDefault();
      snapToMotionGraphics();
    }
  }, { passive: false });

  // Prevent native text selection while left-click dragging
  document.addEventListener('selectstart', (e) => {
    if (isPointerDown) {
      e.preventDefault();
    }
  });

  // Prevent browser native image/link dragging from cancelling pointer events
  window.addEventListener('dragstart', (e) => {
    if (isPointerDown || hasDragged || e.target.tagName === 'IMG' || e.target.tagName === 'VIDEO' || e.target.closest('img, video, .media-box, .hero-media-wrapper')) {
      e.preventDefault();
      return false;
    }
  });

  // Prevent right-click context menu (Save image as, Save video, Inspect, etc.) on media
  document.addEventListener('contextmenu', (e) => {
    if (
      e.target.tagName === 'IMG' ||
      e.target.tagName === 'VIDEO' ||
      e.target.closest('.media-box, .hero-media-wrapper, .cinema-video-wrapper, .hero-section')
    ) {
      e.preventDefault();
      return false;
    }
  });

  // Prevent Ctrl+S / Cmd+S save page shortcut & snap down from Hero on Down/PageDown/Space
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
    }
    if (
      (!videoModal || !videoModal.open) &&
      !(e.target && ['input', 'textarea', 'select'].includes(e.target.tagName.toLowerCase())) &&
      (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ')
    ) {
      const currentScroll = window.scrollY || document.documentElement.scrollTop || 0;
      if (currentScroll < getMotionGraphicsTop() - 20) {
        e.preventDefault();
        stopMomentum();
        stopWheelSmooth();
        snapToMotionGraphics();
        return;
      }
    }
    stopMomentum();
    stopWheelSmooth();
  });

  // Capture phase click interceptor: suppress click if drag just ended
  window.addEventListener(
    'click',
    (e) => {
      if (suppressClick) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        suppressClick = false;
        if (suppressClickTimer) {
          clearTimeout(suppressClickTimer);
          suppressClickTimer = null;
        }
      }
    },
    true
  );

  // ========================================================
  // 7. 2D Scroll Parallax Grid & Footer 2-Stage Reveal (Same-Frame Synced)
  // ========================================================
  window.addEventListener('scroll', () => syncScrollVisuals(), { passive: true });
  window.addEventListener('resize', () => {
    setupFooterReveal();
    updateGridPosition();
  }, { passive: true });
  window.addEventListener('load', () => {
    setupFooterReveal();
    updateGridPosition();
  });

  setupFooterReveal();
  updateGridPosition();

  // ========================================================
  // 8. Footer Live Philippines Clock & Discord Copy
  // ========================================================
  const phLocalTimeEl = document.getElementById('phLocalTime');
  if (phLocalTimeEl) {
    const phTimeFormatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Manila',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    function updatePhLocalTime() {
      phLocalTimeEl.textContent = `${phTimeFormatter.format(new Date())} local time`;
    }

    updatePhLocalTime();
    setInterval(updatePhLocalTime, 1000);
  }

  const discordContactBtn = document.getElementById('discordContactBtn');
  const discordHandleValue = document.getElementById('discordHandleValue');
  if (discordContactBtn && discordHandleValue) {
    const originalHandle = discordContactBtn.dataset.copy || discordHandleValue.textContent.trim();
    let copyResetTimer = null;

    discordContactBtn.addEventListener('click', () => {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(originalHandle).catch(() => {});
      }
      discordHandleValue.textContent = 'Copied!';
      if (copyResetTimer) {
        clearTimeout(copyResetTimer);
      }
      copyResetTimer = setTimeout(() => {
        discordHandleValue.textContent = originalHandle;
        copyResetTimer = null;
      }, 1600);
    });
  }

  const socialProfilePreview = document.getElementById('socialProfilePreview');
  const socialProfilePreviewImg = document.getElementById('socialProfilePreviewImg');
  const previewTriggers = Array.from(document.querySelectorAll('.contact-bar[data-preview-src]'));

  if (socialProfilePreview && socialProfilePreviewImg && previewTriggers.length > 0) {
    const PREVIEW_FOLLOW_LAG_MS = 85;
    const previewImageCache = new Map();
    let activePreviewTrigger = null;
    let currentPreviewSrc = '';
    let previewRaf = null;
    let previewLastTime = 0;
    let previewCurrentX = 0;
    let previewCurrentY = 0;
    let previewTargetX = 0;
    let previewTargetY = 0;

    previewTriggers.forEach((trigger) => {
      const src = trigger.dataset.previewSrc;
      if (src && !previewImageCache.has(src)) {
        const img = new Image();
        img.src = src;
        previewImageCache.set(src, img);
      }
    });

    function computeSocialPreviewPos(clientX, clientY, src) {
      const cardW = socialProfilePreview.offsetWidth || 220;
      const cached = src ? previewImageCache.get(src) : null;
      const cardH = cached && cached.naturalWidth > 0
        ? cardW * (cached.naturalHeight / cached.naturalWidth)
        : (socialProfilePreview.offsetHeight || 145);
      const margin = 12;
      const x = Math.max(margin, Math.min(window.innerWidth - cardW - margin, clientX - cardW / 2));
      const y = Math.max(margin, clientY - cardH - 16);
      return { x, y };
    }

    function applySocialPreviewTransform(x, y) {
      socialProfilePreview.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    }

    function stepSocialPreview(now) {
      previewRaf = null;
      const dt = Math.min(Math.max(now - previewLastTime, 1), 48);
      previewLastTime = now;
      const alpha = 1 - Math.exp(-dt / PREVIEW_FOLLOW_LAG_MS);
      previewCurrentX += (previewTargetX - previewCurrentX) * alpha;
      previewCurrentY += (previewTargetY - previewCurrentY) * alpha;

      if (
        Math.abs(previewTargetX - previewCurrentX) < 0.2 &&
        Math.abs(previewTargetY - previewCurrentY) < 0.2
      ) {
        previewCurrentX = previewTargetX;
        previewCurrentY = previewTargetY;
        applySocialPreviewTransform(previewCurrentX, previewCurrentY);
        return;
      }

      applySocialPreviewTransform(previewCurrentX, previewCurrentY);
      previewRaf = requestAnimationFrame(stepSocialPreview);
    }

    function applyPreviewTriggerContent(trigger) {
      const src = trigger.dataset.previewSrc || '';
      const alt = trigger.dataset.previewAlt || '';
      const changed = currentPreviewSrc !== src;
      if (changed) {
        socialProfilePreviewImg.src = src;
        socialProfilePreviewImg.alt = alt;
        currentPreviewSrc = src;
        socialProfilePreview.classList.remove('is-visible');
        void socialProfilePreview.offsetWidth;
      }
      return { src, changed };
    }

    function showSocialPreview(clientX, clientY, src, immediate = false) {
      const { x, y } = computeSocialPreviewPos(clientX, clientY, src);
      previewTargetX = x;
      previewTargetY = y;

      if (
        immediate ||
        prefersReducedMotion ||
        !socialProfilePreview.classList.contains('is-visible')
      ) {
        if (previewRaf !== null) {
          cancelAnimationFrame(previewRaf);
          previewRaf = null;
        }
        previewCurrentX = x;
        previewCurrentY = y;
        applySocialPreviewTransform(x, y);
        socialProfilePreview.classList.add('is-visible');
      } else if (previewRaf === null) {
        previewLastTime = performance.now();
        previewRaf = requestAnimationFrame(stepSocialPreview);
      }
    }

    function hideSocialPreview() {
      activePreviewTrigger = null;
      if (previewRaf !== null) {
        cancelAnimationFrame(previewRaf);
        previewRaf = null;
      }
      socialProfilePreview.classList.remove('is-visible');
    }

    previewTriggers.forEach((trigger) => {
      trigger.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'touch') return;
        activePreviewTrigger = trigger;
        const { src } = applyPreviewTriggerContent(trigger);
        showSocialPreview(e.clientX, e.clientY, src, true);
      });

      trigger.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        const wasActive = activePreviewTrigger === trigger;
        activePreviewTrigger = trigger;
        const { src, changed } = applyPreviewTriggerContent(trigger);
        showSocialPreview(e.clientX, e.clientY, src, !wasActive || changed);
      });

      trigger.addEventListener('pointerleave', () => {
        if (activePreviewTrigger === trigger) {
          hideSocialPreview();
        }
      });

      trigger.addEventListener('blur', () => {
        if (activePreviewTrigger === trigger) {
          hideSocialPreview();
        }
      });

      trigger.addEventListener('focus', () => {
        if (trigger.matches(':focus-visible')) {
          activePreviewTrigger = trigger;
          const { src } = applyPreviewTriggerContent(trigger);
          const rect = trigger.getBoundingClientRect();
          showSocialPreview(rect.left + rect.width / 2, rect.top, src, true);
        }
      });
    });

    window.addEventListener('blur', hideSocialPreview);
  }

  const emailContactBtn = document.getElementById('emailContactBtn');
  const emailHandleValue = document.getElementById('emailHandleValue');
  const emailCursorTooltip = document.getElementById('emailCursorTooltip');
  const emailHintLeft = document.getElementById('emailHintLeft');
  const emailHintRight = document.getElementById('emailHintRight');
  const emailActionLeft = document.getElementById('emailActionLeft');
  const emailActionRight = document.getElementById('emailActionRight');

  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).catch(() => {});
      return;
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    } catch (_) {}
  }

  if (emailContactBtn && emailHandleValue) {
    const originalEmail = emailContactBtn.dataset.copy || emailHandleValue.textContent.trim();
    const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    let emailCopyResetTimer = null;
    let isEmailCopied = false;
    let emailScrambleRaf = null;

    function cancelEmailScramble() {
      if (emailScrambleRaf !== null) {
        cancelAnimationFrame(emailScrambleRaf);
        emailScrambleRaf = null;
      }
    }

    function scrambleElements(entries, durationMs = 320) {
      cancelEmailScramble();
      const valid = entries.filter((item) => item && item.el);
      if (valid.length === 0) return;

      if (prefersReducedMotion) {
        valid.forEach(({ el, target }) => {
          el.textContent = target;
        });
        return;
      }

      const startTime = performance.now();
      let lastTickTime = 0;

      function stepScramble(now) {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);

        if (now - lastTickTime >= 28 || progress >= 1) {
          lastTickTime = now;
          valid.forEach(({ el, target }) => {
            if (progress >= 1) {
              el.textContent = target;
              return;
            }
            const resolvedCount = Math.floor(progress * target.length);
            let output = '';
            for (let i = 0; i < target.length; i++) {
              const ch = target[i];
              if (ch === ' ' || i < resolvedCount) {
                output += ch;
              } else {
                output += SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
              }
            }
            el.textContent = output;
          });
        }

        if (progress < 1) {
          emailScrambleRaf = requestAnimationFrame(stepScramble);
        } else {
          emailScrambleRaf = null;
        }
      }

      emailScrambleRaf = requestAnimationFrame(stepScramble);
    }

    function positionEmailTooltip(clientX, clientY) {
      if (!emailCursorTooltip) return;
      const tipW = emailCursorTooltip.offsetWidth || 190;
      const tipH = emailCursorTooltip.offsetHeight || 54;
      const margin = 10;
      const pointerGap = 14;
      const x = Math.max(margin, Math.min(window.innerWidth - tipW - margin, clientX - tipW / 2));
      const y = Math.max(margin, clientY - tipH - pointerGap);
      emailCursorTooltip.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }

    function showEmailTooltip(clientX, clientY, withScramble) {
      if (!emailCursorTooltip) return;
      positionEmailTooltip(clientX, clientY);
      emailCursorTooltip.classList.add('is-visible');
      if (withScramble) {
        scrambleElements([
          { el: emailHintLeft, target: 'Left Click' },
          { el: emailHintRight, target: 'Right Click' },
          { el: emailActionLeft, target: 'Direct Mail' },
          { el: emailActionRight, target: isEmailCopied ? 'Copied!' : 'Copy Text' },
        ], 320);
      }
    }

    function hideEmailTooltip() {
      cancelEmailScramble();
      if (emailCursorTooltip) {
        emailCursorTooltip.classList.remove('is-visible');
      }
    }

    emailContactBtn.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'touch') {
        showEmailTooltip(e.clientX, e.clientY, true);
      }
    });

    emailContactBtn.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') {
        showEmailTooltip(e.clientX, e.clientY, false);
      }
    });

    emailContactBtn.addEventListener('pointerleave', hideEmailTooltip);
    emailContactBtn.addEventListener('blur', hideEmailTooltip);
    emailContactBtn.addEventListener('focus', () => {
      if (emailContactBtn.matches(':focus-visible')) {
        const rect = emailContactBtn.getBoundingClientRect();
        showEmailTooltip(rect.left + rect.width / 2, rect.top, true);
      }
    });
    window.addEventListener('blur', hideEmailTooltip);

    emailContactBtn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      copyTextToClipboard(originalEmail);
      isEmailCopied = true;
      emailHandleValue.textContent = 'Copied!';
      if (emailCursorTooltip && emailCursorTooltip.classList.contains('is-visible')) {
        scrambleElements([{ el: emailActionRight, target: 'Copied!' }], 220);
      } else if (emailActionRight) {
        emailActionRight.textContent = 'Copied!';
      }

      if (emailCopyResetTimer) {
        clearTimeout(emailCopyResetTimer);
      }
      emailCopyResetTimer = setTimeout(() => {
        isEmailCopied = false;
        emailHandleValue.textContent = originalEmail;
        if (emailCursorTooltip && emailCursorTooltip.classList.contains('is-visible')) {
          scrambleElements([{ el: emailActionRight, target: 'Copy Text' }], 220);
        } else if (emailActionRight) {
          emailActionRight.textContent = 'Copy Text';
        }
        emailCopyResetTimer = null;
      }, 1600);
    });
  }
});
