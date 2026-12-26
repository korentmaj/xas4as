// Test nikoli ne sme zakleniti prave miške: zaklep je samo ponarejen znotraj strani.
export const noMouse = p => p.addInitScript(() => {
  let el = null; Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => el });
  const set = v => { el = v; document.dispatchEvent(new Event('pointerlockchange')); };
  Element.prototype.requestPointerLock = function () { setTimeout(() => set(this)); return Promise.resolve(); }; Document.prototype.exitPointerLock = () => setTimeout(() => set(null));
});
