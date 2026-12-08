"use client";

import { useState } from "react";
import { checkName, suggestName } from "@/lib/display-name";
import type { NameResult } from "@/lib/profile";
import type { NameStatus } from "./NameField";
import type { SaveFailure } from "./SaveError";

// Why: the welcome screen's name rules, kept in a hook so a rename flow can reuse them if it returns (STO-207). The length and character status
// updates as you type; "taken" and "reserved" only come back from the server, and clear as soon as you edit.
export function useNameForm(initial: string, save: (name: string) => Promise<NameResult>, onSaved?: () => void) {
  const [name, setName] = useState(initial);
  const [serverStatus, setServerStatus] = useState<NameStatus | null>(null);
  const [failed, setFailed] = useState<SaveFailure | null>(null);
  const [pending, setPending] = useState(false);

  const status = serverStatus ?? checkName(name);
  const edit = (value: string) => {
    setName(value);
    setServerStatus(null);
    setFailed(null);
  };

  async function submit() {
    if (pending || checkName(name) !== "valid") return;
    setPending(true);
    setFailed(null);
    try {
      const result = await save(name.trim());
      if (result.ok) onSaved?.();
      else if (result.status === "session") setFailed("session");
      else if (result.status === "error") setFailed("network");
      else setServerStatus(result.status);
    } catch {
      setFailed("network");
    } finally {
      setPending(false);
    }
  }

  return { name, status, failed, pending, edit, shuffle: () => edit(suggestName()), submit };
}
