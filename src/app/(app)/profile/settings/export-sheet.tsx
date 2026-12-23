"use client";

import { useEffect, useState } from "react";

import { MainButton } from "@/components/stark/main-button";
import { getCurrentUser } from "@/lib/auth/browser-session";
import { dayKey } from "@/lib/dates";
import { createClient } from "@/lib/db/client";
import { loadExport, toCsv, toJson } from "@/lib/export-data";
import { saveFile } from "@/lib/save-file";

type Files = { spreadsheet: File; copy: File };

async function makeFiles(): Promise<Files> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Can't export without a login");
  const data = await loadExport(createClient(), user.id);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const name = `stark-${dayKey(new Date(), timeZone)}`;
  return {
    spreadsheet: new File([toCsv(data, timeZone)], `${name}.csv`, { type: "text/csv" }),
    copy: new File([toJson(data, user.email)], `${name}.json`, { type: "application/json" }),
  };
}

/** What's inside the sheet. The files are made as it opens, because the share menu only opens right after a tap. */
export function ExportFiles() {
  const [attempt, setAttempt] = useState(0);
  const [files, setFiles] = useState<Files | "loading" | "failed">("loading");

  useEffect(() => {
    let current = true;
    makeFiles().then(
      (made) => current && setFiles(made),
      () => current && setFiles("failed"),
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  if (files === "failed")
    return (
      <>
        <p role="alert" className="px-1 pb-3 text-destructive">
          Couldn&apos;t get your data. Check your connection and try again.
        </p>
        <MainButton
          onClick={() => {
            setFiles("loading");
            setAttempt(attempt + 1);
          }}
        >
          Try again
        </MainButton>
      </>
    );

  const loading = files === "loading";
  return (
    <>
      <MainButton pending={loading} onClick={() => !loading && saveFile(files.spreadsheet)}>
        {loading ? "Getting your data" : "Save spreadsheet"}
      </MainButton>
      <button
        type="button"
        disabled={loading}
        onClick={() => !loading && saveFile(files.copy)}
        className="mt-1.5 block h-12 w-full rounded-full text-center font-medium outline-none hover:bg-raised/50 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        Save full copy
      </button>
    </>
  );
}
