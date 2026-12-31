import { Component, type ReactNode } from "react";

/** 네이버가 지도를 거절하면(인증 실패, 한도 초과) 그리던 지도가 오류를 낸다. 페이지는 두고 지도만 우리 지도로 바꾼다 */
export class MapGuard extends Component<{ instead: ReactNode; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? this.props.instead : this.props.children; }
}
