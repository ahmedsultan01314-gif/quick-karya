import React, { useEffect } from 'react';
import { X, FileText, ShieldAlert, Lock } from 'lucide-react';
import {
  LegalDocType,
  LEGAL_CONSENT_VERSION,
  TERMS_SECTIONS,
  DISCLAIMER_SECTIONS,
  PRIVACY_POLICY_TITLE,
  PRIVACY_POLICY_SUBTITLE,
  PRIVACY_POLICY_UPDATED,
  PRIVACY_POLICY_SUPPORT_EMAIL,
  PRIVACY_SECTIONS
} from '../data/legal';

interface LegalDocumentModalProps {
  docType: LegalDocType | null;
  onClose: () => void;
}

export const LegalDocumentModal: React.FC<LegalDocumentModalProps> = ({ docType, onClose }) => {
  useEffect(() => {
    if (!docType || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [docType]);

  if (!docType) return null;

  const isTerms = docType === 'terms';
  const isPrivacy = docType === 'privacy';
  const title = isTerms
    ? 'Terms & Conditions'
    : isPrivacy
      ? PRIVACY_POLICY_TITLE
      : 'Safety Disclaimer';
  const sections = isTerms
    ? TERMS_SECTIONS
    : isPrivacy
      ? PRIVACY_SECTIONS
      : DISCLAIMER_SECTIONS;

  return (
    <div
      id="legal-document-modal-overlay"
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-doc-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[88vh] supports-[height:100dvh]:max-h-[88dvh] bg-[#0B192C] rounded-t-3xl sm:rounded-2xl border border-[#FFA500]/60 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="bg-[#001F3F] px-4 py-3.5 border-b border-[#FFA500]/40 flex items-center justify-between text-white shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {isTerms ? (
              <FileText className="w-4 h-4 text-[#FFD700] shrink-0" />
            ) : isPrivacy ? (
              <Lock className="w-4 h-4 text-[#FFD700] shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-[#FFD700] shrink-0" />
            )}
            <div className="min-w-0">
              <h3 id="legal-doc-modal-title" className="text-sm font-black tracking-tight truncate">
                {title}
              </h3>
              <p className="text-[10px] text-amber-300 font-medium truncate">
                {isPrivacy ? PRIVACY_POLICY_SUBTITLE : `Quick Karya • Version ${LEGAL_CONSENT_VERSION}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal document"
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#FFD700] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 p-4 pb-6 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch] space-y-3 text-slate-200">
          {isPrivacy && (
            <div className="p-2.5 rounded-xl bg-[#001F3F] border border-[#FFA500]/30 text-[11px] text-amber-200 space-y-0.5">
              <p className="font-semibold break-words">{PRIVACY_POLICY_UPDATED}</p>
              <p className="font-semibold break-words">{PRIVACY_POLICY_SUPPORT_EMAIL}</p>
            </div>
          )}
          {sections.map((section) => (
            <div key={section.heading} className="space-y-1">
              <h4 className="text-xs font-extrabold text-[#FFD700]">{section.heading}</h4>
              <p className="text-[11.5px] leading-relaxed text-slate-200 whitespace-pre-line break-words">
                {section.body}
              </p>
            </div>
          ))}
        </div>

        <div className="p-3 bg-[#001428] border-t border-[#0a2e5c] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-[#FFA500] hover:bg-[#FF8C00] text-[#001F3F] text-xs font-black cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
