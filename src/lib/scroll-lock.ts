// Kunci scroll body bersama (ref-counted).
//
// Banyak modal/sheet mengunci scroll body. Kalau tiap komponen menyimpan
// "overflow sebelumnya" sendiri, urutan lepas yang tidak berurutan (mis. sheet
// pesanan unmount sebelum modal Open Bill) membuat nilai "hidden" basi
// dikembalikan dan halaman tidak bisa di-scroll lagi. Di sini nilai asli hanya
// disimpan saat kunci pertama dan dipulihkan saat kunci terakhir dilepas.

let lockCount = 0;
let originalOverflow = "";

export function lockBodyScroll(): () => void {
  if (typeof document === "undefined") return () => {};

  if (lockCount === 0) {
    originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  lockCount += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) {
      document.body.style.overflow = originalOverflow;
    }
  };
}
