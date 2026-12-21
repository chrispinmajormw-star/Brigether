/* Quick, offline check: does this browser hold a sign-in? (The API still decides.) */
export function hasStoredSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (localStorage.getItem('brigether_token')) return true;
    const demo = localStorage.getItem('bg:session');
    return !!demo && demo !== 'null';
  } catch {
    return false;
  }
}
