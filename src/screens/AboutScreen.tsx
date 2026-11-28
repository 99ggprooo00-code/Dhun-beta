import React from "react";
import { ArrowLeft } from "lucide-react";
import { useApp } from "../context/AppContext";
import { LEGAL_DOCUMENTS, legalDocById } from "../data/legal";

export const AboutScreen: React.FC<{ docId?: string }> = ({ docId }) => {
  const { navigate, goBack } = useApp();
  const doc = legalDocById(docId);

  return (
    <div className="max-w-[var(--dhun-space-legal-content-max)]">
      <button
        type="button"
        onClick={goBack}
        className="dhun-frosted-chip inline-flex items-center gap-1.5 mb-4 h-9 px-3.5 rounded-full text-xs font-semibold text-[var(--dhun-text)]"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      <div className="mb-5">
        <p className="dhun-brand-wordmark text-[11px] font-bold uppercase text-[var(--dhun-accent)] mb-1">
          DHUN · LEGAL
        </p>
        <h1 className="text-[28px] leading-9 font-bold text-[var(--dhun-text)]">{doc.title}</h1>
        <p className="text-xs text-[var(--dhun-text-secondary)] mt-1">{doc.summary}</p>
      </div>

      {/* Document switcher chips */}
      <div className="flex flex-wrap gap-2 mb-6">
        {LEGAL_DOCUMENTS.map((entry) => {
          const active = entry.id === doc.id;
          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => navigate({ name: "about", docId: entry.id })}
              className={`min-h-9 px-3.5 rounded-full text-xs font-semibold transition-all ${
                active
                  ? "bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] shadow-md"
                  : "dhun-frosted-chip text-[var(--dhun-text)]"
              }`}
            >
              {entry.title}
            </button>
          );
        })}
      </div>

      <article className="dhun-glass-dialog p-6 rounded-[24px] flex flex-col gap-5 text-sm leading-6 text-[var(--dhun-text-secondary)]">
        {doc.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="text-lg font-semibold text-[var(--dhun-text)] mb-2">{section.heading}</h2>
            {section.paragraphs.map((p, idx) => (
              <p key={idx} className="mb-2 last:mb-0">
                {p}
              </p>
            ))}
            {section.bullets && (
              <ul className="list-disc pl-5 mt-2 flex flex-col gap-1">
                {section.bullets.map((b, idx) => (
                  <li key={idx}>{b}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </article>
    </div>
  );
};
