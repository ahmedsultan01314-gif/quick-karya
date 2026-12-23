export type LegalDocType = 'terms' | 'disclaimer' | 'privacy';

export const LEGAL_CONSENT_VERSION = '2026-12-v1';

export const SAFETY_NOTICE_SHORT =
  'Quick Karya is an independent discovery directory and takes no commission or payment. Work scope, pricing, and safety precautions are agreed directly between parties.';

export interface LegalSection {
  heading: string;
  body: string;
}

export const TERMS_SECTIONS: LegalSection[] = [
  {
    heading: '1. Discovery Directory Only',
    body: 'Quick Karya is an independent local discovery directory that helps users find and contact nearby artisans and service providers directly via phone call.'
  },
  {
    heading: '2. No Commission, Payment, or Supervision',
    body: 'Quick Karya does not charge commissions, collect service payments, manage bookings, or supervise work performed. All pricing, scope, timing, and payment terms are agreed directly between the customer and the service provider.'
  },
  {
    heading: '3. Honest & Accurate Listings',
    body: 'Registered service providers must submit accurate contact numbers, genuine names, and truthful trade details. Duplicate, fake, or misleading listings may be removed.'
  },
  {
    heading: '4. User Responsibility & Direct Communication',
    body: 'Users are responsible for confirming identity, work scope, quotes, and safety arrangements directly before hiring or starting any job. Direct phone calls occur through your carrier network.'
  },
  {
    heading: '5. Account & Listing Removal',
    body: 'You may update your profile details or permanently remove your account and associated listing anytime using "Delete My Account & Data" in Settings.'
  }
];

export const DISCLAIMER_SECTIONS: LegalSection[] = [
  {
    heading: '1. Independent Service Providers',
    body: 'Artisans, drivers, mechanics, and workers listed on Quick Karya are independent individuals—not employees, agents, or contractors of Quick Karya.'
  },
  {
    heading: '2. No Guarantee or Endorsement',
    body: 'Quick Karya provides directory access on an "as-is" basis without warranties regarding work quality, licensing, pricing, availability, or background checks. Listings labeled "Registered Worker" or "Community" reflect account registration only.'
  },
  {
    heading: '3. Safety Precautions',
    body: 'Always confirm the provider’s identity, agree on written/verbal scope and cost beforehand, and follow reasonable personal and property safety precautions when meeting or allowing someone into your premises.'
  },
  {
    heading: '4. Limitation of Liability',
    body: 'Quick Karya is not responsible for disputes, delays, damages, injuries, or losses arising from direct interactions or agreements made between customers and service providers.'
  }
];

export const PRIVACY_POLICY_TITLE = 'Privacy Policy';
export const PRIVACY_POLICY_SUBTITLE = 'Quick Karya – Direct Artisan Call Directory';
export const PRIVACY_POLICY_UPDATED = 'Effective Date: December 21, 2026 | Last Updated: December 22, 2026';
export const PRIVACY_POLICY_SUPPORT_EMAIL = 'Email: quickkaryasupport@gmail.com';

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: 'Overview',
    body: 'This Privacy Policy explains how Quick Karya ("we," "our," or "us") collects, uses, shares, and protects your information when you use the Quick Karya mobile application (package name: com.quickkarya.app) and related services. By using Quick Karya, you agree to the practices described in this policy.'
  },
  {
    heading: 'Directory & Neutrality',
    body: 'Quick Karya is an independent local service worker discovery directory. We charge zero commission, do not process in-app payments, and do not directly supervise, employ, or dispatch workers. Profiles use the neutral label "Registered Worker" to indicate account registration only and do not imply paid verification, licensing, endorsement, or background check guarantees. Work scope, pricing, and safety precautions are agreed directly between parties.'
  },
  {
    heading: '1. Information We Collect',
    body: '• Account & Contact Info: Name, email address, and phone number (for direct calls).\n• Worker Profile Details: Trade/category, role, experience, city/state/pincode, and optional skills, rates, or portfolio/profile photos.\n• Location Data: Approximate/GPS location (when permitted) to show nearby listings; manual location entry is also supported.\n• App Activity & Local Cache: Inquiry/listing actions, preferences, dialer/map triggers, and temporary local caching/quota handling to reduce repeated database reads.'
  },
  {
    heading: '2. How We Use Information',
    body: '• Display the local artisan directory and nearby search results.\n• Open your device\'s phone dialer for direct calls or map apps for directions.\n• Manage accounts, prevent spam/duplicate/fake listings, and handle support requests.'
  },
  {
    heading: '3. Sharing, Calls & Third Parties',
    body: '• Worker profiles and contact numbers are visible in the directory so users can call directly.\n• Phone calls go through your mobile carrier/dialer and are not recorded by Quick Karya.\n• We do not sell, rent, or trade personal data. Limited sharing occurs only with essential infrastructure providers (such as hosting/database) or when required by law.'
  },
  {
    heading: '4. Security & Data Retention',
    body: '• Data is transmitted over encrypted connections (HTTPS/TLS) with access controls, though no system can guarantee 100% security.\n• Information is retained while your account/listing is active or as needed for legal/compliance purposes.'
  },
  {
    heading: '5. Account & Data Deletion',
    body: '• You can update your profile or permanently remove your account and associated listing using "Delete My Account & Data" in Settings, or by emailing quickkaryasupport@gmail.com.\n• Deletion and support requests are typically reviewed within 1 week (often earlier).'
  },
  {
    heading: '6. Device Permissions',
    body: '• Location / GPS (optional if entered manually), Camera/Photos (optional for profile/portfolio), Phone/Dialer (for direct calls), and optional Notifications. You can manage these anytime in Android Settings.'
  },
  {
    heading: '7. Children\'s Privacy & Policy Updates',
    body: '• Quick Karya is not intended for children under 13.\n• When we update this policy, we revise the "Last Updated" date at the top and sync the web and in-app versions.'
  },
  {
    heading: 'Contact',
    body: 'Quick Karya (Sultan Ahamed)\nEmail: quickkaryasupport@gmail.com\nResponse Window: Within 1 week (often earlier)'
  }
];
