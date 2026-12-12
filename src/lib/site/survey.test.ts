import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { parseCsv, readSurveyBytes, sanitizeSurvey, summarizeSurvey } from "./survey";

const CSV = [
  "타임스탬프,이름,연락처,만족도,참여 경로,도움 된 순서,하고 싶은 말",
  '2026/12/10 3:00:00 PM,홍길동,010-1234-5678,5,인스타그램,"IR 피칭, 네트워킹","좋았어요, 다음에도 올게요"',
  "2026/12/10 3:01:00 PM,김철수,010-2222-3333,4,지인 소개,네트워킹,연락 주세요 010-9999-8888",
  "2026/12/10 3:02:00 PM,이영희,010-4444-5555,5,인스타그램,\"IR 피칭, 멘토링\",",
  "2026/12/10 3:03:00 PM,박민수,010-6666-7777,3,지인 소개,멘토링,시간이 짧았습니다",
].join("\r\n");

describe("설문 파일 읽기", () => {
  it("CSV의 따옴표 · 쉼표 · 빈 칸을 읽는다", () => {
    const rows = parseCsv(`﻿${CSV}`);
    expect(rows).toHaveLength(5);
    expect(rows[1][5]).toBe("IR 피칭, 네트워킹");
    expect(rows[3][6]).toBe("");
  });

  it("질문마다 요약하고 개인정보 칸은 뺀다", () => {
    const s = summarizeSurvey(parseCsv(CSV), "응답.csv", "2026-12-13T00:00:00.000Z");
    expect(s.responses).toBe(4);
    expect(s.dropped).toEqual(["이름", "연락처"]);
    expect(s.questions.map((q) => [q.title, q.kind])).toEqual([
      ["만족도", "scale"],
      ["참여 경로", "choice"],
      ["도움 된 순서", "choice"],
      ["하고 싶은 말", "text"],
    ]);
    const scale = s.questions[0];
    expect(scale.kind === "scale" && [scale.average, scale.max, scale.counts[5]]).toEqual([4.25, 5, 2]);
    const multi = s.questions[2];
    expect(multi.kind === "choice" && multi.multi).toBe(true);
    expect(multi.kind === "choice" && multi.options).toEqual(
      expect.arrayContaining([
        { label: "IR 피칭", count: 2 },
        { label: "네트워킹", count: 2 },
        { label: "멘토링", count: 2 },
      ]),
    );
    const text = s.questions[3];
    expect(text.kind === "text" && text.answers).toEqual(["좋았어요, 다음에도 올게요", "연락 주세요 (연락처 지움)", "시간이 짧았습니다"]);
    expect(JSON.stringify(s)).not.toMatch(/010-|홍길동/);
  });

  it("엑셀(.xlsx)과 CSV가 든 zip도 읽는다", () => {
    const sheet = `<?xml version="1.0"?><worksheet><sheetData>
      <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>
      <row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>5</v></c></row>
      <row r="3"><c r="A3" t="inlineStr"><is><t>a@b.test</t></is></c><c r="B3"><v>4</v></c></row>
    </sheetData></worksheet>`;
    const xlsx = zipSync({
      "xl/workbook.xml": strToU8('<workbook><sheets><sheet name="응답" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      "xl/_rels/workbook.xml.rels": strToU8('<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>'),
      "xl/sharedStrings.xml": strToU8("<sst><si><t>이메일</t></si><si><t>만족도 &amp; 추천</t></si><si><t>x@y.test</t></si></sst>"),
      "xl/worksheets/sheet1.xml": strToU8(sheet),
    });
    const rows = readSurveyBytes("네이버.xlsx", xlsx);
    expect(rows).toEqual([
      ["이메일", "만족도 & 추천"],
      ["x@y.test", "5"],
      ["a@b.test", "4"],
    ]);
    const s = summarizeSurvey(rows, "네이버.xlsx");
    expect(s.dropped).toEqual(["이메일"]);
    expect(s.questions[0].kind).toBe("scale");

    const zip = zipSync({ "응답.csv": strToU8(CSV) });
    expect(readSurveyBytes("응답.zip", zip)).toHaveLength(5);
  });

  it("서버는 받은 요약을 다시 걸러 저장한다", () => {
    const clean = sanitizeSurvey({
      fileName: "a.csv",
      responses: 3,
      dropped: [],
      questions: [
        { kind: "text", title: "의견", answered: 1, answers: ["메일 주세요 me@x.test"] },
        { kind: "scale", title: "점수", answered: 99, max: 5, counts: [0, 0, 0, 1, 1, 1], average: 1 },
        { kind: "nope" },
      ],
    });
    expect(clean?.questions).toHaveLength(2);
    expect(clean?.questions[0]).toMatchObject({ answers: ["메일 주세요 (이메일 지움)"] });
    expect(clean?.questions[1]).toMatchObject({ answered: 3, average: 4 });
    expect(sanitizeSurvey("x")).toBeNull();
  });
});
