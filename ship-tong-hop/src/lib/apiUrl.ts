/** Địa chỉ máy chủ chứa các API /api/* (để trống nếu chạy cùng máy chủ với web). */
const API_BASE: string = ((import.meta as any).env?.VITE_API_BASE as string | undefined) ?? '';

export function apiUrl(path: string): string {
  return API_BASE.replace(/\/$/, '') + path;
}
