import { useState } from "react";

/**
 * value가 바뀐 그 렌더에서 onChange를 부른다 (저장 결과를 받으면 폼 닫기·입력 비우기 등).
 * useEffect로 하면 한 번 더 그리게 되므로, React가 권하는 '이전 값과 비교해 렌더 중에 고치기' 방식으로 한다.
 * onChange 안에서는 이 컴포넌트의 상태만 바꾼다.
 */
export function useOnChange<T>(value: T, onChange: (value: T) => void) {
  const [seen, setSeen] = useState(value);
  if (!Object.is(seen, value)) {
    setSeen(value);
    onChange(value);
  }
}
