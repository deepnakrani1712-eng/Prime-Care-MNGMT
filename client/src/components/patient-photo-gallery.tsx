import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, ImagePlus, Images, Trash2, Upload } from "lucide-react";
import { format } from "date-fns";
import type { PatientPhoto } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { uploadPatientPhoto } from "@/lib/patientPhotos";
import { useToast } from "@/hooks/use-toast";
import { PatientPhotoInput } from "@/components/patient-photo-input";
import { BeforeAfterSlider } from "@/components/before-after-slider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface PatientPhotoGalleryProps {
  patientId: string;
}

function displayPhotoDate(date: string) {
  return format(new Date(`${date}T00:00:00`), "dd MMM yyyy");
}

function ComparisonPhoto({ photo, label }: { photo: PatientPhoto; label: string }) {
  return (
    <div className="overflow-hidden rounded-lg border bg-muted/30">
      <div className="flex min-h-14 flex-col justify-center border-b bg-background/80 px-2 py-2 sm:min-h-0 sm:flex-row sm:items-center sm:justify-between sm:px-3">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-xs text-muted-foreground">{displayPhotoDate(photo.capturedAt)}</span>
      </div>
      <a href={photo.url} target="_blank" rel="noreferrer" title={`Open ${label.toLowerCase()}`}>
        <img
          src={photo.url}
          alt={`${label} taken on ${displayPhotoDate(photo.capturedAt)}`}
          className="aspect-[4/3] w-full object-contain"
          loading="lazy"
        />
      </a>
    </div>
  );
}

export function PatientPhotoGallery({ patientId }: PatientPhotoGalleryProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const captureInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [capturedAt, setCapturedAt] = useState(format(new Date(), "yyyy-MM-dd"));
  const [sourceMode, setSourceMode] = useState<"capture" | "upload">("capture");

  const {
    data: photos = [],
    isLoading,
    isError,
  } = useQuery<PatientPhoto[]>({
    queryKey: ["/api/patients", patientId, "photos"],
    enabled: !!patientId,
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) throw new Error("Please choose a patient photo.");
      return uploadPatientPhoto(patientId, selectedFile, capturedAt);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/patients", patientId, "photos"] });
      toast({ title: "Photo Added", description: "The patient photo was saved securely." });
      setSelectedFile(null);
      setCapturedAt(format(new Date(), "yyyy-MM-dd"));
      setIsUploadOpen(false);
    },
    onError: (error: Error) => {
      toast({ title: "Photo Upload Failed", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (photoId: string) => apiRequest("DELETE", `/api/patient-photos/${photoId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/patients", patientId, "photos"] });
      toast({ title: "Photo Deleted", description: "The photo was removed from storage." });
    },
    onError: (error: Error) => {
      toast({ title: "Delete Failed", description: error.message, variant: "destructive" });
    },
  });

  const firstPhoto = photos[0];
  const latestPhoto = photos[photos.length - 1];

  const handlePhotoSelected = (file: File | undefined, mode: "capture" | "upload") => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast({ title: "Photo Not Selected", description: "Please choose an image file.", variant: "destructive" });
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast({ title: "Photo Not Selected", description: "Please choose a photo smaller than 20 MB.", variant: "destructive" });
      return;
    }

    setSourceMode(mode);
    setSelectedFile(file);
    setCapturedAt(format(new Date(), "yyyy-MM-dd"));
    setIsUploadOpen(true);
  };

  const handleDialogOpenChange = (open: boolean) => {
    if (!open && !uploadMutation.isPending) {
      setSelectedFile(null);
    }
    setIsUploadOpen(open);
  };

  return (
    <Card>
      <CardHeader className="flex flex-col items-stretch justify-between gap-4 pb-4 sm:flex-row sm:items-center">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Images className="h-5 w-5 text-primary" />
            Progress Photos
          </CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            The first and latest photos are compared automatically.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <input
            ref={captureInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(event) => {
              handlePhotoSelected(event.target.files?.[0], "capture");
              event.target.value = "";
            }}
            aria-label="Capture patient photo using camera"
            data-testid="input-capture-patient-photo"
          />
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => {
              handlePhotoSelected(event.target.files?.[0], "upload");
              event.target.value = "";
            }}
            aria-label="Upload patient photo from device"
            data-testid="input-upload-patient-photo"
          />
          <Button
            type="button"
            className="min-h-11 w-full sm:w-auto"
            onClick={() => captureInputRef.current?.click()}
            data-testid="button-capture-patient-photo"
          >
            <Camera className="mr-2 h-4 w-4" />
            Capture Photo
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full sm:w-auto"
            onClick={() => uploadInputRef.current?.click()}
            data-testid="button-choose-upload-patient-photo"
          >
            <Upload className="mr-2 h-4 w-4" />
            Upload Photo
          </Button>
        </div>
        <Dialog open={isUploadOpen} onOpenChange={handleDialogOpenChange}>
          <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] overflow-y-auto rounded-xl sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {sourceMode === "capture" ? "Review Captured Photo" : "Review Selected Photo"}
              </DialogTitle>
            </DialogHeader>
            <PatientPhotoInput
              file={selectedFile}
              onFileChange={setSelectedFile}
              capturedAt={capturedAt}
              onCapturedAtChange={setCapturedAt}
              disabled={uploadMutation.isPending}
              sourceMode={sourceMode}
              onError={(message) =>
                toast({ title: "Photo Not Selected", description: message, variant: "destructive" })
              }
            />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full sm:w-auto"
                onClick={() => handleDialogOpenChange(false)}
                disabled={uploadMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="min-h-11 w-full sm:w-auto"
                disabled={!selectedFile || uploadMutation.isPending}
                onClick={() => uploadMutation.mutate()}
                data-testid="button-upload-patient-photo"
              >
                {uploadMutation.isPending ? "Preparing & saving..." : "Save Photo"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="aspect-[4/3] w-full" />
            <Skeleton className="aspect-[4/3] w-full" />
          </div>
        ) : isError ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            Patient photos could not be loaded.
          </div>
        ) : photos.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-10 text-center">
            <Camera className="mb-3 h-10 w-10 text-muted-foreground" />
            <p className="font-medium">No progress photos yet</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Capture or upload the first photo. Future photos will appear beside it for comparison.
            </p>
          </div>
        ) : (
          <>
            {latestPhoto.id !== firstPhoto.id ? (
              <BeforeAfterSlider beforePhoto={firstPhoto} afterPhoto={latestPhoto} />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4" data-testid="patient-photo-comparison">
                <ComparisonPhoto photo={firstPhoto} label="First photo" />
                <div className="flex aspect-[4/3] flex-col items-center justify-center rounded-lg border border-dashed p-2 text-center sm:p-6">
                  <ImagePlus className="mb-2 h-6 w-6 text-muted-foreground sm:mb-3 sm:h-8 sm:w-8" />
                  <p className="text-sm font-medium sm:text-base">Add a newer photo</p>
                  <p className="mt-1 hidden text-sm text-muted-foreground sm:block">
                    It will be compared with the first photo here.
                  </p>
                </div>
              </div>
            )}

            <div>
              <h3 className="mb-3 text-sm font-medium">Photo history ({photos.length})</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {photos.map((photo) => (
                  <div key={photo.id} className="group relative overflow-hidden rounded-lg border bg-muted/30">
                    <a href={photo.url} target="_blank" rel="noreferrer">
                      <img
                        src={photo.url}
                        alt={`Patient progress from ${displayPhotoDate(photo.capturedAt)}`}
                        className="aspect-square w-full object-cover"
                        loading="lazy"
                      />
                    </a>
                    <div className="flex items-center justify-between gap-1 border-t bg-background px-2 py-1.5">
                      <span className="truncate text-xs">{displayPhotoDate(photo.capturedAt)}</span>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            aria-label={`Delete photo from ${displayPhotoDate(photo.capturedAt)}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete this patient photo?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This permanently removes the photo from private storage. This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                              onClick={() => deleteMutation.mutate(photo.id)}
                            >
                              Delete Photo
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
