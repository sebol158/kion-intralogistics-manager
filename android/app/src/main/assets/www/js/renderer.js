(function () {
  'use strict';

  const KION = (window.KION = window.KION || {});

  function createRenderer(canvas, onSelectCallback) {
    const ctx = canvas.getContext('2d');
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let viewW = 900;
    let viewH = 600;

    // Camera state: screenX = offsetX + worldX * scale
    const cam = {
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      userAdjusted: false
    };

    let dragState = null;
    let floorPattern = null;
    let animTime = 0;

    function buildFloorPattern() {
      const off = document.createElement('canvas');
      off.width = 80;
      off.height = 80;
      const octx = off.getContext('2d');
      octx.fillStyle = '#1b222c';
      octx.fillRect(0, 0, 80, 80);

      // Subtle concrete slab joints
      octx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
      octx.lineWidth = 1;
      octx.strokeRect(0.5, 0.5, 39, 39);
      octx.strokeRect(40.5, 0.5, 39, 39);
      octx.strokeRect(0.5, 40.5, 39, 39);
      octx.strokeRect(40.5, 40.5, 39, 39);

      // Micro concrete texture speckles
      for (let i = 0; i < 48; i++) {
        const px = (i * 37) % 80;
        const py = (i * 53) % 80;
        octx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.08)';
        octx.fillRect(px, py, 2, 2);
      }
      floorPattern = ctx.createPattern(off, 'repeat');
    }

    function fitView() {
      const worldW = KION.DATA.GRID.WIDTH;
      const worldH = KION.DATA.GRID.HEIGHT;
      const padTop = 14;
      const padBottom = 46;
      const padX = 16;
      const sx = (viewW - padX * 2) / worldW;
      const sy = (viewH - padTop - padBottom) / worldH;
      cam.scale = Math.max(0.35, Math.min(2.2, Math.min(sx, sy)));
      cam.offsetX = (viewW - worldW * cam.scale) * 0.5;
      cam.offsetY = padTop + (viewH - padTop - padBottom - worldH * cam.scale) * 0.5;
      cam.userAdjusted = false;
    }

    function resize() {
      const rect = canvas.parentElement.getBoundingClientRect();
      viewW = Math.max(200, Math.floor(rect.width));
      viewH = Math.max(200, Math.floor(rect.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(viewW * dpr);
      canvas.height = Math.floor(viewH * dpr);
      canvas.style.width = viewW + 'px';
      canvas.style.height = viewH + 'px';
      if (!cam.userAdjusted) {
        fitView();
      }
    }

    function screenToWorld(sx, sy) {
      return {
        x: (sx - cam.offsetX) / cam.scale,
        y: (sy - cam.offsetY) / cam.scale
      };
    }

    // Pointer interaction: pan, pinch-zoom, wheel zoom, and hit-test
    let latestState = null;
    const activePointers = new Map();
    let pinchState = null;

    function getPointerPos(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    }

    function zoomAt(factor, sx, sy) {
      const before = screenToWorld(sx, sy);
      const nextScale = Math.max(0.38, Math.min(2.5, cam.scale * factor));
      cam.scale = nextScale;
      cam.offsetX = sx - before.x * cam.scale;
      cam.offsetY = sy - before.y * cam.scale;
      cam.userAdjusted = true;
    }

    function zoomBy(factor) {
      zoomAt(factor, viewW * 0.5, viewH * 0.5);
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (KION.Audio) KION.Audio.unlock();
      const pos = getPointerPos(e);
      activePointers.set(e.pointerId, pos);

      if (activePointers.size === 1) {
        dragState = {
          id: e.pointerId,
          startX: pos.x,
          startY: pos.y,
          lastX: pos.x,
          lastY: pos.y,
          moved: false
        };
        pinchState = null;
      } else if (activePointers.size >= 2) {
        const pts = Array.from(activePointers.values());
        pinchState = {
          dist: Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
          midX: (pts[0].x + pts[1].x) * 0.5,
          midY: (pts[0].y + pts[1].y) * 0.5
        };
        if (dragState) dragState.moved = true;
      }

      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!activePointers.has(e.pointerId)) return;
      const pos = getPointerPos(e);
      activePointers.set(e.pointerId, pos);

      if (activePointers.size >= 2 && pinchState) {
        const pts = Array.from(activePointers.values());
        const newDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const newMidX = (pts[0].x + pts[1].x) * 0.5;
        const newMidY = (pts[0].y + pts[1].y) * 0.5;
        const ratio = newDist / pinchState.dist;
        zoomAt(ratio, newMidX, newMidY);
        cam.offsetX += newMidX - pinchState.midX;
        cam.offsetY += newMidY - pinchState.midY;
        pinchState.dist = newDist;
        pinchState.midX = newMidX;
        pinchState.midY = newMidY;
        return;
      }

      if (!dragState || dragState.id !== e.pointerId) return;
      const dx = pos.x - dragState.lastX;
      const dy = pos.y - dragState.lastY;
      if (Math.hypot(pos.x - dragState.startX, pos.y - dragState.startY) > 6) {
        dragState.moved = true;
      }
      if (dragState.moved) {
        cam.offsetX += dx;
        cam.offsetY += dy;
        cam.userAdjusted = true;
      }
      dragState.lastX = pos.x;
      dragState.lastY = pos.y;
    });

    function onPointerEnd(e) {
      const pos = getPointerPos(e);
      activePointers.delete(e.pointerId);

      if (activePointers.size === 1) {
        const entry = activePointers.entries().next().value;
        pinchState = null;
        dragState = {
          id: entry[0],
          startX: entry[1].x,
          startY: entry[1].y,
          lastX: entry[1].x,
          lastY: entry[1].y,
          moved: true
        };
        return;
      }

      if (activePointers.size === 0) {
        const wasClick = e.type === 'pointerup' && dragState && !dragState.moved;
        dragState = null;
        pinchState = null;
        if (wasClick && latestState) {
          handleCanvasClick(latestState, pos.x, pos.y);
        }
      }
    }

    canvas.addEventListener('pointerup', onPointerEnd);
    canvas.addEventListener('pointercancel', onPointerEnd);

    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      const pos = getPointerPos(e);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      zoomAt(factor, pos.x, pos.y);
    }, { passive: false });

    function handleCanvasClick(state, sx, sy) {
      const w = screenToWorld(sx, sy);
      const T = KION.DATA.GRID.TILE;
      const gx = w.x / T;
      const gy = w.y / T;

      // 1. Check forklifts first
      let hitTruck = null;
      let bestDist = 0.72;
      for (let i = 0; i < state.trucks.length; i++) {
        const trk = state.trucks[i];
        const d = Math.hypot(trk.x - gx, trk.y - gy);
        if (d < bestDist) {
          bestDist = d;
          hitTruck = trk;
        }
      }
      if (hitTruck) {
        state.selectedTruckId = hitTruck.id;
        state.selectedSlot = null;
        if (onSelectCallback) onSelectCallback({ kind: 'TRUCK', id: hitTruck.id });
        return;
      }

      // 2. Check Rack Bays
      for (let i = 0; i < state.bays.length; i++) {
        const b = state.bays[i];
        if (gx >= b.x && gx <= b.x + b.w && gy >= b.y && gy <= b.y + b.h) {
          state.selectedTruckId = null;
          state.selectedSlot = { kind: 'BAY', id: b.id };
          if (onSelectCallback) onSelectCallback({ kind: 'BAY', id: b.id });
          return;
        }
      }

      // 3. Check Charger Bays
      for (let i = 0; i < state.chargers.length; i++) {
        const c = state.chargers[i];
        if (gx >= c.x && gx <= c.x + c.w && gy >= c.y && gy <= c.y + c.h) {
          state.selectedTruckId = null;
          state.selectedSlot = { kind: 'CHARGER', id: c.id };
          if (onSelectCallback) onSelectCallback({ kind: 'CHARGER', id: c.id });
          return;
        }
      }

      // 4. Check Docks In/Out
      for (let i = 0; i < state.docksIn.length; i++) {
        const d = state.docksIn[i];
        if (gx >= 0 && gx <= 4.2 && gy >= d.rows[0] && gy <= d.rows[1] + 1) {
          state.selectedTruckId = null;
          state.selectedSlot = { kind: 'DOCK_IN', id: d.id };
          if (onSelectCallback) onSelectCallback({ kind: 'DOCK_IN', id: d.id });
          return;
        }
      }
      for (let i = 0; i < state.docksOut.length; i++) {
        const d = state.docksOut[i];
        if (gx >= 27.8 && gx <= 32 && gy >= d.rows[0] && gy <= d.rows[1] + 1) {
          state.selectedTruckId = null;
          state.selectedSlot = { kind: 'DOCK_OUT', id: d.id };
          if (onSelectCallback) onSelectCallback({ kind: 'DOCK_OUT', id: d.id });
          return;
        }
      }

      state.selectedTruckId = null;
      state.selectedSlot = null;
      if (onSelectCallback) onSelectCallback(null);
    }

    function drawPallet(x, y, size, cargoType, angle) {
      const cargo = KION.DATA.CARGO_TYPES[cargoType] || KION.DATA.CARGO_TYPES.STANDARD;
      ctx.save();
      ctx.translate(x, y);
      if (angle) ctx.rotate(angle);
      const h = size * 0.5;

      // Wooden euro-pallet base
      ctx.fillStyle = '#92673d';
      ctx.fillRect(-h, -h, size, size);
      ctx.fillStyle = '#714b27';
      ctx.fillRect(-h, -h + 2, size, 2);
      ctx.fillRect(-h, h - 4, size, 2);

      // Cargo wrap / crate
      const pad = Math.max(2, size * 0.13);
      ctx.fillStyle = cargo.color;
      ctx.fillRect(-h + pad, -h + pad, size - pad * 2, size - pad * 2);
      ctx.strokeStyle = cargo.stroke;
      ctx.lineWidth = 1;
      ctx.strokeRect(-h + pad + 0.5, -h + pad + 0.5, size - pad * 2 - 1, size - pad * 2 - 1);

      // Cross strapping detail
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(-h + pad, -1, size - pad * 2, 2);
      ctx.restore();
    }

    function drawTrailer(dock, isInbound, T) {
      const tr = dock.trailer;
      const parkY = dock.rows[0] * T + 6;
      const trailerH = T * 2 - 12;

      if (!tr) {
        // Empty stall stripes
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.5;
        if (isInbound) {
          ctx.strokeRect(8, parkY, T * 3 - 14, trailerH);
        } else {
          ctx.strokeRect(T * 29 + 6, parkY, T * 3 - 14, trailerH);
        }
        ctx.restore();
        return;
      }

      const tx = isInbound ? 18 : T * 29 - 2;
      const bodyW = T * 2.5;
      const cabW = 24;
      const cabX = isInbound ? tx - cabW - 2 : tx + bodyW + 2;

      ctx.save();
      // Drop shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(tx + 3, parkY + 4, bodyW, trailerH);
      ctx.fillRect(cabX + 3, parkY + 10, cabW, trailerH - 12);

      // Tractor cab
      ctx.fillStyle = tr.kind.indexOf('SPOT') !== -1 ? '#b45309' : '#334155';
      ctx.fillRect(cabX, parkY + 6, cabW, trailerH - 12);
      ctx.fillStyle = '#0f172a';
      if (isInbound) {
        ctx.fillRect(cabX + 3, parkY + 11, 7, trailerH - 22);
      } else {
        ctx.fillRect(cabX + cabW - 10, parkY + 11, 7, trailerH - 22);
      }

      // Trailer container box
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(tx, parkY, bodyW, trailerH);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tx, parkY, bodyW, trailerH);

      // Cutaway interior floor showing pallets
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(tx + 4, parkY + 5, bodyW - 8, trailerH - 10);

      const cargoColor = KION.DATA.CARGO_TYPES[tr.cargoType].color;
      const count = isInbound ? tr.pallets.length : tr.loadedPallets.length;
      const total = isInbound ? tr.totalPallets : tr.requestedCount;
      const maxDraw = Math.min(12, Math.max(count, total));
      const cols = 6;
      for (let i = 0; i < maxDraw; i++) {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const px = isInbound
          ? tx + bodyW - 14 - col * 14
          : tx + 14 + col * 14;
        const py = parkY + 14 + row * 22;
        if (i < count) {
          drawPallet(px, py, 12, tr.cargoType, 0);
        } else {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
          ctx.strokeRect(px - 5, py - 5, 10, 10);
        }
      }

      // Open dock bridge flap
      ctx.fillStyle = '#475569';
      if (isInbound) {
        ctx.fillRect(tx + bodyW, parkY + 6, 12, trailerH - 12);
      } else {
        ctx.fillRect(tx - 12, parkY + 6, 12, trailerH - 12);
      }

      // Timer & Progress Badge
      const timer = isInbound ? tr.demurrageTimer : tr.slaTimer;
      const ratio = Math.max(0, Math.min(1, timer / tr.maxTimer));
      const badgeColor = timer <= 0 ? '#ef4444' : ratio < 0.35 ? '#f59e0b' : cargoColor;
      const bx = isInbound ? tx + 4 : tx + 4;
      const by = parkY - 17;

      ctx.fillStyle = 'rgba(12, 16, 21, 0.9)';
      ctx.fillRect(bx, by, bodyW - 8, 14);
      ctx.fillStyle = badgeColor;
      ctx.fillRect(bx, by, (bodyW - 8) * Math.max(0.08, ratio), 3);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label =
        (isInbound ? 'UNLOAD ' + count + '/' + total : 'LOAD ' + count + '/' + total) +
        ' · ' +
        (timer > 0 ? timer.toFixed(1) + 'h' : 'LATE');
      ctx.fillText(label, bx + (bodyW - 8) * 0.5, by + 8.5);
      ctx.restore();
    }

    function drawTruck(truck, T, isSelected) {
      const px = truck.x * T;
      const py = truck.y * T;
      const brand = KION.DATA.BRANDS[truck.brand] || KION.DATA.BRANDS.LINDE;

      ctx.save();
      ctx.translate(px, py);

      // Selection ring
      if (isSelected) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 21, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.rotate(truck.angle || 0);

      // LiDAR cone for AGVs
      if (truck.isAgv && truck.status === 'MOVING') {
        const grad = ctx.createRadialGradient(8, 0, 2, 8, 0, 34);
        grad.addColorStop(0, 'rgba(245, 158, 11, 0.32)');
        grad.addColorStop(1, 'rgba(245, 158, 11, 0.0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.arc(8, 0, 34, -0.45, 0.45);
        ctx.closePath();
        ctx.fill();
      }

      // Drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.fillRect(-13, -9, 24, 20);

      // Forks (forward +X)
      const forkLen = truck.shape === 'order_picker' ? 16 : 13;
      ctx.fillStyle = '#64748b';
      ctx.fillRect(6, -6, forkLen, 2.6);
      ctx.fillRect(6, 3.4, forkLen, 2.6);

      // Shape-specific KION body
      if (truck.shape === 'pallet_jack' || truck.shape === 'pallet_stand') {
        ctx.fillStyle = brand.color;
        ctx.fillRect(-10, -7, 16, 14);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-12, -5, 4, 10);
        ctx.fillStyle = brand.accent;
        ctx.fillRect(-3, -6, 6, 12);
      } else if (truck.shape === 'reach' || truck.shape === 'agv_reach') {
        // Outrigger straddle arms
        ctx.fillStyle = brand.color;
        ctx.fillRect(-12, -9.5, 18, 19);
        ctx.fillRect(4, -9.5, 9, 2.8);
        ctx.fillRect(4, 6.7, 9, 2.8);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-8, -6.5, 10, 13);
        // Overhead guard struts
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-8, -6.5, 10, 13);
      } else if (truck.shape === 'order_picker') {
        ctx.fillStyle = brand.color;
        ctx.fillRect(-17, -7.5, 25, 15);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, -5.5, 6, 11);
        ctx.fillStyle = '#334155';
        ctx.fillRect(-15, -6, 14, 12);
      } else if (truck.shape === 'vna') {
        ctx.fillStyle = brand.color;
        ctx.fillRect(-13, -7.5, 22, 15);
        // Side-turret mast block
        ctx.fillStyle = '#111827';
        ctx.fillRect(4, -7.5, 6, 15);
        ctx.fillStyle = brand.accent;
        ctx.fillRect(-9, -4.5, 10, 9);
      } else {
        // Counterbalance / Heavy / AGV stacker
        const w = truck.shape === 'counterbalance_heavy' ? 11.5 : 9.5;
        const rearX = truck.shape === 'counterbalance_heavy' ? -15 : -13;
        ctx.fillStyle = brand.color;
        ctx.beginPath();
        ctx.roundRect(rearX, -w, 22, w * 2, 4);
        ctx.fill();

        // Dark rear counterweight accent (signature Linde/STILL look)
        ctx.fillStyle = '#111827';
        ctx.fillRect(rearX + 1, -w + 2, 5, w * 2 - 4);

        // Overhead cabin cage
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.fillRect(-5, -w + 2.5, 11, w * 2 - 5);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-5, -w + 2.5, 11, w * 2 - 5);
      }

      // Flashing safety beacon when active
      if (truck.status === 'MOVING' || truck.status === 'WORKING') {
        const pulse = 0.5 + 0.5 * Math.sin(animTime * 10);
        ctx.fillStyle = truck.isAgv ? 'rgba(56, 189, 248,' + (0.4 + pulse * 0.6) + ')' : 'rgba(251, 191, 36,' + (0.35 + pulse * 0.65) + ')';
        ctx.beginPath();
        ctx.arc(-7, 0, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Carried Pallet(s)
      if (truck.carriedPallets && truck.carriedPallets.length > 0) {
        if (truck.shape === 'order_picker') {
          for (let cp = 0; cp < truck.carriedPallets.length; cp++) {
            const offset = 11 - cp * 9;
            drawPallet(offset, 0, 10, truck.carriedPallets[cp].cargoType, 0);
          }
        } else {
          drawPallet(13, 0, 13, truck.carriedPallets[0].cargoType, 0);
        }
      }

      ctx.restore();

      // Status / Battery bar above truck (world-aligned)
      if (truck.battery < 90 || truck.status === 'CHARGING') {
        const bw = 24;
        ctx.fillStyle = 'rgba(12, 16, 21, 0.88)';
        ctx.fillRect(-bw / 2, -19, bw, 4);
        ctx.fillStyle =
          truck.status === 'CHARGING'
            ? '#38bdf8'
            : truck.battery < 25
            ? '#ef4444'
            : '#10b981';
        ctx.fillRect(-bw / 2, -19, bw * Math.max(0.05, truck.battery / 100), 4);
      }

      if (truck.status === 'BROKEN') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, -21, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, -21);
      }

      ctx.restore();
    }

    function render(state, dt) {
      latestState = state;
      animTime += dt || 0.016;
      if (!floorPattern) buildFloorPattern();

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#0c1015';
      ctx.fillRect(0, 0, viewW, viewH);

      ctx.translate(cam.offsetX, cam.offsetY);
      ctx.scale(cam.scale, cam.scale);

      const T = KION.DATA.GRID.TILE;
      const W = KION.DATA.GRID.WIDTH;
      const H = KION.DATA.GRID.HEIGHT;

      // 1. Exterior truck yard asphalt
      ctx.fillStyle = '#12171f';
      ctx.fillRect(0, 0, W, H);

      // 2. Interior concrete slab
      ctx.fillStyle = floorPattern || '#1b222c';
      ctx.fillRect(3 * T, 0, 26 * T, H);

      // 3. Highway aisle tint & markings
      ctx.fillStyle = 'rgba(10, 14, 20, 0.34)';
      // West & East Highways
      ctx.fillRect(6 * T, 1 * T, 2 * T, 18 * T);
      ctx.fillRect(24 * T, 1 * T, 2 * T, 18 * T);
      // Top, Middle, Bottom Highways
      ctx.fillRect(4 * T, 1 * T, 24 * T, 1 * T);
      ctx.fillRect(4 * T, 8 * T, 24 * T, 2 * T);
      ctx.fillRect(4 * T, 16 * T, 24 * T, 1 * T);

      // Dashed highway centerlines
      ctx.save();
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(7 * T, 1.5 * T);
      ctx.lineTo(7 * T, 17 * T);
      ctx.moveTo(25 * T, 1.5 * T);
      ctx.lineTo(25 * T, 17 * T);
      ctx.moveTo(5 * T, 9 * T);
      ctx.lineTo(27 * T, 9 * T);
      ctx.stroke();
      ctx.restore();

      // 4. Staging Slots (West Inbound & East Outbound)
      function drawStagingList(list, color, label) {
        for (let i = 0; i < list.length; i++) {
          const st = list[i];
          const sx = st.x * T + 3;
          const sy = st.y * T + 3;
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.strokeRect(sx, sy, T - 6, T - 6);
          ctx.restore();
          if (st.pallet) {
            drawPallet(st.x * T + T * 0.5, st.y * T + T * 0.5, 22, st.pallet.cargoType, 0);
          } else if (i % 2 === 0) {
            ctx.fillStyle = 'rgba(186, 198, 214, 0.36)';
            ctx.font = 'bold 9px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, st.x * T + T * 0.5, st.y * T + T * 0.5);
          }
        }
      }
      drawStagingList(state.stagingIn, 'rgba(59, 130, 246, 0.42)', 'STG');
      drawStagingList(state.stagingOut, 'rgba(16, 185, 129, 0.42)', 'OUT');

      // 5. Modular Rack Bays (A1..A4, B1..B4)
      for (let i = 0; i < state.bays.length; i++) {
        const bay = state.bays[i];
        const bx = bay.x * T;
        const by = bay.y * T;
        const bw = bay.w * T;
        const bh = bay.h * T;
        const isSelected = state.selectedSlot && state.selectedSlot.kind === 'BAY' && state.selectedSlot.id === bay.id;

        if (!bay.type) {
          ctx.save();
          ctx.fillStyle = 'rgba(30, 41, 59, 0.4)';
          ctx.fillRect(bx + 4, by + 4, bw - 8, bh - 8);
          ctx.strokeStyle = isSelected ? '#ffffff' : 'rgba(148, 163, 184, 0.42)';
          ctx.lineWidth = isSelected ? 2 : 1.5;
          ctx.setLineDash([6, 5]);
          ctx.strokeRect(bx + 4, by + 4, bw - 8, bh - 8);
          ctx.restore();

          ctx.fillStyle = 'rgba(203, 213, 225, 0.78)';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(bay.id + ' EMPTY', bx + bw * 0.5, by + bh * 0.5 - 8);
          ctx.fillStyle = 'rgba(148, 163, 184, 0.68)';
          ctx.font = '11px sans-serif';
          ctx.fillText('Click to Build', bx + bw * 0.5, by + bh * 0.5 + 10);
          continue;
        }

        const spec = KION.DATA.RACK_TYPES[bay.type];

        // Internal aisle tint + VNA guide wire
        ctx.fillStyle =
          bay.type === 'VNA'
            ? 'rgba(234, 179, 8, 0.06)'
            : bay.type === 'HIGHBAY'
            ? 'rgba(6, 182, 212, 0.06)'
            : 'rgba(249, 115, 22, 0.04)';
        ctx.fillRect(bx + T, by, T * 2, bh);

        if (bay.type === 'VNA') {
          ctx.strokeStyle = 'rgba(234, 179, 8, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(bx + T * 1.5, by + 4);
          ctx.lineTo(bx + T * 1.5, by + bh - 4);
          ctx.moveTo(bx + T * 2.5, by + 4);
          ctx.lineTo(bx + T * 2.5, by + bh - 4);
          ctx.stroke();
        }

        // Draw Rack Structure Cells
        let bayUsed = 0;
        let bayTotal = 0;
        for (let c = 0; c < bay.cells.length; c++) {
          const cell = bay.cells[c];
          const cx = cell.col * T;
          const cy = cell.row * T;

          // Steel shelf frame
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(cx + 2, cy + 2, T - 4, T - 4);
          ctx.strokeStyle = spec.color;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx + 2.5, cy + 2.5, T - 5, T - 5);

          // Find highest occupied slot to draw pallet & count fill
          let topPallet = null;
          let filledCount = 0;
          for (let s = 0; s < cell.slots.length; s++) {
            bayTotal += 1;
            if (cell.slots[s].pallet) {
              bayUsed += 1;
              filledCount += 1;
              topPallet = cell.slots[s].pallet;
            }
          }

          if (topPallet) {
            drawPallet(cx + T * 0.5, cy + T * 0.5, 21, topPallet.cargoType, 0);
          }

          // Vertical stack fill indicator bar along outer rack edge
          const lvCount = cell.slots.length;
          const barX = cell.col === bay.x ? cx + 4 : cx + T - 7;
          const barH = (T - 10) / lvCount;
          for (let lv = 0; lv < lvCount; lv++) {
            const slot = cell.slots[lv];
            ctx.fillStyle = slot.pallet
              ? KION.DATA.CARGO_TYPES[slot.pallet.cargoType].color
              : slot.reservedBy
              ? '#94a3b8'
              : 'rgba(148, 163, 184, 0.16)';
            ctx.fillRect(barX, cy + T - 5 - (lv + 1) * barH, 3, Math.max(2, barH - 1));
          }
          void filledCount;
        }

        // Bay Header Tag
        const tagY = bay.rowGroup === 'NORTH' ? by - 11 : by + bh + 10;
        ctx.fillStyle = 'rgba(12, 16, 21, 0.88)';
        ctx.fillRect(bx + 10, tagY - 7, bw - 20, 14);
        ctx.strokeStyle = isSelected ? '#ffffff' : spec.color;
        ctx.lineWidth = isSelected ? 1.8 : 1;
        ctx.strokeRect(bx + 10, tagY - 7, bw - 20, 14);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          bay.id + ' · ' + spec.shortName.toUpperCase() + ' ' + bayUsed + '/' + bayTotal,
          bx + bw * 0.5,
          tagY
        );
      }

      // 6. Charger Apron (CHG-1..CHG-4)
      for (let i = 0; i < state.chargers.length; i++) {
        const chg = state.chargers[i];
        const cx = chg.x * T;
        const cy = chg.y * T;
        const cw = chg.w * T;
        const ch = chg.h * T;
        const isSelected = state.selectedSlot && state.selectedSlot.kind === 'CHARGER' && state.selectedSlot.id === chg.id;

        if (!chg.type) {
          ctx.save();
          ctx.strokeStyle = isSelected ? '#ffffff' : 'rgba(148, 163, 184, 0.28)';
          ctx.lineWidth = isSelected ? 2 : 1.2;
          ctx.setLineDash([5, 5]);
          ctx.strokeRect(cx + 4, cy + 4, cw - 8, ch - 8);
          ctx.restore();
          ctx.fillStyle = 'rgba(148, 163, 184, 0.48)';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(chg.id + ' + CHARGER', cx + cw * 0.5, cy + ch * 0.5);
          continue;
        }

        const cSpec = KION.DATA.CHARGER_TYPES[chg.type];
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
        ctx.fillRect(cx + 2, cy + 2, cw - 4, ch - 4);
        ctx.strokeStyle = isSelected ? '#ffffff' : cSpec.color;
        ctx.lineWidth = isSelected ? 2 : 1.2;
        ctx.strokeRect(cx + 2, cy + 2, cw - 4, ch - 4);

        for (let p = 0; p < chg.portCols.length; p++) {
          const px = chg.portCols[p] * T;
          const py = chg.portRow * T;
          const busy = Boolean(chg.occupiedBy[p]);

          // Floor charging pad
          ctx.fillStyle = busy ? 'rgba(56, 189, 248, 0.16)' : 'rgba(148, 163, 184, 0.08)';
          ctx.fillRect(px + 4, py + 4, T - 8, T - 10);
          ctx.strokeStyle = busy ? '#38bdf8' : cSpec.color;
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 4, py + 4, T - 8, T - 10);

          // Pedestal cabinet along south edge
          ctx.fillStyle = cSpec.color;
          ctx.fillRect(px + 8, py + T - 10, T - 16, 8);

          if (busy) {
            const pulse = 0.4 + 0.6 * Math.abs(Math.sin(animTime * 4 + p));
            ctx.strokeStyle = 'rgba(56, 189, 248, ' + pulse + ')';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(px + T * 0.5, py + T * 0.45, 13, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 9px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(chg.id + ' · ' + cSpec.shortName.toUpperCase(), cx + cw * 0.5, cy + 12);
        ctx.restore();
      }

      // 7. Perimeter Walls & Dock Gates
      ctx.fillStyle = '#283241';
      // North & South walls
      ctx.fillRect(3 * T, 0, 26 * T, T);
      ctx.fillRect(3 * T, 19 * T, 26 * T, T);
      // West wall segments & East wall segments
      ctx.fillRect(3 * T, 0, T, H);
      ctx.fillRect(28 * T, 0, T, H);

      // Wall title banner
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KION INTRALOGISTICS DISTRIBUTION HALL  ·  RECEIVING (WEST)  -->  RACKING  -->  SHIPPING (EAST)', 16 * T, 0.5 * T);

      // Inbound & Outbound Dock Doors + Trailers
      function renderDocks(list, isInbound) {
        for (let i = 0; i < list.length; i++) {
          const d = list[i];
          const dx = d.col * T;
          const dy = d.rows[0] * T;
          const dh = T * 2;
          const isSelected =
            state.selectedSlot &&
            state.selectedSlot.kind === (isInbound ? 'DOCK_IN' : 'DOCK_OUT') &&
            state.selectedSlot.id === d.id;

          if (d.built) {
            // Open dock leveler plate
            ctx.fillStyle = '#334155';
            ctx.fillRect(dx + 2, dy + 2, T - 4, dh - 4);
            ctx.strokeStyle = isInbound ? '#3b82f6' : '#10b981';
            ctx.lineWidth = 2;
            ctx.strokeRect(dx + 2, dy + 2, T - 4, dh - 4);

            // Hazard stripes
            ctx.fillStyle = isInbound ? 'rgba(59, 130, 246, 0.3)' : 'rgba(16, 185, 129, 0.3)';
            ctx.fillRect(dx + 6, dy + 8, T - 12, dh - 16);

            ctx.fillStyle = '#f8fafc';
            ctx.font = 'bold 10px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(d.id, dx + T * 0.5, dy + dh * 0.5);

            drawTrailer(d, isInbound, T);
          } else {
            ctx.fillStyle = '#1e2530';
            ctx.fillRect(dx + 4, dy + 4, T - 8, dh - 8);
            ctx.strokeStyle = isSelected ? '#ffffff' : 'rgba(148, 163, 184, 0.35)';
            ctx.lineWidth = isSelected ? 2 : 1;
            ctx.strokeRect(dx + 4, dy + 4, T - 8, dh - 8);
            ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
            ctx.font = 'bold 9px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(d.id, dx + T * 0.5, dy + dh * 0.5 - 6);
            ctx.fillText('LOCKED', dx + T * 0.5, dy + dh * 0.5 + 7);
          }
        }
      }
      renderDocks(state.docksIn, true);
      renderDocks(state.docksOut, false);

      // 8. Forklifts & AGVs
      for (let i = 0; i < state.trucks.length; i++) {
        const trk = state.trucks[i];
        drawTruck(trk, T, state.selectedTruckId === trk.id);
      }

      // 9. World-space Floating Popups
      for (let i = 0; i < state.popups.length; i++) {
        const pop = state.popups[i];
        const alpha = Math.max(0, Math.min(1, pop.life / pop.maxLife));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = 'bold 12px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(12, 16, 21, 0.82)';
        const w = ctx.measureText(pop.text).width + 10;
        ctx.fillRect(pop.x * T - w * 0.5, pop.y * T - 9, w, 18);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x * T, pop.y * T);
        ctx.restore();
      }

      ctx.restore();
    }

    return {
      resize: resize,
      fitView: fitView,
      zoomBy: zoomBy,
      render: render
    };
  }

  KION.Renderer = {
    createRenderer: createRenderer
  };
})();
