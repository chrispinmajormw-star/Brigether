export const TOKEN_BASE = (process.env.NEXT_PUBLIC_TOKEN_URL || '').replace(/\/+$/, '');
export const liveEnabled = TOKEN_BASE.length > 0;

export function hostKeyFor(code: string): string {
  try {
    const list = JSON.parse(localStorage.getItem('bg:meetings') || '[]');
    const m = list.find((x: any) => x.code === code);
    return (m && m.hostKey) || '';
  } catch {
    return '';
  }
}