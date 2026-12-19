export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
export const rand = (n) => Math.floor(Math.random() * n);
export const pick = (a) => a[rand(a.length)];
// טקסט שיש בו אותיות עבריות → RTL, אחרת LTR
export const isHebrew = (t) => /[\u0590-\u05FF]/.test(t || '');
