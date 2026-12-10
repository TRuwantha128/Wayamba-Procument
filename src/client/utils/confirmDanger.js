import { dialog } from "./dialog";

export async function confirmDeleteAccount(name, detail = "") {
  const first = await dialog.confirm(
    `${name}'s account will be deleted and removed from this list.${detail ? ` ${detail}` : ""}`,
    { title: "Delete account?", tone: "danger", confirmText: "Continue" }
  );
  if (!first) return false;
  return dialog.confirm(
    `This cannot be undone. ${name} will not be able to sign in again. Their past decisions and records are kept for audit.`,
    { title: "Are you absolutely sure?", tone: "danger", confirmText: "Yes, delete account" }
  );
}

export default confirmDeleteAccount;
