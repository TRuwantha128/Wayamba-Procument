import { useCallback, useEffect, useMemo, useState } from "react";
import { listSpecializations } from "../api/tecBoardEndpoints";
import { SPECIALIZATION_GROUPS, buildSpecializationGroups } from "../utils/specializations";

// Specializations managed by supply branch. Falls back to the built-in list
// if the server can't be reached, so the picker never goes empty.
export default function useSpecializations() {
  const [list, setList] = useState(null);

  const reload = useCallback(async () => {
    try {
      const res = await listSpecializations();
      setList(Array.isArray(res.data) ? res.data : []);
    } catch {
      setList(null);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const groups = useMemo(() => (list ? buildSpecializationGroups(list) : SPECIALIZATION_GROUPS), [list]);
  return { list: list || [], groups, reload };
}
