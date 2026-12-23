/**
 * Pure domain helpers for FIFO batch deduction and expiry/stock classification.
 */

function toDateOnly(value) {
  if (!value) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  if (typeof value === 'string') {
    const parts = value.split('T')[0].split('-');
    if (parts.length !== 3) return null;
    const year = Number.parseInt(parts[0], 10);
    const month = Number.parseInt(parts[1], 10);
    const day = Number.parseInt(parts[2], 10);
    if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) return null;
    return new Date(Date.UTC(year, month - 1, day));
  }
  return null;
}

/**
 * Plans FIFO batch consumption ordered by earliest expiration date (nulls last), then id.
 * @param {Array<{id: number, stock: number, fecha_vencimiento?: string|Date|null}>} batches
 * @param {number} requestedQty
 */
function planFifoDeduction(batches, requestedQty) {
  if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
    throw new Error('La cantidad solicitada debe ser mayor a cero.');
  }

  const available = batches
    .filter((b) => Number(b.stock) > 0)
    .slice()
    .sort((a, b) => {
      const da = toDateOnly(a.fecha_vencimiento);
      const db = toDateOnly(b.fecha_vencimiento);
      if (da && db) {
        const diff = da.getTime() - db.getTime();
        if (diff !== 0) return diff;
      } else if (da && !db) {
        return -1;
      } else if (!da && db) {
        return 1;
      }
      return (a.id || 0) - (b.id || 0);
    });

  const totalStock = available.reduce((sum, b) => sum + Number(b.stock), 0);
  if (totalStock < requestedQty) {
    throw new Error('Stock insuficiente');
  }

  let remaining = requestedQty;
  const allocations = [];

  for (const batch of available) {
    if (remaining <= 0) break;
    const batchStock = Number(batch.stock);
    const take = Math.min(batchStock, remaining);
    const newStock = batchStock - take;
    allocations.push({
      loteId: batch.id,
      deducted: take,
      remainingStock: newStock,
      shouldDelete: newStock <= 0
    });
    remaining -= take;
  }

  return allocations;
}

/**
 * Classifies batches into expired (vencidos), expiring soon (proximos), and valid (vigentes).
 */
function classifyExpiryBatches(batches, referenceDate = new Date(), windowDays = 30) {
  const ref = toDateOnly(referenceDate);
  if (!ref) {
    throw new Error('Fecha de referencia invalida.');
  }
  const threshold = new Date(ref.getTime() + windowDays * 24 * 60 * 60 * 1000);

  const vencidos = [];
  const proximos = [];
  const vigentes = [];

  for (const item of batches) {
    if (Number(item.stock) <= 0) continue;
    const exp = toDateOnly(item.fecha_vencimiento);
    if (!exp) continue;

    if (exp.getTime() < ref.getTime()) {
      vencidos.push(item);
    } else if (exp.getTime() <= threshold.getTime()) {
      proximos.push(item);
    } else {
      vigentes.push(item);
    }
  }

  return { vencidos, proximos, vigentes };
}

/**
 * Identifies products with active stock below the minimum threshold.
 */
function classifyLowStock(products, threshold = 10) {
  return products.filter((p) => Number(p.stock) > 0 && Number(p.stock) < threshold);
}

module.exports = {
  toDateOnly,
  planFifoDeduction,
  classifyExpiryBatches,
  classifyLowStock
};
