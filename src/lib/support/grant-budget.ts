// 정수 단위는 1/1,000,000원. Haiku 5.5 기본 구간, 1 USD = 1,500 KRW.
export const WON = 1_000_000;
export const CAP = 30_000 * WON;
export const MODEL = "claude-haiku-5-5";
export const MAX_OUTPUT = 2400;
const MAX_REQUEST = (100_000 * 150) + MAX_OUTPUT * 750;

export type DailyUsage = { input: number; output: number; requests: number; scans: number; held: number };
export type GrantUsage = Record<string, DailyUsage>;

export function totals(usage: GrantUsage, month: string) {
  const result = { input:0, output:0, requests:0, scans:0, held:0, cost:0 };
  for (const [day,u] of Object.entries(usage)) {
    if (!day.startsWith(month)) continue;
    result.input += u.input;
    result.output += u.output;
    result.requests += u.requests;
    result.scans += u.scans;
    result.held += u.held;
  }
  result.cost = result.input * 150 + result.output * 750;
  return result;
}

/** Reserve a worst-case run in the durable feed before any billable calls.
 * A timeout with unknown usage never returns the reserved amount to the pool. */
export function openBudget(previous: GrantUsage, day: string, calls: number) {
  const usage = structuredClone(previous);
  const month = day.slice(0,6);
  const prior = totals(usage, month);
  let remaining = Math.min(CAP - prior.cost - prior.held, calls * MAX_REQUEST);
  if (!Number.isSafeInteger(remaining) || remaining < 0) remaining = 0;
  const today = usage[day] ??= { input:0, output:0, requests:0, scans:0, held:0 };
  const reserved = structuredClone(usage);
  reserved[day].held += remaining;
  return {
    reserved, usage,
    start(scan: boolean) {
      if (remaining < MAX_REQUEST) throw Error("budget");
      remaining -= MAX_REQUEST;
      today.held += MAX_REQUEST;
      today.requests++;
      if (scan) today.scans++;
      let done = false;
      return (input: number, output: number) => {
        if (done || !Number.isSafeInteger(input) || !Number.isSafeInteger(output) ||
          input < 0 || output < 0 || input > 100_000 || output > MAX_OUTPUT) return;
        done = true;
        today.input += input;
        today.output += output;
        today.held -= MAX_REQUEST;
        remaining += MAX_REQUEST - (input * 150 + output * 750);
      };
    },
  };
}
export type Budget = ReturnType<typeof openBudget>;
