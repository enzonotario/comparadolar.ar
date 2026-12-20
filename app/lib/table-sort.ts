export type TableSortState = false | "asc" | "desc";

/**
 * Dirección del próximo `column.toggleSorting(desc)` de TanStack Table.
 *
 * El primer clic usa `firstDesc`: `true` cuando conviene ver primero el valor
 * más alto (precio de venta, “te quedan”, rating) y `false` cuando se lee de
 * menor a mayor (precio de compra, spread, costos, nombres). Los clics
 * siguientes invierten el orden actual.
 */
export function nextTableSortDesc(
  isSorted: TableSortState,
  firstDesc = false,
): boolean {
  if (isSorted === false) return firstDesc;
  return isSorted === "asc";
}
