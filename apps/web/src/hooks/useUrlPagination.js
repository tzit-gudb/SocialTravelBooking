import { useCallback } from "react";

/**
 * Hook quản lý phân trang (page, per_page) đồng bộ trên URL searchParams.
 * Tự động reset về trang 1 khi đổi số lượng bản ghi mỗi trang.
 */
export function useUrlPagination(
  searchParams,
  setSearchParams,
  { defaultPerPage = 15, pageKey = "page", perPageKey = "per_page" } = {},
) {
  const rawPage = Number(searchParams.get(pageKey));
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const rawPerPage = Number(searchParams.get(perPageKey));
  const perPage =
    Number.isFinite(rawPerPage) && rawPerPage >= 1 ? Math.floor(rawPerPage) : defaultPerPage;

  const setPage = useCallback(
    (nextPage) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        const safePage = Math.max(1, Math.floor(Number(nextPage) || 1));
        if (safePage <= 1) next.delete(pageKey);
        else next.set(pageKey, String(safePage));
        return next;
      });
    },
    [pageKey, setSearchParams],
  );

  const setPerPage = useCallback(
    (nextPerPage) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        const safePerPage = Math.max(1, Math.floor(Number(nextPerPage) || defaultPerPage));
        if (safePerPage === defaultPerPage) next.delete(perPageKey);
        else next.set(perPageKey, String(safePerPage));
        next.delete(pageKey);
        return next;
      });
    },
    [defaultPerPage, pageKey, perPageKey, setSearchParams],
  );

  return { page, perPage, setPage, setPerPage };
}
