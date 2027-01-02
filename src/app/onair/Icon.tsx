const paths = {
  menu: "M3 5h18M3 12h18M3 19h18",
  mentor: "M14 5H4a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2v4l5-4h9a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-6ZM7 10h10M7 13h6",
  settings: "M3 6h7m4 0h7M3 12h12m4 0h2M3 18h2m4 0h12M14 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M19 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M9 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  photo: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM3 17l5.5-5.5 4.5 4.5 2.5-2.5L21 19M17 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0",
  film: "M4.5 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM16.5 10.5 21.5 7v10l-5-3.5",
  link: "M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.500 1.500M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.500-1.500",
  play: "M8 5.500v13l11-6.500Z",
  search: "M20.5 20.5 16 16 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0",
  heart: "M12 21 3.5 12.4C-2 5.9 6.1-.8 12 5.6 17.9-.8 26 5.9 20.5 12.4Z",
  calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7.5 3v4m9-4v4M3 10h18m-13 5 3 3 5-5",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0",
  crew: "M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M2.5 20a6.5 6 0 0 1 13 0M16 4.7a3.5 3.5 0 0 1 0 6.6M18.2 14.6a6.5 6 0 0 1 3.3 5.4",
  home: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1Z",
  cube:"M12 2 2.8 7v10L12 22l9.2-5V7ZM12 12 2.8 7m9.2 5 9.2-5M12 12v10M7 4.8l9 5",
  next:"m9 6 6 6-6 6", prev:"m15 6-6 6 6 6", close:"m6 6 12 12M6 18 18 6",
  arrow:"M4 12h16m-6-6 6 6-6 6", down:"m6 9 6 6 6-6", check:"m4 13 5 5L20 6",
  aim:"M18.5 12a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0M12 2v4m0 12v4M2 12h4m12 0h4",
  map:"M9 4 3.500 6.200V20L9 17.800l6 2.200 5.500-2.200V4L15 6.200ZM9 4v13.800M15 6.200V20",
  tack:"M8 3h8M9 3v7.500L5.500 15v1.500h13V15L15 10.500V3M12 16.500V22",
  pin:"M19.5 10Q19.5 15 12 22 4.5 15 4.5 10a7.5 7.5 0 0 1 15 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
};
export function Icon({name, size=20, filled=false}:{name:keyof typeof paths; size?:number;filled?:boolean}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={filled?"currentColor":"none"} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8"><path d={paths[name]} /></svg>;
}
