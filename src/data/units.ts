export type UnitOption = {
  id: string;
  name: string;
  abbreviation: string;
  isDefault?: boolean;
};

export const units: UnitOption[] = [
  { id: "pcs", name: "Pieces", abbreviation: "pcs", isDefault: true },
  { id: "porsi", name: "Porsi", abbreviation: "porsi", isDefault: true },
  { id: "botol", name: "Botol", abbreviation: "botol", isDefault: true },
  { id: "bungkus", name: "Bungkus", abbreviation: "bungkus", isDefault: true },
  { id: "kotak", name: "Kotak", abbreviation: "kotak", isDefault: true },
  { id: "kg", name: "Kilogram", abbreviation: "kg", isDefault: true },
  { id: "liter", name: "Liter", abbreviation: "liter", isDefault: true },
  { id: "karung", name: "Karung", abbreviation: "karung", isDefault: true },
];
