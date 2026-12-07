"use client";

import { useState } from "react";
import { checkName, suggestName } from "@/lib/display-name";
import type { NameResult } from "@/lib/profile";
import type { NameStatus } from "./NameField";

// Why: the welcome screen and the edit-name sheet share one set of rules. The length and character status
// updates as you type; "taken" and "reserved" only come back from the server, and clear as soon as you edit.
export function useNameForm(initial: string, save: (name: string) => Promise<NameResult>, onSaved?: () => void) {
  const [name, setName] = useState(initial);
  const [serverStatus, setServerStatus] = useState<NameStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);

  const status = serverStatus ?? checkName(name);
  const edit = (value: string) => {
    setName(value);
    setServerStatus(null);
    setFailed(false);
  };

  async function submit() {
    if (pending || checkName(name) !== "valid") return;
    setPending(true);
    setFailed(false);
    try {
      const result = await save(name.trim());
      if (result.ok) onSaved?.();
      else if (result.status === "error") setFailed(true);
      else setServerStatus(result.status);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return { name, status, failed, pending, edit, shuffle: () => edit(suggestName()), submit };
}
