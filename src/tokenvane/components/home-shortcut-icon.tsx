type HomeShortcutIconKind = "activity" | "sources" | "details";

/** Home navigation pictograms; the surrounding button supplies the name. */
export function HomeShortcutIcon({ kind }: { kind: HomeShortcutIconKind }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      width="32"
      height="32"
      fill="none"
      aria-hidden="true"
      focusable="false"
      data-home-shortcut-icon={kind}
    >
      {kind === "activity" && (
        <>
          <rect
            x="3"
            y="5"
            width="26"
            height="25"
            rx="5"
            fill="currentColor"
            opacity=".12"
          />
          <path
            d="M8 5h16a5 5 0 0 1 5 5v2H3v-2a5 5 0 0 1 5-5Z"
            fill="currentColor"
            opacity=".3"
          />
          <path
            d="M10 3v5m12-5v5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <g fill="currentColor">
            <rect x="7" y="15" width="4" height="4" rx="1.2" opacity=".35" />
            <rect x="14" y="15" width="4" height="4" rx="1.2" opacity=".6" />
            <rect x="21" y="15" width="4" height="4" rx="1.2" />
            <rect x="7" y="22" width="4" height="4" rx="1.2" opacity=".6" />
            <rect x="14" y="22" width="4" height="4" rx="1.2" />
            <rect x="21" y="22" width="4" height="4" rx="1.2" opacity=".35" />
          </g>
        </>
      )}
      {kind === "sources" && (
        <>
          <path
            d="M12 16h6M22 6.5h-2a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h2"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity=".5"
          />
          <rect
            x="1"
            y="10"
            width="12"
            height="12"
            rx="3"
            fill="currentColor"
          />
          <path
            d="M4.5 14h5m-5 4h3"
            stroke="white"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <rect
            x="22"
            y="2"
            width="9"
            height="9"
            rx="2.5"
            fill="currentColor"
            opacity=".2"
          />
          <rect
            x="24.5"
            y="4.5"
            width="4"
            height="4"
            rx="1.2"
            fill="currentColor"
            opacity=".75"
          />
          <rect
            x="22"
            y="21"
            width="9"
            height="9"
            rx="2.5"
            fill="currentColor"
            opacity=".2"
          />
          <rect
            x="24.5"
            y="23.5"
            width="4"
            height="4"
            rx="1.2"
            fill="currentColor"
            opacity=".75"
          />
        </>
      )}
      {kind === "details" && (
        <>
          <rect
            x="2"
            y="3"
            width="28"
            height="27"
            rx="5"
            fill="currentColor"
            opacity=".12"
          />
          <rect
            x="6"
            y="7"
            width="12"
            height="2"
            rx="1"
            fill="currentColor"
            opacity=".55"
          />
          <circle cx="25" cy="8" r="1" fill="currentColor" opacity=".55" />
          <rect x="6" y="13" width="8" height="13" rx="2" fill="currentColor" />
          <rect
            x="17"
            y="13"
            width="9"
            height="5"
            rx="1.6"
            fill="currentColor"
            opacity=".4"
          />
          <rect
            x="17"
            y="21"
            width="9"
            height="5"
            rx="1.6"
            fill="currentColor"
            opacity=".7"
          />
        </>
      )}
    </svg>
  );
}
