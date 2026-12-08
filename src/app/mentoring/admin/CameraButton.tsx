"use client";

import { useRef, useSyncExternalStore } from "react";

/**
 * 스마트폰에서만 보이는 '📷 촬영' 버튼: 누르면 바로 카메라가 열리고, 찍은 사진을 넘긴다.
 * 휴대폰 사진은 커서(4MB 넘음) 긴 변 2000px JPEG로 줄여서 넘긴다. (안드로이드·아이폰 모두)
 */

const isPhone = () => /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const usePhone = () => useSyncExternalStore(() => () => {}, isPhone, () => false);

/** 사진을 긴 변 max px JPEG로 줄인다 (이미 작으면 그대로) */
export async function shrinkCameraPhoto(file: File, max = 2000, quality = 0.85): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 1.5 * 1024 * 1024 && file.type === "image/jpeg") {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", quality));
  if (!blob) return file;
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}`;
  return new File([blob], `photo-${stamp}.jpg`, { type: "image/jpeg" });
}

export function CameraButton({ onPhoto, label = "촬영", facing = "environment", disabled, className }: { onPhoto: (file: File) => void; label?: string; facing?: "environment" | "user"; disabled?: boolean; className: string }) {
  const phone = usePhone();
  const input = useRef<HTMLInputElement>(null);
  if (!phone) return null;
  return (
    <>
      <button type="button" disabled={disabled} onClick={() => input.current?.click()} className={className}>
        <span aria-hidden="true">📷</span> {label}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture={facing}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          onPhoto(await shrinkCameraPhoto(file).catch(() => file));
        }}
      />
    </>
  );
}
