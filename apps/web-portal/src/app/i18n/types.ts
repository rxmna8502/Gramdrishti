// Purpose: Type definitions for the GramDrishti vernacular translation system.
// Why it exists: Enforces strict compile-time parity and type safety across all supported languages (English, Hindi, Telugu, Marathi).
// Architecture fit: Zero-dependency typed i18n foundation for apps/web-portal.

export type SupportedLanguage = 'en' | 'hi' | 'te' | 'mr';

export interface LanguageInfo {
  code: SupportedLanguage;
  label: string;
  nativeName: string;
  direction: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: readonly LanguageInfo[] = [
  { code: 'en', label: 'English', nativeName: 'English', direction: 'ltr' },
  { code: 'hi', label: 'Hindi', nativeName: 'हिन्दी', direction: 'ltr' },
  { code: 'te', label: 'Telugu', nativeName: 'తెలుగు', direction: 'ltr' },
  { code: 'mr', label: 'Marathi', nativeName: 'मराठी', direction: 'ltr' },
] as const;

export const DEFAULT_LANGUAGE: SupportedLanguage = 'en';
export const LANGUAGE_STORAGE_KEY = 'gramdrishti.language';

export function isSupportedLanguage(lang: unknown): lang is SupportedLanguage {
  return typeof lang === 'string' && ['en', 'hi', 'te', 'mr'].includes(lang);
}

/**
 * Canonical backend domain keys.
 * Invariant across all vernacular localizations; preserved in state and API requests.
 */
export type CanonicalDomainKey =
  | 'water_sanitation'
  | 'rural_healthcare'
  | 'rural_energy_livelihood'
  | 'agriculture';

export const CANONICAL_DOMAINS: readonly CanonicalDomainKey[] = [
  'water_sanitation',
  'rural_healthcare',
  'rural_energy_livelihood',
  'agriculture',
] as const;

export interface DomainTranslation {
  label: string;
  description: string;
  shortLabel: string;
}

export interface NavItemTranslation {
  label: string;
  description: string;
}

export interface NavTranslations {
  sections: {
    primary: string;
    secondary: string;
  };
  links: {
    overview: NavItemTranslation;
    field_intelligence: NavItemTranslation;
    evidence: NavItemTranslation;
    ai_analysis: NavItemTranslation;
    recommendations: NavItemTranslation;
    evaluation: NavItemTranslation;
    governance: NavItemTranslation;
    image_inspection: NavItemTranslation;
    analysis_console: NavItemTranslation;
    root_cause_records: NavItemTranslation;
    training_review: NavItemTranslation;
    human_evaluation: NavItemTranslation;
    model_evaluation: NavItemTranslation;
    reports: NavItemTranslation;
    user_profile: NavItemTranslation;
    settings: NavItemTranslation;
  };
  view_headers: {
    dashboard: string;
    survey: string;
    evidence: string;
    decision_trace: string;
    recommendations: string;
    evaluation_lab: string;
    governance: string;
    image_lab: string;
    analysis_console: string;
    root_cause: string;
    training_review: string;
    human_eval: string;
    model_eval: string;
    reports: string;
    profile: string;
    settings: string;
  };
  actions: {
    sign_in: string;
    sign_out: string;
    back_to_dashboard: string;
    collapse_menu: string;
    expand_menu: string;
  };
}

export interface ProblemTranslations {
  domains: Record<CanonicalDomainKey, DomainTranslation>;
  fields: {
    title: {
      label: string;
      placeholder: string;
      hint: string;
    };
    description: {
      label: string;
      placeholder: string;
      hint: string;
    };
    domain: {
      label: string;
      placeholder: string;
      hint: string;
    };
    village: {
      label: string;
      placeholder: string;
      hint: string;
    };
    block: {
      label: string;
      placeholder: string;
      hint: string;
    };
    district: {
      label: string;
      placeholder: string;
      hint: string;
    };
    state: {
      label: string;
      placeholder: string;
      hint: string;
    };
    severity: {
      label: string;
      low: string;
      medium: string;
      high: string;
      critical: string;
    };
    urgency: {
      label: string;
      routine: string;
      urgent: string;
      emergency: string;
    };
  };
  actions: {
    submit: string;
    submitting: string;
    cancel: string;
    reset: string;
    run_ai_analysis: string;
    running_analysis: string;
  };
  validation: {
    title_required: string;
    description_required: string;
    domain_required: string;
    village_required: string;
    min_length: string;
  };
}

export interface RecommendationsTranslations {
  sections: {
    workspace_title: string;
    workspace_eyebrow: string;
    options_count: string;
    model_prompt: string;
    set_id: string;
    trade_offs_title: string;
    trade_offs_eyebrow: string;
    root_cause_title: string;
    root_cause_eyebrow: string;
    observed_facts: string;
    validated_root_causes: string;
    alternative_hypotheses: string;
    uncertainty_followup: string;
    limitations: string;
    implementation_timeline: string;
    risks_assumptions: string;
    evidence_sources: string;
    no_recommendations: string;
    no_recommendations_body: string;
    no_root_cause: string;
    no_root_cause_body: string;
  };
  priority: {
    label: string;
    urgent: string;
    high: string;
    moderate: string;
    low: string;
    score: string;
  };
  feasibility: {
    label: string;
    rating: string;
    high: string;
    moderate: string;
    low: string;
    effort: string;
    effort_low: string;
    effort_standard: string;
    effort_high: string;
    timeframe: string;
    resources: string;
    addresses: string;
  };
  trade_offs: {
    advantages: string;
    disadvantages: string;
    complexity: string;
    unintended_consequences: string;
    no_advantages: string;
    effort_category: string;
  };
  confidence: {
    label: string;
    overall: string;
    evidence_strength: string;
    recommendation_confidence: string;
    implementation_feasibility: string;
    pending: string;
    na: string;
  };
}

export interface SurveyTranslations {
  sections: {
    library_title: string;
    library_subtitle: string;
    active_surveys: string;
    cached_templates: string;
    form_title: string;
  };
  fields: {
    survey_id: string;
    question: string;
    select_option: string;
    enter_text: string;
    captured_by: string;
    timestamp: string;
  };
  actions: {
    start: string;
    submit: string;
    submitting: string;
    save_draft: string;
    resume_draft: string;
    discard_draft: string;
  };
  status: {
    draft_saved: string;
    submitted_success: string;
    queued_offline: string;
    validation_error: string;
    no_cached_surveys: string;
  };
}

export interface EvidenceTranslations {
  sections: {
    title: string;
    subtitle: string;
    inspection_title: string;
    retrieval_title: string;
    governed_sources: string;
  };
  fields: {
    file_label: string;
    supported_formats: string;
    caption_label: string;
    caption_placeholder: string;
    tags_label: string;
    gps_location: string;
    model_findings: string;
    uncertainty: string;
  };
  actions: {
    upload: string;
    uploading: string;
    capture_camera: string;
    remove_file: string;
    inspect_image: string;
  };
  status: {
    upload_success: string;
    queued_offline: string;
    quota_exceeded: string;
    invalid_format: string;
  };
}

export interface SyncTranslations {
  status: {
    online: string;
    offline: string;
    syncing: string;
    synced: string;
    failed: string;
    pending: string;
  };
  queue: {
    items_queued: string;
    no_items: string;
    sync_now: string;
    syncing_progress: string;
    sync_success: string;
    sync_error: string;
    retry_button: string;
  };
  banner: {
    offline_title: string;
    offline_desc: string;
    reconnected_title: string;
    reconnected_desc: string;
    storage_warning: string;
  };
}

export interface CommonTranslations {
  app_name: string;
  app_tagline: string;
  loading: string;
  save: string;
  cancel: string;
  delete: string;
  edit: string;
  view: string;
  search: string;
  filter: string;
  refresh: string;
  status: string;
  actions: string;
  error: string;
  success: string;
  warning: string;
  info: string;
  language: string;
  select_language: string;
  empty_state: string;
  retry: string;
  close: string;
  back: string;
  next: string;
  finish: string;
  confirm: string;
}

export interface LandingTranslations {
  nav_purpose: string;
  nav_approach: string;
  nav_governance: string;
  open_workspace: string;
  sign_in: string;
  enter_workspace: string;
  open_decision_workspace: string;
  see_decision_trace: string;
  hero_kicker: string;
  hero_statement: string;
  hero_copy: string;
  stages: {
    s1: string;
    s2: string;
    s3: string;
    s4: string;
    s5: string;
  };
  purpose_kicker: string;
  purpose_title: string;
  purpose_p1_title: string;
  purpose_p1_desc: string;
  purpose_p2_title: string;
  purpose_p2_desc: string;
  purpose_p3_title: string;
  purpose_p3_desc: string;
  approach_kicker: string;
  approach_title: string;
  approach_copy: string;
  stages_narrative: {
    s1_title: string;
    s1_copy: string;
    s2_title: string;
    s2_copy: string;
    s3_title: string;
    s3_copy: string;
    s4_title: string;
    s4_copy: string;
  };
  trace_kicker: string;
  trace_title: string;
  trace_copy: string;
  trace_cta: string;
  trace_source_label: string;
  trace_source_title: string;
  trace_source_desc: string;
  trace_evidence_label: string;
  trace_evidence_title: string;
  trace_evidence_desc: string;
  trace_root_label: string;
  trace_root_title: string;
  trace_option_label: string;
  trace_option_title: string;
  trace_review_label: string;
  trace_review_title: string;
  governance_kicker: string;
  governance_title: string;
  gov_copy: string;
  gov_t1_title: string;
  gov_t1_desc: string;
  gov_t2_title: string;
  gov_t2_desc: string;
  gov_t3_title: string;
  gov_t3_desc: string;
  gov_t4_title: string;
  gov_t4_desc: string;
  multimodal_kicker: string;
  multimodal_title: string;
  multimodal_copy: string;
  multimodal_cta: string;
  multimodal_input_badge: string;
  multimodal_stages: {
    s1: string;
    s2: string;
    s3: string;
    s4: string;
  };
  platform_kicker: string;
  platform_title: string;
  capabilities: {
    c1_title: string;
    c1_copy: string;
    c2_title: string;
    c2_copy: string;
    c3_title: string;
    c3_copy: string;
    c4_title: string;
    c4_copy: string;
    c5_title: string;
    c5_copy: string;
    c6_title: string;
    c6_copy: string;
  };
  cta_title: string;
  cta_copy: string;
  cta_action: string;
  footer_tagline: string;
}

export interface DashboardTranslations {
  authenticated_workspace: string;
  account_role: string;
  organization_scope: string;
  granted_capabilities: string;
  lead_headline: string;
  lead_subline: string;
  open_field_intelligence: string;
  system_update: string;
  workspace_ready: string;
  action_needs_attention: string;
  processing: string;
  back_to_dashboard: string;
  metrics: {
    survey_status: string;
    submission: string;
    evidence: string;
    ai_confidence: string;
    review_queue: string;
    not_loaded: string;
    no_survey_selected: string;
    submitted: string;
    no_response_selected: string;
    uploaded: string;
    no_asset_selected: string;
    pending: string;
    health_not_loaded: string;
    pending_candidates: string;
  };
  pipeline: {
    title: string;
    subtitle: string;
    complete: string;
  };
  activity: {
    title: string;
    live_session: string;
    authentication: string;
    account_connected: string;
    awaiting_signin: string;
    survey_definition: string;
    no_survey_created: string;
    evidence_workspace: string;
    no_evidence_attached: string;
    decision_output: string;
    ready_for_review: string;
    not_generated: string;
  };
  next_action: {
    eyebrow: string;
    description: string;
  };
  roles: {
    administrator: {
      label: string;
      level: string;
      purpose: string;
    };
    ai_operator: {
      label: string;
      level: string;
      purpose: string;
    };
    field_officer: {
      label: string;
      level: string;
      purpose: string;
    };
    program_director: {
      label: string;
      level: string;
      purpose: string;
    };
    evaluator: {
      label: string;
      level: string;
      purpose: string;
    };
    viewer: {
      label: string;
      level: string;
      purpose: string;
    };
  };
}

export interface TranslationDictionary {
  nav: NavTranslations;
  problem: ProblemTranslations;
  recommendations: RecommendationsTranslations;
  survey: SurveyTranslations;
  evidence: EvidenceTranslations;
  sync: SyncTranslations;
  common: CommonTranslations;
  landing?: LandingTranslations;
  dashboard?: DashboardTranslations;
}

export type TranslationNamespace = keyof TranslationDictionary;
