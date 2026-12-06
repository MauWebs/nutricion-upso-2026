export function AudiosIllustration() {
  return (
    <svg viewBox="0 0 80 80" className="w-[72px] h-[72px] shrink-0 block" aria-hidden="true">
      <rect x="14" y="19" width="52" height="42" rx="8" fill="#FFFFFF" stroke="#E2E4E7" strokeWidth="1.2" />
      <path d="M27 42v-3a13 13 0 0 1 26 0v3" fill="none" stroke="#303030" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="24" y="39" width="6" height="10" rx="3" fill="#2B8A7E" />
      <rect x="50" y="39" width="6" height="10" rx="3" fill="#2B8A7E" />
      <circle cx="40" cy="40" r="6.5" fill="#1A1A1A" />
      <path d="M38.5 37.2v5.6l4.6-2.8-4.6-2.8Z" fill="#FFFFFF" />
      <rect x="25" y="53" width="30" height="2.6" rx="1.3" fill="#E3E5E8" />
      <rect x="25" y="53" width="16" height="2.6" rx="1.3" fill="#2B8A7E" />
    </svg>
  );
}

export function SummariesIllustration() {
  return (
    <svg viewBox="0 0 80 80" className="w-[72px] h-[72px] shrink-0 block" aria-hidden="true">
      <path d="M21 15h27l11 11v39a3 3 0 0 1-3 3H21a3 3 0 0 1-3-3V18a3 3 0 0 1 3-3Z" fill="#FFFFFF" stroke="#E2E4E7" strokeWidth="1.2" />
      <path d="M48 15v9a2 2 0 0 0 2 2h9" fill="#E6E8EB" />
      <rect x="25" y="24" width="18" height="4" rx="2" fill="#2B8A7E" />
      <rect x="25" y="33" width="28" height="3" rx="1.5" fill="#D5D8DC" />
      <rect x="25" y="39" width="24" height="3" rx="1.5" fill="#E5E7EB" />
      <rect x="25" y="45" width="27" height="3" rx="1.5" fill="#D5D8DC" />
      <rect x="25" y="52" width="28" height="8" rx="2.5" fill="#EAF6EE" />
      <rect x="28" y="54.8" width="18" height="2.4" rx="1.2" fill="#2B8A7E" />
    </svg>
  );
}

export function QuizIllustration() {
  return (
    <svg viewBox="0 0 80 80" className="w-[72px] h-[72px] shrink-0 block" aria-hidden="true">
      <rect x="18" y="15" width="44" height="50" rx="7" fill="#FFFFFF" stroke="#E2E4E7" strokeWidth="1.2" />
      <circle cx="28" cy="27" r="4" fill="#F1F1F1" stroke="#C9CDD2" strokeWidth="1.2" />
      <rect x="36" y="25.5" width="19" height="3" rx="1.5" fill="#D5D8DC" />
      <rect x="22" y="34" width="36" height="11" rx="3.5" fill="#EAF6EE" />
      <circle cx="28" cy="39.5" r="4" fill="#2B8A7E" />
      <path d="M26.2 39.6l1.3 1.3 2.5-2.6" fill="none" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="36" y="38" width="19" height="3" rx="1.5" fill="#2B8A7E" />
      <circle cx="28" cy="52" r="4" fill="#F1F1F1" stroke="#C9CDD2" strokeWidth="1.2" />
      <rect x="36" y="50.5" width="15" height="3" rx="1.5" fill="#D5D8DC" />
    </svg>
  );
}

export function QuickReviewIllustration() {
  return (
    <svg viewBox="0 0 80 80" className="w-[72px] h-[72px] shrink-0 block" aria-hidden="true">
      <rect x="24" y="17" width="38" height="34" rx="6" transform="rotate(6 43 34)" fill="#E9ECEF" stroke="#D5D8DC" strokeWidth="1" />
      <rect x="16" y="23" width="43" height="34" rx="6.5" fill="#FFFFFF" stroke="#E2E4E7" strokeWidth="1.2" />
      <rect x="22" y="31" width="22" height="3.2" rx="1.6" fill="#303030" />
      <rect x="22" y="38" width="31" height="2.8" rx="1.4" fill="#D5D8DC" />
      <rect x="22" y="44" width="20" height="2.8" rx="1.4" fill="#E5E7EB" />
      <circle cx="57" cy="52" r="10" fill="#2B8A7E" />
      <path d="M58.3 46l-4.6 6.3h3.4l-1.2 4.7 4.6-6.3h-3.4l1.2-4.7Z" fill="#FFFFFF" />
    </svg>
  );
}

export function BackButton({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="pb-3.5">
      <div className="Polaris-Page-Header__BreadcrumbWrapper flex items-center gap-2.5">
        <div className="Polaris-Box Polaris-Box--printHidden">
          <button
            type="button"
            onClick={onBack}
            className="Polaris-Button Polaris-Button--pressable Polaris-Button--variantSecondary Polaris-Button--sizeMedium Polaris-Button--textAlignCenter Polaris-Button--iconOnly"
            aria-label="Volver"
          >
            <span className="Polaris-Button__Icon">
              <span className="Polaris-Icon">
                <svg viewBox="0 0 20 20" className="Polaris-Icon__Svg" focusable="false" aria-hidden="true">
                  <path
                    fillRule="evenodd"
                    d="M16.5 10a.75.75 0 0 1-.75.75h-9.69l2.72 2.72a.75.75 0 0 1-1.06 1.06l-4-4a.75.75 0 0 1 0-1.06l4-4a.75.75 0 1 1 1.06 1.06l-2.72 2.72h9.69a.75.75 0 0 1 .75.75Z"
                  />
                </svg>
              </span>
            </span>
          </button>
        </div>
        <h1 className="propiendo-page-title truncate">{title}</h1>
      </div>
    </div>
  );
}
