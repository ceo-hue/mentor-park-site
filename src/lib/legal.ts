// 양식과 처리방침의 항목·보유 기준은 함께 관리한다.
const contact = "이름, 이메일, 전화번호";
const schedule = "멘토링 종료 후 1년까지";
const inquiry = "문의 답변과 후속 협의가 끝날 때까지";
const bookings = contact + ", 소속, 일정, 진행 방식과 장소(해당 시)";
type Notice = {
  title:string; purpose:string; fields:string; period:string;
  optional?:string; keys?:string[]; optionalPurpose?:string;
};
export type NoticeKind = "signup" | "role" | "project" | "mentor" | "event" | "booking"
  | "proposal" | "join" | "group" | "roster" | "card";
export const notices: Record<NoticeKind,Notice> = {
  signup:{title:"회원가입",purpose:"이메일 인증, 계정 생성, 관심·일정·활동 기록과 멘토링 일지 연결",fields:"이메일 주소",period:"회원 탈퇴 시까지"},
  role:{title:"멘토·기관 등록 신청",purpose:"신청자 확인, 자격 검토 및 결과 안내",fields:"이름, 가입 이메일, 소속 또는 기관명, 신청 유형",period:"심사 종료 시까지, 승인된 경우 해당 역할 종료 시까지",
    optional:"휴대폰 번호, 직책, 전문 분야 또는 프로그램 설명",keys:["phone","title","note"],optionalPurpose:"신청 내용 보완 및 추가 연락"},
  project:{title:"프로젝트 의뢰",purpose:"전문가 추천, 프로젝트팀 배정, 상담 연락 및 협업 범위 협의",fields:contact+", 현재 단계, 관심 분야, 협업 방식, 문의 내용",period:inquiry,
    optional:"소속, 참고 링크 및 링크로 공유한 자료",keys:["organization","link"],optionalPurpose:"팀 상황과 자료를 참고한 맞춤 상담"},
  mentor:{title:"멘토 상담 신청",purpose:"선택한 멘토의 상담 요청 검토 및 답변",fields:contact+", 선택한 멘토, 상담 요청 내용",period:inquiry,
    optional:"소속",keys:["organization"],optionalPurpose:"소속에 맞는 상담 준비"},
  event:{title:"행사 연계 멘토링 신청",purpose:"신청 순서와 대기·배정 관리, 멘토 변경, 취소 및 일정 안내",fields:contact+", 소속, 행사, 선택한 멘토, 요청 내용, 신청 번호 및 처리 이력",period:schedule},
  booking:{title:"멘토링 예약",purpose:"참가자 확인, 일정 확정·변경 및 진행 안내",fields:bookings,period:schedule,
    optional:"신청 내용",keys:["message"],optionalPurpose:"상담 주제 사전 검토"},
  proposal:{title:"멘토링 시간 제안",purpose:"희망 시간 확인, 일정 조율 및 결과 안내",fields:contact+", 소속, 희망 시간과 진행 방식",period:"조율이 끝날 때까지, 예약 시 "+schedule,
    optional:"제안 내용",keys:["message"],optionalPurpose:"일정과 상담 주제 검토"},
  join:{title:"프로젝트 참가 등록",purpose:"참가 명단 등록, 본인 확인 및 진행 안내",fields:contact+", 참여 프로젝트",period:schedule,
    optional:"회사명, 아이템",keys:["company","item"],optionalPurpose:"참여 팀 구분과 상담 준비"},
  group:{title:"그룹 멘토링 신청",purpose:"그룹 배정, 일정 조율 및 안내",fields:contact+", 소속, 선택한 그룹과 일정",period:schedule,
    optional:"아이템",keys:["item"],optionalPurpose:"상담 주제 사전 검토"},
  roster:{title:"명단 기반 멘토링 신청",purpose:"기존 명단과 대조, 회차·그룹 배정 및 일정 안내",fields:"참가 명단의 이름, 이메일, 등록된 연락처·소속·아이템과 선택한 회차·그룹·진행 방식·장소",period:schedule},
  card:{title:"디지털 명함 전달",purpose:"선택한 멘토의 연락처 관리 및 상담 연락",fields:"이름, 이메일, 명함을 받을 멘토",period:"상담과 후속 연락이 끝날 때까지",
    optional:"회사·기관, 직함, 휴대폰 번호, 한마디",keys:["org","title","phone","memo"],optionalPurpose:"추가 연락과 만남 기록 관리"},
};
export function optionalIssue(form: FormData, kind: NoticeKind) {
  if (form.get("optionalConsent")==="on") return;
  if (notices[kind].keys?.some(key=>String(form.get(key)??"").trim())) {
    return {error:"선택 정보를 보내려면 선택 항목 수집·이용에 동의해 주세요. 동의하지 않으려면 선택 입력란을 비워 주세요."};
  }
}
