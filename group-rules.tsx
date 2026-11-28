import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, ImageIcon, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

const BUCKET = "group-rules";
const ALLOWED = ["application/pdf", "image/jpeg", "image/png"];
const MAX_BYTES = 10 * 1024 * 1024;

export function GroupRules({ groupId, canManage }: { groupId: string; canManage: boolean }) {
  const [files, setFiles] = useState<Tables<"group_rule_files">[]>([]);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("group_rule_files")
      .select("*")
      .eq("group_id", groupId)
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    else setFiles(data ?? []);
  }, [groupId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function upload() {
    const file = inputRef.current?.files?.[0];
    if (!file) {
      toast.error("Choose a PDF, JPG or PNG file.");
      return;
    }
    if (!ALLOWED.includes(file.type)) {
      toast.error("Only PDF, JPG and PNG files are accepted.");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("Files must be 10 MB or smaller.");
      return;
    }
    setBusy(true);
    const extension =
      file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
    const path = `${groupId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type });
    if (uploadError) {
      setBusy(false);
      toast.error(uploadError.message);
      return;
    }
    const { error } = await supabase
      .from("group_rule_files")
      .insert({
        group_id: groupId,
        title: title.trim() || file.name,
        storage_path: path,
        mime_type: file.type,
        size_bytes: file.size,
      });
    if (error) {
      await supabase.storage.from(BUCKET).remove([path]);
      toast.error(error.message);
    } else {
      toast.success("Rules document added.");
      setTitle("");
      if (inputRef.current) inputRef.current.value = "";
      await load();
    }
    setBusy(false);
  }

  async function open(file: Tables<"group_rule_files">) {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(file.storage_path, 300);
    if (error || !data) {
      toast.error(error?.message ?? "The file could not be opened.");
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener");
  }

  async function remove(file: Tables<"group_rule_files">) {
    if (!window.confirm(`Remove “${file.title}” from the group rules?`)) return;
    setBusy(true);
    const { error: storageError } = await supabase.storage.from(BUCKET).remove([file.storage_path]);
    if (storageError) {
      setBusy(false);
      toast.error(storageError.message);
      return;
    }
    const { data: deleted, error } = await supabase
      .from("group_rule_files")
      .delete()
      .eq("id", file.id)
      .select("id");
    setBusy(false);
    if (error || !deleted?.length)
      toast.error(error?.message ?? "You no longer have permission to remove this document.");
    else {
      toast.success("Document removed.");
      await load();
    }
  }

  return (
    <div className="space-y-5">
      {canManage ? (
        <div className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="rule-title">Document title</Label>
            <Input
              id="rule-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Group constitution 2026"
              maxLength={120}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="rule-file">File (PDF, JPG or PNG, up to 10 MB)</Label>
            <Input
              id="rule-file"
              ref={inputRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png"
            />
          </div>
          <Button onClick={() => void upload()} disabled={busy}>
            <Upload className="size-4" /> {busy ? "Working…" : "Upload"}
          </Button>
        </div>
      ) : null}
      {files.length ? (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-3 p-3">
              {file.mime_type === "application/pdf" ? (
                <FileText className="size-5 text-primary" />
              ) : (
                <ImageIcon className="size-5 text-primary" />
              )}
              <Button
                variant="link"
                className="min-w-0 flex-1 justify-start whitespace-normal break-words text-left"
                onClick={() => void open(file)}
              >
                {file.title}
              </Button>
              <span className="text-xs text-muted-foreground">
                {new Date(file.created_at).toLocaleDateString("en-KE", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </span>
              {canManage ? (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove ${file.title}`}
                  disabled={busy}
                  onClick={() => void remove(file)}
                >
                  <Trash2 className="size-4" />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No group rules have been uploaded yet.
          {canManage ? " Add the constitution or by-laws above." : ""}
        </p>
      )}
    </div>
  );
}
