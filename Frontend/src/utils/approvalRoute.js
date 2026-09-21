export const prettyRole = (role) =>
  !role
    ? ""
    : role
        .split("_")
        .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
        .join(" ");

const DECISION_RANK = ["REJECTED", "CLARIFICATION_REQUESTED", "RETURNED", "APPROVED"];

export const groupApprovalRoute = (steps = [], requestStatus) => {
  const groups = [];
  steps.forEach((s) => {
    const key = `${s.order}|${s.stage}|${s.role}|${s.item_type || ""}`;
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = {
        key,
        role: s.role,
        label: s.role_label || prettyRole(s.role),
        stage: s.stage,
        item_type: s.item_type,
        members: [],
      };
      groups.push(g);
    }
    g.members.push(s);
  });

  const halted = ["REJECTED", "CLARIFICATION_REQUESTED", "SPEC_RETURNED_TO_REQUESTER"].includes(requestStatus);

  return groups.map((g) => {
    const decided = g.members.filter((m) => m.decision !== "PENDING");
    const outcome = DECISION_RANK.find((d) => decided.some((m) => m.decision === d));
    const actor = outcome ? decided.find((m) => m.decision === outcome) : null;
    let state;
    if (outcome) state = outcome;
    else if (g.members.some((m) => m.is_current)) state = "CURRENT";
    else state = halted ? "NOT_REACHED" : "WAITING";
    return {
      ...g,
      state,
      actor,
      names: (actor ? [actor] : g.members).map((m) => m.approver_name).filter(Boolean),
    };
  });
};

export const currentRouteGroups = (groups) => groups.filter((g) => g.state === "CURRENT");
