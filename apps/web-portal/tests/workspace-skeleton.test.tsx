// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WorkspaceSkeleton } from '../src/app/components/workspace-skeleton';

describe('WorkspaceSkeleton component', () => {
  it('renders Dashboard skeleton with proper aria attributes', () => {
    render(<WorkspaceSkeleton view="Dashboard" />);
    const container = screen.getByLabelText('Loading Overview');
    expect(container).toBeTruthy();
    expect(container.getAttribute('aria-busy')).toBe('true');
  });

  it('renders Field Intelligence skeleton for Survey view', () => {
    render(<WorkspaceSkeleton view="Survey" />);
    expect(screen.getByLabelText('Loading Field Intelligence')).toBeTruthy();
  });

  it('renders Evidence skeleton for Evidence / RAG view', () => {
    render(<WorkspaceSkeleton view="Evidence / RAG" />);
    expect(screen.getByLabelText('Loading Evidence')).toBeTruthy();
  });

  it('renders Trace skeleton for AI Analysis and Live Decision Trace views', () => {
    const { unmount } = render(<WorkspaceSkeleton view="AI Analysis" />);
    expect(screen.getByLabelText('Loading AI Analysis')).toBeTruthy();
    unmount();

    render(<WorkspaceSkeleton view="Live Decision Trace" />);
    expect(screen.getByLabelText('Loading AI Analysis')).toBeTruthy();
  });

  it('renders Recommendations skeleton', () => {
    render(<WorkspaceSkeleton view="Recommendations" />);
    expect(screen.getByLabelText('Loading Recommendations')).toBeTruthy();
  });

  it('renders Evaluation skeleton for Evaluation views', () => {
    render(<WorkspaceSkeleton view="Multimodal Evaluation Lab" />);
    expect(screen.getByLabelText('Loading Evaluation')).toBeTruthy();
  });

  it('renders Governance skeleton for Governance / Dataset view', () => {
    render(<WorkspaceSkeleton view="Governance / Dataset" />);
    expect(screen.getByLabelText('Loading Governance')).toBeTruthy();
  });

  it('renders Generic fallback skeleton for unmatched views', () => {
    render(<WorkspaceSkeleton view="Settings" />);
    expect(screen.getByLabelText('Loading Workspace View')).toBeTruthy();
  });
});
