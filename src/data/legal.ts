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

export const PRIVACY_POLICY_TITLE = 'Privacy Policy — Quick Karya';
export const PRIVACY_POLICY_UPDATED = 'Last updated: December 22, 2026';
export const PRIVACY_POLICY_SUPPORT_EMAIL = 'Support Email: quickkaryasupport@gmail.com';

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: '1. Directory & Neutrality',
    body: 'Quick Karya is a local service worker discovery directory. We charge zero commission, do not process in-app payments, and do not directly supervise workers. Profiles use the neutral label "Registered Worker" and do not imply paid verification or background checks.'
  },
  {
    heading: '2. Information We Collect',
    body: '- Account & Directory Info: Name, profile details, and service listings submitted by users.\n- Location (GPS): Used to filter and show nearby workers based on your service area.\n- Usage & Cache Data: App preferences, call/map action triggers, and temporary local caching to keep loading fast and stay within database quotas.'
  },
  {
    heading: '3. External Actions & Third-Party Services',
    body: 'Directory data is hosted on infrastructure such as Firebase/Firestore. Tapping call, map, or external links opens outside apps governed by their own terms and your device settings.'
  },
  {
    heading: '4. Data Deletion & Support',
    body: 'You can request account/data removal via the in-app "Delete My Account & Data" option or by emailing quickkaryasupport@gmail.com. Support and reports are reviewed within 1 week (often earlier).'
  },
  {
    heading: '5. Updates',
    body: 'We may update this policy as Quick Karya changes, with the updated date shown above.'
  }
];
