// Whether any booking references a package or add-on. Until phase 4 adds the
// bookings table, nothing can.
export async function bookingRefsTo(kind: 'package' | 'addOn', id: string): Promise<boolean> {
  void kind
  void id
  return false
}
