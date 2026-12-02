"use client";

import { useEffect, useState } from "react";
import {
  clearKey,
  clearSelection,
  getStoredKey,
  getStoredSelection,
  storeSelection,
} from "@/lib/telnyxClient";
import type { Selection } from "@/lib/types";
import AuroraBackdrop from "@/components/AuroraBackdrop";
import KeyEntry from "@/components/KeyEntry";
import Setup from "@/components/Setup";
import Dashboard from "@/components/Dashboard";

type Stage = "loading" | "key" | "setup" | "dashboard";

export default function Home() {
  const [stage, setStage] = useState<Stage>("loading");
  const [selection, setSelection] = useState<Selection | null>(null);

  useEffect(() => {
    const key = getStoredKey();
    if (!key) {
      setStage("key");
      return;
    }
    const sel = getStoredSelection<Selection>();
    if (sel) {
      setSelection(sel);
      setStage("dashboard");
    } else {
      setStage("setup");
    }
  }, []);

  function handleLogout() {
    clearKey();
    setSelection(null);
    setStage("key");
  }

  function handleChangeAssistant() {
    clearSelection();
    setSelection(null);
    setStage("setup");
  }

  function handleSetupDone(sel: Selection) {
    storeSelection(sel);
    setSelection(sel);
    setStage("dashboard");
  }

  if (stage === "loading") {
    return <AuroraBackdrop />;
  }

  if (stage === "key") {
    return (
      <>
        <AuroraBackdrop />
        <KeyEntry onSuccess={() => setStage("setup")} />
      </>
    );
  }

  if (stage === "setup" || !selection) {
    return (
      <>
        <AuroraBackdrop />
        <Setup onDone={handleSetupDone} onLogout={handleLogout} />
      </>
    );
  }

  return (
    <Dashboard
      selection={selection}
      onChangeAssistant={handleChangeAssistant}
      onLogout={handleLogout}
    />
  );
}
