import { Canvas, Path2D } from "nsh";

export type IconName =
  | "chat"
  | "search"
  | "lock"
  | "panelRight"
  | "moreVertical"
  | "plus"
  | "smile"
  | "send"
  | "paperclip"
  | "image"
  | "code"
  | "check"
  | "checkCheck"
  | "clock"
  | "x"
  | "copy"
  | "download"
  | "sun"
  | "moon"
  | "logOut"
  | "users"
  | "hash"
  | "reply"
  | "edit"
  | "trash"
  | "circlePlus"
  | "chevronDown"
  | "alertCircle"
  | "refreshCw";

const PATHS: Record<IconName, string[]> = {
  chat: [
    "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
    "M8 9h8",
    "M8 13h5",
  ],
  search: [
    "M11 3a8 8 0 1 0 0 16a8 8 0 1 0 0-16z",
    "M21 21l-4.35-4.35",
  ],
  lock: [
    "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z",
    "M7 11V7a5 5 0 0 1 10 0v4",
  ],
  panelRight: [
    "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
    "M15 3v18",
  ],
  moreVertical: [
    "M12 5a1 1 0 1 0 0 .01",
    "M12 12a1 1 0 1 0 0 .01",
    "M12 19a1 1 0 1 0 0 .01",
  ],
  plus: ["M12 5v14", "M5 12h14"],
  circlePlus: [
    "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z",
    "M8 12h8",
    "M12 8v8",
  ],
  smile: [
    "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z",
    "M8 14s1.5 2 4 2s4-2 4-2",
    "M9 9h.01",
    "M15 9h.01",
  ],
  send: ["M22 2L11 13", "M22 2L15 22L11 13L2 9L22 2z"],
  paperclip: [
    "M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48",
  ],
  image: [
    "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
    "M9 9a1.5 1.5 0 1 0 0-.01",
    "M21 15l-5-5L5 21",
  ],
  code: ["M16 18l6-6-6-6", "M8 6l-6 6 6 6"],
  check: ["M20 6L9 17l-5-5"],
  checkCheck: ["M18 6L7 17l-5-5", "M22 10l-7.5 7.5L13 16"],
  clock: ["M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z", "M12 6v6l4 2"],
  x: ["M18 6L6 18", "M6 6l12 12"],
  copy: [
    "M9 9h11a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2z",
    "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1",
  ],
  download: [
    "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",
    "M7 10l5 5 5-5",
    "M12 15V3",
  ],
  sun: [
    "M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z",
    "M12 2v2",
    "M12 20v2",
    "M4.93 4.93l1.41 1.41",
    "M17.66 17.66l1.41 1.41",
    "M2 12h2",
    "M20 12h2",
    "M6.34 17.66l-1.41 1.41",
    "M19.07 4.93l-1.41 1.41",
  ],
  moon: ["M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"],
  logOut: [
    "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4",
    "M16 17l5-5-5-5",
    "M21 12H9",
  ],
  users: [
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",
    "M9 7a4 4 0 1 0 0 8a4 4 0 1 0 0-8z",
    "M22 21v-2a4 4 0 0 0-3-3.87",
    "M16 3.13a4 4 0 0 1 0 7.75",
  ],
  hash: ["M4 9h16", "M4 15h16", "M10 3L8 21", "M16 3l-2 18"],
  reply: ["M9 17l-5-5 5-5", "M20 18v-2a4 4 0 0 0-4-4H4"],
  edit: [
    "M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7",
    "M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z",
  ],
  trash: [
    "M3 6h18",
    "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6",
    "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",
  ],
  chevronDown: ["M6 9l6 6 6-6"],
  alertCircle: [
    "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z",
    "M12 8v4",
    "M12 16h.01",
  ],
  refreshCw: [
    "M21 2v6h-6",
    "M3 12a9 9 0 0 1 15.36-6.36L21 8",
    "M3 22v-6h6",
    "M21 12a9 9 0 0 1-15.36 6.36L3 16",
  ],
};

const pathCache = new Map<string, Path2D[]>();

function getPaths(name: IconName): Path2D[] {
  let cached = pathCache.get(name);
  if (!cached) {
    cached = PATHS[name].map((d) => new Path2D(d));
    pathCache.set(name, cached);
  }
  return cached;
}

export function Icon(props: {
  name: IconName;
  size?: number;
  color: string | (() => string);
  strokeWidth?: number;
}) {
  const size = props.size ?? 16;
  const strokeWidth = props.strokeWidth ?? 1.9;
  const getColor = () =>
    typeof props.color === "function" ? props.color() : props.color;

  return (
    <Canvas
      style={{ width: size, height: size }}
      draw={(cx, sz) => {
        const w = sz.width || size;
        const h = sz.height || size;
        cx.clearRect(0, 0, w, h);
        cx.save();
        cx.scale(w / 24, h / 24);
        cx.strokeStyle = getColor();
        cx.lineWidth = strokeWidth;
        cx.lineCap = "round";
        cx.lineJoin = "round";
        for (const p of getPaths(props.name)) {
          cx.stroke(p);
        }
        cx.restore();
      }}
    />
  );
}
