// Простая физика на AABB: круг игрока/врага против прямоугольников и границ арены.

/**
 * Выталкивает круг (pos.x, pos.z, radius) из всех препятствий.
 * collider = { minX, maxX, minZ, maxZ }
 */
export function resolveCircle(pos, radius, colliders) {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
    let dx = pos.x - closestX;
    let dz = pos.z - closestZ;
    let distSq = dx * dx + dz * dz;

    if (distSq > radius * radius) continue;

    if (distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      const push = radius - dist;
      pos.x += (dx / dist) * push;
      pos.z += (dz / dist) * push;
    } else {
      // центр внутри прямоугольника — выталкиваем по ближайшей грани
      const left = pos.x - c.minX;
      const right = c.maxX - pos.x;
      const back = pos.z - c.minZ;
      const front = c.maxZ - pos.z;
      const min = Math.min(left, right, back, front);
      if (min === left) pos.x = c.minX - radius;
      else if (min === right) pos.x = c.maxX + radius;
      else if (min === back) pos.z = c.minZ - radius;
      else pos.z = c.maxZ + radius;
    }
  }
}

/** Пересекается ли круг с каким-нибудь препятствием. */
export function circleBlocked(x, z, radius, colliders) {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const closestX = Math.max(c.minX, Math.min(x, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(z, c.maxZ));
    const dx = x - closestX;
    const dz = z - closestZ;
    if (dx * dx + dz * dz < radius * radius) return true;
  }
  return false;
}

/** Держит объект внутри арены. */
export function clampToBounds(pos, radius, half) {
  const limit = half - radius;
  if (pos.x > limit) pos.x = limit;
  if (pos.x < -limit) pos.x = -limit;
  if (pos.z > limit) pos.z = limit;
  if (pos.z < -limit) pos.z = -limit;
}

/** Попадает ли точка внутрь коллайдера (с запасом). */
export function pointInCollider(x, z, colliders, pad = 0) {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) return true;
  }
  return false;
}
