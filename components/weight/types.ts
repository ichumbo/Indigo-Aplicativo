export type WeightRecord = {
  id: string;
  date: string;
  fullDate: string;
  weight: number;
  note?: string;
};

export const fmtKg = (n: number) => n.toFixed(1).replace(".", ",");
