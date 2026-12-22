import { useEffect, useRef, useState, type FormEvent } from "react";
import { type SearchIntent } from "./catalog";
import styles from "./support.module.css";

const shortcuts = [
  ["첫 제품을 만들고 싶어요", 1],
  ["사무실이 필요해요", 2],
  ["첫 고객을 찾고 있어요", 5],
  ["투자를 받고 싶어요", 3],
  ["사업계획서를 준비해요", 4],
] as const;

type Props = {
  apply: (intent: SearchIntent) => void;
  choose: (topic: number) => void;
};

export default function ClaudeSearch({ apply, choose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => () => request.current?.abort(), []);

  function cancel() {
    request.current?.abort();
    request.current = null;
    setPending(false);
    setProblem("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (request.current || !message.trim()) return;
    if (/sk-ant-/i.test(message)) {
      setProblem("API 키는 이곳에 입력할 수 없습니다. 창업 상황만 적어 주세요.");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setProblem("");
    try {
      const response = await fetch("/support/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message.trim() }),
        signal: controller.signal,
      });
      const answer = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setProblem(answer.message || "요청을 처리할 수 없습니다. 다시 시도해 주세요.");
        return;
      }
      try {
        apply(answer);
      } catch {
        setProblem("시·군·구를 찾지 못했습니다. 시·도 이름과 함께 적어 주세요.");
        return;
      }
      dialog.current?.close();
    } catch {
      if (!controller.signal.aborted) setProblem("연결을 확인하고 다시 시도해 주세요.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  return <>
    <button type="button" className={styles.ask} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <span aria-hidden="true">✦</span> AI 추천
    </button>
    <dialog ref={dialog} className={styles.advisor} aria-labelledby="advisor-title"
      onClose={cancel} onKeyDown={e => e.stopPropagation()}
      onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
      <form onSubmit={submit}>
        <button type="button" className={styles.dismiss} aria-label="닫기" onClick={() => dialog.current?.close()}>×</button>
        <span className={styles.aiLabel}>✦ Claude 맞춤 검색</span>
        <h2 id="advisor-title">지금 어떤 도움이 필요하세요?</h2>
        <p>지역과 창업 단계, 준비 중인 일을 적어 주세요. 말씀하신 상황에 맞춰 지원사업을 새로 찾습니다.</p>
        <textarea aria-label="창업 상황과 필요한 지원" maxLength={500} rows={4} value={message}
          placeholder="예를 들어, 용인에서 창업을 준비하고 있어요. 반려동물 급식기 설계도를 완성했는데 시제품 제작비가 필요해요."
          onChange={e => { setMessage(e.target.value); setProblem(""); }} disabled={pending} />
        <div className={styles.privacy}>
          <span>입력한 글은 추천 요청 시 Anthropic의 Claude로 전송됩니다. 개인정보와 영업비밀은 제외해 주세요. <a href="/privacy#ai" target="_blank" rel="noopener noreferrer" className="underline">처리방침 ↗</a></span>
          <span>{message.length}/500</span>
        </div>
        {problem && <p role="alert">{problem}</p>}
        <button type="submit" className={styles.submit} disabled={pending || !message.trim()}>
          {pending ? "Claude가 검색 조건을 찾고 있어요…" : "내게 맞는 지원사업 찾기"}
        </button>
        <h3>상황별 바로 찾기</h3>
        <div className={styles.quick}>
          {shortcuts.map(([label, topic]) => <button type="button" key={topic} disabled={pending}
            onClick={() => { choose(topic); dialog.current?.close(); }}>{label}</button>)}
        </div>
      </form>
    </dialog>
  </>;
}
