import { useCallback, useEffect, useMemo, useState } from "react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import api from "../api/config";
import { getAcademyToken, getTeamToken } from "../api/authTokens";
import { fetchSolvedProblems } from "../store/slices/problemSlice";
import {
  computeProblemStats,
  extractTagCounts,
  filterAndSortProblems,
  normalizeProblemList,
} from "../utils/problemFilters";

export const useProblemsCatalog = () => {
  const dispatch = useAppDispatch();
  const problemState = useAppSelector((state) => state.problem);
  const solvedProblems = useMemo(
    () =>
      Array.isArray(problemState?.solvedProblems)
        ? problemState.solvedProblems
        : [],
    [problemState?.solvedProblems],
  );

  const [allProblems, setAllProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filters, setFilters] = useState({
    search: "",
    difficulty: "all",
    tag: "all",
    status: "all",
  });
  const [sortBy, setSortBy] = useState("default");

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get("/problem/getAllProblems");
      const list = normalizeProblemList(res.data);
      setAllProblems(list);

      const hasToken = Boolean(getAcademyToken() || getTeamToken());
      if (hasToken && solvedProblems.length === 0) {
        dispatch(fetchSolvedProblems()).catch(() => {});
      }
    } catch (err) {
      setError(
        err?.response?.data?.message || "Failed to load problem catalog",
      );
    } finally {
      setLoading(false);
    }
  }, [dispatch, solvedProblems.length]);

  useEffect(() => {
    reload();
  }, [reload]);

  const tagCounts = useMemo(
    () => extractTagCounts(allProblems),
    [allProblems],
  );

  const stats = useMemo(
    () => computeProblemStats(allProblems, solvedProblems),
    [allProblems, solvedProblems],
  );

  const filteredProblems = useMemo(
    () => filterAndSortProblems(allProblems, solvedProblems, filters, sortBy),
    [allProblems, solvedProblems, filters, sortBy],
  );

  return {
    allProblems,
    filteredProblems,
    solvedProblems,
    tagCounts,
    stats,
    filters,
    setFilters,
    sortBy,
    setSortBy,
    loading,
    error,
    reload,
  };
};

export default useProblemsCatalog;
