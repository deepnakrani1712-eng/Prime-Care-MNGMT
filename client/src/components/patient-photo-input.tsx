import { useEffect, useId, useMemo, useRef } from "react";
import { Camera, ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PatientPhotoInputProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
  capturedAt: string;
  onCapturedAtChange: (date: string) => void;
  disabled?: boolean;
  onError?: (message: string) => void;
  sourceMode?: "capture" | "upload" | "both";
}

export function PatientPhotoInput({
  file,
  onFileChange,
  capturedAt,
  onCapturedAtChange,
  disabled = false,
  onError,
  sourceMode = "both",
}: PatientPhotoInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dateInputId = useId();
  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : undefined), [file]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (selectedFile?: File) => {
    if (!selectedFile) return;
    if (!selectedFile.type.startsWith("image/")) {
      onError?.("Please choose an image file.");
      return;
    }
    if (selectedFile.size > 20 * 1024 * 1024) {
      onError?.("Please choose a photo smaller than 20 MB.");
      return;
    }
    onFileChange(selectedFile);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor={dateInputId}>Photo date</Label>
        <Input
          id={dateInputId}
          type="date"
          value={capturedAt}
          onChange={(event) => onCapturedAtChange(event.target.value)}
          disabled={disabled}
          data-testid="input-patient-photo-date"
        />
      </div>

      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept="image/*"
        capture={sourceMode === "capture" ? "environment" : undefined}
        disabled={disabled}
        onChange={(event) => handleFileChange(event.target.files?.[0])}
        data-testid="input-patient-photo"
      />

      {previewUrl ? (
        <div className="relative overflow-hidden rounded-lg border bg-muted">
          <img
            src={previewUrl}
            alt="Selected patient photo preview"
            className="aspect-[4/3] w-full object-contain"
          />
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="absolute right-2 top-2"
            onClick={() => {
              onFileChange(null);
              if (inputRef.current) inputRef.current.value = "";
            }}
            disabled={disabled}
            aria-label="Remove selected photo"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-8 text-center transition-colors hover:border-primary hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
          data-testid="button-choose-patient-photo"
        >
          <span className="rounded-full bg-primary/10 p-3 text-primary">
            <Camera className="h-6 w-6" />
          </span>
          <span className="font-medium">
            {sourceMode === "capture" ? "Take a photo" : "Choose a photo"}
          </span>
          <span className="text-xs text-muted-foreground">
            JPEG, PNG, or WebP. Photos are compressed before upload.
          </span>
        </button>
      )}

      {file && (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
        >
          <ImagePlus className="mr-2 h-4 w-4" />
          {sourceMode === "capture" ? "Retake photo" : "Choose a different photo"}
        </Button>
      )}
    </div>
  );
}
