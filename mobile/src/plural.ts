export function form(count: number) {
  if (count <= 2) return count
  const rest = count % 100
  return rest >= 3 && rest <= 10 ? 3 : rest >= 11 ? 4 : 5
}
