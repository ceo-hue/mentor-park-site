import { useEffect, useRef, useSyncExternalStore } from "react";

export const wide = () => matchMedia("(min-width:1000px)").matches;
const resized = (tell: () => void) => { const q = matchMedia("(min-width:1000px)"); q.addEventListener("change", tell); return () => q.removeEventListener("change", tell); };
/** 넓은 화면인가. 서버에서는 아직 모른다 */
export const useWide = () => useSyncExternalStore<boolean | undefined>(resized, wide, () => undefined);

const phone = "(max-width:700px)";
const turned = (tell: () => void) => { const q = matchMedia(phone); q.addEventListener("change", tell); return () => q.removeEventListener("change", tell); };
/** 휴대폰 크기인가. 서버에서는 아직 모른다 */
export const usePhone = () => useSyncExternalStore<boolean | undefined>(turned, () => matchMedia(phone).matches, () => undefined);

/** 좁은 화면에서만 화면을 덮는 판. 넓은 화면에서는 같은 내용이 오른쪽 칸에 있다 */
export function useSheet(open: boolean, id?: string) {
  const sheet = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = sheet.current;
    if (!dialog) return;
    const fit = () => {
      if (open && !wide()) { if (!dialog.open) { dialog.showModal(); dialog.scrollTop = 0; } }
      else if (dialog.open) dialog.close();
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [open]);
  useEffect(() => { if (sheet.current) sheet.current.scrollTop = 0; }, [id]);
  return sheet;
}
