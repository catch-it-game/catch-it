// מנהל העולם: בונה מקטעים לפני השחקן ומוחק מאחוריו. התוכן מגיע מה-theme של המצב.
// theme יכול גם לתת רקע רחוק שנע עם השחקן (שמיים, נופים) ותאורה שונה לכל אזור.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SEG = 16;

// איחוד חלקים סטטיים של מקטע: כל הרשתות הישירות עם אותו חומר (ואותן הגדרות צל) הופכות לרשת אחת.
// מוריד מאות קריאות ציור לכמה עשרות — חשוב לטלפונים.
export function mergeStatic(g) {
  const buckets = new Map();
  for (const c of g.children) {
    if (!c.isMesh || c.isInstancedMesh || c.isSkinnedMesh || Array.isArray(c.material) || c.userData.keep) continue;
    const geo = c.geometry;
    const attrs = Object.keys(geo.attributes).sort().join(',');
    const key = `${c.material.uuid}|${c.castShadow}|${c.receiveShadow}|${!!geo.index}|${attrs}|${c.renderOrder}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(c);
  }
  const made = [];
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const geos = list.map((c) => { c.updateMatrix(); return c.geometry.clone().applyMatrix4(c.matrix); });
    const merged = mergeGeometries(geos, false);
    geos.forEach((x) => x.dispose());
    if (!merged) continue;
    const m = new THREE.Mesh(merged, list[0].material);
    m.castShadow = list[0].castShadow;
    m.receiveShadow = list[0].receiveShadow;
    m.renderOrder = list[0].renderOrder;
    list.forEach((c) => g.remove(c));
    g.add(m);
    made.push(merged);
  }
  return made;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.segs = new Map();
    this.theme = null;
    this.backdrop = null;
    this.order = null;   // סדר האזורים בריצה (רק הפתוחים, מתחיל במסלול שנבחר). null = כל האזורים
  }
  // קובע אילו אזורים ובאיזה סדר. אם השתנה — בונים מחדש את המקטעים
  setOrder(ids) {
    const t = this.theme;
    const idx = (ids || []).map((id) => t.zones.findIndex((z) => z.id === id)).filter((i) => i >= 0);
    const next = idx.length ? idx : null;
    if (JSON.stringify(next) === JSON.stringify(this.order)) return;
    this.order = next;
    this.reset();
  }
  setTheme(theme) {
    if (this.theme === theme) return;
    this.reset();
    this.order = null;
    if (this.backdrop) { this.scene.remove(this.backdrop); this.backdrop = null; }
    this.theme = theme;
    theme.init();
    if (theme.makeBackdrop) {
      this.backdrop = theme.makeBackdrop();
      this.scene.add(this.backdrop);
    }
  }
  zone(dist) {
    const t = this.theme;
    const z = Math.floor(Math.max(0, dist) / t.zoneLen);
    if (this.order) return t.zones[this.order[z % this.order.length]];
    return t.zones[z % t.zones.length];
  }
  zoneAt(dist) { return this.zone(dist).id; }
  zoneName(id) { return this.theme.zones.find((z) => z.id === id)?.name || ''; }
  // תאורה וערפל של האזור (או של ה-theme כולו)
  envAt(dist) { return this.zone(dist).env || this.theme.env; }
  build(i) {
    const t = this.theme;
    const g = new THREE.Group();
    g.position.z = -i * SEG;
    const zone = this.zoneAt(i * SEG + 0.01);
    t.buildSegment(g, i, zone);
    // שער בין אזורים (רק כשבאמת מתחלף אזור — במסלול אחד אין שער)
    if (i > 0 && (i * SEG) % t.zoneLen === 0 && zone !== this.zoneAt(i * SEG - 1)) t.buildPortal(g, zone);
    g.userData.merged = mergeStatic(g);
    this.scene.add(g);
    this.segs.set(i, g);
  }
  update(dist, ahead, camera) {
    if (!this.theme) return;
    const first = Math.floor((dist - 30) / SEG), last = Math.floor((dist + ahead) / SEG);
    for (let i = first; i <= last; i++) if (!this.segs.has(i)) this.build(i);
    for (const [i, g] of this.segs) if (i < first || i > last + 4) this.remove(i, g);
    if (this.backdrop) this.theme.updateBackdrop(this.backdrop, dist, this.zoneAt(dist), camera);
  }
  remove(i, g) {
    this.scene.remove(g);
    (g.userData.instanced || []).forEach((im) => im.dispose());
    (g.userData.merged || []).forEach((geo) => geo.dispose());
    this.segs.delete(i);
  }
  reset() {
    for (const [i, g] of this.segs) this.remove(i, g);
  }
}
