import { useEffect, useState } from 'react';
import { api } from '../api/client';

const FALLBACK_SEMESTERS = Array.from({ length: 8 }, (_, idx) => ({
  id: `sem-${idx + 1}`,
  number: idx + 1,
  label: `Semester ${idx + 1}`,
}));

export function useAcademicOptions() {
  const [institutions, setInstitutions] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [semesters, setSemesters] = useState(FALLBACK_SEMESTERS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .academicOptions()
      .then((res) => {
        if (!active) return;
        setInstitutions(res?.institutions || []);
        setPrograms(res?.programs || []);
        if (res?.semesters?.length) {
          setSemesters(res.semesters);
        }
      })
      .catch(() => {
        // Keep safe defaults if API is temporarily unreachable on login/register screen
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { institutions, programs, semesters, loading };
}
