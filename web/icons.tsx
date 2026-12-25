const paths = {
  all: "M4 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 6h9M4 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 12h9M4 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 18h9",
  review: "M12 3a9 9 0 1 0 9 9M12 7v5l3 2M16 4l.1.05M19.5 7l.1.05",
  hide: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M5.6 5.6l12.8 12.8",
  allow: "M12 2.5c3 2 6 3 8 3v6q0 6-8 10-8-4-8-10v-6q3 0 8-3ZM8.5 12l2.4 2.4 4.8-5",
  rules: "M5 20V5q0-2 2-2h12v15H7a2 2 0 0 0 0 4h12M9 8h6M9 12h4",
  plus: "M12 4v16M4 12h16",
  search: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0M15.5 15.5 21 21",
  refresh: "M20 10a8 8 0 0 0-14-3L3 10m0-6v6h6M4 14a8 8 0 0 0 14 3l3-3m0 6v-6h-6",
  sort: "M7 20V4L3 8m4-4 4 4m6-4v16l-4-4m4 4 4-4",
  next: "m9 6 6 6-6 6",
  prev: "m15 6-6 6 6 6",
  down: "m6 9 6 6 6-6",
  close: "m6 6 12 12M6 18 18 6",
  panel: "M3 6q0-2 2-2h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2ZM9 4v16",
  calendar: "M3 7q0-2 2-2h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2ZM7 3v4m10-4v4M3 10h18",
  lock: "M5 12q0-2 2-2h10q2 0 2 2v7q0 2-2 2H7q-2 0-2-2ZM8 10V7a4 4 0 0 1 8 0v3m-4 4v3",
  inbox: "M3 14 6 5h12l3 9v5H3Zm0 0h5l2 2h4l2-2h5",
};

export function Icon({ name, size = 16 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function Mark() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M1 3h22l-3.5 5h-15Z" fill="#b1abff" />
      <path d="M5.8 10h12.4l-3.5 5H9.3Z" fill="#9085fa" />
      <path d="M9.4 17h5.2l-5.2 5Z" fill="#7569e8" />
    </svg>
  );
}

export function EmptyArt() {
  return (
    <svg aria-hidden="true" width="206" height="122" viewBox="0 0 206 122" fill="none">
      <defs>
        <linearGradient id="sheet" x2=".2" y2="1">
          <stop stopColor="#343442" />
          <stop offset="1" stopColor="#1e1f28" />
        </linearGradient>
        <linearGradient id="edge">
          <stop stopColor="#48485a" />
          <stop offset=".5" stopColor="#8884b4" />
          <stop offset="1" stopColor="#464757" />
        </linearGradient>
        <path id="slab" d="M51 39 96 17q7-3 14 0l45 22q7 4 0 8l-45 22q-7 3-14 0L51 47q-7-4 0-8Z" />
      </defs>
      <g stroke="#303039" strokeDasharray="2 4">
        <path d="m11 29 168 82M27 111l168-82M11 92l168-82M27 10l168 82" />
      </g>
      <use href="#slab" y="32" fill="#18191f" stroke="#34353f" />
      <use href="#slab" y="16" fill="#21212d" stroke="#464659" />
      <use href="#slab" fill="url(#sheet)" stroke="url(#edge)" />
      <g transform="matrix(.94 .46 -.94 .46 103 32)">
        <path d="M1 1h22l-4 6H5Z" fill="#bab4ff" />
        <path d="M6 10h12l-3.5 5h-5Z" fill="#9a91fe" />
        <path d="M9.5 18h5l-5 6Z" fill="#8d81ed" />
      </g>
      <path d="M51 65v6m-3-3h6M159 20v8m-4-4h8" stroke="#8885b9" strokeLinecap="round" />
    </svg>
  );
}
