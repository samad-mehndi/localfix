"use client";

import { ImagePlus, X } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";

export function PhotoUpload({ file, onChange }: { file: File | null; onChange: (file: File | null) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  function handleSelect(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(selected ? URL.createObjectURL(selected) : null);
    onChange(selected);
  }

  function handleClear() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    onChange(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="flex flex-col gap-2">
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleSelect} />
      {previewUrl ? (
        <div className="relative w-fit">
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, not worth next/image's remote-optimization pipeline */}
          <img
            src={previewUrl}
            alt="Selected attachment preview"
            className="h-32 w-32 rounded-md object-cover ring-1 ring-border"
          />
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="absolute -top-2 -right-2 rounded-full bg-background"
            onClick={handleClear}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
          <ImagePlus className="size-4" />
          Add photo
        </Button>
      )}
      {file ? (
        <p className="text-xs text-muted-foreground">
          {file.name} ({(file.size / 1024).toFixed(0)} KB)
        </p>
      ) : null}
    </div>
  );
}
