export type Supplier = {
  id: string;
  name: string;
  contact: string;
  notes: string;
  isDefault?: boolean;
};

export const suppliers: Supplier[] = [
  {
    id: "sup-sumber-pangan",
    name: "CV Sumber Pangan",
    contact: "0812-1111-2222",
    notes: "Sayur, telur, dan sembako harian.",
    isDefault: true,
  },
  {
    id: "sup-camilan-nusantara",
    name: "PT Camilan Nusantara",
    contact: "0813-3333-4444",
    notes: "Snack dan camilan kering.",
    isDefault: true,
  },
  {
    id: "sup-kopi-nusantara",
    name: "PT Kopi Nusantara",
    contact: "0821-5555-6666",
    notes: "Biji kopi, susu, dan sirup.",
    isDefault: true,
  },
  {
    id: "sup-kemasan-bandung",
    name: "Toko Kemasan Bandung",
    contact: "0822-7777-8888",
    notes: "Cup, sedotan, dan kemasan take away.",
    isDefault: true,
  },
];
