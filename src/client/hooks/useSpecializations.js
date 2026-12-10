import { useCallback, useEffect, useMemo, useState } from "react";
import { listSpecializations, listSpecializationGroups } from "../api/tecBoardEndpoints";
import { SPECIALIZATION_GROUPS, buildSpecializationGroups } from "../utils/specializations";

// Specializations and their groups, managed by supply branch. Falls back to
// the built-in list if the server can't be reached, so the picker never goes empty.
export default function useSpecializations() {
  const [list, setList] = useState(null);
  const [groupRows, setGroupRows] = useState(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      const [items, groups] = await Promise.all([listSpecializations(), listSpecializationGroups()]);
      setList(Array.isArray(items.data) ? items.data : []);
      setGroupRows(Array.isArray(groups.data) ? groups.data : []);
      setError("");
    } catch (err) {
      setList(null);
      setGroupRows(null);
      setError(err.response?.data?.message || "Could not load specializations from the server");
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const groupDefs = useMemo(
    () => (groupRows ? groupRows.map((g) => ({ id: g.id, key: g.group_key, label: g.label, tone: g.tone, itemCount: g.item_count })) : SPECIALIZATION_GROUPS),
    [groupRows]
  );
  const groups = useMemo(
    () => (list ? buildSpecializationGroups(list, groupDefs) : SPECIALIZATION_GROUPS),
    [list, groupDefs]
  );
  return { list: list || [], groups, groupDefs, error, reload };
}
