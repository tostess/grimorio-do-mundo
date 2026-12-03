// Métodos de atributo do SRD 5.1 (D&D 5e 2014), antes dos bônus raciais.
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;

// Compra de pontos: 27 pontos, valores de 8 a 15, custo não linear
export const POINT_BUY_BUDGET = 27;
export const POINT_BUY_MIN = 8;
export const POINT_BUY_MAX = 15;
export const POINT_BUY_COST: Record<number, number> = {
  8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9,
};
