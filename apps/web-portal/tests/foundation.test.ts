// Purpose: Verifies that the web portal health route is wired.
// Why it exists: Gives frontend CI a meaningful foundation test before product UI exists.
// Architecture fit: Supports container and orchestrator readiness checks for the frontend.
import { describe, expect, it } from 'vitest';

import { GET } from '../src/app/api/health/route';
import {
  buildVisionRetrievalQuery,
  buildVisionRetrievalRepresentation,
  canAccessView,
  collectTrainingCandidatePages,
  MULTIMODAL_REVIEW_API_PATH,
  MULTIMODAL_TRACE_API_PATH,
  navItems,
  navigationForProfile,
  navigationForWorkspace,
  primaryNavigation,
  PUBLIC_ROUTE,
  readableApiError,
  resolveCivicWorkspace,
  SIGN_IN_ROUTE,
  workspaceViewFromSearch,
  WORKSPACE_ROUTE,
} from '../src/app/page';

describe('web portal foundation', () => {
  it('returns a healthy service contract', async () => {
    const body = await GET().json();

    expect(body).toEqual({
      service: 'web-portal',
      status: 'ok',
    });
  });

  it('collects pending candidates that are on later API pages', async () => {
    const pages = [
      Array.from({ length: 50 }, (_, index) => ({ id: `historical-${index}` })),
      Array.from({ length: 11 }, (_, index) => ({ id: `remediation-${index}` })),
    ];

    const candidates = await collectTrainingCandidatePages(async (page, size) => ({
      content: pages[page] ?? [],
      totalElements: 61,
      totalPages: 2,
      number: page,
      size,
    }));

    expect(candidates).toHaveLength(61);
    expect(candidates.slice(-11).map((candidate) => candidate.id)).toEqual(
      Array.from({ length: 11 }, (_, index) => `remediation-${index}`),
    );
  });

  it('exposes only the five core workflow destinations in primary navigation and restricts specialist labs', () => {
    expect(navItems).toContain('Multimodal Evaluation Lab');
    expect(primaryNavigation.map((item) => item.label)).toEqual([
      'Overview',
      'Field Intelligence',
      'Evidence',
      'AI Analysis',
      'Recommendations',
    ]);
    expect(MULTIMODAL_TRACE_API_PATH).toBe('/api/v1/evaluation/multimodal/traces');
    expect(MULTIMODAL_REVIEW_API_PATH).toBe('/api/v1/evaluation/multimodal/reviews');
  });

  it('preserves actual visual concepts and maps the user label to the corpus domain', () => {
    const representation = buildVisionRetrievalRepresentation(
      'Water & sanitation',
      'What visible sanitation infrastructure is present?',
      [{ description: 'A water tank and a dirt road are visible.', type: 'SCENE' }],
      'The image does not establish whether the tank is operational.',
    );

    expect(representation.domainContext).toMatchObject({
      label: 'Water & sanitation',
      retrievalDomain: 'sanitation',
      source: 'USER_PROVIDED_CONTEXT',
      imageDomainAssumed: false,
    });
    expect(representation.observedConcepts).toEqual(
      expect.arrayContaining(['water tank', 'dirt road', 'tank', 'road']),
    );
    expect(buildVisionRetrievalQuery(representation)).toContain('image domain not assumed');
    expect(buildVisionRetrievalQuery(representation)).toContain('operational');
  });

  it('extracts cornfield and crop visual concepts for agriculture retrieval query', () => {
    const representation = buildVisionRetrievalRepresentation(
      'Agriculture',
      'What visible conditions are present in this image?',
      [
        {
          description: 'A large cornfield with rows of green corn plants and dry soil.',
          type: 'FIELD',
        },
      ],
      'The image does not establish a diagnosis.',
    );

    expect(representation.domainContext).toMatchObject({
      label: 'Agriculture',
      retrievalDomain: 'agriculture',
      source: 'USER_PROVIDED_CONTEXT',
      imageDomainAssumed: false,
    });
    expect(representation.observedConcepts).toEqual(
      expect.arrayContaining(['cornfield', 'corn', 'green', 'plants', 'soil']),
    );
    const query = buildVisionRetrievalQuery(representation);
    expect(query).toContain('Governed retrieval domain: agriculture');
    expect(query).toContain('cornfield');
  });

  it('keeps uncertain healthcare observations distinct from a forced facility classification', () => {
    const representation = buildVisionRetrievalRepresentation(
      'Healthcare',
      'What visible facility characteristics should be noted?',
      [
        {
          description: 'The building appears to be an old schoolhouse beside a dirt road.',
          type: 'FACILITY',
        },
      ],
      'The model cannot confirm whether the building is a healthcare facility.',
    );
    const query = buildVisionRetrievalQuery(representation);

    expect(representation.observedConcepts).toEqual(
      expect.arrayContaining(['schoolhouse', 'building', 'dirt road', 'road']),
    );
    expect(query).toContain('Governed retrieval domain: healthcare');
    expect(query).toContain('cannot confirm whether the building is a healthcare facility');
    expect(query).not.toContain('Observed concepts: clinic');
  });

  it('does not invent observed concepts when the model returns only uncertainty', () => {
    const representation = buildVisionRetrievalRepresentation(
      'Energy',
      'What visible energy infrastructure is present?',
      [
        {
          description: 'A village scene is visible, but no energy equipment is identifiable.',
          type: 'SCENE',
        },
      ],
      'Energy infrastructure is not established by this image.',
    );

    expect(representation.observedConcepts).toEqual(expect.arrayContaining(['village', 'energy']));
    expect(representation.observedConcepts).not.toContain('electricity');
    expect(representation.observedConcepts).not.toContain('transformer');
  });

  it('surfaces access denial without presenting stale downstream results', () => {
    expect(
      readableApiError(
        JSON.stringify({ errorCode: 'ACCESS_DENIED', message: 'Access denied' }),
        403,
      ),
    ).toBe('Access denied');
    expect(readableApiError(JSON.stringify({ errorCode: 'AUTHENTICATION_REQUIRED' }), 401)).toBe(
      'Your session expired or the access token was rejected. Sign in again.',
    );
  });

  it('keeps public, sign-in, and protected workspace routes separate', () => {
    expect(PUBLIC_ROUTE).toBe('/');
    expect(SIGN_IN_ROUTE).toBe('/signin');
    expect(WORKSPACE_ROUTE).toBe('/app');
  });

  it('preserves only permissioned protected view intents', () => {
    const operator = {
      roles: ['AI_OPERATOR'],
      permissions: ['SERVING_INFER', 'DECISION_ANALYZE'],
    };
    const fieldUser = {
      roles: ['FIELD_SURVEYOR'],
      permissions: ['SURVEY_READ', 'EVIDENCE_READ'],
    };

    expect(workspaceViewFromSearch('?next=AI%20Inspection%20Lab', operator)).toBe(
      'AI Inspection Lab',
    );
    expect(workspaceViewFromSearch('?view=Recommendations', operator)).toBe('Recommendations');
    expect(workspaceViewFromSearch('?next=Training%20Review', fieldUser)).toBeUndefined();
    expect(workspaceViewFromSearch('?next=not-a-workspace-view', operator)).toBeUndefined();
  });

  it('maps the real field role to a local permission-scoped workspace', () => {
    const profile = {
      roles: ['FIELD_SURVEYOR'],
      permissions: ['SURVEY_READ', 'EVIDENCE_READ', 'EVIDENCE_MANAGE'],
      organizationCode: 'LOCAL-01',
    };
    const workspace = resolveCivicWorkspace(profile);
    const navigation = navigationForProfile(profile, primaryNavigation).map((item) => item.label);

    expect(workspace).toMatchObject({
      role: 'FIELD_SURVEYOR',
      label: 'Local Field Workspace',
      scope: 'LOCAL-01',
    });
    expect(navigation).toEqual(['Overview', 'Field Intelligence', 'Evidence']);
    expect(canAccessView(profile, 'Training Review')).toBe(false);
  });

  it('applies organizational workspace lenses without bypassing permissions', () => {
    const profile = {
      roles: ['DISTRICT'],
      permissions: ['EVIDENCE_READ', 'DECISION_READ', 'DECISION_ANALYZE'],
      organizationCode: 'DISTRICT-01',
    };
    const workspace = resolveCivicWorkspace(profile);
    expect(workspace.label).toBe('District Intelligence Workspace');
    expect(
      navigationForWorkspace(profile, workspace, primaryNavigation).map((item) => item.view),
    ).toEqual(['Dashboard', 'Evidence / RAG', 'Live Decision Trace', 'Recommendations']);
    expect(
      navigationForWorkspace({ ...profile, permissions: [] }, workspace, primaryNavigation).map(
        (item) => item.view,
      ),
    ).toEqual(['Dashboard']);
  });

  it('exposes decision and reporting capabilities to the real analyst role only when granted', () => {
    const profile = {
      roles: ['ANALYST'],
      permissions: [
        'SURVEY_READ',
        'EVIDENCE_READ',
        'DECISION_ANALYZE',
        'DECISION_READ',
        'REPORT_READ',
      ],
      organizationCode: 'PROGRAM-01',
    };
    const navigation = navigationForProfile(profile, primaryNavigation).map((item) => item.label);

    expect(resolveCivicWorkspace(profile).label).toBe('Analysis & Reporting Workspace');
    expect(navigation).toEqual([
      'Overview',
      'Field Intelligence',
      'Evidence',
      'AI Analysis',
      'Recommendations',
    ]);
    expect(canAccessView(profile, 'Multimodal Evaluation Lab')).toBe(false);
    expect(canAccessView(profile, 'Governance / Dataset')).toBe(false);
    expect(canAccessView(profile, 'AI Inspection Lab')).toBe(false);
    expect(canAccessView(profile, 'AI Analysis')).toBe(false);
    expect(canAccessView(profile, 'Root Cause Analysis')).toBe(false);
    expect(canAccessView(profile, 'Reports')).toBe(true);
  });

  it('reserves governance and evaluation tools for their actual backend permissions', () => {
    const auditor = {
      roles: ['AUDITOR'],
      permissions: [
        'AUDIT_READ',
        'AI_AUDITOR',
        'DECISION_READ',
        'EVALUATION_READ',
        'GOVERNANCE_READ',
        'AI_GOVERNANCE_REVIEW',
      ],
      organizationCode: 'PLATFORM',
    };
    const fieldUser = {
      roles: ['FIELD_SURVEYOR'],
      permissions: ['SURVEY_READ'],
      organizationCode: 'LOCAL-02',
    };

    expect(resolveCivicWorkspace(auditor).label).toBe('Audit & Governance Workspace');
    expect(canAccessView(auditor, 'Multimodal Evaluation Lab')).toBe(true);
    expect(canAccessView(auditor, 'Governance / Dataset')).toBe(true);
    expect(canAccessView(fieldUser, 'Governance / Dataset')).toBe(false);
  });

  it('maps the real AI operator role to inference and decision tools without governance escalation', () => {
    const operator = {
      roles: ['AI_OPERATOR'],
      permissions: ['AI_OPERATOR', 'AI_READ', 'SERVING_INFER', 'DECISION_ANALYZE', 'DECISION_READ'],
      organizationCode: 'PLATFORM',
    };

    expect(resolveCivicWorkspace(operator).label).toBe('AI Operations Workspace');
    expect(canAccessView(operator, 'Live Decision Trace')).toBe(true);
    expect(canAccessView(operator, 'AI Inspection Lab')).toBe(true);
    expect(canAccessView(operator, 'AI Analysis')).toBe(true);
    expect(canAccessView(operator, 'Training Review')).toBe(false);
  });

  it('never treats an administrator role name as a permission bypass', () => {
    const administrator = {
      roles: ['ADMINISTRATOR'],
      permissions: [],
      organizationCode: 'PLATFORM',
    };

    expect(navigationForProfile(administrator, primaryNavigation)).toHaveLength(1);
    expect(canAccessView(administrator, 'Training Review')).toBe(false);
    expect(resolveCivicWorkspace(administrator).label).toBe('Platform Administration');
  });
});
