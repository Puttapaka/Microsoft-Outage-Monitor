export function AppIcon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    Teams: (
      <>
        <circle fill="#8589ea" cx="21" cy="7" r="5" />
        <circle fill="#555aca" cx="30" cy="9" r="4" />
        <rect fill="#5056bc" x="24" y="14" width="11" height="14" rx="5" />
        <rect fill="#8185e5" x="10" y="14" width="17" height="19" rx="7" />
      </>
    ),
    Outlook: (
      <>
        <rect fill="#199af0" x="9" y="3" width="23" height="27" rx="3" />
        <path fill="#0950ae" d="M5 15h30v16H5z" />
        <path fill="#37b6ff" d="M5 15l30 16H5z" />
        <path fill="#1484ed" d="M35 15L8 31h27z" />
      </>
    ),
    "Microsoft 365": (
      <>
        <path fill="#7351ed" d="M2 12L16 2q3-1 6 1l12 9-8 5-9-5-6 6z" />
        <path fill="#13bcdf" d="M2 12v13l14 9 9-6-14-8v-6l6-2z" />
        <path fill="#ba47d6" d="M34 12v13L20 34h-4L6 27l11 1 9-8v-4z" />
      </>
    ),
    "Entra ID": (
      <>
        <path fill="#36c4eb" d="M18 1L0 23l18 12 18-12z" />
        <path fill="#216fc3" d="M18 1v14L8 25l10 10 18-12z" />
        <path fill="#8edfff" d="M8 25l10-10 10 10-10 5z" />
      </>
    ),
    SharePoint: (
      <>
        <circle fill="#087574" cx="19" cy="12" r="11" />
        <circle fill="#11b6af" cx="26" cy="21" r="10" />
        <circle fill="#53dbca" cx="18" cy="27" r="8" />
      </>
    ),
    OneDrive: (
      <>
        <circle fill="#1456bd" cx="21" cy="16" r="11" />
        <circle fill="#218cec" cx="10" cy="21" r="10" />
        <path fill="#37baff" d="M4 29l22-12q10-3 10 8l-4 6H10z" />
      </>
    ),
    "Azure Portal": (
      <path fill="#1689ea" d="M12 2h12l12 32H23l-12-9h12l-5-14-8 23H0z" />
    ),
    "Power BI": (
      <>
        {[0, 1, 2].map((i) => (
          <rect
            key={i}
            fill={["#ebaa13", "#ffc727", "#ffdc54"][i]}
            x={2 + i * 11}
            y={19 - i * 8}
            width="10"
            height={14 + i * 8}
            rx="2"
          />
        ))}
      </>
    ),
    Defender: <path fill="#137dfa" d="M2 8l16-7 16 7q0 22-16 27Q2 30 2 8" />,
  };
  return (
    <svg width="30" height="30" viewBox="0 0 36 36">
      {paths[name] ||
        ["#ff582e", "#82bc06", "#05a6f0", "#ffbc08"].map((c, i) => (
          <rect
            key={c}
            fill={c}
            x={2 + (i % 2) * 17}
            y={2 + Math.floor(i / 2) * 17}
            width="15"
            height="15"
          />
        ))}
      {["Teams", "Outlook", "SharePoint"].includes(name) && (
        <>
          <rect
            y="10"
            width="19"
            height="19"
            rx="2"
            fill={
              name === "Teams"
                ? "#464abb"
                : name === "Outlook"
                  ? "#0668be"
                  : "#007c78"
            }
          />
          <text
            x="9.5"
            y="25"
            textAnchor="middle"
            fontWeight="700"
            fill="white"
            fontSize="14"
          >
            {name[0]}
          </text>
        </>
      )}
    </svg>
  );
}
