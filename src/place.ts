/** Đổi toạ độ ra địa chỉ (OpenStreetMap Nominatim, miễn phí). Trả các dòng, lỗi thì null. */
export async function address(lat: number, lon: number): Promise<string[] | null> {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=vi&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`);
    if (!res.ok) return null;
    const a = (await res.json()).address ?? {};
    const lines = [
      [a.house_number, a.road].filter(Boolean).join(' '),
      a.city ?? a.town ?? a.state,
      String(a.suburb ?? a.quarter ?? a.village ?? '').replace(/^Phường /, 'P. '),
      a.country,
    ].filter(Boolean);
    return lines.length ? lines : null;
  } catch {
    return null;
  }
}
