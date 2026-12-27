# Panduan singkat logo Kasirflow

## Warna
| Pakai | Simbol | Tulisan | Latar |
|---|---|---|---|
| Light mode | #2563EB | #0F172A | #FFFFFF |
| Dark mode | #60A5FA | #F8FAFC | #0F172A |
| Satu warna | #000000 atau #FFFFFF | sama | kontras |

## Aturan
- Ruang kosong di sekeliling logo: minimal setebal 2x garis huruf K.
- Tinggi minimum: horizontal 24 px, simbol 20 px. Lebih kecil dari itu pakai favicon (kotak biru).
- Jangan ditarik, diputar, diberi bayangan, atau diganti warnanya di luar tabel.

## Pasang di website
Salin isi folder `web/` (kecuali contoh-logo.html) ke root website, lalu tambahkan di `<head>`:

```html
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
```

Logo yang ikut tema: salin SVG dan CSS dari `web/contoh-logo.html`.

## Catatan
- Font tulisan: Poppins Bold (lisensi OFL), sudah diubah jadi path.
- Cek merek (PDKI DJKI dan pencarian gambar) sebelum didaftarkan atau dicetak massal.
