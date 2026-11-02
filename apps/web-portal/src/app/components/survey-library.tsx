'use client';

import { FormEvent, useState } from 'react';
import { useTranslation } from '../i18n/context';

export type SurveySummary = {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  status: string;
  currentVersion: number;
};
type Page = { content: SurveySummary[]; totalPages: number; totalElements: number };

export function SurveyLibrary({
  request,
  organizationId,
  selectedId,
  onSelect,
}: Readonly<{
  request: <T>(path: string) => Promise<T>;
  organizationId: string;
  selectedId?: string;
  onSelect: (survey: SurveySummary) => void;
}>) {
  const { t } = useTranslation();
  const [data, setData] = useState<Page>();
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');
  const [loadedQuery, setLoadedQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function load(index: number, search = loadedQuery) {
    setBusy(true);
    setError('');
    try {
      const params = new URLSearchParams({
        organizationId,
        page: String(index),
        size: '10',
        sort: 'updatedAt,desc',
      });
      if (search.trim()) params.set('name', search.trim());
      setData(await request<Page>(`/api/v1/surveys?${params}`));
      setPage(index);
      setLoadedQuery(search);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to load surveys.');
    } finally {
      setBusy(false);
    }
  }
  function search(event: FormEvent) {
    event.preventDefault();
    void load(0, query);
  }
  return (
    <section className="surveyLibrary" aria-busy={busy}>
      <div className="sectionHeading">
        <div>
          <p className="eyebrow">{t('common.field_records', undefined, 'Field records')}</p>
          <h3>{t('common.surveys_in_org', undefined, 'Surveys in your organization')}</h3>
        </div>
        <span className="sectionMeta">
          {data
            ? `${data.totalElements} ${t('common.records', undefined, 'records')}`
            : t('dashboard.metrics.not_loaded', undefined, 'Not loaded')}
        </span>
      </div>
      <form className="inlineForm" onSubmit={search}>
        <label>
          {t('common.survey_name', undefined, 'Survey name')}
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('common.search_surveys', undefined, 'Search surveys')}
          />
        </label>
        <button disabled={busy} type="submit">
          {busy
            ? t('common.loading', undefined, 'Loading...')
            : t('common.load_surveys', undefined, 'Load surveys')}
        </button>
      </form>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!data && !error && (
        <p>{t('common.select_survey_hint', undefined, 'Select an existing survey to continue with its evidence and analysis.')}</p>
      )}
      {data && data.content.length === 0 && (
        <p role="status">
          {t('common.no_matching_surveys', undefined, 'No matching surveys. Try another name or ask your survey coordinator to publish a survey.')}
        </p>
      )}
      {data && data.content.length > 0 && (
        <>
          <div className="tableScroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('common.th_survey', undefined, 'Survey')}</th>
                  <th scope="col">{t('common.th_status', undefined, 'Status')}</th>
                  <th scope="col">{t('common.th_version', undefined, 'Version')}</th>
                  <th scope="col">{t('common.th_action', undefined, 'Action')}</th>
                </tr>
              </thead>
              <tbody>
                {data.content.map((survey) => (
                  <tr key={survey.id}>
                    <td>
                      <strong>{survey.name}</strong>
                      <p>{survey.description}</p>
                    </td>
                    <td>{survey.status}</td>
                    <td>{survey.currentVersion}</td>
                    <td>
                      <button
                        type="button"
                        disabled={busy || selectedId === survey.id}
                        onClick={() => onSelect(survey)}
                      >
                        {selectedId === survey.id
                          ? t('common.selected', undefined, 'Selected')
                          : t('common.select_survey', undefined, 'Select survey')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="surveyPager">
            <button type="button" disabled={busy || page === 0} onClick={() => void load(page - 1)}>
              {t('common.previous', undefined, 'Previous')}
            </button>
            <span>
              {t('common.page', undefined, 'Page')} {page + 1} {t('common.of', undefined, 'of')} {Math.max(1, data.totalPages)}
            </span>
            <button
              type="button"
              disabled={busy || page + 1 >= data.totalPages}
              onClick={() => void load(page + 1)}
            >
              {t('common.next', undefined, 'Next')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
