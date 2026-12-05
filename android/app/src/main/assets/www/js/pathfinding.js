(function () {
  'use strict';

  const KION = (window.KION = window.KION || {});

  const DIRS = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1]
  ];

  function createGrid(state) {
    const DATA = KION.DATA;
    const COLS = DATA.GRID.COLS;
    const ROWS = DATA.GRID.ROWS;
    const cells = new Array(COLS * ROWS);

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        let walkable = false;
        let aisleAccess = null;
        let zone = 'WALL';

        if (x >= 4 && x <= 27 && y >= 1 && y <= 18) {
          walkable = true;
          zone = 'FLOOR';
        }
        if (x <= 2 || x >= 29) {
          walkable = false;
          zone = 'YARD';
        }
        if (y === 0 || y === ROWS - 1 || x === 3 || x === 28) {
          walkable = false;
          zone = 'WALL';
        }

        cells[y * COLS + x] = {
          x: x,
          y: y,
          walkable: walkable,
          aisleAccess: aisleAccess,
          bayId: null,
          zone: zone
        };
      }
    }

    // Open active Inbound Dock gates (col 3)
    for (let i = 0; i < state.docksIn.length; i++) {
      const dock = state.docksIn[i];
      if (!dock.built) continue;
      for (let r = 0; r < dock.rows.length; r++) {
        const y = dock.rows[r];
        const idx = y * COLS + dock.col;
        cells[idx].walkable = true;
        cells[idx].zone = 'DOCK_IN';
      }
    }

    // Open active Outbound Dock gates (col 28)
    for (let i = 0; i < state.docksOut.length; i++) {
      const dock = state.docksOut[i];
      if (!dock.built) continue;
      for (let r = 0; r < dock.rows.length; r++) {
        const y = dock.rows[r];
        const idx = y * COLS + dock.col;
        cells[idx].walkable = true;
        cells[idx].zone = 'DOCK_OUT';
      }
    }

    // Apply built Rack Bays
    for (let i = 0; i < state.bays.length; i++) {
      const bay = state.bays[i];
      for (let dy = 0; dy < bay.h; dy++) {
        for (let dx = 0; dx < bay.w; dx++) {
          const cx = bay.x + dx;
          const cy = bay.y + dy;
          const cell = cells[cy * COLS + cx];
          cell.bayId = bay.id;
          if (!bay.type) {
            cell.walkable = true;
            cell.aisleAccess = null;
            cell.zone = 'EMPTY_BAY';
          } else if (dx === 0 || dx === bay.w - 1) {
            cell.walkable = false;
            cell.aisleAccess = bay.type;
            cell.zone = 'RACK';
          } else {
            cell.walkable = true;
            cell.aisleAccess = bay.type;
            cell.zone = 'RACK_AISLE';
          }
        }
      }
    }

    // Mark Charger ports
    for (let i = 0; i < state.chargers.length; i++) {
      const chg = state.chargers[i];
      if (!chg.type) continue;
      for (let p = 0; p < chg.portCols.length; p++) {
        const cx = chg.portCols[p];
        const cy = chg.portRow;
        const cell = cells[cy * COLS + cx];
        cell.zone = 'CHARGER';
      }
    }

    return {
      cols: COLS,
      rows: ROWS,
      cells: cells,
      version: state.gridVersion || 1,
      cache: new Map()
    };
  }

  function canTraverseCell(cell, truckAccess) {
    if (!cell || !cell.walkable) return false;
    if (!cell.aisleAccess) return true;
    if (cell.aisleAccess === 'WIDE') return true;
    if (cell.aisleAccess === 'HIGHBAY') {
      return truckAccess.indexOf('HIGHBAY') !== -1 || truckAccess.indexOf('VNA') !== -1;
    }
    if (cell.aisleAccess === 'VNA') {
      return truckAccess.indexOf('VNA') !== -1;
    }
    return true;
  }

  function accessMask(truckAccess) {
    let m = 0;
    if (truckAccess.indexOf('HIGHBAY') !== -1) m |= 1;
    if (truckAccess.indexOf('VNA') !== -1) m |= 2;
    return m;
  }

  function findPath(grid, startX, startY, goalX, goalY, truckAccess) {
    const COLS = grid.cols;
    const ROWS = grid.rows;
    const sx = Math.max(0, Math.min(COLS - 1, Math.floor(startX)));
    const sy = Math.max(0, Math.min(ROWS - 1, Math.floor(startY)));
    const gx = Math.max(0, Math.min(COLS - 1, Math.floor(goalX)));
    const gy = Math.max(0, Math.min(ROWS - 1, Math.floor(goalY)));

    const goalCell = grid.cells[gy * COLS + gx];
    if (!canTraverseCell(goalCell, truckAccess)) {
      return null;
    }

    if (sx === gx && sy === gy) {
      return [{ x: gx + 0.5, y: gy + 0.5 }];
    }

    const mask = accessMask(truckAccess);
    const cacheKey = sx + ',' + sy + '>' + gx + ',' + gy + '|' + mask;
    const cached = grid.cache.get(cacheKey);
    if (cached) {
      return cached.map(function (pt) {
        return { x: pt.x, y: pt.y };
      });
    }

    const total = COLS * ROWS;
    const gScore = new Float32Array(total);
    const cameFrom = new Int32Array(total);
    const closed = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      gScore[i] = 1e9;
      cameFrom[i] = -1;
    }

    const startIdx = sy * COLS + sx;
    const goalIdx = gy * COLS + gx;
    gScore[startIdx] = 0;

    // Lightweight binary heap of { idx, f }
    const heapIdx = [];
    const heapF = [];

    function push(idx, f) {
      let i = heapIdx.length;
      heapIdx.push(idx);
      heapF.push(f);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= heapF[i]) break;
        const ti = heapIdx[p];
        const tf = heapF[p];
        heapIdx[p] = heapIdx[i];
        heapF[p] = heapF[i];
        heapIdx[i] = ti;
        heapF[i] = tf;
        i = p;
      }
    }

    function pop() {
      const top = heapIdx[0];
      const lastI = heapIdx.pop();
      const lastF = heapF.pop();
      if (heapIdx.length > 0) {
        heapIdx[0] = lastI;
        heapF[0] = lastF;
        let i = 0;
        const len = heapIdx.length;
        while (true) {
          let smallest = i;
          const l = i * 2 + 1;
          const r = l + 1;
          if (l < len && heapF[l] < heapF[smallest]) smallest = l;
          if (r < len && heapF[r] < heapF[smallest]) smallest = r;
          if (smallest === i) break;
          const ti = heapIdx[i];
          const tf = heapF[i];
          heapIdx[i] = heapIdx[smallest];
          heapF[i] = heapF[smallest];
          heapIdx[smallest] = ti;
          heapF[smallest] = tf;
          i = smallest;
        }
      }
      return top;
    }

    push(startIdx, Math.abs(gx - sx) + Math.abs(gy - sy));

    let found = false;
    while (heapIdx.length > 0) {
      const curr = pop();
      if (curr === goalIdx) {
        found = true;
        break;
      }
      if (closed[curr]) continue;
      closed[curr] = 1;

      const cx = curr % COLS;
      const cy = (curr / COLS) | 0;
      const currCell = grid.cells[curr];
      const prev = cameFrom[curr];
      const prevX = prev >= 0 ? prev % COLS : cx;
      const prevY = prev >= 0 ? (prev / COLS) | 0 : cy;

      for (let d = 0; d < 4; d++) {
        const nx = cx + DIRS[d][0];
        const ny = cy + DIRS[d][1];
        if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
        const nIdx = ny * COLS + nx;
        if (closed[nIdx]) continue;
        const cell = grid.cells[nIdx];
        if (!canTraverseCell(cell, truckAccess) && nIdx !== startIdx) continue;
        // Charger ports on row 18 are vertical pull-in stalls accessed from row 17 apron: prevent sideways cross-traffic
        if ((currCell.zone === 'CHARGER' || cell.zone === 'CHARGER') && DIRS[d][0] !== 0) continue;

        // Slight turn penalty encourages straight highway corridors
        const turning = prev >= 0 && (nx - cx !== cx - prevX || ny - cy !== cy - prevY) ? 0.08 : 0;
        const tentativeG = gScore[curr] + DIRS[d][2] + turning;
        if (tentativeG < gScore[nIdx]) {
          cameFrom[nIdx] = curr;
          gScore[nIdx] = tentativeG;
          const h = Math.abs(gx - nx) + Math.abs(gy - ny);
          push(nIdx, tentativeG + h);
        }
      }
    }

    if (!found) return null;

    const raw = [];
    let cur = goalIdx;
    while (cur !== -1) {
      raw.push({
        x: (cur % COLS) + 0.5,
        y: ((cur / COLS) | 0) + 0.5
      });
      if (cur === startIdx) break;
      cur = cameFrom[cur];
    }
    raw.reverse();

    // Simplify collinear waypoints (skip start node at index 0)
    const simplified = [];
    for (let i = 1; i < raw.length; i++) {
      const prevPt = raw[i - 1];
      const currPt = raw[i];
      const nextPt = i + 1 < raw.length ? raw[i + 1] : null;
      if (nextPt) {
        const dx1 = currPt.x - prevPt.x;
        const dy1 = currPt.y - prevPt.y;
        const dx2 = nextPt.x - currPt.x;
        const dy2 = nextPt.y - currPt.y;
        if (dx1 === dx2 && dy1 === dy2) continue;
      }
      simplified.push(currPt);
    }

    if (simplified.length === 0) {
      simplified.push({ x: gx + 0.5, y: gy + 0.5 });
    }

    if (grid.cache.size > 600) {
      grid.cache.clear();
    }
    grid.cache.set(cacheKey, simplified);

    return simplified.map(function (pt) {
      return { x: pt.x, y: pt.y };
    });
  }

  KION.Pathfinding = {
    createGrid: createGrid,
    canTraverseCell: canTraverseCell,
    findPath: findPath
  };
})();
